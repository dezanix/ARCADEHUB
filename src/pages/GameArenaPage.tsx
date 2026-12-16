import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Award, Volume2, VolumeX } from 'lucide-react';
import { getGameBySlug } from '../games/catalog';
import { resolveGameComponent } from '../games/registry';
import { clearGameSave, loadGameState, recordGameResult, saveGameState } from '../offline/db';
import { ensureGameAutoCached } from '../offline/downloadManager';
import type { ArcadeGameInstance } from '../sdk/ArcadeGameSDK';
import { useArcadeStore } from '../store/useArcadeStore';

export const GameArenaPage: React.FC = () => {
  const { slug } = useParams();
  const game = getGameBySlug(slug);
  const GameComponent = game ? resolveGameComponent(game.slug) : null;

  const ownerId = useArcadeStore((s) => s.getOwnerId());
  const username = useArcadeStore((s) => s.username);
  const user = useArcadeStore((s) => s.user);
  const soundEnabled = useArcadeStore((s) => s.soundEnabled);
  const toggleSound = useArcadeStore((s) => s.toggleSound);
  const refreshLocalState = useArcadeStore((s) => s.refreshLocalState);
  const syncNow = useArcadeStore((s) => s.syncNow);
  const isBrowserOnline = useArcadeStore((s) => s.isBrowserOnline);

  const sdkRef = useRef<ArcadeGameInstance | null>(null);
  const bannerTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [savedPayload, setSavedPayload] = useState<Record<string, unknown> | null>(null);
  const [saveLoaded, setSaveLoaded] = useState(false);
  const [liveScore, setLiveScore] = useState(0);
  const [bannerMsg, setBannerMsg] = useState<string | null>(null);

  const showFloatingBanner = useCallback((msg: string, durationMs = 2800) => {
    if (bannerTimerRef.current) {
      clearTimeout(bannerTimerRef.current);
      bannerTimerRef.current = null;
    }
    setBannerMsg(msg);
    bannerTimerRef.current = setTimeout(() => {
      setBannerMsg(null);
      bannerTimerRef.current = null;
    }, durationMs);
  }, []);

  useEffect(() => {
    return () => {
      if (bannerTimerRef.current) {
        clearTimeout(bannerTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!game) return;
    let active = true;
    setSaveLoaded(false);
    loadGameState(ownerId, game.id).then((save) => {
      if (!active) return;
      setSavedPayload(save?.payload ?? null);
      setSaveLoaded(true);
    });
    return () => {
      active = false;
      sdkRef.current?.destroy();
    };
  }, [game, ownerId]);

  useEffect(() => {
    if (!game || !isBrowserOnline) return;
    let active = true;
    void ensureGameAutoCached(game.id).then((newlyCached) => {
      if (!active || !newlyCached) return;
      void refreshLocalState();
    });
    return () => {
      active = false;
    };
  }, [game, isBrowserOnline, refreshLocalState]);

  const handleRegisterSdk = useCallback((instance: ArcadeGameInstance) => {
    sdkRef.current = instance;
    instance.initialize();
  }, []);

  const handleSaveSnapshot = useCallback(
    async (payload: Record<string, unknown>, score: number, label: string) => {
      if (!game) return;
      await saveGameState(
        ownerId,
        game.id,
        payload,
        score,
        label,
        game.saveSchemaVersion,
        Boolean(user),
      );
      await refreshLocalState();
    },
    [game, ownerId, user, refreshLocalState],
  );

  const handleMatchFinish = useCallback(
    async (result: { score: number; durationSec: number; won?: boolean; mode: 'single' | 'local-2p' | 'online-1v1' }) => {
      if (!game) return;
      const outcome = await recordGameResult({
        ownerId,
        playerName: username,
        gameId: game.id,
        score: result.score,
        durationSec: result.durationSec,
        mode: result.mode,
        won: result.won,
        isSignedIn: Boolean(user),
      });
      if (result.won) {
        await clearGameSave(ownerId, game.id);
      }
      if (outcome.newAchievements.length > 0) {
        showFloatingBanner(
          `Achievement Unlocked: ${outcome.newAchievements.map((a) => a.title).join(', ')} (+${outcome.newAchievements.reduce((s, a) => s + a.xpReward, 0)} XP)`,
          4500,
        );
      }
      await refreshLocalState();
      if (user) {
        syncNow();
      }
    },
    [game, ownerId, username, user, refreshLocalState, syncNow, showFloatingBanner],
  );

  if (!game || !GameComponent) {
    return (
      <div className="nb-card p-8 text-center">
        <h1 className="font-display text-2xl mb-2">Game Arena Unavailable</h1>
        <Link to="/games" className="nb-btn bg-[#FFE14D] px-5 py-2 text-sm font-bold inline-block mt-3">
          Return to Games
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-3 sm:space-y-5">
      {bannerMsg && (
        <div
          role="status"
          aria-live="polite"
          className="fixed top-3 right-3 sm:top-4 sm:right-4 z-50 max-w-[calc(100vw-1.5rem)] sm:max-w-sm pointer-events-auto"
        >
          <div className="nb-card bg-[#B7F7A8] px-3 sm:px-4 py-2 flex items-center justify-between gap-3 text-xs font-bold shadow-[4px_4px_0_#151515]">
            <span className="flex items-center gap-2 min-w-0">
              <Award className="w-4 h-4 shrink-0" />
              <span className="truncate">{bannerMsg}</span>
            </span>
            <button
              type="button"
              onClick={() => setBannerMsg(null)}
              className="text-xs underline shrink-0"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-4 nb-card px-3 py-2.5 sm:px-5 sm:py-3.5 bg-[#FFFDF5]">
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
          <Link to={`/games/${game.slug}`} className="nb-btn bg-white p-1.5 sm:p-2 shrink-0" aria-label="Game details">
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div className="min-w-0">
            <h1 className="font-display text-lg sm:text-2xl leading-none truncate">{game.title}</h1>
            <p className="font-mono text-xs text-neutral-600 mt-1 hidden sm:block">
              {game.genre} · {game.controlsSummary}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          <span className="font-mono text-xs sm:text-sm font-bold tabular-nums">LIVE: {liveScore}</span>
          <button
            onClick={() => toggleSound()}
            aria-label={soundEnabled ? 'Mute sound' : 'Unmute sound'}
            className="nb-btn bg-white p-1.5 sm:p-2"
          >
            {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          </button>
        </div>
      </div>

      <div className="nb-card p-1.5 sm:p-5 lg:p-6 bg-white flex flex-col items-center w-full">
        {saveLoaded ? (
          <div className="w-full flex flex-col items-center">
            <GameComponent
              metadata={game}
              savedState={savedPayload}
              onRegisterSdk={handleRegisterSdk}
              onScoreUpdate={setLiveScore}
              onSaveSnapshot={handleSaveSnapshot}
              onMatchFinish={handleMatchFinish}
            />
          </div>
        ) : (
          <div className="py-16 font-mono text-sm">Loading local save state...</div>
        )}
      </div>
    </div>
  );
};
