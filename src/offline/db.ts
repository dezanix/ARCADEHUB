import Dexie, { type Table } from 'dexie';
import type {
  DownloadedGameRecord,
  LocalAchievement,
  LocalGameSave,
  LocalGameSession,
  LocalGuestProfile,
  LocalScore,
  SyncQueueItem,
  UserPreferenceRecord,
} from '../types/arcade';
import { ACHIEVEMENT_CATALOG } from '../games/catalog';

export class ArcadeHubDexieDB extends Dexie {
  guest_profiles!: Table<LocalGuestProfile, string>;
  local_game_saves!: Table<LocalGameSave, string>;
  local_game_sessions!: Table<LocalGameSession, string>;
  local_scores!: Table<LocalScore, string>;
  local_achievements!: Table<LocalAchievement, string>;
  sync_queue!: Table<SyncQueueItem, string>;
  downloaded_games!: Table<DownloadedGameRecord, string>;
  user_preferences!: Table<UserPreferenceRecord, string>;

  constructor() {
    super('ArcadeHubOfflineDB');
    this.version(1).stores({
      guest_profiles: 'id, guestId, gameId, updatedAt, syncStatus',
      local_game_saves: 'id, gameId, ownerId, updatedAt, syncStatus',
      local_game_sessions: 'id, gameId, ownerId, createdAt, syncStatus',
      local_scores: 'id, gameId, ownerId, score, verified, syncStatus',
      local_achievements: 'id, achievementId, gameId, ownerId, syncStatus',
      sync_queue: 'id, entityType, entityId, gameId, syncStatus, nextRetryAt',
      downloaded_games: 'id, gameId, status, updatedAt, syncStatus',
      user_preferences: 'id, ownerId, updatedAt, syncStatus',
    });
  }
}

export const offlineDB = new ArcadeHubDexieDB();

const COLORS = ['#FFE14D', '#FF70A6', '#6685FF', '#B7F7A8'];

export async function ensureGuestProfile(): Promise<LocalGuestProfile> {
  const existing = await offlineDB.guest_profiles.toCollection().first();
  if (existing) return existing;

  const now = Date.now();
  const suffix = Math.floor(1000 + Math.random() * 9000);
  const guest: LocalGuestProfile = {
    id: 'guest-active',
    guestId: `guest_${crypto.randomUUID ? crypto.randomUUID().slice(0, 8) : suffix}`,
    displayName: `Player_${suffix}`,
    avatarColor: COLORS[suffix % COLORS.length],
    xp: 0,
    level: 1,
    gameId: 'global',
    createdAt: now,
    updatedAt: now,
    schemaVersion: 1,
    syncStatus: 'local_only',
  };

  await offlineDB.guest_profiles.put(guest);
  return guest;
}

export async function ensureUserPreferences(ownerId: string): Promise<UserPreferenceRecord> {
  const existing = await offlineDB.user_preferences.get(`prefs_${ownerId}`);
  if (existing) return existing;

  const now = Date.now();
  const prefs: UserPreferenceRecord = {
    id: `prefs_${ownerId}`,
    ownerId,
    gameId: 'global',
    soundEnabled: true,
    reducedMotion: false,
    touchControlsMode: 'auto',
    favorites: [],
    createdAt: now,
    updatedAt: now,
    schemaVersion: 1,
    syncStatus: 'local_only',
  };
  await offlineDB.user_preferences.put(prefs);
  return prefs;
}

export async function toggleFavoriteGame(ownerId: string, gameId: string, isSignedIn: boolean): Promise<string[]> {
  return offlineDB.transaction('rw', offlineDB.user_preferences, offlineDB.sync_queue, async () => {
    const prefs = await ensureUserPreferences(ownerId);
    const exists = prefs.favorites.includes(gameId);
    const nextFavorites = exists
      ? prefs.favorites.filter((id) => id !== gameId)
      : [...prefs.favorites, gameId];
    const now = Date.now();
    await offlineDB.user_preferences.put({
      ...prefs,
      favorites: nextFavorites,
      updatedAt: now,
      syncStatus: isSignedIn ? 'pending' : 'local_only',
    });

    if (isSignedIn) {
      await offlineDB.sync_queue.put({
        id: `sync_fav_${ownerId}_${now}`,
        idempotencyKey: `fav_${ownerId}_${now}`,
        gameId: 'global',
        entityType: 'favorite',
        entityId: `prefs_${ownerId}`,
        payload: { favorites: nextFavorites, updatedAt: now },
        attempts: 0,
        nextRetryAt: now,
        createdAt: now,
        updatedAt: now,
        schemaVersion: 1,
        syncStatus: 'pending',
      });
    }
    return nextFavorites;
  });
}

export async function saveGameState(
  ownerId: string,
  gameId: string,
  payload: Record<string, unknown>,
  score: number,
  label: string,
  schemaVersion = 1,
  queueCloudSync = false,
): Promise<LocalGameSave> {
  const saveId = `${ownerId}_${gameId}`;
  const now = Date.now();

  return offlineDB.transaction('rw', offlineDB.local_game_saves, offlineDB.sync_queue, async () => {
    const existing = await offlineDB.local_game_saves.get(saveId);
    const record: LocalGameSave = {
      id: saveId,
      ownerId,
      gameId,
      payload,
      score,
      label,
      schemaVersion,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
      syncStatus: queueCloudSync ? 'pending' : 'local_only',
    };
    await offlineDB.local_game_saves.put(record);

    if (queueCloudSync) {
      await offlineDB.sync_queue.put({
        id: `sync_save_${saveId}`,
        idempotencyKey: `save_${saveId}_${now}`,
        gameId,
        entityType: 'game_save',
        entityId: saveId,
        payload: {
          saveId,
          gameId,
          score,
          label,
          schemaVersion,
          payload,
          updatedAt: now,
        },
        attempts: 0,
        nextRetryAt: now,
        createdAt: now,
        updatedAt: now,
        schemaVersion: 1,
        syncStatus: 'pending',
      });
    }

    return record;
  });
}

export async function loadGameState(ownerId: string, gameId: string): Promise<LocalGameSave | undefined> {
  return offlineDB.local_game_saves.get(`${ownerId}_${gameId}`);
}

export async function clearGameSave(ownerId: string, gameId: string): Promise<void> {
  await offlineDB.local_game_saves.delete(`${ownerId}_${gameId}`);
}

export async function recordGameResult(params: {
  ownerId: string;
  playerName: string;
  gameId: string;
  score: number;
  durationSec: number;
  mode: 'single' | 'local-2p' | 'online-1v1';
  won?: boolean;
  isSignedIn: boolean;
}): Promise<{ newAchievements: LocalAchievement[]; localBest: number }> {
  const now = Date.now();
  const idSuffix = `${now}_${Math.random().toString(36).slice(2, 7)}`;

  return offlineDB.transaction(
    'rw',
    [
      offlineDB.local_game_sessions,
      offlineDB.local_scores,
      offlineDB.local_achievements,
      offlineDB.guest_profiles,
      offlineDB.sync_queue,
    ],
    async () => {
      const session: LocalGameSession = {
        id: `sess_${idSuffix}`,
        ownerId: params.ownerId,
        gameId: params.gameId,
        mode: params.mode,
        score: params.score,
        durationSec: Math.max(1, Math.round(params.durationSec)),
        completed: true,
        verified: false,
        createdAt: now,
        updatedAt: now,
        schemaVersion: 1,
        syncStatus: params.isSignedIn ? 'pending' : 'local_only',
      };
      await offlineDB.local_game_sessions.put(session);

      const scoreRecord: LocalScore = {
        id: `score_${idSuffix}`,
        ownerId: params.ownerId,
        playerName: params.playerName,
        gameId: params.gameId,
        score: params.score,
        mode: params.mode,
        verified: false,
        createdAt: now,
        updatedAt: now,
        schemaVersion: 1,
        syncStatus: 'local_only',
      };
      await offlineDB.local_scores.put(scoreRecord);

      if (params.isSignedIn) {
        await offlineDB.sync_queue.put({
          id: `sync_sess_${session.id}`,
          idempotencyKey: `sess_${session.id}`,
          gameId: params.gameId,
          entityType: 'session',
          entityId: session.id,
          payload: {
            gameId: params.gameId,
            score: params.score,
            durationSec: session.durationSec,
            mode: params.mode,
            won: Boolean(params.won),
            createdAt: now,
          },
          attempts: 0,
          nextRetryAt: now,
          createdAt: now,
          updatedAt: now,
          schemaVersion: 1,
          syncStatus: 'pending',
        });
      }

      // Check local achievements
      const newAchievements: LocalAchievement[] = [];
      const unlockedIds = new Set(
        (await offlineDB.local_achievements.where('ownerId').equals(params.ownerId).toArray()).map(
          (a) => a.achievementId,
        ),
      );

      const triggers: Record<string, boolean> = {
        'first-boot': true,
        'snake-50': params.gameId === 'snake-rush' && params.score >= 50,
        'blaster-500': params.gameId === 'space-blaster' && params.score >= 500,
        'block-1000': params.gameId === 'block-master' && params.score >= 1000,
        'chess-win': params.gameId === 'chess-arena' && Boolean(params.won),
        'merge-512': params.gameId === 'number-merge' && params.score >= 1500,
        'mine-clear': params.gameId === 'mine-hunter' && Boolean(params.won),
        'sudoku-solve': params.gameId === 'sudoku-master' && Boolean(params.won),
      };

      let xpGain = Math.min(40, Math.max(10, Math.floor(params.score / 25)));
      for (const def of ACHIEVEMENT_CATALOG) {
        if (!unlockedIds.has(def.id) && triggers[def.id]) {
          const ach: LocalAchievement = {
            id: `ach_${params.ownerId}_${def.id}`,
            ownerId: params.ownerId,
            achievementId: def.id,
            gameId: def.gameId,
            title: def.title,
            description: def.description,
            xpReward: def.xpReward,
            unlockedAt: now,
            createdAt: now,
            updatedAt: now,
            schemaVersion: 1,
            syncStatus: 'local_only',
          };
          await offlineDB.local_achievements.put(ach);
          newAchievements.push(ach);
          xpGain += def.xpReward;
        }
      }

      if (!params.isSignedIn) {
        const guest = await offlineDB.guest_profiles.get('guest-active');
        if (guest) {
          const nextXp = guest.xp + xpGain;
          await offlineDB.guest_profiles.put({
            ...guest,
            xp: nextXp,
            level: Math.max(1, Math.floor(nextXp / 250) + 1),
            updatedAt: now,
          });
        }
      }

      const gameScores = await offlineDB.local_scores.where('gameId').equals(params.gameId).toArray();
      const localBest = gameScores.reduce((max, s) => Math.max(max, s.score), 0);

      return { newAchievements, localBest };
    },
  );
}

export async function getStorageUsageInfo(): Promise<{
  usedBytes: number;
  quotaBytes: number;
  downloadedCount: number;
  pendingSyncCount: number;
}> {
  let usedBytes = 0;
  let quotaBytes = 50 * 1024 * 1024;
  if (typeof navigator !== 'undefined' && navigator.storage?.estimate) {
    try {
      const est = await navigator.storage.estimate();
      usedBytes = est.usage ?? 0;
      quotaBytes = est.quota ?? quotaBytes;
    } catch {
      // ignore quota estimation errors
    }
  }
  const downloadedCount = await offlineDB.downloaded_games.where('status').equals('ready').count();
  const pendingSyncCount = await offlineDB.sync_queue
    .filter((item) => item.syncStatus === 'pending' || item.syncStatus === 'failed')
    .count();

  return { usedBytes, quotaBytes, downloadedCount, pendingSyncCount };
}
