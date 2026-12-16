import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, Download, Play, Swords, Trash2 } from 'lucide-react';
import { getGameBySlug } from '../games/catalog';
import { GameArtwork } from '../components/GameArtwork';
import { loadGameState, offlineDB } from '../offline/db';
import { downloadGameOffline, removeDownloadedGame } from '../offline/downloadManager';
import { useArcadeStore } from '../store/useArcadeStore';
import type { LocalGameSave } from '../types/arcade';

export const GameDetailsPage: React.FC = () => {
  const { slug } = useParams();
  const game = getGameBySlug(slug);
  const ownerId = useArcadeStore((s) => s.getOwnerId());
  const downloadedGames = useArcadeStore((s) => s.downloadedGames);
  const isBrowserOnline = useArcadeStore((s) => s.isBrowserOnline);
  const refreshLocalState = useArcadeStore((s) => s.refreshLocalState);

  const [bestScore, setBestScore] = useState(0);
  const [savedSnapshot, setSavedSnapshot] = useState<LocalGameSave | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!game) return;
    let active = true;
    (async () => {
      const [scores, save] = await Promise.all([
        offlineDB.local_scores.where('gameId').equals(game.id).toArray(),
        loadGameState(ownerId, game.id),
      ]);
      if (!active) return;
      setBestScore(scores.reduce((m, s) => Math.max(m, s.score), 0));
      setSavedSnapshot(save ?? null);
    })();
    return () => {
      active = false;
    };
  }, [game, ownerId]);

  if (!game) {
    return (
      <div className="nb-card p-8 text-center">
        <h1 className="font-display text-2xl mb-2">Game Not Found</h1>
        <Link to="/games" className="nb-btn bg-[#FFE14D] px-5 py-2 text-sm font-bold inline-block mt-3">
          Back to Catalog
        </Link>
      </div>
    );
  }

  const dl = downloadedGames.find((d) => d.gameId === game.id);
  const isCached = dl?.status === 'ready';

  const handleToggleDownload = async () => {
    setBusy(true);
    try {
      if (isCached) await removeDownloadedGame(game.id);
      else await downloadGameOffline(game.id);
      await refreshLocalState();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-8">
      <Link to="/games" className="inline-flex items-center gap-2 text-sm font-bold hover:underline">
        <ArrowLeft className="w-4 h-4" /> Back to Explore Games
      </Link>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        <div className="lg:col-span-5 nb-card overflow-hidden bg-[#FFFDF5] aspect-[4/3]">
          <GameArtwork game={game} />
        </div>

        <div className="lg:col-span-7 nb-card p-6 sm:p-8 flex flex-col justify-between gap-6">
          <div>
            <p className="font-mono text-xs text-neutral-600 mb-2">
              {game.genre} · v{game.version} · {game.sourceType === 'open-source' ? `Open Source (${game.license})` : 'Original'}
            </p>
            <h1 className="font-display text-3xl sm:text-4xl">{game.title}</h1>
            <p className="mt-3 text-base text-neutral-800 leading-relaxed">{game.description}</p>

            <div className="mt-6 grid grid-cols-2 sm:grid-cols-3 gap-4 border-t-2 border-b-2 border-[#171717] py-4 font-mono text-xs">
              <div>
                <div className="text-neutral-500">LOCAL HIGH SCORE</div>
                <div className="text-lg font-bold tabular-nums mt-0.5">{bestScore}</div>
              </div>
              <div>
                <div className="text-neutral-500">BUNDLE SIZE</div>
                <div className="text-lg font-bold tabular-nums mt-0.5">{game.downloadSizeKB} KB</div>
              </div>
              <div>
                <div className="text-neutral-500">PLAYERS</div>
                <div className="text-lg font-bold mt-0.5">
                  {game.minPlayers === game.maxPlayers ? `${game.minPlayers}P` : `${game.minPlayers}–${game.maxPlayers}P`}
                </div>
              </div>
            </div>

            <div className="mt-4 text-sm">
              <strong>Controls:</strong> {game.controlsSummary}
            </div>

            <div className="mt-4 nb-border-2 bg-[#FFFDF5] p-3 text-xs font-mono space-y-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span><strong>Author:</strong> {game.originalAuthor}</span>
                <span><strong>License:</strong> {game.license} · <strong>Status:</strong> {game.integrationStatus.toUpperCase()}</span>
              </div>
              <div className="text-neutral-700">
                <strong>Attribution:</strong> {game.attributionRequirements}
              </div>
              {game.sourceRepository.startsWith('http') && (
                <div>
                  <a
                    href={game.sourceRepository}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline font-bold text-[#171717]"
                  >
                    Source Repository: {game.sourceRepository}
                  </a>
                </div>
              )}
            </div>

            {savedSnapshot && (
              <div className="mt-4 nb-border-2 bg-[#B7F7A8] px-4 py-2.5 text-xs font-mono">
                Saved state available: <strong>{savedSnapshot.label}</strong> (Score {savedSnapshot.score})
              </div>
            )}
          </div>

          <div className="flex flex-wrap gap-3">
            <Link
              to={`/play/${game.slug}`}
              className="nb-btn bg-[#FFE14D] px-6 py-3 text-sm font-bold flex items-center gap-2"
            >
              <Play className="w-4 h-4 fill-current" />
              {savedSnapshot ? 'Play / Resume Game' : 'Play Offline / Solo'}
            </Link>

            {game.multiplayerSupported && (
              isBrowserOnline ? (
                game.slug === 'uno-no-mercy' ? (
                  <Link
                    to="/play/uno-no-mercy?tab=online"
                    className="nb-btn bg-[#4169FF] text-white px-5 py-3 text-sm font-bold flex items-center gap-2"
                  >
                    <Swords className="w-4 h-4" /> Private Room (2–10P)
                  </Link>
                ) : game.maxPlayers > 2 ? (
                  <Link
                    to={`/room?game=${game.slug}`}
                    className="nb-btn bg-[#6685FF] text-white px-5 py-3 text-sm font-bold flex items-center gap-2"
                  >
                    <Swords className="w-4 h-4" /> Private Race Room (Up to {game.maxPlayers}P)
                  </Link>
                ) : (
                  <Link
                    to={`/matchmaking?game=${game.slug}`}
                    className="nb-btn bg-[#6685FF] text-white px-5 py-3 text-sm font-bold flex items-center gap-2"
                  >
                    <Swords className="w-4 h-4" /> Play Online 1v1
                  </Link>
                )
              ) : (
                <button
                  disabled
                  title="Internet connection required for online multiplayer"
                  className="nb-btn bg-neutral-200 px-5 py-3 text-sm font-bold flex items-center gap-2"
                >
                  <Swords className="w-4 h-4" />
                  Online Multiplayer (Offline)
                </button>
              )
            )}

            <button
              onClick={handleToggleDownload}
              disabled={busy}
              className={`nb-btn px-4 py-3 text-sm font-bold flex items-center gap-2 ${
                isCached ? 'bg-[#B7F7A8]' : 'bg-white'
              }`}
            >
              {isCached ? <CheckCircle2 className="w-4 h-4" /> : <Download className="w-4 h-4" />}
              {isCached ? 'Cached Offline' : 'Download Offline'}
              {isCached && <Trash2 className="w-3.5 h-3.5 ml-1 text-neutral-700" />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
