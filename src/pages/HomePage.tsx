import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, HardDrive, Swords, Trophy } from 'lucide-react';
import { GAME_CATALOG, HERO_BANNER_IMAGE } from '../games/catalog';
import { GameCard } from '../components/GameCard';
import { PWAInstallButton } from '../components/PWAInstallButton';
import { useArcadeStore } from '../store/useArcadeStore';

export const HomePage: React.FC = () => {
  const downloadedGames = useArcadeStore((s) => s.downloadedGames);
  const isBrowserOnline = useArcadeStore((s) => s.isBrowserOnline);
  const isApiReachable = useArcadeStore((s) => s.isApiReachable);
  const xp = useArcadeStore((s) => s.xp);
  const level = useArcadeStore((s) => s.level);

  const cachedCount = downloadedGames.filter((d) => d.status === 'ready').length;
  const featured = GAME_CATALOG.slice(0, 6);

  return (
    <div className="space-y-12">
      {/* Hero Split */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        <div className="lg:col-span-7 nb-card bg-[#FFE14D] p-6 sm:p-10 flex flex-col justify-between gap-6">
          <div>
            <p className="font-mono text-xs font-bold tracking-wide text-[#171717] mb-3">
              PLAY ANYWHERE · COMPETE EVERYWHERE
            </p>
            <h1 className="font-display text-4xl sm:text-5xl lg:text-6xl leading-[1.03] tracking-tight text-balance">
              {GAME_CATALOG.length} Arcade Classics Ready Offline &amp; Live 1v1
            </h1>
            <p className="mt-4 text-base sm:text-lg text-[#171717] max-w-2xl leading-relaxed">
              Launch single-player games without internet, persist saves locally in IndexedDB, and sync your progress or challenge rivals online whenever you reconnect.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <Link
              to="/games"
              className="nb-btn bg-[#171717] text-white px-6 py-3 text-sm sm:text-base font-bold flex items-center gap-2"
            >
              Explore All {GAME_CATALOG.length} Games <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              to="/offline"
              className="nb-btn bg-white text-[#171717] px-5 py-3 text-sm sm:text-base font-bold flex items-center gap-2"
            >
              <HardDrive className="w-4 h-4" /> Offline Library
            </Link>
            <PWAInstallButton />
          </div>
        </div>

        <div className="lg:col-span-5 nb-card overflow-hidden bg-[#FFFDF5] min-h-[260px]">
          <img
            src={HERO_BANNER_IMAGE}
            alt="ARCADEHUB retro-modern gaming controllers and pixel blocks"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
        </div>
      </section>

      {/* 4-Column KPI Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="nb-card bg-white p-5">
          <div className="font-mono text-xs text-neutral-600">PLAYABLE GAMES</div>
          <div className="font-display text-3xl mt-1 tabular-nums">{GAME_CATALOG.length}</div>
          <div className="text-xs text-neutral-700 mt-1">100% offline single-player</div>
        </div>
        <div className="nb-card bg-[#B7F7A8] p-5">
          <div className="font-mono text-xs text-[#171717]">CACHED BUNDLES</div>
          <div className="font-display text-3xl mt-1 tabular-nums">{cachedCount} / {GAME_CATALOG.length}</div>
          <div className="text-xs text-[#171717] mt-1">Stored in Cache &amp; IndexedDB</div>
        </div>
        <div className="nb-card bg-[#FF70A6] p-5">
          <div className="font-mono text-xs text-[#171717]">PLAYER LEVEL</div>
          <div className="font-display text-3xl mt-1 tabular-nums">LVL {level}</div>
          <div className="text-xs text-[#171717] mt-1 tabular-nums">{xp} XP earned</div>
        </div>
        <div className="nb-card bg-[#6685FF] text-white p-5">
          <div className="font-mono text-xs opacity-90">MULTIPLAYER STATUS</div>
          <div className="font-display text-2xl sm:text-3xl mt-1">
            {!isBrowserOnline ? 'OFFLINE' : isApiReachable ? 'LIVE 1V1' : 'ONLINE'}
          </div>
          <div className="text-xs opacity-90 mt-1">
            {!isBrowserOnline
              ? 'Reconnect to play online'
              : isApiReachable
                ? 'Pong · Tic-Tac-Toe · Chess'
                : 'Cloud Saves · Local 2P Ready'}
          </div>
        </div>
      </section>

      {/* Featured Games Grid */}
      <section className="space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl sm:text-3xl">Essential Offline Collection</h2>
            <p className="text-sm text-neutral-700 mt-1">
              Instant-launch browser games with local high scores, pause/resume, and touch controls.
            </p>
          </div>
          <Link to="/games" className="nb-btn bg-white px-4 py-2 text-sm font-bold flex items-center gap-1.5">
            View All {GAME_CATALOG.length} <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {featured.map((game) => (
            <GameCard key={game.id} game={game} />
          ))}
        </div>
      </section>

      {/* Online Arena & Community Callout */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="nb-card bg-[#6685FF] text-white p-7 flex flex-col justify-between gap-4">
          <div>
            <Swords className="w-8 h-8 mb-3" />
            <h3 className="font-display text-2xl">Real-Time Online Multiplayer</h3>
            <p className="mt-2 text-sm text-white/90 leading-relaxed">
              Create private 6-character room codes or enter quick matchmaking for server-authoritative Pixel Pong, Tic-Tac-Toe Arena, and Chess Arena.
            </p>
          </div>
          <div>
            <Link
              to="/multiplayer"
              className="nb-btn bg-[#FFE14D] text-[#171717] px-5 py-2.5 text-sm font-bold inline-flex items-center gap-2"
            >
              Open Multiplayer Arena <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>

        <div className="nb-card bg-white p-7 flex flex-col justify-between gap-4">
          <div>
            <Trophy className="w-8 h-8 mb-3 text-[#171717]" />
            <h3 className="font-display text-2xl">Verified Leaderboards &amp; Guest Migration</h3>
            <p className="mt-2 text-sm text-neutral-700 leading-relaxed">
              Play as a guest with zero signup friction. Sign in with Google anytime to migrate eligible saves and compete on verified global boards.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link to="/leaderboards" className="nb-btn bg-[#B7F7A8] px-5 py-2.5 text-sm font-bold">
              Leaderboards
            </Link>
            <Link to="/auth" className="nb-btn bg-white px-5 py-2.5 text-sm font-bold">
              Player Account
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
};
