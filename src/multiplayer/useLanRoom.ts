import { useCallback, useEffect, useRef, useState } from 'react';
import {
  UnoPrivateRoomManager,
  sanitizeUnoLobby,
  type UnoPublicRoom,
} from '../games/unoServerRoom';
import { sanitizeUnoStateForPlayer, type UnoClientView, type UnoMatchOptions } from '../games/unoNoMercyEngine';
import {
  createInitialGameState,
  forfeitRacePlayer,
  generateRoomCode,
  getMaxPlayersForGame,
  initializeRaceRun,
  sanitizeRoomStateForClient,
  submitCrossMathSolve,
  submitSlidingSolve,
  type GameRoom,
  type RoomOptions,
} from './roomEngine';
import {
  compactLanSdp,
  createLanRtcPeer,
  decodeLanSignal,
  encodeLanSignal,
  expandLanSdp,
  gatherIceCandidatesQuick,
  normalizeLanServerWsUrl,
  type LanCreateConfig,
  type LanDiscoveredRoom,
  type LanGameId,
  type LanHostSummary,
  type LanTransportMode,
  type LanWirePacket,
} from './lanEngine';

const BC_CHANNEL_NAME = 'arcadehub-lan-v1';

interface P2pPeerSlot {
  inviteId: string;
  pc: RTCPeerConnection;
  dc: RTCDataChannel | null;
  playerId: string | null;
  playerName: string | null;
}

type GuestOutboundMsg =
  | { type: 'lan_hello'; playerId: string; playerName: string; password?: string }
  | { type: 'lan_toggle_ready' }
  | { type: 'lan_game_action'; action: Record<string, unknown> }
  | { type: 'lan_leave' };

type BcWireMsg =
  | { kind: 'bc_announce'; room: LanDiscoveredRoom; ts: number }
  | { kind: 'bc_remove'; code: string }
  | { kind: 'bc_join'; code: string; playerId: string; playerName: string; password?: string }
  | { kind: 'bc_action'; code: string; playerId: string; msg: GuestOutboundMsg }
  | { kind: 'bc_state'; code: string; targetPlayerId: string; packet: LanWirePacket }
  | { kind: 'bc_kicked'; code: string; targetPlayerId: string; reason: string };

export interface UseLanRoomResult {
  transportMode: LanTransportMode | null;
  activeGameId: LanGameId | null;
  roomCode: string | null;
  isHost: boolean;
  connected: boolean;
  connecting: boolean;
  error: string | null;
  kickedReason: string | null;
  unoRoom: UnoPublicRoom | null;
  unoGame: UnoClientView | null;
  raceRoom: GameRoom | null;
  discoveredRooms: LanDiscoveredRoom[];
  lanUrls: LanHostSummary;
  wsAvailable: boolean;
  pendingInvite: { inviteId: string; offerToken: string } | null;
  guestAnswerToken: string | null;
  hostP2pRoom: (config: LanCreateConfig) => Promise<boolean>;
  hostWsRoom: (config: LanCreateConfig, serverUrl?: string) => void;
  createQrInvite: () => Promise<string | null>;
  acceptGuestAnswer: (rawToken: string) => Promise<boolean>;
  joinWithQrOffer: (rawToken: string, password?: string) => Promise<string | null>;
  joinByCode: (code: string, options?: { password?: string; serverUrl?: string; preferWs?: boolean }) => void;
  refreshWsRooms: (serverUrl?: string) => void;
  toggleReady: () => void;
  updateOptions: (patch: { unoOptions?: Partial<UnoMatchOptions>; raceOptions?: RoomOptions }) => void;
  kickPlayer: (targetId: string) => void;
  startMatch: () => void;
  playAgain: () => void;
  sendAction: (action: Record<string, unknown>) => void;
  leaveRoom: () => void;
  clearError: () => void;
}

export function useLanRoom(
  playerId: string,
  playerName: string,
  filterGameId?: LanGameId,
): UseLanRoomResult {
  const [transportMode, setTransportMode] = useState<LanTransportMode | null>(null);
  const [activeGameId, setActiveGameId] = useState<LanGameId | null>(null);
  const [roomCode, setRoomCode] = useState<string | null>(null);
  const [isHost, setIsHost] = useState(false);
  const [connected, setConnected] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [kickedReason, setKickedReason] = useState<string | null>(null);

  const [unoRoom, setUnoRoom] = useState<UnoPublicRoom | null>(null);
  const [unoGame, setUnoGame] = useState<UnoClientView | null>(null);
  const [raceRoom, setRaceRoom] = useState<GameRoom | null>(null);

  const [discoveredRooms, setDiscoveredRooms] = useState<LanDiscoveredRoom[]>([]);
  const [lanUrls, setLanUrls] = useState<LanHostSummary>({ urls: [], port: 3000 });
  const [wsAvailable, setWsAvailable] = useState(false);

  const [pendingInvite, setPendingInvite] = useState<{ inviteId: string; offerToken: string } | null>(null);
  const [guestAnswerToken, setGuestAnswerToken] = useState<string | null>(null);

  // Host state refs
  const hostModeRef = useRef(false);
  const hostGameIdRef = useRef<LanGameId | null>(null);
  const hostCodeRef = useRef<string | null>(null);
  const hostPasswordRef = useRef<string | null>(null);
  const unoManagerRef = useRef<UnoPrivateRoomManager | null>(null);
  const raceRoomRef = useRef<GameRoom | null>(null);

  // WebRTC Peer refs
  const hostInvitesRef = useRef<Map<string, P2pPeerSlot>>(new Map());
  const hostPeersByPlayerRef = useRef<Map<string, P2pPeerSlot>>(new Map());
  const guestPcRef = useRef<RTCPeerConnection | null>(null);
  const guestDcRef = useRef<RTCDataChannel | null>(null);

  // BroadcastChannel refs
  const bcRef = useRef<BroadcastChannel | null>(null);
  const bcGuestIdsRef = useRef<Set<string>>(new Set());
  const discoveredMapRef = useRef<Map<string, LanDiscoveredRoom & { seenAt: number }>>(new Map());

  // WebSocket refs
  const wsRef = useRef<WebSocket | null>(null);
  const wsPingRef = useRef<number | null>(null);

  const cleanName = playerName.trim().slice(0, 20) || 'Player';

  const syncDiscoveredList = useCallback(() => {
    const now = Date.now();
    const list: LanDiscoveredRoom[] = [];
    for (const [k, v] of discoveredMapRef.current.entries()) {
      if (v.source === 'broadcast' && now - v.seenAt > 6500) {
        discoveredMapRef.current.delete(k);
        continue;
      }
      if (!filterGameId || v.gameId === filterGameId) {
        list.push({
          code: v.code,
          gameId: v.gameId,
          hostName: v.hostName,
          playersCount: v.playersCount,
          maxPlayers: v.maxPlayers,
          hasPassword: v.hasPassword,
          source: v.source,
        });
      }
    }
    setDiscoveredRooms(list);
  }, [filterGameId]);

  const fetchLanInfo = useCallback(async (customBaseUrl?: string) => {
    try {
      let base = '';
      if (customBaseUrl?.trim()) {
        const raw = customBaseUrl.trim();
        if (raw.startsWith('http://') || raw.startsWith('https://')) {
          base = new URL(raw).origin;
        } else if (raw.startsWith('ws://') || raw.startsWith('wss://')) {
          const u = new URL(raw);
          base = `${u.protocol === 'wss:' ? 'https:' : 'http:'}//${u.host}`;
        } else {
          base = `http://${raw.replace(/\/+$/, '')}`;
        }
      }
      const res = await fetch(`${base}/api/lan-info`, { signal: AbortSignal.timeout(1800) });
      if (!res.ok) return;
      const data = (await res.json()) as { ok?: boolean; urls?: string[]; port?: number };
      if (data.ok && Array.isArray(data.urls)) {
        setLanUrls({ urls: data.urls, port: Number(data.port ?? 3000) });
        setWsAvailable(true);
      }
    } catch {
      // Static hosting or no LAN Node server running
    }
  }, []);

  useEffect(() => {
    void fetchLanInfo();
  }, [fetchLanInfo]);

  // Helper: Broadcast authoritative state from in-browser Host to Host UI, WebRTC guests, and BroadcastChannel guests
  const broadcastHostState = useCallback(() => {
    const code = hostCodeRef.current;
    const gameId = hostGameIdRef.current;
    if (!hostModeRef.current || !code || !gameId) return;

    if (gameId === 'uno-no-mercy') {
      const mgr = unoManagerRef.current;
      const room = mgr?.getRoom(code);
      if (!room) return;
      const lobby = sanitizeUnoLobby(room);
      setUnoRoom(lobby);
      setUnoGame(room.game ? sanitizeUnoStateForPlayer(room.game, playerId) : null);
      setRaceRoom(null);

      for (const p of room.players) {
        if (p.id === playerId) continue;
        const packet: LanWirePacket = {
          type: 'lan_state',
          gameId: 'uno-no-mercy',
          unoRoom: lobby,
          unoGame: room.game ? sanitizeUnoStateForPlayer(room.game, p.id) : null,
          raceRoom: null,
        };
        const rtcPeer = hostPeersByPlayerRef.current.get(p.id);
        if (rtcPeer?.dc?.readyState === 'open') {
          try {
            rtcPeer.dc.send(JSON.stringify(packet));
          } catch {
            // ignore closed channel
          }
        }
        if (bcGuestIdsRef.current.has(p.id) && bcRef.current) {
          bcRef.current.postMessage({
            kind: 'bc_state',
            code,
            targetPlayerId: p.id,
            packet,
          } satisfies BcWireMsg);
        }
      }
      return;
    }

    const rRoom = raceRoomRef.current;
    if (!rRoom) return;
    const sanitized: GameRoom = {
      ...rRoom,
      players: rRoom.players.map((p) => ({ ...p })),
      state: sanitizeRoomStateForClient(rRoom),
    };
    setRaceRoom(sanitized);
    setUnoRoom(null);
    setUnoGame(null);

    const packet: LanWirePacket = {
      type: 'lan_state',
      gameId,
      unoRoom: null,
      unoGame: null,
      raceRoom: sanitized,
    };

    for (const p of rRoom.players) {
      if (p.playerId === playerId) continue;
      const rtcPeer = hostPeersByPlayerRef.current.get(p.playerId);
      if (rtcPeer?.dc?.readyState === 'open') {
        try {
          rtcPeer.dc.send(JSON.stringify(packet));
        } catch {
          // ignore
        }
      }
      if (bcGuestIdsRef.current.has(p.playerId) && bcRef.current) {
        bcRef.current.postMessage({
          kind: 'bc_state',
          code,
          targetPlayerId: p.playerId,
          packet,
        } satisfies BcWireMsg);
      }
    }
  }, [playerId]);

  const processGuestCommandOnHost = useCallback(
    (senderId: string, msg: GuestOutboundMsg, replyErr: (err: string) => void) => {
      const code = hostCodeRef.current;
      const gameId = hostGameIdRef.current;
      if (!hostModeRef.current || !code || !gameId) return;

      if (gameId === 'uno-no-mercy') {
        const mgr = unoManagerRef.current;
        if (!mgr) return;
        if (msg.type === 'lan_toggle_ready') {
          const res = mgr.toggleReady(code, senderId);
          if (!res.ok) replyErr(res.error);
          else broadcastHostState();
        } else if (msg.type === 'lan_game_action') {
          const res = mgr.applyGameAction(code, senderId, msg.action);
          if (!res.ok) replyErr(res.error);
          else broadcastHostState();
        } else if (msg.type === 'lan_leave') {
          mgr.leaveRoom(code, senderId);
          hostPeersByPlayerRef.current.delete(senderId);
          bcGuestIdsRef.current.delete(senderId);
          broadcastHostState();
        }
        return;
      }

      const room = raceRoomRef.current;
      if (!room) return;
      const actor = room.players.find((p) => p.playerId === senderId);
      if (!actor) return;

      if (msg.type === 'lan_toggle_ready') {
        if (room.status === 'waiting') {
          actor.ready = !actor.ready;
          broadcastHostState();
        }
      } else if (msg.type === 'lan_leave') {
        if (room.status === 'active') {
          forfeitRacePlayer(room, senderId);
        }
        room.players = room.players.filter((p) => p.playerId !== senderId);
        hostPeersByPlayerRef.current.delete(senderId);
        bcGuestIdsRef.current.delete(senderId);
        broadcastHostState();
      } else if (msg.type === 'lan_game_action') {
        if (msg.action.type === 'cross_math_solve' && room.gameId === 'cross-math') {
          const placements = Array.isArray(msg.action.placements)
            ? (msg.action.placements as { r: number; c: number; value: number }[])
            : [];
          const res = submitCrossMathSolve(room, senderId, placements);
          if (!res.ok) replyErr(res.error ?? 'Invalid solution');
          else broadcastHostState();
        } else if (msg.action.type === 'sliding_solve' && room.gameId === 'sliding-puzzle') {
          const moveIndices = Array.isArray(msg.action.moveIndices)
            ? (msg.action.moveIndices as number[])
            : [];
          const res = submitSlidingSolve(room, senderId, moveIndices);
          if (!res.ok) replyErr(res.error ?? 'Invalid solution');
          else broadcastHostState();
        }
      }
    },
    [broadcastHostState],
  );

  const admitGuestOnHost = useCallback(
    (
      guestId: string,
      guestName: string,
      password: string | undefined,
      replyErr: (err: string) => void,
    ): boolean => {
      const code = hostCodeRef.current;
      const gameId = hostGameIdRef.current;
      if (!hostModeRef.current || !code || !gameId) return false;

      if (gameId === 'uno-no-mercy') {
        const mgr = unoManagerRef.current;
        if (!mgr) return false;
        const res = mgr.joinRoom({
          code,
          playerId: guestId,
          playerName: guestName,
          password,
        });
        if (!res.ok) {
          replyErr(res.error);
          return false;
        }
        broadcastHostState();
        return true;
      }

      const room = raceRoomRef.current;
      if (!room) return false;
      if (hostPasswordRef.current && hostPasswordRef.current !== (password ?? '').trim()) {
        replyErr('Incorrect room password.');
        return false;
      }
      const existing = room.players.find((p) => p.playerId === guestId);
      if (existing) {
        existing.connected = true;
        existing.name = guestName.trim().slice(0, 20) || existing.name;
      } else {
        if (room.status !== 'waiting') {
          replyErr('Match has already started.');
          return false;
        }
        if (room.players.length >= room.maxPlayers) {
          replyErr('LAN room is full.');
          return false;
        }
        room.players.push({
          playerId: guestId,
          name: guestName.trim().slice(0, 20) || `Player ${room.players.length + 1}`,
          role: 'guest',
          ready: false,
          connected: true,
          joinedAt: Date.now(),
        });
      }
      broadcastHostState();
      return true;
    },
    [broadcastHostState],
  );

  const cleanupAllConnections = useCallback(() => {
    if (hostModeRef.current && hostCodeRef.current && bcRef.current) {
      bcRef.current.postMessage({ kind: 'bc_remove', code: hostCodeRef.current } satisfies BcWireMsg);
    }
    if (transportMode === 'broadcast' && roomCode && !hostModeRef.current && bcRef.current) {
      bcRef.current.postMessage({
        kind: 'bc_action',
        code: roomCode,
        playerId,
        msg: { type: 'lan_leave' },
      } satisfies BcWireMsg);
    }
    if (guestDcRef.current) {
      try {
        if (guestDcRef.current.readyState === 'open') {
          guestDcRef.current.send(JSON.stringify({ type: 'lan_leave' } satisfies GuestOutboundMsg));
        }
        guestDcRef.current.close();
      } catch {
        // ignore
      }
      guestDcRef.current = null;
    }
    if (guestPcRef.current) {
      try {
        guestPcRef.current.close();
      } catch {
        // ignore
      }
      guestPcRef.current = null;
    }
    for (const slot of hostInvitesRef.current.values()) {
      try {
        slot.dc?.close();
        slot.pc.close();
      } catch {
        // ignore
      }
    }
    hostInvitesRef.current.clear();
    for (const slot of hostPeersByPlayerRef.current.values()) {
      try {
        slot.dc?.close();
        slot.pc.close();
      } catch {
        // ignore
      }
    }
    hostPeersByPlayerRef.current.clear();

    if (wsPingRef.current !== null) {
      window.clearInterval(wsPingRef.current);
      wsPingRef.current = null;
    }
    if (wsRef.current) {
      try {
        if (wsRef.current.readyState === WebSocket.OPEN) {
          wsRef.current.send(JSON.stringify({ type: 'lan_leave_room' }));
        }
        wsRef.current.close();
      } catch {
        // ignore
      }
      wsRef.current = null;
    }

    hostModeRef.current = false;
    hostGameIdRef.current = null;
    hostCodeRef.current = null;
    hostPasswordRef.current = null;
    unoManagerRef.current = null;
    raceRoomRef.current = null;
    bcGuestIdsRef.current.clear();

    setTransportMode(null);
    setActiveGameId(null);
    setRoomCode(null);
    setIsHost(false);
    setConnected(false);
    setConnecting(false);
    setUnoRoom(null);
    setUnoGame(null);
    setRaceRoom(null);
    setPendingInvite(null);
    setGuestAnswerToken(null);
  }, [playerId, roomCode, transportMode]);

  useEffect(() => {
    return () => {
      cleanupAllConnections();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // BroadcastChannel setup (same-device tab discovery & instant play)
  useEffect(() => {
    if (typeof window === 'undefined' || typeof BroadcastChannel === 'undefined') return;
    const bc = new BroadcastChannel(BC_CHANNEL_NAME);
    bcRef.current = bc;

    bc.onmessage = (ev: MessageEvent<BcWireMsg>) => {
      const msg = ev.data;
      if (!msg || typeof msg !== 'object') return;

      if (msg.kind === 'bc_announce') {
        if (msg.room.code !== hostCodeRef.current) {
          discoveredMapRef.current.set(`bc:${msg.room.code}`, { ...msg.room, seenAt: Date.now() });
          syncDiscoveredList();
        }
        return;
      }

      if (msg.kind === 'bc_remove') {
        discoveredMapRef.current.delete(`bc:${msg.code}`);
        syncDiscoveredList();
        return;
      }

      if (msg.kind === 'bc_join' && hostModeRef.current && msg.code === hostCodeRef.current) {
        const ok = admitGuestOnHost(msg.playerId, msg.playerName, msg.password, (err) => {
          bc.postMessage({
            kind: 'bc_state',
            code: msg.code,
            targetPlayerId: msg.playerId,
            packet: { type: 'lan_error', error: err },
          } satisfies BcWireMsg);
        });
        if (ok) {
          bcGuestIdsRef.current.add(msg.playerId);
          broadcastHostState();
        }
        return;
      }

      if (msg.kind === 'bc_action' && hostModeRef.current && msg.code === hostCodeRef.current) {
        processGuestCommandOnHost(msg.playerId, msg.msg, (err) => {
          bc.postMessage({
            kind: 'bc_state',
            code: msg.code,
            targetPlayerId: msg.playerId,
            packet: { type: 'lan_error', error: err },
          } satisfies BcWireMsg);
        });
        return;
      }

      if (msg.kind === 'bc_state' && !hostModeRef.current && msg.targetPlayerId === playerId) {
        const pkt = msg.packet;
        if (pkt.type === 'lan_error') {
          setError(pkt.error);
          setConnecting(false);
        } else if (pkt.type === 'lan_state') {
          setTransportMode('broadcast');
          setActiveGameId(pkt.gameId);
          setRoomCode(msg.code);
          setIsHost(false);
          setConnected(true);
          setConnecting(false);
          setError(null);
          setUnoRoom(pkt.unoRoom ?? null);
          setUnoGame(pkt.unoGame ?? null);
          setRaceRoom(pkt.raceRoom ?? null);
        }
        return;
      }

      if (msg.kind === 'bc_kicked' && !hostModeRef.current && msg.targetPlayerId === playerId) {
        setKickedReason(msg.reason);
        cleanupAllConnections();
      }
    };

    const pruneTimer = window.setInterval(syncDiscoveredList, 3000);
    return () => {
      window.clearInterval(pruneTimer);
      bc.close();
      bcRef.current = null;
    };
  }, [
    admitGuestOnHost,
    broadcastHostState,
    cleanupAllConnections,
    playerId,
    processGuestCommandOnHost,
    syncDiscoveredList,
  ]);

  // Host BroadcastChannel room announcement + UNO 500ms timer ticks
  useEffect(() => {
    if (!isHost || !roomCode || !activeGameId || transportMode === 'ws') return;

    const announce = () => {
      if (!bcRef.current || !hostModeRef.current) return;
      if (activeGameId === 'uno-no-mercy') {
        const r = unoManagerRef.current?.getRoom(roomCode);
        if (r && r.status === 'waiting') {
          bcRef.current.postMessage({
            kind: 'bc_announce',
            room: {
              code: r.code,
              gameId: 'uno-no-mercy',
              hostName: cleanName,
              playersCount: r.players.length,
              maxPlayers: r.options.maxPlayers,
              hasPassword: Boolean(r.password),
              source: 'broadcast',
            },
            ts: Date.now(),
          } satisfies BcWireMsg);
        }
      } else {
        const r = raceRoomRef.current;
        if (r && r.status === 'waiting') {
          bcRef.current.postMessage({
            kind: 'bc_announce',
            room: {
              code: r.code,
              gameId: activeGameId,
              hostName: cleanName,
              playersCount: r.players.length,
              maxPlayers: r.maxPlayers,
              hasPassword: Boolean(hostPasswordRef.current),
              source: 'broadcast',
            },
            ts: Date.now(),
          } satisfies BcWireMsg);
        }
      }
    };

    announce();
    const annTimer = window.setInterval(announce, 2000);
    const unoTick = window.setInterval(() => {
      if (activeGameId === 'uno-no-mercy' && unoManagerRef.current) {
        const changed = unoManagerRef.current.tickTimers(Date.now());
        if (changed.length > 0) {
          broadcastHostState();
        }
      }
    }, 500);

    return () => {
      window.clearInterval(annTimer);
      window.clearInterval(unoTick);
    };
  }, [activeGameId, broadcastHostState, cleanName, isHost, roomCode, transportMode]);

  // Helper: wire an RTCPeerConnection slot on Host
  const wireHostDataChannel = useCallback(
    (slot: P2pPeerSlot, dc: RTCDataChannel) => {
      slot.dc = dc;
      dc.onmessage = (ev) => {
        try {
          const msg = JSON.parse(String(ev.data)) as GuestOutboundMsg;
          if (msg.type === 'lan_hello') {
            slot.playerId = msg.playerId;
            slot.playerName = msg.playerName;
            const ok = admitGuestOnHost(msg.playerId, msg.playerName, msg.password, (err) => {
              if (dc.readyState === 'open') {
                dc.send(JSON.stringify({ type: 'lan_error', error: err } satisfies LanWirePacket));
              }
            });
            if (ok) {
              hostPeersByPlayerRef.current.set(msg.playerId, slot);
              broadcastHostState();
            }
          } else if (slot.playerId) {
            processGuestCommandOnHost(slot.playerId, msg, (err) => {
              if (dc.readyState === 'open') {
                dc.send(JSON.stringify({ type: 'lan_error', error: err } satisfies LanWirePacket));
              }
            });
          }
        } catch {
          // ignore invalid frame
        }
      };
      dc.onclose = () => {
        if (!slot.playerId || !hostModeRef.current || !hostCodeRef.current) return;
        const gId = slot.playerId;
        hostPeersByPlayerRef.current.delete(gId);
        if (hostGameIdRef.current === 'uno-no-mercy' && unoManagerRef.current) {
          unoManagerRef.current.handleDisconnect(hostCodeRef.current, gId);
          broadcastHostState();
        }
      };
    },
    [admitGuestOnHost, broadcastHostState, processGuestCommandOnHost],
  );

  // Create Host QR Invite Token for next Hotspot P2P guest
  const createQrInvite = useCallback(async (): Promise<string | null> => {
    const code = hostCodeRef.current;
    const gameId = hostGameIdRef.current;
    if (!hostModeRef.current || !code || !gameId) {
      setError('Start a LAN Hotspot room first.');
      return null;
    }

    const inviteId = Math.random().toString(36).slice(2, 8).toUpperCase();
    const pc = createLanRtcPeer();
    const dc = pc.createDataChannel('lan', { ordered: true });
    const slot: P2pPeerSlot = { inviteId, pc, dc, playerId: null, playerName: null };
    wireHostDataChannel(slot, dc);
    hostInvitesRef.current.set(inviteId, slot);

    try {
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      await gatherIceCandidatesQuick(pc, 1400);
      const finalSdp = pc.localDescription?.sdp ?? offer.sdp ?? '';
      const token = encodeLanSignal({
        v: 1,
        t: 'o',
        g: gameId,
        c: code,
        i: inviteId,
        p: playerId,
        n: cleanName,
        pwd: hostPasswordRef.current ? '1' : undefined,
        s: compactLanSdp(finalSdp),
      });
      setPendingInvite({ inviteId, offerToken: token });
      setError(null);
      return token;
    } catch {
      hostInvitesRef.current.delete(inviteId);
      pc.close();
      setError('Could not create Hotspot P2P invite token.');
      return null;
    }
  }, [cleanName, playerId, wireHostDataChannel]);

  // Start Hotspot / Direct P2P Host Room (works 100% offline with zero server!)
  const hostP2pRoom = useCallback(
    async (config: LanCreateConfig): Promise<boolean> => {
      cleanupAllConnections();
      setError(null);
      setKickedReason(null);

      hostModeRef.current = true;
      hostGameIdRef.current = config.gameId;
      hostPasswordRef.current = config.password?.trim() ? config.password.trim().slice(0, 32) : null;

      let code = generateRoomCode();
      if (config.gameId === 'uno-no-mercy') {
        const mgr = new UnoPrivateRoomManager();
        const res = mgr.createRoom({
          playerId,
          playerName: cleanName,
          password: hostPasswordRef.current ?? undefined,
          options: config.unoOptions,
        });
        if (!res.ok) {
          setError(res.error);
          cleanupAllConnections();
          return false;
        }
        code = res.room.code;
        unoManagerRef.current = mgr;
      } else {
        const opts: RoomOptions = config.raceOptions ?? {};
        const room: GameRoom = {
          code,
          gameId: config.gameId,
          isPrivate: true,
          maxPlayers: getMaxPlayersForGame(config.gameId),
          options: opts,
          status: 'waiting',
          countdown: 0,
          players: [
            {
              playerId,
              name: cleanName,
              role: 'host',
              ready: true,
              connected: true,
              joinedAt: Date.now(),
            },
          ],
          winnerRole: null,
          rematchVotes: [],
          state: createInitialGameState(config.gameId, opts),
          createdAt: Date.now(),
          updatedAt: Date.now(),
        };
        raceRoomRef.current = room;
      }

      hostCodeRef.current = code;
      setTransportMode('p2p');
      setActiveGameId(config.gameId);
      setRoomCode(code);
      setIsHost(true);
      setConnected(true);
      setConnecting(false);

      broadcastHostState();
      await createQrInvite();
      return true;
    },
    [broadcastHostState, cleanName, cleanupAllConnections, createQrInvite, playerId],
  );

  // Host accepts Guest's scanned/pasted Answer token (ARC-A:...)
  const acceptGuestAnswer = useCallback(async (rawToken: string): Promise<boolean> => {
    const decoded = decodeLanSignal(rawToken);
    if (!decoded || decoded.t !== 'a') {
      setError('Invalid Guest Reply QR/Token. Ask your friend for their ARC-A reply code.');
      return false;
    }
    if (!hostModeRef.current || decoded.c !== hostCodeRef.current) {
      setError(`This reply belongs to room ${decoded.c}, not ${hostCodeRef.current ?? 'current room'}.`);
      return false;
    }
    const slot = hostInvitesRef.current.get(decoded.i);
    if (!slot) {
      setError('Invite slot expired or already paired. Tap "New Guest QR Invite" to pair another friend.');
      return false;
    }
    try {
      await slot.pc.setRemoteDescription({
        type: 'answer',
        sdp: expandLanSdp(decoded.s),
      });
      hostInvitesRef.current.delete(decoded.i);
      setPendingInvite(null);
      setError(null);
      return true;
    } catch {
      setError('Could not finalize P2P handshake with guest.');
      return false;
    }
  }, []);

  // Guest scans/pastes Host's Offer token (ARC-O:...) and produces Answer token (ARC-A:...)
  const joinWithQrOffer = useCallback(
    async (rawToken: string, password?: string): Promise<string | null> => {
      const decoded = decodeLanSignal(rawToken);
      if (!decoded || decoded.t !== 'o') {
        setError('Invalid Host QR/Invite token. Scan or paste an ARC-O room invite.');
        return null;
      }

      cleanupAllConnections();
      setError(null);
      setKickedReason(null);
      setConnecting(true);

      const pc = createLanRtcPeer();
      guestPcRef.current = pc;

      pc.ondatachannel = (ev) => {
        const dc = ev.channel;
        guestDcRef.current = dc;
        dc.onopen = () => {
          setTransportMode('p2p');
          setActiveGameId(decoded.g);
          setRoomCode(decoded.c);
          setIsHost(false);
          setConnected(true);
          setConnecting(false);
          setGuestAnswerToken(null);
          dc.send(
            JSON.stringify({
              type: 'lan_hello',
              playerId,
              playerName: cleanName,
              password,
            } satisfies GuestOutboundMsg),
          );
        };
        dc.onmessage = (msgEv) => {
          try {
            const pkt = JSON.parse(String(msgEv.data)) as LanWirePacket;
            if (pkt.type === 'lan_error') {
              setError(pkt.error);
              setConnecting(false);
            } else if (pkt.type === 'lan_kicked') {
              setKickedReason(pkt.reason);
              cleanupAllConnections();
            } else if (pkt.type === 'lan_state') {
              setTransportMode('p2p');
              setActiveGameId(pkt.gameId);
              setRoomCode(decoded.c);
              setConnected(true);
              setConnecting(false);
              setError(null);
              setUnoRoom(pkt.unoRoom ?? null);
              setUnoGame(pkt.unoGame ?? null);
              setRaceRoom(pkt.raceRoom ?? null);
            }
          } catch {
            // ignore
          }
        };
        dc.onclose = () => {
          setConnected(false);
        };
      };

      try {
        await pc.setRemoteDescription({
          type: 'offer',
          sdp: expandLanSdp(decoded.s),
        });
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        await gatherIceCandidatesQuick(pc, 1400);
        const finalSdp = pc.localDescription?.sdp ?? answer.sdp ?? '';
        const answerToken = encodeLanSignal({
          v: 1,
          t: 'a',
          g: decoded.g,
          c: decoded.c,
          i: decoded.i,
          p: playerId,
          n: cleanName,
          s: compactLanSdp(finalSdp),
        });
        setGuestAnswerToken(answerToken);
        setActiveGameId(decoded.g);
        setRoomCode(decoded.c);
        setTransportMode('p2p');
        setConnecting(false);
        return answerToken;
      } catch {
        cleanupAllConnections();
        setError('Could not process Hotspot QR invite. Try generating a fresh QR.');
        return null;
      }
    },
    [cleanName, cleanupAllConnections, playerId],
  );

  // Open WebSocket connection to Local Wi-Fi Node relay (/ws/lan)
  const openWsAndSend = useCallback(
    (serverUrl: string | undefined, onOpenPayload: Record<string, unknown>, isHostingRoom: boolean) => {
      cleanupAllConnections();
      setError(null);
      setKickedReason(null);
      setConnecting(true);

      const wsUrl = normalizeLanServerWsUrl(serverUrl);
      if (serverUrl?.trim()) {
        void fetchLanInfo(serverUrl);
      }

      let ws: WebSocket;
      try {
        ws = new WebSocket(wsUrl);
      } catch {
        setConnecting(false);
        setError('Invalid Wi-Fi server address. Example: 192.168.43.1:3000');
        return;
      }

      wsRef.current = ws;
      setTransportMode('ws');
      setIsHost(isHostingRoom);

      ws.onopen = () => {
        setWsAvailable(true);
        setConnected(true);
        ws.send(JSON.stringify(onOpenPayload));
        wsPingRef.current = window.setInterval(() => {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'lan_ping' }));
          }
        }, 15000);
      };

      ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(String(ev.data)) as Record<string, unknown>;
          const kind = String(msg.type ?? '');
          if (kind === 'lan_rooms' && Array.isArray(msg.rooms)) {
            const incoming = msg.rooms as LanDiscoveredRoom[];
            for (const key of discoveredMapRef.current.keys()) {
              if (key.startsWith('ws:')) discoveredMapRef.current.delete(key);
            }
            for (const r of incoming) {
              discoveredMapRef.current.set(`ws:${r.code}`, { ...r, seenAt: Date.now() });
            }
            syncDiscoveredList();
          } else if (kind === 'lan_error') {
            setError(String(msg.error ?? 'LAN server error'));
            setConnecting(false);
          } else if (kind === 'lan_kicked') {
            setKickedReason(String(msg.reason ?? 'Removed by LAN Host.'));
            cleanupAllConnections();
          } else if (kind === 'lan_left') {
            cleanupAllConnections();
          } else if (kind === 'lan_state') {
            const gId = msg.gameId as LanGameId;
            const uRoom = (msg.unoRoom as UnoPublicRoom | null) ?? null;
            const uGame = (msg.unoGame as UnoClientView | null) ?? null;
            const rRoom = (msg.raceRoom as GameRoom | null) ?? null;
            setTransportMode('ws');
            setActiveGameId(gId);
            setRoomCode(uRoom?.code ?? rRoom?.code ?? null);
            const amHost =
              gId === 'uno-no-mercy'
                ? uRoom?.hostId === playerId
                : rRoom?.players.some((p) => p.playerId === playerId && p.role === 'host') ?? false;
            setIsHost(amHost);
            setConnected(true);
            setConnecting(false);
            setError(null);
            setUnoRoom(uRoom);
            setUnoGame(uGame);
            setRaceRoom(rRoom);
          }
        } catch {
          // ignore
        }
      };

      ws.onerror = () => {
        setConnecting(false);
        setConnected(false);
        setError('Could not reach Local Wi-Fi Server (/ws/lan). Use Hotspot QR P2P instead if playing without a local server.');
      };

      ws.onclose = () => {
        setConnected(false);
        setConnecting(false);
      };
    },
    [cleanupAllConnections, fetchLanInfo, playerId, syncDiscoveredList],
  );

  const hostWsRoom = useCallback(
    (config: LanCreateConfig, serverUrl?: string) => {
      openWsAndSend(
        serverUrl,
        {
          type: 'lan_create_room',
          gameId: config.gameId,
          playerId,
          playerName: cleanName,
          password: config.password,
          unoOptions: config.unoOptions,
          raceOptions: config.raceOptions,
        },
        true,
      );
    },
    [cleanName, openWsAndSend, playerId],
  );

  const refreshWsRooms = useCallback(
    (serverUrl?: string) => {
      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ type: 'lan_list_rooms' }));
        return;
      }
      const wsUrl = normalizeLanServerWsUrl(serverUrl);
      try {
        const probe = new WebSocket(wsUrl);
        probe.onopen = () => {
          setWsAvailable(true);
          probe.send(JSON.stringify({ type: 'lan_list_rooms' }));
        };
        probe.onmessage = (ev) => {
          try {
            const msg = JSON.parse(String(ev.data)) as { type?: string; rooms?: LanDiscoveredRoom[] };
            if (msg.type === 'lan_rooms' && Array.isArray(msg.rooms)) {
              for (const key of discoveredMapRef.current.keys()) {
                if (key.startsWith('ws:')) discoveredMapRef.current.delete(key);
              }
              for (const r of msg.rooms) {
                discoveredMapRef.current.set(`ws:${r.code}`, { ...r, seenAt: Date.now() });
              }
              syncDiscoveredList();
              probe.close();
            }
          } catch {
            probe.close();
          }
        };
        probe.onerror = () => probe.close();
      } catch {
        // ignore probe failures
      }
    },
    [syncDiscoveredList],
  );

  const joinByCode = useCallback(
    (code: string, options?: { password?: string; serverUrl?: string; preferWs?: boolean }) => {
      const cleanCode = code.trim().toUpperCase();
      if (!cleanCode) return;

      const hasBcMatch = discoveredMapRef.current.has(`bc:${cleanCode}`);
      if (hasBcMatch && !options?.preferWs && bcRef.current) {
        cleanupAllConnections();
        setConnecting(true);
        setError(null);
        setKickedReason(null);
        setTransportMode('broadcast');
        setRoomCode(cleanCode);
        bcRef.current.postMessage({
          kind: 'bc_join',
          code: cleanCode,
          playerId,
          playerName: cleanName,
          password: options?.password,
        } satisfies BcWireMsg);
        return;
      }

      openWsAndSend(
        options?.serverUrl,
        {
          type: 'lan_join_room',
          code: cleanCode,
          playerId,
          playerName: cleanName,
          password: options?.password,
        },
        false,
      );
    },
    [cleanName, cleanupAllConnections, openWsAndSend, playerId],
  );

  // Room controls (Host & Guest)
  const toggleReady = useCallback(() => {
    if (transportMode === 'ws' && wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'lan_toggle_ready' }));
      return;
    }
    if (hostModeRef.current && hostCodeRef.current) {
      if (hostGameIdRef.current === 'uno-no-mercy' && unoManagerRef.current) {
        const res = unoManagerRef.current.toggleReady(hostCodeRef.current, playerId);
        if (!res.ok) setError(res.error);
        else broadcastHostState();
      } else if (raceRoomRef.current && raceRoomRef.current.status === 'waiting') {
        const me = raceRoomRef.current.players.find((p) => p.playerId === playerId);
        if (me) {
          me.ready = !me.ready;
          broadcastHostState();
        }
      }
      return;
    }
    if (transportMode === 'p2p' && guestDcRef.current?.readyState === 'open') {
      guestDcRef.current.send(JSON.stringify({ type: 'lan_toggle_ready' } satisfies GuestOutboundMsg));
      return;
    }
    if (transportMode === 'broadcast' && bcRef.current && roomCode) {
      bcRef.current.postMessage({
        kind: 'bc_action',
        code: roomCode,
        playerId,
        msg: { type: 'lan_toggle_ready' },
      } satisfies BcWireMsg);
    }
  }, [broadcastHostState, playerId, roomCode, transportMode]);

  const updateOptions = useCallback(
    (patch: { unoOptions?: Partial<UnoMatchOptions>; raceOptions?: RoomOptions }) => {
      if (transportMode === 'ws' && wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ type: 'lan_update_options', ...patch }));
        return;
      }
      if (!hostModeRef.current || !hostCodeRef.current) return;
      if (hostGameIdRef.current === 'uno-no-mercy' && unoManagerRef.current && patch.unoOptions) {
        const res = unoManagerRef.current.updateOptions(hostCodeRef.current, playerId, patch.unoOptions);
        if (!res.ok) setError(res.error);
        else broadcastHostState();
      } else if (raceRoomRef.current && raceRoomRef.current.status === 'waiting' && patch.raceOptions) {
        raceRoomRef.current.options = { ...(raceRoomRef.current.options ?? {}), ...patch.raceOptions };
        raceRoomRef.current.state = createInitialGameState(raceRoomRef.current.gameId, raceRoomRef.current.options);
        broadcastHostState();
      }
    },
    [broadcastHostState, playerId, transportMode],
  );

  const kickPlayer = useCallback(
    (targetId: string) => {
      if (transportMode === 'ws' && wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ type: 'lan_kick_player', targetId }));
        return;
      }
      if (!hostModeRef.current || !hostCodeRef.current) return;
      const reason = 'Removed by LAN Host.';
      if (hostGameIdRef.current === 'uno-no-mercy' && unoManagerRef.current) {
        const res = unoManagerRef.current.kickPlayer(hostCodeRef.current, playerId, targetId);
        if (!res.ok) {
          setError(res.error);
          return;
        }
      } else if (raceRoomRef.current && raceRoomRef.current.status === 'waiting' && targetId !== playerId) {
        raceRoomRef.current.players = raceRoomRef.current.players.filter((p) => p.playerId !== targetId);
      }
      const peer = hostPeersByPlayerRef.current.get(targetId);
      if (peer?.dc?.readyState === 'open') {
        peer.dc.send(JSON.stringify({ type: 'lan_kicked', reason } satisfies LanWirePacket));
        peer.dc.close();
      }
      peer?.pc.close();
      hostPeersByPlayerRef.current.delete(targetId);
      if (bcGuestIdsRef.current.has(targetId) && bcRef.current) {
        bcRef.current.postMessage({
          kind: 'bc_kicked',
          code: hostCodeRef.current,
          targetPlayerId: targetId,
          reason,
        } satisfies BcWireMsg);
        bcGuestIdsRef.current.delete(targetId);
      }
      broadcastHostState();
    },
    [broadcastHostState, playerId, transportMode],
  );

  const startMatch = useCallback(() => {
    if (transportMode === 'ws' && wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'lan_start_match' }));
      return;
    }
    if (!hostModeRef.current || !hostCodeRef.current) return;
    if (hostGameIdRef.current === 'uno-no-mercy' && unoManagerRef.current) {
      const res = unoManagerRef.current.startMatch(hostCodeRef.current, playerId);
      if (!res.ok) setError(res.error);
      else broadcastHostState();
    } else if (raceRoomRef.current) {
      const r = raceRoomRef.current;
      if (r.players.length < 2) {
        setError('Need at least 2 players to start the LAN race.');
        return;
      }
      r.state = createInitialGameState(r.gameId, r.options ?? {});
      initializeRaceRun(r);
      r.status = 'active';
      broadcastHostState();
    }
  }, [broadcastHostState, playerId, transportMode]);

  const playAgain = useCallback(() => {
    if (transportMode === 'ws' && wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'lan_play_again' }));
      return;
    }
    if (!hostModeRef.current || !hostCodeRef.current) return;
    if (hostGameIdRef.current === 'uno-no-mercy' && unoManagerRef.current) {
      const res = unoManagerRef.current.playAgain(hostCodeRef.current, playerId);
      if (!res.ok) setError(res.error);
      else broadcastHostState();
    } else if (raceRoomRef.current) {
      const r = raceRoomRef.current;
      r.state = createInitialGameState(r.gameId, r.options ?? {});
      initializeRaceRun(r);
      r.status = 'active';
      r.winnerRole = null;
      broadcastHostState();
    }
  }, [broadcastHostState, playerId, transportMode]);

  const sendAction = useCallback(
    (action: Record<string, unknown>) => {
      if (transportMode === 'ws' && wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ type: 'lan_game_action', action }));
        return;
      }
      if (hostModeRef.current && hostCodeRef.current) {
        processGuestCommandOnHost(playerId, { type: 'lan_game_action', action }, (err) => setError(err));
        return;
      }
      if (transportMode === 'p2p' && guestDcRef.current?.readyState === 'open') {
        guestDcRef.current.send(
          JSON.stringify({ type: 'lan_game_action', action } satisfies GuestOutboundMsg),
        );
        return;
      }
      if (transportMode === 'broadcast' && bcRef.current && roomCode) {
        bcRef.current.postMessage({
          kind: 'bc_action',
          code: roomCode,
          playerId,
          msg: { type: 'lan_game_action', action },
        } satisfies BcWireMsg);
      }
    },
    [playerId, processGuestCommandOnHost, roomCode, transportMode],
  );

  return {
    transportMode,
    activeGameId,
    roomCode,
    isHost,
    connected,
    connecting,
    error,
    kickedReason,
    unoRoom,
    unoGame,
    raceRoom,
    discoveredRooms,
    lanUrls,
    wsAvailable,
    pendingInvite,
    guestAnswerToken,
    hostP2pRoom,
    hostWsRoom,
    createQrInvite,
    acceptGuestAnswer,
    joinWithQrOffer,
    joinByCode,
    refreshWsRooms,
    toggleReady,
    updateOptions,
    kickPlayer,
    startMatch,
    playAgain,
    sendAction,
    leaveRoom: cleanupAllConnections,
    clearError: () => {
      setError(null);
      setKickedReason(null);
    },
  };
}
