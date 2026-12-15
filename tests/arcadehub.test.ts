import { describe, expect, it } from 'vitest';
import { Chess } from 'chess.js';
import { GAME_CATALOG, ACHIEVEMENT_CATALOG } from '../src/games/catalog';
import { GAME_COMPONENTS, resolveGameComponent } from '../src/games/registry';
import { CHESS_ENGINE_PROFILES, pickLocalChessMove } from '../src/games/chessAiEngine';
import { countSudokuSolutions, generateSudoku, isValidPlacement } from '../src/games/SudokuMasterGame';
import {
  createSolvedBoard,
  isSolved,
  isSolvable,
  shuffleBoard,
  slideTileAt,
} from '../src/games/SlidingPuzzleGame';
import {
  canMoveToFoundation,
  canMoveToTableau,
  dealKlondike,
} from '../src/games/SolitaireGame';
import {
  applyDotsMove,
  countPlayerScores,
  createEmptyDotsState,
  pickSmartDotsMove,
} from '../src/games/DotsAndBoxesGame';
import {
  evaluateCrossMathBoard,
  generateCrossMathPuzzle,
} from '../src/games/CrossMathGame';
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
  it('contains 18 native offline-compatible games with zero external third-party iframes', () => {
    expect(GAME_CATALOG.length).toBe(18);
    const seenSlugs = new Set<string>();
    for (const game of GAME_CATALOG) {
      expect(seenSlugs.has(game.slug)).toBe(false);
      seenSlugs.add(game.slug);

      expect(game.offlineCompatible).toBe(true);
      expect(game.integrationStatus).toBe('verified');
      expect(game.integrationMode).toBe('native');
      expect(game.version).toMatch(/^\d+\.\d+\.\d+$/);
      expect(game.originalAuthor.trim().length).toBeGreaterThan(0);
      expect(['MIT', 'Apache-2.0', 'BSD-2-Clause']).toContain(game.license);
      expect(resolveGameComponent(game.slug)).toBeDefined();
      expect(GAME_COMPONENTS[game.slug]).toBeTruthy();
    }

    for (const removed of [
      'neon-pinball',
      'neon-golf',
      'neon-tanks',
      'neon-lander',
      'neon-nonogram',
      'neon-circuit',
    ]) {
      expect(seenSlugs.has(removed)).toBe(false);
      expect(resolveGameComponent(removed)).toBeNull();
    }
    for (const expected of ['aim-trainer', 'reaction-time', 'dots-and-boxes', 'cross-math', 'sliding-puzzle', 'solitaire']) {
      expect(seenSlugs.has(expected)).toBe(true);
    }
  });

  it('defines achievements with positive XP rewards', () => {
    expect(ACHIEVEMENT_CATALOG.length).toBeGreaterThanOrEqual(6);
    for (const ach of ACHIEVEMENT_CATALOG) {
      expect(ach.xpReward).toBeGreaterThan(0);
    }
  });
});

describe('Native 15 Sliding Puzzle & Klondike Solitaire Engines', () => {
  it('generates solvable 3x3, 4x4, and 5x5 boards and slides tiles accurately', () => {
    for (const size of [3, 4, 5] as const) {
      const board = shuffleBoard(size);
      expect(isSolvable(board, size)).toBe(true);
      expect(isSolved(board)).toBe(false);
    }
    const solved = createSolvedBoard(4);
    expect(isSolved(solved)).toBe(true);
    const shifted = slideTileAt(solved, 4, 12);
    expect(shifted?.steps).toBe(3);
    expect(shifted?.board[12]).toBe(0);
    expect(shifted?.board[15]).toBe(15);
  });

  it('deals 52 unique cards in Klondike Solitaire and enforces foundation and tableau rules', () => {
    const state = dealKlondike();
    const dealtIds = new Set([
      ...state.stock.map((c) => c.id),
      ...state.tableau.flat().map((c) => c.id),
    ]);
    expect(dealtIds.size).toBe(52);
    expect(state.stock.length).toBe(24);
    expect(state.tableau.map((c) => c.length)).toEqual([1, 2, 3, 4, 5, 6, 7]);

    const aceSpades = { id: 'S1', suit: 'S' as const, rank: 1, faceUp: true };
    const twoSpades = { id: 'S2', suit: 'S' as const, rank: 2, faceUp: true };
    const redQueen = { id: 'H12', suit: 'H' as const, rank: 12, faceUp: true };
    const blackKing = { id: 'S13', suit: 'S' as const, rank: 13, faceUp: true };

    expect(canMoveToFoundation(aceSpades, [])).toBe(true);
    expect(canMoveToFoundation(twoSpades, [])).toBe(false);
    expect(canMoveToFoundation(twoSpades, [aceSpades])).toBe(true);

    expect(canMoveToTableau(blackKing, [])).toBe(true);
    expect(canMoveToTableau(redQueen, [])).toBe(false);
    expect(canMoveToTableau(redQueen, [blackKing])).toBe(true);
  });
});

describe('Native Dots & Boxes and Cross Math Engines', () => {
  it('claims completed boxes, awards bonus turns, and selects valid AI moves in Dots & Boxes', () => {
    let state = createEmptyDotsState(4);
    state = applyDotsMove(state, { orientation: 'h', r: 0, c: 0 })!.next;
    expect(state.turn).toBe(2);
    state = applyDotsMove(state, { orientation: 'v', r: 0, c: 0 })!.next;
    expect(state.turn).toBe(1);
    state = applyDotsMove(state, { orientation: 'v', r: 0, c: 1 })!.next;
    expect(state.turn).toBe(2);
    // AI should immediately close the 3-sided box [0,0] and retain its turn
    const aiPick = pickSmartDotsMove(state);
    expect(aiPick).toEqual({ orientation: 'h', r: 1, c: 0 });
    const capturedRes = applyDotsMove(state, aiPick!)!;
    expect(capturedRes.captured).toBe(1);
    expect(capturedRes.next.turn).toBe(2);
    expect(countPlayerScores(capturedRes.next).p2).toBe(1);
  });

  it('generates 100% consistent solvable Cross Math puzzles across Easy, Medium, and Hard', () => {
    for (const diff of ['easy', 'medium', 'hard'] as const) {
      for (let i = 0; i < 10; i++) {
        const puzzle = generateCrossMathPuzzle(diff);
        expect(puzzle.equations.length).toBeGreaterThanOrEqual(5);
        // Fill every input cell with its exact solution and verify all equations hold
        const solvedGrid = puzzle.grid.map((row) =>
          row.map((cell) =>
            cell?.kind === 'input' ? { ...cell, userValue: cell.solution } : cell,
          ),
        );
        const evalRes = evaluateCrossMathBoard({ ...puzzle, grid: solvedGrid });
        expect(evalRes.allFilled).toBe(true);
        expect(evalRes.allValid).toBe(true);
      }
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
