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
  HARD_MAX_VALUE,
  evaluateCrossMathBoard,
  generateCrossMathPuzzle,
} from '../src/games/CrossMathGame';
import {
  compactLanSdp,
  decodeLanSignal,
  encodeLanSignal,
  expandLanSdp,
} from '../src/multiplayer/lanEngine';
import {
  applyChessMove,
  applyDotsOnlineMove,
  applyMemoryFlip,
  applyTicTacToeMove,
  createInitialGameState,
  generateRoomCode,
  getMaxPlayersForGame,
  initializeRaceRun,
  normalizeRoomFromRtdb,
  resolveMemoryMismatch,
  sanitizeRoomStateForClient,
  serializeRoomForFirestore,
  serializeRoomForRtdb,
  stepPongPhysics,
  submitCrossMathSolve,
  submitSlidingSolve,
  supportsMatchmaking,
  type CrossMathRaceState,
  type GameRoom,
  type MemoryMatchRoomState,
  type PongRoomState,
  type SlidingPuzzleRaceState,
  type TicTacToeState,
} from '../src/multiplayer/roomEngine';

describe('ARCADEHUB Game Catalog & SDK Registry', () => {
  it('contains 19 native offline-compatible games with zero external third-party iframes', () => {
    expect(GAME_CATALOG.length).toBe(19);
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
    for (const expected of [
      'aim-trainer',
      'reaction-time',
      'dots-and-boxes',
      'cross-math',
      'sliding-puzzle',
      'solitaire',
      'uno-no-mercy',
    ]) {
      expect(seenSlugs.has(expected)).toBe(true);
    }

    expect(GAME_CATALOG.slice(0, 6).map((g) => g.slug)).toEqual([
      'uno-no-mercy',
      'chess-arena',
      'cross-math',
      'dots-and-boxes',
      'tic-tac-toe',
      'sudoku-master',
    ]);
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

  it('caps Hard Cross Math puzzle numbers strictly <= 150 while including 100+ problems', () => {
    expect(HARD_MAX_VALUE).toBe(150);
    for (let i = 0; i < 20; i++) {
      const puzzle = generateCrossMathPuzzle('hard');
      let highCount = 0;
      for (const row of puzzle.grid) {
        for (const cell of row) {
          if (cell?.kind === 'clue') {
            expect(cell.value).toBeGreaterThanOrEqual(1);
            expect(cell.value).toBeLessThanOrEqual(150);
            if (cell.value >= 100) highCount += 1;
          } else if (cell?.kind === 'input') {
            expect(cell.solution).toBeGreaterThanOrEqual(1);
            expect(cell.solution).toBeLessThanOrEqual(150);
            if (cell.solution >= 100) highCount += 1;
          }
        }
      }
      for (const tile of puzzle.bank) {
        expect(tile.value).toBeGreaterThanOrEqual(1);
        expect(tile.value).toBeLessThanOrEqual(150);
      }
      expect(highCount).toBeGreaterThanOrEqual(2);
    }
  });
});

describe('Local Wi-Fi / Hotspot LAN Signaling Helpers', () => {
  it('roundtrips compact SDP and QR invite/answer tokens cleanly', () => {
    const rawSdp = 'v=0\r\no=- 123 2 IN IP4 127.0.0.1\r\na=extmap:1 urn:test\r\nm=application 9 UDP/DTLS/SCTP webrtc-datachannel\r\n';
    const compacted = compactLanSdp(rawSdp);
    expect(compacted).not.toContain('a=extmap:');
    expect(expandLanSdp(compacted)).toContain('\r\n');

    const offerToken = encodeLanSignal({
      v: 1,
      t: 'o',
      g: 'uno-no-mercy',
      c: 'AB12CD',
      i: 'INV1',
      p: 'host-1',
      n: 'HostUser',
      s: compacted,
    });
    expect(offerToken.startsWith('ARC-O:')).toBe(true);
    const decodedOffer = decodeLanSignal(offerToken);
    expect(decodedOffer?.t).toBe('o');
    expect(decodedOffer?.g).toBe('uno-no-mercy');
    expect(decodedOffer?.c).toBe('AB12CD');
    expect(decodedOffer?.s).toBe(compacted);
  });
});

describe('Server-Authoritative Multiplayer Engine', () => {
  it('generates valid 6-character room codes and enforces room policy caps', () => {
    const code = generateRoomCode();
    expect(code).toMatch(/^[A-Z0-9]{6}$/);
    expect(getMaxPlayersForGame('memory-match')).toBe(2);
    expect(getMaxPlayersForGame('dots-and-boxes')).toBe(2);
    expect(getMaxPlayersForGame('cross-math')).toBe(14);
    expect(getMaxPlayersForGame('sliding-puzzle')).toBe(14);
    expect(supportsMatchmaking('memory-match')).toBe(true);
    expect(supportsMatchmaking('dots-and-boxes')).toBe(true);
    expect(supportsMatchmaking('cross-math')).toBe(false);
    expect(supportsMatchmaking('sliding-puzzle')).toBe(false);
  });

  it('validates turns and win detection in Tic-Tac-Toe', () => {
    const room: GameRoom = {
      code: 'TEST01',
      gameId: 'tic-tac-toe',
      isPrivate: true,
      maxPlayers: 2,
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

    expect(applyTicTacToeMove(room, 'p2', 0).ok).toBe(false);
    expect(applyTicTacToeMove(room, 'p1', 0).ok).toBe(true);
    expect(applyTicTacToeMove(room, 'p2', 3).ok).toBe(true);
    expect(applyTicTacToeMove(room, 'p1', 1).ok).toBe(true);
    expect(applyTicTacToeMove(room, 'p2', 4).ok).toBe(true);
    expect(applyTicTacToeMove(room, 'p1', 4).ok).toBe(false);
    expect(applyTicTacToeMove(room, 'p1', 2).ok).toBe(true);
    expect(room.status).toBe('finished');
    expect(room.winnerRole).toBe('host');
  });

  it('enforces legal chess moves via chess.js on the server', () => {
    const room: GameRoom = {
      code: 'CHESS1',
      gameId: 'chess-arena',
      isPrivate: true,
      maxPlayers: 2,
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

    expect(applyChessMove(room, 'w', 'e2', 'e5').ok).toBe(false);
    expect(applyChessMove(room, 'b', 'e7', 'e5').ok).toBe(false);
    expect(applyChessMove(room, 'w', 'e2', 'e4').ok).toBe(true);
    expect(applyChessMove(room, 'b', 'e7', 'e5').ok).toBe(true);
  });

  it('advances server-authoritative Pixel Pong physics and scores goals', () => {
    const room: GameRoom = {
      code: 'PONG01',
      gameId: 'pixel-pong',
      isPrivate: false,
      maxPlayers: 2,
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

  it('masks hidden cards, handles matches/mismatches, and enforces turns in 1v1 Memory Match', () => {
    const room: GameRoom = {
      code: 'MEM001',
      gameId: 'memory-match',
      isPrivate: false,
      maxPlayers: 2,
      status: 'active',
      countdown: 0,
      players: [
        { playerId: 'h1', name: 'Host', role: 'host', ready: true, connected: true },
        { playerId: 'g1', name: 'Guest', role: 'guest', ready: true, connected: true },
      ],
      winnerRole: null,
      rematchVotes: [],
      state: createInitialGameState('memory-match', { memoryPairs: 8 }),
      createdAt: Date.now(),
    };

    const sanitized = sanitizeRoomStateForClient(room) as MemoryMatchRoomState;
    expect(sanitized.cards.every((c) => c.symbol === '?')).toBe(true);

    // Guest cannot move on Host turn
    expect(applyMemoryFlip(room, 'g1', 0).ok).toBe(false);

    const state = room.state as MemoryMatchRoomState;
    const targetSymbol = state.cards[0].symbol;
    const pairIdx = state.cards.findIndex((c, idx) => idx !== 0 && c.symbol === targetSymbol);
    const mismatchIdx = state.cards.findIndex((c) => c.symbol !== targetSymbol);

    expect(applyMemoryFlip(room, 'h1', 0).ok).toBe(true);
    const matchRes = applyMemoryFlip(room, 'h1', pairIdx);
    expect(matchRes.ok).toBe(true);
    expect(matchRes.needsMismatchReset).toBe(false);
    expect(state.hostPairs).toBe(1);
    expect(state.turn).toBe('host'); // keeps turn on match

    const mismatchSymbol = state.cards[mismatchIdx].symbol;
    const nextIdx = state.cards.findIndex(
      (c, i) => c.matchedBy === null && i !== mismatchIdx && c.symbol !== mismatchSymbol,
    );
    expect(applyMemoryFlip(room, 'h1', nextIdx).ok).toBe(true);
    const misRes = applyMemoryFlip(room, 'h1', mismatchIdx);
    expect(misRes.ok).toBe(true);
    expect(misRes.needsMismatchReset).toBe(true);
    expect(state.locked).toBe(true);

    expect(resolveMemoryMismatch(room)).toBe(true);
    expect(state.locked).toBe(false);
    expect(state.turn).toBe('guest');
  });

  it('enforces turns and captures boxes in 1v1 Dots & Boxes', () => {
    const room: GameRoom = {
      code: 'DOT001',
      gameId: 'dots-and-boxes',
      isPrivate: true,
      maxPlayers: 2,
      status: 'active',
      countdown: 0,
      players: [
        { playerId: 'h1', name: 'Host', role: 'host', ready: true, connected: true },
        { playerId: 'g1', name: 'Guest', role: 'guest', ready: true, connected: true },
      ],
      winnerRole: null,
      rematchVotes: [],
      state: createInitialGameState('dots-and-boxes', { dotsSize: 4 }),
      createdAt: Date.now(),
    };

    expect(applyDotsOnlineMove(room, 'g1', { orientation: 'h', r: 0, c: 0 }).ok).toBe(false);
    expect(applyDotsOnlineMove(room, 'h1', { orientation: 'h', r: 0, c: 0 }).ok).toBe(true);
    expect(applyDotsOnlineMove(room, 'g1', { orientation: 'v', r: 0, c: 0 }).ok).toBe(true);
    expect(applyDotsOnlineMove(room, 'h1', { orientation: 'v', r: 0, c: 1 }).ok).toBe(true);
    // Guest closes box [0,0] and keeps turn
    expect(applyDotsOnlineMove(room, 'g1', { orientation: 'h', r: 1, c: 0 }).ok).toBe(true);
    const ds = room.state as { turn: number; p2Score: number };
    expect(ds.p2Score).toBe(1);
    expect(ds.turn).toBe(2);
  });

  it('strips Cross Math solutions, ranks 1st/2nd, and marks the last unsolved racer LOST', () => {
    const room: GameRoom = {
      code: 'MATH14',
      gameId: 'cross-math',
      isPrivate: true,
      maxPlayers: 14,
      status: 'active',
      countdown: 0,
      players: [
        { playerId: 'p1', name: 'Racer 1', role: 'host', ready: true, connected: true },
        { playerId: 'p2', name: 'Racer 2', role: 'guest', ready: true, connected: true },
        { playerId: 'p3', name: 'Racer 3', role: 'guest', ready: true, connected: true },
      ],
      winnerRole: null,
      rematchVotes: [],
      state: createInitialGameState('cross-math', { crossDifficulty: 'easy' }),
      createdAt: Date.now(),
    };
    initializeRaceRun(room);

    // Client payload strips hidden solution digits
    const clientState = sanitizeRoomStateForClient(room) as CrossMathRaceState;
    for (const row of clientState.puzzle.grid) {
      for (const cell of row) {
        if (cell?.kind === 'input') {
          expect(cell.solution).toBe(-1);
        }
      }
    }

    const serverState = room.state as CrossMathRaceState;
    const validPlacements: { r: number; c: number; value: number }[] = [];
    for (let r = 0; r < serverState.puzzle.rows; r++) {
      for (let c = 0; c < serverState.puzzle.cols; c++) {
        const cell = serverState.puzzle.grid[r][c];
        if (cell?.kind === 'input') {
          validPlacements.push({ r, c, value: cell.solution });
        }
      }
    }

    // Tampered placement rejected
    const badPlacements = validPlacements.map((p, idx) => (idx === 0 ? { ...p, value: 9999 } : p));
    expect(submitCrossMathSolve(room, 'p1', badPlacements).ok).toBe(false);

    // p2 finishes 1st, p1 finishes 2nd -> p3 (last remaining) automatically LOST & match ends
    expect(submitCrossMathSolve(room, 'p2', validPlacements).ok).toBe(true);
    expect(room.status).toBe('active');
    expect(submitCrossMathSolve(room, 'p1', validPlacements).ok).toBe(true);
    expect(room.status).toBe('finished');

    const p2 = serverState.standings.find((s) => s.playerId === 'p2')!;
    const p1 = serverState.standings.find((s) => s.playerId === 'p1')!;
    const p3 = serverState.standings.find((s) => s.playerId === 'p3')!;
    expect(p2.rank).toBe(1);
    expect(p2.status).toBe('finished');
    expect(p1.rank).toBe(2);
    expect(p1.status).toBe('finished');
    expect(p3.rank).toBe(3);
    expect(p3.status).toBe('lost');
  });

  it('replays Sliding Puzzle race moves on server and marks the last unsolved player LOST', () => {
    const room: GameRoom = {
      code: 'SLID14',
      gameId: 'sliding-puzzle',
      isPrivate: true,
      maxPlayers: 14,
      status: 'active',
      countdown: 0,
      players: [
        { playerId: 'p1', name: 'Host', role: 'host', ready: true, connected: true },
        { playerId: 'p2', name: 'Guest', role: 'guest', ready: true, connected: true },
      ],
      winnerRole: null,
      rematchVotes: [],
      state: {
        size: 3,
        initialBoard: [1, 2, 3, 4, 5, 6, 7, 0, 8], // 1 move away from solved
        startedAt: null,
        standings: [],
        winnerName: null,
      } satisfies SlidingPuzzleRaceState,
      createdAt: Date.now(),
    };
    initializeRaceRun(room);

    // Wrong move rejected
    expect(submitSlidingSolve(room, 'p1', [0]).ok).toBe(false);
    // Solving move [8] accepted for p2 -> p1 immediately LOST
    expect(submitSlidingSolve(room, 'p2', [8]).ok).toBe(true);
    expect(room.status).toBe('finished');
    const st = room.state as SlidingPuzzleRaceState;
    expect(st.standings.find((s) => s.playerId === 'p2')?.status).toBe('finished');
    expect(st.standings.find((s) => s.playerId === 'p2')?.rank).toBe(1);
    expect(st.standings.find((s) => s.playerId === 'p1')?.status).toBe('lost');
    expect(st.standings.find((s) => s.playerId === 'p1')?.rank).toBe(2);
  });

  it('normalizes Firebase RTDB sparse/null-stripped snapshots cleanly across games', () => {
    // 1. Tic-Tac-Toe with RTDB sparse board object & omitted empty arrays
    const tttSparse = {
      code: 'rtdb01',
      gameId: 'tic-tac-toe',
      isPrivate: true,
      maxPlayers: 2,
      status: 'active',
      countdown: 0,
      players: {
        p2: { playerId: 'p2', name: 'Guest', role: 'guest', ready: true, connected: true, joinedAt: 2 },
        p1: { playerId: 'p1', name: 'Host', role: 'host', ready: true, connected: true, joinedAt: 1 },
      },
      state: {
        board: { '4': 'X' },
        turn: 'O',
      },
      createdAt: 1000,
    };
    const tttRoom = normalizeRoomFromRtdb(tttSparse)!;
    expect(tttRoom).not.toBeNull();
    expect(tttRoom.code).toBe('RTDB01');
    expect(tttRoom.players.map((p) => p.playerId)).toEqual(['p1', 'p2']);
    expect(tttRoom.rematchVotes).toEqual([]);
    const tttState = tttRoom.state as TicTacToeState;
    expect(tttState.board).toHaveLength(9);
    expect(tttState.board[4]).toBe('X');
    expect(tttState.board[0]).toBeNull();

    // 2. Cross Math serialization + null grid restoration
    const crossRoom: GameRoom = {
      code: 'MATHRT',
      gameId: 'cross-math',
      isPrivate: true,
      maxPlayers: 14,
      options: { crossDifficulty: 'easy' },
      status: 'active',
      countdown: 0,
      players: [
        { playerId: 'h', name: 'Host', role: 'host', ready: true, connected: true, disconnectedAt: undefined },
        { playerId: 'g', name: 'Guest', role: 'guest', ready: true, connected: true },
      ],
      winnerRole: null,
      rematchVotes: [],
      state: createInitialGameState('cross-math', { crossDifficulty: 'easy' }),
      createdAt: 2000,
    };
    initializeRaceRun(crossRoom);
    const serialized = serializeRoomForRtdb(crossRoom);
    expect(JSON.stringify(serialized)).not.toContain('undefined');
    const restoredCross = normalizeRoomFromRtdb(serialized)!;
    const restoredState = restoredCross.state as CrossMathRaceState;
    expect(restoredState.puzzle.grid.length).toBe(restoredState.puzzle.rows);
    expect(restoredState.puzzle.grid[0].length).toBe(restoredState.puzzle.cols);

    // 3. Pixel Pong merges separate paddle paths cleanly
    const pongNorm = normalizeRoomFromRtdb({
      code: 'PONG99',
      gameId: 'pixel-pong',
      isPrivate: false,
      maxPlayers: 2,
      status: 'active',
      countdown: 0,
      players: {
        p1: { playerId: 'p1', name: 'Host', role: 'host', ready: true, connected: true },
      },
      paddles: { host: 92, guest: 210 },
      state: { ballX: 250, ballY: 140, p1Score: 3, p2Score: 2, status: 'active' },
      createdAt: 3000,
    })!;
    const pongState = pongNorm.state as PongRoomState;
    expect(pongState.p1Y).toBe(92);
    expect(pongState.p2Y).toBe(210);
    expect(pongState.p1Score).toBe(3);
  });

  it('flattens nested arrays for Firestore multiplayer documents and restores them faithfully', () => {
    const assertNoNestedArrays = (node: unknown, insideArray = false): void => {
      if (Array.isArray(node)) {
        expect(insideArray).toBe(false);
        for (const item of node) {
          assertNoNestedArrays(item, true);
        }
        return;
      }
      if (node && typeof node === 'object') {
        for (const val of Object.values(node as Record<string, unknown>)) {
          assertNoNestedArrays(val, false);
        }
      }
    };

    const dotsRoom: GameRoom = {
      code: 'DOTFS1',
      gameId: 'dots-and-boxes',
      isPrivate: true,
      maxPlayers: 2,
      options: { dotsSize: 5 },
      status: 'active',
      countdown: 0,
      players: [
        { playerId: 'h', name: 'Host', role: 'host', ready: true, connected: true, joinedAt: 1 },
        { playerId: 'g', name: 'Guest', role: 'guest', ready: true, connected: true, joinedAt: 2 },
      ],
      winnerRole: null,
      rematchVotes: [],
      state: createInitialGameState('dots-and-boxes', { dotsSize: 5 }),
      createdAt: 4000,
    };
    const fsDots = serializeRoomForFirestore(dotsRoom);
    assertNoNestedArrays(fsDots);
    const restoredDots = normalizeRoomFromRtdb(fsDots)!;
    expect((restoredDots.state as { hEdges: number[][] }).hEdges.length).toBe(6);
    expect((restoredDots.state as { hEdges: number[][] }).hEdges[0].length).toBe(5);

    const crossRoom: GameRoom = {
      code: 'CMFS14',
      gameId: 'cross-math',
      isPrivate: true,
      maxPlayers: 14,
      options: { crossDifficulty: 'medium' },
      status: 'active',
      countdown: 0,
      players: [
        { playerId: 'h', name: 'Host', role: 'host', ready: true, connected: true, joinedAt: 1 },
        { playerId: 'g', name: 'Guest', role: 'guest', ready: true, connected: true, joinedAt: 2 },
      ],
      winnerRole: null,
      rematchVotes: [],
      state: createInitialGameState('cross-math', { crossDifficulty: 'medium' }),
      createdAt: 5000,
    };
    initializeRaceRun(crossRoom);
    const fsCross = serializeRoomForFirestore(crossRoom);
    assertNoNestedArrays(fsCross);
    const restoredCross = normalizeRoomFromRtdb(fsCross)!;
    const cmState = restoredCross.state as CrossMathRaceState;
    expect(cmState.puzzle.grid.length).toBe(cmState.puzzle.rows);
    expect(cmState.puzzle.equations[0].cells[0]).toHaveLength(2);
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
