import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpDown,
  Delete,
  Lightbulb,
  Pause,
  Play,
  RotateCcw,
  Save,
  Trophy,
  Wifi,
} from 'lucide-react';
import {
  useGameSdkBridge,
  type GameComponentProps,
  type GameLifecycleStatus,
  type MultiplayerContextProps,
} from '../sdk/ArcadeGameSDK';
import { soundFx } from '../sdk/soundFx';
import type { CrossMathRaceState, RaceStanding } from '../multiplayer/roomEngine';
import { useLanRoom } from '../multiplayer/useLanRoom';
import { LanLobbyPanel } from '../components/LanLobbyPanel';
import { useArcadeStore } from '../store/useArcadeStore';
import {
  HARD_MAX_VALUE,
  checkEquation,
  evaluateCrossMathBoard,
  generateCrossMathPuzzle,
  type CrossBankTile,
  type CrossCell,
  type CrossDifficulty,
  type CrossEquation,
  type CrossMathPuzzle,
  type MathOp,
} from './crossMathEngine';

export { HARD_MAX_VALUE, checkEquation, evaluateCrossMathBoard, generateCrossMathPuzzle };
export type { CrossBankTile, CrossCell, CrossDifficulty, CrossEquation, CrossMathPuzzle, MathOp };

function formatTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function formatMs(ms: number | null): string {
  if (ms === null) return '--';
  const totalSec = (ms / 1000).toFixed(1);
  return `${totalSec}s`;
}

function formatRankLabel(rank: number | null, status: RaceStanding['status']): string {
  if (status === 'lost') return 'LOST';
  if (!rank) return 'SOLVING';
  if (rank === 1) return '1st';
  if (rank === 2) return '2nd';
  if (rank === 3) return '3rd';
  return `${rank}th`;
}

interface ActiveDragState {
  source: 'bank' | 'cell';
  tileId: string;
  value: number;
  fromCell?: [number, number];
  startX: number;
  startY: number;
  x: number;
  y: number;
  active: boolean;
}

interface CrossMathCoreProps extends GameComponentProps {
  onOpenLan?: () => void;
}

const CrossMathCore: React.FC<CrossMathCoreProps> = ({
  metadata,
  savedState,
  onRegisterSdk,
  onScoreUpdate,
  onSaveSnapshot,
  onMatchFinish,
  multiplayer,
  onOpenLan,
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

  const [dragState, setDragState] = useState<ActiveDragState | null>(null);
  const [dragHoverCell, setDragHoverCell] = useState<[number, number] | null>(null);
  const [dragHoverBank, setDragHoverBank] = useState(false);

  const wonRef = useRef(false);
  const raceStartRef = useRef<number | null>(null);
  const submittedRef = useRef(false);
  const dragRef = useRef<ActiveDragState | null>(null);
  const suppressClickRef = useRef(false);

  const remoteRace = multiplayer?.latestServerState as CrossMathRaceState | undefined;
  const myStanding = useMemo(
    () => remoteRace?.standings?.find((s) => s.playerId === multiplayer?.playerId),
    [remoteRace?.standings, multiplayer?.playerId],
  );

  // Sync shared identical starting puzzle whenever a new multiplayer race starts
  useEffect(() => {
    if (!multiplayer || !remoteRace?.puzzle) return;
    const seed = remoteRace.startedAt ?? -1;
    if (seed !== raceStartRef.current) {
      raceStartRef.current = seed;
      submittedRef.current = false;
      setPuzzle({
        ...remoteRace.puzzle,
        grid: remoteRace.puzzle.grid.map((row) => row.map((c) => (c ? { ...c } : null))),
        bank: remoteRace.puzzle.bank.map((t) => ({ ...t })),
      });
      setSelectedCell(null);
      setSelectedBankId(null);
      setElapsedSec(0);
      setHintsUsed(0);
      setStatus('PLAYING');
    }
  }, [multiplayer, remoteRace]);

  // Freeze board when player finished, lost, or whole race ended
  useEffect(() => {
    if (!multiplayer || !remoteRace) return;
    if (
      multiplayer.roomStatus === 'finished' ||
      myStanding?.status === 'finished' ||
      myStanding?.status === 'lost'
    ) {
      setStatus('GAME_OVER');
    }
  }, [multiplayer, remoteRace, myStanding?.status]);

  const evalSummary = useMemo(() => evaluateCrossMathBoard(puzzle), [puzzle]);

  const startNewPuzzle = useCallback(
    (diff: CrossDifficulty = puzzle.difficulty) => {
      if (multiplayer) return;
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
    [puzzle.difficulty, onScoreUpdate, multiplayer],
  );

  useGameSdkBridge({
    metadata,
    status,
    score: evalSummary.validEqCount * 100,
    onStart: () => startNewPuzzle(puzzle.difficulty),
    onPause: () => {
      if (!multiplayer) setStatus((s) => (s === 'PLAYING' ? 'PAUSED' : s));
    },
    onResume: () => {
      if (!multiplayer) setStatus((s) => (s === 'PAUSED' ? 'PLAYING' : s));
    },
    onRegisterSdk,
  });

  useEffect(() => {
    if (status !== 'PLAYING') return;
    const t = window.setInterval(() => {
      setElapsedSec((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(t);
  }, [status]);

  // Victory / auto-submit detection
  useEffect(() => {
    if (multiplayer) {
      if (
        evalSummary.allFilled &&
        evalSummary.allValid &&
        status === 'PLAYING' &&
        !submittedRef.current
      ) {
        submittedRef.current = true;
        const placements: { r: number; c: number; value: number }[] = [];
        for (let r = 0; r < puzzle.rows; r++) {
          for (let c = 0; c < puzzle.cols; c++) {
            const cell = puzzle.grid[r][c];
            if (cell?.kind === 'input' && cell.userValue !== null) {
              placements.push({ r, c, value: cell.userValue });
            }
          }
        }
        soundFx.win();
        multiplayer.sendAction({ type: 'cross_math_solve', placements });
      }
      return;
    }

    if (evalSummary.allValid && !wonRef.current) {
      wonRef.current = true;
      const base = puzzle.difficulty === 'easy' ? 700 : puzzle.difficulty === 'medium' ? 1200 : 1800;
      const finalScore = Math.max(200, base - elapsedSec * 2 - hintsUsed * 80);
      setStatus('GAME_OVER');
      onScoreUpdate(finalScore);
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
  }, [
    evalSummary,
    puzzle,
    elapsedSec,
    hintsUsed,
    onScoreUpdate,
    onMatchFinish,
    multiplayer,
    status,
  ]);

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

  const moveOrSwapCellValue = useCallback(
    (fromR: number, fromC: number, toR: number, toC: number) => {
      if (status !== 'PLAYING' || (fromR === toR && fromC === toC)) return;
      setPuzzle((prev) => {
        const fromCell = prev.grid[fromR]?.[fromC];
        const toCell = prev.grid[toR]?.[toC];
        if (
          !fromCell ||
          !toCell ||
          fromCell.kind !== 'input' ||
          toCell.kind !== 'input' ||
          fromCell.userValue === null
        ) {
          return prev;
        }
        const nextGrid = prev.grid.map((row) => row.map((item) => (item ? { ...item } : null)));
        nextGrid[toR][toC] = {
          ...toCell,
          userValue: fromCell.userValue,
          bankTileId: fromCell.bankTileId,
        };
        nextGrid[fromR][fromC] = {
          ...fromCell,
          userValue: toCell.userValue,
          bankTileId: toCell.bankTileId,
        };
        return { ...prev, grid: nextGrid };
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

  const sortBankSerially = useCallback(() => {
    setPuzzle((prev) => ({
      ...prev,
      bank: [...prev.bank].sort((a, b) => a.value - b.value || a.id.localeCompare(b.id)),
    }));
    soundFx.move();
  }, []);

  // Pointer-based Drag & Drop (supports mouse + mobile touch smoothly)
  const beginPointerDrag = (
    e: React.PointerEvent,
    payload: Omit<ActiveDragState, 'startX' | 'startY' | 'x' | 'y' | 'active'>,
  ) => {
    if (status !== 'PLAYING' || e.button > 0) return;
    const next: ActiveDragState = {
      ...payload,
      startX: e.clientX,
      startY: e.clientY,
      x: e.clientX,
      y: e.clientY,
      active: false,
    };
    dragRef.current = next;
    setDragState(next);
  };

  useEffect(() => {
    if (!dragState) return;

    const findDropTarget = (clientX: number, clientY: number) => {
      const el = document.elementFromPoint(clientX, clientY) as HTMLElement | null;
      const cellEl = el?.closest('[data-cross-cell]') as HTMLElement | null;
      if (cellEl) {
        const raw = cellEl.dataset.crossCell ?? '';
        const [rs, cs] = raw.split(',');
        const r = Number(rs);
        const c = Number(cs);
        if (Number.isInteger(r) && Number.isInteger(c)) {
          return { cell: [r, c] as [number, number], onBank: false };
        }
      }
      const bankEl = el?.closest('[data-cross-bank]') as HTMLElement | null;
      if (bankEl) {
        return { cell: null, onBank: true };
      }
      return { cell: null, onBank: false };
    };

    const onMove = (ev: PointerEvent) => {
      const cur = dragRef.current;
      if (!cur) return;
      const dist = Math.hypot(ev.clientX - cur.startX, ev.clientY - cur.startY);
      const isNowActive = cur.active || dist > 6;
      const updated: ActiveDragState = {
        ...cur,
        x: ev.clientX,
        y: ev.clientY,
        active: isNowActive,
      };
      dragRef.current = updated;
      setDragState(updated);

      if (isNowActive) {
        suppressClickRef.current = true;
        const target = findDropTarget(ev.clientX, ev.clientY);
        setDragHoverCell(target.cell);
        setDragHoverBank(target.onBank && cur.source === 'cell');
      }
    };

    const onEnd = (ev: PointerEvent) => {
      const cur = dragRef.current;
      dragRef.current = null;
      setDragState(null);
      setDragHoverCell(null);
      setDragHoverBank(false);

      if (cur?.active) {
        const target = findDropTarget(ev.clientX, ev.clientY);
        if (target.cell) {
          const [tr, tc] = target.cell;
          if (cur.source === 'bank') {
            placeTileIntoCell(cur.tileId, tr, tc);
          } else if (cur.source === 'cell' && cur.fromCell) {
            moveOrSwapCellValue(cur.fromCell[0], cur.fromCell[1], tr, tc);
          }
        } else if (target.onBank && cur.source === 'cell' && cur.fromCell) {
          clearCellValue(cur.fromCell[0], cur.fromCell[1]);
        }
        window.setTimeout(() => {
          suppressClickRef.current = false;
        }, 40);
      } else {
        suppressClickRef.current = false;
      }
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onEnd);
    window.addEventListener('pointercancel', onEnd);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onEnd);
      window.removeEventListener('pointercancel', onEnd);
    };
  }, [Boolean(dragState), placeTileIntoCell, moveOrSwapCellValue, clearCellValue]);

  const handleCellClick = (r: number, c: number) => {
    if (suppressClickRef.current || status !== 'PLAYING') return;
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
    if (suppressClickRef.current || status !== 'PLAYING' || tile.used) return;
    if (selectedCell) {
      placeTileIntoCell(tile.id, selectedCell[0], selectedCell[1]);
      return;
    }
    setSelectedBankId((prev) => (prev === tile.id ? null : tile.id));
  };

  const handleHint = () => {
    if (multiplayer || status !== 'PLAYING' || evalSummary.allValid) return;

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

  const sortedStandings = useMemo(() => {
    const list = [...(remoteRace?.standings ?? [])];
    return list.sort((a, b) => {
      if (a.rank !== null && b.rank !== null) return a.rank - b.rank;
      if (a.rank !== null) return -1;
      if (b.rank !== null) return 1;
      return 0;
    });
  }, [remoteRace?.standings]);

  const solvingRemaining = sortedStandings.filter((s) => s.status === 'solving').length;
  const numFontClass = puzzle.cols >= 11 ? 'text-[11px] sm:text-sm' : 'text-sm sm:text-lg';

  return (
    <div className="w-full max-w-[760px] flex flex-col items-center gap-4 select-none">
      {/* Top Controls */}
      <div className="w-full flex flex-wrap items-center justify-between gap-2.5">
        {!multiplayer ? (
          <div className="flex items-center gap-1 bg-[#FFFDF5] nb-border-2 p-1">
            {(['easy', 'medium', 'hard'] as CrossDifficulty[]).map((diff) => (
              <button
                key={diff}
                type="button"
                onClick={() => startNewPuzzle(diff)}
                className={`px-3 py-1.5 font-mono text-xs font-bold capitalize whitespace-nowrap ${
                  puzzle.difficulty === diff
                    ? 'bg-[#FFE14D] text-[#171717] border-2 border-[#171717]'
                    : 'text-neutral-700 hover:bg-white'
                }`}
              >
                {diff}
              </button>
            ))}
          </div>
        ) : (
          <div className="nb-border-2 bg-[#FFE14D] px-3 py-1.5 font-mono text-xs font-bold uppercase">
            {puzzle.difficulty} RACE · PRIVATE SOLVING (NO HINTS)
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2">
          {!multiplayer && onOpenLan && (
            <button
              type="button"
              onClick={onOpenLan}
              className="nb-btn bg-[#6685FF] text-white px-3 py-1.5 text-xs font-bold flex items-center gap-1.5 whitespace-nowrap"
            >
              <Wifi className="w-3.5 h-3.5" /> LAN Race
            </button>
          )}
          {!multiplayer && (
            <button
              type="button"
              onClick={handleHint}
              disabled={status !== 'PLAYING'}
              className="nb-btn bg-white px-3 py-1.5 text-xs font-bold flex items-center gap-1.5 disabled:opacity-40 whitespace-nowrap"
            >
              <Lightbulb className="w-3.5 h-3.5" /> Hint
            </button>
          )}
          <button
            type="button"
            onClick={handleClearBoard}
            disabled={status !== 'PLAYING'}
            className="nb-btn bg-white px-3 py-1.5 text-xs font-bold flex items-center gap-1.5 disabled:opacity-40 whitespace-nowrap"
          >
            <Delete className="w-3.5 h-3.5" /> Clear
          </button>
          {!multiplayer && (
            <>
              <button
                type="button"
                onClick={() => setStatus((s) => (s === 'PAUSED' ? 'PLAYING' : s === 'PLAYING' ? 'PAUSED' : s))}
                disabled={status === 'GAME_OVER'}
                className="nb-btn bg-white px-3 py-1.5 text-xs font-bold flex items-center gap-1.5 disabled:opacity-40 whitespace-nowrap"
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
                className="nb-btn bg-[#B7F7A8] px-3 py-1.5 text-xs font-bold flex items-center gap-1.5 disabled:opacity-40 whitespace-nowrap"
              >
                <Save className="w-3.5 h-3.5" /> Save
              </button>
              <button
                type="button"
                onClick={() => startNewPuzzle(puzzle.difficulty)}
                className="nb-btn bg-[#FFE14D] px-3 py-1.5 text-xs font-bold flex items-center gap-1.5 whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" /> New
              </button>
            </>
          )}
        </div>
      </div>

      {/* Online / LAN Race Standings Strip */}
      {multiplayer && sortedStandings.length > 0 && (
        <div className="w-full nb-border-2 bg-[#FFFDF5] p-3 space-y-2">
          <div className="flex items-center justify-between font-mono text-[11px] font-bold text-neutral-600">
            <span>RACE STANDINGS (BOARDS ARE PRIVATE)</span>
            <span>{solvingRemaining} STILL SOLVING</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {sortedStandings.map((st) => {
              const isMe = st.playerId === multiplayer.playerId;
              const pillBg =
                st.status === 'lost'
                  ? 'bg-[#FF70A6] text-[#171717]'
                  : st.rank === 1
                    ? 'bg-[#FFE14D] text-[#171717]'
                    : st.status === 'finished'
                      ? 'bg-[#B7F7A8] text-[#171717]'
                      : 'bg-white text-neutral-700';
              return (
                <div
                  key={st.playerId}
                  className={`nb-border-2 px-2.5 py-1 font-mono text-xs font-bold flex items-center gap-1.5 ${pillBg} ${
                    isMe ? 'ring-2 ring-[#6685FF]' : ''
                  }`}
                >
                  <span>{formatRankLabel(st.rank, st.status)}</span>
                  <span>·</span>
                  <span>{isMe ? `${st.name} (YOU)` : st.name}</span>
                  {st.status !== 'solving' && st.elapsedMs !== null && (
                    <span className="text-[10px] opacity-80">({formatMs(st.elapsedMs)})</span>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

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
      <div className="relative w-full nb-border nb-shadow-lg bg-white p-2 sm:p-4 overflow-x-auto">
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

              // Default / Clue numbers NEVER change color even after equations are solved or invalid
              if (cell.kind === 'op' || cell.kind === 'clue') {
                return (
                  <div
                    key={`${r}-${c}`}
                    className={`aspect-square border-2 border-[#171717] flex items-center justify-center font-display tabular-nums ${numFontClass} ${
                      cell.kind === 'op'
                        ? 'bg-[#FFE14D] text-[#171717]'
                        : 'bg-[#FFF3B0] text-[#171717]'
                    }`}
                  >
                    {cell.kind === 'op' ? cell.symbol : cell.value}
                  </div>
                );
              }

              const eqState = cellHighlightMap.get(`${r},${c}`);
              const isSel = selectedCell?.[0] === r && selectedCell?.[1] === c;
              const isDropTarget = dragHoverCell?.[0] === r && dragHoverCell?.[1] === c;
              const filled = cell.userValue !== null;
              const cellBg = isDropTarget
                ? 'bg-[#FFE14D] text-[#171717] ring-2 ring-[#6685FF]'
                : isSel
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
                  data-cross-cell={`${r},${c}`}
                  onPointerDown={(e) => {
                    if (filled && cell.bankTileId) {
                      beginPointerDrag(e, {
                        source: 'cell',
                        tileId: cell.bankTileId,
                        value: cell.userValue!,
                        fromCell: [r, c],
                      });
                    }
                  }}
                  onClick={() => handleCellClick(r, c)}
                  aria-label={filled ? `Placed ${cell.userValue}, drag to move or click to remove` : 'Empty number slot'}
                  className={`aspect-square border-2 border-[#171717] flex items-center justify-center font-display tabular-nums ${numFontClass} cursor-pointer transition-colors ${
                    filled ? 'touch-none' : ''
                  } ${cellBg}`}
                >
                  {filled ? cell.userValue : ''}
                </button>
              );
            }),
          )}
        </div>

        {/* Pause Curtain */}
        {!multiplayer && status === 'PAUSED' && (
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

        {/* Victory / Online Race Curtain */}
        {status === 'GAME_OVER' && (
          <div className="absolute inset-0 bg-[#FFE14D]/95 flex flex-col items-center justify-center p-5 sm:p-6 text-center z-20 border-[3px] border-[#171717] overflow-y-auto">
            {multiplayer ? (
              <>
                <Trophy className="w-11 h-11 text-[#171717] mb-2" />
                <h3 className="font-display text-2xl sm:text-3xl text-[#171717]">
                  {myStanding?.status === 'lost'
                    ? 'YOU LOST (LAST UNSOLVED)'
                    : myStanding?.rank === 1
                      ? '1ST PLACE — WINNER!'
                      : `${formatRankLabel(myStanding?.rank ?? null, myStanding?.status ?? 'finished')} PLACE!`}
                </h3>
                <p className="font-mono text-xs font-bold text-[#171717] mt-1 mb-3">
                  {multiplayer.roomStatus === 'finished'
                    ? 'Final Race Podium'
                    : `${solvingRemaining} player(s) still solving...`}
                </p>

                <div className="w-full max-w-sm space-y-1.5 mb-4 text-left">
                  {sortedStandings.map((st) => (
                    <div
                      key={st.playerId}
                      className={`nb-border-2 px-3 py-1.5 flex items-center justify-between font-mono text-xs font-bold ${
                        st.status === 'lost'
                          ? 'bg-[#FF70A6]'
                          : st.rank === 1
                            ? 'bg-[#B7F7A8]'
                            : 'bg-white'
                      }`}
                    >
                      <span>
                        {formatRankLabel(st.rank, st.status)} · {st.name}
                        {st.playerId === multiplayer.playerId ? ' (YOU)' : ''}
                      </span>
                      <span>{st.status === 'solving' ? 'Solving...' : formatMs(st.elapsedMs)}</span>
                    </div>
                  ))}
                </div>

                {multiplayer.roomStatus === 'finished' &&
                  (multiplayer.isHost ? (
                    <button
                      type="button"
                      onClick={() => multiplayer.onRematchRequest?.()}
                      className="nb-btn bg-[#171717] text-[#FFE14D] px-6 py-2.5 text-sm font-bold flex items-center gap-2"
                    >
                      <RotateCcw className="w-4 h-4" /> New Race (Same Room)
                    </button>
                  ) : (
                    <div className="font-mono text-xs font-bold text-[#171717]">
                      Waiting for Host to start another race...
                    </div>
                  ))}
              </>
            ) : (
              <>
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
              </>
            )}
          </div>
        )}
      </div>

      {/* Number Bank Tray */}
      <div
        data-cross-bank="true"
        className={`w-full nb-border p-3 sm:p-4 transition-colors ${
          dragHoverBank ? 'bg-[#FFE14D]/40 ring-2 ring-[#6685FF]' : 'bg-[#FFFDF5]'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
          <div className="font-mono text-[11px] font-bold text-neutral-600">
            NUMBER BANK — Tap or Drag &amp; Drop tiles into squares
          </div>
          <button
            type="button"
            onClick={sortBankSerially}
            className="nb-btn bg-[#FFE14D] px-2.5 py-1 text-[11px] font-bold flex items-center gap-1 whitespace-nowrap shrink-0"
          >
            <ArrowUpDown className="w-3 h-3" /> Sort Serial
          </button>
        </div>
        <div className="flex flex-wrap justify-center gap-2">
          {puzzle.bank.map((tile) => {
            const isSel = selectedBankId === tile.id;
            const isBeingDragged = dragState?.active && dragState.tileId === tile.id;
            return (
              <button
                key={tile.id}
                type="button"
                disabled={tile.used || status !== 'PLAYING'}
                onPointerDown={(e) => {
                  if (!tile.used) {
                    beginPointerDrag(e, {
                      source: 'bank',
                      tileId: tile.id,
                      value: tile.value,
                    });
                  }
                }}
                onClick={() => handleBankTileClick(tile)}
                className={`min-w-[44px] h-[44px] px-2.5 font-display text-lg tabular-nums border-2 border-[#171717] transition-transform ${
                  !tile.used ? 'touch-none' : ''
                } ${
                  tile.used
                    ? 'bg-neutral-200 text-neutral-400 opacity-45 cursor-default'
                    : isBeingDragged
                      ? 'bg-[#FFE14D] opacity-50 scale-95 cursor-grabbing'
                      : isSel
                        ? 'bg-[#6685FF] text-white -translate-y-0.5 shadow-[3px_3px_0px_#171717] cursor-pointer'
                        : 'bg-[#B7F7A8] text-[#171717] shadow-[2px_2px_0px_#171717] hover:bg-[#FFE14D] cursor-grab'
                }`}
              >
                {tile.value}
              </button>
            );
          })}
        </div>
      </div>

      {/* Floating Drag Ghost */}
      {dragState?.active && (
        <div
          className="fixed z-50 pointer-events-none min-w-[46px] h-[46px] px-2 border-[3px] border-[#171717] bg-[#FFE14D] text-[#171717] flex items-center justify-center font-display text-lg tabular-nums shadow-[4px_4px_0_#171717] -translate-x-1/2 -translate-y-1/2"
          style={{ left: dragState.x, top: dragState.y }}
        >
          {dragState.value}
        </div>
      )}
    </div>
  );
};

export const CrossMathGame: React.FC<GameComponentProps> = (props) => {
  const ownerId = useArcadeStore((s) => s.getOwnerId());
  const username = useArcadeStore((s) => s.username);
  const [lanOpen, setLanOpen] = useState(false);

  const lan = useLanRoom(ownerId, username || 'Player', 'cross-math');

  // If already rendered inside an Online or Private Room context, render directly
  if (props.multiplayer) {
    return <CrossMathCore {...props} />;
  }

  // Standalone LAN Race Mode
  if (lanOpen) {
    const rRoom = lan.raceRoom;
    const isPlayingRace = rRoom && (rRoom.status === 'active' || rRoom.status === 'finished');
    if (isPlayingRace && rRoom) {
      const me = rRoom.players.find((p) => p.playerId === ownerId);
      const opponent = rRoom.players.find((p) => p.playerId !== ownerId);
      const lanMpContext: MultiplayerContextProps = {
        roomCode: rRoom.code,
        playerRole: me?.role ?? 'guest',
        playerId: ownerId,
        isHost: lan.isHost,
        opponentName: opponent?.name ?? 'LAN Rivals',
        players: rRoom.players,
        roomStatus: rRoom.status,
        sendAction: lan.sendAction,
        latestServerState: rRoom.state as unknown as Record<string, unknown>,
        connected: lan.connected,
        onRematchRequest: lan.playAgain,
      };
      return (
        <div className="w-full max-w-[760px] space-y-4">
          <div className="nb-border-2 bg-[#FFE14D] px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 font-mono text-xs font-bold">
            <span>
              LAN RACE · ROOM {rRoom.code} · {rRoom.players.length} PLAYERS
            </span>
            <button
              type="button"
              onClick={() => {
                lan.leaveRoom();
                setLanOpen(false);
              }}
              className="nb-btn bg-white px-2.5 py-1 text-[11px] font-bold"
            >
              Exit LAN Race
            </button>
          </div>
          <CrossMathCore
            {...props}
            multiplayer={lanMpContext}
          />
        </div>
      );
    }

    return (
      <div className="w-full max-w-[760px]">
        <LanLobbyPanel
          lan={lan}
          myPlayerId={ownerId}
          fixedGameId="cross-math"
          onBack={() => {
            lan.leaveRoom();
            setLanOpen(false);
          }}
        />
      </div>
    );
  }

  return <CrossMathCore {...props} onOpenLan={() => setLanOpen(true)} />;
};
