import { GAME_CATALOG } from '../games/catalog';
import { offlineDB } from './db';
import type { DownloadedGameRecord } from '../types/arcade';

const OFFLINE_CACHE_NAME = 'arcadehub-offline-bundles-v1';

export async function downloadGameOffline(
  gameId: string,
  onProgress?: (progress: number) => void,
): Promise<DownloadedGameRecord> {
  const game = GAME_CATALOG.find((g) => g.id === gameId);
  if (!game) {
    throw new Error(`Unknown game: ${gameId}`);
  }

  const now = Date.now();
  const initialRecord: DownloadedGameRecord = {
    id: game.id,
    gameId: game.id,
    version: game.version,
    sizeBytes: game.downloadSizeKB * 1024,
    status: 'downloading',
    progress: 10,
    cachedAssets: [],
    createdAt: now,
    updatedAt: now,
    schemaVersion: 1,
    syncStatus: 'local_only',
  };

  await offlineDB.downloaded_games.put(initialRecord);
  onProgress?.(15);

  const cachedAssets: string[] = [];
  const assetsToCache = [...game.requiredAssets, `/games/${game.slug}`, `/play/${game.slug}`];

  if (typeof window !== 'undefined' && 'caches' in window) {
    try {
      const cache = await caches.open(OFFLINE_CACHE_NAME);
      const total = Math.max(1, game.requiredAssets.length + 1);

      // Ensure app shell root is cached
      try {
        const rootResp = await fetch('/', { cache: 'reload' });
        if (rootResp.ok) {
          await cache.put('/', rootResp.clone());
          cachedAssets.push('/');
        }
      } catch {
        // Fallback if already offline while shell is in SW cache
      }
      onProgress?.(45);

      for (let i = 0; i < game.requiredAssets.length; i++) {
        const assetUrl = game.requiredAssets[i];
        try {
          const resp = await fetch(assetUrl);
          if (resp.ok) {
            await cache.put(assetUrl, resp.clone());
            cachedAssets.push(assetUrl);
          }
        } catch {
          // Skip transient fetch error if offline
        }
        onProgress?.(Math.min(95, Math.round(45 + ((i + 1) / total) * 50)));
      }

      // Store offline bundle manifest marker
      const manifestBlob = new Response(
        JSON.stringify({
          gameId: game.id,
          version: game.version,
          cachedAt: Date.now(),
          assets: assetsToCache,
        }),
        { headers: { 'Content-Type': 'application/json' } },
      );
      await cache.put(`/__offline_bundle/${game.id}`, manifestBlob);
      cachedAssets.push(`/__offline_bundle/${game.id}`);
    } catch (err) {
      await offlineDB.downloaded_games.put({
        ...initialRecord,
        status: 'error',
        progress: 0,
        updatedAt: Date.now(),
      });
      throw err;
    }
  }

  onProgress?.(100);
  const completed: DownloadedGameRecord = {
    ...initialRecord,
    status: 'ready',
    progress: 100,
    cachedAssets,
    updatedAt: Date.now(),
  };
  await offlineDB.downloaded_games.put(completed);
  return completed;
}

export async function removeDownloadedGame(gameId: string): Promise<void> {
  const existing = await offlineDB.downloaded_games.get(gameId);
  if (typeof window !== 'undefined' && 'caches' in window && existing) {
    const cache = await caches.open(OFFLINE_CACHE_NAME);
    for (const asset of existing.cachedAssets) {
      if (asset !== '/') {
        await cache.delete(asset);
      }
    }
  }
  await offlineDB.downloaded_games.delete(gameId);
}

export async function installEssentialPack(
  onGameComplete?: (gameId: string, done: number, total: number) => void,
): Promise<void> {
  const essentials = GAME_CATALOG.filter((g) => g.essential);
  for (let i = 0; i < essentials.length; i++) {
    const game = essentials[i];
    const existing = await offlineDB.downloaded_games.get(game.id);
    if (!existing || existing.status !== 'ready' || existing.version !== game.version) {
      await downloadGameOffline(game.id);
    }
    onGameComplete?.(game.id, i + 1, essentials.length);
  }
}

export async function listDownloadedGames(): Promise<DownloadedGameRecord[]> {
  return offlineDB.downloaded_games.toArray();
}

const autoCacheInFlight = new Map<string, Promise<boolean>>();

export async function ensureGameAutoCached(gameId: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return false;
  }
  const game = GAME_CATALOG.find((g) => g.id === gameId || g.slug === gameId);
  if (!game || !game.offlineCompatible) {
    return false;
  }

  const inflight = autoCacheInFlight.get(game.id);
  if (inflight) {
    return inflight;
  }

  const task = (async () => {
    try {
      const existing = await offlineDB.downloaded_games.get(game.id);
      if (existing && existing.status === 'ready' && existing.version === game.version) {
        return false;
      }
      await downloadGameOffline(game.id);
      return true;
    } catch {
      return false;
    } finally {
      autoCacheInFlight.delete(game.id);
    }
  })();

  autoCacheInFlight.set(game.id, task);
  return task;
}
