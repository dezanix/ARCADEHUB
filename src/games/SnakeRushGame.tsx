import React, { useEffect, useRef, useState, useCallback } from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Pause, Play, RotateCcw } from 'lucide-react';
import { useGameSdkBridge, type GameComponentProps, type GameLifecycleStatus } from '../sdk/ArcadeGameSDK';
import { soundFx } from '../sdk/soundFx';

type Point = { x: number; y: number };
const GRID = 20;
const CELL = 28;

export const SnakeRushGame: React.FC<GameComponentProps> = ({
  metadata,
  onRegisterSdk,
  onScoreUpdate,
  onMatchFinish,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [status, setStatus] = useState<GameLifecycleStatus>('IDLE');
  const [score, setScore] = useState(0);
  const [bestScore, setBestScore] = useState(0);

  const snakeRef = useRef<Point[]>([
    { x: 10, y: 10 },
    { x: 9, y: 10 },
    { x: 8, y: 10 },
  ]);
  const dirRef = useRef<Point>({ x: 1, y: 0 });
  const nextDirRef = useRef<Point>({ x: 1, y: 0 });
  const foodRef = useRef<Point>({ x: 15, y: 10 });
  const scoreRef = useRef(0);
  const tickRef = useRef(0);
  const statusRef = useRef<GameLifecycleStatus>('IDLE');
  const startTimeRef = useRef<number>(Date.now());

  const spawnFood = (snake: Point[]): Point => {
    let candidate = { x: 5, y: 5 };
    for (let i = 0; i < 200; i++) {
      candidate = {
        x: Math.floor(Math.random() * GRID),
        y: Math.floor(Math.random() * GRID),
      };
      if (!snake.some((s) => s.x === candidate.x && s.y === candidate.y)) {
        return candidate;
      }
    }
    return candidate;
  };

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#171717';
    ctx.fillRect(0, 0, GRID * CELL, GRID * CELL);

    ctx.strokeStyle = '#262626';
    ctx.lineWidth = 1;
    for (let i = 0; i <= GRID; i++) {
      ctx.beginPath();
      ctx.moveTo(i * CELL, 0);
      ctx.lineTo(i * CELL, GRID * CELL);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i * CELL);
      ctx.lineTo(GRID * CELL, i * CELL);
      ctx.stroke();
    }

    // Food (Neobrutalist golden apple with leaf)
    const f = foodRef.current;
    const fx = f.x * CELL + CELL / 2;
    const fy = f.y * CELL + CELL / 2 + 1;
    ctx.save();
    ctx.beginPath();
    ctx.arc(fx, fy, CELL * 0.36, 0, Math.PI * 2);
    ctx.fillStyle = '#FFE14D';
    ctx.fill();
    ctx.lineWidth = 1.8;
    ctx.strokeStyle = '#FFFFFF';
    ctx.stroke();
    // Tiny green leaf on top
    ctx.beginPath();
    ctx.ellipse(fx + CELL * 0.1, fy - CELL * 0.36, CELL * 0.16, CELL * 0.09, -0.5, 0, Math.PI * 2);
    ctx.fillStyle = '#6EE7B7';
    ctx.fill();
    ctx.restore();

    const snake = snakeRef.current;

    // Draw body & tail from tail toward neck so head layers cleanly on top
    for (let idx = snake.length - 1; idx >= 1; idx--) {
      const seg = snake[idx];
      const cx = seg.x * CELL + CELL / 2;
      const cy = seg.y * CELL + CELL / 2;
      const isTail = idx === snake.length - 1;

      if (isTail && snake.length > 1) {
        const prev = snake[idx - 1];
        const angle = Math.atan2(prev.y - seg.y, prev.x - seg.x);
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(angle);
        ctx.beginPath();
        ctx.moveTo(-CELL * 0.44, 0);
        ctx.quadraticCurveTo(-CELL * 0.05, -CELL * 0.34, CELL * 0.44, -CELL * 0.34);
        ctx.lineTo(CELL * 0.44, CELL * 0.34);
        ctx.quadraticCurveTo(-CELL * 0.05, CELL * 0.34, -CELL * 0.44, 0);
        ctx.closePath();
        ctx.fillStyle = '#7CE86B';
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = '#111111';
        ctx.stroke();
        ctx.restore();
      } else {
        const r = CELL * 0.42;
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(cx - r, cy - r, r * 2, r * 2, CELL * 0.25);
        ctx.fillStyle = idx % 2 === 0 ? '#9CF58B' : '#7CE86B';
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = '#111111';
        ctx.stroke();

        // Subtle dorsal diamond/scale stripe
        ctx.fillStyle = '#49B843';
        ctx.beginPath();
        ctx.arc(cx, cy, CELL * 0.12, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    // Snake Head (stylized viper/serpent head oriented to movement direction)
    if (snake.length > 0) {
      const head = snake[0];
      const hx = head.x * CELL + CELL / 2;
      const hy = head.y * CELL + CELL / 2;
      const dir = dirRef.current;
      const angle = Math.atan2(dir.y, dir.x);
      const tongueExtend = (tickRef.current % 4 < 2 ? 0.35 : 0.22) * CELL;

      ctx.save();
      ctx.translate(hx, hy);
      ctx.rotate(angle);

      // Animated forked tongue sticking out the front snout
      ctx.strokeStyle = '#FF5C8D';
      ctx.lineWidth = 2.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(CELL * 0.42, 0);
      ctx.lineTo(CELL * 0.42 + tongueExtend, 0);
      ctx.lineTo(CELL * 0.42 + tongueExtend + CELL * 0.13, -CELL * 0.12);
      ctx.moveTo(CELL * 0.42 + tongueExtend, 0);
      ctx.lineTo(CELL * 0.42 + tongueExtend + CELL * 0.13, CELL * 0.12);
      ctx.stroke();

      // Tapered serpent head silhouette (wider jaw/cheeks at back, tapered rounded snout at front)
      ctx.beginPath();
      ctx.moveTo(CELL * 0.5, 0); // Snout tip
      ctx.bezierCurveTo(CELL * 0.5, -CELL * 0.34, CELL * 0.08, -CELL * 0.48, -CELL * 0.28, -CELL * 0.46);
      ctx.quadraticCurveTo(-CELL * 0.48, -CELL * 0.42, -CELL * 0.46, 0);
      ctx.quadraticCurveTo(-CELL * 0.48, CELL * 0.42, -CELL * 0.28, CELL * 0.46);
      ctx.bezierCurveTo(CELL * 0.08, CELL * 0.48, CELL * 0.5, CELL * 0.34, CELL * 0.5, 0);
      ctx.closePath();
      ctx.fillStyle = '#5FD857';
      ctx.fill();
      ctx.lineWidth = 2.2;
      ctx.strokeStyle = '#111111';
      ctx.stroke();

      // Head crest highlight
      ctx.beginPath();
      ctx.ellipse(-CELL * 0.12, 0, CELL * 0.22, CELL * 0.14, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#A8FA9B';
      ctx.fill();

      // Eyes (top & bottom relative to forward heading) with fierce vertical-ish pupils
      for (const eyeY of [-CELL * 0.25, CELL * 0.25]) {
        ctx.beginPath();
        ctx.ellipse(CELL * 0.04, eyeY, CELL * 0.155, CELL * 0.125, 0, 0, Math.PI * 2);
        ctx.fillStyle = '#FFE14D';
        ctx.fill();
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = '#111111';
        ctx.stroke();

        ctx.beginPath();
        ctx.ellipse(CELL * 0.08, eyeY, CELL * 0.065, CELL * 0.095, 0, 0, Math.PI * 2);
        ctx.fillStyle = '#111111';
        ctx.fill();
      }

      // Snout nostrils
      ctx.fillStyle = '#111111';
      ctx.beginPath();
      ctx.arc(CELL * 0.34, -CELL * 0.09, CELL * 0.045, 0, Math.PI * 2);
      ctx.arc(CELL * 0.34, CELL * 0.09, CELL * 0.045, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }
  }, []);

  const resetAndStart = useCallback(() => {
    const initialSnake = [
      { x: 10, y: 10 },
      { x: 9, y: 10 },
      { x: 8, y: 10 },
    ];
    snakeRef.current = initialSnake;
    dirRef.current = { x: 1, y: 0 };
    nextDirRef.current = { x: 1, y: 0 };
    foodRef.current = spawnFood(initialSnake);
    scoreRef.current = 0;
    startTimeRef.current = Date.now();
    statusRef.current = 'PLAYING';
    setScore(0);
    onScoreUpdate(0);
    setStatus('PLAYING');
    draw();
  }, [draw, onScoreUpdate]);

  const setDirection = useCallback((dx: number, dy: number) => {
    const cur = dirRef.current;
    if (cur.x + dx === 0 && cur.y + dy === 0) return;
    nextDirRef.current = { x: dx, y: dy };
  }, []);

  useGameSdkBridge({
    metadata,
    status,
    score,
    onStart: resetAndStart,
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
    draw();
  }, [draw]);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) {
        e.preventDefault();
      }
      if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') setDirection(0, -1);
      else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') setDirection(0, 1);
      else if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') setDirection(-1, 0);
      else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') setDirection(1, 0);
      else if (e.key === ' ') {
        if (statusRef.current === 'PLAYING') {
          statusRef.current = 'PAUSED';
          setStatus('PAUSED');
        } else if (statusRef.current === 'PAUSED') {
          statusRef.current = 'PLAYING';
          setStatus('PLAYING');
        }
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [setDirection]);

  useEffect(() => {
    if (status !== 'PLAYING') return;
    const speedMs = Math.max(62, 140 - Math.floor(score / 20) * 8);
    const timer = window.setInterval(() => {
      if (statusRef.current !== 'PLAYING') return;
      dirRef.current = nextDirRef.current;
      const head = snakeRef.current[0];
      const next: Point = { x: head.x + dirRef.current.x, y: head.y + dirRef.current.y };

      const hitWall = next.x < 0 || next.x >= GRID || next.y < 0 || next.y >= GRID;
      const hitSelf = snakeRef.current.some((s) => s.x === next.x && s.y === next.y);

      if (hitWall || hitSelf) {
        statusRef.current = 'GAME_OVER';
        setStatus('GAME_OVER');
        soundFx.gameOver();
        const durationSec = (Date.now() - startTimeRef.current) / 1000;
        onMatchFinish({ score: scoreRef.current, durationSec, won: scoreRef.current >= 50, mode: 'single' });
        return;
      }

      const nextSnake = [next, ...snakeRef.current];
      if (next.x === foodRef.current.x && next.y === foodRef.current.y) {
        scoreRef.current += 10;
        setScore(scoreRef.current);
        setBestScore((prev) => Math.max(prev, scoreRef.current));
        onScoreUpdate(scoreRef.current);
        soundFx.score();
        foodRef.current = spawnFood(nextSnake);
      } else {
        nextSnake.pop();
      }
      snakeRef.current = nextSnake;
      tickRef.current += 1;
      draw();
    }, speedMs);

    return () => window.clearInterval(timer);
  }, [status, score, draw, onMatchFinish, onScoreUpdate]);

  return (
    <div className="w-full flex flex-col items-center gap-4">
      <div className="flex w-full max-w-[380px] sm:max-w-[480px] md:max-w-[540px] lg:max-w-[580px] items-center justify-between bg-[#FFFDF5] nb-border-2 px-4 py-2.5 font-mono text-sm md:text-base">
        <span>SCORE: <strong className="tabular-nums">{score}</strong></span>
        <span>BEST: <strong className="tabular-nums">{bestScore}</strong></span>
        <span>SPEED: <strong className="tabular-nums">{1 + Math.floor(score / 20)}x</strong></span>
      </div>

      <div className="relative nb-border nb-shadow bg-[#171717] w-full max-w-[380px] sm:max-w-[480px] md:max-w-[540px] lg:max-w-[580px]">
        <canvas
          ref={canvasRef}
          width={GRID * CELL}
          height={GRID * CELL}
          className="block w-full h-auto"
        />
        {status !== 'PLAYING' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#171717]/85 p-6 text-center text-white">
            <h3 className="font-display text-2xl text-[#FFE14D] mb-2">
              {status === 'IDLE' ? 'SNAKE RUSH' : status === 'PAUSED' ? 'PAUSED' : 'GAME OVER'}
            </h3>
            {status === 'GAME_OVER' && (
              <p className="font-mono text-sm mb-4">Final Score: {score}</p>
            )}
            <div className="flex gap-3">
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
                  onClick={resetAndStart}
                  className="nb-btn bg-[#FFE14D] text-[#171717] px-5 py-2.5 font-bold flex items-center gap-2"
                >
                  {status === 'IDLE' ? <Play className="w-4 h-4" /> : <RotateCcw className="w-4 h-4" />}
                  {status === 'IDLE' ? 'Start Game' : 'Play Again'}
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      <div className="flex items-center gap-3">
        <button
          onClick={() => {
            if (status === 'PLAYING') {
              statusRef.current = 'PAUSED';
              setStatus('PAUSED');
            } else if (status === 'PAUSED') {
              statusRef.current = 'PLAYING';
              setStatus('PLAYING');
            } else {
              resetAndStart();
            }
          }}
          className="nb-btn bg-white px-4 py-2 text-sm font-bold flex items-center gap-2"
        >
          {status === 'PLAYING' ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
          {status === 'PLAYING' ? 'Pause' : status === 'PAUSED' ? 'Resume' : 'Start'}
        </button>
        <button
          onClick={resetAndStart}
          className="nb-btn bg-[#FFE14D] px-4 py-2 text-sm font-bold flex items-center gap-2"
        >
          <RotateCcw className="w-4 h-4" /> Restart
        </button>
      </div>

      {/* Touch D-Pad */}
      <div className="grid grid-cols-3 gap-2 w-44 md:hidden">
        <div />
        <button aria-label="Move Up" onClick={() => setDirection(0, -1)} className="nb-btn bg-white p-3 flex justify-center">
          <ArrowUp className="w-5 h-5" />
        </button>
        <div />
        <button aria-label="Move Left" onClick={() => setDirection(-1, 0)} className="nb-btn bg-white p-3 flex justify-center">
          <ArrowLeft className="w-5 h-5" />
        </button>
        <button aria-label="Move Down" onClick={() => setDirection(0, 1)} className="nb-btn bg-white p-3 flex justify-center">
          <ArrowDown className="w-5 h-5" />
        </button>
        <button aria-label="Move Right" onClick={() => setDirection(1, 0)} className="nb-btn bg-white p-3 flex justify-center">
          <ArrowRight className="w-5 h-5" />
        </button>
      </div>
    </div>
  );
};
