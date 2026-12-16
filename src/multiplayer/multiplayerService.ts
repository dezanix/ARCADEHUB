import { checkRtdbAvailability } from '../lib/firebase';
import type {
  GameRoom,
  MultiplayerGameId,
  PongRoomState,
  RoomOptions,
} from './roomEngine';
import {
  advanceRtdbCountdown,
  bindRtdbPlayerPresence,
  createRtdbRoom,
  forfeitDisconnectedRacePlayersRtdb,
  formatRtdbError,
  joinRtdbRoom,
  leaveRtdbRoom,
  matchmakeRtdb,
  requestRtdbRematch,
  resolveRtdbMemoryMismatch,
  startRtdbMatch,
  submitRtdbAction,
  subscribeOpenLobbiesRtdb,
  subscribeRtdbConnection,
  subscribeRtdbRoom,
  syncRtdbPongState,
  toggleRtdbReady,
  updateRtdbRoomOptions,
  writeRtdbPongPaddle,
  type PublicRoomSummary,
} from './rtdbService';
import {
  advanceFirestoreCountdown,
  bindFirestorePlayerPresence,
  createFirestoreRoom,
  forfeitDisconnectedRacePlayersFirestore,
  formatFirestoreMpError,
  joinFirestoreRoom,
  leaveFirestoreRoom,
  matchmakeFirestore,
  requestFirestoreRematch,
  resolveFirestoreMemoryMismatch,
  startFirestoreMatch,
  submitFirestoreAction,
  subscribeFirestoreRoom,
  subscribeOpenLobbiesFirestore,
  syncFirestorePongState,
  toggleFirestoreReady,
  updateFirestoreRoomOptions,
  writeFirestorePongPaddle,
} from './firestoreMpService';

export type MultiplayerBackend = 'rtdb' | 'firestore';

export async function resolveMultiplayerBackend(): Promise<MultiplayerBackend> {
  const probe = await checkRtdbAvailability();
  if (probe.ok) return 'rtdb';
  if (probe.reason === 'offline') {
    throw new Error('Unable to reach online multiplayer servers. Check your internet connection.');
  }
  return 'firestore';
}

export function formatMpError(err: unknown, backend?: MultiplayerBackend | null): string {
  if (backend === 'rtdb') return formatRtdbError(err);
  if (backend === 'firestore') return formatFirestoreMpError(err);
  const msg = err instanceof Error ? err.message : String(err ?? '');
  return msg || 'Online multiplayer error.';
}

export async function createMpRoom(params: {
  gameId: MultiplayerGameId;
  isPrivate: boolean;
  options?: RoomOptions;
  playerId: string;
  playerName: string;
}): Promise<{ room: GameRoom; backend: MultiplayerBackend }> {
  const backend = await resolveMultiplayerBackend();
  const room =
    backend === 'rtdb'
      ? await createRtdbRoom(params)
      : await createFirestoreRoom(params);
  return { room, backend };
}

export async function joinMpRoom(params: {
  code: string;
  playerId: string;
  playerName: string;
}): Promise<{ room: GameRoom; backend: MultiplayerBackend }> {
  const backend = await resolveMultiplayerBackend();
  const room =
    backend === 'rtdb'
      ? await joinRtdbRoom(params)
      : await joinFirestoreRoom(params);
  return { room, backend };
}

export async function matchmakeMp(params: {
  gameId: MultiplayerGameId;
  options?: RoomOptions;
  playerId: string;
  playerName: string;
}): Promise<{ room: GameRoom; queuePath: string | null; backend: MultiplayerBackend }> {
  const backend = await resolveMultiplayerBackend();
  const res =
    backend === 'rtdb'
      ? await matchmakeRtdb(params)
      : await matchmakeFirestore(params);
  return { ...res, backend };
}

export function subscribeMpRoom(
  backend: MultiplayerBackend,
  code: string,
  onRoom: (room: GameRoom | null) => void,
  onError: (message: string) => void,
): () => void {
  if (backend === 'rtdb') {
    return subscribeRtdbRoom(code, onRoom, onError);
  }
  return subscribeFirestoreRoom(code, onRoom, onError);
}

export function subscribeMpConnection(
  backend: MultiplayerBackend,
  onStatusChange: (connected: boolean) => void,
): () => void {
  if (backend === 'rtdb') {
    return subscribeRtdbConnection(onStatusChange);
  }
  if (typeof window === 'undefined') {
    onStatusChange(true);
    return () => {};
  }
  onStatusChange(navigator.onLine);
  const onOnline = () => onStatusChange(true);
  const onOffline = () => onStatusChange(false);
  window.addEventListener('online', onOnline);
  window.addEventListener('offline', onOffline);
  return () => {
    window.removeEventListener('online', onOnline);
    window.removeEventListener('offline', onOffline);
  };
}

export function bindMpPlayerPresence(
  backend: MultiplayerBackend,
  code: string,
  playerId: string,
  queuePath?: string | null,
): () => Promise<void> {
  if (backend === 'rtdb') {
    return bindRtdbPlayerPresence(code, playerId, queuePath);
  }
  return bindFirestorePlayerPresence(code, playerId, queuePath);
}

export async function leaveMpRoom(
  backend: MultiplayerBackend,
  code: string,
  playerId: string,
  queuePath?: string | null,
): Promise<void> {
  if (backend === 'rtdb') {
    return leaveRtdbRoom(code, playerId, queuePath);
  }
  return leaveFirestoreRoom(code, playerId, queuePath);
}

export async function toggleMpReady(
  backend: MultiplayerBackend,
  code: string,
  playerId: string,
): Promise<void> {
  if (backend === 'rtdb') {
    return toggleRtdbReady(code, playerId);
  }
  return toggleFirestoreReady(code, playerId);
}

export async function updateMpRoomOptions(
  backend: MultiplayerBackend,
  code: string,
  playerId: string,
  options: RoomOptions,
): Promise<void> {
  if (backend === 'rtdb') {
    return updateRtdbRoomOptions(code, playerId, options);
  }
  return updateFirestoreRoomOptions(code, playerId, options);
}

export async function startMpMatch(
  backend: MultiplayerBackend,
  code: string,
  playerId: string,
): Promise<{ ok: boolean; error?: string }> {
  if (backend === 'rtdb') {
    return startRtdbMatch(code, playerId);
  }
  return startFirestoreMatch(code, playerId);
}

export async function advanceMpCountdown(
  backend: MultiplayerBackend,
  code: string,
): Promise<void> {
  if (backend === 'rtdb') {
    return advanceRtdbCountdown(code);
  }
  return advanceFirestoreCountdown(code);
}

export async function submitMpAction(
  backend: MultiplayerBackend,
  code: string,
  playerId: string,
  msg: Record<string, unknown>,
): Promise<{ ok: boolean; error?: string; needsMismatchReset?: boolean }> {
  if (backend === 'rtdb') {
    return submitRtdbAction(code, playerId, msg);
  }
  return submitFirestoreAction(code, playerId, msg);
}

export async function resolveMpMemoryMismatch(
  backend: MultiplayerBackend,
  code: string,
): Promise<void> {
  if (backend === 'rtdb') {
    return resolveRtdbMemoryMismatch(code);
  }
  return resolveFirestoreMemoryMismatch(code);
}

export async function writeMpPongPaddle(
  backend: MultiplayerBackend,
  code: string,
  role: 'host' | 'guest',
  y: number,
): Promise<void> {
  if (backend === 'rtdb') {
    return writeRtdbPongPaddle(code, role, y);
  }
  return writeFirestorePongPaddle(code, role, y);
}

export async function syncMpPongState(
  backend: MultiplayerBackend,
  code: string,
  state: PongRoomState,
  winnerRole: 'host' | 'guest' | null,
): Promise<void> {
  if (backend === 'rtdb') {
    return syncRtdbPongState(code, state, winnerRole);
  }
  return syncFirestorePongState(code, state, winnerRole);
}

export async function forfeitDisconnectedRacePlayersMp(
  backend: MultiplayerBackend,
  code: string,
): Promise<void> {
  if (backend === 'rtdb') {
    return forfeitDisconnectedRacePlayersRtdb(code);
  }
  return forfeitDisconnectedRacePlayersFirestore(code);
}

export async function requestMpRematch(
  backend: MultiplayerBackend,
  code: string,
  playerId: string,
): Promise<{ ok: boolean; error?: string }> {
  if (backend === 'rtdb') {
    return requestRtdbRematch(code, playerId);
  }
  return requestFirestoreRematch(code, playerId);
}

export function subscribeOpenLobbiesMp(
  onLobbies: (rooms: PublicRoomSummary[]) => void,
  onError?: (errMsg: string) => void,
): () => void {
  let cancelled = false;
  let innerUnsub: (() => void) | null = null;

  void resolveMultiplayerBackend()
    .then((backend) => {
      if (cancelled) return;
      innerUnsub =
        backend === 'rtdb'
          ? subscribeOpenLobbiesRtdb(onLobbies, onError)
          : subscribeOpenLobbiesFirestore(onLobbies, onError);
    })
    .catch((err) => {
      if (!cancelled) {
        onError?.(formatMpError(err));
      }
    });

  return () => {
    cancelled = true;
    innerUnsub?.();
    innerUnsub = null;
  };
}
