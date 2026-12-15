import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Crosshair, Pause, Play, RotateCcw, Trophy } from 'lucide-react';
import { useGameSdkBridge, type GameComponentProps, type GameLifecycleStatus } from '../sdk/ArcadeGameSDK';
import { soundFx } from '../sdk/soundFx';

type AimMode = 'classic' | 'precision' | 'gridshot';

interface TargetDot {
  id: number;
  xPct: number;
  yPct: number;
  sizePx: number;
  spawnedAt: number;
}

interface PopMark {
  id: number;
  xPct: number;
  yPct: number;
  label: string;
  isMiss: boolean;
}

const MODE_CONFIG: Record<AimMode, { label: string; duration: number; size: number; count: number }> = {
  classic: { label: 'Classic 30s', duration: 30, size: 54, count: 1 },
  precision: { label: 'Precision', duration: 30, size: 36, count: 1 },
  gridshot: { label: 'Triple Shot', duration: 30, size: 48, count: 3 },
};

export const AimTrainerGame: React.FC<GameComponentProps> = ({
  metadata,
  onRegisterSdk,
  onScoreUpdate,
  onMatchFinish,
}) => {
  const [mode, setMode] = useState<AimMode>('classic');
  const [phase, setPhase] = useState<'idle' | 'running' | 'done'>('idle');
  const [status, setStatus] = useState<GameLifecycleStatus>('IDLE');
  const [timeLeft, setTimeLeft] = useState<number>(30);
  const [score, setScore] = useState(0);
  const [hits, setHits] = useState(0);
  const [misses, setMisses] = useState(0);
  const [streak, setStreak] = useState(0);
  const [bestStreak, setBestStreak] = useState(0);
  const [avgReactionMs, setAvgReactionMs] = useState(0);
  const [targets, setTargets] = useState<TargetDot[]>([]);
  const [marks, setMarks] = useState<PopMark[]>([]);

  const arenaRef = useRef<HTMLDivElement | null>(null);
  const nextIdRef = useRef(1);
  const reactionSumRef = useRef(0);
  const finishedRef = useRef(false);

  const spawnTarget = useCallback((sizePx: number, existing: TargetDot[] = []): TargetDot => {
    for (let attempt = 0; attempt < 20; attempt++) {
      const xPct = 10 + Math.random() * 80;
      const yPct = 14 + Math.random() * 72;
      const tooClose = existing.some((t) => Math.hypot(t.xPct - xPct, t.yPct - yPct) < 16);
      if (!tooClose) {
        return {
          id: nextIdRef.current++,
          xPct,
          yPct,
          sizePx,
          spawnedAt: performance.now(),
        };
      }
    }
    return {
      id: nextIdRef.current++,
      xPct: 12 + Math.random() * 76,
      yPct: 15 + Math.random() * 70,
      sizePx,
      spawnedAt: performance.now(),
    };
  }, []);

  const resetToIdle = useCallback(
    (nextMode: AimMode = mode) => {
      const cfg = MODE_CONFIG[nextMode];
      setMode(nextMode);
      setPhase('idle');
      setStatus('IDLE');
      setTimeLeft(cfg.duration);
      setScore(0);
      setHits(0);
      setMisses(0);
      setStreak(0);
      setBestStreak(0);
      setAvgReactionMs(0);
      setTargets([]);
      setMarks([]);
      reactionSumRef.current = 0;
      finishedRef.current = false;
      onScoreUpdate(0);
    },
    [mode, onScoreUpdate],
  );

  const startRound = useCallback(
    (selectedMode: AimMode = mode) => {
      const cfg = MODE_CONFIG[selectedMode];
      setMode(selectedMode);
      setTimeLeft(cfg.duration);
      setScore(0);
      setHits(0);
      setMisses(0);
      setStreak(0);
      setBestStreak(0);
      setAvgReactionMs(0);
      setMarks([]);
      reactionSumRef.current = 0;
      finishedRef.current = false;

      const initial: TargetDot[] = [];
      for (let i = 0; i < cfg.count; i++) {
        initial.push(spawnTarget(cfg.size, initial));
      }
      setTargets(initial);
      setPhase('running');
      setStatus('PLAYING');
      onScoreUpdate(0);
      soundFx.move();
    },
    [mode, spawnTarget, onScoreUpdate],
  );

  useGameSdkBridge({
    metadata,
    status,
    score,
    onStart: () => startRound(mode),
    onPause: () => setStatus((s) => (s === 'PLAYING' ? 'PAUSED' : s)),
    onResume: () => setStatus((s) => (s === 'PAUSED' ? 'PLAYING' : s)),
    onRegisterSdk,
  });

  // Countdown clock
  useEffect(() => {
    if (phase !== 'running' || status !== 'PLAYING') return;
    const id = window.setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [phase, status]);

  // Finish trigger when clock hits 0
  useEffect(() => {
    if (phase === 'running' && timeLeft === 0 && !finishedRef.current) {
      finishedRef.current = true;
      setPhase('done');
      setStatus('GAME_OVER');
      soundFx.win();
      onMatchFinish({
        score,
        durationSec: MODE_CONFIG[mode].duration,
        won: hits >= 15,
        mode: 'single',
      });
    }
  }, [phase, timeLeft, score, hits, mode, onMatchFinish]);

  const addPopMark = (xPct: number, yPct: number, label: string, isMiss: boolean) => {
    const id = nextIdRef.current++;
    setMarks((prev) => [...prev.slice(-6), { id, xPct, yPct, label, isMiss }]);
    window.setTimeout(() => {
      setMarks((prev) => prev.filter((m) => m.id !== id));
    }, 450);
  };

  const handleHitTarget = (e: React.PointerEvent, target: TargetDot) => {
    e.stopPropagation();
    if (phase !== 'running' || status !== 'PLAYING') return;

    const reaction = Math.max(80, Math.round(performance.now() - target.spawnedAt));
    reactionSumRef.current += reaction;
    const nextHits = hits + 1;
    const nextStreak = streak + 1;
    const bonus = Math.min(80, nextStreak * 5);
    const pts = (mode === 'precision' ? 130 : 100) + bonus;
    const nextScore = score + pts;

    setHits(nextHits);
    setStreak(nextStreak);
    setBestStreak((b) => Math.max(b, nextStreak));
    setAvgReactionMs(Math.round(reactionSumRef.current / nextHits));
    setScore(nextScore);
    onScoreUpdate(nextScore);
    soundFx.score();

    addPopMark(target.xPct, target.yPct, `+${pts}`, false);

    setTargets((prev) => {
      const remaining = prev.filter((t) => t.id !== target.id);
      return [...remaining, spawnTarget(MODE_CONFIG[mode].size, remaining)];
    });
  };

  const handleArenaMiss = (e: React.PointerEvent<HTMLDivElement>) => {
    if (phase !== 'running' || status !== 'PLAYING' || !arenaRef.current) return;
    const rect = arenaRef.current.getBoundingClientRect();
    const xPct = Math.max(4, Math.min(96, ((e.clientX - rect.left) / rect.width) * 100));
    const yPct = Math.max(6, Math.min(94, ((e.clientY - rect.top) / rect.height) * 100));
    setMisses((m) => m + 1);
    setStreak(0);
    soundFx.hit();
    addPopMark(xPct, yPct, 'MISS', true);
  };

  const accuracy = hits + misses === 0 ? 100 : Math.round((hits / (hits + misses)) * 100);

  return (
    <div className="w-full max-w-[820px] flex flex-col gap-4 select-none">
      {/* Top Mode & Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5 bg-[#FFFDF5] nb-border-2 p-1">
          {(['classic', 'precision', 'gridshot'] as AimMode[]).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => resetToIdle(m)}
              className={`px-3 py-1.5 font-mono text-xs font-bold transition-colors ${
                mode === m
                  ? 'bg-[#FFE14D] text-[#171717] border-2 border-[#171717]'
                  : 'text-neutral-700 hover:bg-white'
              }`}
            >
              {MODE_CONFIG[m].label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          {phase === 'running' && (
            <button
              type="button"
              onClick={() => setStatus((s) => (s === 'PAUSED' ? 'PLAYING' : 'PAUSED'))}
              className="nb-btn bg-white px-3 py-1.5 text-xs font-bold flex items-center gap-1.5"
            >
              {status === 'PAUSED' ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
              {status === 'PAUSED' ? 'Resume' : 'Pause'}
            </button>
          )}
          <button
            type="button"
            onClick={() => startRound(mode)}
            className="nb-btn bg-[#FFE14D] px-3 py-1.5 text-xs font-bold flex items-center gap-1.5"
          >
            <RotateCcw className="w-3.5 h-3.5" /> {phase === 'idle' ? 'Start Drill' : 'Restart'}
          </button>
        </div>
      </div>

      {/* Live Metrics Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="nb-border bg-[#FFFDF5] px-3 py-2 text-center">
          <div className="font-mono text-[11px] font-bold text-neutral-600">SCORE</div>
          <div className="font-display text-xl sm:text-2xl tabular-nums">{score}</div>
        </div>
        <div className="nb-border bg-[#FFE14D] px-3 py-2 text-center">
          <div className="font-mono text-[11px] font-bold text-[#171717]">TIME</div>
          <div className="font-display text-xl sm:text-2xl tabular-nums">{timeLeft}s</div>
        </div>
        <div className="nb-border bg-[#B7F7A8] px-3 py-2 text-center">
          <div className="font-mono text-[11px] font-bold text-[#171717]">ACCURACY</div>
          <div className="font-display text-xl sm:text-2xl tabular-nums">{accuracy}%</div>
        </div>
        <div className="nb-border bg-[#6685FF] text-white px-3 py-2 text-center">
          <div className="font-mono text-[11px] font-bold text-white/90">AVG SPEED</div>
          <div className="font-display text-xl sm:text-2xl tabular-nums">
            {avgReactionMs > 0 ? `${avgReactionMs}ms` : '--'}
          </div>
        </div>
      </div>

      {/* Neobrutalist Target Canvas */}
      <div
        ref={arenaRef}
        onPointerDown={handleArenaMiss}
        className="relative w-full h-[380px] sm:h-[460px] nb-border nb-shadow-lg bg-[#FFFDF5] overflow-hidden cursor-crosshair touch-none"
        style={{
          backgroundImage:
            'linear-gradient(to right, rgba(23,23,23,0.08) 1px, transparent 1px), linear-gradient(to bottom, rgba(23,23,23,0.08) 1px, transparent 1px)',
          backgroundSize: '36px 36px',
        }}
      >
        {/* Active Targets */}
        {phase === 'running' &&
          targets.map((target) => (
            <button
              key={target.id}
              type="button"
              onPointerDown={(e) => handleHitTarget(e, target)}
              aria-label="Hit target"
              style={{
                left: `${target.xPct}%`,
                top: `${target.yPct}%`,
                width: `${target.sizePx}px`,
                height: `${target.sizePx}px`,
              }}
              className="absolute -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-[#171717] bg-[#6685FF] shadow-[3px_3px_0px_#171717] flex items-center justify-center active:scale-90 transition-transform cursor-crosshair"
            >
              <span className="w-[64%] h-[64%] rounded-full border-2 border-[#171717] bg-[#FF70A6] flex items-center justify-center">
                <span className="w-[48%] h-[48%] rounded-full border-2 border-[#171717] bg-[#FFE14D]" />
              </span>
            </button>
          ))}

        {/* Hit / Miss Feedback Marks */}
        {marks.map((m) => (
          <div
            key={m.id}
            style={{ left: `${m.xPct}%`, top: `${m.yPct}%` }}
            className={`absolute -translate-x-1/2 -translate-y-1/2 pointer-events-none font-mono text-xs font-bold px-1.5 py-0.5 border-2 border-[#171717] ${
              m.isMiss ? 'bg-[#FF70A6] text-[#171717]' : 'bg-[#B7F7A8] text-[#171717]'
            }`}
          >
            {m.label}
          </div>
        ))}

        {/* Idle Start Overlay */}
        {phase === 'idle' && (
          <div className="absolute inset-0 bg-[#FFFDF5]/92 flex flex-col items-center justify-center p-6 text-center z-10">
            <div className="w-14 h-14 nb-border bg-[#6685FF] text-white flex items-center justify-center mb-3 shadow-[4px_4px_0px_#171717]">
              <Crosshair className="w-7 h-7" />
            </div>
            <h3 className="font-display text-2xl sm:text-3xl text-[#171717]">AIM TRAINER</h3>
            <p className="font-mono text-xs sm:text-sm text-neutral-700 mt-1 mb-5 max-w-md">
              Snap-click Neobrutalist bullseye targets for 30 seconds. Build streaks for bonus multipliers while keeping misses low.
            </p>
            <button
              type="button"
              onClick={() => startRound(mode)}
              className="nb-btn bg-[#FFE14D] px-6 py-3 text-sm font-bold flex items-center gap-2"
            >
              <Play className="w-4 h-4 fill-current" /> Start {MODE_CONFIG[mode].label}
            </button>
          </div>
        )}

        {/* Pause Overlay */}
        {phase === 'running' && status === 'PAUSED' && (
          <div className="absolute inset-0 bg-[#171717]/90 flex flex-col items-center justify-center p-6 text-center z-20">
            <h3 className="font-display text-3xl text-[#FFE14D] mb-4">DRILL PAUSED</h3>
            <button
              type="button"
              onClick={() => setStatus('PLAYING')}
              className="nb-btn bg-[#B7F7A8] px-6 py-2.5 text-sm font-bold flex items-center gap-2"
            >
              <Play className="w-4 h-4" /> Resume
            </button>
          </div>
        )}

        {/* Complete Summary Overlay */}
        {phase === 'done' && (
          <div className="absolute inset-0 bg-[#FFE14D]/96 flex flex-col items-center justify-center p-6 text-center z-20">
            <Trophy className="w-11 h-11 text-[#171717] mb-2" />
            <h3 className="font-display text-3xl text-[#171717]">DRILL COMPLETE</h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 my-5 w-full max-w-lg font-mono text-xs">
              <div className="nb-border bg-white p-2.5">
                <div className="text-neutral-500">SCORE</div>
                <div className="font-display text-xl text-[#171717]">{score}</div>
              </div>
              <div className="nb-border bg-white p-2.5">
                <div className="text-neutral-500">HITS</div>
                <div className="font-display text-xl text-[#171717]">{hits}</div>
              </div>
              <div className="nb-border bg-white p-2.5">
                <div className="text-neutral-500">ACCURACY</div>
                <div className="font-display text-xl text-[#171717]">{accuracy}%</div>
              </div>
              <div className="nb-border bg-white p-2.5">
                <div className="text-neutral-500">BEST STREAK</div>
                <div className="font-display text-xl text-[#171717]">{bestStreak}</div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => startRound(mode)}
              className="nb-btn bg-[#171717] text-[#FFE14D] px-6 py-2.5 text-sm font-bold flex items-center gap-2"
            >
              <RotateCcw className="w-4 h-4" /> Play Again
            </button>
          </div>
        )}
      </div>

      <p className="font-mono text-xs text-neutral-600 text-center">
        Current streak: <strong>{streak}</strong> · Best streak: <strong>{bestStreak}</strong>
      </p>
    </div>
  );
};
