import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Lightbulb, Pause, Pencil, Play, RotateCcw, Save, Undo2 } from 'lucide-react';
import { useGameSdkBridge, type GameComponentProps, type GameLifecycleStatus } from '../sdk/ArcadeGameSDK';
import { soundFx } from '../sdk/soundFx';

export type Board9 = number[][];
type SudokuDifficulty = 'easy' | 'medium' | 'hard';

interface SudokuSnapshot {
  board: Board9;
  notes: number[][][];
}

export function isValidPlacement(board: Board9, r: number, c: number, num: number): boolean {
  for (let i = 0; i < 9; i++) {
    if (board[r][i] === num || board[i][c] === num) return false;
  }
  const br = Math.floor(r / 3) * 3;
  const bc = Math.floor(c / 3) * 3;
  for (let rr = 0; rr < 3; rr++) {
    for (let cc = 0; cc < 3; cc++) {
      if (board[br + rr][bc + cc] === num) return false;
    }
  }
  return true;
}

function getCandidates(board: Board9, r: number, c: number): number[] {
  const out: number[] = [];
  for (let n = 1; n <= 9; n++) {
    if (isValidPlacement(board, r, c, n)) out.push(n);
  }
  return out;
}

export function countSudokuSolutions(board: Board9, limit = 2): number {
  let bestCell: [number, number] | null = null;
  let bestCands: number[] = [];

  for (let r = 0; r < 9; r++) {
    for (let c = 0; c < 9; c++) {
      if (board[r][c] !== 0) continue;
      const cands = getCandidates(board, r, c);
      if (cands.length === 0) return 0;
      if (!bestCell || cands.length < bestCands.length) {
        bestCell = [r, c];
        bestCands = cands;
        if (cands.length === 1) break;
      }
    }
    if (bestCell && bestCands.length === 1) break;
  }

  if (!bestCell) return 1;

  let count = 0;
  const [r, c] = bestCell;
  for (const n of bestCands) {
    board[r][c] = n;
    count += countSudokuSolutions(board, limit - count);
    board[r][c] = 0;
    if (count >= limit) return count;
  }
  return count;
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function generateSudoku(removeTarget: number): { puzzle: Board9; solution: Board9 } {
  const board: Board9 = Array.from({ length: 9 }, () => Array(9).fill(0));
  const nums = [1, 2, 3, 4, 5, 6, 7, 8, 9];

  const fill = (pos = 0): boolean => {
    if (pos === 81) return true;
    const r = Math.floor(pos / 9);
    const c = pos % 9;
    for (const n of shuffle(nums)) {
      if (isValidPlacement(board, r, c, n)) {
        board[r][c] = n;
        if (fill(pos + 1)) return true;
        board[r][c] = 0;
      }
    }
    return false;
  };
  fill(0);

  const solution = board.map((row) => [...row]);
  const puzzle = board.map((row) => [...row]);
  const checkBoard = board.map((row) => [...row]);

  const indices = shuffle(Array.from({ length: 81 }, (_, i) => i));
  let removed = 0;

  for (const idx of indices) {
    if (removed >= removeTarget) break;
    const r = Math.floor(idx / 9);
    const c = idx % 9;
    const backup = puzzle[r][c];
    if (backup === 0) continue;

    puzzle[r][c] = 0;
    checkBoard[r][c] = 0;
    const solCount = countSudokuSolutions(checkBoard, 2);
    if (solCount === 1) {
      removed += 1;
    } else {
      puzzle[r][c] = backup;
      checkBoard[r][c] = backup;
    }
  }

  return { puzzle, solution };
}

function emptyNotes(): number[][][] {
  return Array.from({ length: 9 }, () => Array.from({ length: 9 }, () => []));
}

function cloneBoard(b: Board9): Board9 {
  return b.map((row) => [...row]);
}

function cloneNotes(n: number[][][]): number[][][] {
  return n.map((row) => row.map((cell) => [...cell]));
}

function removeTargetForDifficulty(diff: SudokuDifficulty): number {
  if (diff === 'easy') return 36;
  if (diff === 'medium') return 46;
  return 54;
}

export const SudokuMasterGame: React.FC<GameComponentProps> = ({
  metadata,
  savedState,
  onRegisterSdk,
  onScoreUpdate,
  onSaveSnapshot,
  onMatchFinish,
}) => {
  const [difficulty, setDifficulty] = useState<SudokuDifficulty>(() =>
    savedState?.difficulty === 'medium' || savedState?.difficulty === 'hard' ? savedState.difficulty : 'easy',
  );

  const [initialData, setInitialData] = useState<{
    given: Board9;
    board: Board9;
    solution: Board9;
    notes: number[][][];
  }>(() => {
    if (savedState && Array.isArray(savedState.board) && Array.isArray(savedState.solution) && Array.isArray(savedState.given)) {
      return {
        given: cloneBoard(savedState.given as Board9),
        board: cloneBoard(savedState.board as Board9),
        solution: cloneBoard(savedState.solution as Board9),
        notes: Array.isArray(savedState.notes) ? cloneNotes(savedState.notes as number[][][]) : emptyNotes(),
      };
    }
    const gen = generateSudoku(removeTargetForDifficulty('easy'));
    return {
      given: cloneBoard(gen.puzzle),
      board: cloneBoard(gen.puzzle),
      solution: gen.solution,
      notes: emptyNotes(),
    };
  });

  const [undoStack, setUndoStack] = useState<SudokuSnapshot[]>([]);
  const [selected, setSelected] = useState<[number, number] | null>(null);
  const [noteMode, setNoteMode] = useState(false);
  const [mistakes, setMistakes] = useState<number>(() => Number(savedState?.mistakes ?? 0));
  const [elapsed, setElapsed] = useState<number>(() => Number(savedState?.elapsed ?? 0));
  const [status, setStatus] = useState<GameLifecycleStatus>('PLAYING');
  const matchReportedRef = useRef(false);

  const newPuzzle = useCallback((diff: SudokuDifficulty = difficulty) => {
    setDifficulty(diff);
    const gen = generateSudoku(removeTargetForDifficulty(diff));
    setInitialData({
      given: cloneBoard(gen.puzzle),
      board: cloneBoard(gen.puzzle),
      solution: gen.solution,
      notes: emptyNotes(),
    });
    setUndoStack([]);
    setSelected(null);
    setMistakes(0);
    setElapsed(0);
    setStatus('PLAYING');
    matchReportedRef.current = false;
  }, [difficulty]);

  useGameSdkBridge({
    metadata,
    status,
    score: Math.max(0, 1000 - elapsed * 2 - mistakes * 40),
    onStart: () => newPuzzle(difficulty),
    onPause: () => {
      if (status !== 'GAME_OVER') setStatus('PAUSED');
    },
    onResume: () => {
      if (status !== 'GAME_OVER') setStatus('PLAYING');
    },
    onRegisterSdk,
  });

  useEffect(() => {
    if (status !== 'PLAYING') return;
    const t = setInterval(() => setElapsed((e) => e + 1), 1000);
    return () => clearInterval(t);
  }, [status]);

  const completedDigitCounts = useMemo(() => {
    const counts = Array(10).fill(0);
    for (let r = 0; r < 9; r++) {
      for (let c = 0; c < 9; c++) {
        const val = initialData.board[r][c];
        if (val >= 1 && val <= 9 && val === initialData.solution[r][c]) {
          counts[val] += 1;
        }
      }
    }
    return counts;
  }, [initialData.board, initialData.solution]);

  const enterNumber = useCallback(
    (num: number) => {
      if (!selected || status !== 'PLAYING') return;
      const [r, c] = selected;
      if (initialData.given[r][c] !== 0) return;

      if (noteMode && num !== 0) {
        if (initialData.board[r][c] !== 0) return;
        const snapshot: SudokuSnapshot = {
          board: cloneBoard(initialData.board),
          notes: cloneNotes(initialData.notes),
        };
        const nextNotes = cloneNotes(initialData.notes);
        const list = nextNotes[r][c];
        nextNotes[r][c] = list.includes(num) ? list.filter((n) => n !== num) : [...list, num].sort((a, b) => a - b);
        setUndoStack((prev) => [...prev.slice(-39), snapshot]);
        setInitialData((prev) => ({ ...prev, notes: nextNotes }));
        soundFx.move();
        return;
      }

      if (initialData.board[r][c] === num) return;

      const snapshot: SudokuSnapshot = {
        board: cloneBoard(initialData.board),
        notes: cloneNotes(initialData.notes),
      };
      const nextBoard = cloneBoard(initialData.board);
      nextBoard[r][c] = num;
      const nextNotes = cloneNotes(initialData.notes);
      nextNotes[r][c] = [];

      // Auto-clear matching candidate notes in peer row, column, and 3x3 box on valid number entry
      if (num !== 0 && num === initialData.solution[r][c]) {
        for (let i = 0; i < 9; i++) {
          nextNotes[r][i] = nextNotes[r][i].filter((n) => n !== num);
          nextNotes[i][c] = nextNotes[i][c].filter((n) => n !== num);
        }
        const br = Math.floor(r / 3) * 3;
        const bc = Math.floor(c / 3) * 3;
        for (let rr = 0; rr < 3; rr++) {
          for (let cc = 0; cc < 3; cc++) {
            nextNotes[br + rr][bc + cc] = nextNotes[br + rr][bc + cc].filter((n) => n !== num);
          }
        }
      }

      setUndoStack((prev) => [...prev.slice(-39), snapshot]);
      setInitialData((prev) => ({ ...prev, board: nextBoard, notes: nextNotes }));

      let nextMistakes = mistakes;
      if (num !== 0 && num !== initialData.solution[r][c]) {
        nextMistakes += 1;
        setMistakes(nextMistakes);
        soundFx.hit();
      } else {
        soundFx.move();
      }

      const solved = nextBoard.every((row, rr) =>
        row.every((val, cc) => val === initialData.solution[rr][cc]),
      );
      if (solved && !matchReportedRef.current) {
        matchReportedRef.current = true;
        const basePoints = difficulty === 'hard' ? 1400 : difficulty === 'medium' ? 1000 : 700;
        const finalScore = Math.max(200, basePoints - elapsed - nextMistakes * 35);
        setStatus('GAME_OVER');
        soundFx.win();
        onScoreUpdate(finalScore);
        onMatchFinish({
          score: finalScore,
          durationSec: Math.max(1, elapsed),
          won: true,
          mode: 'single',
        });
      }
    },
    [selected, status, initialData, noteMode, mistakes, difficulty, elapsed, onScoreUpdate, onMatchFinish],
  );

  const handleUndo = useCallback(() => {
    if (status !== 'PLAYING' || undoStack.length === 0) return;
    const prevSnapshot = undoStack[undoStack.length - 1];
    setUndoStack((prev) => prev.slice(0, -1));
    setInitialData((prev) => ({
      ...prev,
      board: prevSnapshot.board,
      notes: prevSnapshot.notes,
    }));
    soundFx.move();
  }, [status, undoStack]);

  const applyHint = useCallback(() => {
    if (status !== 'PLAYING') return;
    let target: [number, number] | null = null;
    if (selected && initialData.board[selected[0]][selected[1]] !== initialData.solution[selected[0]][selected[1]]) {
      target = selected;
    } else {
      const empties: [number, number][] = [];
      for (let r = 0; r < 9; r++) {
        for (let c = 0; c < 9; c++) {
          if (initialData.board[r][c] !== initialData.solution[r][c]) empties.push([r, c]);
        }
      }
      if (empties.length === 0) return;
      target = empties[Math.floor(Math.random() * empties.length)];
    }

    const [hr, hc] = target;
    const hintVal = initialData.solution[hr][hc];
    const snapshot: SudokuSnapshot = {
      board: cloneBoard(initialData.board),
      notes: cloneNotes(initialData.notes),
    };
    const nextBoard = cloneBoard(initialData.board);
    nextBoard[hr][hc] = hintVal;
    const nextNotes = cloneNotes(initialData.notes);
    nextNotes[hr][hc] = [];

    for (let i = 0; i < 9; i++) {
      nextNotes[hr][i] = nextNotes[hr][i].filter((n) => n !== hintVal);
      nextNotes[i][hc] = nextNotes[i][hc].filter((n) => n !== hintVal);
    }
    const br = Math.floor(hr / 3) * 3;
    const bc = Math.floor(hc / 3) * 3;
    for (let rr = 0; rr < 3; rr++) {
      for (let cc = 0; cc < 3; cc++) {
        nextNotes[br + rr][bc + cc] = nextNotes[br + rr][bc + cc].filter((n) => n !== hintVal);
      }
    }

    setUndoStack((prev) => [...prev.slice(-39), snapshot]);
    setInitialData((prev) => ({ ...prev, board: nextBoard, notes: nextNotes }));
    setSelected([hr, hc]);
    soundFx.score();

    const solved = nextBoard.every((row, rr) =>
      row.every((val, cc) => val === initialData.solution[rr][cc]),
    );
    if (solved && !matchReportedRef.current) {
      matchReportedRef.current = true;
      const basePoints = difficulty === 'hard' ? 1400 : difficulty === 'medium' ? 1000 : 700;
      const finalScore = Math.max(200, basePoints - elapsed - mistakes * 35);
      setStatus('GAME_OVER');
      soundFx.win();
      onScoreUpdate(finalScore);
      onMatchFinish({
        score: finalScore,
        durationSec: Math.max(1, elapsed),
        won: true,
        mode: 'single',
      });
    }
  }, [status, selected, initialData, difficulty, elapsed, mistakes, onScoreUpdate, onMatchFinish]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (status !== 'PLAYING') return;
      if (e.key >= '1' && e.key <= '9') {
        enterNumber(Number(e.key));
      } else if (e.key === 'Backspace' || e.key === 'Delete' || e.key === '0') {
        enterNumber(0);
      } else if (e.key === 'n' || e.key === 'N') {
        setNoteMode((v) => !v);
      } else if (e.key === 'z' || e.key === 'Z') {
        handleUndo();
      } else if (e.key.startsWith('Arrow')) {
        e.preventDefault();
        setSelected((prev) => {
          const [r, c] = prev ?? [4, 4];
          if (e.key === 'ArrowUp') return [(r + 8) % 9, c];
          if (e.key === 'ArrowDown') return [(r + 1) % 9, c];
          if (e.key === 'ArrowLeft') return [r, (c + 8) % 9];
          return [r, (c + 1) % 9];
        });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [status, enterNumber, handleUndo]);

  const selectedValue = selected ? initialData.board[selected[0]][selected[1]] : 0;

  return (
    <div className="w-full flex flex-col items-center gap-4">
      <div className="flex flex-wrap items-center justify-center gap-2">
        {(['easy', 'medium', 'hard'] as const).map((d) => (
          <button
            key={d}
            onClick={() => newPuzzle(d)}
            className={`nb-btn px-3 py-1.5 text-xs font-bold capitalize ${difficulty === d ? 'bg-[#B7F7A8]' : 'bg-white'}`}
          >
            {d}
          </button>
        ))}
        <span className="nb-border-2 bg-[#FFFDF5] px-3 py-1.5 font-mono text-xs font-bold tabular-nums">
          TIME: {Math.floor(elapsed / 60)}:{String(elapsed % 60).padStart(2, '0')}
        </span>
        <span
          className={`nb-border-2 px-3 py-1.5 font-mono text-xs font-bold tabular-nums ${
            mistakes > 0 ? 'bg-[#FF70A6]/40' : 'bg-[#FFFDF5]'
          }`}
        >
          MISTAKES: {mistakes}
        </span>
      </div>

      <div className="relative grid grid-cols-9 bg-[#171717] p-1.5 nb-border nb-shadow-lg">
        {initialData.board.map((row, r) =>
          row.map((val, c) => {
            const isGiven = initialData.given[r][c] !== 0;
            const isSelected = selected?.[0] === r && selected?.[1] === c;
            const isPeer =
              selected !== null &&
              !isSelected &&
              (selected[0] === r ||
                selected[1] === c ||
                (Math.floor(selected[0] / 3) === Math.floor(r / 3) &&
                  Math.floor(selected[1] / 3) === Math.floor(c / 3)));
            const isSameDigit = selectedValue !== 0 && val === selectedValue && !isSelected;
            const isError = val !== 0 && val !== initialData.solution[r][c];
            const borderRight = c === 2 || c === 5 ? 'border-r-[3px] border-r-[#171717]' : 'border-r border-r-neutral-300';
            const borderBottom = r === 2 || r === 5 ? 'border-b-[3px] border-b-[#171717]' : 'border-b border-b-neutral-300';

            let bgClass = isGiven ? 'bg-[#FFFDF5]' : 'bg-white';
            if (isPeer) bgClass = 'bg-[#E3E9FF]';
            if (isSameDigit) bgClass = 'bg-[#B7F7A8]';
            if (isSelected) bgClass = 'bg-[#FFE14D]';
            if (isError) bgClass = 'bg-[#FF70A6]/65';

            const textClass = isError
              ? 'text-red-900 font-bold'
              : isGiven
                ? 'text-[#171717] font-bold'
                : 'text-[#3955D9] font-bold';

            return (
              <button
                key={`${r}-${c}`}
                onClick={() => setSelected([r, c])}
                aria-label={`Row ${r + 1} Column ${c + 1}${val > 0 ? ` value ${val}` : ''}`}
                className={`w-9 h-9 sm:w-12 sm:h-12 md:w-14 md:h-14 lg:w-[60px] lg:h-[60px] flex items-center justify-center font-mono text-base sm:text-xl md:text-2xl transition-colors ${borderRight} ${borderBottom} ${bgClass} ${textClass}`}
              >
                {val > 0 ? (
                  val
                ) : initialData.notes[r][c].length > 0 ? (
                  <div className="grid grid-cols-3 grid-rows-3 w-full h-full p-0.5 text-[8px] sm:text-[10px] md:text-[11px] leading-none font-mono">
                    {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((cand) => {
                      const hasCand = initialData.notes[r][c].includes(cand);
                      return (
                        <span
                          key={cand}
                          className={`flex items-center justify-center ${
                            hasCand
                              ? selectedValue === cand
                                ? 'font-bold text-[#171717] bg-[#FFE14D]/70 rounded-xs'
                                : 'text-neutral-600'
                              : 'opacity-0'
                          }`}
                        >
                          {cand}
                        </span>
                      );
                    })}
                  </div>
                ) : (
                  ''
                )}
              </button>
            );
          }),
        )}

        {status === 'PAUSED' && (
          <div className="absolute inset-0 bg-[#171717]/95 flex flex-col items-center justify-center gap-3 z-10">
            <p className="font-display text-xl text-[#FFE14D]">PUZZLE PAUSED</p>
            <button
              onClick={() => setStatus('PLAYING')}
              className="nb-btn bg-[#B7F7A8] px-5 py-2 text-sm font-bold flex items-center gap-2"
            >
              <Play className="w-4 h-4" /> Resume
            </button>
          </div>
        )}
      </div>

      <div className="flex flex-wrap justify-center gap-1.5 md:gap-2 max-w-md md:max-w-2xl">
        {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => {
          const remaining = Math.max(0, 9 - completedDigitCounts[n]);
          const isComplete = remaining === 0;
          return (
            <button
              key={n}
              onClick={() => enterNumber(n)}
              disabled={isComplete || status !== 'PLAYING'}
              className={`nb-btn w-10 h-12 md:w-12 md:h-14 flex flex-col items-center justify-center font-mono leading-none transition-opacity ${
                isComplete ? 'bg-neutral-200 opacity-45' : selectedValue === n ? 'bg-[#B7F7A8]' : 'bg-white'
              }`}
            >
              <span className="font-bold text-base md:text-lg">{n}</span>
              <span className="text-[9px] md:text-[10px] text-neutral-500 mt-0.5">{remaining}</span>
            </button>
          );
        })}
        <button
          onClick={() => enterNumber(0)}
          disabled={status !== 'PLAYING'}
          className="nb-btn bg-[#FF70A6] px-3 md:px-4 h-12 md:h-14 font-mono text-xs md:text-sm font-bold disabled:opacity-45"
        >
          CLR
        </button>
      </div>

      <div className="flex flex-wrap justify-center gap-2">
        <button
          onClick={() => setNoteMode((v) => !v)}
          className={`nb-btn px-3 py-2 text-xs font-bold flex items-center gap-1.5 ${noteMode ? 'bg-[#6685FF] text-white' : 'bg-white'}`}
        >
          <Pencil className="w-3.5 h-3.5" /> Notes: {noteMode ? 'ON' : 'OFF'}
        </button>
        <button
          onClick={handleUndo}
          disabled={undoStack.length === 0 || status !== 'PLAYING'}
          className="nb-btn bg-white px-3 py-2 text-xs font-bold flex items-center gap-1.5 disabled:opacity-45"
        >
          <Undo2 className="w-3.5 h-3.5" /> Undo
        </button>
        <button
          onClick={() => setStatus((s) => (s === 'PAUSED' ? 'PLAYING' : 'PAUSED'))}
          disabled={status === 'GAME_OVER'}
          className="nb-btn bg-white px-3 py-2 text-xs font-bold flex items-center gap-1.5 disabled:opacity-45"
        >
          {status === 'PAUSED' ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
          {status === 'PAUSED' ? 'Resume' : 'Pause'}
        </button>
        <button
          onClick={applyHint}
          disabled={status !== 'PLAYING'}
          className="nb-btn bg-[#FFE14D] px-3 py-2 text-xs font-bold flex items-center gap-1.5 disabled:opacity-45"
        >
          <Lightbulb className="w-3.5 h-3.5" /> Hint
        </button>
        <button
          onClick={() =>
            onSaveSnapshot(
              { ...initialData, difficulty, mistakes, elapsed },
              Math.max(100, 800 - elapsed - mistakes * 35),
              `Sudoku (${difficulty}) · ${elapsed}s`,
            )
          }
          className="nb-btn bg-[#B7F7A8] px-3 py-2 text-xs font-bold flex items-center gap-1.5"
        >
          <Save className="w-3.5 h-3.5" /> Save
        </button>
        <button onClick={() => newPuzzle(difficulty)} className="nb-btn bg-white px-3 py-2 text-xs font-bold flex items-center gap-1.5">
          <RotateCcw className="w-3.5 h-3.5" /> New Puzzle
        </button>
      </div>

      {status === 'GAME_OVER' && (
        <div className="nb-card bg-[#B7F7A8] px-6 py-3 font-bold">
          Puzzle solved in {elapsed}s with {mistakes} mistake{mistakes === 1 ? '' : 's'}!
        </div>
      )}
    </div>
  );
};
