import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Bot, RotateCcw, Save, Trophy, Undo2, Users } from 'lucide-react';
import { useGameSdkBridge, type GameComponentProps, type GameLifecycleStatus } from '../sdk/ArcadeGameSDK';
import { soundFx } from '../sdk/soundFx';

export type DotsPlayer = 1 | 2;
export type BoxGridSize = 4 | 5 | 6;
export type EdgeOrientation = 'h' | 'v';

export interface DotsMove {
  orientation: EdgeOrientation;
  r: number;
  c: number;
}

export interface DotsState {
  size: BoxGridSize; // number of boxes per row/col; dots = size + 1
  hEdges: (DotsPlayer | 0)[][]; // [size + 1][size]
  vEdges: (DotsPlayer | 0)[][]; // [size][size + 1]
  boxes: (DotsPlayer | 0)[][]; // [size][size]
  turn: DotsPlayer;
  lastMove: DotsMove | null;
}

export function createEmptyDotsState(size: BoxGridSize): DotsState {
  return {
    size,
    hEdges: Array.from({ length: size + 1 }, () => Array<DotsPlayer | 0>(size).fill(0)),
    vEdges: Array.from({ length: size }, () => Array<DotsPlayer | 0>(size + 1).fill(0)),
    boxes: Array.from({ length: size }, () => Array<DotsPlayer | 0>(size).fill(0)),
    turn: 1,
    lastMove: null,
  };
}

function cloneDotsState(s: DotsState): DotsState {
  return {
    size: s.size,
    hEdges: s.hEdges.map((row) => [...row]),
    vEdges: s.vEdges.map((row) => [...row]),
    boxes: s.boxes.map((row) => [...row]),
    turn: s.turn,
    lastMove: s.lastMove ? { ...s.lastMove } : null,
  };
}

export function countBoxSides(s: DotsState, r: number, c: number): number {
  let count = 0;
  if (s.hEdges[r][c] !== 0) count++;
  if (s.hEdges[r + 1][c] !== 0) count++;
  if (s.vEdges[r][c] !== 0) count++;
  if (s.vEdges[r][c + 1] !== 0) count++;
  return count;
}

export function applyDotsMove(
  state: DotsState,
  move: DotsMove,
): { next: DotsState; captured: number } | null {
  const { orientation, r, c } = move;
  const { size } = state;

  if (orientation === 'h') {
    if (r < 0 || r > size || c < 0 || c >= size || state.hEdges[r][c] !== 0) return null;
  } else {
    if (r < 0 || r >= size || c < 0 || c > size || state.vEdges[r][c] !== 0) return null;
  }

  const next = cloneDotsState(state);
  const player = state.turn;
  if (orientation === 'h') next.hEdges[r][c] = player;
  else next.vEdges[r][c] = player;
  next.lastMove = { orientation, r, c };

  let captured = 0;
  const checkAndClaim = (br: number, bc: number) => {
    if (br >= 0 && br < size && bc >= 0 && bc < size && next.boxes[br][bc] === 0) {
      if (countBoxSides(next, br, bc) === 4) {
        next.boxes[br][bc] = player;
        captured++;
      }
    }
  };

  if (orientation === 'h') {
    checkAndClaim(r - 1, c);
    checkAndClaim(r, c);
  } else {
    checkAndClaim(r, c - 1);
    checkAndClaim(r, c);
  }

  next.turn = captured > 0 ? player : player === 1 ? 2 : 1;
  return { next, captured };
}

export function getAllAvailableMoves(state: DotsState): DotsMove[] {
  const moves: DotsMove[] = [];
  for (let r = 0; r <= state.size; r++) {
    for (let c = 0; c < state.size; c++) {
      if (state.hEdges[r][c] === 0) moves.push({ orientation: 'h', r, c });
    }
  }
  for (let r = 0; r < state.size; r++) {
    for (let c = 0; c <= state.size; c++) {
      if (state.vEdges[r][c] === 0) moves.push({ orientation: 'v', r, c });
    }
  }
  return moves;
}

export function pickSmartDotsMove(state: DotsState): DotsMove | null {
  const moves = getAllAvailableMoves(state);
  if (moves.length === 0) return null;

  const adjacentBoxes = (m: DotsMove): [number, number][] => {
    const out: [number, number][] = [];
    if (m.orientation === 'h') {
      if (m.r > 0) out.push([m.r - 1, m.c]);
      if (m.r < state.size) out.push([m.r, m.c]);
    } else {
      if (m.c > 0) out.push([m.r, m.c - 1]);
      if (m.c < state.size) out.push([m.r, m.c]);
    }
    return out;
  };

  // 1. Capture any 3-sided box immediately
  const scoringMoves = moves.filter((m) =>
    adjacentBoxes(m).some(([br, bc]) => countBoxSides(state, br, bc) === 3),
  );
  if (scoringMoves.length > 0) {
    return scoringMoves[Math.floor(Math.random() * scoringMoves.length)];
  }

  // 2. Safe moves (do not leave any adjacent box with 3 sides)
  const safeMoves = moves.filter((m) =>
    adjacentBoxes(m).every(([br, bc]) => countBoxSides(state, br, bc) < 2),
  );
  if (safeMoves.length > 0) {
    return safeMoves[Math.floor(Math.random() * safeMoves.length)];
  }

  // 3. Forced giveaway: pick move opening fewest boxes (prefer edge touching 1 box or 0 double-giveaways)
  let best = moves[0];
  let bestPenalty = Infinity;
  for (const m of moves) {
    const adj = adjacentBoxes(m);
    const twoCount = adj.filter(([br, bc]) => countBoxSides(state, br, bc) === 2).length;
    if (twoCount < bestPenalty) {
      bestPenalty = twoCount;
      best = m;
    }
  }
  return best;
}

export function countPlayerScores(state: DotsState): { p1: number; p2: number; total: number } {
  let p1 = 0;
  let p2 = 0;
  for (let r = 0; r < state.size; r++) {
    for (let c = 0; c < state.size; c++) {
      if (state.boxes[r][c] === 1) p1++;
      else if (state.boxes[r][c] === 2) p2++;
    }
  }
  return { p1, p2, total: state.size * state.size };
}

export const DotsAndBoxesGame: React.FC<GameComponentProps> = ({
  metadata,
  savedState,
  onRegisterSdk,
  onScoreUpdate,
  onSaveSnapshot,
  onMatchFinish,
}) => {
  const initialSize: BoxGridSize =
    savedState?.size === 4 || savedState?.size === 5 || savedState?.size === 6
      ? (savedState.size as BoxGridSize)
      : 5;

  const [vsAi, setVsAi] = useState<boolean>(() =>
    typeof savedState?.vsAi === 'boolean' ? savedState.vsAi : true,
  );
  const [game, setGame] = useState<DotsState>(() =>
    savedState?.game && typeof savedState.game === 'object'
      ? (savedState.game as DotsState)
      : createEmptyDotsState(initialSize),
  );
  const [history, setHistory] = useState<DotsState[]>([]);
  const [hovered, setHovered] = useState<DotsMove | null>(null);
  const [status, setStatus] = useState<GameLifecycleStatus>('PLAYING');
  const [bonusBanner, setBonusBanner] = useState<string | null>(null);

  const startTimeRef = useRef(Date.now());
  const finishedRef = useRef(false);

  const scores = useMemo(() => countPlayerScores(game), [game]);
  const isFinished = scores.p1 + scores.p2 === scores.total;

  const startNewGame = useCallback(
    (nextSize: BoxGridSize = game.size, nextVsAi: boolean = vsAi) => {
      setVsAi(nextVsAi);
      setGame(createEmptyDotsState(nextSize));
      setHistory([]);
      setHovered(null);
      setBonusBanner(null);
      setStatus('PLAYING');
      finishedRef.current = false;
      startTimeRef.current = Date.now();
      onScoreUpdate(0);
      soundFx.move();
    },
    [game.size, vsAi, onScoreUpdate],
  );

  useGameSdkBridge({
    metadata,
    status,
    score: scores.p1 * 100,
    onStart: () => startNewGame(game.size, vsAi),
    onPause: () => setStatus((s) => (s === 'PLAYING' ? 'PAUSED' : s)),
    onResume: () => setStatus((s) => (s === 'PAUSED' ? 'PLAYING' : s)),
    onRegisterSdk,
  });

  // Handle game completion cleanly
  useEffect(() => {
    if (isFinished && !finishedRef.current) {
      finishedRef.current = true;
      setStatus('GAME_OVER');
      const p1Won = scores.p1 > scores.p2;
      const finalScore = scores.p1 * 100 + (p1Won ? 250 : 50);
      onScoreUpdate(finalScore);
      if (p1Won) soundFx.win();
      else soundFx.gameOver();
      onMatchFinish({
        score: finalScore,
        durationSec: Math.max(5, Math.round((Date.now() - startTimeRef.current) / 1000)),
        won: p1Won,
        mode: vsAi ? 'single' : 'local-2p',
      });
    }
  }, [isFinished, scores, vsAi, onScoreUpdate, onMatchFinish]);

  const handlePlaceEdge = useCallback(
    (move: DotsMove) => {
      if (status !== 'PLAYING' || isFinished) return;
      if (vsAi && game.turn === 2) return;

      const applied = applyDotsMove(game, move);
      if (!applied) return;

      setHistory((prev) => [...prev.slice(-39), cloneDotsState(game)]);
      setGame(applied.next);
      setHovered(null);

      const nextScores = countPlayerScores(applied.next);
      onScoreUpdate(nextScores.p1 * 100);

      if (applied.captured > 0) {
        soundFx.score();
        setBonusBanner(
          `P${game.turn} captured ${applied.captured} box${applied.captured > 1 ? 'es' : ''}! Bonus turn`,
        );
      } else {
        soundFx.move();
        setBonusBanner(null);
      }
    },
    [game, status, isFinished, vsAi, onScoreUpdate],
  );

  // AI turn loop
  useEffect(() => {
    if (!vsAi || game.turn !== 2 || status !== 'PLAYING' || isFinished) return;
    const timer = window.setTimeout(() => {
      const aiMove = pickSmartDotsMove(game);
      if (!aiMove) return;
      const applied = applyDotsMove(game, aiMove);
      if (!applied) return;
      setGame(applied.next);
      if (applied.captured > 0) {
        soundFx.hit();
        setBonusBanner(`AI captured ${applied.captured} box${applied.captured > 1 ? 'es' : ''}!`);
      } else {
        soundFx.move();
        setBonusBanner(null);
      }
    }, 340);
    return () => window.clearTimeout(timer);
  }, [vsAi, game, status, isFinished]);

  const handleUndo = () => {
    if (history.length === 0 || status !== 'PLAYING' || isFinished) return;
    const prev = history[history.length - 1];
    setHistory((h) => h.slice(0, -1));
    setGame(prev);
    setBonusBanner(null);
    soundFx.move();
  };

  // SVG layout math
  const pad = 28;
  const cell = 72;
  const svgDim = pad * 2 + game.size * cell;

  const isSameMove = (a: DotsMove | null, b: DotsMove) =>
    a !== null && a.orientation === b.orientation && a.r === b.r && a.c === b.c;

  const p1Color = '#6685FF';
  const p2Color = '#FF70A6';

  return (
    <div className="w-full max-w-[740px] flex flex-col items-center gap-4 select-none">
      {/* Mode & Grid Controls */}
      <div className="w-full flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 bg-[#FFFDF5] nb-border-2 p-1">
            <button
              type="button"
              onClick={() => startNewGame(game.size, true)}
              className={`px-3 py-1.5 font-mono text-xs font-bold flex items-center gap-1.5 ${
                vsAi ? 'bg-[#FFE14D] text-[#171717] border-2 border-[#171717]' : 'text-neutral-700 hover:bg-white'
              }`}
            >
              <Bot className="w-3.5 h-3.5" /> vs AI
            </button>
            <button
              type="button"
              onClick={() => startNewGame(game.size, false)}
              className={`px-3 py-1.5 font-mono text-xs font-bold flex items-center gap-1.5 ${
                !vsAi ? 'bg-[#FFE14D] text-[#171717] border-2 border-[#171717]' : 'text-neutral-700 hover:bg-white'
              }`}
            >
              <Users className="w-3.5 h-3.5" /> 2 Players
            </button>
          </div>

          <div className="flex items-center gap-1 bg-[#FFFDF5] nb-border-2 p-1">
            {([4, 5, 6] as BoxGridSize[]).map((sz) => (
              <button
                key={sz}
                type="button"
                onClick={() => startNewGame(sz, vsAi)}
                className={`px-2.5 py-1.5 font-mono text-xs font-bold ${
                  game.size === sz
                    ? 'bg-[#B7F7A8] text-[#171717] border-2 border-[#171717]'
                    : 'text-neutral-700 hover:bg-white'
                }`}
              >
                {sz}×{sz}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleUndo}
            disabled={history.length === 0 || isFinished}
            className="nb-btn bg-white px-3 py-1.5 text-xs font-bold flex items-center gap-1.5 disabled:opacity-40"
          >
            <Undo2 className="w-3.5 h-3.5" /> Undo
          </button>
          <button
            type="button"
            onClick={() =>
              onSaveSnapshot(
                { size: game.size, vsAi, game },
                scores.p1 * 100,
                `${game.size}×${game.size} · ${scores.p1}-${scores.p2}`,
              )
            }
            disabled={isFinished}
            className="nb-btn bg-[#B7F7A8] px-3 py-1.5 text-xs font-bold flex items-center gap-1.5 disabled:opacity-40"
          >
            <Save className="w-3.5 h-3.5" /> Save
          </button>
          <button
            type="button"
            onClick={() => startNewGame(game.size, vsAi)}
            className="nb-btn bg-[#FFE14D] px-3 py-1.5 text-xs font-bold flex items-center gap-1.5"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Reset
          </button>
        </div>
      </div>

      {/* Score & Turn Cards */}
      <div className="w-full grid grid-cols-3 gap-3">
        <div
          className={`nb-border px-3 py-2.5 flex items-center justify-between transition-transform ${
            game.turn === 1 && !isFinished ? 'bg-[#6685FF] text-white -translate-y-0.5 shadow-[4px_4px_0px_#171717]' : 'bg-white'
          }`}
        >
          <span className="font-mono text-xs font-bold">{vsAi ? 'YOU (P1)' : 'PLAYER 1'}</span>
          <span className="font-display text-2xl tabular-nums">{scores.p1}</span>
        </div>

        <div className="nb-border bg-[#FFFDF5] px-3 py-2.5 text-center flex flex-col justify-center">
          <div className="font-mono text-[10px] font-bold text-neutral-600">
            {isFinished ? 'MATCH COMPLETE' : 'ACTIVE TURN'}
          </div>
          <div className="font-display text-sm sm:text-base">
            {isFinished
              ? scores.p1 === scores.p2
                ? 'TIE GAME'
                : scores.p1 > scores.p2
                  ? 'P1 WINS'
                  : vsAi
                    ? 'AI WINS'
                    : 'P2 WINS'
              : game.turn === 1
                ? 'PLAYER 1'
                : vsAi
                  ? 'AI THINKING...'
                  : 'PLAYER 2'}
          </div>
        </div>

        <div
          className={`nb-border px-3 py-2.5 flex items-center justify-between transition-transform ${
            game.turn === 2 && !isFinished ? 'bg-[#FF70A6] text-[#171717] -translate-y-0.5 shadow-[4px_4px_0px_#171717]' : 'bg-white'
          }`}
        >
          <span className="font-mono text-xs font-bold">{vsAi ? 'ARCADE AI' : 'PLAYER 2'}</span>
          <span className="font-display text-2xl tabular-nums">{scores.p2}</span>
        </div>
      </div>

      {bonusBanner && (
        <div className="font-mono text-xs font-bold bg-[#FFE14D] nb-border-2 px-3 py-1">
          {bonusBanner}
        </div>
      )}

      {/* Interactive Neobrutalist SVG Grid */}
      <div className="relative w-full max-w-[520px] aspect-square nb-border nb-shadow-lg bg-[#FFFDF5] p-2 sm:p-3">
        <svg viewBox={`0 0 ${svgDim} ${svgDim}`} className="w-full h-full touch-manipulation">
          {/* Subtle alternating checkerboard cells (matching reference) */}
          {Array.from({ length: game.size }).map((_, r) =>
            Array.from({ length: game.size }).map((__, c) => {
              const owner = game.boxes[r][c];
              const checker = (r + c) % 2 === 0 ? '#FFFFFF' : '#F3EFE0';
              const fill = owner === 1 ? p1Color : owner === 2 ? p2Color : checker;
              const x = pad + c * cell;
              const y = pad + r * cell;
              return (
                <g key={`box-${r}-${c}`}>
                  <rect
                    x={x}
                    y={y}
                    width={cell}
                    height={cell}
                    fill={fill}
                    fillOpacity={owner === 0 ? 1 : 0.9}
                  />
                  {owner !== 0 && (
                    <text
                      x={x + cell / 2}
                      y={y + cell / 2 + 7}
                      textAnchor="middle"
                      fontWeight="900"
                      fontSize="20"
                      fill={owner === 1 ? '#FFFFFF' : '#171717'}
                    >
                      {owner === 1 ? 'P1' : vsAi ? 'AI' : 'P2'}
                    </text>
                  )}
                </g>
              );
            }),
          )}

          {/* Horizontal Edges */}
          {game.hEdges.map((row, r) =>
            row.map((owner, c) => {
              const x1 = pad + c * cell;
              const y1 = pad + r * cell;
              const x2 = x1 + cell;
              const move: DotsMove = { orientation: 'h', r, c };
              const isHov = isSameMove(hovered, move);
              const isLast = isSameMove(game.lastMove, move);
              const color = owner === 1 ? p1Color : owner === 2 ? p2Color : game.turn === 1 ? p1Color : p2Color;

              return (
                <g
                  key={`h-${r}-${c}`}
                  onPointerEnter={() => owner === 0 && setHovered(move)}
                  onPointerLeave={() => setHovered(null)}
                  onClick={() => handlePlaceEdge(move)}
                  className={owner === 0 ? 'cursor-pointer' : 'cursor-default'}
                >
                  {/* Generous touch target */}
                  <line x1={x1} y1={y1} x2={x2} y2={y1} stroke="transparent" strokeWidth={28} />
                  {owner !== 0 ? (
                    <>
                      <line x1={x1} y1={y1} x2={x2} y2={y1} stroke="#171717" strokeWidth={13} strokeLinecap="round" />
                      <line x1={x1} y1={y1} x2={x2} y2={y1} stroke={color} strokeWidth={8} strokeLinecap="round" />
                      {isLast && (
                        <line
                          x1={x1 + 12}
                          y1={y1}
                          x2={x2 - 12}
                          y2={y1}
                          stroke="#FFE14D"
                          strokeWidth={3}
                          strokeLinecap="round"
                        />
                      )}
                    </>
                  ) : (
                    <line
                      x1={x1 + 8}
                      y1={y1}
                      x2={x2 - 8}
                      y2={y1}
                      stroke={isHov ? color : '#D6D2C4'}
                      strokeOpacity={isHov ? 0.75 : 0.65}
                      strokeWidth={isHov ? 8 : 3}
                      strokeDasharray={isHov ? undefined : '4 5'}
                      strokeLinecap="round"
                    />
                  )}
                </g>
              );
            }),
          )}

          {/* Vertical Edges */}
          {game.vEdges.map((row, r) =>
            row.map((owner, c) => {
              const x1 = pad + c * cell;
              const y1 = pad + r * cell;
              const y2 = y1 + cell;
              const move: DotsMove = { orientation: 'v', r, c };
              const isHov = isSameMove(hovered, move);
              const isLast = isSameMove(game.lastMove, move);
              const color = owner === 1 ? p1Color : owner === 2 ? p2Color : game.turn === 1 ? p1Color : p2Color;

              return (
                <g
                  key={`v-${r}-${c}`}
                  onPointerEnter={() => owner === 0 && setHovered(move)}
                  onPointerLeave={() => setHovered(null)}
                  onClick={() => handlePlaceEdge(move)}
                  className={owner === 0 ? 'cursor-pointer' : 'cursor-default'}
                >
                  <line x1={x1} y1={y1} x2={x1} y2={y2} stroke="transparent" strokeWidth={28} />
                  {owner !== 0 ? (
                    <>
                      <line x1={x1} y1={y1} x2={x1} y2={y2} stroke="#171717" strokeWidth={13} strokeLinecap="round" />
                      <line x1={x1} y1={y1} x2={x1} y2={y2} stroke={color} strokeWidth={8} strokeLinecap="round" />
                      {isLast && (
                        <line
                          x1={x1}
                          y1={y1 + 12}
                          x2={x1}
                          y2={y2 - 12}
                          stroke="#FFE14D"
                          strokeWidth={3}
                          strokeLinecap="round"
                        />
                      )}
                    </>
                  ) : (
                    <line
                      x1={x1}
                      y1={y1 + 8}
                      x2={x1}
                      y2={y2 - 8}
                      stroke={isHov ? color : '#D6D2C4'}
                      strokeOpacity={isHov ? 0.75 : 0.65}
                      strokeWidth={isHov ? 8 : 3}
                      strokeDasharray={isHov ? undefined : '4 5'}
                      strokeLinecap="round"
                    />
                  )}
                </g>
              );
            }),
          )}

          {/* Crisp Neobrutalist Peg Dots on top */}
          {Array.from({ length: game.size + 1 }).map((_, r) =>
            Array.from({ length: game.size + 1 }).map((__, c) => (
              <circle
                key={`dot-${r}-${c}`}
                cx={pad + c * cell}
                cy={pad + r * cell}
                r={8.5}
                fill="#404040"
                stroke="#171717"
                strokeWidth={3}
              />
            )),
          )}
        </svg>

        {/* Match End Overlay */}
        {isFinished && (
          <div className="absolute inset-0 bg-[#FFE14D]/94 flex flex-col items-center justify-center p-6 text-center z-10 border-[3px] border-[#171717]">
            <Trophy className="w-12 h-12 text-[#171717] mb-2" />
            <h3 className="font-display text-3xl text-[#171717]">
              {scores.p1 === scores.p2
                ? 'DRAW MATCH'
                : scores.p1 > scores.p2
                  ? 'PLAYER 1 WINS!'
                  : vsAi
                    ? 'ARCADE AI WINS'
                    : 'PLAYER 2 WINS!'}
            </h3>
            <p className="font-mono text-sm font-bold text-[#171717] mt-2 mb-5">
              Final Boxes: {scores.p1} — {scores.p2}
            </p>
            <button
              type="button"
              onClick={() => startNewGame(game.size, vsAi)}
              className="nb-btn bg-[#171717] text-[#FFE14D] px-6 py-2.5 text-sm font-bold flex items-center gap-2"
            >
              <RotateCcw className="w-4 h-4" /> Rematch
            </button>
          </div>
        )}
      </div>

      <p className="font-mono text-xs text-neutral-600 text-center">
        Click any edge between two dots. Closing the 4th side of a box claims it and grants another turn!
      </p>
    </div>
  );
};
