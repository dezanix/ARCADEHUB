import React, { useEffect, useState } from 'react';
import { CheckCircle2, Download, RefreshCw, Trash2 } from 'lucide-react';
import { GAME_CATALOG } from '../games/catalog';
import { offlineDB } from '../offline/db';
import { downloadGameOffline, removeDownloadedGame } from '../offline/downloadManager';
import { useArcadeStore } from '../store/useArcadeStore';
import type { SyncQueueItem } from '../types/arcade';

export const DownloadsPage: React.FC = () => {
  const downloadedGames = useArcadeStore((s) => s.downloadedGames);
  const storageUsedBytes = useArcadeStore((s) => s.storageUsedBytes);
  const storageQuotaBytes = useArcadeStore((s) => s.storageQuotaBytes);
  const isSyncing = useArcadeStore((s) => s.isSyncing);
  const lastSyncMessage = useArcadeStore((s) => s.lastSyncMessage);
  const syncNow = useArcadeStore((s) => s.syncNow);
  const user = useArcadeStore((s) => s.user);
  const refreshLocalState = useArcadeStore((s) => s.refreshLocalState);

  const [queueItems, setQueueItems] = useState<SyncQueueItem[]>([]);
  const [progressMap, setProgressMap] = useState<Record<string, number>>({});

  useEffect(() => {
    offlineDB.sync_queue.toArray().then(setQueueItems);
  }, [downloadedGames, isSyncing]);

  const handleDownload = async (gameId: string) => {
    await downloadGameOffline(gameId, (pct) => {
      setProgressMap((prev) => ({ ...prev, [gameId]: pct }));
    });
    await refreshLocalState();
  };

  const handleRemove = async (gameId: string) => {
    await removeDownloadedGame(gameId);
    setProgressMap((prev) => {
      const next = { ...prev };
      delete next[gameId];
      return next;
    });
    await refreshLocalState();
  };

  const dlMap = new Map(downloadedGames.map((d) => [d.gameId, d]));
  const totalBundleKB = downloadedGames
    .filter((d) => d.status === 'ready')
    .reduce((sum, d) => sum + Math.round(d.sizeBytes / 1024), 0);

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl">Downloads &amp; Sync Manager</h1>
          <p className="text-sm text-neutral-700 mt-1">
            Inspect cached game bundles, browser storage usage, and pending cloud synchronization queue.
          </p>
        </div>

        <button
          onClick={() => syncNow()}
          disabled={!user || isSyncing}
          className="nb-btn bg-[#FFE14D] px-5 py-2.5 text-sm font-bold flex items-center gap-2"
        >
          <RefreshCw className={`w-4 h-4 ${isSyncing ? 'animate-spin' : ''}`} />
          {user ? (isSyncing ? 'Syncing...' : 'Sync Now') : 'Sign In to Cloud Sync'}
        </button>
      </div>

      {lastSyncMessage && (
        <div className="nb-card bg-[#B7F7A8] px-4 py-3 text-sm font-bold">{lastSyncMessage}</div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="nb-card p-5 bg-white">
          <div className="font-mono text-xs text-neutral-500">CACHED PACKAGES</div>
          <div className="font-display text-3xl mt-1 tabular-nums">{totalBundleKB} KB</div>
        </div>
        <div className="nb-card p-5 bg-white">
          <div className="font-mono text-xs text-neutral-500">INDEXEDDB + CACHE USAGE</div>
          <div className="font-display text-3xl mt-1 tabular-nums">
            {(storageUsedBytes / (1024 * 1024)).toFixed(2)} MB
          </div>
          <div className="text-xs font-mono text-neutral-500 mt-1">
            Quota: {Math.round(storageQuotaBytes / (1024 * 1024))} MB
          </div>
        </div>
        <div className="nb-card p-5 bg-white">
          <div className="font-mono text-xs text-neutral-500">PENDING CLOUD SYNC</div>
          <div className="font-display text-3xl mt-1 tabular-nums">{queueItems.length}</div>
        </div>
      </div>

      <div className="nb-card overflow-x-auto bg-white">
        <table className="w-full text-left border-collapse text-sm">
          <thead>
            <tr className="border-b-[3px] border-[#171717] bg-[#FFFDF5] font-mono text-xs">
              <th className="p-3.5">GAME</th>
              <th className="p-3.5">VERSION</th>
              <th className="p-3.5">SIZE</th>
              <th className="p-3.5">STATUS</th>
              <th className="p-3.5 text-right">ACTION</th>
            </tr>
          </thead>
          <tbody>
            {GAME_CATALOG.map((g) => {
              const rec = dlMap.get(g.id);
              const pct = progressMap[g.id] ?? rec?.progress ?? 0;
              const ready = rec?.status === 'ready';
              return (
                <tr key={g.id} className="border-b border-neutral-200">
                  <td className="p-3.5 font-bold">{g.title}</td>
                  <td className="p-3.5 font-mono text-xs">v{g.version}</td>
                  <td className="p-3.5 font-mono text-xs tabular-nums">{g.downloadSizeKB} KB</td>
                  <td className="p-3.5 font-mono text-xs">
                    {ready ? (
                      <span className="inline-flex items-center gap-1 text-emerald-700 font-bold">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Cached
                      </span>
                    ) : pct > 0 && pct < 100 ? (
                      <span>Downloading {pct}%</span>
                    ) : (
                      <span className="text-neutral-500">Not downloaded</span>
                    )}
                  </td>
                  <td className="p-3.5 text-right">
                    {ready ? (
                      <button onClick={() => handleRemove(g.id)} className="nb-btn bg-white px-3 py-1.5 text-xs font-bold inline-flex items-center gap-1">
                        <Trash2 className="w-3.5 h-3.5" /> Remove
                      </button>
                    ) : (
                      <button onClick={() => handleDownload(g.id)} className="nb-btn bg-[#B7F7A8] px-3 py-1.5 text-xs font-bold inline-flex items-center gap-1">
                        <Download className="w-3.5 h-3.5" /> Download
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};
