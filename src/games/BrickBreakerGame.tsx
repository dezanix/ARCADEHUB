import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Pause, Play, RotateCcw } from 'lucide-react';
import { useGameSdkBridge, type GameComponentProps, type GameLifecycleStatus } from '../sdk/ArcadeGameSDK';
import { soundFx } from '../sdk/soundFx';

const W = 520;
const H = 400;

interface Brick { x: number; y: number; w: number; h: number; hp: number; color: string; }
interface Drop { x: number; y: number; kind: 'wide' | 'life'; }

function buildLevelBricks(level: number): Brick[] {
  const cols = 8;
  const rows = Math.min(6, 3 + level);
  const colors = ['#FF70A6', '#FFE14D', '#6685FF', '#B7F7A8', '#FF70A6', '#FFE14D'];
  const bricks: Brick[] = [];
  const bw = 54;
  const bh = 18;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      bricks.push({
        x: 20 + c * 61,
        y: 38 + r * 26,
        w: bw,
        h: bh,
        hp: level >= 2 && r === 0 ? 2 : 1,
        color: colors[r % colors.length],
      });
    }
  }
  return bricks;
}

export const BrickBreakerGame: React.FC<GameComponentProps> = ({
  metadata,
  onRegisterSdk,
  onScoreUpdate,
  onMatchFinish,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [status, setStatus] = useState<GameLifecycleStatus>('IDLE');
  const [hud, setHud] = useState({ score: 0, lives: 3, level: 1 });

  const stateRef = useRef({
    paddleX: W / 2 - 48,
    paddleW: 96,
    wideUntil: 0,
    ballX: W / 2,
    ballY: H - 56,
    vx: 3.8,
    vy: -4.2,
    bricks: buildLevelBricks(1),
    drops: [] as Drop[],
    score: 0,
    lives: 3,
    level: 1,
  });
  const keysRef = useRef<Record<string, boolean>>({});
  const statusRef = useRef<GameLifecycleStatus>('IDLE');
  const startTimeRef = useRef(Date.now());

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const s = stateRef.current;

    ctx.fillStyle = '#171717';
    ctx.fillRect(0, 0, W, H);

    // Bricks
    for (const b of s.bricks) {
      ctx.fillStyle = b.hp > 1 ? '#FFFFFF' : b.color;
      ctx.fillRect(b.x, b.y, b.w, b.h);
      ctx.strokeStyle = '#171717';
      ctx.lineWidth = 2;
      ctx.strokeRect(b.x, b.y, b.w, b.h);
    }

    // Power-up drops
    for (const d of s.drops) {
      ctx.fillStyle = d.kind === 'wide' ? '#FFE14D' : '#B7F7A8';
      ctx.fillRect(d.x - 10, d.y - 8, 20, 16);
      ctx.strokeStyle = '#FFFFFF';
      ctx.strokeRect(d.x - 10, d.y - 8, 20, 16);
    }

    // Paddle
    ctx.fillStyle = '#6685FF';
    ctx.fillRect(s.paddleX, H - 28, s.paddleW, 14);
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 2;
    ctx.strokeRect(s.paddleX, H - 28, s.paddleW, 14);

    // Ball
    ctx.fillStyle = '#FFE14D';
    ctx.beginPath();
    ctx.arc(s.ballX, s.ballY, 7, 0, Math.PI * 2);
    ctx.fill();
  }, []);

  const startGame = useCallback(() => {
    stateRef.current = {
      paddleX: W / 2 - 48,
      paddleW: 96,
      wideUntil: 0,
      ballX: W / 2,
      ballY: H - 56,
      vx: 3.8,
      vy: -4.2,
      bricks: buildLevelBricks(1),
      drops: [],
      score: 0,
      lives: 3,
      level: 1,
    };
    startTimeRef.current = Date.now();
    statusRef.current = 'PLAYING';
    setStatus('PLAYING');
    setHud({ score: 0, lives: 3, level: 1 });
    onScoreUpdate(0);
    draw();
  }, [draw, onScoreUpdate]);

  useGameSdkBridge({
    metadata,
    status,
    score: hud.score,
    level: hud.level,
    onStart: startGame,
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
    const down = (e: KeyboardEvent) => {
      if (['ArrowLeft', 'ArrowRight'].includes(e.key)) e.preventDefault();
      keysRef.current[e.key] = true;
    };
    const up = (e: KeyboardEvent) => {
      keysRef.current[e.key] = false;
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, []);

  useEffect(() => {
    draw();
    if (status !== 'PLAYING') return;
    let rafId = 0;

    const tick = () => {
      if (statusRef.current !== 'PLAYING') return;
      const s = stateRef.current;
      const now = Date.now();

      s.paddleW = s.wideUntil > now ? 136 : 96;
      if (keysRef.current['ArrowLeft'] || keysRef.current['a']) {
        s.paddleX = Math.max(4, s.paddleX - 6.5);
      }
      if (keysRef.current['ArrowRight'] || keysRef.current['d']) {
        s.paddleX = Math.min(W - s.paddleW - 4, s.paddleX + 6.5);
      }

      s.ballX += s.vx;
      s.ballY += s.vy;

      if (s.ballX <= 7 || s.ballX >= W - 7) {
        s.vx *= -1;
        s.ballX = Math.max(7, Math.min(W - 7, s.ballX));
        soundFx.move();
      }
      if (s.ballY <= 7) {
        s.vy *= -1;
        s.ballY = 8;
        soundFx.move();
      }

      // Paddle bounce
      if (
        s.vy > 0 &&
        s.ballY >= H - 35 &&
        s.ballY <= H - 16 &&
        s.ballX >= s.paddleX - 4 &&
        s.ballX <= s.paddleX + s.paddleW + 4
      ) {
        const hitRel = (s.ballX - (s.paddleX + s.paddleW / 2)) / (s.paddleW / 2);
        s.vx = hitRel * 5.6;
        s.vy = -Math.abs(s.vy);
        soundFx.hit();
      }

      // Brick collisions
      for (const b of s.bricks) {
        if (
          b.hp > 0 &&
          s.ballX + 6 >= b.x &&
          s.ballX - 6 <= b.x + b.w &&
          s.ballY + 6 >= b.y &&
          s.ballY - 6 <= b.y + b.h
        ) {
          b.hp -= 1;
          s.vy *= -1;
          if (b.hp <= 0) {
            s.score += 30 * s.level;
            soundFx.score();
            if (Math.random() < 0.16) {
              s.drops.push({
                x: b.x + b.w / 2,
                y: b.y + b.h / 2,
                kind: Math.random() < 0.65 ? 'wide' : 'life',
              });
            }
          } else {
            soundFx.hit();
          }
          break;
        }
      }
      s.bricks = s.bricks.filter((b) => b.hp > 0);

      // Power-ups
      for (const d of s.drops) {
        d.y += 2.6;
        if (d.y >= H - 32 && d.y <= H - 12 && d.x >= s.paddleX && d.x <= s.paddleX + s.paddleW) {
          if (d.kind === 'wide') s.wideUntil = now + 9000;
          else s.lives = Math.min(5, s.lives + 1);
          soundFx.win();
          d.y = H + 50;
        }
      }
      s.drops = s.drops.filter((d) => d.y < H + 20);

      // Next level
      if (s.bricks.length === 0) {
        s.level += 1;
        s.bricks = buildLevelBricks(s.level);
        s.ballX = W / 2;
        s.ballY = H - 56;
        s.vy = -Math.min(7, 4.2 + s.level * 0.4);
        soundFx.win();
      }

      // Missed ball
      if (s.ballY > H + 12) {
        s.lives -= 1;
        soundFx.hit();
        if (s.lives <= 0) {
          statusRef.current = 'GAME_OVER';
          setStatus('GAME_OVER');
          soundFx.gameOver();
          setHud({ score: s.score, lives: 0, level: s.level });
          onScoreUpdate(s.score);
          onMatchFinish({
            score: s.score,
            durationSec: (Date.now() - startTimeRef.current) / 1000,
            won: s.level > 1,
            mode: 'single',
          });
          draw();
          return;
        }
        s.ballX = s.paddleX + s.paddleW / 2;
        s.ballY = H - 56;
        s.vx = 3.6;
        s.vy = -4.2;
      }

      setHud({ score: s.score, lives: s.lives, level: s.level });
      onScoreUpdate(s.score);
      draw();
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [status, draw, onMatchFinish, onScoreUpdate]);

  const movePaddleToClientX = (clientX: number, rect: DOMRect) => {
    const rel = ((clientX - rect.left) / rect.width) * W - stateRef.current.paddleW / 2;
    stateRef.current.paddleX = Math.max(4, Math.min(W - stateRef.current.paddleW - 4, rel));
  };

  return (
    <div className="w-full flex flex-col items-center gap-4">
      <div className="flex w-full max-w-[520px] md:max-w-[660px] lg:max-w-[760px] items-center justify-between nb-border-2 bg-[#FFFDF5] px-4 py-2.5 font-mono text-sm md:text-base">
        <span>SCORE: <strong className="tabular-nums">{hud.score}</strong></span>
        <span>LEVEL: <strong className="tabular-nums">{hud.level}</strong></span>
        <span>LIVES: <strong className="tabular-nums">{hud.lives}</strong></span>
      </div>

      <div className="relative nb-border nb-shadow bg-[#171717] w-full max-w-[520px] md:max-w-[660px] lg:max-w-[760px]">
        <canvas
          ref={canvasRef}
          width={W}
          height={H}
          onMouseMove={(e) => {
            if (status === 'PLAYING') movePaddleToClientX(e.clientX, e.currentTarget.getBoundingClientRect());
          }}
          onTouchMove={(e) => {
            if (status === 'PLAYING' && e.touches[0]) {
              movePaddleToClientX(e.touches[0].clientX, e.currentTarget.getBoundingClientRect());
            }
          }}
          className="block w-full h-auto touch-none"
        />
        {status !== 'PLAYING' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#171717]/85 p-6 text-center text-white">
            <h3 className="font-display text-2xl text-[#FFE14D] mb-2">
              {status === 'IDLE' ? 'BRICK BREAKER' : status === 'PAUSED' ? 'PAUSED' : 'GAME OVER'}
            </h3>
            {status === 'GAME_OVER' && <p className="font-mono text-sm mb-4">Score: {hud.score} · Level {hud.level}</p>}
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
                onClick={startGame}
                className="nb-btn bg-[#FFE14D] text-[#171717] px-5 py-2.5 font-bold flex items-center gap-2"
              >
                {status === 'IDLE' ? <Play className="w-4 h-4" /> : <RotateCcw className="w-4 h-4" />}
                {status === 'IDLE' ? 'Start Smash' : 'Play Again'}
              </button>
            )}
          </div>
        )}
      </div>

      <div className="flex gap-3">
        <button
          onClick={() => {
            if (status === 'PLAYING') {
              statusRef.current = 'PAUSED';
              setStatus('PAUSED');
            } else if (status === 'PAUSED') {
              statusRef.current = 'PLAYING';
              setStatus('PLAYING');
            } else startGame();
          }}
          className="nb-btn bg-white px-4 py-2 text-sm font-bold flex items-center gap-2"
        >
          {status === 'PLAYING' ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
          {status === 'PLAYING' ? 'Pause' : status === 'PAUSED' ? 'Resume' : 'Start'}
        </button>
        <button onClick={startGame} className="nb-btn bg-[#FFE14D] px-4 py-2 text-sm font-bold flex items-center gap-2">
          <RotateCcw className="w-4 h-4" /> Restart
        </button>
      </div>
    </div>
  );
};
