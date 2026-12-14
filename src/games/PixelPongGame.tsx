import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Pause, Play, RotateCcw } from 'lucide-react';
import { useGameSdkBridge, type GameComponentProps, type GameLifecycleStatus } from '../sdk/ArcadeGameSDK';
import { soundFx } from '../sdk/soundFx';

const W = 600;
const H = 380;
const PADDLE_H = 74;
const PADDLE_W = 12;
const WIN_SCORE = 7;

export const PixelPongGame: React.FC<GameComponentProps> = ({
  metadata,
  onRegisterSdk,
  onScoreUpdate,
  onMatchFinish,
  multiplayer,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [mode, setMode] = useState<'ai' | 'local-2p'>(multiplayer ? 'local-2p' : 'ai');
  const [status, setStatus] = useState<GameLifecycleStatus>('IDLE');
  const [countdown, setCountdown] = useState<number>(0);
  const [scores, setScores] = useState({ p1: 0, p2: 0 });
  const [winner, setWinner] = useState<string | null>(null);

  const stateRef = useRef({
    p1Y: H / 2 - PADDLE_H / 2,
    p2Y: H / 2 - PADDLE_H / 2,
    ballX: W / 2,
    ballY: H / 2,
    vx: 4.5,
    vy: 2.5,
    p1Score: 0,
    p2Score: 0,
  });
  const keysRef = useRef<Record<string, boolean>>({});
  const startTimeRef = useRef(Date.now());
  const statusRef = useRef<GameLifecycleStatus>('IDLE');

  const resetBall = (dir = 1) => {
    stateRef.current.ballX = W / 2;
    stateRef.current.ballY = H / 2;
    stateRef.current.vx = 4.6 * dir;
    stateRef.current.vy = (Math.random() * 4 - 2) || 1.8;
  };

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const s = stateRef.current;
    ctx.fillStyle = '#171717';
    ctx.fillRect(0, 0, W, H);

    // Center court line
    ctx.setLineDash([10, 10]);
    ctx.strokeStyle = '#404040';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(W / 2, 0);
    ctx.lineTo(W / 2, H);
    ctx.stroke();
    ctx.setLineDash([]);

    // P1 Paddle
    ctx.fillStyle = '#FFE14D';
    ctx.fillRect(18, s.p1Y, PADDLE_W, PADDLE_H);

    // P2 Paddle
    ctx.fillStyle = '#FF70A6';
    ctx.fillRect(W - 18 - PADDLE_W, s.p2Y, PADDLE_W, PADDLE_H);

    // Ball
    ctx.fillStyle = '#B7F7A8';
    ctx.fillRect(s.ballX - 7, s.ballY - 7, 14, 14);
  }, []);

  const startMatch = useCallback(() => {
    stateRef.current = {
      p1Y: H / 2 - PADDLE_H / 2,
      p2Y: H / 2 - PADDLE_H / 2,
      ballX: W / 2,
      ballY: H / 2,
      vx: 4.6,
      vy: 2.2,
      p1Score: 0,
      p2Score: 0,
    };
    setScores({ p1: 0, p2: 0 });
    setWinner(null);
    startTimeRef.current = Date.now();
    setCountdown(3);
    statusRef.current = 'PLAYING';
    setStatus('PLAYING');
    draw();
  }, [draw]);

  useGameSdkBridge({
    metadata,
    status,
    score: scores.p1 * 100,
    onStart: startMatch,
    onPause: () => {
      if (!multiplayer && statusRef.current === 'PLAYING') {
        statusRef.current = 'PAUSED';
        setStatus('PAUSED');
      }
    },
    onResume: () => {
      if (!multiplayer && statusRef.current === 'PAUSED') {
        statusRef.current = 'PLAYING';
        setStatus('PLAYING');
      }
    },
    onRegisterSdk,
  });

  // Countdown tick
  useEffect(() => {
    if (countdown <= 0) return;
    const t = setTimeout(() => setCountdown((c) => c - 1), 650);
    return () => clearTimeout(t);
  }, [countdown]);

  // Sync incoming multiplayer server state
  useEffect(() => {
    if (!multiplayer?.latestServerState) return;
    const remote = multiplayer.latestServerState as {
      p1Y?: number;
      p2Y?: number;
      ballX?: number;
      ballY?: number;
      p1Score?: number;
      p2Score?: number;
      status?: string;
      winnerName?: string | null;
    };
    if (typeof remote.p1Y === 'number') stateRef.current.p1Y = remote.p1Y;
    if (typeof remote.p2Y === 'number') stateRef.current.p2Y = remote.p2Y;
    if (typeof remote.ballX === 'number') stateRef.current.ballX = remote.ballX;
    if (typeof remote.ballY === 'number') stateRef.current.ballY = remote.ballY;
    if (typeof remote.p1Score === 'number' && typeof remote.p2Score === 'number') {
      stateRef.current.p1Score = remote.p1Score;
      stateRef.current.p2Score = remote.p2Score;
      setScores({ p1: remote.p1Score, p2: remote.p2Score });
    }
    if (remote.status === 'active') {
      statusRef.current = 'PLAYING';
      setStatus('PLAYING');
      setWinner(null);
    } else if (remote.status === 'finished') {
      statusRef.current = 'GAME_OVER';
      setStatus('GAME_OVER');
      setWinner(remote.winnerName ?? 'Match Complete');
    }
    draw();
  }, [multiplayer?.latestServerState, draw]);

  // Keyboard listener
  useEffect(() => {
    const onDown = (e: KeyboardEvent) => {
      if (['ArrowUp', 'ArrowDown', 'w', 's', 'W', 'S'].includes(e.key)) {
        e.preventDefault();
      }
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

  // Offline / Local simulation loop
  useEffect(() => {
    draw();
    if (multiplayer) {
      // Send local paddle controls to authoritative server
      const inputInterval = window.setInterval(() => {
        if (!multiplayer.connected) return;
        const keys = keysRef.current;
        const move =
          keys['w'] || keys['W'] || keys['ArrowUp']
            ? -1
            : keys['s'] || keys['S'] || keys['ArrowDown']
              ? 1
              : 0;
        if (move !== 0) {
          multiplayer.sendAction({ type: 'pong_move', dir: move });
        }
      }, 33);
      return () => clearInterval(inputInterval);
    }

    if (status !== 'PLAYING' || countdown > 0) return;

    let rafId = 0;
    const step = () => {
      if (statusRef.current !== 'PLAYING') return;
      const s = stateRef.current;
      const keys = keysRef.current;

      // P1 movement
      if (keys['w'] || keys['W'] || (mode === 'ai' && keys['ArrowUp'])) {
        s.p1Y = Math.max(0, s.p1Y - 6);
      }
      if (keys['s'] || keys['S'] || (mode === 'ai' && keys['ArrowDown'])) {
        s.p1Y = Math.min(H - PADDLE_H, s.p1Y + 6);
      }

      // P2 movement (AI or Local P2)
      if (mode === 'local-2p') {
        if (keys['ArrowUp']) s.p2Y = Math.max(0, s.p2Y - 6);
        if (keys['ArrowDown']) s.p2Y = Math.min(H - PADDLE_H, s.p2Y + 6);
      } else {
        const target = s.ballY - PADDLE_H / 2;
        const diff = target - s.p2Y;
        s.p2Y += Math.sign(diff) * Math.min(4.2, Math.abs(diff));
        s.p2Y = Math.max(0, Math.min(H - PADDLE_H, s.p2Y));
      }

      // Ball physics
      s.ballX += s.vx;
      s.ballY += s.vy;

      if (s.ballY <= 7 || s.ballY >= H - 7) {
        s.vy *= -1;
        s.ballY = Math.max(7, Math.min(H - 7, s.ballY));
        soundFx.move();
      }

      // Left paddle hit
      if (s.ballX <= 18 + PADDLE_W + 7 && s.ballX >= 18 && s.ballY >= s.p1Y - 6 && s.ballY <= s.p1Y + PADDLE_H + 6) {
        const rel = (s.ballY - (s.p1Y + PADDLE_H / 2)) / (PADDLE_H / 2);
        s.vx = Math.min(10, Math.abs(s.vx) * 1.06);
        s.vy = rel * 5.2;
        s.ballX = 18 + PADDLE_W + 8;
        soundFx.hit();
      }

      // Right paddle hit
      if (s.ballX >= W - 18 - PADDLE_W - 7 && s.ballX <= W - 18 && s.ballY >= s.p2Y - 6 && s.ballY <= s.p2Y + PADDLE_H + 6) {
        const rel = (s.ballY - (s.p2Y + PADDLE_H / 2)) / (PADDLE_H / 2);
        s.vx = -Math.min(10, Math.abs(s.vx) * 1.06);
        s.vy = rel * 5.2;
        s.ballX = W - 18 - PADDLE_W - 8;
        soundFx.hit();
      }

      // Scoring
      if (s.ballX < 0) {
        s.p2Score += 1;
        setScores({ p1: s.p1Score, p2: s.p2Score });
        soundFx.score();
        resetBall(1);
      } else if (s.ballX > W) {
        s.p1Score += 1;
        setScores({ p1: s.p1Score, p2: s.p2Score });
        onScoreUpdate(s.p1Score * 100);
        soundFx.score();
        resetBall(-1);
      }

      if (s.p1Score >= WIN_SCORE || s.p2Score >= WIN_SCORE) {
        const p1Won = s.p1Score >= WIN_SCORE;
        statusRef.current = 'GAME_OVER';
        setStatus('GAME_OVER');
        setWinner(p1Won ? 'Player 1 Wins' : mode === 'ai' ? 'AI Wins' : 'Player 2 Wins');
        if (p1Won) soundFx.win();
        else soundFx.gameOver();
        onMatchFinish({
          score: s.p1Score * 100,
          durationSec: (Date.now() - startTimeRef.current) / 1000,
          won: p1Won,
          mode: mode === 'ai' ? 'single' : 'local-2p',
        });
        draw();
        return;
      }

      draw();
      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [status, countdown, mode, multiplayer, draw, onMatchFinish, onScoreUpdate]);

  return (
    <div className="w-full flex flex-col items-center gap-4">
      {!multiplayer && (
        <div className="flex gap-2">
          <button
            onClick={() => {
              setMode('ai');
              setStatus('IDLE');
              statusRef.current = 'IDLE';
            }}
            className={`nb-btn px-4 py-1.5 text-sm font-bold ${mode === 'ai' ? 'bg-[#FFE14D]' : 'bg-white'}`}
          >
            Solo vs AI
          </button>
          <button
            onClick={() => {
              setMode('local-2p');
              setStatus('IDLE');
              statusRef.current = 'IDLE';
            }}
            className={`nb-btn px-4 py-1.5 text-sm font-bold ${mode === 'local-2p' ? 'bg-[#FF70A6]' : 'bg-white'}`}
          >
            Local 2-Player
          </button>
        </div>
      )}

      <div className="flex w-full max-w-[600px] md:max-w-[740px] lg:max-w-[840px] items-center justify-between bg-[#FFFDF5] nb-border-2 px-4 py-2.5 font-mono text-sm md:text-base">
        <span>P1: <strong className="tabular-nums text-lg md:text-xl">{scores.p1}</strong></span>
        <span className="text-xs md:text-sm text-neutral-600">
          {multiplayer ? `ONLINE 1v1 vs ${multiplayer.opponentName}` : `FIRST TO ${WIN_SCORE}`}
        </span>
        <span>{mode === 'ai' && !multiplayer ? 'CPU' : 'P2'}: <strong className="tabular-nums text-lg md:text-xl">{scores.p2}</strong></span>
      </div>

      <div className="relative nb-border nb-shadow bg-[#171717] w-full max-w-[600px] md:max-w-[740px] lg:max-w-[840px]">
        <canvas
          ref={canvasRef}
          width={W}
          height={H}
          onTouchMove={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const touch = e.touches[0];
            if (!touch) return;
            const relY = ((touch.clientY - rect.top) / rect.height) * H - PADDLE_H / 2;
            const clamped = Math.max(0, Math.min(H - PADDLE_H, relY));
            if (multiplayer) {
              multiplayer.sendAction({ type: 'pong_set_y', y: clamped });
            } else {
              stateRef.current.p1Y = clamped;
            }
          }}
          className="block w-full h-auto touch-none"
        />

        {countdown > 0 && status === 'PLAYING' && (
          <div className="absolute inset-0 flex items-center justify-center bg-[#171717]/60">
            <span className="font-display text-6xl text-[#FFE14D]">{countdown}</span>
          </div>
        )}

        {status !== 'PLAYING' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#171717]/85 p-6 text-center text-white">
            <h3 className="font-display text-2xl text-[#FFE14D] mb-2">
              {status === 'IDLE' ? 'PIXEL PONG' : status === 'PAUSED' ? 'PAUSED' : winner ?? 'GAME OVER'}
            </h3>
            <p className="font-mono text-xs text-neutral-300 mb-4">
              {mode === 'ai' ? 'W/S or Up/Down to steer' : 'P1: W/S · P2: Up/Down'}
            </p>
            {multiplayer ? (
              status === 'GAME_OVER' && (
                <button
                  onClick={() => multiplayer.onRematchRequest?.()}
                  className="nb-btn bg-[#FFE14D] text-[#171717] px-5 py-2.5 font-bold flex items-center gap-2"
                >
                  <RotateCcw className="w-4 h-4" /> Rematch
                </button>
              )
            ) : status === 'PAUSED' ? (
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
                onClick={startMatch}
                className="nb-btn bg-[#FFE14D] text-[#171717] px-5 py-2.5 font-bold flex items-center gap-2"
              >
                {status === 'IDLE' ? <Play className="w-4 h-4" /> : <RotateCcw className="w-4 h-4" />}
                {status === 'IDLE' ? 'Start Match' : 'Rematch'}
              </button>
            )}
          </div>
        )}
      </div>

      {!multiplayer && (
        <div className="flex gap-3">
          <button
            onClick={() => {
              if (status === 'PLAYING') {
                statusRef.current = 'PAUSED';
                setStatus('PAUSED');
              } else if (status === 'PAUSED') {
                statusRef.current = 'PLAYING';
                setStatus('PLAYING');
              } else {
                startMatch();
              }
            }}
            className="nb-btn bg-white px-4 py-2 text-sm font-bold flex items-center gap-2"
          >
            {status === 'PLAYING' ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
            {status === 'PLAYING' ? 'Pause' : status === 'PAUSED' ? 'Resume' : 'Start'}
          </button>
          <button onClick={startMatch} className="nb-btn bg-[#FFE14D] px-4 py-2 text-sm font-bold flex items-center gap-2">
            <RotateCcw className="w-4 h-4" /> Restart
          </button>
        </div>
      )}
    </div>
  );
};
