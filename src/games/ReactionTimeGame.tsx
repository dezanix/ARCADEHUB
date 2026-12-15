import React, { useCallback, useEffect, useRef, useState } from 'react';
import { RotateCcw, Trophy, Zap } from 'lucide-react';
import { useGameSdkBridge, type GameComponentProps, type GameLifecycleStatus } from '../sdk/ArcadeGameSDK';
import { soundFx } from '../sdk/soundFx';

type ReflexPhase = 'idle' | 'waiting' | 'ready' | 'early' | 'round-result' | 'finished';

function getSpeedTier(ms: number): string {
  if (ms < 190) return 'LIGHTNING';
  if (ms < 240) return 'PRO REFLEX';
  if (ms < 310) return 'SHARP';
  return 'STEADY';
}

export const ReactionTimeGame: React.FC<GameComponentProps> = ({
  metadata,
  onRegisterSdk,
  onScoreUpdate,
  onMatchFinish,
}) => {
  const [totalRounds, setTotalRounds] = useState<3 | 5>(5);
  const [phase, setPhase] = useState<ReflexPhase>('idle');
  const [status, setStatus] = useState<GameLifecycleStatus>('IDLE');
  const [rounds, setRounds] = useState<number[]>([]);
  const [lastMs, setLastMs] = useState<number | null>(null);
  const [bestEverMs, setBestEverMs] = useState<number | null>(null);

  const waitTimerRef = useRef<number | null>(null);
  const greenAtRef = useRef<number>(0);
  const startedAtRef = useRef<number>(Date.now());

  const clearWaitTimer = () => {
    if (waitTimerRef.current !== null) {
      window.clearTimeout(waitTimerRef.current);
      waitTimerRef.current = null;
    }
  };

  const resetAll = useCallback(
    (nextTotal: 3 | 5 = totalRounds) => {
      clearWaitTimer();
      setTotalRounds(nextTotal);
      setRounds([]);
      setLastMs(null);
      setPhase('idle');
      setStatus('IDLE');
      startedAtRef.current = Date.now();
      onScoreUpdate(0);
    },
    [totalRounds, onScoreUpdate],
  );

  const beginWait = useCallback(() => {
    clearWaitTimer();
    setPhase('waiting');
    setStatus('PLAYING');
    const delay = 1400 + Math.random() * 2400;
    waitTimerRef.current = window.setTimeout(() => {
      greenAtRef.current = performance.now();
      setPhase('ready');
      soundFx.score();
    }, delay);
  }, []);

  useEffect(() => () => clearWaitTimer(), []);

  const currentScore =
    rounds.length === 0
      ? 0
      : Math.max(100, Math.round(1200 - (rounds.reduce((a, b) => a + b, 0) / rounds.length) * 2));

  useGameSdkBridge({
    metadata,
    status,
    score: currentScore,
    onStart: () => {
      resetAll(totalRounds);
      beginWait();
    },
    onPause: () => {
      clearWaitTimer();
      setPhase('idle');
      setStatus('PAUSED');
    },
    onResume: () => beginWait(),
    onRegisterSdk,
  });

  const triggerReflexAction = useCallback(() => {
    if (phase === 'idle' || phase === 'early' || phase === 'round-result') {
      if (phase === 'idle') startedAtRef.current = Date.now();
      beginWait();
      return;
    }

    if (phase === 'waiting') {
      clearWaitTimer();
      setPhase('early');
      soundFx.hit();
      return;
    }

    if (phase === 'ready') {
      const ms = Math.max(60, Math.round(performance.now() - greenAtRef.current));
      const nextRounds = [...rounds, ms];
      setRounds(nextRounds);
      setLastMs(ms);
      setBestEverMs((prev) => (prev === null ? ms : Math.min(prev, ms)));
      soundFx.move();

      const avg = Math.round(nextRounds.reduce((a, b) => a + b, 0) / nextRounds.length);
      const nextScore = Math.max(100, Math.round(1200 - avg * 2));
      onScoreUpdate(nextScore);

      if (nextRounds.length >= totalRounds) {
        setPhase('finished');
        setStatus('GAME_OVER');
        soundFx.win();
        onMatchFinish({
          score: nextScore,
          durationSec: Math.max(5, Math.round((Date.now() - startedAtRef.current) / 1000)),
          won: avg <= 350,
          mode: 'single',
        });
      } else {
        setPhase('round-result');
      }
      return;
    }

    if (phase === 'finished') {
      resetAll(totalRounds);
      beginWait();
    }
  }, [phase, rounds, totalRounds, beginWait, resetAll, onScoreUpdate, onMatchFinish]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault();
        triggerReflexAction();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [triggerReflexAction]);

  const avgMs =
    rounds.length > 0 ? Math.round(rounds.reduce((a, b) => a + b, 0) / rounds.length) : null;

  const panelBg =
    phase === 'waiting'
      ? 'bg-[#FF70A6]'
      : phase === 'ready'
        ? 'bg-[#B7F7A8]'
        : phase === 'early'
          ? 'bg-[#171717] text-white'
          : phase === 'finished'
            ? 'bg-[#FFE14D]'
            : 'bg-[#6685FF] text-white';

  return (
    <div className="w-full max-w-[740px] flex flex-col gap-4 select-none">
      {/* Top Round Mode Selector */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 bg-[#FFFDF5] nb-border-2 p-1">
          {([3, 5] as (3 | 5)[]).map((count) => (
            <button
              key={count}
              type="button"
              onClick={() => resetAll(count)}
              className={`px-3 py-1.5 font-mono text-xs font-bold transition-colors ${
                totalRounds === count
                  ? 'bg-[#FFE14D] text-[#171717] border-2 border-[#171717]'
                  : 'text-neutral-700 hover:bg-white'
              }`}
            >
              {count}-Round Test
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => resetAll(totalRounds)}
          className="nb-btn bg-white px-3.5 py-1.5 text-xs font-bold flex items-center gap-1.5"
        >
          <RotateCcw className="w-3.5 h-3.5" /> Reset
        </button>
      </div>

      {/* Metrics Strip */}
      <div className="grid grid-cols-3 gap-3">
        <div className="nb-border bg-[#FFFDF5] px-3 py-2 text-center">
          <div className="font-mono text-[11px] font-bold text-neutral-600">ROUND</div>
          <div className="font-display text-xl sm:text-2xl tabular-nums">
            {Math.min(totalRounds, rounds.length + (phase === 'finished' ? 0 : 1))} / {totalRounds}
          </div>
        </div>
        <div className="nb-border bg-[#FFE14D] px-3 py-2 text-center">
          <div className="font-mono text-[11px] font-bold text-[#171717]">AVERAGE</div>
          <div className="font-display text-xl sm:text-2xl tabular-nums">
            {avgMs !== null ? `${avgMs} ms` : '--'}
          </div>
        </div>
        <div className="nb-border bg-[#B7F7A8] px-3 py-2 text-center">
          <div className="font-mono text-[11px] font-bold text-[#171717]">BEST</div>
          <div className="font-display text-xl sm:text-2xl tabular-nums">
            {bestEverMs !== null ? `${bestEverMs} ms` : '--'}
          </div>
        </div>
      </div>

      {/* Main Tactile Reflex Pad */}
      <button
        type="button"
        onPointerDown={triggerReflexAction}
        className={`w-full h-[320px] sm:h-[380px] nb-border nb-shadow-lg ${panelBg} flex flex-col items-center justify-center p-6 text-center cursor-pointer transition-colors touch-manipulation`}
      >
        {phase === 'idle' && (
          <>
            <Zap className="w-12 h-12 mb-3 text-[#FFE14D]" />
            <h3 className="font-display text-3xl sm:text-4xl">REACTION TIME</h3>
            <p className="font-mono text-xs sm:text-sm mt-2 opacity-95 max-w-md">
              Tap anywhere inside this pad (or press Space) to begin. Wait until the panel turns MINT GREEN, then react instantly!
            </p>
            <span className="mt-5 nb-border bg-[#FFE14D] text-[#171717] px-5 py-2 font-mono text-xs font-bold shadow-[3px_3px_0px_#171717]">
              TAP OR PRESS SPACE TO START
            </span>
          </>
        )}

        {phase === 'waiting' && (
          <>
            <h3 className="font-display text-4xl sm:text-5xl text-[#171717]">WAIT FOR GREEN...</h3>
            <p className="font-mono text-xs sm:text-sm font-bold text-[#171717] mt-2">
              Hold steady — tapping too early counts as a false start!
            </p>
          </>
        )}

        {phase === 'ready' && (
          <>
            <h3 className="font-display text-5xl sm:text-6xl text-[#171717]">TAP NOW!</h3>
            <p className="font-mono text-xs sm:text-sm font-bold text-[#171717] mt-2">
              GO GO GO!
            </p>
          </>
        )}

        {phase === 'early' && (
          <>
            <h3 className="font-display text-3xl sm:text-4xl text-[#FF70A6]">TOO SOON!</h3>
            <p className="font-mono text-xs sm:text-sm text-neutral-300 mt-2">
              False start before green signal. Tap anywhere to retry this round.
            </p>
          </>
        )}

        {phase === 'round-result' && lastMs !== null && (
          <>
            <span className="font-mono text-xs font-bold bg-[#171717] text-[#FFE14D] px-3 py-1 mb-2">
              {getSpeedTier(lastMs)}
            </span>
            <h3 className="font-display text-5xl sm:text-6xl tabular-nums">{lastMs} ms</h3>
            <p className="font-mono text-xs sm:text-sm mt-3 opacity-95">
              Tap or press Space for Round {rounds.length + 1} of {totalRounds}
            </p>
          </>
        )}

        {phase === 'finished' && avgMs !== null && (
          <>
            <Trophy className="w-11 h-11 text-[#171717] mb-2" />
            <h3 className="font-display text-3xl sm:text-4xl text-[#171717]">BENCHMARK COMPLETE</h3>
            <p className="font-display text-4xl sm:text-5xl text-[#171717] mt-2 tabular-nums">
              {avgMs} ms avg
            </p>
            <p className="font-mono text-xs font-bold text-[#171717] mt-2">
              {getSpeedTier(avgMs)} · Score {currentScore} · Tap to run again
            </p>
          </>
        )}
      </button>

      {/* Round Split Breakdown */}
      {rounds.length > 0 && (
        <div className="grid grid-cols-5 gap-2">
          {Array.from({ length: totalRounds }).map((_, idx) => {
            const val = rounds[idx];
            return (
              <div
                key={idx}
                className={`nb-border-2 px-2 py-2 text-center font-mono text-xs ${
                  val !== undefined ? 'bg-[#FFFDF5]' : 'bg-neutral-100 text-neutral-400'
                }`}
              >
                <div className="text-[10px] font-bold">R{idx + 1}</div>
                <div className="font-bold tabular-nums">{val !== undefined ? `${val}ms` : '--'}</div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
