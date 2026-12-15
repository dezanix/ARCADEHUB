import { useCallback, useEffect, useRef, useState } from 'react';
import type { GameRoom, MultiplayerGameId, RoomOptions } from './roomEngine';

export interface UseMultiplayerRoomReturn {
  room: GameRoom | null;
  connected: boolean;
  error: string | null;
  connectToRoom: (params: {
    action: 'create_room' | 'join_room' | 'matchmake';
    gameId?: MultiplayerGameId;
    code?: string;
    isPrivate?: boolean;
    options?: RoomOptions;
    playerId: string;
    playerName: string;
  }) => void;
  toggleReady: () => void;
  startMatch: () => void;
  updateRoomOptions: (options: RoomOptions) => void;
  sendAction: (payload: Record<string, unknown>) => void;
  requestRematch: () => void;
  disconnect: () => void;
}

export function useMultiplayerRoom(): UseMultiplayerRoomReturn {
  const wsRef = useRef<WebSocket | null>(null);
  const [room, setRoom] = useState<GameRoom | null>(null);
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const disconnect = useCallback(() => {
    if (wsRef.current) {
      if (wsRef.current.readyState === WebSocket.OPEN) {
        try {
          wsRef.current.send(JSON.stringify({ type: 'leave_room' }));
        } catch {
          // ignore
        }
      }
      wsRef.current.close();
      wsRef.current = null;
    }
    setConnected(false);
    setRoom(null);
  }, []);

  const connectToRoom = useCallback(
    (params: {
      action: 'create_room' | 'join_room' | 'matchmake';
      gameId?: MultiplayerGameId;
      code?: string;
      isPrivate?: boolean;
      options?: RoomOptions;
      playerId: string;
      playerName: string;
    }) => {
      disconnect();
      setError(null);
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${proto}//${window.location.host}/ws`);
      wsRef.current = ws;

      ws.onopen = () => {
        setConnected(true);
        ws.send(
          JSON.stringify({
            type: params.action,
            gameId: params.gameId,
            code: params.code,
            isPrivate: params.isPrivate,
            options: params.options,
            playerId: params.playerId,
            playerName: params.playerName,
          }),
        );
      };

      ws.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          if (data.type === 'room_state' && data.room) {
            setRoom(data.room as GameRoom);
          } else if (data.type === 'error') {
            setError(data.message ?? 'Multiplayer error');
          }
        } catch {
          // ignore malformed messages
        }
      };

      ws.onerror = () => {
        setError('Unable to reach multiplayer server.');
        setConnected(false);
      };

      ws.onclose = () => {
        setConnected(false);
      };
    },
    [disconnect],
  );

  const sendAction = useCallback((payload: Record<string, unknown>) => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(payload));
    }
  }, []);

  const toggleReady = useCallback(() => {
    sendAction({ type: 'toggle_ready' });
  }, [sendAction]);

  const startMatch = useCallback(() => {
    sendAction({ type: 'start_match' });
  }, [sendAction]);

  const updateRoomOptions = useCallback(
    (options: RoomOptions) => {
      sendAction({ type: 'update_room_options', options });
    },
    [sendAction],
  );

  const requestRematch = useCallback(() => {
    sendAction({ type: 'rematch' });
  }, [sendAction]);

  useEffect(() => {
    return () => {
      if (wsRef.current) wsRef.current.close();
    };
  }, []);

  return {
    room,
    connected,
    error,
    connectToRoom,
    toggleReady,
    startMatch,
    updateRoomOptions,
    sendAction,
    requestRematch,
    disconnect,
  };
}
