import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Download, HardDrive, Play, Trash2 } from 'lucide-react';
import { GAME_CATALOG } from '../games/catalog';
import { downloadGameOffline, installEssentialPack, removeDownloadedGame } from '../offline/downloadManager';
import { useArcadeStore } from '../store/useArcadeStore';

export const OfflineLibraryPage: React.FC = () => {
  const downloadedGames = useArcadeStore((s) => s.downloadedGames);
  const storageUsedBytes = useArcadeStore((s) => s.storageUsedBytes);
  const storageQuotaBytes = useArcadeStore((s) => s.storageQuotaBytes);
  const refreshLocalState = useArcadeStore((s) => s.refreshLocalState);

  const [packProgress, setPackProgress] = useState<string | null>(null);
  const [busyGameId, setBusyGameId] = useState<string | null>(null);

  const downloadedMap = new Map(downloadedGames.map((d) => [d.gameId, d]));
  const cachedGames = GAME_CATALOG.filter((g) => downloadedMap.get(g.id)?.status === 'ready');
  const pendingGames = GAME_CATALOG.filter((g) => downloadedMap.get(g.id)?.status !== 'ready');

  const handleInstallPack = async () => {
    setPackProgress('Preparing essential offline bundle...');
    await installEssentialPack((_id, done, total) => {
      setPackProgress(`Cached ${done} / ${total} essential games`);
    });
    await refreshLocalState();
    setTimeout(() => setPackProgress(null), 2500);
  };

  const handleDownloadOne = async (id: string) => {
    setBusyGameId(id);
    try {
      await downloadGameOffline(id);
      await refreshLocalState();
    } finally {
      setBusyGameId(null);
    }
  };

  const handleRemoveOne = async (id: string) => {
    setBusyGameId(id);
    try {
      await removeDownloadedGame(id);
      await refreshLocalState();
    } finally {
      setBusyGameId(null);
    }
  };

  const usedMB = (storageUsedBytes / (1024 * 1024)).toFixed(2);
  const quotaMB = Math.max(1, Math.round(storageQuotaBytes / (1024 * 1024)));

  return (
    <div className="space-y-8">
      <div className="nb-card bg-[#B7F7A8] p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div>
          <div className="flex items-center gap-2 font-mono text-xs font-bold mb-2">
            <HardDrive className="w-4 h-4" /> OFFLINE-FIRST LIBRARY
          </div>
          <h1 className="font-display text-3xl sm:text-4xl">Offline Ready Games</h1>
          <p className="text-sm mt-2 max-w-2xl">
            Download game bundles and artwork into browser Cache Storage &amp; IndexedDB so they launch instantaneously without internet connectivity.
          </p>
        </div>

        <div className="flex flex-col items-start md:items-end gap-2 shrink-0">
          <button onClick={handleInstallPack} className="nb-btn bg-[#FFE14D] px-5 py-3 text-sm font-bold flex items-center gap-2">
            <Download className="w-4 h-4" /> Cache Essential 6-Game Pack
          </button>
          <span className="font-mono text-xs tabular-nums">
            Browser Storage: {usedMB} MB / {quotaMB} MB
          </span>
          {packProgress && <span className="font-mono text-xs font-bold">{packProgress}</span>}
        </div>
      </div>

      {/* Downloaded / Cached */}
      <section className="space-y-4">
        <h2 className="font-display text-2xl">Downloaded &amp; Cached ({cachedGames.length})</h2>
        {cachedGames.length === 0 ? (
          <div className="nb-card p-6 text-sm text-neutral-700">
            No individual game packs explicitly pinned yet. Click <strong>Cache Essential 6-Game Pack</strong> above or save any game below to manage offline storage.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {cachedGames.map((game) => {
              const rec = downloadedMap.get(game.id);
              return (
                <div key={game.id} className="nb-card p-4 flex flex-col justify-between gap-4 bg-white">
                  <div>
                    <div className="flex items-center justify-between">
                      <h3 className="font-display text-lg">{game.title}</h3>
                      <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0" />
                    </div>
                    <p className="font-mono text-xs text-neutral-600 mt-1">
                      v{rec?.version ?? game.version} · {game.downloadSizeKB} KB · Ready Offline
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <Link to={`/play/${game.slug}`} className="nb-btn bg-[#FFE14D] px-4 py-2 text-xs font-bold flex-1 flex items-center justify-center gap-1.5">
                      <Play className="w-3.5 h-3.5 fill-current" /> Launch Offline
                    </Link>
                    <button
                      onClick={() => handleRemoveOne(game.id)}
                      disabled={busyGameId === game.id}
                      className="nb-btn bg-white px-3 py-2 text-xs font-bold flex items-center gap-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Remove
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Available to Download */}
      <section className="space-y-4">
        <h2 className="font-display text-2xl">Available for Download ({pendingGames.length})</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {pendingGames.map((game) => (
            <div key={game.id} className="nb-card p-4 flex flex-col justify-between gap-4 bg-[#FFFDF5]">
              <div>
                <h3 className="font-display text-lg">{game.title}</h3>
                <p className="font-mono text-xs text-neutral-600 mt-1">
                  {game.genre} · v{game.version} · {game.downloadSizeKB} KB
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() => handleDownloadOne(game.id)}
                  disabled={busyGameId === game.id}
                  className="nb-btn bg-[#B7F7A8] px-4 py-2 text-xs font-bold flex-1 flex items-center justify-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  {busyGameId === game.id ? 'Caching...' : 'Download Pack'}
                </button>
                <Link to={`/play/${game.slug}`} className="nb-btn bg-white px-3 py-2 text-xs font-bold">
                  Play
                </Link>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
