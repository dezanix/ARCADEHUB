import {
  equalTo,
  get,
  limitToLast,
  onDisconnect,
  onValue,
  orderByChild,
  query,
  ref,
  remove,
  runTransaction,
  serverTimestamp,
  set,
  update,
  type Unsubscribe,
} from 'firebase/database';
import { checkRtdbAvailability, rtdb } from '../lib/firebase';
import {
  applyChessMove,
  applyDotsOnlineMove,
  applyMemoryFlip,
  applyTicTacToeMove,
  createInitialGameState,
  forfeitRacePlayer,
  generateRoomCode,
  getMaxPlayersForGame,
  initializeRaceRun,
  isRaceGame,
  normalizeRoomFromRtdb,
  resolveMemoryMismatch,
  serializeRoomForRtdb,
  stripUndefinedDeep,
  submitCrossMathSolve,
  submitSlidingSolve,
  supportsMatchmaking,
  type GameRoom,
  type MultiplayerGameId,
  type PongRoomState,
  type RoomOptions,
} from './roomEngine';

export interface PublicRoomSummary {
  code: string;
  gameId: string;
  hostName: string;
  playersCount: number;
  maxPlayers: number;
  createdAt: number;
}

export function formatRtdbError(err: unknown, fallback = 'Realtime multiplayer error.'): string {
  const msg = err instanceof Error ? err.message : String(err ?? '');
  const lower = msg.toLowerCase();
  if (lower.includes('permission_denied') || lower.includes('permission denied')) {
    return 'Firebase Realtime Database permission denied. Publish database.rules.json in Firebase Console -> Realtime Database -> Rules.';
  }
  if (lower.includes('not-provisioned') || lower.includes('404')) {
    return 'Firebase Realtime Database is not enabled yet for this project. Create a Realtime Database in Firebase Console (or set VITE_FIREBASE_DATABASE_URL).';
  }
  if (lower.includes('network') || lower.includes('offline')) {
    return 'Unable to reach Firebase Realtime Database. Check your internet connection.';
  }
  return msg || fallback;
}

async function ensureRtdbReadyOrThrow(): Promise<void> {
  const probe = await checkRtdbAvailability();
  if (!probe.ok) {
    if (probe.reason === 'not-provisioned') {
      throw new Error(formatRtdbError('not-provisioned'));
    }
    if (probe.reason === 'permission-denied') {
      throw new Error(formatRtdbError('permission_denied'));
    }
    throw new Error(formatRtdbError('offline'));
  }
}

async function transactExistingRoom(
  rawCode: string,
  mutator: (room: GameRoom) => { ok: boolean; error?: string; deleteRoom?: boolean },
): Promise<{ committed: boolean; room: GameRoom | null; error?: string }> {
  const code = rawCode.trim().toUpperCase();
  const roomRef = ref(rtdb, `rooms/${code}`);

  // Populate RTDB cache first so runTransaction does not abort on an optimistic null pass
  const initialSnap = await get(roomRef);
  if (!initialSnap.exists()) {
    return { committed: false, room: null, error: `Room ${code} not found` };
  }

  let abortError: string | undefined;
  let updatedRoom: GameRoom | null = null;

  const txResult = await runTransaction(roomRef, (currentData) => {
    if (currentData === null) {
      abortError = `Room ${code} no longer exists`;
      return;
    }
    const room = normalizeRoomFromRtdb(currentData);
    if (!room) {
      abortError = 'Invalid room state';
      return;
    }
    const res = mutator(room);
    if (!res.ok) {
      abortError = res.error;
      return;
    }
    if (res.deleteRoom) {
      updatedRoom = null;
      return null;
    }
    updatedRoom = room;
    return serializeRoomForRtdb(room);
  });

  if (!txResult.committed) {
    return { committed: false, room: null, error: abortError ?? 'Could not update room' };
  }

  const finalRoom = txResult.snapshot.exists() ? normalizeRoomFromRtdb(txResult.snapshot.val()) : updatedRoom;
  return { committed: true, room: finalRoom };
}

export async function createRtdbRoom(params: {
  gameId: MultiplayerGameId;
  isPrivate: boolean;
  options?: RoomOptions;
  playerId: string;
  playerName: string;
}): Promise<GameRoom> {
  await ensureRtdbReadyOrThrow();
  const forcePrivate = isRaceGame(params.gameId);
  const cleanOptions: RoomOptions = params.options ?? {};
  const playerName = params.playerName.trim().slice(0, 32) || 'Player';

  for (let attempt = 0; attempt < 6; attempt++) {
    const code = generateRoomCode();
    const roomRef = ref(rtdb, `rooms/${code}`);
    const existing = await get(roomRef);
    if (existing.exists()) continue;

    const newRoom: GameRoom = {
      code,
      gameId: params.gameId,
      isPrivate: forcePrivate ? true : params.isPrivate,
      maxPlayers: getMaxPlayersForGame(params.gameId),
      options: cleanOptions,
      status: 'waiting',
      countdown: 0,
      players: [
        {
          playerId: params.playerId,
          name: playerName,
          role: 'host',
          ready: forcePrivate,
          connected: true,
          joinedAt: Date.now(),
        },
      ],
      winnerRole: null,
      rematchVotes: [],
      state: createInitialGameState(params.gameId, cleanOptions),
      createdAt: Date.now(),
    };

    const tx = await runTransaction(roomRef, (cur) => {
      if (cur !== null) return;
      return serializeRoomForRtdb(newRoom);
    });

    if (tx.committed) {
      return normalizeRoomFromRtdb(tx.snapshot.val()) ?? newRoom;
    }
  }

  await ensureRtdbReadyOrThrow();
  throw new Error('Could not allocate a unique room code. Please retry.');
}

export async function joinRtdbRoom(params: {
  code: string;
  playerId: string;
  playerName: string;
}): Promise<GameRoom> {
  const code = params.code.trim().toUpperCase();
  if (!code) throw new Error('Enter a valid room code.');
  await ensureRtdbReadyOrThrow();
  const playerName = params.playerName.trim().slice(0, 32) || 'Player';

  const res = await transactExistingRoom(code, (room) => {
    const existing = room.players.find((p) => p.playerId === params.playerId);
    if (existing) {
      existing.connected = true;
      existing.disconnectedAt = undefined;
      existing.name = playerName;
      return { ok: true };
    }
    if (room.status !== 'waiting') {
      return { ok: false, error: 'Match already in progress' };
    }
    if (room.players.length >= room.maxPlayers) {
      return { ok: false, error: `Room is full (max ${room.maxPlayers} players)` };
    }
    room.players.push({
      playerId: params.playerId,
      name: playerName,
      role: 'guest',
      ready: isRaceGame(room.gameId),
      connected: true,
      joinedAt: Date.now(),
    });
    return { ok: true };
  });

  if (!res.committed || !res.room) {
    throw new Error(res.error ?? `Room ${code} not found`);
  }
  return res.room;
}

export async function matchmakeRtdb(params: {
  gameId: MultiplayerGameId;
  options?: RoomOptions;
  playerId: string;
  playerName: string;
}): Promise<{ room: GameRoom; queuePath: string | null }> {
  if (!supportsMatchmaking(params.gameId)) {
    throw new Error('Quick Matchmaking is not available for this game. Use a Private Room instead.');
  }
  await ensureRtdbReadyOrThrow();
  const playerName = params.playerName.trim().slice(0, 32) || 'Player';

  const queueRootRef = ref(rtdb, `matchmaking/${params.gameId}`);
  const queueSnap = await get(queueRootRef);
  const now = Date.now();

  if (queueSnap.exists()) {
    const entries = Object.entries(queueSnap.val() as Record<string, { code?: string; hostId?: string; createdAt?: number }>)
      .map(([key, val]) => ({
        key,
        code: String(val?.code ?? key).toUpperCase(),
        hostId: String(val?.hostId ?? ''),
        createdAt: Number(val?.createdAt ?? 0),
      }))
      .sort((a, b) => a.createdAt - b.createdAt);

    for (const entry of entries) {
      if (now - entry.createdAt > 1000 * 60 * 15) {
        remove(ref(rtdb, `matchmaking/${params.gameId}/${entry.key}`)).catch(() => {});
        continue;
      }
      if (entry.hostId === params.playerId) {
        continue;
      }

      const joinAttempt = await transactExistingRoom(entry.code, (room) => {
        if (room.isPrivate || room.gameId !== params.gameId || room.status !== 'waiting') {
          return { ok: false, error: 'Room unavailable' };
        }
        if (room.players.length !== 1 || room.players[0].playerId === params.playerId) {
          return { ok: false, error: 'Room already filled' };
        }
        if (!room.players[0].connected) {
          return { ok: false, error: 'Host disconnected' };
        }
        room.players.push({
          playerId: params.playerId,
          name: playerName,
          role: 'guest',
          ready: true,
          connected: true,
          joinedAt: Date.now(),
        });
        if (room.players.every((p) => p.ready)) {
          room.status = 'countdown';
          room.countdown = 3;
        }
        return { ok: true };
      });

      if (joinAttempt.committed && joinAttempt.room) {
        remove(ref(rtdb, `matchmaking/${params.gameId}/${entry.key}`)).catch(() => {});
        return { room: joinAttempt.room, queuePath: null };
      } else {
        // Stale or closed ticket cleanup
        remove(ref(rtdb, `matchmaking/${params.gameId}/${entry.key}`)).catch(() => {});
      }
    }
  }

  // Create a public waiting room and register a matchmaking ticket
  const cleanOptions: RoomOptions = params.options ?? {};
  for (let attempt = 0; attempt < 6; attempt++) {
    const code = generateRoomCode();
    const roomRef = ref(rtdb, `rooms/${code}`);
    const existing = await get(roomRef);
    if (existing.exists()) continue;

    const newRoom: GameRoom = {
      code,
      gameId: params.gameId,
      isPrivate: false,
      maxPlayers: 2,
      options: cleanOptions,
      status: 'waiting',
      countdown: 0,
      players: [
        {
          playerId: params.playerId,
          name: playerName,
          role: 'host',
          ready: true,
          connected: true,
          joinedAt: Date.now(),
        },
      ],
      winnerRole: null,
      rematchVotes: [],
      state: createInitialGameState(params.gameId, cleanOptions),
      createdAt: Date.now(),
    };

    const tx = await runTransaction(roomRef, (cur) => {
      if (cur !== null) return;
      return serializeRoomForRtdb(newRoom);
    });

    if (tx.committed) {
      const queuePath = `matchmaking/${params.gameId}/${code}`;
      await set(ref(rtdb, queuePath), {
        code,
        hostId: params.playerId,
        hostName: playerName,
        createdAt: Date.now(),
      });
      return {
        room: normalizeRoomFromRtdb(tx.snapshot.val()) ?? newRoom,
        queuePath,
      };
    }
  }

  await ensureRtdbReadyOrThrow();
  throw new Error('Unable to create matchmaking room. Please retry.');
}

export function subscribeRtdbRoom(
  code: string,
  onRoom: (room: GameRoom | null) => void,
  onError: (message: string) => void,
): Unsubscribe {
  const cleanCode = code.trim().toUpperCase();
  const roomRef = ref(rtdb, `rooms/${cleanCode}`);
  return onValue(
    roomRef,
    (snapshot) => {
      if (!snapshot.exists()) {
        onRoom(null);
        return;
      }
      onRoom(normalizeRoomFromRtdb(snapshot.val()));
    },
    (err) => {
      onError(formatRtdbError(err));
    },
  );
}

export function subscribeRtdbConnection(onStatusChange: (connected: boolean) => void): Unsubscribe {
  const connRef = ref(rtdb, '.info/connected');
  return onValue(connRef, (snap) => {
    onStatusChange(Boolean(snap.val()));
  });
}

export function bindRtdbPlayerPresence(
  code: string,
  playerId: string,
  queuePath?: string | null,
): () => Promise<void> {
  const cleanCode = code.trim().toUpperCase();
  const connectedRef = ref(rtdb, `rooms/${cleanCode}/players/${playerId}/connected`);
  const disconnectedAtRef = ref(rtdb, `rooms/${cleanCode}/players/${playerId}/disconnectedAt`);
  const queueRef = queuePath ? ref(rtdb, queuePath) : null;
  const infoRef = ref(rtdb, '.info/connected');

  let disposed = false;

  const unsub = onValue(infoRef, (snap) => {
    if (disposed || !snap.val()) return;

    onDisconnect(connectedRef).set(false).catch(() => {});
    onDisconnect(disconnectedAtRef).set(serverTimestamp()).catch(() => {});
    if (queueRef) {
      onDisconnect(queueRef).remove().catch(() => {});
    }

    set(connectedRef, true).catch(() => {});
    remove(disconnectedAtRef).catch(() => {});
  });

  return async () => {
    disposed = true;
    unsub();
    await Promise.allSettled([
      onDisconnect(connectedRef).cancel(),
      onDisconnect(disconnectedAtRef).cancel(),
      queueRef ? onDisconnect(queueRef).cancel() : Promise.resolve(),
    ]);
  };
}

export async function leaveRtdbRoom(
  code: string,
  playerId: string,
  queuePath?: string | null,
): Promise<void> {
  const cleanCode = code.trim().toUpperCase();
  if (queuePath) {
    await remove(ref(rtdb, queuePath)).catch(() => {});
  }
  await transactExistingRoom(cleanCode, (room) => {
    if (room.status === 'waiting') {
      room.players = room.players.filter((p) => p.playerId !== playerId);
      if (room.players.length === 0) {
        return { ok: true, deleteRoom: true };
      }
      if (!room.players.some((p) => p.role === 'host')) {
        room.players[0].role = 'host';
      }
      return { ok: true };
    }
    if (room.status === 'active' && isRaceGame(room.gameId)) {
      forfeitRacePlayer(room, playerId);
    }
    const target = room.players.find((p) => p.playerId === playerId);
    if (target) {
      target.connected = false;
      target.disconnectedAt = Date.now();
    }
    return { ok: true };
  }).catch(() => {});
}

export async function toggleRtdbReady(code: string, playerId: string): Promise<void> {
  await transactExistingRoom(code, (room) => {
    if (isRaceGame(room.gameId) || room.status !== 'waiting') {
      return { ok: false, error: 'Cannot toggle ready right now' };
    }
    const player = room.players.find((p) => p.playerId === playerId);
    if (!player) return { ok: false, error: 'Player not in room' };
    player.ready = !player.ready;

    if (room.players.length === 2 && room.players.every((p) => p.ready)) {
      room.status = 'countdown';
      room.countdown = 3;
    }
    return { ok: true };
  });
}

export async function updateRtdbRoomOptions(
  code: string,
  playerId: string,
  options: RoomOptions,
): Promise<void> {
  await transactExistingRoom(code, (room) => {
    const player = room.players.find((p) => p.playerId === playerId);
    if (!player || player.role !== 'host' || room.status !== 'waiting') {
      return { ok: false, error: 'Only Host can change options in waiting lobby' };
    }
    room.options = { ...(room.options ?? {}), ...options };
    room.state = createInitialGameState(room.gameId, room.options);
    return { ok: true };
  });
}

export async function startRtdbMatch(
  code: string,
  playerId: string,
): Promise<{ ok: boolean; error?: string }> {
  const res = await transactExistingRoom(code, (room) => {
    const player = room.players.find((p) => p.playerId === playerId);
    if (!player || player.role !== 'host') {
      return { ok: false, error: 'Only the Host can start the match.' };
    }
    if (room.status !== 'waiting') {
      return { ok: false, error: 'Match already started' };
    }
    if (room.players.length < 2) {
      return { ok: false, error: 'Need at least 2 players to start.' };
    }
    room.status = 'countdown';
    room.countdown = 3;
    return { ok: true };
  });
  return { ok: res.committed, error: res.error };
}

export async function advanceRtdbCountdown(code: string): Promise<void> {
  await transactExistingRoom(code, (room) => {
    if (room.status !== 'countdown') {
      return { ok: false, error: 'Not in countdown' };
    }
    room.countdown -= 1;
    if (room.countdown <= 0) {
      room.countdown = 0;
      room.status = 'active';
      if (room.gameId === 'pixel-pong') {
        (room.state as PongRoomState).status = 'active';
      } else if (isRaceGame(room.gameId)) {
        initializeRaceRun(room);
      }
    }
    return { ok: true };
  });
}

export async function submitRtdbAction(
  code: string,
  playerId: string,
  msg: Record<string, unknown>,
): Promise<{ ok: boolean; error?: string; needsMismatchReset?: boolean }> {
  let needsMismatchReset = false;

  const res = await transactExistingRoom(code, (room) => {
    if (msg.type === 'ttt_move') {
      return applyTicTacToeMove(room, playerId, Number(msg.index));
    }
    if (msg.type === 'chess_move') {
      return applyChessMove(
        room,
        playerId,
        String(msg.from ?? ''),
        String(msg.to ?? ''),
        String(msg.promotion ?? 'q'),
      );
    }
    if (msg.type === 'memory_flip') {
      const memRes = applyMemoryFlip(room, playerId, Number(msg.index));
      needsMismatchReset = Boolean(memRes.needsMismatchReset);
      return memRes;
    }
    if (msg.type === 'dots_move') {
      const orientation = msg.orientation === 'h' || msg.orientation === 'v' ? msg.orientation : null;
      if (!orientation) return { ok: false, error: 'Invalid move orientation' };
      return applyDotsOnlineMove(room, playerId, {
        orientation,
        r: Number(msg.r),
        c: Number(msg.c),
      });
    }
    if (msg.type === 'cross_math_solve') {
      const placements = Array.isArray(msg.placements) ? msg.placements : [];
      return submitCrossMathSolve(room, playerId, placements);
    }
    if (msg.type === 'sliding_solve') {
      const moveIndices = Array.isArray(msg.moveIndices) ? msg.moveIndices.map(Number) : [];
      return submitSlidingSolve(room, playerId, moveIndices);
    }
    return { ok: false, error: 'Unsupported action' };
  });

  return { ok: res.committed, error: res.error, needsMismatchReset };
}

export async function resolveRtdbMemoryMismatch(code: string): Promise<void> {
  await transactExistingRoom(code, (room) => {
    const changed = resolveMemoryMismatch(room);
    return changed ? { ok: true } : { ok: false, error: 'No mismatch pending' };
  }).catch(() => {});
}

export async function writeRtdbPongPaddle(
  code: string,
  role: 'host' | 'guest',
  y: number,
): Promise<void> {
  const cleanCode = code.trim().toUpperCase();
  await set(ref(rtdb, `rooms/${cleanCode}/paddles/${role}`), y).catch(() => {});
}

export async function syncRtdbPongState(
  code: string,
  state: PongRoomState,
  winnerRole: 'host' | 'guest' | null,
): Promise<void> {
  const cleanCode = code.trim().toUpperCase();
  const payload = stripUndefinedDeep({
    ballX: state.ballX,
    ballY: state.ballY,
    vx: state.vx,
    vy: state.vy,
    p1Score: state.p1Score,
    p2Score: state.p2Score,
    status: state.status,
    winnerName: state.winnerName,
  });

  if (winnerRole) {
    await update(ref(rtdb, `rooms/${cleanCode}`), {
      status: 'finished',
      winnerRole,
      updatedAt: Date.now(),
    }).catch(() => {});
  }
  await update(ref(rtdb, `rooms/${cleanCode}/state`), payload).catch(() => {});
}

export async function forfeitDisconnectedRacePlayersRtdb(code: string): Promise<void> {
  await transactExistingRoom(code, (room) => {
    if (room.status !== 'active' || !isRaceGame(room.gameId)) {
      return { ok: false, error: 'Not active race' };
    }
    const now = Date.now();
    let changed = false;
    for (const p of room.players) {
      if (!p.connected && p.disconnectedAt && now - p.disconnectedAt > 25000) {
        forfeitRacePlayer(room, p.playerId);
        changed = true;
      }
    }
    return changed ? { ok: true } : { ok: false, error: 'No timed-out players' };
  }).catch(() => {});
}

export async function requestRtdbRematch(
  code: string,
  playerId: string,
): Promise<{ ok: boolean; error?: string }> {
  const res = await transactExistingRoom(code, (room) => {
    if (room.status !== 'finished') {
      return { ok: false, error: 'Match not finished' };
    }
    if (isRaceGame(room.gameId)) {
      const player = room.players.find((p) => p.playerId === playerId);
      if (!player || player.role !== 'host') {
        return { ok: false, error: 'Only the Host can start a new race.' };
      }
      room.state = createInitialGameState(room.gameId, room.options);
      room.winnerRole = null;
      room.rematchVotes = [];
      room.status = 'waiting';
      return { ok: true };
    }

    if (!room.rematchVotes.includes(playerId)) {
      room.rematchVotes.push(playerId);
    }
    if (room.rematchVotes.length >= 2) {
      room.state = createInitialGameState(room.gameId, room.options);
      room.paddles = undefined;
      room.winnerRole = null;
      room.rematchVotes = [];
      room.players.forEach((p) => {
        p.ready = true;
      });
      room.status = 'countdown';
      room.countdown = 3;
    }
    return { ok: true };
  });

  return { ok: res.committed, error: res.error };
}

export function subscribeOpenLobbiesRtdb(
  onLobbies: (rooms: PublicRoomSummary[]) => void,
  onError?: (errMsg: string) => void,
): Unsubscribe {
  const roomsQuery = query(
    ref(rtdb, 'rooms'),
    orderByChild('status'),
    equalTo('waiting'),
    limitToLast(25),
  );

  return onValue(
    roomsQuery,
    (snapshot) => {
      if (!snapshot.exists()) {
        onLobbies([]);
        return;
      }
      const now = Date.now();
      const rawMap = snapshot.val() as Record<string, unknown>;
      const list: PublicRoomSummary[] = [];
      for (const rawRoom of Object.values(rawMap)) {
        const room = normalizeRoomFromRtdb(rawRoom);
        if (!room) continue;
        if (room.isPrivate) continue;
        if (room.status !== 'waiting') continue;
        if (room.players.length === 0 || room.players.length >= room.maxPlayers) continue;
        if (!room.players.some((p) => p.connected)) continue;
        if (now - room.createdAt > 1000 * 60 * 60) continue;

        list.push({
          code: room.code,
          gameId: room.gameId,
          hostName: room.players[0]?.name ?? 'Host',
          playersCount: room.players.length,
          maxPlayers: room.maxPlayers,
          createdAt: room.createdAt,
        });
      }
      list.sort((a, b) => b.createdAt - a.createdAt);
      onLobbies(list);
    },
    (err) => {
      onError?.(formatRtdbError(err));
    },
  );
}
