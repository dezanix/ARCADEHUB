import { Chess } from 'chess.js';

export type MultiplayerGameId = 'pixel-pong' | 'tic-tac-toe' | 'chess-arena';

export interface RoomPlayer {
  playerId: string;
  name: string;
  role: 'host' | 'guest';
  ready: boolean;
  connected: boolean;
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

export interface GameRoom {
  code: string;
  gameId: MultiplayerGameId;
  isPrivate: boolean;
  status: 'waiting' | 'countdown' | 'active' | 'finished';
  countdown: number;
  players: RoomPlayer[];
  winnerRole: 'host' | 'guest' | 'draw' | null;
  rematchVotes: string[];
  state: TicTacToeState | ChessRoomState | PongRoomState;
  createdAt: number;
}

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateRoomCode(): string {
  let out = '';
  for (let i = 0; i < 6; i++) {
    out += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
  }
  return out;
}

export function createInitialGameState(gameId: MultiplayerGameId): TicTacToeState | ChessRoomState | PongRoomState {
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
