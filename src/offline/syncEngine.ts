import { z } from 'zod';
import { doc, setDoc, getDoc } from 'firebase/firestore';
import { getApiUrl } from '../lib/backendUrl';
import { db as firestore, handleFirestoreError, OperationType } from '../lib/firebase';
import { offlineDB } from './db';

const SaveSyncSchema = z.object({
  saveId: z.string().min(1),
  gameId: z.string().min(1),
  score: z.number().min(0),
  label: z.string().max(120),
  schemaVersion: z.number().int().positive(),
  payload: z.record(z.string(), z.unknown()),
  updatedAt: z.number(),
});

const FavoriteSyncSchema = z.object({
  favorites: z.array(z.string().max(64)).max(50),
  updatedAt: z.number(),
});

const SessionSyncSchema = z.object({
  gameId: z.string().min(1),
  score: z.number().min(0),
  durationSec: z.number().min(1),
  mode: z.string(),
  won: z.boolean(),
  createdAt: z.number(),
});

export async function verifyApiConnectivity(): Promise<boolean> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return false;
  }
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    const res = await fetch(getApiUrl('/api/health'), { cache: 'no-store', signal: controller.signal });
    clearTimeout(timer);
    const ct = res.headers.get('content-type') ?? '';
    if (!res.ok || !ct.includes('application/json')) {
      return false;
    }
    const data = (await res.json()) as { ok?: boolean };
    return Boolean(data?.ok);
  } catch {
    return false;
  }
}

export interface SyncRunResult {
  synced: number;
  failed: number;
  skippedOffline: boolean;
}

export async function runCloudSync(uid: string | null): Promise<SyncRunResult> {
  if (!uid) {
    return { synced: 0, failed: 0, skippedOffline: false };
  }

  const online = typeof navigator === 'undefined' ? true : navigator.onLine;
  if (!online) {
    return { synced: 0, failed: 0, skippedOffline: true };
  }

  const now = Date.now();
  const items = await offlineDB.sync_queue
    .filter(
      (item) =>
        (item.syncStatus === 'pending' || item.syncStatus === 'failed') &&
        item.nextRetryAt <= now,
    )
    .toArray();

  let synced = 0;
  let failed = 0;

  for (const item of items) {
    await offlineDB.sync_queue.update(item.id, { syncStatus: 'syncing', updatedAt: Date.now() });
    try {
      if (item.entityType === 'game_save') {
        const parsed = SaveSyncSchema.parse(item.payload);
        const saveRef = doc(firestore, 'users', uid, 'saves', parsed.saveId);
        const remote = await getDoc(saveRef);
        const remoteUpdatedAt = remote.exists() ? Date.parse(remote.data()?.updatedAt ?? '0') : 0;

        if (!remote.exists() || parsed.updatedAt >= remoteUpdatedAt) {
          const isoNow = new Date().toISOString();
          await setDoc(
            saveRef,
            {
              id: parsed.saveId,
              userId: uid,
              gameId: parsed.gameId,
              schemaVersion: parsed.schemaVersion,
              score: parsed.score,
              label: parsed.label,
              payload: parsed.payload,
              createdAt: remote.exists() ? remote.data()?.createdAt ?? isoNow : isoNow,
              updatedAt: isoNow,
            },
            { merge: true },
          );
        }
        await offlineDB.local_game_saves.update(item.entityId, {
          syncStatus: 'synced',
          updatedAt: Date.now(),
        });
      } else if (item.entityType === 'favorite') {
        const parsed = FavoriteSyncSchema.parse(item.payload);
        const profileRef = doc(firestore, 'users', uid);
        await setDoc(
          profileRef,
          {
            favorites: parsed.favorites,
            updatedAt: new Date().toISOString(),
          },
          { merge: true },
        );
        await offlineDB.user_preferences.update(item.entityId, {
          syncStatus: 'synced',
          updatedAt: Date.now(),
        });
      } else if (item.entityType === 'session') {
        const parsed = SessionSyncSchema.parse(item.payload);
        // Record play history locally as synced; never auto-promote offline scores to verified competitive leaderboard
        await offlineDB.local_game_sessions.update(item.entityId, {
          syncStatus: 'synced',
          updatedAt: Date.now(),
        });
        const profileRef = doc(firestore, 'users', uid);
        const snap = await getDoc(profileRef);
        if (snap.exists()) {
          const cur = snap.data();
          const xpGain = Math.min(40, Math.max(10, Math.floor(parsed.score / 25)));
          const nextXp = (cur.xp ?? 0) + xpGain;
          await setDoc(
            profileRef,
            {
              gamesPlayed: (cur.gamesPlayed ?? 0) + 1,
              wins: (cur.wins ?? 0) + (parsed.won ? 1 : 0),
              xp: nextXp,
              level: Math.max(1, Math.floor(nextXp / 250) + 1),
              updatedAt: new Date().toISOString(),
            },
            { merge: true },
          );
        }
      }

      await offlineDB.sync_queue.delete(item.id);
      synced += 1;
    } catch (err) {
      const attempts = item.attempts + 1;
      const backoffMs = Math.min(60000, 1000 * Math.pow(2, attempts));
      await offlineDB.sync_queue.update(item.id, {
        syncStatus: 'failed',
        attempts,
        lastError: err instanceof Error ? err.message : 'Sync failed',
        nextRetryAt: Date.now() + backoffMs,
        updatedAt: Date.now(),
      });
      failed += 1;
    }
  }

  return { synced, failed, skippedOffline: false };
}

export async function migrateGuestDataToAccount(
  uid: string,
  username: string,
  email: string,
): Promise<{ migratedSaves: number; migratedFavorites: number }> {
  const guest = await offlineDB.guest_profiles.get('guest-active');
  if (!guest || guest.migratedToUid === uid) {
    return { migratedSaves: 0, migratedFavorites: 0 };
  }

  const profilePath = `users/${uid}`;
  const profileRef = doc(firestore, 'users', uid);
  const isoNow = new Date().toISOString();

  try {
    const existingSnap = await getDoc(profileRef);
    const guestPrefs = await offlineDB.user_preferences.get(`prefs_${guest.guestId}`);
    const userPrefs = await offlineDB.user_preferences.get(`prefs_${uid}`);
    const mergedFavorites = Array.from(
      new Set([...(guestPrefs?.favorites ?? []), ...(userPrefs?.favorites ?? [])]),
    );

    if (!existingSnap.exists()) {
      await setDoc(profileRef, {
        uid,
        username: username.slice(0, 32) || guest.displayName,
        avatarColor: guest.avatarColor,
        xp: 0,
        level: 1,
        gamesPlayed: 0,
        wins: 0,
        favorites: mergedFavorites,
        createdAt: isoNow,
        updatedAt: isoNow,
      });
    } else if (mergedFavorites.length > 0) {
      await setDoc(
        profileRef,
        {
          favorites: Array.from(
            new Set([...(existingSnap.data()?.favorites ?? []), ...mergedFavorites]),
          ),
          updatedAt: isoNow,
        },
        { merge: true },
      );
    }

    // Isolate PII email into private subcollection
    const privateRef = doc(firestore, 'users', uid, 'private', 'account');
    await setDoc(
      privateRef,
      {
        uid,
        email,
        migratedGuestId: guest.guestId,
        updatedAt: isoNow,
      },
      { merge: true },
    );

    // Migrate eligible local saves (do not promote unverified offline scores to competitive leaderboard)
    const guestSaves = await offlineDB.local_game_saves
      .where('ownerId')
      .equals(guest.guestId)
      .toArray();

    let migratedSaves = 0;
    for (const save of guestSaves) {
      const targetSaveId = `${uid}_${save.gameId}`;
      const existingUserSave = await offlineDB.local_game_saves.get(targetSaveId);
      if (!existingUserSave || save.updatedAt > existingUserSave.updatedAt) {
        const now = Date.now();
        await offlineDB.local_game_saves.put({
          ...save,
          id: targetSaveId,
          ownerId: uid,
          syncStatus: 'pending',
          updatedAt: now,
        });
        await offlineDB.sync_queue.put({
          id: `sync_save_${targetSaveId}`,
          idempotencyKey: `migrate_${targetSaveId}_${now}`,
          gameId: save.gameId,
          entityType: 'game_save',
          entityId: targetSaveId,
          payload: {
            saveId: targetSaveId,
            gameId: save.gameId,
            score: save.score,
            label: save.label,
            schemaVersion: save.schemaVersion,
            payload: save.payload,
            updatedAt: now,
          },
          attempts: 0,
          nextRetryAt: now,
          createdAt: now,
          updatedAt: now,
          schemaVersion: 1,
          syncStatus: 'pending',
        });
        migratedSaves += 1;
      }
    }

    await offlineDB.guest_profiles.update('guest-active', {
      migratedToUid: uid,
      updatedAt: Date.now(),
    });

    await runCloudSync(uid);
    return { migratedSaves, migratedFavorites: mergedFavorites.length };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, profilePath);
  }
}
