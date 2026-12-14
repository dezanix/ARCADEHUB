import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Award, Volume2, VolumeX } from 'lucide-react';
import { getGameBySlug } from '../games/catalog';
import { resolveGameComponent } from '../games/registry';
import { clearGameSave, loadGameState, recordGameResult, saveGameState } from '../offline/db';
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

  const sdkRef = useRef<ArcadeGameInstance | null>(null);
  const [savedPayload, setSavedPayload] = useState<Record<string, unknown> | null>(null);
  const [saveLoaded, setSaveLoaded] = useState(false);
  const [liveScore, setLiveScore] = useState(0);
  const [bannerMsg, setBannerMsg] = useState<string | null>(null);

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
      setBannerMsg(`Saved locally: ${label}`);
      await refreshLocalState();
      setTimeout(() => setBannerMsg(null), 3000);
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
        setBannerMsg(
          `Achievement Unlocked: ${outcome.newAchievements.map((a) => a.title).join(', ')} (+${outcome.newAchievements.reduce((s, a) => s + a.xpReward, 0)} XP)`,
        );
      } else {
        setBannerMsg(`Run saved locally · Local Best: ${outcome.localBest}`);
      }
      await refreshLocalState();
      if (user) {
        syncNow();
      }
    },
    [game, ownerId, username, user, refreshLocalState, syncNow],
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
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4 nb-card px-5 py-3.5 bg-[#FFFDF5]">
        <div className="flex items-center gap-3">
          <Link to={`/games/${game.slug}`} className="nb-btn bg-white p-2" aria-label="Game details">
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div>
            <h1 className="font-display text-xl sm:text-2xl leading-none">{game.title}</h1>
            <p className="font-mono text-xs text-neutral-600 mt-1">
              {game.genre} · {game.controlsSummary}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <span className="font-mono text-sm font-bold tabular-nums">LIVE: {liveScore}</span>
          <button
            onClick={() => toggleSound()}
            aria-label={soundEnabled ? 'Mute sound' : 'Unmute sound'}
            className="nb-btn bg-white p-2"
          >
            {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {bannerMsg && (
        <div className="nb-card bg-[#B7F7A8] px-4 py-2.5 flex items-center justify-between text-sm font-bold">
          <span className="flex items-center gap-2">
            <Award className="w-4 h-4 shrink-0" /> {bannerMsg}
          </span>
          <button onClick={() => setBannerMsg(null)} className="text-xs underline">
            Dismiss
          </button>
        </div>
      )}

      <div className="nb-card p-4 sm:p-6 lg:p-8 bg-white flex flex-col items-center w-full">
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
