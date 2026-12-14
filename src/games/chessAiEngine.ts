import { Chess, type Move, type PieceSymbol } from 'chess.js';

export type ChessEngineId = 'elo-1200' | 'elo-1500' | 'elo-1800' | 'elo-2100' | 'lc0-latest';

export interface ChessEngineProfile {
  id: ChessEngineId;
  label: string;
  eloLabel: string;
  description: string;
  onlineDepth: number;
  offlineDepth: number;
}

export const CHESS_ENGINE_PROFILES: ChessEngineProfile[] = [
  {
    id: 'elo-1200',
    label: '1200',
    eloLabel: '1200 Elo',
    description: 'Casual club player',
    onlineDepth: 6,
    offlineDepth: 1,
  },
  {
    id: 'elo-1500',
    label: '1500',
    eloLabel: '1500 Elo',
    description: 'Solid intermediate',
    onlineDepth: 8,
    offlineDepth: 2,
  },
  {
    id: 'elo-1800',
    label: '1800',
    eloLabel: '1800 Elo',
    description: 'Strong tactical club',
    onlineDepth: 11,
    offlineDepth: 2,
  },
  {
    id: 'elo-2100',
    label: '2100',
    eloLabel: '2100 Elo',
    description: 'Master level',
    onlineDepth: 14,
    offlineDepth: 3,
  },
  {
    id: 'lc0-latest',
    label: 'Lc0 Latest',
    eloLabel: 'Leela Chess Zero',
    description: 'Lc0-BT4 Cloud Neural',
    onlineDepth: 15,
    offlineDepth: 3,
  },
];

const PIECE_VALUES: Record<PieceSymbol, number> = {
  p: 100,
  n: 320,
  b: 330,
  r: 500,
  q: 900,
  k: 20000,
};

const PST_PAWN = [
  [0, 0, 0, 0, 0, 0, 0, 0],
  [50, 50, 50, 50, 50, 50, 50, 50],
  [10, 10, 20, 30, 30, 20, 10, 10],
  [5, 5, 10, 25, 25, 10, 5, 5],
  [0, 0, 0, 20, 20, 0, 0, 0],
  [5, -5, -10, 0, 0, -10, -5, 5],
  [5, 10, 10, -20, -20, 10, 10, 5],
  [0, 0, 0, 0, 0, 0, 0, 0],
];

const PST_KNIGHT = [
  [-50, -40, -30, -30, -30, -30, -40, -50],
  [-40, -20, 0, 0, 0, 0, -20, -40],
  [-30, 0, 10, 15, 15, 10, 0, -30],
  [-30, 5, 15, 20, 20, 15, 5, -30],
  [-30, 0, 15, 20, 20, 15, 0, -30],
  [-30, 5, 10, 15, 15, 10, 5, -30],
  [-40, -20, 0, 5, 5, 0, -20, -40],
  [-50, -40, -30, -30, -30, -30, -40, -50],
];

const PST_BISHOP = [
  [-20, -10, -10, -10, -10, -10, -10, -20],
  [-10, 0, 0, 0, 0, 0, 0, -10],
  [-10, 0, 5, 10, 10, 5, 0, -10],
  [-10, 5, 5, 10, 10, 5, 5, -10],
  [-10, 0, 10, 10, 10, 10, 0, -10],
  [-10, 10, 10, 10, 10, 10, 10, -10],
  [-10, 5, 0, 0, 0, 0, 5, -10],
  [-20, -10, -10, -10, -10, -10, -10, -20],
];

const PST_ROOK = [
  [0, 0, 0, 0, 0, 0, 0, 0],
  [5, 10, 10, 10, 10, 10, 10, 5],
  [-5, 0, 0, 0, 0, 0, 0, -5],
  [-5, 0, 0, 0, 0, 0, 0, -5],
  [-5, 0, 0, 0, 0, 0, 0, -5],
  [-5, 0, 0, 0, 0, 0, 0, -5],
  [-5, 0, 0, 0, 0, 0, 0, -5],
  [0, 0, 0, 5, 5, 0, 0, 0],
];

const PST_CENTER_KING = [
  [-30, -40, -40, -50, -50, -40, -40, -30],
  [-30, -40, -40, -50, -50, -40, -40, -30],
  [-30, -40, -40, -50, -50, -40, -40, -30],
  [-30, -40, -40, -50, -50, -40, -40, -30],
  [-20, -30, -30, -40, -40, -30, -30, -20],
  [-10, -20, -20, -20, -20, -20, -20, -10],
  [20, 20, 0, 0, 0, 0, 20, 20],
  [20, 30, 10, 0, 0, 10, 30, 20],
];

export function evaluateBoard(chess: Chess, neuralStyle = false): number {
  if (chess.isCheckmate()) {
    return chess.turn() === 'w' ? -100000 : 100000;
  }
  if (chess.isDraw() || chess.isStalemate()) return 0;

  const board = chess.board();
  let score = 0;
  let whiteBishops = 0;
  let blackBishops = 0;

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const piece = board[r][c];
      if (!piece) continue;
      const pstRow = piece.color === 'w' ? r : 7 - r;
      let positional = 0;
      if (piece.type === 'p') positional = PST_PAWN[pstRow][c];
      else if (piece.type === 'n') positional = PST_KNIGHT[pstRow][c];
      else if (piece.type === 'b') {
        positional = PST_BISHOP[pstRow][c];
        if (piece.color === 'w') whiteBishops += 1;
        else blackBishops += 1;
      } else if (piece.type === 'r') positional = PST_ROOK[pstRow][c];
      else if (piece.type === 'k') positional = PST_CENTER_KING[pstRow][c];

      // Lc0-style emphasis on central space, outpost knights, and advanced passed pawns
      if (neuralStyle) {
        if ((r === 3 || r === 4) && (c === 3 || c === 4)) positional += 14;
        if (piece.type === 'p' && ((piece.color === 'w' && r <= 2) || (piece.color === 'b' && r >= 5))) {
          positional += 18;
        }
      }

      const total = PIECE_VALUES[piece.type] + positional;
      score += piece.color === 'w' ? total : -total;
    }
  }

  if (neuralStyle) {
    if (whiteBishops >= 2) score += 35;
    if (blackBishops >= 2) score -= 35;
    if (chess.inCheck()) score += chess.turn() === 'w' ? -25 : 25;
  }

  return score;
}

function orderMoves(moves: Move[]): Move[] {
  return [...moves].sort((a, b) => {
    const scoreA =
      (a.captured ? PIECE_VALUES[a.captured] * 10 - PIECE_VALUES[a.piece] : 0) +
      (a.promotion ? 800 : 0) +
      (a.san.includes('+') ? 60 : 0);
    const scoreB =
      (b.captured ? PIECE_VALUES[b.captured] * 10 - PIECE_VALUES[b.piece] : 0) +
      (b.promotion ? 800 : 0) +
      (b.san.includes('+') ? 60 : 0);
    return scoreB - scoreA;
  });
}

function alphabeta(
  chess: Chess,
  depth: number,
  alpha: number,
  beta: number,
  maximizingWhite: boolean,
  neuralStyle: boolean,
): number {
  if (depth === 0 || chess.isGameOver()) {
    const base = evaluateBoard(chess, neuralStyle);
    if (base > 90000) return base + depth;
    if (base < -90000) return base - depth;
    return base;
  }

  const ordered = orderMoves(chess.moves({ verbose: true }));
  const moves = ordered.length > 16 ? ordered.slice(0, 16) : ordered;
  if (maximizingWhite) {
    let best = -Infinity;
    for (const m of moves) {
      chess.move(m);
      const val = alphabeta(chess, depth - 1, alpha, beta, false, neuralStyle);
      chess.undo();
      if (val > best) best = val;
      if (best > alpha) alpha = best;
      if (beta <= alpha) break;
    }
    return best;
  } else {
    let best = Infinity;
    for (const m of moves) {
      chess.move(m);
      const val = alphabeta(chess, depth - 1, alpha, beta, true, neuralStyle);
      chess.undo();
      if (val < best) best = val;
      if (best < beta) beta = best;
      if (beta <= alpha) break;
    }
    return best;
  }
}

export function pickLocalChessMove(chess: Chess, engineId: ChessEngineId): Move | null {
  const moves = orderMoves(chess.moves({ verbose: true }));
  if (moves.length === 0) return null;

  const maximizingWhite = chess.turn() === 'w';
  const neuralStyle = engineId === 'lc0-latest';
  const baseDepth = engineId === 'elo-1200' ? 0 : 1;

  const noiseAmplitude =
    engineId === 'elo-1200'
      ? 140
      : engineId === 'elo-1500'
        ? 55
        : engineId === 'elo-1800'
          ? 18
          : 4;

  const scored: Array<{ move: Move; score: number }> = [];

  for (const m of moves) {
    chess.move(m);
    const raw = alphabeta(chess, baseDepth, -Infinity, Infinity, !maximizingWhite, neuralStyle);
    chess.undo();

    const jitter = (Math.random() - 0.5) * noiseAmplitude;
    scored.push({ move: m, score: raw + jitter });
  }

  scored.sort((a, b) => (maximizingWhite ? b.score - a.score : a.score - b.score));

  // Fast 3-ply tactical verification on the top 4 candidates for 2100 Elo & Lc0 offline fallback
  if ((engineId === 'elo-2100' || engineId === 'lc0-latest') && scored.length > 1) {
    const topPool = scored.slice(0, 4);
    const refined: Array<{ move: Move; score: number }> = [];
    for (const item of topPool) {
      chess.move(item.move);
      const deepScore = alphabeta(chess, 2, -Infinity, Infinity, !maximizingWhite, neuralStyle);
      chess.undo();
      refined.push({ move: item.move, score: deepScore + (Math.random() - 0.5) * noiseAmplitude });
    }
    refined.sort((a, b) => (maximizingWhite ? b.score - a.score : a.score - b.score));
    return refined[0].move;
  }

  return scored[0].move;
}
