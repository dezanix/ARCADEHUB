import React, { useEffect, useRef } from 'react';
import { Headphones, HeadphoneOff, Loader2, Mic, MicOff, PhoneOff, Volume2 } from 'lucide-react';
import type { VoicePeerState } from '../multiplayer/useVoiceChat';

const RemoteVoiceAudio: React.FC<{ stream: MediaStream; deafened: boolean }> = ({
  stream,
  deafened,
}) => {
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;
    if (el.srcObject !== stream) {
      el.srcObject = stream;
    }
    el.muted = deafened;
    void el.play().catch(() => {});
  }, [stream, deafened]);

  return <audio ref={audioRef} autoPlay playsInline className="hidden" />;
};

export interface VoiceChatBarProps {
  joined: boolean;
  joining: boolean;
  micMuted: boolean;
  deafened: boolean;
  isSpeaking: boolean;
  error: string | null;
  voicePeers: VoicePeerState[];
  remoteStreams: Map<string, MediaStream>;
  myPlayerId: string;
  compact?: boolean;
  onJoin: () => void;
  onLeave: () => void;
  onToggleMute: () => void;
  onToggleDeafen: () => void;
  onClearError: () => void;
}

export const VoiceChatBar: React.FC<VoiceChatBarProps> = ({
  joined,
  joining,
  micMuted,
  deafened,
  isSpeaking,
  error,
  voicePeers,
  remoteStreams,
  myPlayerId,
  compact = false,
  onJoin,
  onLeave,
  onToggleMute,
  onToggleDeafen,
  onClearError,
}) => {
  const audioPlayers = Array.from(remoteStreams.entries()).map(([peerId, stream]) => (
    <RemoteVoiceAudio key={peerId} stream={stream} deafened={deafened} />
  ));

  return (
    <div
      className={`border-[3px] border-[#151515] bg-[#FFFDF5] ${
        compact ? 'px-2.5 py-1.5' : 'p-3 sm:px-4 sm:py-2.5'
      } space-y-1.5`}
    >
      {audioPlayers}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5 min-w-0">
          <span className="bg-[#151515] text-[#FFE600] px-2 py-0.5 font-mono text-[10px] sm:text-[11px] font-black uppercase flex items-center gap-1 shrink-0">
            <Volume2 className="w-3 h-3" /> VOICE ({voicePeers.length})
          </span>

          {voicePeers.length === 0 ? (
            <span className="font-mono text-[10px] sm:text-xs text-neutral-600">
              No one in voice yet
            </span>
          ) : (
            <div className="flex flex-wrap items-center gap-1">
              {voicePeers.map((peer) => {
                const activeSpeaking =
                  peer.playerId === myPlayerId ? isSpeaking && !micMuted : peer.speaking && !peer.muted;
                const peerMuted = peer.playerId === myPlayerId ? micMuted : peer.muted;
                return (
                  <span
                    key={peer.playerId}
                    className={`border-2 border-[#151515] px-1.5 py-0.5 font-mono text-[10px] font-bold flex items-center gap-1 transition-colors duration-150 ${
                      activeSpeaking
                        ? 'bg-[#70E000] text-[#151515]'
                        : peerMuted
                          ? 'bg-neutral-200 text-neutral-700'
                          : 'bg-white text-[#151515]'
                    }`}
                  >
                    {peerMuted ? (
                      <MicOff className="w-2.5 h-2.5 text-[#FF4545]" />
                    ) : (
                      <Mic className={`w-2.5 h-2.5 ${activeSpeaking ? 'text-[#151515]' : 'text-[#15803D]'}`} />
                    )}
                    <span className="truncate max-w-[80px] sm:max-w-[110px]">
                      {peer.playerId === myPlayerId ? 'You' : peer.name}
                    </span>
                  </span>
                );
              })}
            </div>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {!joined ? (
            <button
              type="button"
              onClick={onJoin}
              disabled={joining}
              className="nb-btn bg-[#70E000] text-[#151515] px-2.5 py-1 text-[11px] font-black flex items-center gap-1"
            >
              {joining ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Mic className="w-3.5 h-3.5" />}
              {joining ? 'Connecting...' : 'Join Voice'}
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={onToggleMute}
                aria-label={micMuted ? 'Unmute microphone' : 'Mute microphone'}
                className={`nb-btn px-2.5 py-1 text-[11px] font-black flex items-center gap-1 ${
                  micMuted ? 'bg-[#FF4545] text-white' : 'bg-[#FFE600] text-[#151515]'
                }`}
              >
                {micMuted ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                <span>{micMuted ? 'Muted' : 'Mic On'}</span>
              </button>
              <button
                type="button"
                onClick={onToggleDeafen}
                aria-label={deafened ? 'Undeafen audio' : 'Deafen audio'}
                title={deafened ? 'Unmute room audio' : 'Mute room audio'}
                className={`nb-btn p-1.5 ${deafened ? 'bg-[#FF4545] text-white' : 'bg-white text-[#151515]'}`}
              >
                {deafened ? <HeadphoneOff className="w-3.5 h-3.5" /> : <Headphones className="w-3.5 h-3.5" />}
              </button>
              <button
                type="button"
                onClick={onLeave}
                aria-label="Leave voice chat"
                className="nb-btn bg-[#151515] text-white px-2.5 py-1 text-[11px] font-black flex items-center gap-1"
              >
                <PhoneOff className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Leave</span>
              </button>
            </>
          )}
        </div>
      </div>

      {error && (
        <div className="bg-[#FF4545] text-white border-2 border-[#151515] px-2.5 py-1 text-[11px] font-bold flex items-center justify-between gap-2">
          <span>{error}</span>
          <button type="button" onClick={onClearError} className="underline shrink-0">
            Dismiss
          </button>
        </div>
      )}
    </div>
  );
};
