import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Pause, Play, RotateCcw } from 'lucide-react';
import { useGameSdkBridge, type GameComponentProps, type GameLifecycleStatus } from '../sdk/ArcadeGameSDK';
import { soundFx } from '../sdk/soundFx';

const W = 600;
const H = 280;
const GROUND_Y = 225;

interface Obstacle { x: number; w: number; h: number; aerial: boolean; }
interface Coin { x: number; y: number; collected: boolean; }

export const PixelRunnerGame: React.FC<GameComponentProps> = ({
  metadata,
  onRegisterSdk,
  onScoreUpdate,
  onMatchFinish,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [status, setStatus] = useState<GameLifecycleStatus>('IDLE');
  const [hud, setHud] = useState({ score: 0, multiplier: 1, coins: 0 });

  const stateRef = useRef({
    y: GROUND_Y - 44,
    vy: 0,
    sliding: false,
    slideUntil: 0,
    obstacles: [] as Obstacle[],
    coins: [] as Coin[],
    speed: 5,
    distance: 0,
    coinCount: 0,
    multiplier: 1,
    spawnTimer: 0,
  });
  const statusRef = useRef<GameLifecycleStatus>('IDLE');
  const startTimeRef = useRef(Date.now());

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const s = stateRef.current;

    ctx.fillStyle = '#FFFDF5';
    ctx.fillRect(0, 0, W, H);

    // Ground
    ctx.fillStyle = '#171717';
    ctx.fillRect(0, GROUND_Y, W, 4);
    ctx.fillStyle = '#B7F7A8';
    ctx.fillRect(0, GROUND_Y + 4, W, H - GROUND_Y - 4);

    // Coins
    for (const c of s.coins) {
      if (c.collected) continue;
      ctx.fillStyle = '#FFE14D';
      ctx.beginPath();
      ctx.arc(c.x, c.y, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#171717';
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    // Obstacles
    for (const o of s.obstacles) {
      ctx.fillStyle = o.aerial ? '#6685FF' : '#FF70A6';
      const oy = o.aerial ? GROUND_Y - 68 : GROUND_Y - o.h;
      ctx.fillRect(o.x, oy, o.w, o.h);
      ctx.strokeStyle = '#171717';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(o.x, oy, o.w, o.h);
    }

    // Runner
    const ph = s.sliding ? 22 : 44;
    const py = s.sliding ? GROUND_Y - 22 : s.y;
    ctx.fillStyle = '#FFE14D';
    ctx.fillRect(68, py, 32, ph);
    ctx.strokeStyle = '#171717';
    ctx.lineWidth = 3;
    ctx.strokeRect(68, py, 32, ph);
    ctx.fillStyle = '#171717';
    ctx.fillRect(88, py + 6, 6, 6);
  }, []);

  const jump = useCallback(() => {
    if (statusRef.current !== 'PLAYING') return;
    const s = stateRef.current;
    if (s.y >= GROUND_Y - 45) {
      s.vy = -12.5;
      s.sliding = false;
      soundFx.move();
    }
  }, []);

  const slide = useCallback(() => {
    if (statusRef.current !== 'PLAYING') return;
    const s = stateRef.current;
    s.sliding = true;
    s.slideUntil = Date.now() + 480;
    if (s.y < GROUND_Y - 44) s.vy = Math.max(s.vy, 7);
    soundFx.move();
  }, []);

  const startRun = useCallback(() => {
    stateRef.current = {
      y: GROUND_Y - 44,
      vy: 0,
      sliding: false,
      slideUntil: 0,
      obstacles: [],
      coins: [],
      speed: 5.2,
      distance: 0,
      coinCount: 0,
      multiplier: 1,
      spawnTimer: 40,
    };
    startTimeRef.current = Date.now();
    statusRef.current = 'PLAYING';
    setStatus('PLAYING');
    setHud({ score: 0, multiplier: 1, coins: 0 });
    onScoreUpdate(0);
    draw();
  }, [draw, onScoreUpdate]);

  useGameSdkBridge({
    metadata,
    status,
    score: hud.score,
    onStart: startRun,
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
      if (['ArrowUp', 'ArrowDown', ' '].includes(e.key)) e.preventDefault();
      if (e.key === 'ArrowUp' || e.key === ' ' || e.key === 'w') jump();
      else if (e.key === 'ArrowDown' || e.key === 's') slide();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [jump, slide]);

  useEffect(() => {
    draw();
    if (status !== 'PLAYING') return;
    let rafId = 0;

    const tick = () => {
      if (statusRef.current !== 'PLAYING') return;
      const s = stateRef.current;
      const now = Date.now();

      if (s.sliding && now > s.slideUntil) s.sliding = false;

      // Gravity
      s.vy += 0.68;
      s.y = Math.min(GROUND_Y - 44, s.y + s.vy);
      if (s.y >= GROUND_Y - 44) s.vy = 0;

      // Speed & distance
      s.speed = Math.min(11.5, 5.2 + s.distance / 1600);
      s.distance += s.speed * 0.25;

      // Spawning
      s.spawnTimer -= 1;
      if (s.spawnTimer <= 0) {
        const aerial = Math.random() < 0.3;
        s.obstacles.push({
          x: W + 20,
          w: aerial ? 36 : 24 + Math.floor(Math.random() * 14),
          h: aerial ? 30 : 32 + Math.floor(Math.random() * 16),
          aerial,
        });
        if (Math.random() < 0.7) {
          s.coins.push({ x: W + 110, y: GROUND_Y - (aerial ? 25 : 70), collected: false });
        }
        s.spawnTimer = Math.max(46, Math.floor(85 - s.speed * 3 + Math.random() * 35));
      }

      // Move entities
      for (const o of s.obstacles) o.x -= s.speed;
      for (const c of s.coins) c.x -= s.speed;
      s.obstacles = s.obstacles.filter((o) => o.x + o.w > -20);
      s.coins = s.coins.filter((c) => c.x > -20 && !c.collected);

      const pBox = {
        x: 68,
        y: s.sliding ? GROUND_Y - 22 : s.y,
        w: 32,
        h: s.sliding ? 22 : 44,
      };

      for (const c of s.coins) {
        if (!c.collected && Math.abs(c.x - (pBox.x + 16)) < 24 && Math.abs(c.y - (pBox.y + pBox.h / 2)) < 24) {
          c.collected = true;
          s.coinCount += 1;
          s.multiplier = 1 + Math.floor(s.coinCount / 5) * 0.5;
          soundFx.score();
        }
      }

      for (const o of s.obstacles) {
        const oy = o.aerial ? GROUND_Y - 68 : GROUND_Y - o.h;
        const overlap =
          pBox.x + 4 < o.x + o.w &&
          pBox.x + pBox.w - 4 > o.x &&
          pBox.y + 4 < oy + o.h &&
          pBox.y + pBox.h - 4 > oy;
        if (overlap) {
          const finalScore = Math.floor(s.distance * s.multiplier + s.coinCount * 25);
          statusRef.current = 'GAME_OVER';
          setStatus('GAME_OVER');
          soundFx.gameOver();
          setHud({ score: finalScore, multiplier: s.multiplier, coins: s.coinCount });
          onScoreUpdate(finalScore);
          onMatchFinish({
            score: finalScore,
            durationSec: (Date.now() - startTimeRef.current) / 1000,
            won: finalScore >= 500,
            mode: 'single',
          });
          draw();
          return;
        }
      }

      const curScore = Math.floor(s.distance * s.multiplier + s.coinCount * 25);
      setHud({ score: curScore, multiplier: s.multiplier, coins: s.coinCount });
      onScoreUpdate(curScore);
      draw();
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [status, draw, onMatchFinish, onScoreUpdate]);

  return (
    <div className="w-full flex flex-col items-center gap-4">
      <div className="flex w-full max-w-[600px] md:max-w-[740px] lg:max-w-[880px] items-center justify-between nb-border-2 bg-[#FFFDF5] px-4 py-2.5 font-mono text-sm md:text-base">
        <span>SCORE: <strong className="tabular-nums">{hud.score}</strong></span>
        <span>COINS: <strong className="tabular-nums">{hud.coins}</strong></span>
        <span>MULT: <strong className="tabular-nums">{hud.multiplier}x</strong></span>
      </div>

      <div className="relative nb-border nb-shadow w-full max-w-[600px] md:max-w-[740px] lg:max-w-[880px]">
        <canvas ref={canvasRef} width={W} height={H} className="block w-full h-auto" />
        {status !== 'PLAYING' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#171717]/85 p-6 text-center text-white">
            <h3 className="font-display text-2xl text-[#FFE14D] mb-2">
              {status === 'IDLE' ? 'PIXEL RUNNER' : status === 'PAUSED' ? 'PAUSED' : 'CRASHED'}
            </h3>
            {status === 'GAME_OVER' && <p className="font-mono text-sm mb-4">Distance Score: {hud.score}</p>}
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
                onClick={startRun}
                className="nb-btn bg-[#FFE14D] text-[#171717] px-5 py-2.5 font-bold flex items-center gap-2"
              >
                {status === 'IDLE' ? <Play className="w-4 h-4" /> : <RotateCcw className="w-4 h-4" />}
                {status === 'IDLE' ? 'Start Run' : 'Run Again'}
              </button>
            )}
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-center gap-3">
        <button onClick={jump} className="nb-btn bg-[#B7F7A8] px-5 py-2.5 text-sm font-bold flex items-center gap-2">
          <ArrowUp className="w-4 h-4" /> Jump
        </button>
        <button onClick={slide} className="nb-btn bg-[#6685FF] text-white px-5 py-2.5 text-sm font-bold flex items-center gap-2">
          <ArrowDown className="w-4 h-4" /> Slide
        </button>
        <button
          onClick={() => {
            if (status === 'PLAYING') {
              statusRef.current = 'PAUSED';
              setStatus('PAUSED');
            } else if (status === 'PAUSED') {
              statusRef.current = 'PLAYING';
              setStatus('PLAYING');
            } else startRun();
          }}
          className="nb-btn bg-white px-4 py-2.5 text-sm font-bold flex items-center gap-2"
        >
          {status === 'PLAYING' ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
          {status === 'PLAYING' ? 'Pause' : 'Resume'}
        </button>
        <button onClick={startRun} className="nb-btn bg-[#FFE14D] px-4 py-2.5 text-sm font-bold flex items-center gap-2">
          <RotateCcw className="w-4 h-4" /> Restart
        </button>
      </div>
    </div>
  );
};
