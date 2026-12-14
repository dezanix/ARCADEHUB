import React, { useRef, useState } from 'react';
import { Flag, RotateCcw } from 'lucide-react';
import { useGameSdkBridge, type GameComponentProps, type GameLifecycleStatus } from '../sdk/ArcadeGameSDK';
import { soundFx } from '../sdk/soundFx';

interface Cell {
  mine: boolean;
  revealed: boolean;
  flagged: boolean;
  adjacent: number;
}

const DIFFICULTIES = {
  easy: { rows: 8, cols: 8, mines: 10 },
  medium: { rows: 10, cols: 10, mines: 16 },
  hard: { rows: 12, cols: 12, mines: 24 },
};

function createEmptyGrid(rows: number, cols: number): Cell[][] {
  return Array.from({ length: rows }, () =>
    Array.from({ length: cols }, () => ({
      mine: false,
      revealed: false,
      flagged: false,
      adjacent: 0,
    })),
  );
}

function plantMinesSafely(grid: Cell[][], safeR: number, safeC: number, mineCount: number): Cell[][] {
  const rows = grid.length;
  const cols = grid[0].length;
  const next = grid.map((row) => row.map((c) => ({ ...c })));
  let placed = 0;

  while (placed < mineCount) {
    const r = Math.floor(Math.random() * rows);
    const c = Math.floor(Math.random() * cols);
    if (Math.abs(r - safeR) <= 1 && Math.abs(c - safeC) <= 1) continue;
    if (next[r][c].mine) continue;
    next[r][c].mine = true;
    placed += 1;
  }

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (next[r][c].mine) continue;
      let count = 0;
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          const nr = r + dr;
          const nc = c + dc;
          if (nr >= 0 && nr < rows && nc >= 0 && nc < cols && next[nr][nc].mine) {
            count += 1;
          }
        }
      }
      next[r][c].adjacent = count;
    }
  }
  return next;
}

export const MineHunterGame: React.FC<GameComponentProps> = ({
  metadata,
  onRegisterSdk,
  onScoreUpdate,
  onMatchFinish,
}) => {
  const [difficulty, setDifficulty] = useState<'easy' | 'medium' | 'hard'>('easy');
  const cfg = DIFFICULTIES[difficulty];
  const [grid, setGrid] = useState<Cell[][]>(() => createEmptyGrid(cfg.rows, cfg.cols));
  const [minesPlanted, setMinesPlanted] = useState(false);
  const [flagMode, setFlagMode] = useState(false);
  const [outcome, setOutcome] = useState<'playing' | 'won' | 'lost'>('playing');
  const [status, setStatus] = useState<GameLifecycleStatus>('PLAYING');
  const startTimeRef = useRef(Date.now());

  const resetBoard = (diff: 'easy' | 'medium' | 'hard' = difficulty) => {
    const c = DIFFICULTIES[diff];
    setDifficulty(diff);
    setGrid(createEmptyGrid(c.rows, c.cols));
    setMinesPlanted(false);
    setOutcome('playing');
    setStatus('PLAYING');
    startTimeRef.current = Date.now();
  };

  const flagCount = grid.flat().filter((c) => c.flagged).length;
  const revealedCount = grid.flat().filter((c) => c.revealed).length;

  useGameSdkBridge({
    metadata,
    status,
    score: revealedCount * 10,
    onStart: () => resetBoard(difficulty),
    onPause: () => setStatus('PAUSED'),
    onResume: () => setStatus('PLAYING'),
    onRegisterSdk,
  });

  const revealCell = (r: number, c: number) => {
    if (outcome !== 'playing' || status === 'PAUSED') return;

    let current = grid;
    if (!minesPlanted) {
      current = plantMinesSafely(grid, r, c, cfg.mines);
      setMinesPlanted(true);
    } else {
      current = grid.map((row) => row.map((cell) => ({ ...cell })));
    }

    const target = current[r][c];
    if (target.revealed || target.flagged) return;

    if (target.mine) {
      // Reveal all mines
      for (let rr = 0; rr < cfg.rows; rr++) {
        for (let cc = 0; cc < cfg.cols; cc++) {
          if (current[rr][cc].mine) current[rr][cc].revealed = true;
        }
      }
      setGrid(current);
      setOutcome('lost');
      setStatus('GAME_OVER');
      soundFx.gameOver();
      onMatchFinish({
        score: revealedCount * 10,
        durationSec: (Date.now() - startTimeRef.current) / 1000,
        won: false,
        mode: 'single',
      });
      return;
    }

    // Flood fill reveal
    const queue: [number, number][] = [[r, c]];
    while (queue.length > 0) {
      const [cr, cc] = queue.shift()!;
      const cell = current[cr][cc];
      if (cell.revealed || cell.flagged) continue;
      cell.revealed = true;
      if (cell.adjacent === 0) {
        for (let dr = -1; dr <= 1; dr++) {
          for (let dc = -1; dc <= 1; dc++) {
            const nr = cr + dr;
            const nc = cc + dc;
            if (nr >= 0 && nr < cfg.rows && nc >= 0 && nc < cfg.cols && !current[nr][nc].revealed) {
              queue.push([nr, nc]);
            }
          }
        }
      }
    }

    soundFx.move();
    setGrid(current);

    const safeTotal = cfg.rows * cfg.cols - cfg.mines;
    const nextRevealed = current.flat().filter((x) => x.revealed && !x.mine).length;
    const score = nextRevealed * 10;
    onScoreUpdate(score);

    if (nextRevealed === safeTotal) {
      setOutcome('won');
      setStatus('GAME_OVER');
      soundFx.win();
      onMatchFinish({
        score: score + 200,
        durationSec: (Date.now() - startTimeRef.current) / 1000,
        won: true,
        mode: 'single',
      });
    }
  };

  const toggleFlag = (r: number, c: number) => {
    if (outcome !== 'playing' || grid[r][c].revealed) return;
    const next = grid.map((row) => row.map((cell) => ({ ...cell })));
    next[r][c].flagged = !next[r][c].flagged;
    soundFx.move();
    setGrid(next);
  };

  const cellSizeClass =
    difficulty === 'easy'
      ? 'w-9 h-9 sm:w-12 sm:h-12 md:w-14 md:h-14 lg:w-[60px] lg:h-[60px] text-sm sm:text-base md:text-lg'
      : difficulty === 'medium'
        ? 'w-8 h-8 sm:w-10 sm:h-10 md:w-12 md:h-12 lg:w-[52px] lg:h-[52px] text-xs sm:text-base md:text-lg'
        : 'w-7 h-7 sm:w-9 sm:h-9 md:w-10 md:h-10 lg:w-11 lg:h-11 text-xs sm:text-sm md:text-base';

  return (
    <div className="w-full flex flex-col items-center gap-4">
      <div className="flex flex-wrap items-center justify-center gap-2">
        {(['easy', 'medium', 'hard'] as const).map((d) => (
          <button
            key={d}
            onClick={() => resetBoard(d)}
            className={`nb-btn px-3 py-1.5 text-xs font-bold capitalize ${
              difficulty === d ? 'bg-[#FFE14D]' : 'bg-white'
            }`}
          >
            {d} ({DIFFICULTIES[d].rows}x{DIFFICULTIES[d].cols})
          </button>
        ))}
        <button
          onClick={() => setFlagMode((v) => !v)}
          className={`nb-btn px-3 py-1.5 text-xs font-bold flex items-center gap-1.5 ${
            flagMode ? 'bg-[#FF70A6]' : 'bg-white'
          }`}
        >
          <Flag className="w-3.5 h-3.5" /> {flagMode ? 'Flag Mode: ON' : 'Flag Mode: OFF'}
        </button>
      </div>

      <div className="flex w-full max-w-md md:max-w-xl items-center justify-between nb-border-2 bg-[#FFFDF5] px-4 py-2.5 font-mono text-sm md:text-base">
        <span>MINES: <strong className="tabular-nums">{cfg.mines - flagCount}</strong></span>
        <span className="font-bold">
          {outcome === 'won' ? 'BOARD CLEARED!' : outcome === 'lost' ? 'BOOM!' : 'FIRST CLICK SAFE'}
        </span>
      </div>

      <div
        className="grid gap-1 md:gap-1.5 bg-[#171717] p-2 md:p-3 nb-border nb-shadow-lg"
        style={{ gridTemplateColumns: `repeat(${cfg.cols}, minmax(0, 1fr))` }}
      >
        {grid.map((row, r) =>
          row.map((cell, c) => (
            <button
              key={`${r}-${c}`}
              onClick={() => (flagMode ? toggleFlag(r, c) : revealCell(r, c))}
              onContextMenu={(e) => {
                e.preventDefault();
                toggleFlag(r, c);
              }}
              className={`${cellSizeClass} flex items-center justify-center font-mono font-bold border border-[#171717] ${
                cell.revealed
                  ? cell.mine
                    ? 'bg-[#FF70A6]'
                    : 'bg-[#FFFDF5]'
                  : cell.flagged
                    ? 'bg-[#FFE14D]'
                    : 'bg-[#B7F7A8] hover:bg-[#FFE14D]/70'
              }`}
            >
              {cell.revealed
                ? cell.mine
                  ? '*'
                  : cell.adjacent > 0
                    ? cell.adjacent
                    : ''
                : cell.flagged
                  ? '⚑'
                  : ''}
            </button>
          )),
        )}
      </div>

      <button onClick={() => resetBoard(difficulty)} className="nb-btn bg-[#FFE14D] px-5 py-2 text-sm font-bold flex items-center gap-2">
        <RotateCcw className="w-4 h-4" /> New Board
      </button>
    </div>
  );
};
