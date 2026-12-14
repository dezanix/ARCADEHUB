import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, Pause, Play, RotateCw, RotateCcw, Save } from 'lucide-react';
import { useGameSdkBridge, type GameComponentProps, type GameLifecycleStatus } from '../sdk/ArcadeGameSDK';
import { soundFx } from '../sdk/soundFx';

const COLS = 10;
const ROWS = 20;
const CELL = 30;

const SHAPES: { matrix: number[][]; color: string }[] = [
  { matrix: [[1, 1, 1, 1]], color: '#6685FF' },
  { matrix: [[1, 1], [1, 1]], color: '#FFE14D' },
  { matrix: [[0, 1, 0], [1, 1, 1]], color: '#FF70A6' },
  { matrix: [[0, 1, 1], [1, 1, 0]], color: '#B7F7A8' },
  { matrix: [[1, 1, 0], [0, 1, 1]], color: '#FF70A6' },
  { matrix: [[1, 0, 0], [1, 1, 1]], color: '#6685FF' },
  { matrix: [[0, 0, 1], [1, 1, 1]], color: '#FFE14D' },
];

type Board = (string | null)[][];

function emptyBoard(): Board {
  return Array.from({ length: ROWS }, () => Array<string | null>(COLS).fill(null));
}

function rotateMatrix(mat: number[][]): number[][] {
  return mat[0].map((_, c) => mat.map((row) => row[c]).reverse());
}

export const BlockMasterGame: React.FC<GameComponentProps> = ({
  metadata,
  savedState,
  onRegisterSdk,
  onScoreUpdate,
  onSaveSnapshot,
  onMatchFinish,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [status, setStatus] = useState<GameLifecycleStatus>('IDLE');
  const [stats, setStats] = useState({ score: 0, lines: 0, level: 1 });

  const stateRef = useRef({
    board: emptyBoard(),
    piece: { matrix: SHAPES[0].matrix, color: SHAPES[0].color, x: 3, y: 0 },
    nextIdx: 1,
    score: 0,
    lines: 0,
    level: 1,
  });
  const statusRef = useRef<GameLifecycleStatus>('IDLE');
  const startTimeRef = useRef(Date.now());

  const collides = (board: Board, matrix: number[][], ox: number, oy: number) => {
    for (let r = 0; r < matrix.length; r++) {
      for (let c = 0; c < matrix[r].length; c++) {
        if (!matrix[r][c]) continue;
        const nx = ox + c;
        const ny = oy + r;
        if (nx < 0 || nx >= COLS || ny >= ROWS) return true;
        if (ny >= 0 && board[ny][nx]) return true;
      }
    }
    return false;
  };

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const s = stateRef.current;

    ctx.fillStyle = '#171717';
    ctx.fillRect(0, 0, COLS * CELL, ROWS * CELL);

    ctx.strokeStyle = '#262626';
    ctx.lineWidth = 1;
    for (let x = 0; x <= COLS; x++) {
      ctx.beginPath();
      ctx.moveTo(x * CELL, 0);
      ctx.lineTo(x * CELL, ROWS * CELL);
      ctx.stroke();
    }
    for (let y = 0; y <= ROWS; y++) {
      ctx.beginPath();
      ctx.moveTo(0, y * CELL);
      ctx.lineTo(COLS * CELL, y * CELL);
      ctx.stroke();
    }

    // Locked blocks
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const col = s.board[r][c];
        if (col) {
          ctx.fillStyle = col;
          ctx.fillRect(c * CELL + 1, r * CELL + 1, CELL - 2, CELL - 2);
          ctx.strokeStyle = '#171717';
          ctx.strokeRect(c * CELL + 1, r * CELL + 1, CELL - 2, CELL - 2);
        }
      }
    }

    // Active piece
    const { matrix, color, x, y } = s.piece;
    for (let r = 0; r < matrix.length; r++) {
      for (let c = 0; c < matrix[r].length; c++) {
        if (matrix[r][c] && y + r >= 0) {
          ctx.fillStyle = color;
          ctx.fillRect((x + c) * CELL + 1, (y + r) * CELL + 1, CELL - 2, CELL - 2);
          ctx.strokeStyle = '#FFFFFF';
          ctx.strokeRect((x + c) * CELL + 1, (y + r) * CELL + 1, CELL - 2, CELL - 2);
        }
      }
    }
  }, []);

  const spawnPiece = useCallback(() => {
    const s = stateRef.current;
    const shape = SHAPES[s.nextIdx];
    s.nextIdx = Math.floor(Math.random() * SHAPES.length);
    const px = Math.floor((COLS - shape.matrix[0].length) / 2);
    s.piece = { matrix: shape.matrix, color: shape.color, x: px, y: 0 };
    if (collides(s.board, s.piece.matrix, s.piece.x, s.piece.y)) {
      statusRef.current = 'GAME_OVER';
      setStatus('GAME_OVER');
      soundFx.gameOver();
      onMatchFinish({
        score: s.score,
        durationSec: (Date.now() - startTimeRef.current) / 1000,
        won: s.score >= 1000,
        mode: 'single',
      });
    }
  }, [onMatchFinish]);

  const lockAndClear = useCallback(() => {
    const s = stateRef.current;
    const { matrix, color, x, y } = s.piece;
    for (let r = 0; r < matrix.length; r++) {
      for (let c = 0; c < matrix[r].length; c++) {
        if (matrix[r][c] && y + r >= 0 && y + r < ROWS) {
          s.board[y + r][x + c] = color;
        }
      }
    }

    let cleared = 0;
    s.board = s.board.filter((row) => {
      if (row.every((cell) => cell !== null)) {
        cleared += 1;
        return false;
      }
      return true;
    });
    while (s.board.length < ROWS) {
      s.board.unshift(Array<string | null>(COLS).fill(null));
    }

    if (cleared > 0) {
      const pts = [0, 100, 300, 500, 800][cleared] ?? 800;
      s.score += pts * s.level;
      s.lines += cleared;
      s.level = Math.floor(s.lines / 6) + 1;
      soundFx.score();
    } else {
      s.score += 10;
      soundFx.move();
    }

    setStats({ score: s.score, lines: s.lines, level: s.level });
    onScoreUpdate(s.score);
    spawnPiece();
    draw();
  }, [draw, onScoreUpdate, spawnPiece]);

  const move = useCallback(
    (dx: number, dy: number) => {
      if (statusRef.current !== 'PLAYING') return;
      const s = stateRef.current;
      if (!collides(s.board, s.piece.matrix, s.piece.x + dx, s.piece.y + dy)) {
        s.piece.x += dx;
        s.piece.y += dy;
        draw();
        return true;
      }
      if (dy === 1) {
        lockAndClear();
      }
      return false;
    },
    [draw, lockAndClear],
  );

  const rotate = useCallback(() => {
    if (statusRef.current !== 'PLAYING') return;
    const s = stateRef.current;
    const rotated = rotateMatrix(s.piece.matrix);
    for (const kick of [0, -1, 1, -2, 2]) {
      if (!collides(s.board, rotated, s.piece.x + kick, s.piece.y)) {
        s.piece.matrix = rotated;
        s.piece.x += kick;
        soundFx.move();
        draw();
        return;
      }
    }
  }, [draw]);

  const hardDrop = useCallback(() => {
    if (statusRef.current !== 'PLAYING') return;
    while (move(0, 1)) {
      // drop to bottom
    }
  }, [move]);

  const startFresh = useCallback(() => {
    const first = SHAPES[Math.floor(Math.random() * SHAPES.length)];
    stateRef.current = {
      board: emptyBoard(),
      piece: { matrix: first.matrix, color: first.color, x: 3, y: 0 },
      nextIdx: Math.floor(Math.random() * SHAPES.length),
      score: 0,
      lines: 0,
      level: 1,
    };
    startTimeRef.current = Date.now();
    statusRef.current = 'PLAYING';
    setStatus('PLAYING');
    setStats({ score: 0, lines: 0, level: 1 });
    onScoreUpdate(0);
    draw();
  }, [draw, onScoreUpdate]);

  useEffect(() => {
    if (savedState && Array.isArray(savedState.board)) {
      stateRef.current = {
        board: savedState.board as Board,
        piece: (savedState.piece as typeof stateRef.current.piece) ?? stateRef.current.piece,
        nextIdx: Number(savedState.nextIdx ?? 0),
        score: Number(savedState.score ?? 0),
        lines: Number(savedState.lines ?? 0),
        level: Number(savedState.level ?? 1),
      };
      setStats({
        score: stateRef.current.score,
        lines: stateRef.current.lines,
        level: stateRef.current.level,
      });
    }
    draw();
  }, [savedState, draw]);

  useGameSdkBridge({
    metadata,
    status,
    score: stats.score,
    level: stats.level,
    onStart: startFresh,
    onPause: () => {
      if (statusRef.current === 'PLAYING') {
        statusRef.current = 'PAUSED';
        setStatus('PAUSED');
      }
    },
    onResume: () => {
      if (statusRef.current === 'PAUSED') {
        statusRef.current = 'PLAYING';
        setStatus('PLAYING');
      }
    },
    onRegisterSdk,
  });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', ' '].includes(e.key)) {
        e.preventDefault();
      }
      if (e.key === 'ArrowLeft' || e.key === 'a') move(-1, 0);
      else if (e.key === 'ArrowRight' || e.key === 'd') move(1, 0);
      else if (e.key === 'ArrowDown' || e.key === 's') move(0, 1);
      else if (e.key === 'ArrowUp' || e.key === 'w') rotate();
      else if (e.key === ' ') hardDrop();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [move, rotate, hardDrop]);

  useEffect(() => {
    if (status !== 'PLAYING') return;
    const ms = Math.max(150, 620 - (stats.level - 1) * 60);
    const id = setInterval(() => move(0, 1), ms);
    return () => clearInterval(id);
  }, [status, stats.level, move]);

  return (
    <div className="w-full flex flex-col items-center gap-4">
      <div className="flex w-full max-w-[260px] sm:max-w-[290px] md:max-w-[310px] lg:max-w-[330px] items-center justify-between bg-[#FFFDF5] nb-border-2 px-4 py-2.5 font-mono text-sm md:text-base">
        <span>SCORE: <strong className="tabular-nums">{stats.score}</strong></span>
        <span>LINES: <strong className="tabular-nums">{stats.lines}</strong></span>
        <span>LVL: <strong className="tabular-nums">{stats.level}</strong></span>
      </div>

      <div className="relative nb-border nb-shadow bg-[#171717] w-[260px] sm:w-[290px] md:w-[310px] lg:w-[330px]">
        <canvas ref={canvasRef} width={COLS * CELL} height={ROWS * CELL} className="block w-full h-auto" />
        {status !== 'PLAYING' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#171717]/85 p-5 text-center text-white">
            <h3 className="font-display text-2xl text-[#FFE14D] mb-2">
              {status === 'IDLE' ? 'BLOCK MASTER' : status === 'PAUSED' ? 'PAUSED' : 'TOP OUT'}
            </h3>
            {status === 'GAME_OVER' && <p className="font-mono text-sm mb-4">Score: {stats.score}</p>}
            {status === 'PAUSED' ? (
              <button
                onClick={() => {
                  statusRef.current = 'PLAYING';
                  setStatus('PLAYING');
                }}
                className="nb-btn bg-[#B7F7A8] text-[#171717] px-5 py-2.5 font-bold flex items-center gap-2"
              >
                <Play className="w-4 h-4" /> Resume
              </button>
            ) : (
              <button
                onClick={startFresh}
                className="nb-btn bg-[#FFE14D] text-[#171717] px-5 py-2.5 font-bold flex items-center gap-2"
              >
                {status === 'IDLE' ? <Play className="w-4 h-4" /> : <RotateCcw className="w-4 h-4" />}
                {status === 'IDLE' ? 'Start Puzzle' : 'Play Again'}
              </button>
            )}
          </div>
        )}
      </div>

      <div className="flex flex-wrap justify-center gap-2">
        <button
          onClick={() => {
            if (status === 'PLAYING') {
              statusRef.current = 'PAUSED';
              setStatus('PAUSED');
            } else if (status === 'PAUSED') {
              statusRef.current = 'PLAYING';
              setStatus('PLAYING');
            } else {
              startFresh();
            }
          }}
          className="nb-btn bg-white px-4 py-2 text-sm font-bold flex items-center gap-2"
        >
          {status === 'PLAYING' ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
          {status === 'PLAYING' ? 'Pause' : status === 'PAUSED' ? 'Resume' : 'Start'}
        </button>
        <button
          onClick={() =>
            onSaveSnapshot(
              { ...stateRef.current },
              stateRef.current.score,
              `Level ${stateRef.current.level} · ${stateRef.current.lines} lines`,
            )
          }
          className="nb-btn bg-[#B7F7A8] px-4 py-2 text-sm font-bold flex items-center gap-2"
        >
          <Save className="w-4 h-4" /> Save
        </button>
        <button onClick={startFresh} className="nb-btn bg-[#FFE14D] px-4 py-2 text-sm font-bold flex items-center gap-2">
          <RotateCcw className="w-4 h-4" /> Restart
        </button>
      </div>

      <div className="flex items-center gap-2 md:hidden">
        <button onClick={() => move(-1, 0)} className="nb-btn bg-white p-3" aria-label="Left"><ArrowLeft className="w-5 h-5" /></button>
        <button onClick={rotate} className="nb-btn bg-[#6685FF] text-white p-3" aria-label="Rotate"><RotateCw className="w-5 h-5" /></button>
        <button onClick={() => move(0, 1)} className="nb-btn bg-white p-3" aria-label="Down"><ArrowDown className="w-5 h-5" /></button>
        <button onClick={() => move(1, 0)} className="nb-btn bg-white p-3" aria-label="Right"><ArrowRight className="w-5 h-5" /></button>
      </div>
    </div>
  );
};
