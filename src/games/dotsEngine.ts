export type DotsPlayer = 1 | 2;
export type BoxGridSize = 4 | 5 | 6;
export type EdgeOrientation = 'h' | 'v';

export interface DotsMove {
  orientation: EdgeOrientation;
  r: number;
  c: number;
}

export interface DotsState {
  size: BoxGridSize;
  hEdges: (DotsPlayer | 0)[][];
  vEdges: (DotsPlayer | 0)[][];
  boxes: (DotsPlayer | 0)[][];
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

export function cloneDotsState(s: DotsState): DotsState {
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

  if (!Number.isInteger(r) || !Number.isInteger(c)) return null;

  if (orientation === 'h') {
    if (r < 0 || r > size || c < 0 || c >= size || state.hEdges[r][c] !== 0) return null;
  } else if (orientation === 'v') {
    if (r < 0 || r >= size || c < 0 || c > size || state.vEdges[r][c] !== 0) return null;
  } else {
    return null;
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

  const scoringMoves = moves.filter((m) =>
    adjacentBoxes(m).some(([br, bc]) => countBoxSides(state, br, bc) === 3),
  );
  if (scoringMoves.length > 0) {
    return scoringMoves[Math.floor(Math.random() * scoringMoves.length)];
  }

  const safeMoves = moves.filter((m) =>
    adjacentBoxes(m).every(([br, bc]) => countBoxSides(state, br, bc) < 2),
  );
  if (safeMoves.length > 0) {
    return safeMoves[Math.floor(Math.random() * safeMoves.length)];
  }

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
