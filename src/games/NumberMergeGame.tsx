import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, RotateCcw, Save, Undo2 } from 'lucide-react';
import { useGameSdkBridge, type GameComponentProps, type GameLifecycleStatus } from '../sdk/ArcadeGameSDK';
import { soundFx } from '../sdk/soundFx';

type Grid = number[][];

function spawnTile(grid: Grid): Grid {
  const empty: [number, number][] = [];
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      if (grid[r][c] === 0) empty.push([r, c]);
    }
  }
  if (empty.length === 0) return grid;
  const [rr, cc] = empty[Math.floor(Math.random() * empty.length)];
  const next = grid.map((row) => [...row]);
  next[rr][cc] = Math.random() < 0.9 ? 2 : 4;
  return next;
}

function createInitialGrid(): Grid {
  let g: Grid = Array.from({ length: 4 }, () => [0, 0, 0, 0]);
  g = spawnTile(g);
  g = spawnTile(g);
  return g;
}

function slideRowLeft(row: number[]): { row: number[]; gained: number } {
  const nonZero = row.filter((v) => v !== 0);
  const merged: number[] = [];
  let gained = 0;
  for (let i = 0; i < nonZero.length; i++) {
    if (i + 1 < nonZero.length && nonZero[i] === nonZero[i + 1]) {
      const val = nonZero[i] * 2;
      merged.push(val);
      gained += val;
      i += 1;
    } else {
      merged.push(nonZero[i]);
    }
  }
  while (merged.length < 4) merged.push(0);
  return { row: merged, gained };
}

function rotateCW(g: Grid): Grid {
  return g[0].map((_, c) => g.map((row) => row[c]).reverse());
}

function canMoveAny(g: Grid): boolean {
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      if (g[r][c] === 0) return true;
      if (c < 3 && g[r][c] === g[r][c + 1]) return true;
      if (r < 3 && g[r][c] === g[r + 1][c]) return true;
    }
  }
  return false;
}

function tileColor(val: number): string {
  if (val === 0) return 'bg-[#FFFDF5] text-transparent';
  if (val === 2) return 'bg-white text-[#171717]';
  if (val === 4) return 'bg-[#B7F7A8] text-[#171717]';
  if (val === 8) return 'bg-[#FFE14D] text-[#171717]';
  if (val === 16) return 'bg-[#FF70A6] text-[#171717]';
  if (val === 32) return 'bg-[#6685FF] text-white';
  if (val >= 64) return 'bg-[#171717] text-[#FFE14D]';
  return 'bg-white';
}

export const NumberMergeGame: React.FC<GameComponentProps> = ({
  metadata,
  savedState,
  onRegisterSdk,
  onScoreUpdate,
  onSaveSnapshot,
  onMatchFinish,
}) => {
  const [grid, setGrid] = useState<Grid>(() =>
    Array.isArray(savedState?.grid) ? (savedState.grid as Grid) : createInitialGrid(),
  );
  const [score, setScore] = useState<number>(() => Number(savedState?.score ?? 0));
  const [prevSnapshot, setPrevSnapshot] = useState<{ grid: Grid; score: number } | null>(null);
  const [status, setStatus] = useState<GameLifecycleStatus>('PLAYING');
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const startTimeRef = useRef(Date.now());

  const resetGame = useCallback(() => {
    setGrid(createInitialGrid());
    setScore(0);
    setPrevSnapshot(null);
    setStatus('PLAYING');
    onScoreUpdate(0);
    startTimeRef.current = Date.now();
  }, [onScoreUpdate]);

  useGameSdkBridge({
    metadata,
    status,
    score,
    onStart: resetGame,
    onPause: () => setStatus('PAUSED'),
    onResume: () => setStatus('PLAYING'),
    onRegisterSdk,
  });

  const applyMove = useCallback(
    (dir: 'left' | 'right' | 'up' | 'down') => {
      if (status !== 'PLAYING') return;
      let working = grid.map((r) => [...r]);
      const rotations = dir === 'left' ? 0 : dir === 'down' ? 1 : dir === 'right' ? 2 : 3;
      for (let i = 0; i < rotations; i++) working = rotateCW(working);

      let totalGained = 0;
      const slid = working.map((row) => {
        const res = slideRowLeft(row);
        totalGained += res.gained;
        return res.row;
      });

      let restored = slid;
      for (let i = 0; i < (4 - rotations) % 4; i++) restored = rotateCW(restored);

      const changed = JSON.stringify(restored) !== JSON.stringify(grid);
      if (!changed) return;

      setPrevSnapshot({ grid, score });
      const withSpawn = spawnTile(restored);
      const nextScore = score + totalGained;
      setGrid(withSpawn);
      setScore(nextScore);
      onScoreUpdate(nextScore);
      if (totalGained > 0) soundFx.score();
      else soundFx.move();

      if (!canMoveAny(withSpawn)) {
        setStatus('GAME_OVER');
        soundFx.gameOver();
        onMatchFinish({
          score: nextScore,
          durationSec: (Date.now() - startTimeRef.current) / 1000,
          won: nextScore >= 1500,
          mode: 'single',
        });
      }
    },
    [grid, score, status, onMatchFinish, onScoreUpdate],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) e.preventDefault();
      if (e.key === 'ArrowLeft' || e.key === 'a') applyMove('left');
      else if (e.key === 'ArrowRight' || e.key === 'd') applyMove('right');
      else if (e.key === 'ArrowUp' || e.key === 'w') applyMove('up');
      else if (e.key === 'ArrowDown' || e.key === 's') applyMove('down');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [applyMove]);

  return (
    <div className="w-full flex flex-col items-center gap-4">
      <div className="flex w-full max-w-[340px] sm:max-w-[400px] md:max-w-[464px] lg:max-w-[512px] items-center justify-between nb-border-2 bg-[#FFFDF5] px-4 py-2.5 font-mono text-sm md:text-base">
        <span>SCORE: <strong className="tabular-nums">{score}</strong></span>
        <span>MAX TILE: <strong className="tabular-nums">{Math.max(...grid.flat())}</strong></span>
      </div>

      <div
        onTouchStart={(e) => {
          touchStartRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
        }}
        onTouchEnd={(e) => {
          if (!touchStartRef.current) return;
          const dx = e.changedTouches[0].clientX - touchStartRef.current.x;
          const dy = e.changedTouches[0].clientY - touchStartRef.current.y;
          if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 24) {
            applyMove(dx > 0 ? 'right' : 'left');
          } else if (Math.abs(dy) > 24) {
            applyMove(dy > 0 ? 'down' : 'up');
          }
        }}
        className="relative grid grid-cols-4 gap-2.5 md:gap-3 bg-[#171717] p-3 md:p-4 nb-border nb-shadow-lg touch-none"
      >
        {grid.flat().map((val, idx) => (
          <div
            key={idx}
            className={`w-16 h-16 sm:w-20 sm:h-20 md:w-24 md:h-24 lg:w-28 lg:h-28 flex items-center justify-center font-display text-xl sm:text-2xl md:text-3xl lg:text-4xl nb-border-2 tabular-nums ${tileColor(
              val,
            )}`}
          >
            {val > 0 ? val : ''}
          </div>
        ))}
        {status === 'GAME_OVER' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#171717]/85 text-white p-4">
            <h3 className="font-display text-2xl text-[#FFE14D] mb-2">NO MOVES LEFT</h3>
            <p className="font-mono text-sm mb-4">Final Score: {score}</p>
            <button onClick={resetGame} className="nb-btn bg-[#FFE14D] text-[#171717] px-5 py-2 font-bold">
              Play Again
            </button>
          </div>
        )}
      </div>

      <div className="flex flex-wrap justify-center gap-2">
        <button
          disabled={!prevSnapshot}
          onClick={() => {
            if (!prevSnapshot) return;
            setGrid(prevSnapshot.grid);
            setScore(prevSnapshot.score);
            setPrevSnapshot(null);
            setStatus('PLAYING');
          }}
          className="nb-btn bg-white px-4 py-2 text-sm font-bold flex items-center gap-1.5"
        >
          <Undo2 className="w-4 h-4" /> Undo
        </button>
        <button
          onClick={() => onSaveSnapshot({ grid, score }, score, `Score ${score} · Max ${Math.max(...grid.flat())}`)}
          className="nb-btn bg-[#B7F7A8] px-4 py-2 text-sm font-bold flex items-center gap-1.5"
        >
          <Save className="w-4 h-4" /> Save
        </button>
        <button onClick={resetGame} className="nb-btn bg-[#FFE14D] px-4 py-2 text-sm font-bold flex items-center gap-1.5">
          <RotateCcw className="w-4 h-4" /> Restart
        </button>
      </div>

      <div className="grid grid-cols-3 gap-2 w-40 md:hidden">
        <div />
        <button onClick={() => applyMove('up')} className="nb-btn bg-white p-2.5 flex justify-center" aria-label="Up"><ArrowUp className="w-4 h-4" /></button>
        <div />
        <button onClick={() => applyMove('left')} className="nb-btn bg-white p-2.5 flex justify-center" aria-label="Left"><ArrowLeft className="w-4 h-4" /></button>
        <button onClick={() => applyMove('down')} className="nb-btn bg-white p-2.5 flex justify-center" aria-label="Down"><ArrowDown className="w-4 h-4" /></button>
        <button onClick={() => applyMove('right')} className="nb-btn bg-white p-2.5 flex justify-center" aria-label="Right"><ArrowRight className="w-4 h-4" /></button>
      </div>
    </div>
  );
};
