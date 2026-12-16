import { useCallback, useEffect, useRef, useState } from 'react';
import { useVoiceMesh } from '../multiplayer/useVoiceChat';
import type { UnoClientView, UnoMatchOptions } from './unoNoMercyEngine';
import type { UnoPublicRoom } from './unoServerRoom';

export interface UnoOnlineState {
  connected: boolean;
  connecting: boolean;
  room: UnoPublicRoom | null;
  game: UnoClientView | null;
  error: string | null;
  kickedReason: string | null;
}

export function useUnoOnlineRoom(playerId: string, playerName: string) {
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectRoomRef = useRef<{ code: string; password?: string } | null>(null);
  const [state, setState] = useState<UnoOnlineState>({
    connected: false,
    connecting: false,
    room: null,
    game: null,
    error: null,
    kickedReason: null,
  });

  const sendRaw = useCallback((payload: Record<string, unknown>) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
      return true;
    }
    return false;
  }, []);

  const voice = useVoiceMesh({
    roomCode: state.room?.code ?? null,
    myPlayerId: playerId,
    myName: playerName,
    sendPayload: (payload) => {
      sendRaw(payload as unknown as Record<string, unknown>);
    },
  });

  const handleVoiceMsgRef = useRef(voice.handleIncomingMessage);
  handleVoiceMsgRef.current = voice.handleIncomingMessage;

  const connectSocket = useCallback(
    (onOpenSend?: () => void) => {
      if (typeof window === 'undefined') return;
      const existing = wsRef.current;
      if (existing && existing.readyState === WebSocket.OPEN) {
        onOpenSend?.();
        return;
      }
      if (existing && existing.readyState === WebSocket.CONNECTING) {
        existing.addEventListener('open', () => onOpenSend?.(), { once: true });
        return;
      }

      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const url = `${proto}//${window.location.host}/ws/uno`;
      setState((prev) => ({ ...prev, connecting: true, error: null, kickedReason: null }));

      const ws = new WebSocket(url);
      wsRef.current = ws;

      ws.onopen = () => {
        setState((prev) => ({ ...prev, connected: true, connecting: false, error: null }));
        if (onOpenSend) {
          onOpenSend();
        } else if (reconnectRoomRef.current) {
          ws.send(
            JSON.stringify({
              type: 'join_room',
              code: reconnectRoomRef.current.code,
              playerId,
              playerName,
              password: reconnectRoomRef.current.password,
            }),
          );
        }
      };

      ws.onmessage = (evt) => {
        try {
          const msg = JSON.parse(String(evt.data)) as Record<string, unknown>;
          if (msg.type === 'uno_room_state') {
            const nextRoom = (msg.room as UnoPublicRoom | null) ?? null;
            if (nextRoom?.code) {
              reconnectRoomRef.current = {
                code: nextRoom.code,
                password: reconnectRoomRef.current?.password,
              };
            }
            setState((prev) => ({
              ...prev,
              room: nextRoom,
              game: (msg.game as UnoClientView | null) ?? null,
              error: null,
            }));
          } else if (msg.type === 'uno_voice_peers' || msg.type === 'uno_voice_signal') {
            void handleVoiceMsgRef.current(msg);
          } else if (msg.type === 'uno_error') {
            setState((prev) => ({ ...prev, error: String(msg.error ?? 'Unknown room error') }));
          } else if (msg.type === 'uno_kicked') {
            reconnectRoomRef.current = null;
            setState((prev) => ({
              ...prev,
              room: null,
              game: null,
              kickedReason: String(msg.reason ?? 'Removed by host.'),
            }));
          } else if (msg.type === 'uno_left') {
            reconnectRoomRef.current = null;
            setState((prev) => ({
              ...prev,
              room: null,
              game: null,
              error: null,
            }));
          }
        } catch {
          // Ignore malformed message
        }
      };

      ws.onerror = () => {
        setState((prev) => ({
          ...prev,
          connected: false,
          connecting: false,
          error: 'Could not connect to private room server.',
        }));
      };

      ws.onclose = () => {
        wsRef.current = null;
        setState((prev) => ({ ...prev, connected: false, connecting: false }));
      };
    },
    [playerId, playerName],
  );

  // Heartbeat keepalive while in a room
  useEffect(() => {
    const timer = setInterval(() => {
      sendRaw({ type: 'ping' });
    }, 15000);
    return () => clearInterval(timer);
  }, [sendRaw]);

  useEffect(() => {
    return () => {
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, []);

  const createRoom = useCallback(
    (password: string, options: Partial<UnoMatchOptions>) => {
      reconnectRoomRef.current = null;
      connectSocket(() => {
        sendRaw({
          type: 'create_room',
          playerId,
          playerName,
          password: password.trim() || undefined,
          options,
        });
      });
    },
    [connectSocket, playerId, playerName, sendRaw],
  );

  const joinRoom = useCallback(
    (code: string, password?: string) => {
      const cleanCode = code.trim().toUpperCase();
      reconnectRoomRef.current = { code: cleanCode, password };
      connectSocket(() => {
        sendRaw({
          type: 'join_room',
          code: cleanCode,
          playerId,
          playerName,
          password: password?.trim() || undefined,
        });
      });
    },
    [connectSocket, playerId, playerName, sendRaw],
  );

  const leaveRoom = useCallback(() => {
    reconnectRoomRef.current = null;
    voice.leaveVoice();
    if (!sendRaw({ type: 'leave_room' })) {
      setState((prev) => ({ ...prev, room: null, game: null, error: null }));
    }
  }, [sendRaw, voice]);

  const toggleReady = useCallback(() => {
    sendRaw({ type: 'toggle_ready' });
  }, [sendRaw]);

  const kickPlayer = useCallback(
    (targetId: string) => {
      sendRaw({ type: 'kick_player', targetId });
    },
    [sendRaw],
  );

  const updateOptions = useCallback(
    (options: Partial<UnoMatchOptions>) => {
      sendRaw({ type: 'update_options', options });
    },
    [sendRaw],
  );

  const startMatch = useCallback(() => {
    sendRaw({ type: 'start_match' });
  }, [sendRaw]);

  const playAgain = useCallback(() => {
    sendRaw({ type: 'play_again' });
  }, [sendRaw]);

  const sendGameAction = useCallback(
    (action: Record<string, unknown>) => {
      sendRaw({ type: 'game_action', action });
    },
    [sendRaw],
  );

  const clearError = useCallback(() => {
    setState((prev) => ({ ...prev, error: null, kickedReason: null }));
  }, []);

  return {
    ...state,
    voice,
    createRoom,
    joinRoom,
    leaveRoom,
    toggleReady,
    kickPlayer,
    updateOptions,
    startMatch,
    playAgain,
    sendGameAction,
    clearError,
  };
}
