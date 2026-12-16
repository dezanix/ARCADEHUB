import { Chess } from 'chess.js';
import {
  applyDotsMove,
  countPlayerScores,
  createEmptyDotsState,
  type BoxGridSize,
  type DotsMove,
  type DotsState,
} from '../games/dotsEngine.ts';
import {
  generateCrossMathPuzzle,
  sanitizePuzzleForMultiplayer,
  verifyCrossMathSubmission,
  type CrossDifficulty,
  type CrossMathPuzzle,
} from '../games/crossMathEngine.ts';
import {
  shuffleBoard,
  verifySlidingMoveSequence,
  type PuzzleSize,
} from '../games/slidingPuzzleEngine.ts';

export type MultiplayerGameId =
  | 'pixel-pong'
  | 'tic-tac-toe'
  | 'chess-arena'
  | 'memory-match'
  | 'dots-and-boxes'
  | 'cross-math'
  | 'sliding-puzzle';

export const ALL_MULTIPLAYER_GAME_IDS: MultiplayerGameId[] = [
  'pixel-pong',
  'tic-tac-toe',
  'chess-arena',
  'memory-match',
  'dots-and-boxes',
  'cross-math',
  'sliding-puzzle',
];

export const MATCHMAKING_GAME_IDS: MultiplayerGameId[] = [
  'pixel-pong',
  'tic-tac-toe',
  'chess-arena',
  'memory-match',
  'dots-and-boxes',
];

export function isRaceGame(gameId: MultiplayerGameId): boolean {
  return gameId === 'cross-math' || gameId === 'sliding-puzzle';
}

export function getMaxPlayersForGame(gameId: MultiplayerGameId): number {
  return isRaceGame(gameId) ? 14 : 2;
}

export function supportsMatchmaking(gameId: MultiplayerGameId): boolean {
  return !isRaceGame(gameId);
}

export interface RoomOptions {
  memoryPairs?: 8 | 10 | 18;
  dotsSize?: BoxGridSize;
  crossDifficulty?: CrossDifficulty;
  slidingSize?: PuzzleSize;
}

export interface RoomPlayer {
  playerId: string;
  name: string;
  role: 'host' | 'guest';
  ready: boolean;
  connected: boolean;
  joinedAt?: number;
  disconnectedAt?: number;
}

export interface TicTacToeState {
  board: ('X' | 'O' | null)[];
  turn: 'X' | 'O';
  winner: 'X' | 'O' | 'DRAW' | null;
  winLine: number[] | null;
}

export interface ChessRoomState {
  fen: string;
  history: string[];
  whiteClock: number;
  blackClock: number;
  winner: 'w' | 'b' | 'DRAW' | null;
}

export interface PongRoomState {
  p1Y: number;
  p2Y: number;
  ballX: number;
  ballY: number;
  vx: number;
  vy: number;
  p1Score: number;
  p2Score: number;
  status: 'waiting' | 'active' | 'finished';
  winnerName: string | null;
}

export interface MemoryMatchCardState {
  id: number;
  symbol: string;
  flipped: boolean;
  matchedBy: 'host' | 'guest' | null;
}

export interface MemoryMatchRoomState {
  pairs: 8 | 10 | 18;
  cards: MemoryMatchCardState[];
  openIndices: number[];
  turn: 'host' | 'guest';
  locked: boolean;
  hostPairs: number;
  guestPairs: number;
  moves: number;
  winner: 'host' | 'guest' | 'DRAW' | null;
}

export interface DotsRoomState extends DotsState {
  p1Score: number;
  p2Score: number;
  winner: 'host' | 'guest' | 'DRAW' | null;
}

export interface RaceStanding {
  playerId: string;
  name: string;
  status: 'solving' | 'finished' | 'lost';
  rank: number | null;
  elapsedMs: number | null;
  moves?: number;
}

export interface CrossMathRaceState {
  difficulty: CrossDifficulty;
  puzzle: CrossMathPuzzle;
  startedAt: number | null;
  standings: RaceStanding[];
  winnerName: string | null;
}

export interface SlidingPuzzleRaceState {
  size: PuzzleSize;
  initialBoard: number[];
  startedAt: number | null;
  standings: RaceStanding[];
  winnerName: string | null;
}

export type AnyRoomGameState =
  | TicTacToeState
  | ChessRoomState
  | PongRoomState
  | MemoryMatchRoomState
  | DotsRoomState
  | CrossMathRaceState
  | SlidingPuzzleRaceState;

export interface GameRoom {
  code: string;
  gameId: MultiplayerGameId;
  isPrivate: boolean;
  maxPlayers: number;
  options?: RoomOptions;
  status: 'waiting' | 'countdown' | 'active' | 'finished';
  countdown: number;
  players: RoomPlayer[];
  winnerRole: 'host' | 'guest' | 'draw' | null;
  rematchVotes: string[];
  state: AnyRoomGameState;
  paddles?: { host?: number; guest?: number };
  createdAt: number;
  updatedAt?: number;
}

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const MEMORY_SYMBOLS = [
  '★', '◆', '▲', '●', '■', '✦', '✚', '✖', '✿', '☀', '☾', '⚡', '♠', '♥', '♦', '♣', '❖', '◈',
];

export function generateRoomCode(): string {
  let out = '';
  for (let i = 0; i < 6; i++) {
    out += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
  }
  return out;
}

function buildMemoryCards(pairs: 8 | 10 | 18): MemoryMatchCardState[] {
  const chosen = MEMORY_SYMBOLS.slice(0, pairs);
  const deck = [...chosen, ...chosen].map((symbol, idx) => ({
    id: idx,
    symbol,
    flipped: false,
    matchedBy: null as 'host' | 'guest' | null,
  }));
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

export function createInitialGameState(
  gameId: MultiplayerGameId,
  options: RoomOptions = {},
): AnyRoomGameState {
  if (gameId === 'tic-tac-toe') {
    return {
      board: Array(9).fill(null),
      turn: 'X',
      winner: null,
      winLine: null,
    };
  }
  if (gameId === 'chess-arena') {
    return {
      fen: new Chess().fen(),
      history: [],
      whiteClock: 300,
      blackClock: 300,
      winner: null,
    };
  }
  if (gameId === 'memory-match') {
    const pairs: 8 | 10 | 18 =
      options.memoryPairs === 10 || options.memoryPairs === 18 ? options.memoryPairs : 8;
    return {
      pairs,
      cards: buildMemoryCards(pairs),
      openIndices: [],
      turn: 'host',
      locked: false,
      hostPairs: 0,
      guestPairs: 0,
      moves: 0,
      winner: null,
    };
  }
  if (gameId === 'dots-and-boxes') {
    const size: BoxGridSize =
      options.dotsSize === 4 || options.dotsSize === 6 ? options.dotsSize : 5;
    return {
      ...createEmptyDotsState(size),
      p1Score: 0,
      p2Score: 0,
      winner: null,
    };
  }
  if (gameId === 'cross-math') {
    const difficulty: CrossDifficulty =
      options.crossDifficulty === 'easy' || options.crossDifficulty === 'hard'
        ? options.crossDifficulty
        : 'medium';
    return {
      difficulty,
      puzzle: generateCrossMathPuzzle(difficulty),
      startedAt: null,
      standings: [],
      winnerName: null,
    };
  }
  if (gameId === 'sliding-puzzle') {
    const size: PuzzleSize =
      options.slidingSize === 3 || options.slidingSize === 5 ? options.slidingSize : 4;
    return {
      size,
      initialBoard: shuffleBoard(size),
      startedAt: null,
      standings: [],
      winnerName: null,
    };
  }
  return {
    p1Y: 153,
    p2Y: 153,
    ballX: 300,
    ballY: 190,
    vx: 4.8,
    vy: 2.3,
    p1Score: 0,
    p2Score: 0,
    status: 'waiting',
    winnerName: null,
  };
}

export function sanitizeRoomStateForClient(room: GameRoom): AnyRoomGameState {
  if (room.gameId === 'memory-match') {
    const s = room.state as MemoryMatchRoomState;
    return {
      ...s,
      cards: s.cards.map((c) => ({
        ...c,
        symbol: c.flipped || c.matchedBy ? c.symbol : '?',
      })),
    };
  }
  if (room.gameId === 'cross-math') {
    const s = room.state as CrossMathRaceState;
    return {
      ...s,
      puzzle: sanitizePuzzleForMultiplayer(s.puzzle),
    };
  }
  return room.state;
}

const TTT_LINES = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8],
  [0, 3, 6], [1, 4, 7], [2, 5, 8],
  [0, 4, 8], [2, 4, 6],
];

export function applyTicTacToeMove(
  room: GameRoom,
  playerId: string,
  index: number,
): { ok: boolean; error?: string } {
  if (room.gameId !== 'tic-tac-toe' || room.status !== 'active') {
    return { ok: false, error: 'Match not active' };
  }
  const player = room.players.find((p) => p.playerId === playerId);
  if (!player) return { ok: false, error: 'Not in room' };

  const state = room.state as TicTacToeState;
  const expectedSymbol = player.role === 'host' ? 'X' : 'O';
  if (state.turn !== expectedSymbol) return { ok: false, error: 'Not your turn' };
  if (!Number.isInteger(index) || index < 0 || index > 8) return { ok: false, error: 'Invalid square' };
  if (state.board[index] !== null) return { ok: false, error: 'Square occupied' };

  state.board[index] = expectedSymbol;

  for (const line of TTT_LINES) {
    const [a, b, c] = line;
    if (state.board[a] && state.board[a] === state.board[b] && state.board[a] === state.board[c]) {
      state.winner = state.board[a];
      state.winLine = line;
      room.status = 'finished';
      room.winnerRole = state.winner === 'X' ? 'host' : 'guest';
      return { ok: true };
    }
  }

  if (state.board.every((cell) => cell !== null)) {
    state.winner = 'DRAW';
    room.status = 'finished';
    room.winnerRole = 'draw';
    return { ok: true };
  }

  state.turn = state.turn === 'X' ? 'O' : 'X';
  return { ok: true };
}

export function applyChessMove(
  room: GameRoom,
  playerId: string,
  from: string,
  to: string,
  promotion = 'q',
): { ok: boolean; error?: string } {
  if (room.gameId !== 'chess-arena' || room.status !== 'active') {
    return { ok: false, error: 'Match not active' };
  }
  const player = room.players.find((p) => p.playerId === playerId);
  if (!player) return { ok: false, error: 'Not in room' };

  const state = room.state as ChessRoomState;
  const chess = new Chess(state.fen);
  const expectedColor = player.role === 'host' ? 'w' : 'b';
  if (chess.turn() !== expectedColor) {
    return { ok: false, error: 'Not your turn' };
  }

  try {
    const move = chess.move({ from, to, promotion });
    if (!move) return { ok: false, error: 'Illegal move' };
    state.fen = chess.fen();
    state.history.push(move.san);

    if (chess.isCheckmate()) {
      state.winner = expectedColor;
      room.status = 'finished';
      room.winnerRole = player.role;
    } else if (chess.isDraw() || chess.isStalemate()) {
      state.winner = 'DRAW';
      room.status = 'finished';
      room.winnerRole = 'draw';
    }
    return { ok: true };
  } catch {
    return { ok: false, error: 'Illegal chess move' };
  }
}

export function applyMemoryFlip(
  room: GameRoom,
  playerId: string,
  cardIndex: number,
): { ok: boolean; error?: string; needsMismatchReset?: boolean } {
  if (room.gameId !== 'memory-match' || room.status !== 'active') {
    return { ok: false, error: 'Match not active' };
  }
  const player = room.players.find((p) => p.playerId === playerId);
  if (!player) return { ok: false, error: 'Not in room' };

  const state = room.state as MemoryMatchRoomState;
  if (state.winner) return { ok: false, error: 'Match already finished' };
  if (state.locked || state.openIndices.length >= 2) {
    return { ok: false, error: 'Wait for current pair check' };
  }
  if (state.turn !== player.role) {
    return { ok: false, error: 'Not your turn' };
  }
  if (!Number.isInteger(cardIndex) || cardIndex < 0 || cardIndex >= state.cards.length) {
    return { ok: false, error: 'Invalid card index' };
  }

  const card = state.cards[cardIndex];
  if (card.flipped || card.matchedBy !== null) {
    return { ok: false, error: 'Card already revealed' };
  }

  card.flipped = true;
  state.openIndices.push(cardIndex);

  if (state.openIndices.length === 2) {
    state.moves += 1;
    const [aIdx, bIdx] = state.openIndices;
    const a = state.cards[aIdx];
    const b = state.cards[bIdx];

    if (a.symbol === b.symbol) {
      a.matchedBy = player.role;
      b.matchedBy = player.role;
      if (player.role === 'host') state.hostPairs += 1;
      else state.guestPairs += 1;
      state.openIndices = [];

      if (state.cards.every((c) => c.matchedBy !== null)) {
        if (state.hostPairs > state.guestPairs) {
          state.winner = 'host';
          room.winnerRole = 'host';
        } else if (state.guestPairs > state.hostPairs) {
          state.winner = 'guest';
          room.winnerRole = 'guest';
        } else {
          state.winner = 'DRAW';
          room.winnerRole = 'draw';
        }
        room.status = 'finished';
      }
      return { ok: true, needsMismatchReset: false };
    }

    state.locked = true;
    return { ok: true, needsMismatchReset: true };
  }

  return { ok: true, needsMismatchReset: false };
}

export function resolveMemoryMismatch(room: GameRoom): boolean {
  if (room.gameId !== 'memory-match') return false;
  const state = room.state as MemoryMatchRoomState;
  if (!state.locked || state.openIndices.length !== 2) return false;
  for (const idx of state.openIndices) {
    if (state.cards[idx] && state.cards[idx].matchedBy === null) {
      state.cards[idx].flipped = false;
    }
  }
  state.openIndices = [];
  state.locked = false;
  state.turn = state.turn === 'host' ? 'guest' : 'host';
  return true;
}

export function applyDotsOnlineMove(
  room: GameRoom,
  playerId: string,
  move: DotsMove,
): { ok: boolean; error?: string } {
  if (room.gameId !== 'dots-and-boxes' || room.status !== 'active') {
    return { ok: false, error: 'Match not active' };
  }
  const player = room.players.find((p) => p.playerId === playerId);
  if (!player) return { ok: false, error: 'Not in room' };

  const state = room.state as DotsRoomState;
  const expectedTurn = player.role === 'host' ? 1 : 2;
  if (state.turn !== expectedTurn) {
    return { ok: false, error: 'Not your turn' };
  }

  const applied = applyDotsMove(state, move);
  if (!applied) {
    return { ok: false, error: 'Invalid or occupied edge' };
  }

  const scores = countPlayerScores(applied.next);
  state.hEdges = applied.next.hEdges;
  state.vEdges = applied.next.vEdges;
  state.boxes = applied.next.boxes;
  state.turn = applied.next.turn;
  state.lastMove = applied.next.lastMove;
  state.p1Score = scores.p1;
  state.p2Score = scores.p2;

  if (scores.p1 + scores.p2 === scores.total) {
    if (scores.p1 > scores.p2) {
      state.winner = 'host';
      room.winnerRole = 'host';
    } else if (scores.p2 > scores.p1) {
      state.winner = 'guest';
      room.winnerRole = 'guest';
    } else {
      state.winner = 'DRAW';
      room.winnerRole = 'draw';
    }
    room.status = 'finished';
  }

  return { ok: true };
}

export function initializeRaceRun(room: GameRoom): void {
  if (!isRaceGame(room.gameId)) return;
  const startedAt = Date.now();
  const standings: RaceStanding[] = room.players.map((p) => ({
    playerId: p.playerId,
    name: p.name,
    status: 'solving',
    rank: null,
    elapsedMs: null,
  }));

  if (room.gameId === 'cross-math') {
    const s = room.state as CrossMathRaceState;
    s.startedAt = startedAt;
    s.standings = standings;
    s.winnerName = null;
  } else if (room.gameId === 'sliding-puzzle') {
    const s = room.state as SlidingPuzzleRaceState;
    s.startedAt = startedAt;
    s.standings = standings;
    s.winnerName = null;
  }
}

function finalizeRaceIfOneRemains(room: GameRoom, state: CrossMathRaceState | SlidingPuzzleRaceState) {
  const solving = state.standings.filter((st) => st.status === 'solving');
  const finished = state.standings.filter((st) => st.status === 'finished');

  // When only 1 solving player remains (provided at least 1 finished), that last remaining player loses
  if (solving.length === 1 && finished.length >= 1) {
    const last = solving[0];
    const assignedRanks = state.standings.filter((st) => st.rank !== null).map((st) => st.rank as number);
    let lowestAvailable = state.standings.length;
    while (assignedRanks.includes(lowestAvailable) && lowestAvailable > 1) {
      lowestAvailable -= 1;
    }
    last.status = 'lost';
    last.rank = lowestAvailable;
    last.elapsedMs = state.startedAt ? Date.now() - state.startedAt : 0;

    const firstPlace = state.standings.find((st) => st.rank === 1);
    state.winnerName = firstPlace?.name ?? null;
    room.status = 'finished';
    const winnerPlayer = room.players.find((p) => p.playerId === firstPlace?.playerId);
    room.winnerRole = winnerPlayer?.role ?? null;
  } else if (solving.length === 0 && state.standings.length > 0) {
    const firstPlace = state.standings.find((st) => st.rank === 1);
    state.winnerName = firstPlace?.name ?? null;
    room.status = 'finished';
  }
}

export function submitCrossMathSolve(
  room: GameRoom,
  playerId: string,
  placements: { r: number; c: number; value: number }[],
): { ok: boolean; error?: string } {
  if (room.gameId !== 'cross-math' || room.status !== 'active') {
    return { ok: false, error: 'Race not active' };
  }
  const state = room.state as CrossMathRaceState;
  const entry = state.standings.find((st) => st.playerId === playerId);
  if (!entry) return { ok: false, error: 'Not a race participant' };
  if (entry.status !== 'solving') return { ok: false, error: 'Already completed' };

  const valid = verifyCrossMathSubmission(state.puzzle, placements);
  if (!valid) {
    return { ok: false, error: 'Solution has incomplete or incorrect equations' };
  }

  const finishedCount = state.standings.filter((st) => st.status === 'finished').length;
  entry.status = 'finished';
  entry.rank = finishedCount + 1;
  entry.elapsedMs = state.startedAt ? Math.max(100, Date.now() - state.startedAt) : 100;

  finalizeRaceIfOneRemains(room, state);
  return { ok: true };
}

export function submitSlidingSolve(
  room: GameRoom,
  playerId: string,
  moveIndices: number[],
): { ok: boolean; error?: string } {
  if (room.gameId !== 'sliding-puzzle' || room.status !== 'active') {
    return { ok: false, error: 'Race not active' };
  }
  const state = room.state as SlidingPuzzleRaceState;
  const entry = state.standings.find((st) => st.playerId === playerId);
  if (!entry) return { ok: false, error: 'Not a race participant' };
  if (entry.status !== 'solving') return { ok: false, error: 'Already completed' };

  const verified = verifySlidingMoveSequence(state.initialBoard, state.size, moveIndices);
  if (!verified.valid) {
    return { ok: false, error: 'Move sequence did not solve the shared board' };
  }

  const finishedCount = state.standings.filter((st) => st.status === 'finished').length;
  entry.status = 'finished';
  entry.rank = finishedCount + 1;
  entry.moves = verified.totalSteps;
  entry.elapsedMs = state.startedAt ? Math.max(100, Date.now() - state.startedAt) : 100;

  finalizeRaceIfOneRemains(room, state);
  return { ok: true };
}

export function forfeitRacePlayer(room: GameRoom, playerId: string): void {
  if (!isRaceGame(room.gameId) || room.status !== 'active') return;
  const state = room.state as CrossMathRaceState | SlidingPuzzleRaceState;
  const entry = state.standings.find((st) => st.playerId === playerId);
  if (!entry || entry.status !== 'solving') return;

  const assigned = new Set(state.standings.filter((s) => s.rank !== null).map((s) => s.rank as number));
  let bottomRank = state.standings.length;
  while (assigned.has(bottomRank) && bottomRank > 1) {
    bottomRank -= 1;
  }
  entry.status = 'lost';
  entry.rank = bottomRank;
  entry.elapsedMs = state.startedAt ? Date.now() - state.startedAt : 0;

  // If only 1 solving racer remains after a forfeit (and nobody else finished yet), they win immediately
  const stillSolving = state.standings.filter((st) => st.status === 'solving');
  const alreadyFinished = state.standings.filter((st) => st.status === 'finished');
  if (stillSolving.length === 1 && alreadyFinished.length === 0) {
    const survivor = stillSolving[0];
    survivor.status = 'finished';
    survivor.rank = 1;
    survivor.elapsedMs = state.startedAt ? Date.now() - state.startedAt : 0;
    state.winnerName = survivor.name;
    room.status = 'finished';
    const winnerPlayer = room.players.find((p) => p.playerId === survivor.playerId);
    room.winnerRole = winnerPlayer?.role ?? null;
    return;
  }

  finalizeRaceIfOneRemains(room, state);
}

export function stepPongPhysics(room: GameRoom): void {
  if (room.gameId !== 'pixel-pong' || room.status !== 'active') return;
  const s = room.state as PongRoomState;
  const W = 600;
  const H = 380;
  const PADDLE_H = 74;
  const PADDLE_W = 12;

  s.status = 'active';
  s.ballX += s.vx;
  s.ballY += s.vy;

  if (s.ballY <= 7 || s.ballY >= H - 7) {
    s.vy *= -1;
    s.ballY = Math.max(7, Math.min(H - 7, s.ballY));
  }

  if (s.ballX <= 18 + PADDLE_W + 7 && s.ballX >= 18 && s.ballY >= s.p1Y - 6 && s.ballY <= s.p1Y + PADDLE_H + 6) {
    const rel = (s.ballY - (s.p1Y + PADDLE_H / 2)) / (PADDLE_H / 2);
    s.vx = Math.min(10, Math.abs(s.vx) * 1.05);
    s.vy = rel * 5.2;
    s.ballX = 18 + PADDLE_W + 8;
  }

  if (s.ballX >= W - 18 - PADDLE_W - 7 && s.ballX <= W - 18 && s.ballY >= s.p2Y - 6 && s.ballY <= s.p2Y + PADDLE_H + 6) {
    const rel = (s.ballY - (s.p2Y + PADDLE_H / 2)) / (PADDLE_H / 2);
    s.vx = -Math.min(10, Math.abs(s.vx) * 1.05);
    s.vy = rel * 5.2;
    s.ballX = W - 18 - PADDLE_W - 8;
  }

  if (s.ballX < 0) {
    s.p2Score += 1;
    s.ballX = W / 2;
    s.ballY = H / 2;
    s.vx = 4.8;
    s.vy = 2.1;
  } else if (s.ballX > W) {
    s.p1Score += 1;
    s.ballX = W / 2;
    s.ballY = H / 2;
    s.vx = -4.8;
    s.vy = -2.1;
  }

  if (s.p1Score >= 7 || s.p2Score >= 7) {
    const hostWon = s.p1Score >= 7;
    const winnerPlayer = room.players.find((p) => p.role === (hostWon ? 'host' : 'guest'));
    s.status = 'finished';
    s.winnerName = `${winnerPlayer?.name ?? (hostWon ? 'Host' : 'Guest')} Wins`;
    room.status = 'finished';
    room.winnerRole = hostWon ? 'host' : 'guest';
  }
}

export function stripUndefinedDeep<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefinedDeep(v);
      }
    }
    return out as T;
  }
  return value;
}

function toRecordOrArrayItem<T>(raw: unknown, idx: number): T | undefined {
  if (Array.isArray(raw)) return raw[idx] as T | undefined;
  if (raw && typeof raw === 'object') {
    return (raw as Record<string, T>)[String(idx)];
  }
  return undefined;
}

function toTypedArray<T>(raw: unknown): T[] {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw.filter((v): v is T => v !== undefined);
  if (typeof raw === 'object') {
    return Object.entries(raw as Record<string, T>)
      .sort(([a], [b]) => {
        const na = Number(a);
        const nb = Number(b);
        if (Number.isFinite(na) && Number.isFinite(nb)) return na - nb;
        return a.localeCompare(b);
      })
      .map(([, v]) => v);
  }
  return [];
}

function normalizePlayersFromRtdb(rawPlayers: unknown): RoomPlayer[] {
  const list = toTypedArray<Partial<RoomPlayer>>(rawPlayers)
    .filter((p): p is Partial<RoomPlayer> & { playerId: string } => Boolean(p && typeof p.playerId === 'string'))
    .map((p) => ({
      playerId: p.playerId,
      name: typeof p.name === 'string' && p.name.trim() ? p.name : 'Player',
      role: (p.role === 'host' ? 'host' : 'guest') as 'host' | 'guest',
      ready: Boolean(p.ready),
      connected: p.connected !== false,
      joinedAt: typeof p.joinedAt === 'number' ? p.joinedAt : undefined,
      disconnectedAt: typeof p.disconnectedAt === 'number' ? p.disconnectedAt : undefined,
    }));

  list.sort((a, b) => {
    if (a.role === 'host' && b.role !== 'host') return -1;
    if (b.role === 'host' && a.role !== 'host') return 1;
    return (a.joinedAt ?? 0) - (b.joinedAt ?? 0);
  });
  return list;
}

function normalizeCrossMathPuzzleFromRtdb(rawPuzzle: unknown, difficulty: CrossDifficulty): CrossMathPuzzle {
  const p = (rawPuzzle && typeof rawPuzzle === 'object' ? rawPuzzle : {}) as Partial<CrossMathPuzzle>;
  const rows = Number(p.rows ?? (difficulty === 'easy' ? 7 : difficulty === 'medium' ? 9 : 11));
  const cols = Number(p.cols ?? (difficulty === 'easy' ? 9 : difficulty === 'medium' ? 9 : 11));

  const grid: CrossMathPuzzle['grid'] = Array.from({ length: rows }, (_, r) => {
    const rawRow = toRecordOrArrayItem<unknown>(p.grid, r);
    return Array.from({ length: cols }, (__, c) => {
      const cell = toRecordOrArrayItem<Record<string, unknown> | null>(rawRow, c);
      if (!cell || typeof cell !== 'object' || typeof cell.kind !== 'string') {
        return null;
      }
      if (cell.kind === 'op') {
        return { kind: 'op', symbol: cell.symbol as '+' | '−' | '×' | '÷' | '=' };
      }
      if (cell.kind === 'clue') {
        return { kind: 'clue', value: Number(cell.value ?? 0) };
      }
      if (cell.kind === 'input') {
        return {
          kind: 'input',
          solution: Number(cell.solution ?? -1),
          userValue: typeof cell.userValue === 'number' ? cell.userValue : null,
          bankTileId: typeof cell.bankTileId === 'string' ? cell.bankTileId : null,
        };
      }
      return null;
    });
  });

  const equations = toTypedArray<{ id?: string; cells?: unknown; op?: string }>(p.equations).map((eq, idx) => ({
    id: typeof eq.id === 'string' ? eq.id : `eq-${idx}`,
    cells: toTypedArray<unknown>(eq.cells).map((pair) => {
      const r = Number(toRecordOrArrayItem<number>(pair, 0) ?? 0);
      const c = Number(toRecordOrArrayItem<number>(pair, 1) ?? 0);
      return [r, c] as [number, number];
    }),
    op: (eq.op as '+' | '−' | '×' | '÷') ?? '+',
  }));

  const bank = toTypedArray<{ id?: string; value?: number; used?: boolean }>(p.bank).map((t, idx) => ({
    id: typeof t.id === 'string' ? t.id : `tile-${idx}`,
    value: Number(t.value ?? 0),
    used: Boolean(t.used),
  }));

  return {
    difficulty: (p.difficulty === 'easy' || p.difficulty === 'hard' ? p.difficulty : difficulty),
    rows,
    cols,
    grid,
    equations,
    bank,
  };
}

function normalizeGameStateFromRtdb(
  gameId: MultiplayerGameId,
  rawState: unknown,
  options: RoomOptions = {},
  rawPaddles?: { host?: unknown; guest?: unknown },
): AnyRoomGameState {
  const s = (rawState && typeof rawState === 'object' ? rawState : {}) as Record<string, unknown>;

  if (gameId === 'tic-tac-toe') {
    const board = Array.from({ length: 9 }, (_, i) => {
      const v = toRecordOrArrayItem<string | null>(s.board, i);
      return v === 'X' || v === 'O' ? v : null;
    });
    const rawWinLine = toTypedArray<number>(s.winLine).map(Number);
    return {
      board,
      turn: s.turn === 'O' ? 'O' : 'X',
      winner: s.winner === 'X' || s.winner === 'O' || s.winner === 'DRAW' ? s.winner : null,
      winLine: rawWinLine.length > 0 ? rawWinLine : null,
    } satisfies TicTacToeState;
  }

  if (gameId === 'chess-arena') {
    return {
      fen: typeof s.fen === 'string' && s.fen ? s.fen : new Chess().fen(),
      history: toTypedArray<string>(s.history).map(String),
      whiteClock: Number(s.whiteClock ?? 300),
      blackClock: Number(s.blackClock ?? 300),
      winner: s.winner === 'w' || s.winner === 'b' || s.winner === 'DRAW' ? s.winner : null,
    } satisfies ChessRoomState;
  }

  if (gameId === 'memory-match') {
    const pairs: 8 | 10 | 18 =
      s.pairs === 10 || s.pairs === 18
        ? s.pairs
        : options.memoryPairs === 10 || options.memoryPairs === 18
          ? options.memoryPairs
          : 8;
    const totalCards = pairs * 2;
    const cards: MemoryMatchCardState[] = Array.from({ length: totalCards }, (_, i) => {
      const c = toRecordOrArrayItem<Partial<MemoryMatchCardState>>(s.cards, i);
      return {
        id: typeof c?.id === 'number' ? c.id : i,
        symbol: typeof c?.symbol === 'string' ? c.symbol : '?',
        flipped: Boolean(c?.flipped),
        matchedBy: c?.matchedBy === 'host' || c?.matchedBy === 'guest' ? c.matchedBy : null,
      };
    });
    return {
      pairs,
      cards,
      openIndices: toTypedArray<number>(s.openIndices).map(Number),
      turn: s.turn === 'guest' ? 'guest' : 'host',
      locked: Boolean(s.locked),
      hostPairs: Number(s.hostPairs ?? 0),
      guestPairs: Number(s.guestPairs ?? 0),
      moves: Number(s.moves ?? 0),
      winner: s.winner === 'host' || s.winner === 'guest' || s.winner === 'DRAW' ? s.winner : null,
    } satisfies MemoryMatchRoomState;
  }

  if (gameId === 'dots-and-boxes') {
    const size: BoxGridSize =
      s.size === 4 || s.size === 6
        ? s.size
        : options.dotsSize === 4 || options.dotsSize === 6
          ? options.dotsSize
          : 5;
    const toOwner = (val: unknown): 0 | 1 | 2 => (val === 1 ? 1 : val === 2 ? 2 : 0);
    const hEdges = Array.from({ length: size + 1 }, (_, r) => {
      const row = toRecordOrArrayItem<unknown>(s.hEdges, r);
      return Array.from({ length: size }, (__, c) => toOwner(toRecordOrArrayItem<number>(row, c)));
    });
    const vEdges = Array.from({ length: size }, (_, r) => {
      const row = toRecordOrArrayItem<unknown>(s.vEdges, r);
      return Array.from({ length: size + 1 }, (__, c) => toOwner(toRecordOrArrayItem<number>(row, c)));
    });
    const boxes = Array.from({ length: size }, (_, r) => {
      const row = toRecordOrArrayItem<unknown>(s.boxes, r);
      return Array.from({ length: size }, (__, c) => toOwner(toRecordOrArrayItem<number>(row, c)));
    });
    const rawLast = s.lastMove as Partial<DotsMove> | undefined;
    const lastMove =
      rawLast && (rawLast.orientation === 'h' || rawLast.orientation === 'v')
        ? { orientation: rawLast.orientation, r: Number(rawLast.r ?? 0), c: Number(rawLast.c ?? 0) }
        : null;
    return {
      size,
      hEdges,
      vEdges,
      boxes,
      turn: s.turn === 2 ? 2 : 1,
      lastMove,
      p1Score: Number(s.p1Score ?? 0),
      p2Score: Number(s.p2Score ?? 0),
      winner: s.winner === 'host' || s.winner === 'guest' || s.winner === 'DRAW' ? s.winner : null,
    } satisfies DotsRoomState;
  }

  if (gameId === 'cross-math') {
    const difficulty: CrossDifficulty =
      s.difficulty === 'easy' || s.difficulty === 'hard'
        ? s.difficulty
        : options.crossDifficulty === 'easy' || options.crossDifficulty === 'hard'
          ? options.crossDifficulty
          : 'medium';
    const standings = toTypedArray<Partial<RaceStanding>>(s.standings).map((st) => ({
      playerId: String(st.playerId ?? ''),
      name: String(st.name ?? 'Player'),
      status: (st.status === 'finished' || st.status === 'lost' ? st.status : 'solving') as RaceStanding['status'],
      rank: typeof st.rank === 'number' ? st.rank : null,
      elapsedMs: typeof st.elapsedMs === 'number' ? st.elapsedMs : null,
      moves: typeof st.moves === 'number' ? st.moves : undefined,
    }));
    return {
      difficulty,
      puzzle: normalizeCrossMathPuzzleFromRtdb(s.puzzle, difficulty),
      startedAt: typeof s.startedAt === 'number' ? s.startedAt : null,
      standings,
      winnerName: typeof s.winnerName === 'string' ? s.winnerName : null,
    } satisfies CrossMathRaceState;
  }

  if (gameId === 'sliding-puzzle') {
    const size: PuzzleSize =
      s.size === 3 || s.size === 5
        ? s.size
        : options.slidingSize === 3 || options.slidingSize === 5
          ? options.slidingSize
          : 4;
    const initialBoard = Array.from({ length: size * size }, (_, i) =>
      Number(toRecordOrArrayItem<number>(s.initialBoard, i) ?? 0),
    );
    const standings = toTypedArray<Partial<RaceStanding>>(s.standings).map((st) => ({
      playerId: String(st.playerId ?? ''),
      name: String(st.name ?? 'Player'),
      status: (st.status === 'finished' || st.status === 'lost' ? st.status : 'solving') as RaceStanding['status'],
      rank: typeof st.rank === 'number' ? st.rank : null,
      elapsedMs: typeof st.elapsedMs === 'number' ? st.elapsedMs : null,
      moves: typeof st.moves === 'number' ? st.moves : undefined,
    }));
    return {
      size,
      initialBoard,
      startedAt: typeof s.startedAt === 'number' ? s.startedAt : null,
      standings,
      winnerName: typeof s.winnerName === 'string' ? s.winnerName : null,
    } satisfies SlidingPuzzleRaceState;
  }

  const p1Paddle = typeof rawPaddles?.host === 'number' ? rawPaddles.host : Number(s.p1Y ?? 153);
  const p2Paddle = typeof rawPaddles?.guest === 'number' ? rawPaddles.guest : Number(s.p2Y ?? 153);
  return {
    p1Y: p1Paddle,
    p2Y: p2Paddle,
    ballX: Number(s.ballX ?? 300),
    ballY: Number(s.ballY ?? 190),
    vx: Number(s.vx ?? 4.8),
    vy: Number(s.vy ?? 2.3),
    p1Score: Number(s.p1Score ?? 0),
    p2Score: Number(s.p2Score ?? 0),
    status: s.status === 'active' || s.status === 'finished' ? s.status : 'waiting',
    winnerName: typeof s.winnerName === 'string' ? s.winnerName : null,
  } satisfies PongRoomState;
}

export function normalizeRoomFromRtdb(raw: unknown): GameRoom | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.code !== 'string' || typeof r.gameId !== 'string') return null;
  if (!ALL_MULTIPLAYER_GAME_IDS.includes(r.gameId as MultiplayerGameId)) return null;

  const gameId = r.gameId as MultiplayerGameId;
  const options = (r.options && typeof r.options === 'object' ? r.options : {}) as RoomOptions;
  const players = normalizePlayersFromRtdb(r.players);
  const paddles =
    r.paddles && typeof r.paddles === 'object'
      ? (r.paddles as { host?: unknown; guest?: unknown })
      : undefined;

  return {
    code: r.code.toUpperCase(),
    gameId,
    isPrivate: Boolean(r.isPrivate),
    maxPlayers: Number(r.maxPlayers ?? getMaxPlayersForGame(gameId)),
    options,
    status:
      r.status === 'countdown' || r.status === 'active' || r.status === 'finished'
        ? r.status
        : 'waiting',
    countdown: Number(r.countdown ?? 0),
    players,
    winnerRole:
      r.winnerRole === 'host' || r.winnerRole === 'guest' || r.winnerRole === 'draw'
        ? r.winnerRole
        : null,
    rematchVotes: toTypedArray<string>(r.rematchVotes).map(String),
    state: normalizeGameStateFromRtdb(gameId, r.state, options, paddles),
    paddles: paddles
      ? {
          host: typeof paddles.host === 'number' ? paddles.host : undefined,
          guest: typeof paddles.guest === 'number' ? paddles.guest : undefined,
        }
      : undefined,
    createdAt: Number(r.createdAt ?? Date.now()),
    updatedAt: typeof r.updatedAt === 'number' ? r.updatedAt : undefined,
  };
}

export function serializeRoomForRtdb(room: GameRoom): Record<string, unknown> {
  const playersMap: Record<string, RoomPlayer> = {};
  room.players.forEach((p, idx) => {
    playersMap[p.playerId] = {
      ...p,
      joinedAt: p.joinedAt ?? idx + 1,
    };
  });

  let stateForStorage: unknown = room.state;
  if (room.gameId === 'tic-tac-toe') {
    const t = room.state as TicTacToeState;
    stateForStorage = {
      ...t,
      board: t.board.map((cell) => cell ?? ''),
    };
  } else if (room.gameId === 'cross-math') {
    const cm = room.state as CrossMathRaceState;
    stateForStorage = {
      ...cm,
      puzzle: {
        ...cm.puzzle,
        grid: cm.puzzle.grid.map((row) => row.map((cell) => cell ?? 0)),
      },
    };
  }

  return stripUndefinedDeep({
    code: room.code,
    gameId: room.gameId,
    isPrivate: room.isPrivate,
    maxPlayers: room.maxPlayers,
    options: room.options ?? {},
    status: room.status,
    countdown: room.countdown,
    players: playersMap,
    winnerRole: room.winnerRole,
    rematchVotes: room.rematchVotes,
    state: stateForStorage,
    paddles: room.paddles,
    createdAt: room.createdAt,
    updatedAt: Date.now(),
  });
}

function convertArrayElementForFirestore(value: unknown): unknown {
  if (Array.isArray(value)) {
    const out: Record<string, unknown> = {};
    value.forEach((item, idx) => {
      out[String(idx)] = convertNestedArraysForFirestore(item);
    });
    return out;
  }
  return convertNestedArraysForFirestore(value);
}

function convertNestedArraysForFirestore(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => convertArrayElementForFirestore(item));
  }
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = convertNestedArraysForFirestore(v);
      }
    }
    return out;
  }
  return value;
}

export function serializeRoomForFirestore(room: GameRoom): Record<string, unknown> {
  const base = serializeRoomForRtdb(room);
  return convertNestedArraysForFirestore(base) as Record<string, unknown>;
}
