import { useCallback, useEffect, useRef, useState } from 'react';

export interface VoicePeerSummary {
  playerId: string;
  name: string;
  muted: boolean;
}

export interface VoicePeerState extends VoicePeerSummary {
  speaking: boolean;
  connectionState: 'connecting' | 'connected' | 'disconnected';
}

export interface VoiceSignalData {
  kind: 'offer' | 'answer' | 'ice';
  sdp?: RTCSessionDescriptionInit;
  candidate?: RTCIceCandidateInit;
}

export type VoiceOutboundPayload =
  | { type: 'voice_join' }
  | { type: 'voice_leave' }
  | { type: 'voice_mute'; muted: boolean }
  | { type: 'voice_signal'; targetId: string; signal: VoiceSignalData };

const ICE_SERVERS: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
  ],
};

function computeRms(analyser: AnalyserNode, buf: Uint8Array<ArrayBuffer>): number {
  analyser.getByteTimeDomainData(buf);
  let sumSq = 0;
  for (let i = 0; i < buf.length; i++) {
    const v = (buf[i] - 128) / 128;
    sumSq += v * v;
  }
  return Math.sqrt(sumSq / buf.length);
}

export function useVoiceMesh(params: {
  roomCode: string | null;
  myPlayerId: string;
  myName: string;
  sendPayload: (payload: VoiceOutboundPayload) => void;
}) {
  const { roomCode, myPlayerId, sendPayload } = params;

  const [joined, setJoined] = useState(false);
  const [joining, setJoining] = useState(false);
  const [micMuted, setMicMuted] = useState(false);
  const [deafened, setDeafened] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [voicePeers, setVoicePeers] = useState<VoicePeerState[]>([]);
  const [remoteStreams, setRemoteStreams] = useState<Map<string, MediaStream>>(new Map());

  const joinedRef = useRef(false);
  const micMutedRef = useRef(false);
  const localStreamRef = useRef<MediaStream | null>(null);
  const pcsRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const pendingIceRef = useRef<Map<string, RTCIceCandidateInit[]>>(new Map());
  const streamsMapRef = useRef<Map<string, MediaStream>>(new Map());
  const latestPeersRef = useRef<VoicePeerSummary[]>([]);
  const connStatesRef = useRef<Map<string, VoicePeerState['connectionState']>>(new Map());

  const audioCtxRef = useRef<AudioContext | null>(null);
  const analysersRef = useRef<Map<string, { analyser: AnalyserNode; source: MediaStreamAudioSourceNode; buf: Uint8Array<ArrayBuffer> }>>(
    new Map(),
  );
  const sendPayloadRef = useRef(sendPayload);
  sendPayloadRef.current = sendPayload;

  const syncPeersState = useCallback((speakingMap?: Map<string, boolean>) => {
    const list: VoicePeerState[] = latestPeersRef.current.map((p) => ({
      ...p,
      speaking: speakingMap?.get(p.playerId) ?? false,
      connectionState:
        p.playerId === myPlayerId
          ? 'connected'
          : (connStatesRef.current.get(p.playerId) ?? 'connecting'),
    }));
    setVoicePeers(list);
  }, [myPlayerId]);

  const attachAnalyser = useCallback((key: string, stream: MediaStream) => {
    if (typeof window === 'undefined') return;
    if (analysersRef.current.has(key)) return;
    try {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return;
      if (!audioCtxRef.current || audioCtxRef.current.state === 'closed') {
        audioCtxRef.current = new Ctx();
      }
      const ctx = audioCtxRef.current;
      if (ctx.state === 'suspended') {
        void ctx.resume().catch(() => {});
      }
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      const buf = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
      analysersRef.current.set(key, { analyser, source, buf });
    } catch {
      // Ignore Web Audio analyser errors
    }
  }, []);

  const detachAnalyser = useCallback((key: string) => {
    const entry = analysersRef.current.get(key);
    if (entry) {
      try {
        entry.source.disconnect();
      } catch {
        // Ignore
      }
      analysersRef.current.delete(key);
    }
  }, []);

  const closePeerConnection = useCallback((remoteId: string) => {
    const pc = pcsRef.current.get(remoteId);
    if (pc) {
      try {
        pc.ontrack = null;
        pc.onicecandidate = null;
        pc.onconnectionstatechange = null;
        pc.close();
      } catch {
        // Ignore
      }
      pcsRef.current.delete(remoteId);
    }
    pendingIceRef.current.delete(remoteId);
    connStatesRef.current.delete(remoteId);
    detachAnalyser(remoteId);
    if (streamsMapRef.current.has(remoteId)) {
      streamsMapRef.current.delete(remoteId);
      setRemoteStreams(new Map(streamsMapRef.current));
    }
  }, [detachAnalyser]);

  const leaveVoice = useCallback((notifyServer = true) => {
    const wasJoined = joinedRef.current;
    joinedRef.current = false;
    setJoined(false);
    setJoining(false);
    setIsSpeaking(false);

    for (const remoteId of Array.from(pcsRef.current.keys())) {
      closePeerConnection(remoteId);
    }
    detachAnalyser('local');

    if (localStreamRef.current) {
      for (const track of localStreamRef.current.getTracks()) {
        track.stop();
      }
      localStreamRef.current = null;
    }

    if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
      void audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }

    if (notifyServer && wasJoined) {
      sendPayloadRef.current({ type: 'voice_leave' });
    }
  }, [closePeerConnection, detachAnalyser]);

  const ensurePeerConnection = useCallback(
    (remoteId: string): RTCPeerConnection | null => {
      const existing = pcsRef.current.get(remoteId);
      if (existing) return existing;
      if (typeof RTCPeerConnection === 'undefined') return null;

      const pc = new RTCPeerConnection(ICE_SERVERS);
      pcsRef.current.set(remoteId, pc);
      connStatesRef.current.set(remoteId, 'connecting');

      if (localStreamRef.current) {
        for (const track of localStreamRef.current.getTracks()) {
          pc.addTrack(track, localStreamRef.current);
        }
      }

      pc.onicecandidate = (evt) => {
        if (evt.candidate) {
          sendPayloadRef.current({
            type: 'voice_signal',
            targetId: remoteId,
            signal: { kind: 'ice', candidate: evt.candidate.toJSON() },
          });
        }
      };

      pc.onconnectionstatechange = () => {
        const st = pc.connectionState;
        connStatesRef.current.set(
          remoteId,
          st === 'connected' ? 'connected' : st === 'failed' || st === 'closed' ? 'disconnected' : 'connecting',
        );
        syncPeersState();
      };

      pc.ontrack = (evt) => {
        const stream = evt.streams[0] ?? new MediaStream([evt.track]);
        streamsMapRef.current.set(remoteId, stream);
        setRemoteStreams(new Map(streamsMapRef.current));
        attachAnalyser(remoteId, stream);
      };

      return pc;
    },
    [attachAnalyser, syncPeersState],
  );

  const flushPendingIce = useCallback(async (remoteId: string, pc: RTCPeerConnection) => {
    const queue = pendingIceRef.current.get(remoteId);
    if (!queue || queue.length === 0) return;
    pendingIceRef.current.delete(remoteId);
    for (const cand of queue) {
      try {
        await pc.addIceCandidate(new RTCIceCandidate(cand));
      } catch {
        // Ignore stale candidate
      }
    }
  }, []);

  const syncMeshWithPeers = useCallback(
    async (peers: VoicePeerSummary[]) => {
      latestPeersRef.current = peers;
      if (!joinedRef.current || !localStreamRef.current) {
        syncPeersState();
        return;
      }

      const activeSet = new Set(peers.map((p) => p.playerId));
      for (const remoteId of Array.from(pcsRef.current.keys())) {
        if (!activeSet.has(remoteId)) {
          closePeerConnection(remoteId);
        }
      }

      for (const peer of peers) {
        if (peer.playerId === myPlayerId) continue;
        const alreadyHadPc = pcsRef.current.has(peer.playerId);
        const pc = ensurePeerConnection(peer.playerId);
        if (pc && !alreadyHadPc && myPlayerId < peer.playerId) {
          try {
            const offer = await pc.createOffer();
            await pc.setLocalDescription(offer);
            if (pc.localDescription) {
              sendPayloadRef.current({
                type: 'voice_signal',
                targetId: peer.playerId,
                signal: { kind: 'offer', sdp: pc.localDescription.toJSON() },
              });
            }
          } catch {
            // Ignore transient offer failure
          }
        }
      }
      syncPeersState();
    },
    [closePeerConnection, ensurePeerConnection, myPlayerId, syncPeersState],
  );

  const handleIncomingMessage = useCallback(
    async (msg: Record<string, unknown>) => {
      const kind = String(msg.type ?? '');
      if (kind === 'uno_voice_peers' || kind === 'voice_peers') {
        const raw = Array.isArray(msg.peers) ? msg.peers : [];
        const list: VoicePeerSummary[] = raw
          .map((item) => {
            const p = item as Partial<VoicePeerSummary>;
            return {
              playerId: String(p.playerId ?? ''),
              name: String(p.name ?? 'Player'),
              muted: Boolean(p.muted),
            };
          })
          .filter((p) => Boolean(p.playerId));
        await syncMeshWithPeers(list);
        return;
      }

      if (kind === 'uno_voice_signal' || kind === 'voice_signal') {
        if (!joinedRef.current || !localStreamRef.current) return;
        const fromId = String(msg.fromId ?? '');
        const signal = msg.signal as VoiceSignalData | undefined;
        if (!fromId || fromId === myPlayerId || !signal) return;

        const pc = ensurePeerConnection(fromId);
        if (!pc) return;

        try {
          if (signal.kind === 'offer' && signal.sdp) {
            const polite = myPlayerId < fromId;
            if (pc.signalingState !== 'stable') {
              if (!polite) return;
              await pc.setLocalDescription({ type: 'rollback' });
            }
            await pc.setRemoteDescription(new RTCSessionDescription(signal.sdp));
            await flushPendingIce(fromId, pc);
            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);
            if (pc.localDescription) {
              sendPayloadRef.current({
                type: 'voice_signal',
                targetId: fromId,
                signal: { kind: 'answer', sdp: pc.localDescription.toJSON() },
              });
            }
          } else if (signal.kind === 'answer' && signal.sdp) {
            if (pc.signalingState === 'have-local-offer') {
              await pc.setRemoteDescription(new RTCSessionDescription(signal.sdp));
              await flushPendingIce(fromId, pc);
            }
          } else if (signal.kind === 'ice' && signal.candidate) {
            if (pc.remoteDescription) {
              await pc.addIceCandidate(new RTCIceCandidate(signal.candidate));
            } else {
              const queue = pendingIceRef.current.get(fromId) ?? [];
              queue.push(signal.candidate);
              pendingIceRef.current.set(fromId, queue);
            }
          }
        } catch {
          // Ignore malformed/stale RTC negotiation packet
        }
      }
    },
    [ensurePeerConnection, flushPendingIce, myPlayerId, syncMeshWithPeers],
  );

  const joinVoice = useCallback(async () => {
    if (joinedRef.current || joining) return;
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setError('Microphone voice chat is not supported in this browser.');
      return;
    }
    setJoining(true);
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      localStreamRef.current = stream;
      for (const track of stream.getAudioTracks()) {
        track.enabled = !micMutedRef.current;
      }
      joinedRef.current = true;
      setJoined(true);
      setJoining(false);
      attachAnalyser('local', stream);
      sendPayloadRef.current({ type: 'voice_join' });
      if (micMutedRef.current) {
        sendPayloadRef.current({ type: 'voice_mute', muted: true });
      }
      await syncMeshWithPeers(latestPeersRef.current);
    } catch (err) {
      setJoining(false);
      const msg =
        err instanceof Error && err.name === 'NotAllowedError'
          ? 'Microphone permission denied. Allow mic access to join voice chat.'
          : 'Could not access microphone.';
      setError(msg);
    }
  }, [attachAnalyser, joining, syncMeshWithPeers]);

  const toggleMicMute = useCallback(() => {
    setMicMuted((prev) => {
      const next = !prev;
      micMutedRef.current = next;
      if (localStreamRef.current) {
        for (const track of localStreamRef.current.getAudioTracks()) {
          track.enabled = !next;
        }
      }
      if (joinedRef.current) {
        sendPayloadRef.current({ type: 'voice_mute', muted: next });
      }
      return next;
    });
  }, []);

  const toggleDeafen = useCallback(() => {
    setDeafened((prev) => !prev);
  }, []);

  // Poll speaking levels while joined to voice
  useEffect(() => {
    if (!joined) return;
    const id = window.setInterval(() => {
      const speakingMap = new Map<string, boolean>();
      let localActive = false;
      const localEntry = analysersRef.current.get('local');
      if (localEntry && !micMutedRef.current) {
        localActive = computeRms(localEntry.analyser, localEntry.buf) > 0.025;
      }
      setIsSpeaking(localActive);
      speakingMap.set(myPlayerId, localActive);

      for (const peer of latestPeersRef.current) {
        if (peer.playerId === myPlayerId || peer.muted) continue;
        const entry = analysersRef.current.get(peer.playerId);
        if (entry) {
          speakingMap.set(peer.playerId, computeRms(entry.analyser, entry.buf) > 0.025);
        }
      }
      syncPeersState(speakingMap);
    }, 140);
    return () => window.clearInterval(id);
  }, [joined, myPlayerId, syncPeersState]);

  // Leave voice automatically if room changes or component unmounts
  useEffect(() => {
    if (!roomCode) {
      leaveVoice(false);
      latestPeersRef.current = [];
      setVoicePeers([]);
    }
  }, [roomCode, leaveVoice]);

  useEffect(() => {
    return () => {
      leaveVoice(true);
    };
  }, [leaveVoice]);

  return {
    joined,
    joining,
    micMuted,
    deafened,
    isSpeaking,
    error,
    voicePeers,
    remoteStreams,
    joinVoice,
    leaveVoice: () => leaveVoice(true),
    toggleMicMute,
    toggleDeafen,
    clearError: () => setError(null),
    handleIncomingMessage,
  };
}

/**
 * Connects to /ws/voice for Firebase RTDB/Firestore multiplayer rooms (Chess, Pong, TTT, etc.).
 */
export function useStandaloneRoomVoice(params: {
  roomCode: string | null;
  playerId: string;
  playerName: string;
}) {
  const { roomCode, playerId, playerName } = params;
  const wsRef = useRef<WebSocket | null>(null);
  const [wsReady, setWsReady] = useState(false);

  const sendPayload = useCallback((payload: VoiceOutboundPayload) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
    }
  }, []);

  const mesh = useVoiceMesh({
    roomCode,
    myPlayerId: playerId,
    myName: playerName,
    sendPayload,
  });

  const handleMsgRef = useRef(mesh.handleIncomingMessage);
  handleMsgRef.current = mesh.handleIncomingMessage;

  useEffect(() => {
    if (!roomCode || !playerId || typeof window === 'undefined') {
      setWsReady(false);
      return;
    }

    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(`${proto}//${window.location.host}/ws/voice`);
    wsRef.current = ws;

    ws.onopen = () => {
      setWsReady(true);
      ws.send(
        JSON.stringify({
          type: 'voice_room_join',
          roomCode: roomCode.trim().toUpperCase(),
          playerId,
          playerName: playerName || 'Player',
        }),
      );
    };

    ws.onmessage = (evt) => {
      try {
        const msg = JSON.parse(String(evt.data)) as Record<string, unknown>;
        void handleMsgRef.current(msg);
      } catch {
        // Ignore malformed message
      }
    };

    ws.onclose = () => {
      if (wsRef.current === ws) {
        wsRef.current = null;
        setWsReady(false);
      }
    };

    const pingTimer = window.setInterval(() => {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: 'ping' }));
      }
    }, 15000);

    return () => {
      window.clearInterval(pingTimer);
      setWsReady(false);
      if (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING) {
        ws.close();
      }
      if (wsRef.current === ws) {
        wsRef.current = null;
      }
    };
  }, [roomCode, playerId, playerName]);

  return {
    ...mesh,
    wsReady,
  };
}
