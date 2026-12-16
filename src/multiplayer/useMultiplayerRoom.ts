import { useCallback, useEffect, useRef, useState } from 'react';
import {
  isRaceGame,
  stepPongPhysics,
  type GameRoom,
  type MemoryMatchRoomState,
  type MultiplayerGameId,
  type PongRoomState,
  type RoomOptions,
} from './roomEngine';
import {
  advanceMpCountdown,
  bindMpPlayerPresence,
  createMpRoom,
  forfeitDisconnectedRacePlayersMp,
  formatMpError,
  joinMpRoom,
  leaveMpRoom,
  matchmakeMp,
  requestMpRematch,
  resolveMpMemoryMismatch,
  startMpMatch,
  submitMpAction,
  subscribeMpConnection,
  subscribeMpRoom,
  syncMpPongState,
  toggleMpReady,
  updateMpRoomOptions,
  writeMpPongPaddle,
  type MultiplayerBackend,
} from './multiplayerService';

export interface UseMultiplayerRoomReturn {
  room: GameRoom | null;
  connected: boolean;
  connecting: boolean;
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

const PONG_H = 380;
const PADDLE_H = 74;
const clampPaddleY = (y: number) => Math.max(0, Math.min(PONG_H - PADDLE_H, y));

export function useMultiplayerRoom(): UseMultiplayerRoomReturn {
  const [room, setRoom] = useState<GameRoom | null>(null);
  const [connected, setConnected] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const sessionTokenRef = useRef(0);
  const activeBackendRef = useRef<MultiplayerBackend>('firestore');
  const activeCodeRef = useRef<string | null>(null);
  const activePlayerIdRef = useRef<string | null>(null);
  const queuePathRef = useRef<string | null>(null);

  const unsubRoomRef = useRef<(() => void) | null>(null);
  const unsubConnRef = useRef<(() => void) | null>(null);
  const unbindPresenceRef = useRef<(() => Promise<void>) | null>(null);
  const mismatchTimerRef = useRef<number | null>(null);

  // Latest snapshot & local Pixel Pong paddle/physics coordination refs
  const latestRoomRef = useRef<GameRoom | null>(null);
  const localPaddleYRef = useRef<number | null>(null);
  const remoteGuestPaddleRef = useRef<number>(153);
  const hostPongStateRef = useRef<PongRoomState | null>(null);
  const lastPaddleWriteAtRef = useRef(0);

  const clearTimersAndListeners = useCallback(async () => {
    if (mismatchTimerRef.current !== null) {
      window.clearTimeout(mismatchTimerRef.current);
      mismatchTimerRef.current = null;
    }
    unsubRoomRef.current?.();
    unsubRoomRef.current = null;
    unsubConnRef.current?.();
    unsubConnRef.current = null;

    const unbind = unbindPresenceRef.current;
    unbindPresenceRef.current = null;
    if (unbind) {
      await unbind();
    }
  }, []);

  const disconnect = useCallback(() => {
    sessionTokenRef.current += 1;
    const prevBackend = activeBackendRef.current;
    const prevCode = activeCodeRef.current;
    const prevPlayerId = activePlayerIdRef.current;
    const prevQueuePath = queuePathRef.current;

    activeCodeRef.current = null;
    activePlayerIdRef.current = null;
    queuePathRef.current = null;
    latestRoomRef.current = null;
    localPaddleYRef.current = null;
    hostPongStateRef.current = null;

    setConnected(false);
    setConnecting(false);
    setRoom(null);

    void clearTimersAndListeners().then(() => {
      if (prevCode && prevPlayerId) {
        return leaveMpRoom(prevBackend, prevCode, prevPlayerId, prevQueuePath);
      }
      return undefined;
    });
  }, [clearTimersAndListeners]);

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
      const token = sessionTokenRef.current + 1;
      sessionTokenRef.current = token;

      const prevBackend = activeBackendRef.current;
      const prevCode = activeCodeRef.current;
      const prevPlayerId = activePlayerIdRef.current;
      const prevQueuePath = queuePathRef.current;

      activeCodeRef.current = null;
      activePlayerIdRef.current = null;
      queuePathRef.current = null;
      latestRoomRef.current = null;
      localPaddleYRef.current = null;
      hostPongStateRef.current = null;
      setRoom(null);
      setError(null);
      setConnecting(true);

      void (async () => {
        await clearTimersAndListeners();
        if (prevCode && prevPlayerId) {
          await leaveMpRoom(prevBackend, prevCode, prevPlayerId, prevQueuePath);
        }
        if (sessionTokenRef.current !== token) return;

        let chosenBackend: MultiplayerBackend | null = null;
        try {
          let joinedRoom: GameRoom;
          let queuePath: string | null = null;

          if (params.action === 'create_room') {
            const res = await createMpRoom({
              gameId: params.gameId ?? 'tic-tac-toe',
              isPrivate: Boolean(params.isPrivate),
              options: params.options,
              playerId: params.playerId,
              playerName: params.playerName,
            });
            joinedRoom = res.room;
            chosenBackend = res.backend;
          } else if (params.action === 'matchmake') {
            const res = await matchmakeMp({
              gameId: params.gameId ?? 'tic-tac-toe',
              options: params.options,
              playerId: params.playerId,
              playerName: params.playerName,
            });
            joinedRoom = res.room;
            queuePath = res.queuePath;
            chosenBackend = res.backend;
          } else {
            const res = await joinMpRoom({
              code: params.code ?? '',
              playerId: params.playerId,
              playerName: params.playerName,
            });
            joinedRoom = res.room;
            chosenBackend = res.backend;
          }

          if (sessionTokenRef.current !== token) {
            await leaveMpRoom(chosenBackend, joinedRoom.code, params.playerId, queuePath);
            return;
          }

          activeBackendRef.current = chosenBackend;
          activeCodeRef.current = joinedRoom.code;
          activePlayerIdRef.current = params.playerId;
          queuePathRef.current = queuePath;
          latestRoomRef.current = joinedRoom;
          setConnecting(false);
          setConnected(true);
          setRoom(joinedRoom);

          unsubConnRef.current = subscribeMpConnection(chosenBackend, (isConn) => {
            if (sessionTokenRef.current === token) {
              setConnected(isConn);
            }
          });

          unbindPresenceRef.current = bindMpPlayerPresence(
            chosenBackend,
            joinedRoom.code,
            params.playerId,
            queuePath,
          );

          unsubRoomRef.current = subscribeMpRoom(
            chosenBackend,
            joinedRoom.code,
            (nextRoom) => {
              if (sessionTokenRef.current !== token) return;
              if (!nextRoom) {
                setRoom(null);
                setError('Room was closed.');
                return;
              }

              const me = nextRoom.players.find((p) => p.playerId === params.playerId);
              if (nextRoom.gameId === 'pixel-pong') {
                const incomingPong = nextRoom.state as PongRoomState;
                if (typeof nextRoom.paddles?.guest === 'number') {
                  remoteGuestPaddleRef.current = nextRoom.paddles.guest;
                }
                if (nextRoom.status !== 'active') {
                  hostPongStateRef.current = null;
                  localPaddleYRef.current = null;
                } else if (me?.role === 'host' && hostPongStateRef.current) {
                  // Host drives active ball physics locally; merge only player/meta updates
                  const mergedState: PongRoomState = {
                    ...hostPongStateRef.current,
                    p1Y: localPaddleYRef.current ?? hostPongStateRef.current.p1Y,
                    p2Y: remoteGuestPaddleRef.current,
                  };
                  const mergedRoom: GameRoom = { ...nextRoom, state: mergedState };
                  latestRoomRef.current = mergedRoom;
                  setRoom(mergedRoom);
                  return;
                } else if (me?.role === 'guest' && localPaddleYRef.current !== null) {
                  incomingPong.p2Y = localPaddleYRef.current;
                }
              }

              latestRoomRef.current = nextRoom;
              setRoom(nextRoom);
            },
            (errMsg) => {
              if (sessionTokenRef.current === token) {
                setError(errMsg);
              }
            },
          );
        } catch (err) {
          if (sessionTokenRef.current === token) {
            setError(formatMpError(err, chosenBackend));
            setConnecting(false);
            setConnected(false);
          }
        }
      })();
    },
    [clearTimersAndListeners],
  );

  // Host countdown coordinator (3 -> 2 -> 1 -> active)
  const myRole = room?.players.find((p) => p.playerId === activePlayerIdRef.current)?.role;
  const roomCode = room?.code;
  const roomStatus = room?.status;
  const roomGameId = room?.gameId;

  useEffect(() => {
    if (!roomCode || roomStatus !== 'countdown' || myRole !== 'host') return;
    const timer = window.setInterval(() => {
      void advanceMpCountdown(activeBackendRef.current, roomCode);
    }, 800);
    return () => window.clearInterval(timer);
  }, [roomCode, roomStatus, myRole]);

  // Host Pixel Pong physics loop + throttled sync
  useEffect(() => {
    if (!roomCode || roomGameId !== 'pixel-pong' || roomStatus !== 'active' || myRole !== 'host') {
      return;
    }

    const baseState = (latestRoomRef.current?.state as PongRoomState | undefined) ?? {
      p1Y: 153,
      p2Y: 153,
      ballX: 300,
      ballY: 190,
      vx: 4.8,
      vy: 2.3,
      p1Score: 0,
      p2Score: 0,
      status: 'active',
      winnerName: null,
    };
    hostPongStateRef.current = { ...baseState, status: 'active' };
    if (localPaddleYRef.current === null) {
      localPaddleYRef.current = hostPongStateRef.current.p1Y;
    }
    remoteGuestPaddleRef.current = hostPongStateRef.current.p2Y;

    let lastSyncAt = 0;
    let lastP1Score = hostPongStateRef.current.p1Score;
    let lastP2Score = hostPongStateRef.current.p2Score;
    const syncIntervalMs = activeBackendRef.current === 'rtdb' ? 55 : 95;

    const tick = window.setInterval(() => {
      const currentRoom = latestRoomRef.current;
      const simState = hostPongStateRef.current;
      if (!currentRoom || !simState || currentRoom.status !== 'active') return;

      simState.p1Y = localPaddleYRef.current ?? simState.p1Y;
      simState.p2Y = remoteGuestPaddleRef.current;

      const simRoom: GameRoom = {
        ...currentRoom,
        state: simState,
      };
      stepPongPhysics(simRoom);

      const snapshotState = { ...simState };
      const updatedRoom: GameRoom = {
        ...currentRoom,
        status: simRoom.status,
        winnerRole: simRoom.winnerRole,
        state: snapshotState,
      };
      latestRoomRef.current = updatedRoom;
      setRoom(updatedRoom);

      const now = Date.now();
      const scoreChanged =
        snapshotState.p1Score !== lastP1Score || snapshotState.p2Score !== lastP2Score;
      const matchFinished = simRoom.status === 'finished';

      if (matchFinished || scoreChanged || now - lastSyncAt >= syncIntervalMs) {
        lastSyncAt = now;
        lastP1Score = snapshotState.p1Score;
        lastP2Score = snapshotState.p2Score;
        void syncMpPongState(
          activeBackendRef.current,
          roomCode,
          snapshotState,
          matchFinished && (simRoom.winnerRole === 'host' || simRoom.winnerRole === 'guest')
            ? simRoom.winnerRole
            : null,
        );
      }
    }, 33);

    return () => window.clearInterval(tick);
  }, [roomCode, roomGameId, roomStatus, myRole]);

  // Host fallback mismatch cleanup for Memory Match in case flipping client disconnected mid-flip
  const memoryLocked =
    room?.gameId === 'memory-match' ? (room.state as MemoryMatchRoomState).locked : false;
  useEffect(() => {
    if (!roomCode || roomGameId !== 'memory-match' || !memoryLocked || myRole !== 'host') return;
    const t = window.setTimeout(() => {
      void resolveMpMemoryMismatch(activeBackendRef.current, roomCode);
    }, 1350);
    return () => window.clearTimeout(t);
  }, [roomCode, roomGameId, memoryLocked, myRole]);

  // Host race forfeit monitor (>25s offline during Cross Math / Sliding Puzzle race)
  useEffect(() => {
    if (!roomCode || !roomGameId || !isRaceGame(roomGameId) || roomStatus !== 'active' || myRole !== 'host') {
      return;
    }
    const t = window.setInterval(() => {
      void forfeitDisconnectedRacePlayersMp(activeBackendRef.current, roomCode);
    }, 5000);
    return () => window.clearInterval(t);
  }, [roomCode, roomGameId, roomStatus, myRole]);

  const sendAction = useCallback((payload: Record<string, unknown>) => {
    const code = activeCodeRef.current;
    const playerId = activePlayerIdRef.current;
    const curRoom = latestRoomRef.current;
    const backend = activeBackendRef.current;
    if (!code || !playerId || !curRoom) return;

    if (payload.type === 'pong_move' || payload.type === 'pong_set_y') {
      if (curRoom.gameId !== 'pixel-pong' || curRoom.status !== 'active') return;
      const me = curRoom.players.find((p) => p.playerId === playerId);
      if (!me) return;

      const s = (hostPongStateRef.current ?? curRoom.state) as PongRoomState;
      const currentY =
        localPaddleYRef.current ?? (me.role === 'host' ? s.p1Y : s.p2Y);

      const nextY =
        payload.type === 'pong_move'
          ? clampPaddleY(currentY + (Number(payload.dir) > 0 ? 1 : -1) * 9)
          : Number.isFinite(Number(payload.y))
            ? clampPaddleY(Number(payload.y))
            : currentY;

      localPaddleYRef.current = nextY;
      if (me.role === 'host' && hostPongStateRef.current) {
        hostPongStateRef.current.p1Y = nextY;
      }

      const now = Date.now();
      const throttleMs = backend === 'rtdb' ? 36 : 80;
      if (now - lastPaddleWriteAtRef.current >= throttleMs) {
        lastPaddleWriteAtRef.current = now;
        void writeMpPongPaddle(backend, code, me.role, nextY);
      }
      return;
    }

    void submitMpAction(backend, code, playerId, payload).then((res) => {
      if (!res.ok && res.error) {
        setError(res.error);
        return;
      }
      setError(null);
      if (res.needsMismatchReset) {
        if (mismatchTimerRef.current !== null) {
          window.clearTimeout(mismatchTimerRef.current);
        }
        mismatchTimerRef.current = window.setTimeout(() => {
          mismatchTimerRef.current = null;
          void resolveMpMemoryMismatch(backend, code);
        }, 850);
      }
    });
  }, []);

  const toggleReady = useCallback(() => {
    const code = activeCodeRef.current;
    const playerId = activePlayerIdRef.current;
    if (!code || !playerId) return;
    void toggleMpReady(activeBackendRef.current, code, playerId);
  }, []);

  const startMatch = useCallback(() => {
    const code = activeCodeRef.current;
    const playerId = activePlayerIdRef.current;
    if (!code || !playerId) return;
    void startMpMatch(activeBackendRef.current, code, playerId).then((res) => {
      if (!res.ok && res.error) setError(res.error);
    });
  }, []);

  const updateRoomOptions = useCallback((options: RoomOptions) => {
    const code = activeCodeRef.current;
    const playerId = activePlayerIdRef.current;
    if (!code || !playerId) return;
    void updateMpRoomOptions(activeBackendRef.current, code, playerId, options);
  }, []);

  const requestRematch = useCallback(() => {
    const code = activeCodeRef.current;
    const playerId = activePlayerIdRef.current;
    if (!code || !playerId) return;
    void requestMpRematch(activeBackendRef.current, code, playerId).then((res) => {
      if (!res.ok && res.error) setError(res.error);
    });
  }, []);

  useEffect(() => {
    return () => {
      const backend = activeBackendRef.current;
      const code = activeCodeRef.current;
      const playerId = activePlayerIdRef.current;
      const queuePath = queuePathRef.current;
      sessionTokenRef.current += 1;
      void clearTimersAndListeners().then(() => {
        if (code && playerId) {
          return leaveMpRoom(backend, code, playerId, queuePath);
        }
        return undefined;
      });
    };
  }, [clearTimersAndListeners]);

  return {
    room,
    connected,
    connecting,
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
