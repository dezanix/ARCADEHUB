import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  onSnapshot,
  query,
  runTransaction,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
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
  serializeRoomForFirestore,
  stripUndefinedDeep,
  submitCrossMathSolve,
  submitSlidingSolve,
  supportsMatchmaking,
  type GameRoom,
  type MultiplayerGameId,
  type PongRoomState,
  type RoomOptions,
} from './roomEngine';
import type { PublicRoomSummary } from './rtdbService';

const ROOMS_COL = 'rooms';
const TICKETS_COL = 'matchmaking_tickets';

function cleanPlayerName(name: string): string {
  const trimmed = name.trim().slice(0, 32);
  return trimmed.length > 0 ? trimmed : 'Player';
}

export function formatFirestoreMpError(err: unknown, fallback = 'Online multiplayer error.'): string {
  const msg = err instanceof Error ? err.message : String(err ?? '');
  const lower = msg.toLowerCase();
  if (lower.includes('permission-denied') || lower.includes('insufficient permissions')) {
    return 'Multiplayer permissions denied. Please refresh or sign in again.';
  }
  if (lower.includes('unavailable') || lower.includes('offline') || lower.includes('network')) {
    return 'Unable to reach multiplayer servers. Check your internet connection.';
  }
  return msg || fallback;
}

async function transactRoomDoc(
  rawCode: string,
  mutator: (room: GameRoom) => { ok: boolean; error?: string; deleteRoom?: boolean },
): Promise<{ committed: boolean; room: GameRoom | null; error?: string }> {
  const code = rawCode.trim().toUpperCase();
  if (!code) return { committed: false, room: null, error: 'Enter a valid room code.' };

  const roomRef = doc(db, ROOMS_COL, code);
  let abortError: string | undefined;

  try {
    const resultRoom = await runTransaction(db, async (tx) => {
      const snap = await tx.get(roomRef);
      if (!snap.exists()) {
        abortError = `Room ${code} not found`;
        return null;
      }
      const room = normalizeRoomFromRtdb(snap.data());
      if (!room) {
        abortError = 'Invalid room state';
        return null;
      }
      const res = mutator(room);
      if (!res.ok) {
        abortError = res.error;
        return null;
      }
      if (res.deleteRoom) {
        tx.delete(roomRef);
        return null;
      }
      const serialized = serializeRoomForFirestore(room);
      tx.set(roomRef, serialized);
      return normalizeRoomFromRtdb(serialized) ?? room;
    });

    if (abortError) {
      return { committed: false, room: null, error: abortError };
    }
    return { committed: true, room: resultRoom };
  } catch (err) {
    return {
      committed: false,
      room: null,
      error: formatFirestoreMpError(err, 'Could not update room'),
    };
  }
}

export async function createFirestoreRoom(params: {
  gameId: MultiplayerGameId;
  isPrivate: boolean;
  options?: RoomOptions;
  playerId: string;
  playerName: string;
}): Promise<GameRoom> {
  const forcePrivate = isRaceGame(params.gameId);
  const cleanOptions: RoomOptions = params.options ?? {};
  const playerName = cleanPlayerName(params.playerName);

  for (let attempt = 0; attempt < 6; attempt++) {
    const code = generateRoomCode();
    const roomRef = doc(db, ROOMS_COL, code);

    const created = await runTransaction(db, async (tx) => {
      const existing = await tx.get(roomRef);
      if (existing.exists()) {
        return null;
      }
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
      const serialized = serializeRoomForFirestore(newRoom);
      tx.set(roomRef, serialized);
      return normalizeRoomFromRtdb(serialized) ?? newRoom;
    });

    if (created) {
      return created;
    }
  }

  throw new Error('Could not allocate a unique room code. Please retry.');
}

export async function joinFirestoreRoom(params: {
  code: string;
  playerId: string;
  playerName: string;
}): Promise<GameRoom> {
  const code = params.code.trim().toUpperCase();
  if (!code) throw new Error('Enter a valid room code.');
  const playerName = cleanPlayerName(params.playerName);

  const res = await transactRoomDoc(code, (room) => {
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

export async function matchmakeFirestore(params: {
  gameId: MultiplayerGameId;
  options?: RoomOptions;
  playerId: string;
  playerName: string;
}): Promise<{ room: GameRoom; queuePath: string | null }> {
  if (!supportsMatchmaking(params.gameId)) {
    throw new Error('Quick Matchmaking is not available for this game. Use a Private Room instead.');
  }

  const playerName = cleanPlayerName(params.playerName);
  const now = Date.now();
  const q = query(
    collection(db, TICKETS_COL),
    where('gameId', '==', params.gameId),
    limit(25),
  );
  const snap = await getDocs(q);

  const candidates = snap.docs
    .map((d) => {
      const data = d.data() as {
        id?: string;
        code?: string;
        hostId?: string;
        createdAt?: number;
      };
      return {
        docId: d.id,
        code: String(data.code ?? '').toUpperCase(),
        hostId: String(data.hostId ?? ''),
        createdAt: Number(data.createdAt ?? 0),
      };
    })
    .sort((a, b) => a.createdAt - b.createdAt);

  for (const entry of candidates) {
    if (!entry.code || now - entry.createdAt > 1000 * 60 * 15) {
      deleteDoc(doc(db, TICKETS_COL, entry.docId)).catch(() => {});
      continue;
    }
    if (entry.hostId === params.playerId) {
      continue;
    }

    const joinAttempt = await transactRoomDoc(entry.code, (room) => {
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
      deleteDoc(doc(db, TICKETS_COL, entry.docId)).catch(() => {});
      return { room: joinAttempt.room, queuePath: null };
    } else {
      deleteDoc(doc(db, TICKETS_COL, entry.docId)).catch(() => {});
    }
  }

  // Create a public waiting room + ticket
  const cleanOptions: RoomOptions = params.options ?? {};
  for (let attempt = 0; attempt < 6; attempt++) {
    const code = generateRoomCode();
    const roomRef = doc(db, ROOMS_COL, code);
    const created = await runTransaction(db, async (tx) => {
      const existing = await tx.get(roomRef);
      if (existing.exists()) return null;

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
      const serialized = serializeRoomForFirestore(newRoom);
      tx.set(roomRef, serialized);
      return normalizeRoomFromRtdb(serialized) ?? newRoom;
    });

    if (created) {
      const ticketId = `${params.gameId}_${code}`;
      await setDoc(doc(db, TICKETS_COL, ticketId), {
        id: ticketId,
        code,
        gameId: params.gameId,
        hostId: params.playerId,
        hostName: playerName,
        createdAt: Date.now(),
      });
      return {
        room: created,
        queuePath: `${TICKETS_COL}/${ticketId}`,
      };
    }
  }

  throw new Error('Unable to create matchmaking room. Please retry.');
}

export function subscribeFirestoreRoom(
  code: string,
  onRoom: (room: GameRoom | null) => void,
  onError: (message: string) => void,
): Unsubscribe {
  const cleanCode = code.trim().toUpperCase();
  const roomRef = doc(db, ROOMS_COL, cleanCode);
  return onSnapshot(
    roomRef,
    (snapshot) => {
      if (!snapshot.exists()) {
        onRoom(null);
        return;
      }
      onRoom(normalizeRoomFromRtdb(snapshot.data()));
    },
    (err) => {
      onError(formatFirestoreMpError(err));
    },
  );
}

export function bindFirestorePlayerPresence(
  code: string,
  playerId: string,
  queuePath?: string | null,
): () => Promise<void> {
  const cleanCode = code.trim().toUpperCase();
  let disposed = false;

  const markOnline = () => {
    if (disposed) return;
    void transactRoomDoc(cleanCode, (room) => {
      const p = room.players.find((pl) => pl.playerId === playerId);
      if (!p) return { ok: false, error: 'Not in room' };
      if (p.connected && !p.disconnectedAt) return { ok: false, error: 'Already online' };
      p.connected = true;
      p.disconnectedAt = undefined;
      return { ok: true };
    });
  };

  const handlePageExit = () => {
    if (disposed) return;
    void leaveFirestoreRoom(cleanCode, playerId, queuePath);
  };

  markOnline();
  if (typeof window !== 'undefined') {
    window.addEventListener('pagehide', handlePageExit);
    window.addEventListener('beforeunload', handlePageExit);
  }

  return async () => {
    disposed = true;
    if (typeof window !== 'undefined') {
      window.removeEventListener('pagehide', handlePageExit);
      window.removeEventListener('beforeunload', handlePageExit);
    }
  };
}

export async function leaveFirestoreRoom(
  code: string,
  playerId: string,
  queuePath?: string | null,
): Promise<void> {
  const cleanCode = code.trim().toUpperCase();
  if (queuePath) {
    const ticketId = queuePath.startsWith(`${TICKETS_COL}/`)
      ? queuePath.slice(TICKETS_COL.length + 1)
      : queuePath.split('/').pop();
    if (ticketId) {
      await deleteDoc(doc(db, TICKETS_COL, ticketId)).catch(() => {});
    }
  }
  await transactRoomDoc(cleanCode, (room) => {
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

export async function toggleFirestoreReady(code: string, playerId: string): Promise<void> {
  await transactRoomDoc(code, (room) => {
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

export async function updateFirestoreRoomOptions(
  code: string,
  playerId: string,
  options: RoomOptions,
): Promise<void> {
  await transactRoomDoc(code, (room) => {
    const player = room.players.find((p) => p.playerId === playerId);
    if (!player || player.role !== 'host' || room.status !== 'waiting') {
      return { ok: false, error: 'Only Host can change options in waiting lobby' };
    }
    room.options = { ...(room.options ?? {}), ...options };
    room.state = createInitialGameState(room.gameId, room.options);
    return { ok: true };
  });
}

export async function startFirestoreMatch(
  code: string,
  playerId: string,
): Promise<{ ok: boolean; error?: string }> {
  const res = await transactRoomDoc(code, (room) => {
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

export async function advanceFirestoreCountdown(code: string): Promise<void> {
  await transactRoomDoc(code, (room) => {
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

export async function submitFirestoreAction(
  code: string,
  playerId: string,
  msg: Record<string, unknown>,
): Promise<{ ok: boolean; error?: string; needsMismatchReset?: boolean }> {
  let needsMismatchReset = false;

  const res = await transactRoomDoc(code, (room) => {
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

export async function resolveFirestoreMemoryMismatch(code: string): Promise<void> {
  await transactRoomDoc(code, (room) => {
    const changed = resolveMemoryMismatch(room);
    return changed ? { ok: true } : { ok: false, error: 'No mismatch pending' };
  }).catch(() => {});
}

export async function writeFirestorePongPaddle(
  code: string,
  role: 'host' | 'guest',
  y: number,
): Promise<void> {
  const cleanCode = code.trim().toUpperCase();
  await updateDoc(doc(db, ROOMS_COL, cleanCode), {
    [`paddles.${role}`]: y,
    updatedAt: Date.now(),
  }).catch(() => {});
}

export async function syncFirestorePongState(
  code: string,
  state: PongRoomState,
  winnerRole: 'host' | 'guest' | null,
): Promise<void> {
  const cleanCode = code.trim().toUpperCase();
  const statePayload = stripUndefinedDeep({
    p1Y: state.p1Y,
    p2Y: state.p2Y,
    ballX: state.ballX,
    ballY: state.ballY,
    vx: state.vx,
    vy: state.vy,
    p1Score: state.p1Score,
    p2Score: state.p2Score,
    status: state.status,
    winnerName: state.winnerName ?? null,
  });

  const patch: Record<string, unknown> = {
    state: statePayload,
    updatedAt: Date.now(),
  };
  if (winnerRole) {
    patch.status = 'finished';
    patch.winnerRole = winnerRole;
  }

  await updateDoc(doc(db, ROOMS_COL, cleanCode), patch).catch(() => {});
}

export async function forfeitDisconnectedRacePlayersFirestore(code: string): Promise<void> {
  await transactRoomDoc(code, (room) => {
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

export async function requestFirestoreRematch(
  code: string,
  playerId: string,
): Promise<{ ok: boolean; error?: string }> {
  const res = await transactRoomDoc(code, (room) => {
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

export function subscribeOpenLobbiesFirestore(
  onLobbies: (rooms: PublicRoomSummary[]) => void,
  onError?: (errMsg: string) => void,
): Unsubscribe {
  const lobbiesQuery = query(
    collection(db, ROOMS_COL),
    where('isPrivate', '==', false),
    where('status', '==', 'waiting'),
    limit(25),
  );

  return onSnapshot(
    lobbiesQuery,
    (snapshot) => {
      const now = Date.now();
      const list: PublicRoomSummary[] = [];
      for (const d of snapshot.docs) {
        const room = normalizeRoomFromRtdb(d.data());
        if (!room) continue;
        if (room.isPrivate || room.status !== 'waiting') continue;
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
      onError?.(formatFirestoreMpError(err));
    },
  );
}
