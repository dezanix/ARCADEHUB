import { describe, expect, it } from 'vitest';
import { Chess } from 'chess.js';
import { GAME_CATALOG, ACHIEVEMENT_CATALOG } from '../src/games/catalog';
import { GAME_COMPONENTS, resolveGameComponent } from '../src/games/registry';
import { CHESS_ENGINE_PROFILES, pickLocalChessMove } from '../src/games/chessAiEngine';
import { countSudokuSolutions, generateSudoku, isValidPlacement } from '../src/games/SudokuMasterGame';
import {
  applyChessMove,
  applyTicTacToeMove,
  createInitialGameState,
  generateRoomCode,
  stepPongPhysics,
  type GameRoom,
  type PongRoomState,
} from '../src/multiplayer/roomEngine';

describe('ARCADEHUB Game Catalog & SDK Registry', () => {
  it('contains at least 12 complete offline-compatible games', () => {
    expect(GAME_CATALOG.length).toBeGreaterThanOrEqual(12);
    for (const game of GAME_CATALOG) {
      expect(game.offlineCompatible).toBe(true);
      expect(game.version).toMatch(/^\d+\.\d+\.\d+$/);
      expect(resolveGameComponent(game.slug)).toBeDefined();
      expect(GAME_COMPONENTS[game.slug]).toBeTruthy();
    }
  });

  it('defines achievements with positive XP rewards', () => {
    expect(ACHIEVEMENT_CATALOG.length).toBeGreaterThanOrEqual(6);
    for (const ach of ACHIEVEMENT_CATALOG) {
      expect(ach.xpReward).toBeGreaterThan(0);
    }
  });
});

describe('Server-Authoritative Multiplayer Engine', () => {
  it('generates valid 6-character room codes', () => {
    const code = generateRoomCode();
    expect(code).toMatch(/^[A-Z0-9]{6}$/);
  });

  it('validates turns and win detection in Tic-Tac-Toe', () => {
    const room: GameRoom = {
      code: 'TEST01',
      gameId: 'tic-tac-toe',
      isPrivate: true,
      status: 'active',
      countdown: 0,
      players: [
        { playerId: 'p1', name: 'Host', role: 'host', ready: true, connected: true },
        { playerId: 'p2', name: 'Guest', role: 'guest', ready: true, connected: true },
      ],
      winnerRole: null,
      rematchVotes: [],
      state: createInitialGameState('tic-tac-toe'),
      createdAt: Date.now(),
    };

    // Guest cannot move first
    expect(applyTicTacToeMove(room, 'p2', 0).ok).toBe(false);
    // Host moves X at 0, 1, 2
    expect(applyTicTacToeMove(room, 'p1', 0).ok).toBe(true);
    expect(applyTicTacToeMove(room, 'p2', 3).ok).toBe(true);
    expect(applyTicTacToeMove(room, 'p1', 1).ok).toBe(true);
    expect(applyTicTacToeMove(room, 'p2', 4).ok).toBe(true);
    // Duplicate square rejected
    expect(applyTicTacToeMove(room, 'p1', 4).ok).toBe(false);
    // Winning move
    expect(applyTicTacToeMove(room, 'p1', 2).ok).toBe(true);
    expect(room.status).toBe('finished');
    expect(room.winnerRole).toBe('host');
  });

  it('enforces legal chess moves via chess.js on the server', () => {
    const room: GameRoom = {
      code: 'CHESS1',
      gameId: 'chess-arena',
      isPrivate: true,
      status: 'active',
      countdown: 0,
      players: [
        { playerId: 'w', name: 'White', role: 'host', ready: true, connected: true },
        { playerId: 'b', name: 'Black', role: 'guest', ready: true, connected: true },
      ],
      winnerRole: null,
      rematchVotes: [],
      state: createInitialGameState('chess-arena'),
      createdAt: Date.now(),
    };

    // Illegal knight jump rejected
    expect(applyChessMove(room, 'w', 'e2', 'e5').ok).toBe(false);
    // Black moving on White's turn rejected
    expect(applyChessMove(room, 'b', 'e7', 'e5').ok).toBe(false);
    // Legal e2->e4 accepted
    expect(applyChessMove(room, 'w', 'e2', 'e4').ok).toBe(true);
    // Legal e7->e5 accepted
    expect(applyChessMove(room, 'b', 'e7', 'e5').ok).toBe(true);
  });

  it('advances server-authoritative Pixel Pong physics and scores goals', () => {
    const room: GameRoom = {
      code: 'PONG01',
      gameId: 'pixel-pong',
      isPrivate: false,
      status: 'active',
      countdown: 0,
      players: [
        { playerId: 'p1', name: 'P1', role: 'host', ready: true, connected: true },
        { playerId: 'p2', name: 'P2', role: 'guest', ready: true, connected: true },
      ],
      winnerRole: null,
      rematchVotes: [],
      state: createInitialGameState('pixel-pong'),
      createdAt: Date.now(),
    };

    const s = room.state as PongRoomState;
    s.ballX = 602;
    s.vx = 5;
    stepPongPhysics(room);
    expect(s.p1Score).toBe(1);
    expect(s.ballX).toBe(300);
  });
});

describe('Sudoku Generator & Uniqueness', () => {
  it('generates valid puzzles with a unique solution', () => {
    const { puzzle, solution } = generateSudoku(46);
    for (let r = 0; r < 9; r++) {
      for (let c = 0; c < 9; c++) {
        const solVal = solution[r][c];
        expect(solVal).toBeGreaterThanOrEqual(1);
        expect(solVal).toBeLessThanOrEqual(9);
        if (puzzle[r][c] !== 0) {
          expect(puzzle[r][c]).toBe(solVal);
          const copy = puzzle.map((row) => [...row]);
          copy[r][c] = 0;
          expect(isValidPlacement(copy, r, c, puzzle[r][c])).toBe(true);
        }
      }
    }
    expect(countSudokuSolutions(puzzle.map((row) => [...row]), 2)).toBe(1);
  });
});

describe('Chess AI Engine Profiles', () => {
  it('provides 1200, 1500, 1800, 2100 Elo and Lc0 Latest profiles with valid fallback moves', () => {
    const ids = CHESS_ENGINE_PROFILES.map((p) => p.id);
    expect(ids).toEqual(['elo-1200', 'elo-1500', 'elo-1800', 'elo-2100', 'lc0-latest']);
    for (const profile of CHESS_ENGINE_PROFILES) {
      const chess = new Chess('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1');
      const mv = pickLocalChessMove(chess, profile.id);
      expect(mv).toBeTruthy();
      expect(chess.move(mv!)).toBeTruthy();
    }
  });
});
