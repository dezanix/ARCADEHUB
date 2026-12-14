import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Crosshair, Pause, Play, RotateCcw } from 'lucide-react';
import { useGameSdkBridge, type GameComponentProps, type GameLifecycleStatus } from '../sdk/ArcadeGameSDK';
import { soundFx } from '../sdk/soundFx';

const W = 460;
const H = 520;

interface Bullet { x: number; y: number; vy: number; enemy?: boolean; }
interface Enemy { x: number; y: number; w: number; h: number; hp: number; maxHp: number; vx: number; isBoss?: boolean; }
interface PowerUp { x: number; y: number; kind: 'dual' | 'shield'; }

export const SpaceBlasterGame: React.FC<GameComponentProps> = ({
  metadata,
  onRegisterSdk,
  onScoreUpdate,
  onMatchFinish,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [status, setStatus] = useState<GameLifecycleStatus>('IDLE');
  const [hud, setHud] = useState({ score: 0, lives: 3, wave: 1, shield: false, dual: false });

  const stateRef = useRef({
    playerX: W / 2 - 20,
    bullets: [] as Bullet[],
    enemies: [] as Enemy[],
    powerUps: [] as PowerUp[],
    score: 0,
    lives: 3,
    wave: 1,
    dualUntil: 0,
    shield: false,
    lastShot: 0,
  });
  const keysRef = useRef<Record<string, boolean>>({});
  const statusRef = useRef<GameLifecycleStatus>('IDLE');
  const startTimeRef = useRef(Date.now());

  const spawnWave = (wave: number) => {
    const enemies: Enemy[] = [];
    if (wave % 3 === 0) {
      enemies.push({
        x: W / 2 - 48,
        y: 36,
        w: 96,
        h: 44,
        hp: 16 + wave * 3,
        maxHp: 16 + wave * 3,
        vx: 2.1,
        isBoss: true,
      });
    } else {
      const cols = 6;
      const rows = Math.min(4, 2 + Math.floor(wave / 2));
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          enemies.push({
            x: 42 + c * 64,
            y: 34 + r * 42,
            w: 34,
            h: 24,
            hp: wave > 3 ? 2 : 1,
            maxHp: wave > 3 ? 2 : 1,
            vx: 1.2 + wave * 0.22,
          });
        }
      }
    }
    stateRef.current.enemies = enemies;
  };

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const s = stateRef.current;

    ctx.fillStyle = '#171717';
    ctx.fillRect(0, 0, W, H);

    // Starfield grid accents
    ctx.fillStyle = '#333333';
    for (let i = 0; i < 24; i++) {
      ctx.fillRect((i * 73) % W, (i * 97 + s.wave * 13) % H, 2, 2);
    }

    // Player Ship
    const px = s.playerX;
    const py = H - 46;
    ctx.fillStyle = s.shield ? '#B7F7A8' : '#6685FF';
    ctx.beginPath();
    ctx.moveTo(px + 20, py);
    ctx.lineTo(px + 40, py + 28);
    ctx.lineTo(px, py + 28);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Bullets
    for (const b of s.bullets) {
      ctx.fillStyle = b.enemy ? '#FF70A6' : '#FFE14D';
      ctx.fillRect(b.x - 3, b.y - 6, 6, 12);
    }

    // PowerUps
    for (const p of s.powerUps) {
      ctx.fillStyle = p.kind === 'dual' ? '#FFE14D' : '#B7F7A8';
      ctx.fillRect(p.x - 10, p.y - 10, 20, 20);
      ctx.strokeStyle = '#171717';
      ctx.lineWidth = 2;
      ctx.strokeRect(p.x - 10, p.y - 10, 20, 20);
    }

    // Enemies
    for (const e of s.enemies) {
      ctx.fillStyle = e.isBoss ? '#FF70A6' : e.hp > 1 ? '#FFE14D' : '#B7F7A8';
      ctx.fillRect(e.x, e.y, e.w, e.h);
      ctx.strokeStyle = '#171717';
      ctx.lineWidth = 2;
      ctx.strokeRect(e.x, e.y, e.w, e.h);
      if (e.isBoss) {
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(e.x, e.y - 8, e.w, 4);
        ctx.fillStyle = '#FFE14D';
        ctx.fillRect(e.x, e.y - 8, (e.w * e.hp) / e.maxHp, 4);
      }
    }
  }, []);

  const startGame = useCallback(() => {
    stateRef.current = {
      playerX: W / 2 - 20,
      bullets: [],
      enemies: [],
      powerUps: [],
      score: 0,
      lives: 3,
      wave: 1,
      dualUntil: 0,
      shield: false,
      lastShot: 0,
    };
    spawnWave(1);
    startTimeRef.current = Date.now();
    statusRef.current = 'PLAYING';
    setStatus('PLAYING');
    setHud({ score: 0, lives: 3, wave: 1, shield: false, dual: false });
    onScoreUpdate(0);
    draw();
  }, [draw, onScoreUpdate]);

  useGameSdkBridge({
    metadata,
    status,
    score: hud.score,
    level: hud.wave,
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
    const onDown = (e: KeyboardEvent) => {
      if (['ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
      keysRef.current[e.key] = true;
    };
    const onUp = (e: KeyboardEvent) => {
      keysRef.current[e.key] = false;
    };
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    return () => {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
    };
  }, []);

  const fireShot = () => {
    const s = stateRef.current;
    const now = Date.now();
    if (now - s.lastShot < 180) return;
    s.lastShot = now;
    soundFx.move();
    if (s.dualUntil > now) {
      s.bullets.push({ x: s.playerX + 8, y: H - 52, vy: -8 });
      s.bullets.push({ x: s.playerX + 32, y: H - 52, vy: -8 });
    } else {
      s.bullets.push({ x: s.playerX + 20, y: H - 52, vy: -8 });
    }
  };

  useEffect(() => {
    draw();
    if (status !== 'PLAYING') return;

    let rafId = 0;
    const loop = () => {
      if (statusRef.current !== 'PLAYING') return;
      const s = stateRef.current;
      const keys = keysRef.current;
      const now = Date.now();

      if (keys['ArrowLeft'] || keys['a'] || keys['A']) {
        s.playerX = Math.max(8, s.playerX - 5.5);
      }
      if (keys['ArrowRight'] || keys['d'] || keys['D']) {
        s.playerX = Math.min(W - 48, s.playerX + 5.5);
      }
      if (keys[' ']) {
        fireShot();
      }

      // Move bullets
      s.bullets = s.bullets.filter((b) => b.y > -20 && b.y < H + 20);
      for (const b of s.bullets) b.y += b.vy;

      // Move powerUps
      s.powerUps = s.powerUps.filter((p) => p.y < H + 20);
      for (const p of s.powerUps) {
        p.y += 2.4;
        if (Math.abs(p.x - (s.playerX + 20)) < 26 && Math.abs(p.y - (H - 32)) < 26) {
          if (p.kind === 'dual') s.dualUntil = now + 8000;
          else s.shield = true;
          soundFx.win();
          p.y = H + 50;
        }
      }

      // Move enemies & enemy fire
      let edgeHit = false;
      for (const e of s.enemies) {
        e.x += e.vx;
        if (e.x <= 8 || e.x + e.w >= W - 8) edgeHit = true;
        if (Math.random() < (e.isBoss ? 0.035 : 0.004 + s.wave * 0.001)) {
          s.bullets.push({ x: e.x + e.w / 2, y: e.y + e.h, vy: 4.4, enemy: true });
        }
      }
      if (edgeHit) {
        for (const e of s.enemies) {
          e.vx *= -1;
          e.y += e.isBoss ? 8 : 14;
        }
      }

      // Bullet collisions
      for (const b of s.bullets) {
        if (b.enemy) {
          if (Math.abs(b.x - (s.playerX + 20)) < 18 && b.y >= H - 46 && b.y <= H - 18) {
            b.y = H + 100;
            if (s.shield) {
              s.shield = false;
              soundFx.hit();
            } else {
              s.lives -= 1;
              soundFx.hit();
            }
          }
        } else {
          for (const e of s.enemies) {
            if (e.hp > 0 && b.x >= e.x && b.x <= e.x + e.w && b.y >= e.y && b.y <= e.y + e.h) {
              e.hp -= 1;
              b.y = -100;
              if (e.hp <= 0) {
                s.score += e.isBoss ? 300 : 25;
                soundFx.score();
                if (Math.random() < 0.14) {
                  s.powerUps.push({
                    x: e.x + e.w / 2,
                    y: e.y + e.h / 2,
                    kind: Math.random() < 0.5 ? 'dual' : 'shield',
                  });
                }
              }
              break;
            }
          }
        }
      }

      s.enemies = s.enemies.filter((e) => e.hp > 0);
      const breached = s.enemies.some((e) => e.y + e.h >= H - 46);
      if (breached) {
        s.lives = 0;
      }

      if (s.lives <= 0) {
        statusRef.current = 'GAME_OVER';
        setStatus('GAME_OVER');
        soundFx.gameOver();
        setHud({
          score: s.score,
          lives: 0,
          wave: s.wave,
          shield: false,
          dual: false,
        });
        onScoreUpdate(s.score);
        onMatchFinish({
          score: s.score,
          durationSec: (Date.now() - startTimeRef.current) / 1000,
          won: s.score >= 500,
          mode: 'single',
        });
        draw();
        return;
      }

      if (s.enemies.length === 0) {
        s.wave += 1;
        spawnWave(s.wave);
        soundFx.win();
      }

      setHud({
        score: s.score,
        lives: s.lives,
        wave: s.wave,
        shield: s.shield,
        dual: s.dualUntil > now,
      });
      onScoreUpdate(s.score);
      draw();
      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [status, draw, onMatchFinish, onScoreUpdate]);

  return (
    <div className="w-full flex flex-col items-center gap-4">
      <div className="flex w-full max-w-[440px] sm:max-w-[500px] md:max-w-[540px] lg:max-w-[580px] items-center justify-between bg-[#FFFDF5] nb-border-2 px-4 py-2.5 font-mono text-xs sm:text-sm md:text-base">
        <span>SCORE: <strong className="tabular-nums">{hud.score}</strong></span>
        <span>WAVE: <strong className="tabular-nums">{hud.wave}</strong></span>
        <span>LIVES: <strong className="tabular-nums">{hud.lives}</strong></span>
        <span>{hud.shield ? 'SHIELD' : hud.dual ? 'DUAL' : 'STD'}</span>
      </div>

      <div className="relative nb-border nb-shadow bg-[#171717] w-full max-w-[440px] sm:max-w-[500px] md:max-w-[540px] lg:max-w-[580px]">
        <canvas ref={canvasRef} width={W} height={H} className="block w-full h-auto" />
        {status !== 'PLAYING' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#171717]/85 p-6 text-center text-white">
            <h3 className="font-display text-2xl text-[#FFE14D] mb-2">
              {status === 'IDLE' ? 'SPACE BLASTER' : status === 'PAUSED' ? 'PAUSED' : 'MISSION OVER'}
            </h3>
            {status === 'GAME_OVER' && <p className="font-mono text-sm mb-4">Final Score: {hud.score} · Wave {hud.wave}</p>}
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
                {status === 'IDLE' ? 'Launch Fighter' : 'Play Again'}
              </button>
            )}
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-center gap-3">
        <button
          onClick={() => {
            if (status === 'PLAYING') {
              statusRef.current = 'PAUSED';
              setStatus('PAUSED');
            } else if (status === 'PAUSED') {
              statusRef.current = 'PLAYING';
              setStatus('PLAYING');
            } else {
              startGame();
            }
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

      <div className="flex items-center gap-3 md:hidden">
        <button
          onTouchStart={() => (keysRef.current['ArrowLeft'] = true)}
          onTouchEnd={() => (keysRef.current['ArrowLeft'] = false)}
          onMouseDown={() => (keysRef.current['ArrowLeft'] = true)}
          onMouseUp={() => (keysRef.current['ArrowLeft'] = false)}
          className="nb-btn bg-white p-4"
          aria-label="Move Left"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <button onClick={fireShot} className="nb-btn bg-[#FF70A6] px-6 py-4 font-bold flex items-center gap-2">
          <Crosshair className="w-5 h-5" /> FIRE
        </button>
        <button
          onTouchStart={() => (keysRef.current['ArrowRight'] = true)}
          onTouchEnd={() => (keysRef.current['ArrowRight'] = false)}
          onMouseDown={() => (keysRef.current['ArrowRight'] = true)}
          onMouseUp={() => (keysRef.current['ArrowRight'] = false)}
          className="nb-btn bg-white p-4"
          aria-label="Move Right"
        >
          <ArrowRight className="w-5 h-5" />
        </button>
      </div>
    </div>
  );
};
