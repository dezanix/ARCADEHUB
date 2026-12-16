import { create } from 'zustand';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { auth, db as firestore, testFirestoreConnection } from '../lib/firebase';
import {
  ensureGuestProfile,
  ensureUserPreferences,
  getStorageUsageInfo,
  offlineDB,
  toggleFavoriteGame,
} from '../offline/db';
import { listDownloadedGames } from '../offline/downloadManager';
import { migrateGuestDataToAccount, runCloudSync } from '../offline/syncEngine';
import { soundFx } from '../sdk/soundFx';
import type { DownloadedGameRecord, LocalGuestProfile } from '../types/arcade';

interface ArcadeStoreState {
  initialized: boolean;
  authReady: boolean;
  user: User | null;
  guestProfile: LocalGuestProfile | null;
  username: string;
  avatarColor: string;
  xp: number;
  level: number;
  isBrowserOnline: boolean;
  soundEnabled: boolean;
  favorites: string[];
  downloadedGames: DownloadedGameRecord[];
  storageUsedBytes: number;
  storageQuotaBytes: number;
  pendingSyncCount: number;
  isSyncing: boolean;
  lastSyncMessage: string | null;

  initializeApp: () => Promise<void>;
  refreshConnectivity: () => Promise<boolean>;
  refreshLocalState: () => Promise<void>;
  syncNow: () => Promise<void>;
  toggleSound: () => Promise<void>;
  toggleFavorite: (gameId: string) => Promise<void>;
  getOwnerId: () => string;
}

export const useArcadeStore = create<ArcadeStoreState>((set, get) => ({
  initialized: false,
  authReady: false,
  user: null,
  guestProfile: null,
  username: 'Guest Player',
  avatarColor: '#FFE14D',
  xp: 0,
  level: 1,
  isBrowserOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
  soundEnabled: true,
  favorites: [],
  downloadedGames: [],
  storageUsedBytes: 0,
  storageQuotaBytes: 50 * 1024 * 1024,
  pendingSyncCount: 0,
  isSyncing: false,
  lastSyncMessage: null,

  getOwnerId: () => {
    const s = get();
    return s.user?.uid ?? s.guestProfile?.guestId ?? 'guest_local';
  },

  initializeApp: async () => {
    if (get().initialized) return;
    set({ initialized: true });

    try {
      const guest = await ensureGuestProfile();
      const prefs = await ensureUserPreferences(guest.guestId);
      soundFx.setEnabled(prefs.soundEnabled);

      set({
        guestProfile: guest,
        username: guest.displayName,
        avatarColor: guest.avatarColor,
        xp: guest.xp,
        level: guest.level,
        soundEnabled: prefs.soundEnabled,
        favorites: prefs.favorites,
      });

      await get().refreshLocalState();
    } catch {
      const fallbackSuffix = Math.floor(1000 + Math.random() * 9000);
      set({
        guestProfile: {
          id: 'guest-active',
          guestId: `guest_${fallbackSuffix}`,
          displayName: `Player_${fallbackSuffix}`,
          avatarColor: '#FFE14D',
          xp: 0,
          level: 1,
          gameId: 'global',
          createdAt: Date.now(),
          updatedAt: Date.now(),
          schemaVersion: 1,
          syncStatus: 'local_only',
        },
        username: `Player_${fallbackSuffix}`,
      });
    }

    await get().refreshConnectivity();
    testFirestoreConnection();

    onAuthStateChanged(auth, async (firebaseUser) => {
      set({ user: firebaseUser, authReady: true });
      if (firebaseUser) {
        const display =
          firebaseUser.displayName?.trim() ||
          firebaseUser.email?.split('@')[0] ||
          'ArcadePlayer';
        await migrateGuestDataToAccount(firebaseUser.uid, display, firebaseUser.email ?? '');
        try {
          const snap = await getDoc(doc(firestore, 'users', firebaseUser.uid));
          if (snap.exists()) {
            const data = snap.data();
            set({
              username: data.username ?? display,
              avatarColor: data.avatarColor ?? '#6685FF',
              xp: data.xp ?? 0,
              level: data.level ?? 1,
              favorites: Array.isArray(data.favorites) ? data.favorites : get().favorites,
            });
          } else {
            set({ username: display });
          }
        } catch {
          set({ username: display });
        }
        const userPrefs = await ensureUserPreferences(firebaseUser.uid);
        soundFx.setEnabled(userPrefs.soundEnabled);
        set({ soundEnabled: userPrefs.soundEnabled });
      } else {
        const currentGuest = await ensureGuestProfile();
        set({
          guestProfile: currentGuest,
          username: currentGuest.displayName,
          avatarColor: currentGuest.avatarColor,
          xp: currentGuest.xp,
          level: currentGuest.level,
        });
      }
      await get().refreshLocalState();
    });

    if (typeof window !== 'undefined') {
      const handleOnline = async () => {
        set({ isBrowserOnline: true });
        const reachable = await get().refreshConnectivity();
        if (reachable && get().user) {
          await get().syncNow();
        }
      };
      const handleOffline = () => {
        set({ isBrowserOnline: false });
      };
      window.addEventListener('online', handleOnline);
      window.addEventListener('offline', handleOffline);
    }
  },

  refreshConnectivity: async () => {
    const browserOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;
    set({ isBrowserOnline: browserOnline });
    return browserOnline;
  },

  refreshLocalState: async () => {
    const ownerId = get().getOwnerId();
    const [downloaded, storage, prefs, guest] = await Promise.all([
      listDownloadedGames(),
      getStorageUsageInfo(),
      ensureUserPreferences(ownerId),
      ensureGuestProfile(),
    ]);

    const updates: Partial<ArcadeStoreState> = {
      downloadedGames: downloaded,
      storageUsedBytes: storage.usedBytes,
      storageQuotaBytes: storage.quotaBytes,
      pendingSyncCount: storage.pendingSyncCount,
      favorites: prefs.favorites,
      guestProfile: guest,
    };

    if (!get().user) {
      updates.xp = guest.xp;
      updates.level = guest.level;
      updates.username = guest.displayName;
    } else {
      try {
        const snap = await getDoc(doc(firestore, 'users', get().user!.uid));
        if (snap.exists()) {
          updates.xp = snap.data().xp ?? get().xp;
          updates.level = snap.data().level ?? get().level;
        }
      } catch {
        // Offline fallback keeps current in-memory user XP
      }
    }

    set(updates);
  },

  syncNow: async () => {
    const uid = get().user?.uid ?? null;
    if (!uid || get().isSyncing) return;
    set({ isSyncing: true, lastSyncMessage: null });
    try {
      const result = await runCloudSync(uid);
      await get().refreshLocalState();
      if (result.skippedOffline) {
        set({ lastSyncMessage: 'Offline — queued data preserved locally.' });
      } else {
        set({
          lastSyncMessage:
            result.synced > 0
              ? `Synced ${result.synced} record${result.synced === 1 ? '' : 's'} to cloud.`
              : 'All cloud saves are up to date.',
        });
      }
    } finally {
      set({ isSyncing: false });
    }
  },

  toggleSound: async () => {
    const ownerId = get().getOwnerId();
    const prefs = await ensureUserPreferences(ownerId);
    const next = !get().soundEnabled;
    soundFx.setEnabled(next);
    await offlineDB.user_preferences.put({
      ...prefs,
      soundEnabled: next,
      updatedAt: Date.now(),
    });
    set({ soundEnabled: next });
  },

  toggleFavorite: async (gameId: string) => {
    const ownerId = get().getOwnerId();
    const nextFavs = await toggleFavoriteGame(ownerId, gameId, Boolean(get().user));
    set({ favorites: nextFavs });
    await get().refreshLocalState();
  },
}));
