import React, { useEffect, useRef, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { useGameSdkBridge, type GameComponentProps, type GameLifecycleStatus } from '../sdk/ArcadeGameSDK';
import { soundFx } from '../sdk/soundFx';

type Cell = 'X' | 'O' | null;

const WIN_LINES = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
];

function evaluateWinner(board: Cell[]): { winner: 'X' | 'O' | 'DRAW' | null; line: number[] | null } {
  for (const line of WIN_LINES) {
    const [a, b, c] = line;
    if (board[a] && board[a] === board[b] && board[a] === board[c]) {
      return { winner: board[a], line };
    }
  }
  if (board.every((c) => c !== null)) return { winner: 'DRAW', line: null };
  return { winner: null, line: null };
}

function minimax(board: Cell[], isMax: boolean, depth: number): number {
  const { winner } = evaluateWinner(board);
  if (winner === 'O') return 10 - depth;
  if (winner === 'X') return depth - 10;
  if (winner === 'DRAW') return 0;

  if (isMax) {
    let best = -Infinity;
    for (let i = 0; i < 9; i++) {
      if (!board[i]) {
        board[i] = 'O';
        best = Math.max(best, minimax(board, false, depth + 1));
        board[i] = null;
      }
    }
    return best;
  } else {
    let best = Infinity;
    for (let i = 0; i < 9; i++) {
      if (!board[i]) {
        board[i] = 'X';
        best = Math.min(best, minimax(board, true, depth + 1));
        board[i] = null;
      }
    }
    return best;
  }
}

function chooseAiMove(board: Cell[], difficulty: 'easy' | 'medium' | 'hard'): number {
  const empty = board.map((v, i) => (v === null ? i : -1)).filter((i) => i !== -1);
  if (empty.length === 0) return -1;
  if (difficulty === 'easy' || (difficulty === 'medium' && Math.random() < 0.4)) {
    return empty[Math.floor(Math.random() * empty.length)];
  }
  let bestScore = -Infinity;
  let move = empty[0];
  for (const idx of empty) {
    board[idx] = 'O';
    const score = minimax(board, false, 0);
    board[idx] = null;
    if (score > bestScore) {
      bestScore = score;
      move = idx;
    }
  }
  return move;
}

export const TicTacToeGame: React.FC<GameComponentProps> = ({
  metadata,
  onRegisterSdk,
  onScoreUpdate,
  onMatchFinish,
  multiplayer,
}) => {
  const [board, setBoard] = useState<Cell[]>(Array(9).fill(null));
  const [turn, setTurn] = useState<'X' | 'O'>('X');
  const [mode, setMode] = useState<'ai' | 'local-2p'>(multiplayer ? 'local-2p' : 'ai');
  const [difficulty, setDifficulty] = useState<'easy' | 'medium' | 'hard'>('hard');
  const [history, setHistory] = useState<string[]>([]);
  const [winState, setWinState] = useState<{ winner: 'X' | 'O' | 'DRAW' | null; line: number[] | null }>({
    winner: null,
    line: null,
  });
  const [status, setStatus] = useState<GameLifecycleStatus>('PLAYING');
  const startTimeRef = useRef(Date.now());

  const resetBoard = () => {
    setBoard(Array(9).fill(null));
    setTurn('X');
    setWinState({ winner: null, line: null });
    setStatus('PLAYING');
    startTimeRef.current = Date.now();
  };

  useGameSdkBridge({
    metadata,
    status,
    score: winState.winner === 'X' ? 100 : 0,
    onStart: resetBoard,
    onPause: () => setStatus('PAUSED'),
    onResume: () => setStatus('PLAYING'),
    onRegisterSdk,
  });

  // Sync incoming multiplayer server state
  useEffect(() => {
    if (!multiplayer?.latestServerState) return;
    const remote = multiplayer.latestServerState as {
      board?: Cell[];
      turn?: 'X' | 'O';
      winner?: 'X' | 'O' | 'DRAW' | null;
      winLine?: number[] | null;
    };
    if (Array.isArray(remote.board)) setBoard(remote.board);
    if (remote.turn) setTurn(remote.turn);
    if (remote.winner !== undefined) {
      setWinState({ winner: remote.winner, line: remote.winLine ?? null });
      if (remote.winner) setStatus('GAME_OVER');
      else setStatus('PLAYING');
    }
  }, [multiplayer?.latestServerState]);

  const handleCellClick = (idx: number) => {
    if (winState.winner || board[idx] || status === 'PAUSED') return;

    if (multiplayer) {
      const mySymbol = multiplayer.playerRole === 'host' ? 'X' : 'O';
      if (turn !== mySymbol) return;
      multiplayer.sendAction({ type: 'ttt_move', index: idx });
      soundFx.move();
      return;
    }

    if (mode === 'ai' && turn === 'O') return;

    const next = [...board];
    next[idx] = turn;
    soundFx.move();
    const res = evaluateWinner(next);
    setBoard(next);

    if (res.winner) {
      setWinState(res);
      setStatus('GAME_OVER');
      const label = res.winner === 'DRAW' ? 'Draw' : `${res.winner} won`;
      setHistory((prev) => [`${label} (${mode})`, ...prev.slice(0, 4)]);
      const won = res.winner === 'X';
      if (won) {
        soundFx.win();
        onScoreUpdate(100);
      } else {
        soundFx.gameOver();
      }
      onMatchFinish({
        score: won ? 100 : res.winner === 'DRAW' ? 40 : 10,
        durationSec: (Date.now() - startTimeRef.current) / 1000,
        won,
        mode: mode === 'ai' ? 'single' : 'local-2p',
      });
    } else {
      setTurn(turn === 'X' ? 'O' : 'X');
    }
  };

  // AI Response
  useEffect(() => {
    if (multiplayer || mode !== 'ai' || turn !== 'O' || winState.winner) return;
    const t = setTimeout(() => {
      const next = [...board];
      const moveIdx = chooseAiMove(next, difficulty);
      if (moveIdx === -1) return;
      next[moveIdx] = 'O';
      soundFx.move();
      const res = evaluateWinner(next);
      setBoard(next);
      if (res.winner) {
        setWinState(res);
        setStatus('GAME_OVER');
        const label = res.winner === 'DRAW' ? 'Draw' : `${res.winner} won`;
        setHistory((prev) => [`${label} (vs ${difficulty} AI)`, ...prev.slice(0, 4)]);
        soundFx.gameOver();
        onMatchFinish({
          score: res.winner === 'DRAW' ? 40 : 10,
          durationSec: (Date.now() - startTimeRef.current) / 1000,
          won: false,
          mode: 'single',
        });
      } else {
        setTurn('X');
      }
    }, 360);
    return () => clearTimeout(t);
  }, [board, turn, mode, difficulty, winState.winner, multiplayer, onMatchFinish]);

  const myRoleSymbol = multiplayer ? (multiplayer.playerRole === 'host' ? 'X' : 'O') : null;

  return (
    <div className="w-full flex flex-col items-center gap-5">
      {!multiplayer && (
        <div className="flex flex-wrap items-center justify-center gap-2">
          <button
            onClick={() => {
              setMode('ai');
              resetBoard();
            }}
            className={`nb-btn px-4 py-1.5 text-sm font-bold ${mode === 'ai' ? 'bg-[#FFE14D]' : 'bg-white'}`}
          >
            vs AI
          </button>
          <button
            onClick={() => {
              setMode('local-2p');
              resetBoard();
            }}
            className={`nb-btn px-4 py-1.5 text-sm font-bold ${mode === 'local-2p' ? 'bg-[#FF70A6]' : 'bg-white'}`}
          >
            Local 2P
          </button>
          {mode === 'ai' && (
            <select
              aria-label="AI Difficulty"
              value={difficulty}
              onChange={(e) => setDifficulty(e.target.value as 'easy' | 'medium' | 'hard')}
              className="nb-border-2 bg-white px-3 py-1.5 text-sm font-bold"
            >
              <option value="easy">Easy AI</option>
              <option value="medium">Tactical AI</option>
              <option value="hard">Unbeatable AI</option>
            </select>
          )}
        </div>
      )}

      <div className="nb-border-2 bg-[#FFFDF5] px-5 py-2.5 font-mono text-sm md:text-base font-bold">
        {winState.winner ? (
          winState.winner === 'DRAW' ? (
            <span>Result: DRAW</span>
          ) : (
            <span>Winner: {winState.winner}</span>
          )
        ) : multiplayer ? (
          <span>
            You are {myRoleSymbol} · Turn: {turn} {turn === myRoleSymbol ? '(Your Move)' : '(Waiting)'}
          </span>
        ) : (
          <span>Current Turn: {turn}</span>
        )}
      </div>

      <div className="grid grid-cols-3 gap-3 md:gap-4 bg-[#171717] p-3 md:p-4 nb-border nb-shadow-lg">
        {board.map((cell, idx) => {
          const isWinCell = winState.line?.includes(idx);
          return (
            <button
              key={idx}
              onClick={() => handleCellClick(idx)}
              aria-label={`Square ${idx + 1}`}
              className={`w-24 h-24 sm:w-32 sm:h-32 md:w-36 md:h-36 lg:w-40 lg:h-40 flex items-center justify-center font-display text-5xl md:text-6xl nb-border-2 transition-colors ${
                isWinCell
                  ? 'bg-[#B7F7A8]'
                  : cell === 'X'
                    ? 'bg-[#FFE14D]'
                    : cell === 'O'
                      ? 'bg-[#FF70A6]'
                      : 'bg-white hover:bg-[#FFFDF5]'
              }`}
            >
              {cell}
            </button>
          );
        })}
      </div>

      <div className="flex gap-3">
        {multiplayer ? (
          winState.winner && (
            <button
              onClick={() => multiplayer.onRematchRequest?.()}
              className="nb-btn bg-[#FFE14D] px-5 py-2 font-bold text-sm flex items-center gap-2"
            >
              <RotateCcw className="w-4 h-4" /> Request Rematch
            </button>
          )
        ) : (
          <button
            onClick={resetBoard}
            className="nb-btn bg-[#FFE14D] px-5 py-2 font-bold text-sm flex items-center gap-2"
          >
            <RotateCcw className="w-4 h-4" /> New Round
          </button>
        )}
      </div>

      {history.length > 0 && (
        <div className="w-full max-w-xs nb-border-2 bg-white p-3">
          <div className="font-mono text-xs font-bold mb-1">RECENT ROUNDS</div>
          <ul className="space-y-1 text-xs font-mono text-neutral-700">
            {history.map((h, i) => (
              <li key={i}>{h}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
};
