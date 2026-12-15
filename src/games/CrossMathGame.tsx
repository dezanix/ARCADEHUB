import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Delete, Lightbulb, Pause, Play, RotateCcw, Save, Trophy } from 'lucide-react';
import { useGameSdkBridge, type GameComponentProps, type GameLifecycleStatus } from '../sdk/ArcadeGameSDK';
import { soundFx } from '../sdk/soundFx';

export type CrossDifficulty = 'easy' | 'medium' | 'hard';
export type MathOp = '+' | '−' | '×' | '÷';

export interface CrossEquation {
  id: string;
  cells: [number, number][]; // [a, op, b, eq, c] as 5 [r, c] coordinates
  op: MathOp;
}

export type CrossCell =
  | { kind: 'op'; symbol: MathOp | '=' }
  | { kind: 'clue'; value: number }
  | { kind: 'input'; solution: number; userValue: number | null; bankTileId: string | null };

export interface CrossBankTile {
  id: string;
  value: number;
  used: boolean;
}

export interface CrossMathPuzzle {
  difficulty: CrossDifficulty;
  rows: number;
  cols: number;
  grid: (CrossCell | null)[][];
  equations: CrossEquation[];
  bank: CrossBankTile[];
}

function randInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function pickRandom<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

export function checkEquation(a: number, op: MathOp, b: number, c: number): boolean {
  if (op === '+') return a + b === c;
  if (op === '−') return a - b === c;
  if (op === '×') return a * b === c;
  return b !== 0 && a % b === 0 && a / b === c;
}

function makeForwardEq(
  a: number,
  allowedOps: MathOp[],
): { op: MathOp; b: number; c: number } {
  const ops = [...allowedOps].sort(() => Math.random() - 0.5);
  for (const op of ops) {
    if (op === '÷') {
      // Find clean divisors of a >= 2 with quotient >= 2
      const divs: number[] = [];
      for (let d = 2; d <= Math.min(12, Math.floor(a / 2)); d++) {
        if (a % d === 0) divs.push(d);
      }
      if (divs.length > 0) {
        const b = pickRandom(divs);
        return { op, b, c: a / b };
      }
    } else if (op === '×' && a <= 14) {
      const b = randInt(2, 6);
      return { op, b, c: a * b };
    } else if (op === '−' && a >= 5) {
      const b = randInt(1, a - 2);
      return { op, b, c: a - b };
    } else if (op === '+' && a <= 35) {
      const b = randInt(2, 18);
      return { op, b, c: a + b };
    }
  }
  const b = randInt(1, 14);
  return { op: '+', b, c: a + b };
}

function makeReverseEqFromRight(
  c: number,
  allowedOps: MathOp[],
): { a: number; op: MathOp; b: number } {
  const ops = [...allowedOps].sort(() => Math.random() - 0.5);
  for (const op of ops) {
    if (op === '−' && c <= 22) {
      const b = randInt(2, 12);
      return { a: c + b, op, b };
    }
    if (op === '+' && c >= 4) {
      const b = randInt(1, c - 1);
      return { a: c - b, op, b };
    }
    if (op === '×' && c >= 6) {
      const divs: number[] = [];
      for (let d = 2; d <= Math.min(9, Math.floor(c / 2)); d++) {
        if (c % d === 0) divs.push(d);
      }
      if (divs.length > 0) {
        const b = pickRandom(divs);
        return { a: c / b, op, b };
      }
    }
    if (op === '÷' && c >= 2 && c <= 12) {
      const b = randInt(2, 5);
      return { a: c * b, op, b };
    }
  }
  if (c >= 3) {
    const b = randInt(1, c - 1);
    return { a: c - b, op: '+', b };
  }
  const b = randInt(2, 9);
  return { a: c + b, op: '−', b };
}

function linkTwoFixedWithLeft(
  b: number,
  c: number,
): { a: number; op: MathOp } {
  if (c > b) return { a: c - b, op: '+' };
  if (b > c && c >= 1) return { a: c + b, op: '−' };
  return { a: c + b, op: '−' };
}

function combineKnownPair(
  a: number,
  b: number,
  allowedOps: MathOp[],
): { op: MathOp; c: number } {
  if (allowedOps.includes('÷') && b >= 2 && a % b === 0 && a / b >= 1) {
    return { op: '÷', c: a / b };
  }
  if (allowedOps.includes('×') && a <= 12 && b <= 12 && Math.random() < 0.35) {
    return { op: '×', c: a * b };
  }
  if (allowedOps.includes('−') && a > b && Math.random() < 0.5) {
    return { op: '−', c: a - b };
  }
  return { op: '+', c: a + b };
}

export function generateCrossMathPuzzle(difficulty: CrossDifficulty): CrossMathPuzzle {
  const ops: MathOp[] =
    difficulty === 'easy'
      ? ['+', '−']
      : difficulty === 'medium'
        ? ['+', '−', '×']
        : ['+', '−', '×', '÷'];

  const rows = difficulty === 'easy' ? 7 : difficulty === 'medium' ? 9 : 11;
  const cols = difficulty === 'easy' ? 9 : difficulty === 'medium' ? 9 : 11;

  const nums = new Map<string, number>();
  const key = (r: number, c: number) => `${r},${c}`;
  const eqDefs: { r0: number; c0: number; dr: number; dc: number; op: MathOp }[] = [];

  const addEq = (r0: number, c0: number, dr: number, dc: number, op: MathOp) => {
    eqDefs.push({ r0, c0, dr, dc, op });
  };

  if (difficulty === 'easy') {
    // 5 interlocking equations on 7x9
    const n00 = randInt(4, 18);
    const h1 = makeForwardEq(n00, ops);
    nums.set(key(0, 0), n00);
    nums.set(key(0, 2), h1.b);
    nums.set(key(0, 4), h1.c);
    addEq(0, 0, 0, 1, h1.op);

    const v1 = makeForwardEq(h1.b, ops);
    nums.set(key(2, 2), v1.b);
    nums.set(key(4, 2), v1.c);
    addEq(0, 2, 1, 0, v1.op);

    const v2 = makeForwardEq(h1.c, ops);
    nums.set(key(2, 4), v2.b);
    nums.set(key(4, 4), v2.c);
    addEq(0, 4, 1, 0, v2.op);

    const h2 = linkTwoFixedWithLeft(v1.c, v2.c);
    nums.set(key(4, 0), h2.a);
    addEq(4, 0, 0, 1, h2.op);

    const h3 = makeForwardEq(v2.b, ops);
    nums.set(key(2, 6), h3.b);
    nums.set(key(2, 8), h3.c);
    addEq(2, 4, 0, 1, h3.op);

    const v3 = makeForwardEq(h3.c, ops);
    nums.set(key(4, 8), v3.b);
    nums.set(key(6, 8), v3.c);
    addEq(2, 8, 1, 0, v3.op);
  } else if (difficulty === 'medium') {
    // 7 interlocking equations on 9x9
    const n00 = randInt(6, 20);
    const h1 = makeForwardEq(n00, ops);
    nums.set(key(0, 0), n00);
    nums.set(key(0, 2), h1.b);
    nums.set(key(0, 4), h1.c);
    addEq(0, 0, 0, 1, h1.op);

    const v1 = makeForwardEq(h1.b, ops);
    nums.set(key(2, 2), v1.b);
    nums.set(key(4, 2), v1.c);
    addEq(0, 2, 1, 0, v1.op);

    const v2 = makeForwardEq(h1.c, ops);
    nums.set(key(2, 4), v2.b);
    nums.set(key(4, 4), v2.c);
    addEq(0, 4, 1, 0, v2.op);

    const h2 = linkTwoFixedWithLeft(v1.c, v2.c);
    nums.set(key(4, 0), h2.a);
    addEq(4, 0, 0, 1, h2.op);

    const v3 = makeForwardEq(h2.a, ops);
    nums.set(key(6, 0), v3.b);
    nums.set(key(8, 0), v3.c);
    addEq(4, 0, 1, 0, v3.op);

    const h3 = makeForwardEq(v2.b, ops);
    nums.set(key(2, 6), h3.b);
    nums.set(key(2, 8), h3.c);
    addEq(2, 4, 0, 1, h3.op);

    const v4 = makeForwardEq(h3.c, ops);
    nums.set(key(4, 8), v4.b);
    nums.set(key(6, 8), v4.c);
    addEq(2, 8, 1, 0, v4.op);

    const h4 = makeForwardEq(v3.b, ops);
    nums.set(key(6, 2), h4.b);
    nums.set(key(6, 4), h4.c);
    addEq(6, 0, 0, 1, h4.op);
  } else {
    // Hard: rich 11x11 dual-wing interlocking crossword (matching reference layout!)
    const n00 = randInt(8, 22);
    const h1 = makeForwardEq(n00, ops);
    nums.set(key(0, 0), n00);
    nums.set(key(0, 2), h1.b);
    nums.set(key(0, 4), h1.c);
    addEq(0, 0, 0, 1, h1.op);

    const v1 = makeForwardEq(h1.b, ops);
    nums.set(key(2, 2), v1.b);
    nums.set(key(4, 2), v1.c);
    addEq(0, 2, 1, 0, v1.op);

    const v2 = makeForwardEq(h1.c, ops);
    nums.set(key(2, 4), v2.b);
    nums.set(key(4, 4), v2.c);
    addEq(0, 4, 1, 0, v2.op);

    const h2 = linkTwoFixedWithLeft(v1.c, v2.c);
    nums.set(key(4, 0), h2.a);
    addEq(4, 0, 0, 1, h2.op);

    const v3 = makeForwardEq(h2.a, ops);
    nums.set(key(6, 0), v3.b);
    nums.set(key(8, 0), v3.c);
    addEq(4, 0, 1, 0, v3.op);

    const h3 = makeForwardEq(v3.b, ops);
    nums.set(key(6, 2), h3.b);
    nums.set(key(6, 4), h3.c);
    addEq(6, 0, 0, 1, h3.op);

    const v4 = makeForwardEq(h3.b, ops);
    nums.set(key(8, 2), v4.b);
    nums.set(key(10, 2), v4.c);
    addEq(6, 2, 1, 0, v4.op);

    const h4 = linkTwoFixedWithLeft(v4.c, v4.c + randInt(3, 12));
    nums.set(key(10, 0), h4.a);
    nums.set(key(10, 4), v4.c + (h4.op === '+' ? h4.a : -h4.a));
    addEq(10, 0, 0, 1, h4.op);

    // Bridge row 2 cols 4..8
    const bridge = makeForwardEq(v2.b, ops);
    nums.set(key(2, 6), bridge.b);
    nums.set(key(2, 8), bridge.c);
    addEq(2, 4, 0, 1, bridge.op);

    // Right wing vertical cols 6 and 8
    const n06 = randInt(4, 16);
    const v5 = combineKnownPair(n06, bridge.b, ops);
    nums.set(key(0, 6), n06);
    nums.set(key(4, 6), v5.c);
    addEq(0, 6, 1, 0, v5.op);

    const n08 = randInt(3, 14);
    const v6 = combineKnownPair(n08, bridge.c, ops);
    nums.set(key(0, 8), n08);
    nums.set(key(4, 8), v6.c);
    addEq(0, 8, 1, 0, v6.op);

    // Top right H6 (row 0 cols 6..10)
    const h6 = combineKnownPair(n06, n08, ops);
    nums.set(key(0, 10), h6.c);
    addEq(0, 6, 0, 1, h6.op);

    // Mid right H7 (row 4 cols 6..10)
    const h7 = combineKnownPair(v5.c, v6.c, ['+', '−']);
    nums.set(key(4, 10), h7.c);
    addEq(4, 6, 0, 1, h7.op);

    // Far right vertical V7 (col 10 rows 4..8)
    const v7 = makeForwardEq(h7.c, ['+', '−']);
    nums.set(key(6, 10), v7.b);
    nums.set(key(8, 10), v7.c);
    addEq(4, 10, 1, 0, v7.op);

    // Bottom right H8 (row 8 cols 6..10)
    const h8 = makeReverseEqFromRight(v7.c, ['+', '−']);
    nums.set(key(8, 6), h8.a);
    nums.set(key(8, 8), h8.b);
    addEq(8, 6, 0, 1, h8.op);

    // Vertical V8 (col 8 rows 6..10)
    const n68 = randInt(4, 15);
    const v8 = combineKnownPair(n68, h8.b, ['+', '−']);
    nums.set(key(6, 8), n68);
    nums.set(key(10, 8), v8.c);
    addEq(6, 8, 1, 0, v8.op);
  }

  // Decide which number cells become clues vs editable inputs (~68% blank like reference!)
  const numKeys = Array.from(nums.keys());
  const clueCount = Math.max(3, Math.round(numKeys.length * (difficulty === 'easy' ? 0.42 : difficulty === 'medium' ? 0.36 : 0.30)));
  const shuffledKeys = [...numKeys].sort(() => Math.random() - 0.5);
  const clueSet = new Set(shuffledKeys.slice(0, clueCount));

  const grid: (CrossCell | null)[][] = Array.from({ length: rows }, () =>
    Array<CrossCell | null>(cols).fill(null),
  );

  const bankValues: number[] = [];
  for (const [k, val] of nums.entries()) {
    const [r, c] = k.split(',').map(Number);
    if (clueSet.has(k)) {
      grid[r][c] = { kind: 'clue', value: val };
    } else {
      grid[r][c] = { kind: 'input', solution: val, userValue: null, bankTileId: null };
      bankValues.push(val);
    }
  }

  const equations: CrossEquation[] = eqDefs.map((def, idx) => {
    const cells: [number, number][] = [];
    for (let step = 0; step < 5; step++) {
      cells.push([def.r0 + def.dr * step, def.c0 + def.dc * step]);
    }
    const [opR, opC] = cells[1];
    const [eqR, eqC] = cells[3];
    grid[opR][opC] = { kind: 'op', symbol: def.op };
    grid[eqR][eqC] = { kind: 'op', symbol: '=' };
    return {
      id: `eq-${idx}`,
      cells,
      op: def.op,
    };
  });

  const bank: CrossBankTile[] = bankValues
    .sort(() => Math.random() - 0.5)
    .map((value, idx) => ({
      id: `tile-${idx}-${value}`,
      value,
      used: false,
    }));

  return { difficulty, rows, cols, grid, equations, bank };
}

export function evaluateCrossMathBoard(puzzle: CrossMathPuzzle): {
  allFilled: boolean;
  allValid: boolean;
  validEqCount: number;
  equationStatus: Record<string, 'pending' | 'valid' | 'invalid'>;
} {
  const getVal = (r: number, c: number): number | null => {
    const cell = puzzle.grid[r]?.[c];
    if (!cell) return null;
    if (cell.kind === 'clue') return cell.value;
    if (cell.kind === 'input') return cell.userValue;
    return null;
  };

  let allFilled = true;
  for (let r = 0; r < puzzle.rows; r++) {
    for (let c = 0; c < puzzle.cols; c++) {
      const cell = puzzle.grid[r][c];
      if (cell?.kind === 'input' && cell.userValue === null) {
        allFilled = false;
      }
    }
  }

  const equationStatus: Record<string, 'pending' | 'valid' | 'invalid'> = {};
  let validEqCount = 0;
  let allValid = true;

  for (const eq of puzzle.equations) {
    const a = getVal(eq.cells[0][0], eq.cells[0][1]);
    const b = getVal(eq.cells[2][0], eq.cells[2][1]);
    const c = getVal(eq.cells[4][0], eq.cells[4][1]);

    if (a === null || b === null || c === null) {
      equationStatus[eq.id] = 'pending';
      allValid = false;
    } else if (checkEquation(a, eq.op, b, c)) {
      equationStatus[eq.id] = 'valid';
      validEqCount++;
    } else {
      equationStatus[eq.id] = 'invalid';
      allValid = false;
    }
  }

  return {
    allFilled,
    allValid: allFilled && allValid,
    validEqCount,
    equationStatus,
  };
}

function formatTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const CrossMathGame: React.FC<GameComponentProps> = ({
  metadata,
  savedState,
  onRegisterSdk,
  onScoreUpdate,
  onSaveSnapshot,
  onMatchFinish,
}) => {
  const initialDiff: CrossDifficulty =
    savedState?.difficulty === 'easy' ||
    savedState?.difficulty === 'medium' ||
    savedState?.difficulty === 'hard'
      ? (savedState.difficulty as CrossDifficulty)
      : 'medium';

  const [puzzle, setPuzzle] = useState<CrossMathPuzzle>(() =>
    savedState?.puzzle && typeof savedState.puzzle === 'object'
      ? (savedState.puzzle as CrossMathPuzzle)
      : generateCrossMathPuzzle(initialDiff),
  );
  const [selectedCell, setSelectedCell] = useState<[number, number] | null>(null);
  const [selectedBankId, setSelectedBankId] = useState<string | null>(null);
  const [elapsedSec, setElapsedSec] = useState<number>(() => Number(savedState?.elapsedSec ?? 0));
  const [hintsUsed, setHintsUsed] = useState<number>(() => Number(savedState?.hintsUsed ?? 0));
  const [status, setStatus] = useState<GameLifecycleStatus>('PLAYING');

  const wonRef = useRef(false);

  const evalSummary = useMemo(() => evaluateCrossMathBoard(puzzle), [puzzle]);

  const startNewPuzzle = useCallback(
    (diff: CrossDifficulty = puzzle.difficulty) => {
      setPuzzle(generateCrossMathPuzzle(diff));
      setSelectedCell(null);
      setSelectedBankId(null);
      setElapsedSec(0);
      setHintsUsed(0);
      wonRef.current = false;
      setStatus('PLAYING');
      onScoreUpdate(0);
      soundFx.move();
    },
    [puzzle.difficulty, onScoreUpdate],
  );

  useGameSdkBridge({
    metadata,
    status,
    score: evalSummary.validEqCount * 100,
    onStart: () => startNewPuzzle(puzzle.difficulty),
    onPause: () => setStatus((s) => (s === 'PLAYING' ? 'PAUSED' : s)),
    onResume: () => setStatus((s) => (s === 'PAUSED' ? 'PLAYING' : s)),
    onRegisterSdk,
  });

  useEffect(() => {
    if (status !== 'PLAYING') return;
    const id = window.setInterval(() => setElapsedSec((p) => p + 1), 1000);
    return () => window.clearInterval(id);
  }, [status]);

  // Win detection
  useEffect(() => {
    if (evalSummary.allValid && !wonRef.current) {
      wonRef.current = true;
      const base =
        puzzle.difficulty === 'easy' ? 700 : puzzle.difficulty === 'medium' ? 1200 : 2000;
      const finalScore = Math.max(200, base - elapsedSec * 2 - hintsUsed * 80);
      onScoreUpdate(finalScore);
      setStatus('GAME_OVER');
      soundFx.win();
      onMatchFinish({
        score: finalScore,
        durationSec: Math.max(5, elapsedSec),
        won: true,
        mode: 'single',
      });
    } else if (!evalSummary.allValid) {
      onScoreUpdate(evalSummary.validEqCount * 100);
    }
  }, [evalSummary, puzzle.difficulty, elapsedSec, hintsUsed, onScoreUpdate, onMatchFinish]);

  const placeTileIntoCell = useCallback(
    (tileId: string, r: number, c: number) => {
      if (status !== 'PLAYING') return;
      setPuzzle((prev) => {
        const cell = prev.grid[r]?.[c];
        const tile = prev.bank.find((t) => t.id === tileId);
        if (!cell || cell.kind !== 'input' || !tile || tile.used) return prev;

        const nextGrid = prev.grid.map((row) => row.map((item) => (item ? { ...item } : null)));
        const freedId = cell.bankTileId;
        nextGrid[r][c] = {
          ...cell,
          userValue: tile.value,
          bankTileId: tile.id,
        };
        const nextBank = prev.bank.map((t) => {
          if (t.id === tile.id) return { ...t, used: true };
          if (freedId && t.id === freedId) return { ...t, used: false };
          return t;
        });
        return { ...prev, grid: nextGrid, bank: nextBank };
      });
      setSelectedCell(null);
      setSelectedBankId(null);
      soundFx.move();
    },
    [status],
  );

  const clearCellValue = useCallback(
    (r: number, c: number) => {
      if (status !== 'PLAYING') return;
      setPuzzle((prev) => {
        const cell = prev.grid[r]?.[c];
        if (!cell || cell.kind !== 'input' || cell.userValue === null) return prev;
        const freedId = cell.bankTileId;
        const nextGrid = prev.grid.map((row) => row.map((item) => (item ? { ...item } : null)));
        nextGrid[r][c] = { ...cell, userValue: null, bankTileId: null };
        const nextBank = prev.bank.map((t) => (t.id === freedId ? { ...t, used: false } : t));
        return { ...prev, grid: nextGrid, bank: nextBank };
      });
      soundFx.move();
    },
    [status],
  );

  const handleCellClick = (r: number, c: number) => {
    if (status !== 'PLAYING') return;
    const cell = puzzle.grid[r][c];
    if (!cell || cell.kind !== 'input') return;

    if (selectedBankId) {
      placeTileIntoCell(selectedBankId, r, c);
      return;
    }

    if (cell.userValue !== null) {
      clearCellValue(r, c);
      setSelectedCell([r, c]);
      return;
    }

    setSelectedCell((prev) => (prev && prev[0] === r && prev[1] === c ? null : [r, c]));
  };

  const handleBankTileClick = (tile: CrossBankTile) => {
    if (status !== 'PLAYING' || tile.used) return;
    if (selectedCell) {
      placeTileIntoCell(tile.id, selectedCell[0], selectedCell[1]);
      return;
    }
    setSelectedBankId((prev) => (prev === tile.id ? null : tile.id));
  };

  const handleHint = () => {
    if (status !== 'PLAYING' || evalSummary.allValid) return;

    // Prefer an empty or incorrect input cell that still has an unused tile in the bank
    for (let r = 0; r < puzzle.rows; r++) {
      for (let c = 0; c < puzzle.cols; c++) {
        const cell = puzzle.grid[r][c];
        if (cell?.kind === 'input' && cell.userValue !== cell.solution) {
          const matchingTile = puzzle.bank.find((t) => !t.used && t.value === cell.solution);
          if (matchingTile) {
            setHintsUsed((h) => h + 1);
            placeTileIntoCell(matchingTile.id, r, c);
            soundFx.score();
            return;
          }
        }
      }
    }

    // Fallback: relocate a needed tile from a cell that holds it in the wrong place
    for (let r = 0; r < puzzle.rows; r++) {
      for (let c = 0; c < puzzle.cols; c++) {
        const target = puzzle.grid[r][c];
        if (target?.kind !== 'input' || target.userValue === target.solution) continue;

        for (let sr = 0; sr < puzzle.rows; sr++) {
          for (let sc = 0; sc < puzzle.cols; sc++) {
            const donor = puzzle.grid[sr][sc];
            if (
              donor?.kind === 'input' &&
              donor.bankTileId &&
              donor.userValue === target.solution &&
              donor.userValue !== donor.solution
            ) {
              setHintsUsed((h) => h + 1);
              setPuzzle((prev) => {
                const nextGrid = prev.grid.map((row) =>
                  row.map((item) => (item ? { ...item } : null)),
                );
                const tCell = nextGrid[r][c];
                const dCell = nextGrid[sr][sc];
                if (tCell?.kind !== 'input' || dCell?.kind !== 'input' || !dCell.bankTileId) {
                  return prev;
                }
                const displacedBankId = tCell.bankTileId;
                const donorBankId = dCell.bankTileId;
                nextGrid[r][c] = { ...tCell, userValue: dCell.userValue, bankTileId: donorBankId };
                nextGrid[sr][sc] = { ...dCell, userValue: null, bankTileId: null };
                const nextBank = prev.bank.map((t) =>
                  displacedBankId && t.id === displacedBankId ? { ...t, used: false } : t,
                );
                return { ...prev, grid: nextGrid, bank: nextBank };
              });
              setSelectedCell(null);
              setSelectedBankId(null);
              soundFx.score();
              return;
            }
          }
        }
      }
    }
  };

  const handleClearBoard = () => {
    if (status !== 'PLAYING') return;
    setPuzzle((prev) => ({
      ...prev,
      grid: prev.grid.map((row) =>
        row.map((cell) =>
          cell?.kind === 'input' ? { ...cell, userValue: null, bankTileId: null } : cell,
        ),
      ),
      bank: prev.bank.map((t) => ({ ...t, used: false })),
    }));
    setSelectedCell(null);
    setSelectedBankId(null);
    soundFx.move();
  };

  // Precompute cell validity highlight from participating completed equations
  const cellHighlightMap = useMemo(() => {
    const map = new Map<string, 'valid' | 'invalid'>();
    for (const eq of puzzle.equations) {
      const st = evalSummary.equationStatus[eq.id];
      if (st === 'valid' || st === 'invalid') {
        for (const [r, c] of eq.cells) {
          const k = `${r},${c}`;
          const prev = map.get(k);
          if (st === 'invalid' || prev !== 'invalid') {
            map.set(k, st);
          }
        }
      }
    }
    return map;
  }, [puzzle.equations, evalSummary.equationStatus]);

  return (
    <div className="w-full max-w-[760px] flex flex-col items-center gap-4 select-none">
      {/* Top Difficulty & Controls */}
      <div className="w-full flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-1 bg-[#FFFDF5] nb-border-2 p-1">
          {(['easy', 'medium', 'hard'] as CrossDifficulty[]).map((diff) => (
            <button
              key={diff}
              type="button"
              onClick={() => startNewPuzzle(diff)}
              className={`px-3 py-1.5 font-mono text-xs font-bold capitalize ${
                puzzle.difficulty === diff
                  ? 'bg-[#FFE14D] text-[#171717] border-2 border-[#171717]'
                  : 'text-neutral-700 hover:bg-white'
              }`}
            >
              {diff}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleHint}
            disabled={status !== 'PLAYING'}
            className="nb-btn bg-white px-3 py-1.5 text-xs font-bold flex items-center gap-1.5 disabled:opacity-40"
          >
            <Lightbulb className="w-3.5 h-3.5" /> Hint
          </button>
          <button
            type="button"
            onClick={handleClearBoard}
            disabled={status !== 'PLAYING'}
            className="nb-btn bg-white px-3 py-1.5 text-xs font-bold flex items-center gap-1.5 disabled:opacity-40"
          >
            <Delete className="w-3.5 h-3.5" /> Clear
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
                { difficulty: puzzle.difficulty, puzzle, elapsedSec, hintsUsed },
                evalSummary.validEqCount * 100,
                `${puzzle.difficulty} · ${evalSummary.validEqCount}/${puzzle.equations.length} eqs`,
              )
            }
            disabled={status === 'GAME_OVER'}
            className="nb-btn bg-[#B7F7A8] px-3 py-1.5 text-xs font-bold flex items-center gap-1.5 disabled:opacity-40"
          >
            <Save className="w-3.5 h-3.5" /> Save
          </button>
          <button
            type="button"
            onClick={() => startNewPuzzle(puzzle.difficulty)}
            className="nb-btn bg-[#FFE14D] px-3 py-1.5 text-xs font-bold flex items-center gap-1.5"
          >
            <RotateCcw className="w-3.5 h-3.5" /> New
          </button>
        </div>
      </div>

      {/* Metrics Strip */}
      <div className="w-full grid grid-cols-3 gap-3">
        <div className="nb-border bg-[#FFFDF5] px-3 py-2 text-center">
          <div className="font-mono text-[11px] font-bold text-neutral-600">EQUATIONS</div>
          <div className="font-display text-xl sm:text-2xl tabular-nums">
            {evalSummary.validEqCount} / {puzzle.equations.length}
          </div>
        </div>
        <div className="nb-border bg-[#FFE14D] px-3 py-2 text-center">
          <div className="font-mono text-[11px] font-bold text-[#171717]">TIME</div>
          <div className="font-display text-xl sm:text-2xl tabular-nums">{formatTime(elapsedSec)}</div>
        </div>
        <div className="nb-border bg-[#B7F7A8] px-3 py-2 text-center">
          <div className="font-mono text-[11px] font-bold text-[#171717]">TILES LEFT</div>
          <div className="font-display text-xl sm:text-2xl tabular-nums">
            {puzzle.bank.filter((t) => !t.used).length}
          </div>
        </div>
      </div>

      {/* Interlocking Cross Math Board */}
      <div className="relative w-full nb-border nb-shadow-lg bg-white p-2.5 sm:p-4 overflow-x-auto">
        <div
          className="mx-auto grid gap-1 sm:gap-1.5"
          style={{
            gridTemplateColumns: `repeat(${puzzle.cols}, minmax(26px, 1fr))`,
            maxWidth: `${puzzle.cols * 54}px`,
          }}
        >
          {puzzle.grid.map((row, r) =>
            row.map((cell, c) => {
              if (!cell) {
                return <div key={`${r}-${c}`} className="aspect-square" aria-hidden="true" />;
              }

              const eqState = cellHighlightMap.get(`${r},${c}`);

              if (cell.kind === 'op' || cell.kind === 'clue') {
                return (
                  <div
                    key={`${r}-${c}`}
                    className={`aspect-square border-2 border-[#171717] flex items-center justify-center font-display text-sm sm:text-lg ${
                      cell.kind === 'op'
                        ? 'bg-[#FFE14D] text-[#171717]'
                        : eqState === 'invalid'
                          ? 'bg-[#FF70A6] text-[#171717]'
                          : eqState === 'valid'
                            ? 'bg-[#B7F7A8] text-[#171717]'
                            : 'bg-[#FFF3B0] text-[#171717]'
                    }`}
                  >
                    {cell.kind === 'op' ? cell.symbol : cell.value}
                  </div>
                );
              }

              const isSel = selectedCell?.[0] === r && selectedCell?.[1] === c;
              const filled = cell.userValue !== null;
              const cellBg = isSel
                ? 'bg-[#6685FF] text-white ring-2 ring-[#171717]'
                : eqState === 'invalid'
                  ? 'bg-[#FF70A6] text-[#171717]'
                  : eqState === 'valid'
                    ? 'bg-[#B7F7A8] text-[#171717]'
                    : filled
                      ? 'bg-[#FFFDF5] text-[#171717]'
                      : 'bg-neutral-50 hover:bg-[#FFE14D]/40 text-[#171717]';

              return (
                <button
                  key={`${r}-${c}`}
                  type="button"
                  onClick={() => handleCellClick(r, c)}
                  aria-label={filled ? `Placed ${cell.userValue}, click to remove` : 'Empty number slot'}
                  className={`aspect-square border-2 border-[#171717] flex items-center justify-center font-display text-sm sm:text-lg cursor-pointer transition-colors ${cellBg}`}
                >
                  {filled ? cell.userValue : ''}
                </button>
              );
            }),
          )}
        </div>

        {/* Pause Curtain */}
        {status === 'PAUSED' && (
          <div className="absolute inset-0 bg-[#171717]/90 flex flex-col items-center justify-center p-6 text-center z-20">
            <h3 className="font-display text-3xl text-[#FFE14D] mb-4">PUZZLE PAUSED</h3>
            <button
              type="button"
              onClick={() => setStatus('PLAYING')}
              className="nb-btn bg-[#B7F7A8] px-6 py-2.5 text-sm font-bold flex items-center gap-2"
            >
              <Play className="w-4 h-4" /> Resume
            </button>
          </div>
        )}

        {/* Victory Curtain */}
        {status === 'GAME_OVER' && (
          <div className="absolute inset-0 bg-[#FFE14D]/95 flex flex-col items-center justify-center p-6 text-center z-20 border-[3px] border-[#171717]">
            <Trophy className="w-12 h-12 text-[#171717] mb-2" />
            <h3 className="font-display text-3xl text-[#171717]">CROSS MATH SOLVED</h3>
            <p className="font-mono text-sm font-bold text-[#171717] mt-2 mb-5">
              {puzzle.equations.length} equations · {formatTime(elapsedSec)} · {hintsUsed} hints
            </p>
            <button
              type="button"
              onClick={() => startNewPuzzle(puzzle.difficulty)}
              className="nb-btn bg-[#171717] text-[#FFE14D] px-6 py-2.5 text-sm font-bold flex items-center gap-2"
            >
              <RotateCcw className="w-4 h-4" /> Next Puzzle
            </button>
          </div>
        )}
      </div>

      {/* Number Bank Tray (matching green-on-mint style from reference in Neobrutalist finish) */}
      <div className="w-full nb-border bg-[#FFFDF5] p-3 sm:p-4">
        <div className="font-mono text-[11px] font-bold text-neutral-600 mb-2">
          NUMBER BANK — Select a blank square &amp; pick a tile (or pick a tile first)
        </div>
        <div className="flex flex-wrap justify-center gap-2">
          {puzzle.bank.map((tile) => {
            const isSel = selectedBankId === tile.id;
            return (
              <button
                key={tile.id}
                type="button"
                disabled={tile.used || status !== 'PLAYING'}
                onClick={() => handleBankTileClick(tile)}
                className={`min-w-[44px] h-[44px] px-2.5 font-display text-lg border-2 border-[#171717] transition-transform ${
                  tile.used
                    ? 'bg-neutral-200 text-neutral-400 opacity-45 cursor-default'
                    : isSel
                      ? 'bg-[#6685FF] text-white -translate-y-0.5 shadow-[3px_3px_0px_#171717] cursor-pointer'
                      : 'bg-[#B7F7A8] text-[#171717] shadow-[2px_2px_0px_#171717] hover:bg-[#FFE14D] cursor-pointer'
                }`}
              >
                {tile.value}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
