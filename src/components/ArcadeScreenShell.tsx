import React, { useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  Award,
  ChevronLeft,
  ChevronRight,
  Gamepad2,
  Heart,
  Maximize2,
  Minimize2,
  Trophy,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { GAME_CATALOG } from '../games/catalog';
import { useArcadeStore } from '../store/useArcadeStore';
import type { GameMetadata } from '../types/arcade';

interface ArcadeScreenShellProps {
  game: GameMetadata;
  liveScore: number;
  personalBest?: number;
  playsCount?: number;
  bannerMsg?: string | null;
  onDismissBanner?: () => void;
  focusMode: boolean;
  onToggleFocusMode: () => void;
  multiplayerMeta?: {
    roomCode: string;
    opponentName: string;
    opponentConnected: boolean;
  };
  backTo?: string;
  children: React.ReactNode;
}

export const ArcadeScreenShell: React.FC<ArcadeScreenShellProps> = ({
  game,
  liveScore,
  personalBest = 0,
  playsCount = 0,
  bannerMsg,
  onDismissBanner,
  focusMode,
  onToggleFocusMode,
  multiplayerMeta,
  backTo,
  children,
}) => {
  const soundEnabled = useArcadeStore((s) => s.soundEnabled);
  const toggleSound = useArcadeStore((s) => s.toggleSound);
  const favorites = useArcadeStore((s) => s.favorites);
  const toggleFavorite = useArcadeStore((s) => s.toggleFavorite);
  const username = useArcadeStore((s) => s.username);
  const level = useArcadeStore((s) => s.level);
  const isBrowserOnline = useArcadeStore((s) => s.isBrowserOnline);

  const isFavorite = favorites.includes(game.id);
  const currentIdx = GAME_CATALOG.findIndex((g) => g.id === game.id);
  const prevGame = GAME_CATALOG[(currentIdx - 1 + GAME_CATALOG.length) % GAME_CATALOG.length];
  const nextGame = GAME_CATALOG[(currentIdx + 1) % GAME_CATALOG.length];

  useEffect(() => {
    if (!focusMode) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onToggleFocusMode();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [focusMode, onToggleFocusMode]);

  const shellContent = (
    <div
      className={`w-full border-[4px] border-[#171717] bg-[#FFFDF5] shadow-[8px_8px_0px_#171717] overflow-hidden ${
        focusMode ? 'max-w-7xl mx-auto my-auto' : ''
      }`}
    >
      {/* Top Neobrutalist Accent Checkerboard & Marquee Header */}
      <div
        className="h-3 border-b-[3px] border-[#171717]"
        style={{
          backgroundColor: game.accentColor,
          backgroundImage:
            'linear-gradient(45deg, rgba(23,23,23,0.14) 25%, transparent 25%, transparent 75%, rgba(23,23,23,0.14) 75%), linear-gradient(45deg, rgba(23,23,23,0.14) 25%, transparent 25%, transparent 75%, rgba(23,23,23,0.14) 75%)',
          backgroundSize: '16px 16px',
          backgroundPosition: '0 0, 8px 8px',
        }}
      />

      <div className="bg-[#FFE14D] border-b-[3px] border-[#171717] px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <Link
            to={backTo ?? `/games/${game.slug}`}
            className="nb-btn bg-white text-[#171717] p-2.5 shrink-0"
            aria-label="Back to game details"
            title="Back"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span
                className="w-3.5 h-3.5 border-2 border-[#171717] shrink-0"
                style={{ backgroundColor: game.accentColor }}
                aria-hidden="true"
              />
              <h1 className="font-display text-xl sm:text-2xl leading-none text-[#171717] truncate">
                {game.title}
              </h1>
            </div>
            <p className="font-mono text-xs text-[#171717]/80 mt-1 truncate">
              {multiplayerMeta
                ? `Room ${multiplayerMeta.roomCode} · vs ${multiplayerMeta.opponentName} · ${multiplayerMeta.opponentConnected ? 'Connected' : 'Reconnecting'}`
                : `${game.genre} · v${game.version} · ${isBrowserOnline ? 'Online Ready' : 'Offline Mode'}`}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          {!multiplayerMeta && (
            <div className="flex items-center gap-3 bg-white border-[3px] border-[#171717] px-3 py-1.5 font-mono text-xs sm:text-sm font-bold shadow-[2px_2px_0px_#171717]">
              <span>
                SCORE <strong className="tabular-nums text-[#171717]">{liveScore}</strong>
              </span>
              <span className="text-neutral-400" aria-hidden="true">/</span>
              <span>
                BEST <strong className="tabular-nums text-[#171717]">{Math.max(personalBest, liveScore)}</strong>
              </span>
            </div>
          )}

          <button
            onClick={() => toggleFavorite(game.id)}
            aria-label={isFavorite ? 'Remove from favorites' : 'Add to favorites'}
            title={isFavorite ? 'Favorited' : 'Favorite game'}
            className={`nb-btn p-2.5 ${isFavorite ? 'bg-[#FF70A6] text-[#171717]' : 'bg-white text-[#171717]'}`}
          >
            <Heart className={`w-4 h-4 ${isFavorite ? 'fill-[#171717]' : ''}`} />
          </button>

          <button
            onClick={() => toggleSound()}
            aria-label={soundEnabled ? 'Mute sound' : 'Unmute sound'}
            title={soundEnabled ? 'Sound On' : 'Sound Muted'}
            className="nb-btn bg-white text-[#171717] p-2.5"
          >
            {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          </button>

          <button
            onClick={onToggleFocusMode}
            aria-label={focusMode ? 'Exit focus view' : 'Expand screen focus'}
            title={focusMode ? 'Exit Focus View (Esc)' : 'Focus View'}
            className={`nb-btn px-3 py-2 text-xs font-bold flex items-center gap-1.5 ${
              focusMode ? 'bg-[#171717] text-white' : 'bg-[#B7F7A8] text-[#171717]'
            }`}
          >
            {focusMode ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            <span className="hidden sm:inline">{focusMode ? 'Exit Focus' : 'Focus'}</span>
          </button>
        </div>
      </div>

      {/* Optional Achievement / Save Notification Ribbon */}
      {bannerMsg && (
        <div className="bg-[#B7F7A8] border-b-[3px] border-[#171717] px-4 sm:px-6 py-2.5 flex items-center justify-between text-xs sm:text-sm font-bold text-[#171717]">
          <span className="flex items-center gap-2">
            <Award className="w-4 h-4 shrink-0" /> {bannerMsg}
          </span>
          {onDismissBanner && (
            <button onClick={onDismissBanner} className="underline text-xs font-mono">
              Dismiss
            </button>
          )}
        </div>
      )}

      {/* Arcade Console Frame Surrounding the Inner Game Screen */}
      <div
        className="relative p-3 sm:p-5 lg:p-7"
        style={{
          backgroundColor: '#FFFDF5',
          backgroundImage: 'radial-gradient(rgba(23,23,23,0.09) 1.25px, transparent 1.25px)',
          backgroundSize: '18px 18px',
        }}
      >
        {/* Geometric Console Corner Trim Accents */}
        <div className="flex items-stretch gap-3 lg:gap-5">
          {/* Left Arcade Bezel Rail (Desktop only, geometric speaker/trim accent) */}
          <div className="hidden xl:flex flex-col justify-between items-center w-9 shrink-0 py-2 select-none" aria-hidden="true">
            <div className="w-6 h-6 border-[3px] border-[#171717]" style={{ backgroundColor: game.accentColor }} />
            <div className="flex flex-col gap-2">
              {[0, 1, 2, 3, 4].map((slot) => (
                <span key={slot} className="w-5 h-1.5 bg-[#171717]" />
              ))}
            </div>
            <div className="w-6 h-6 border-[3px] border-[#171717] bg-[#FFE14D]" />
          </div>

          {/* Inner Recessed Game Screen */}
          <div className="flex-1 min-w-0 border-[4px] border-[#171717] bg-white shadow-[6px_6px_0px_#171717] p-3 sm:p-6 lg:p-8 flex flex-col items-center">
            {children}
          </div>

          {/* Right Arcade Bezel Rail (Desktop only, matching geometric trim) */}
          <div className="hidden xl:flex flex-col justify-between items-center w-9 shrink-0 py-2 select-none" aria-hidden="true">
            <div className="w-6 h-6 border-[3px] border-[#171717] bg-[#FF70A6]" />
            <div className="flex flex-col gap-2">
              {[0, 1, 2, 3, 4].map((slot) => (
                <span key={slot} className="w-5 h-1.5 bg-[#171717]" />
              ))}
            </div>
            <div className="w-6 h-6 border-[3px] border-[#171717]" style={{ backgroundColor: game.accentColor }} />
          </div>
        </div>
      </div>

      {/* Bottom Arcade Control Deck */}
      <div className="border-t-[3px] border-[#171717] bg-[#FFFDF5] px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2.5 text-xs font-mono text-[#171717] min-w-0">
          <span
            className="w-7 h-7 border-2 border-[#171717] flex items-center justify-center shrink-0"
            style={{ backgroundColor: game.accentColor }}
          >
            <Gamepad2 className="w-4 h-4 text-[#171717]" />
          </span>
          <span className="truncate font-medium">{game.controlsSummary}</span>
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          {!multiplayerMeta && (
            <>
              <span className="hidden md:inline font-mono text-xs text-neutral-700 tabular-nums">
                {username} · Level {level} · {playsCount} {playsCount === 1 ? 'play' : 'plays'}
              </span>

              <Link
                to="/leaderboards"
                className="nb-btn bg-white px-3 py-1.5 text-xs font-bold flex items-center gap-1.5"
              >
                <Trophy className="w-3.5 h-3.5" /> Leaderboards
              </Link>

              <div className="flex items-center gap-1.5">
                <Link
                  to={`/play/${prevGame.slug}`}
                  title={`Previous: ${prevGame.title}`}
                  className="nb-btn bg-white px-2.5 py-1.5 text-xs font-bold flex items-center gap-1"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">{prevGame.title}</span>
                </Link>
                <Link
                  to={`/play/${nextGame.slug}`}
                  title={`Next: ${nextGame.title}`}
                  className="nb-btn bg-[#FFE14D] px-2.5 py-1.5 text-xs font-bold flex items-center gap-1"
                >
                  <span className="hidden sm:inline">{nextGame.title}</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );

  if (focusMode) {
    return (
      <div className="fixed inset-0 z-50 bg-[#171717]/90 overflow-y-auto p-3 sm:p-6 flex items-start justify-center">
        {shellContent}
      </div>
    );
  }

  return shellContent;
};
