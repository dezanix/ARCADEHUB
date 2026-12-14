import React, { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { GAME_CATALOG } from '../games/catalog';
import { GameCard } from '../components/GameCard';
import { useArcadeStore } from '../store/useArcadeStore';
import type { GameGenre } from '../types/arcade';

const GENRES: ('All' | GameGenre)[] = ['All', 'Arcade', 'Puzzle', 'Strategy', 'Sports', 'Shooter', 'Runner', 'Logic'];

export const ExplorePage: React.FC = () => {
  const [query, setQuery] = useState('');
  const [genre, setGenre] = useState<'All' | GameGenre>('All');
  const [onlyCached, setOnlyCached] = useState(false);
  const [onlyMultiplayer, setOnlyMultiplayer] = useState(false);
  const downloadedGames = useArcadeStore((s) => s.downloadedGames);

  const cachedSet = useMemo(
    () => new Set(downloadedGames.filter((d) => d.status === 'ready').map((d) => d.gameId)),
    [downloadedGames],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return GAME_CATALOG.filter((game) => {
      if (genre !== 'All' && game.genre !== genre) return false;
      if (onlyCached && !cachedSet.has(game.id)) return false;
      if (onlyMultiplayer && !game.multiplayerSupported) return false;
      if (q && !game.title.toLowerCase().includes(q) && !game.description.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [query, genre, onlyCached, onlyMultiplayer, cachedSet]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl sm:text-4xl">Explore Games</h1>
        <p className="text-sm text-neutral-700 mt-1">
          All {GAME_CATALOG.length} playable games run natively in your browser with full offline support.
        </p>
      </div>

      <div className="nb-card p-4 space-y-4">
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-500" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search games by title or mechanic..."
              className="w-full nb-border-2 bg-[#FFFDF5] pl-10 pr-4 py-2 text-sm font-medium focus:outline-none focus:bg-white"
            />
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => setOnlyCached((v) => !v)}
              className={`nb-btn px-3.5 py-2 text-xs font-bold whitespace-nowrap ${onlyCached ? 'bg-[#B7F7A8]' : 'bg-white'}`}
            >
              Cached Only
            </button>
            <button
              onClick={() => setOnlyMultiplayer((v) => !v)}
              className={`nb-btn px-3.5 py-2 text-xs font-bold whitespace-nowrap ${onlyMultiplayer ? 'bg-[#6685FF] text-white' : 'bg-white'}`}
            >
              Multiplayer 1v1
            </button>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {GENRES.map((g) => (
            <button
              key={g}
              onClick={() => setGenre(g)}
              className={`px-3 py-1.5 text-xs font-bold border-2 border-[#171717] transition-colors ${
                genre === g ? 'bg-[#FFE14D]' : 'bg-white hover:bg-[#FFFDF5]'
              }`}
            >
              {g}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="nb-card p-10 text-center">
          <h3 className="font-display text-xl mb-2">No matching games found</h3>
          <p className="text-sm text-neutral-600 mb-4">Try clearing your search or category filters.</p>
          <button
            onClick={() => {
              setQuery('');
              setGenre('All');
              setOnlyCached(false);
              setOnlyMultiplayer(false);
            }}
            className="nb-btn bg-[#FFE14D] px-5 py-2 text-sm font-bold"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {filtered.map((game) => (
            <GameCard key={game.id} game={game} />
          ))}
        </div>
      )}
    </div>
  );
};
