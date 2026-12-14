import React from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Download, Heart, Play } from 'lucide-react';
import type { GameMetadata } from '../types/arcade';
import { GameArtwork } from './GameArtwork';
import { useArcadeStore } from '../store/useArcadeStore';
import { downloadGameOffline } from '../offline/downloadManager';

export const GameCard: React.FC<{ game: GameMetadata }> = ({ game }) => {
  const downloadedGames = useArcadeStore((s) => s.downloadedGames);
  const favorites = useArcadeStore((s) => s.favorites);
  const toggleFavorite = useArcadeStore((s) => s.toggleFavorite);
  const refreshLocalState = useArcadeStore((s) => s.refreshLocalState);

  const dlRecord = downloadedGames.find((d) => d.gameId === game.id);
  const isCached = dlRecord?.status === 'ready';
  const isDownloading = dlRecord?.status === 'downloading';
  const isFavorite = favorites.includes(game.id);

  const handleCache = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    await downloadGameOffline(game.id);
    await refreshLocalState();
  };

  return (
    <article className="nb-card nb-card-hover flex flex-col overflow-hidden">
      <Link to={`/games/${game.slug}`} className="block aspect-[4/3] border-b-[3px] border-[#171717] overflow-hidden bg-[#FFFDF5]">
        <GameArtwork game={game} />
      </Link>

      <div className="p-4 flex flex-col flex-1 justify-between gap-3">
        <div>
          <div className="flex items-start justify-between gap-2">
            <Link to={`/games/${game.slug}`} className="font-display text-lg leading-tight hover:underline">
              {game.title}
            </Link>
            <button
              onClick={() => toggleFavorite(game.id)}
              aria-label={isFavorite ? 'Remove favorite' : 'Add favorite'}
              className="p-1.5 border-2 border-[#171717] bg-white hover:bg-[#FF70A6]/25 shrink-0"
            >
              <Heart className={`w-4 h-4 ${isFavorite ? 'fill-[#FF70A6] text-[#171717]' : 'text-[#171717]'}`} />
            </button>
          </div>

          <p className="mt-1.5 text-xs font-mono text-neutral-700">
            <span>{game.genre}</span>
            <span aria-hidden="true"> · </span>
            <span>{game.downloadSizeKB} KB</span>
            <span aria-hidden="true"> · </span>
            <span>{game.multiplayerSupported ? '1v1 Online + Offline' : 'Offline Ready'}</span>
          </p>

          <p className="mt-2 text-sm text-neutral-700 line-clamp-2 leading-snug">{game.description}</p>
        </div>

        <div className="flex items-center gap-2 pt-2">
          <Link
            to={`/play/${game.slug}`}
            className="nb-btn bg-[#FFE14D] text-[#171717] px-4 py-2 text-sm font-bold flex-1 flex items-center justify-center gap-1.5 whitespace-nowrap"
          >
            <Play className="w-4 h-4 fill-current" /> Play
          </Link>

          <button
            onClick={handleCache}
            disabled={isDownloading}
            title={isCached ? 'Cached for offline launch' : 'Download for offline launch'}
            className={`nb-btn px-3 py-2 text-sm font-bold flex items-center gap-1 whitespace-nowrap ${
              isCached ? 'bg-[#B7F7A8]' : 'bg-white'
            }`}
          >
            {isCached ? <CheckCircle2 className="w-4 h-4" /> : <Download className="w-4 h-4" />}
            <span className="sr-only sm:not-sr-only">{isCached ? 'Cached' : isDownloading ? '...' : 'Save'}</span>
          </button>
        </div>
      </div>
    </article>
  );
};
