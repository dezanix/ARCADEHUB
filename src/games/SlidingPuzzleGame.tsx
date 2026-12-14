import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Pause,
  Play,
  RotateCcw,
  Save,
  Shuffle,
  Trophy,
  Undo2,
} from 'lucide-react';
import { useGameSdkBridge, type GameComponentProps, type GameLifecycleStatus } from '../sdk/ArcadeGameSDK';
import { soundFx } from '../sdk/soundFx';

export type PuzzleSize = 3 | 4 | 5;

export function createSolvedBoard(size: PuzzleSize): number[] {
  const total = size * size;
  const board: number[] = [];
  for (let i = 1; i < total; i++) board.push(i);
  board.push(0);
  return board;
}

export function countInversions(board: number[]): number {
  let inv = 0;
  for (let i = 0; i < board.length; i++) {
    if (board[i] === 0) continue;
    for (let j = i + 1; j < board.length; j++) {
      if (board[j] !== 0 && board[i] > board[j]) inv++;
    }
  }
  return inv;
}

export function isSolvable(board: number[], size: PuzzleSize): boolean {
  const inversions = countInversions(board);
  if (size % 2 === 1) {
    return inversions % 2 === 0;
  }
  const blankIdx = board.indexOf(0);
  const blankRowFromBottom = size - Math.floor(blankIdx / size);
  if (blankRowFromBottom % 2 === 0) {
    return inversions % 2 === 1;
  }
  return inversions % 2 === 0;
}

export function isSolved(board: number[]): boolean {
  for (let i = 0; i < board.length - 1; i++) {
    if (board[i] !== i + 1) return false;
  }
  return board[board.length - 1] === 0;
}

export function shuffleBoard(size: PuzzleSize): number[] {
  const total = size * size;
  const nums = Array.from({ length: total }, (_, i) => i);
  for (let attempt = 0; attempt < 30; attempt++) {
    for (let i = nums.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [nums[i], nums[j]] = [nums[j], nums[i]];
    }
    if (!isSolvable(nums, size)) {
      // Swap two non-blank tiles to flip parity
      const a = nums[0] === 0 ? 2 : 0;
      const b = nums[1] === 0 ? 2 : 1;
      [nums[a], nums[b]] = [nums[b], nums[a]];
    }
    if (!isSolved(nums)) {
      return [...nums];
    }
  }
  return createSolvedBoard(size);
}

export function canSlideTile(board: number[], size: PuzzleSize, index: number): boolean {
  const blankIdx = board.indexOf(0);
  if (index === blankIdx || index < 0 || index >= board.length) return false;
  const r1 = Math.floor(index / size);
  const c1 = index % size;
  const r2 = Math.floor(blankIdx / size);
  const c2 = blankIdx % size;
  return r1 === r2 || c1 === c2;
}

export function slideTileAt(
  board: number[],
  size: PuzzleSize,
  index: number,
): { board: number[]; steps: number } | null {
  const blankIdx = board.indexOf(0);
  if (index === blankIdx || index < 0 || index >= board.length) return null;

  const r = Math.floor(index / size);
  const c = index % size;
  const br = Math.floor(blankIdx / size);
  const bc = blankIdx % size;

  if (r !== br && c !== bc) return null;

  const next = [...board];
  let steps = 0;

  if (r === br) {
    const dir = c < bc ? -1 : 1;
    for (let col = bc; col !== c; col += dir) {
      next[r * size + col] = next[r * size + col + dir];
      steps++;
    }
    next[index] = 0;
  } else {
    const dir = r < br ? -1 : 1;
    for (let row = br; row !== r; row += dir) {
      next[row * size + c] = next[(row + dir) * size + c];
      steps++;
    }
    next[index] = 0;
  }

  return { board: next, steps };
}

function formatDuration(totalSec: number): string {
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function computePuzzleScore(size: PuzzleSize, moves: number, seconds: number): number {
  const base = size === 3 ? 600 : size === 4 ? 1400 : 2600;
  const penalty = moves * 4 + seconds * 2;
  return Math.max(150, base - penalty);
}

export const SlidingPuzzleGame: React.FC<GameComponentProps> = ({
  metadata,
  savedState,
  onRegisterSdk,
  onScoreUpdate,
  onSaveSnapshot,
  onMatchFinish,
}) => {
  const initialSize: PuzzleSize =
    savedState?.size === 3 || savedState?.size === 4 || savedState?.size === 5
      ? (savedState.size as PuzzleSize)
      : 4;

  const [size, setSize] = useState<PuzzleSize>(initialSize);
  const [board, setBoard] = useState<number[]>(() =>
    Array.isArray(savedState?.board) && savedState.board.length === initialSize * initialSize
      ? (savedState.board as number[])
      : shuffleBoard(initialSize),
  );
  const [moves, setMoves] = useState<number>(() => Number(savedState?.moves ?? 0));
  const [elapsedSec, setElapsedSec] = useState<number>(() => Number(savedState?.elapsedSec ?? 0));
  const [history, setHistory] = useState<{ board: number[]; moves: number }[]>([]);
  const [status, setStatus] = useState<GameLifecycleStatus>('PLAYING');
  const [lastScore, setLastScore] = useState<number>(0);

  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const finishedRef = useRef(false);

  const correctCount = useMemo(() => {
    let count = 0;
    for (let i = 0; i < board.length - 1; i++) {
      if (board[i] === i + 1) count++;
    }
    return count;
  }, [board]);

  const startNewGame = useCallback(
    (nextSize: PuzzleSize = size) => {
      setSize(nextSize);
      setBoard(shuffleBoard(nextSize));
      setMoves(0);
      setElapsedSec(0);
      setHistory([]);
      setLastScore(0);
      finishedRef.current = false;
      setStatus('PLAYING');
      onScoreUpdate(0);
      soundFx.move();
    },
    [size, onScoreUpdate],
  );

  useGameSdkBridge({
    metadata,
    status,
    score: lastScore > 0 ? lastScore : correctCount * 25,
    onStart: () => startNewGame(size),
    onPause: () => setStatus((s) => (s === 'PLAYING' ? 'PAUSED' : s)),
    onResume: () => setStatus((s) => (s === 'PAUSED' ? 'PLAYING' : s)),
    onRegisterSdk,
  });

  // Live timer while actively solving
  useEffect(() => {
    if (status !== 'PLAYING' || moves === 0) return;
    const timer = window.setInterval(() => {
      setElapsedSec((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [status, moves]);

  const commitSlide = useCallback(
    (index: number) => {
      if (status !== 'PLAYING' || finishedRef.current) return;
      const result = slideTileAt(board, size, index);
      if (!result) return;

      const nextMoves = moves + result.steps;
      setHistory((prev) => [...prev.slice(-39), { board, moves }]);
      setBoard(result.board);
      setMoves(nextMoves);
      soundFx.move();

      let nextCorrect = 0;
      for (let i = 0; i < result.board.length - 1; i++) {
        if (result.board[i] === i + 1) nextCorrect++;
      }

      if (isSolved(result.board)) {
        finishedRef.current = true;
        const finalScore = computePuzzleScore(size, nextMoves, elapsedSec);
        setLastScore(finalScore);
        onScoreUpdate(finalScore);
        setStatus('GAME_OVER');
        soundFx.win();
        onMatchFinish({
          score: finalScore,
          durationSec: Math.max(5, elapsedSec),
          won: true,
          mode: 'single',
        });
      } else {
        onScoreUpdate(nextCorrect * 25);
      }
    },
    [board, size, moves, elapsedSec, status, onScoreUpdate, onMatchFinish],
  );

  const slideByDirection = useCallback(
    (dir: 'up' | 'down' | 'left' | 'right') => {
      if (status !== 'PLAYING') return;
      const blankIdx = board.indexOf(0);
      const br = Math.floor(blankIdx / size);
      const bc = blankIdx % size;

      // Pressing ArrowUp slides the tile BELOW the blank UP into the blank
      let targetRow = br;
      let targetCol = bc;
      if (dir === 'up') targetRow = br + 1;
      if (dir === 'down') targetRow = br - 1;
      if (dir === 'left') targetCol = bc + 1;
      if (dir === 'right') targetCol = bc - 1;

      if (targetRow >= 0 && targetRow < size && targetCol >= 0 && targetCol < size) {
        commitSlide(targetRow * size + targetCol);
      }
    },
    [board, size, status, commitSlide],
  );

  const handleUndo = useCallback(() => {
    if (history.length === 0 || status !== 'PLAYING') return;
    const prev = history[history.length - 1];
    setHistory((h) => h.slice(0, -1));
    setBoard(prev.board);
    setMoves(prev.moves);
    soundFx.move();
  }, [history, status]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (status !== 'PLAYING') return;
      const key = e.key.toLowerCase();
      if (key === 'arrowup' || key === 'w') {
        e.preventDefault();
        slideByDirection('up');
      } else if (key === 'arrowdown' || key === 's') {
        e.preventDefault();
        slideByDirection('down');
      } else if (key === 'arrowleft' || key === 'a') {
        e.preventDefault();
        slideByDirection('left');
      } else if (key === 'arrowright' || key === 'd') {
        e.preventDefault();
        slideByDirection('right');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [slideByDirection, status]);

  const totalTiles = size * size - 1;

  return (
    <div className="w-full max-w-[680px] flex flex-col items-center gap-5 select-none">
      {/* Top Controls & Size Switcher */}
      <div className="w-full flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 bg-[#FFFDF5] nb-border-2 p-1">
          {([3, 4, 5] as PuzzleSize[]).map((gridSize) => (
            <button
              key={gridSize}
              type="button"
              onClick={() => startNewGame(gridSize)}
              className={`px-3 py-1.5 font-mono text-xs font-bold transition-colors ${
                size === gridSize
                  ? 'bg-[#FFE14D] text-[#171717] border-2 border-[#171717]'
                  : 'text-neutral-700 hover:bg-white'
              }`}
            >
              {gridSize}×{gridSize} {gridSize === 4 ? '(15)' : ''}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleUndo}
            disabled={history.length === 0 || status !== 'PLAYING'}
            className="nb-btn bg-white px-3 py-1.5 text-xs font-bold flex items-center gap-1.5 disabled:opacity-40"
          >
            <Undo2 className="w-3.5 h-3.5" /> Undo
          </button>
          <button
            type="button"
            onClick={() => setStatus((s) => (s === 'PAUSED' ? 'PLAYING' : s === 'PLAYING' ? 'PAUSED' : s))}
            disabled={status === 'GAME_OVER'}
            className="nb-btn bg-white px-3 py-1.5 text-xs font-bold flex items-center gap-1.5 disabled:opacity-40"
          >
            {status === 'PAUSED' ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
            {status === 'PAUSED' ? 'Resume' : 'Pause'}
          </button>
          <button
            type="button"
            onClick={() =>
              onSaveSnapshot(
                { size, board, moves, elapsedSec },
                correctCount * 25,
                `${size}×${size} (${moves} moves)`,
              )
            }
            disabled={status === 'GAME_OVER'}
            className="nb-btn bg-[#B7F7A8] px-3 py-1.5 text-xs font-bold flex items-center gap-1.5 disabled:opacity-40"
          >
            <Save className="w-3.5 h-3.5" /> Save
          </button>
          <button
            type="button"
            onClick={() => startNewGame(size)}
            className="nb-btn bg-[#FFE14D] px-3 py-1.5 text-xs font-bold flex items-center gap-1.5"
          >
            <Shuffle className="w-3.5 h-3.5" /> Shuffle
          </button>
        </div>
      </div>

      {/* Live Metrics Bar */}
      <div className="w-full grid grid-cols-3 gap-3">
        <div className="nb-border bg-[#FFFDF5] px-4 py-2.5 text-center">
          <div className="font-mono text-[11px] font-bold text-neutral-600">MOVES</div>
          <div className="font-display text-2xl tabular-nums text-[#171717]">{moves}</div>
        </div>
        <div className="nb-border bg-[#FFE14D] px-4 py-2.5 text-center">
          <div className="font-mono text-[11px] font-bold text-[#171717]">TIME</div>
          <div className="font-display text-2xl tabular-nums text-[#171717]">{formatDuration(elapsedSec)}</div>
        </div>
        <div className="nb-border bg-[#B7F7A8] px-4 py-2.5 text-center">
          <div className="font-mono text-[11px] font-bold text-[#171717]">LOCKED</div>
          <div className="font-display text-2xl tabular-nums text-[#171717]">
            {correctCount}/{totalTiles}
          </div>
        </div>
      </div>

      {/* Neobrutalist Sliding Board */}
      <div className="relative w-full max-w-[460px] aspect-square nb-border nb-shadow-lg bg-[#171717] p-2.5 sm:p-3.5">
        <div
          className="w-full h-full grid gap-2 sm:gap-2.5 touch-none"
          style={{
            gridTemplateColumns: `repeat(${size}, minmax(0, 1fr))`,
            gridTemplateRows: `repeat(${size}, minmax(0, 1fr))`,
          }}
          onTouchStart={(e) => {
            touchStartRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
          }}
          onTouchEnd={(e) => {
            if (!touchStartRef.current) return;
            const dx = e.changedTouches[0].clientX - touchStartRef.current.x;
            const dy = e.changedTouches[0].clientY - touchStartRef.current.y;
            touchStartRef.current = null;
            if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
            if (Math.abs(dx) > Math.abs(dy)) {
              slideByDirection(dx > 0 ? 'right' : 'left');
            } else {
              slideByDirection(dy > 0 ? 'down' : 'up');
            }
          }}
        >
          {board.map((val, idx) => {
            if (val === 0) {
              return (
                <div
                  key="blank"
                  aria-label="Empty slot"
                  className="w-full h-full bg-[#242429] border-2 border-dashed border-neutral-600 flex items-center justify-center"
                >
                  <span className="font-mono text-[10px] font-bold text-neutral-500">EMPTY</span>
                </div>
              );
            }

            const isHome = val === idx + 1;
            const movable = canSlideTile(board, size, idx);
            const tileBg = isHome ? 'bg-[#B7F7A8]' : movable ? 'bg-[#FFFDF5] hover:bg-[#FFE14D]' : 'bg-white';

            return (
              <button
                key={val}
                type="button"
                onClick={() => commitSlide(idx)}
                disabled={!movable || status !== 'PLAYING'}
                aria-label={`Tile ${val}${isHome ? ', in solved position' : ''}`}
                className={`relative w-full h-full border-[3px] border-[#171717] transition-transform duration-100 flex items-center justify-center font-display ${
                  size === 5 ? 'text-xl sm:text-2xl' : 'text-2xl sm:text-4xl'
                } text-[#171717] ${tileBg} ${
                  movable && status === 'PLAYING'
                    ? 'cursor-pointer shadow-[3px_3px_0px_#000] active:translate-x-[2px] active:translate-y-[2px] active:shadow-none'
                    : 'cursor-default shadow-[2px_2px_0px_#000]'
                }`}
              >
                {val}
                {isHome && (
                  <span
                    className="absolute top-1 right-1.5 font-mono text-[9px] font-bold text-[#171717]/70"
                    aria-hidden="true"
                  >
                    OK
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Pause Curtain */}
        {status === 'PAUSED' && (
          <div className="absolute inset-0 bg-[#171717]/90 flex flex-col items-center justify-center p-6 text-center z-10">
            <h3 className="font-display text-3xl text-[#FFE14D] mb-2">PUZZLE PAUSED</h3>
            <p className="font-mono text-xs text-neutral-300 mb-5">Timer paused at {formatDuration(elapsedSec)}</p>
            <button
              type="button"
              onClick={() => setStatus('PLAYING')}
              className="nb-btn bg-[#B7F7A8] px-6 py-2.5 text-sm font-bold flex items-center gap-2"
            >
              <Play className="w-4 h-4" /> Resume Puzzle
            </button>
          </div>
        )}

        {/* Solved Victory Curtain */}
        {status === 'GAME_OVER' && (
          <div className="absolute inset-0 bg-[#FFE14D]/95 flex flex-col items-center justify-center p-6 text-center z-10 border-[3px] border-[#171717]">
            <Trophy className="w-12 h-12 text-[#171717] mb-2" />
            <h3 className="font-display text-3xl sm:text-4xl text-[#171717]">PUZZLE SOLVED</h3>
            <p className="font-mono text-xs sm:text-sm font-bold text-[#171717] mt-2 mb-5">
              {moves} moves · {formatDuration(elapsedSec)} · Score {lastScore}
            </p>
            <button
              type="button"
              onClick={() => startNewGame(size)}
              className="nb-btn bg-[#171717] text-[#FFE14D] px-6 py-2.5 text-sm font-bold flex items-center gap-2"
            >
              <RotateCcw className="w-4 h-4" /> Play Again
            </button>
          </div>
        )}
      </div>

      {/* On-Screen Directional Pad (mobile/tablet accessibility) */}
      <div className="flex sm:hidden items-center justify-center gap-2">
        <button
          type="button"
          onClick={() => slideByDirection('left')}
          aria-label="Slide left"
          className="nb-btn bg-white p-3"
        >
          <ArrowLeft className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => slideByDirection('up')}
          aria-label="Slide up"
          className="nb-btn bg-white p-3"
        >
          <ArrowUp className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => slideByDirection('down')}
          aria-label="Slide down"
          className="nb-btn bg-white p-3"
        >
          <ArrowDown className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => slideByDirection('right')}
          aria-label="Slide right"
          className="nb-btn bg-white p-3"
        >
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>

      <p className="font-mono text-xs text-neutral-600 text-center">
        Click any aligned tile to slide entire rows/columns, or use Arrow Keys / WASD / swipe.
      </p>
    </div>
  );
};
