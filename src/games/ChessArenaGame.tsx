import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess, type Color, type Move, type PieceSymbol, type Square } from 'chess.js';
import { ArrowUpDown, Cpu, Flag, Pause, Play, RotateCcw, Save, Shuffle, Undo2 } from 'lucide-react';
import { getApiUrl } from '../lib/backendUrl';
import { useGameSdkBridge, type GameComponentProps, type GameLifecycleStatus } from '../sdk/ArcadeGameSDK';
import { soundFx } from '../sdk/soundFx';
import { ChessPieceSvg } from './ChessPieceSvg';
import {
  CHESS_ENGINE_PROFILES,
  pickLocalChessMove,
  type ChessEngineId,
} from './chessAiEngine';

const DISPLAY_VALUES: Record<PieceSymbol, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 0,
};

const STARTING_COUNTS: Record<Exclude<PieceSymbol, 'k'>, number> = {
  q: 1,
  r: 2,
  b: 2,
  n: 2,
  p: 8,
};

const TIME_CONTROLS: Array<{ label: string; seconds: number | null }> = [
  { label: '3m', seconds: 180 },
  { label: '5m', seconds: 300 },
  { label: '10m', seconds: 600 },
  { label: '30m', seconds: 1800 },
  { label: '∞', seconds: null },
];

function formatClock(sec: number | null) {
  if (sec === null) return '∞';
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

interface LastMoveSquares {
  from: Square;
  to: Square;
}

interface PendingPromotion {
  from: Square;
  to: Square;
  color: Color;
}

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;
const FILE_INDEX: Record<string, number> = { a: 0, b: 1, c: 2, d: 3, e: 4, f: 5, g: 6, h: 7 };

export const ChessArenaGame: React.FC<GameComponentProps> = ({
  metadata,
  savedState,
  onRegisterSdk,
  onScoreUpdate,
  onSaveSnapshot,
  onMatchFinish,
  multiplayer,
}) => {
  const initialFen = typeof savedState?.fen === 'string' && !multiplayer ? savedState.fen : new Chess().fen();
  const [fen, setFen] = useState<string>(initialFen);
  const [fenStack, setFenStack] = useState<string[]>(() =>
    Array.isArray(savedState?.fenStack) && !multiplayer ? (savedState.fenStack as string[]) : [initialFen],
  );
  const [mode, setMode] = useState<'ai' | 'local-2p'>(() =>
    multiplayer ? 'local-2p' : savedState?.mode === 'local-2p' ? 'local-2p' : 'ai',
  );
  const [engineId, setEngineId] = useState<ChessEngineId>(() => {
    const saved = savedState?.engineId;
    if (
      saved === 'elo-1200' ||
      saved === 'elo-1500' ||
      saved === 'elo-1800' ||
      saved === 'elo-2100' ||
      saved === 'lc0-latest'
    ) {
      return saved;
    }
    return 'elo-1500';
  });
  const [engineStatus, setEngineStatus] = useState<{
    thinking: boolean;
    providerLabel: string;
  }>({
    thinking: false,
    providerLabel: 'Online Ready',
  });

  const [baseClockSec, setBaseClockSec] = useState<number | null>(() => {
    if (multiplayer) return 300;
    if (savedState && 'baseClockSec' in savedState) {
      return typeof savedState.baseClockSec === 'number' ? savedState.baseClockSec : null;
    }
    return 300;
  });

  const [playerColorChoice, setPlayerColorChoice] = useState<'w' | 'b' | 'random'>(() => {
    const saved = savedState?.playerColorChoice;
    return saved === 'b' || saved === 'random' ? saved : 'w';
  });
  const [humanColor, setHumanColor] = useState<Color>(() => {
    if (!multiplayer && (savedState?.humanColor === 'w' || savedState?.humanColor === 'b')) {
      return savedState.humanColor;
    }
    return 'w';
  });
  const [selected, setSelected] = useState<Square | null>(null);
  const [lastMove, setLastMove] = useState<LastMoveSquares | null>(() =>
    savedState?.lastMove && !multiplayer ? (savedState.lastMove as LastMoveSquares) : null,
  );
  const [pendingPromotion, setPendingPromotion] = useState<PendingPromotion | null>(null);
  const [flipped, setFlipped] = useState<boolean>(() => {
    if (multiplayer) return multiplayer.playerRole === 'guest';
    if (savedState?.humanColor === 'b') return true;
    return false;
  });

  const [whiteClock, setWhiteClock] = useState<number | null>(() => {
    if (multiplayer) return 300;
    if (savedState && 'whiteClock' in savedState) {
      return typeof savedState.whiteClock === 'number' ? savedState.whiteClock : null;
    }
    return 300;
  });
  const [blackClock, setBlackClock] = useState<number | null>(() => {
    if (multiplayer) return 300;
    if (savedState && 'blackClock' in savedState) {
      return typeof savedState.blackClock === 'number' ? savedState.blackClock : null;
    }
    return 300;
  });

  const [resignedBy, setResignedBy] = useState<Color | null>(null);
  const [history, setHistory] = useState<string[]>(() =>
    Array.isArray(savedState?.history) && !multiplayer ? (savedState.history as string[]) : [],
  );
  const [status, setStatus] = useState<GameLifecycleStatus>('PLAYING');
  const startTimeRef = useRef(Date.now());
  const matchReportedRef = useRef(false);

  const chess = useMemo(() => new Chess(fen), [fen]);
  const board = chess.board();
  const turn = chess.turn();
  const isCheck = chess.inCheck();
  const isTimedOut = (whiteClock !== null && whiteClock <= 0) || (blackClock !== null && blackClock <= 0);
  const isGameOver = chess.isGameOver() || isTimedOut || resignedBy !== null;

  const myColor = multiplayer ? (multiplayer.playerRole === 'host' ? 'w' : 'b') : null;
  const aiColor: Color = humanColor === 'w' ? 'b' : 'w';
  const activeEngineProfile = useMemo(
    () => CHESS_ENGINE_PROFILES.find((p) => p.id === engineId) ?? CHESS_ENGINE_PROFILES[1],
    [engineId],
  );

  useEffect(() => {
    if (multiplayer) {
      setFlipped(multiplayer.playerRole === 'guest');
    }
  }, [multiplayer?.playerRole, multiplayer]);

  const legalMovesForSelected = useMemo(() => {
    if (!selected) return [] as Move[];
    return chess.moves({ square: selected, verbose: true });
  }, [chess, selected]);

  const legalTargets = useMemo(() => new Set(legalMovesForSelected.map((m) => m.to)), [legalMovesForSelected]);

  const checkKingSquare = useMemo<Square | null>(() => {
    if (!isCheck) return null;
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const p = board[r][c];
        if (p && p.type === 'k' && p.color === turn) {
          return `${FILES[c]}${8 - r}` as Square;
        }
      }
    }
    return null;
  }, [board, isCheck, turn]);

  const capturedInfo = useMemo(() => {
    const counts: Record<Color, Record<Exclude<PieceSymbol, 'k'>, number>> = {
      w: { q: 0, r: 0, b: 0, n: 0, p: 0 },
      b: { q: 0, r: 0, b: 0, n: 0, p: 0 },
    };
    let whiteMat = 0;
    let blackMat = 0;

    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const piece = board[r][c];
        if (!piece || piece.type === 'k') continue;
        counts[piece.color][piece.type] += 1;
        if (piece.color === 'w') whiteMat += DISPLAY_VALUES[piece.type];
        else blackMat += DISPLAY_VALUES[piece.type];
      }
    }

    const capturedByWhite: PieceSymbol[] = [];
    const capturedByBlack: PieceSymbol[] = [];
    (['q', 'r', 'b', 'n', 'p'] as const).forEach((t) => {
      const lostBlack = Math.max(0, STARTING_COUNTS[t] - counts.b[t]);
      for (let i = 0; i < lostBlack; i++) capturedByWhite.push(t);
      const lostWhite = Math.max(0, STARTING_COUNTS[t] - counts.w[t]);
      for (let i = 0; i < lostWhite; i++) capturedByBlack.push(t);
    });

    return {
      capturedByWhite,
      capturedByBlack,
      whiteLead: Math.max(0, whiteMat - blackMat),
      blackLead: Math.max(0, blackMat - whiteMat),
    };
  }, [board]);

  const statusText = useMemo(() => {
    if (resignedBy) return `${resignedBy === 'w' ? 'White' : 'Black'} Resigned — ${resignedBy === 'w' ? 'Black' : 'White'} Wins`;
    if (whiteClock !== null && whiteClock <= 0) return 'Time Out — Black Wins';
    if (blackClock !== null && blackClock <= 0) return 'Time Out — White Wins';
    if (chess.isCheckmate()) return `Checkmate — ${turn === 'w' ? 'Black' : 'White'} Wins`;
    if (chess.isStalemate()) return 'Draw by Stalemate';
    if (chess.isThreefoldRepetition()) return 'Draw by Repetition';
    if (chess.isInsufficientMaterial()) return 'Draw — Insufficient Material';
    if (chess.isDraw()) return 'Draw';
    if (!multiplayer && mode === 'ai' && turn === aiColor && engineStatus.thinking) {
      return `${activeEngineProfile.eloLabel} thinking...`;
    }
    const turnLabel = turn === 'w' ? 'White' : 'Black';
    return `${turnLabel} to move${isCheck ? ' · CHECK!' : ''}`;
  }, [
    chess,
    turn,
    isCheck,
    whiteClock,
    blackClock,
    resignedBy,
    multiplayer,
    mode,
    aiColor,
    engineStatus.thinking,
    activeEngineProfile.eloLabel,
  ]);

  const reportFinishedOnce = useCallback(
    (won: boolean, score: number) => {
      if (matchReportedRef.current || multiplayer) return;
      matchReportedRef.current = true;
      setStatus('GAME_OVER');
      onMatchFinish({
        score,
        durationSec: Math.max(1, (Date.now() - startTimeRef.current) / 1000),
        won,
        mode: mode === 'ai' ? 'single' : 'local-2p',
      });
    },
    [mode, multiplayer, onMatchFinish],
  );

  const resetMatch = useCallback(
    (
      clockSeconds: number | null | undefined = baseClockSec,
      colorChoiceOverride?: 'w' | 'b' | 'random',
      modeOverride?: 'ai' | 'local-2p',
    ) => {
      const targetClock = clockSeconds === undefined ? baseClockSec : clockSeconds;
      const targetMode = modeOverride ?? mode;
      const choice = colorChoiceOverride ?? playerColorChoice;
      const resolvedHumanColor: Color =
        targetMode === 'ai'
          ? choice === 'random'
            ? Math.random() < 0.5
              ? 'w'
              : 'b'
            : choice
          : 'w';

      const fresh = new Chess().fen();
      setHumanColor(resolvedHumanColor);
      setFlipped(targetMode === 'ai' ? resolvedHumanColor === 'b' : false);
      setFen(fresh);
      setFenStack([fresh]);
      setSelected(null);
      setLastMove(null);
      setPendingPromotion(null);
      setHistory([]);
      setResignedBy(null);
      setWhiteClock(targetClock);
      setBlackClock(targetClock);
      setStatus('PLAYING');
      setEngineStatus((prev) => ({ ...prev, thinking: false }));
      matchReportedRef.current = false;
      startTimeRef.current = Date.now();
    },
    [baseClockSec, mode, playerColorChoice],
  );

  useGameSdkBridge({
    metadata,
    status,
    score: history.length * 15,
    onStart: () => resetMatch(),
    onPause: () => {
      if (!isGameOver) setStatus('PAUSED');
    },
    onResume: () => {
      if (!isGameOver) setStatus('PLAYING');
    },
    onRegisterSdk,
  });

  // Sync incoming multiplayer server state
  useEffect(() => {
    if (!multiplayer?.latestServerState) return;
    const remote = multiplayer.latestServerState as {
      fen?: string;
      history?: string[];
      whiteClock?: number;
      blackClock?: number;
    };
    if (typeof remote.fen === 'string') setFen(remote.fen);
    if (Array.isArray(remote.history)) setHistory(remote.history);
    if (typeof remote.whiteClock === 'number') setWhiteClock(remote.whiteClock);
    if (typeof remote.blackClock === 'number') setBlackClock(remote.blackClock);
    setSelected(null);
    setPendingPromotion(null);
  }, [multiplayer?.latestServerState]);

  // Game Clock (skipped in Unlimited mode)
  useEffect(() => {
    if (isGameOver || status !== 'PLAYING' || history.length === 0) return;
    if (whiteClock === null || blackClock === null) return;
    const t = setInterval(() => {
      if (turn === 'w') setWhiteClock((c) => (c === null ? null : Math.max(0, c - 1)));
      else setBlackClock((c) => (c === null ? null : Math.max(0, c - 1)));
    }, 1000);
    return () => clearInterval(t);
  }, [turn, isGameOver, status, history.length, whiteClock, blackClock]);

  // Timeout completion handler for offline / local modes
  useEffect(() => {
    if (multiplayer || matchReportedRef.current) return;
    if ((whiteClock !== null && whiteClock <= 0) || (blackClock !== null && blackClock <= 0)) {
      const winnerColor: Color = blackClock !== null && blackClock <= 0 ? 'w' : 'b';
      const playerWon = mode === 'ai' ? winnerColor === humanColor : winnerColor === 'w';
      if (playerWon) soundFx.win();
      else soundFx.gameOver();
      reportFinishedOnce(playerWon, playerWon ? 280 : 60);
    }
  }, [whiteClock, blackClock, multiplayer, mode, humanColor, reportFinishedOnce]);

  const applyLocalMove = useCallback(
    (from: Square, to: Square, promotion: 'q' | 'r' | 'b' | 'n' = 'q') => {
      const next = new Chess(fen);
      const move = next.move({ from, to, promotion });
      if (!move) return false;
      const nextFen = next.fen();
      const nextHistory = [...history, move.san];
      setFen(nextFen);
      setFenStack((prev) => [...prev, nextFen]);
      setHistory(nextHistory);
      setLastMove({ from: move.from, to: move.to });
      setSelected(null);
      setPendingPromotion(null);

      if (move.captured) soundFx.hit();
      else soundFx.move();

      onScoreUpdate(nextHistory.length * 15);

      if (next.isGameOver()) {
        const playerWon = next.isCheckmate() && (mode === 'local-2p' || next.turn() === aiColor);
        const isDraw = next.isDraw() || next.isStalemate();
        if (playerWon) soundFx.win();
        else soundFx.gameOver();
        reportFinishedOnce(playerWon, playerWon ? 360 : isDraw ? 150 : 90);
      }
      return true;
    },
    [fen, history, mode, aiColor, onScoreUpdate, reportFinishedOnce],
  );

  // AI Bot turn (Online Engine via /api/chess/engine with Offline Local Fallback)
  useEffect(() => {
    if (multiplayer || mode !== 'ai' || turn !== aiColor || isGameOver || status !== 'PLAYING' || pendingPromotion) {
      return;
    }

    const controller = new AbortController();
    let active = true;

    const runAiTurn = async () => {
      setEngineStatus((prev) => ({ ...prev, thinking: true }));
      let selectedMove: { from: Square; to: Square; promotion?: 'q' | 'r' | 'b' | 'n' } | null = null;
      let providerLabel = 'Local Offline Engine';

      if (typeof navigator === 'undefined' || navigator.onLine) {
        try {
          const resp = await fetch(getApiUrl('/api/chess/engine'), {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ fen, engineId }),
            signal: controller.signal,
          });
          const ct = resp.headers.get('content-type') ?? '';
          if (resp.ok && ct.includes('application/json')) {
            const data = (await resp.json()) as {
              from?: Square;
              to?: Square;
              promotion?: 'q' | 'r' | 'b' | 'n';
              provider?: string;
            };
            if (data.from && data.to) {
              selectedMove = { from: data.from, to: data.to, promotion: data.promotion };
              providerLabel = data.provider ?? 'Online Engine';
            }
          }
        } catch {
          // Graceful fallback to offline engine below
        }
      }

      if (!active || controller.signal.aborted) return;

      if (!selectedMove) {
        // Brief natural delay when offline so moves remain readable
        await new Promise((r) => setTimeout(r, 260));
        if (!active || controller.signal.aborted) return;
        const sim = new Chess(fen);
        const localMove = pickLocalChessMove(sim, engineId);
        if (localMove) {
          selectedMove = {
            from: localMove.from,
            to: localMove.to,
            promotion: localMove.promotion as 'q' | 'r' | 'b' | 'n' | undefined,
          };
          providerLabel = `Offline Fallback (${activeEngineProfile.label})`;
        }
      }

      if (!active || controller.signal.aborted || !selectedMove) {
        setEngineStatus((prev) => ({ ...prev, thinking: false }));
        return;
      }

      const next = new Chess(fen);
      const executed = next.move({
        from: selectedMove.from,
        to: selectedMove.to,
        promotion: selectedMove.promotion ?? 'q',
      });
      if (!executed) {
        setEngineStatus((prev) => ({ ...prev, thinking: false }));
        return;
      }

      const nextFen = next.fen();
      const nextHistory = [...history, executed.san];
      setFen(nextFen);
      setFenStack((prev) => [...prev, nextFen]);
      setHistory(nextHistory);
      setLastMove({ from: executed.from, to: executed.to });
      setSelected(null);
      setEngineStatus({ thinking: false, providerLabel });

      if (executed.captured) soundFx.hit();
      else soundFx.move();

      if (next.isGameOver()) {
        const isDraw = next.isDraw() || next.isStalemate();
        soundFx.gameOver();
        reportFinishedOnce(false, isDraw ? 140 : 75);
      }
    };

    runAiTurn();

    return () => {
      active = false;
      controller.abort();
    };
  }, [
    fen,
    turn,
    mode,
    aiColor,
    engineId,
    isGameOver,
    status,
    multiplayer,
    history,
    pendingPromotion,
    activeEngineProfile.label,
    reportFinishedOnce,
  ]);

  const canUndo =
    !multiplayer &&
    !isGameOver &&
    status !== 'PAUSED' &&
    (mode === 'ai' ? (humanColor === 'b' ? fenStack.length > 2 : fenStack.length > 1) : fenStack.length > 1);

  const handleUndo = () => {
    if (!canUndo) return;
    const stepsBack = mode === 'ai' ? (turn === humanColor && fenStack.length >= 3 ? 2 : 1) : 1;
    const minStackLen = mode === 'ai' && humanColor === 'b' ? 2 : 1;
    const targetIdx = Math.max(minStackLen - 1, fenStack.length - 1 - stepsBack);
    const nextStack = fenStack.slice(0, targetIdx + 1);
    const nextHist = history.slice(0, targetIdx);
    setFenStack(nextStack);
    setFen(nextStack[nextStack.length - 1]);
    setHistory(nextHist);
    setSelected(null);
    setLastMove(null);
    setPendingPromotion(null);
    setEngineStatus((prev) => ({ ...prev, thinking: false }));
    soundFx.move();
  };

  const handleResign = () => {
    if (multiplayer || isGameOver) return;
    const losingColor = mode === 'ai' ? humanColor : turn;
    setResignedBy(losingColor);
    soundFx.gameOver();
    reportFinishedOnce(mode === 'local-2p', 50);
  };

  const executeMoveWithPromotionCheck = (from: Square, to: Square) => {
    const candidates = chess.moves({ square: from, verbose: true }).filter((m) => m.to === to);
    if (candidates.length === 0) return;
    const hasPromotion = candidates.some((m) => Boolean(m.promotion));
    if (hasPromotion) {
      setPendingPromotion({ from, to, color: turn });
      return;
    }
    if (multiplayer) {
      multiplayer.sendAction({ type: 'chess_move', from, to });
      setSelected(null);
      setLastMove({ from, to });
      soundFx.move();
    } else {
      applyLocalMove(from, to);
    }
  };

  const handlePromotionChoice = (piece: 'q' | 'r' | 'b' | 'n') => {
    if (!pendingPromotion) return;
    const { from, to } = pendingPromotion;
    if (multiplayer) {
      multiplayer.sendAction({ type: 'chess_move', from, to, promotion: piece });
      setPendingPromotion(null);
      setSelected(null);
      setLastMove({ from, to });
      soundFx.move();
    } else {
      applyLocalMove(from, to, piece);
    }
  };

  const handleSquareClick = (sq: Square) => {
    if (isGameOver || status !== 'PLAYING' || pendingPromotion) return;
    if (multiplayer && turn !== myColor) return;
    if (!multiplayer && mode === 'ai' && turn !== humanColor) return;

    if (selected && legalTargets.has(sq)) {
      executeMoveWithPromotionCheck(selected, sq);
      return;
    }

    const piece = chess.get(sq);
    if (piece && piece.color === turn) {
      setSelected((prev) => (prev === sq ? null : sq));
    } else {
      setSelected(null);
    }
  };

  const displayFiles = flipped ? [...FILES].reverse() : [...FILES];
  const displayRanks = flipped ? [1, 2, 3, 4, 5, 6, 7, 8] : [8, 7, 6, 5, 4, 3, 2, 1];

  const renderPlayerTray = (side: 'w' | 'b') => {
    const isWhiteTray = side === 'w';
    const activeTurn = turn === side && !isGameOver;
    const capturedList = isWhiteTray ? capturedInfo.capturedByWhite : capturedInfo.capturedByBlack;
    const capturedColor: Color = isWhiteTray ? 'b' : 'w';
    const lead = isWhiteTray ? capturedInfo.whiteLead : capturedInfo.blackLead;
    const clock = isWhiteTray ? whiteClock : blackClock;
    const label = multiplayer
      ? (side === 'w' ? 'White (Host)' : 'Black (Guest)')
      : mode === 'ai'
        ? (side === humanColor
            ? `You (${side === 'w' ? 'White' : 'Black'})`
            : `${activeEngineProfile.eloLabel} (${side === 'w' ? 'White' : 'Black'})`)
        : (side === 'w' ? 'Player 1 (White)' : 'Player 2 (Black)');

    return (
      <div
        className={`flex w-full h-10 md:h-11 shrink-0 items-center justify-between nb-border-2 px-3 transition-colors ${
          activeTurn ? 'bg-[#FFE14D]' : 'bg-[#FFFDF5]'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <span
            className={`w-3 h-3 rounded-full border-2 border-[#171717] shrink-0 ${
              isWhiteTray ? 'bg-white' : 'bg-[#232329]'
            }`}
          />
          <span className="font-bold text-xs md:text-sm truncate">{label}</span>
          <div className="flex items-center -space-x-1 overflow-hidden">
            {capturedList.slice(0, 8).map((t, idx) => (
              <span key={`${t}-${idx}`} className="w-4 h-4 shrink-0 inline-flex items-center justify-center">
                <ChessPieceSvg type={t} color={capturedColor} className="w-4 h-4" />
              </span>
            ))}
            {lead > 0 && (
              <span className="ml-1.5 font-mono text-[11px] font-bold text-[#171717]">+{lead}</span>
            )}
          </div>
        </div>
        <span
          className={`font-mono text-sm font-bold tabular-nums px-2 py-0.5 nb-border-2 shrink-0 ${
            clock !== null && clock <= 30 && !isGameOver ? 'bg-[#FF70A6] text-[#171717]' : 'bg-white'
          }`}
        >
          {formatClock(clock)}
        </span>
      </div>
    );
  };

  const topSide: 'w' | 'b' = flipped ? 'w' : 'b';
  const bottomSide: 'w' | 'b' = flipped ? 'b' : 'w';

  return (
    <div className="flex flex-col lg:flex-row items-start justify-center gap-6 lg:gap-8 w-full">
      <div className="flex flex-col items-center gap-2.5 w-full max-w-[464px] sm:max-w-[520px] md:max-w-[560px] lg:max-w-[580px] mx-auto lg:mx-0">
        {!multiplayer && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2 w-full">
              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => {
                    setMode('ai');
                    resetMatch(baseClockSec, playerColorChoice, 'ai');
                  }}
                  className={`nb-btn px-3 py-1.5 text-xs font-bold ${mode === 'ai' ? 'bg-[#FFE14D]' : 'bg-white'}`}
                >
                  vs AI Bot
                </button>
                <button
                  onClick={() => {
                    setMode('local-2p');
                    resetMatch(baseClockSec, playerColorChoice, 'local-2p');
                  }}
                  className={`nb-btn px-3 py-1.5 text-xs font-bold ${mode === 'local-2p' ? 'bg-[#6685FF] text-white' : 'bg-white'}`}
                >
                  Local 2P
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-1">
                {TIME_CONTROLS.map((tc) => (
                  <button
                    key={tc.label}
                    onClick={() => {
                      setBaseClockSec(tc.seconds);
                      resetMatch(tc.seconds);
                    }}
                    title={tc.seconds === null ? 'Unlimited time' : `${tc.seconds / 60} minutes`}
                    className={`nb-btn px-2 py-1 text-[11px] font-mono font-bold ${
                      baseClockSec === tc.seconds ? 'bg-[#B7F7A8]' : 'bg-white'
                    }`}
                  >
                    {tc.label}
                  </button>
                ))}
              </div>
            </div>

            {mode === 'ai' && (
              <div className="w-full nb-border-2 bg-[#FFFDF5] p-2 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] font-bold">PLAY AS</span>
                  <div className="grid grid-cols-3 gap-1 flex-1 max-w-[260px]">
                    {(
                      [
                        { id: 'w', label: 'White' },
                        { id: 'random', label: 'Random' },
                        { id: 'b', label: 'Black' },
                      ] as const
                    ).map((opt) => {
                      const active = playerColorChoice === opt.id;
                      return (
                        <button
                          key={opt.id}
                          onClick={() => {
                            setPlayerColorChoice(opt.id);
                            resetMatch(baseClockSec, opt.id, 'ai');
                          }}
                          className={`nb-btn px-2 py-1 text-[11px] font-bold flex items-center justify-center gap-1 ${
                            active ? 'bg-[#B7F7A8]' : 'bg-white'
                          }`}
                        >
                          {opt.id === 'random' ? (
                            <Shuffle className="w-3 h-3" />
                          ) : (
                            <span
                              className={`w-2.5 h-2.5 rounded-full border border-[#171717] ${
                                opt.id === 'w' ? 'bg-white' : 'bg-[#232329]'
                              }`}
                            />
                          )}
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="flex items-center justify-between text-[11px] font-mono">
                  <span className="font-bold flex items-center gap-1">
                    <Cpu className="w-3.5 h-3.5" /> ENGINE STRENGTH
                  </span>
                  <span className="text-neutral-600 truncate max-w-[200px]">{engineStatus.providerLabel}</span>
                </div>
                <div className="grid grid-cols-5 gap-1">
                  {CHESS_ENGINE_PROFILES.map((prof) => {
                    const active = engineId === prof.id;
                    const isLc0 = prof.id === 'lc0-latest';
                    return (
                      <button
                        key={prof.id}
                        onClick={() => setEngineId(prof.id)}
                        title={prof.description}
                        className={`nb-btn px-1.5 py-1.5 text-[11px] font-bold leading-tight truncate ${
                          active
                            ? isLc0
                              ? 'bg-[#FF70A6] text-[#171717]'
                              : 'bg-[#FFE14D] text-[#171717]'
                            : 'bg-white'
                        }`}
                      >
                        {prof.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </>
        )}

        <div className="w-full nb-border-2 bg-[#171717] text-[#FFE14D] px-3 py-1.5 text-center font-mono text-xs font-bold tracking-wide">
          {statusText}
        </div>

        {renderPlayerTray(topSide)}

        {/* Fixed 8x8 Neobrutalist board container with locked equal grid tracks */}
        <div className="relative w-full aspect-square shrink-0 border-[4px] border-[#171717] shadow-[6px_6px_0px_#171717] bg-[#FFE14D] p-1.5 overflow-hidden">
          <div className="relative w-full h-full border-[3px] border-[#171717] bg-[#171717] overflow-hidden">
            <div className="grid grid-cols-8 grid-rows-8 w-full h-full">
              {displayRanks.map((r, rPos) =>
                displayFiles.map((f, fPos) => {
                  const sq = `${f}${r}` as Square;
                  const boardRow = 8 - r;
                  const boardCol = FILE_INDEX[f];
                  const isLight = (boardRow + boardCol) % 2 === 0;
                  const cell = board[boardRow][boardCol];
                  const isSelected = selected === sq;
                  const isTarget = legalTargets.has(sq);
                  const isLast = lastMove?.from === sq || lastMove?.to === sq;
                  const isKingInCheck = checkKingSquare === sq;

                  let bgClass = isLight ? 'bg-[#FFFDF5]' : 'bg-[#7D98FF]';
                  if (isLast) bgClass = isLight ? 'bg-[#FFE97A]' : 'bg-[#B7F7A8]';
                  if (isSelected) bgClass = 'bg-[#FF70A6]';
                  if (isKingInCheck) bgClass = 'bg-[#FF4769]';

                  return (
                    <button
                      key={sq}
                      onClick={() => handleSquareClick(sq)}
                      aria-label={`Square ${sq}${cell ? ` ${cell.color === 'w' ? 'White' : 'Black'} ${cell.type}` : ''}`}
                      className={`relative w-full h-full min-w-0 min-h-0 overflow-hidden p-0 m-0 flex items-center justify-center select-none transition-colors shadow-[inset_0_0_0_0.5px_rgba(23,23,23,0.22)] ${bgClass} ${
                        isSelected || isKingInCheck ? 'shadow-[inset_0_0_0_3px_#171717]' : ''
                      }`}
                    >
                      {fPos === 0 && (
                        <span className="pointer-events-none absolute top-0.5 left-1 font-mono text-[9px] md:text-[11px] font-bold leading-none text-[#171717]">
                          {r}
                        </span>
                      )}
                      {rPos === 7 && (
                        <span className="pointer-events-none absolute bottom-0.5 right-1 font-mono text-[9px] md:text-[11px] font-bold uppercase leading-none text-[#171717]">
                          {f}
                        </span>
                      )}

                      {cell && (
                        <span className="pointer-events-none absolute inset-[7%] flex items-center justify-center">
                          <ChessPieceSvg
                            type={cell.type}
                            color={cell.color}
                            className={`w-full h-full transition-transform ${isSelected ? 'scale-105' : ''}`}
                          />
                        </span>
                      )}

                      {isTarget && !cell && (
                        <span className="pointer-events-none w-3.5 h-3.5 md:w-4 md:h-4 rounded-full bg-[#171717]/40 border-2 border-[#FFFDF5]/80" />
                      )}
                      {isTarget && cell && (
                        <span className="pointer-events-none absolute inset-1 rounded-full border-[3px] border-[#171717] bg-[#FFE14D]/35" />
                      )}
                    </button>
                  );
                }),
              )}
            </div>
          </div>

          {status === 'PAUSED' && !isGameOver && (
            <div className="absolute inset-0 bg-[#171717]/90 flex flex-col items-center justify-center gap-3 p-4 z-10">
              <p className="font-display text-xl text-[#FFE14D]">MATCH PAUSED</p>
              <button
                onClick={() => setStatus('PLAYING')}
                className="nb-btn bg-[#B7F7A8] px-5 py-2 font-bold text-sm flex items-center gap-2"
              >
                <Play className="w-4 h-4" /> Resume
              </button>
            </div>
          )}

          {pendingPromotion && (
            <div className="absolute inset-0 bg-[#171717]/75 flex items-center justify-center p-4 z-20">
              <div className="nb-card bg-[#FFFDF5] p-4 text-center space-y-3">
                <p className="font-display text-sm">CHOOSE PROMOTION</p>
                <div className="flex gap-2">
                  {(['q', 'r', 'b', 'n'] as const).map((p) => (
                    <button
                      key={p}
                      onClick={() => handlePromotionChoice(p)}
                      aria-label={`Promote to ${p}`}
                      className="nb-btn bg-[#FFE14D] w-14 h-14 flex items-center justify-center"
                    >
                      <ChessPieceSvg type={p} color={pendingPromotion.color} className="w-10 h-10" />
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        {renderPlayerTray(bottomSide)}

        <div className="flex flex-wrap justify-center gap-2 pt-1">
          <button
            onClick={() => setFlipped((f) => !f)}
            className="nb-btn bg-white px-3 py-1.5 text-xs font-bold flex items-center gap-1.5"
          >
            <ArrowUpDown className="w-3.5 h-3.5" /> Flip
          </button>

          {!multiplayer ? (
            <>
              <button
                onClick={handleUndo}
                disabled={!canUndo}
                className="nb-btn bg-white px-3 py-1.5 text-xs font-bold flex items-center gap-1.5 disabled:opacity-40"
              >
                <Undo2 className="w-3.5 h-3.5" /> Undo
              </button>
              <button
                onClick={() => setStatus((s) => (s === 'PAUSED' ? 'PLAYING' : 'PAUSED'))}
                disabled={isGameOver}
                className="nb-btn bg-white px-3 py-1.5 text-xs font-bold flex items-center gap-1.5 disabled:opacity-40"
              >
                {status === 'PAUSED' ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
                {status === 'PAUSED' ? 'Resume' : 'Pause'}
              </button>
              <button
                onClick={handleResign}
                disabled={isGameOver || history.length === 0}
                className="nb-btn bg-[#FF70A6] px-3 py-1.5 text-xs font-bold flex items-center gap-1.5 disabled:opacity-40"
              >
                <Flag className="w-3.5 h-3.5" /> Resign
              </button>
              <button
                onClick={() =>
                  onSaveSnapshot(
                    {
                      fen,
                      fenStack,
                      history,
                      whiteClock,
                      blackClock,
                      baseClockSec,
                      lastMove,
                      mode,
                      engineId,
                      playerColorChoice,
                      humanColor,
                    },
                    history.length * 15,
                    `${history.length} moves played`,
                  )
                }
                className="nb-btn bg-[#B7F7A8] px-3 py-1.5 text-xs font-bold flex items-center gap-1.5"
              >
                <Save className="w-3.5 h-3.5" /> Save
              </button>
              <button
                onClick={() => resetMatch()}
                className="nb-btn bg-[#FFE14D] px-3 py-1.5 text-xs font-bold flex items-center gap-1.5"
              >
                <RotateCcw className="w-3.5 h-3.5" /> New
              </button>
            </>
          ) : (
            isGameOver && (
              <button
                onClick={() => multiplayer.onRematchRequest?.()}
                className="nb-btn bg-[#FFE14D] px-5 py-2 text-sm font-bold flex items-center gap-2"
              >
                <RotateCcw className="w-4 h-4" /> Rematch
              </button>
            )
          )}
        </div>
      </div>

      <div className="w-full lg:w-72 nb-card p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h4 className="font-display text-sm">MOVE HISTORY</h4>
          <span className="font-mono text-[11px] font-bold text-neutral-500">{history.length} ply</span>
        </div>
        {!multiplayer && mode === 'ai' && (
          <div className="nb-border-2 bg-[#FFFDF5] px-2.5 py-2 text-[11px] font-mono">
            <p className="font-bold text-[#171717]">{activeEngineProfile.eloLabel}</p>
            <p className="text-neutral-600">{activeEngineProfile.description}</p>
          </div>
        )}
        {history.length === 0 ? (
          <p className="font-mono text-xs text-neutral-500">
            {multiplayer ? `You play as ${myColor === 'w' ? 'White' : 'Black'}.` : 'Make the opening move.'}
          </p>
        ) : (
          <ol className="max-h-80 overflow-y-auto space-y-1 font-mono text-xs tabular-nums pr-1">
            {Array.from({ length: Math.ceil(history.length / 2) }, (_, idx) => (
              <li key={idx} className="grid grid-cols-[28px_1fr_1fr] gap-2 border-b border-neutral-200 py-1">
                <span className="text-neutral-500">{idx + 1}.</span>
                <span className="font-bold">{history[idx * 2]}</span>
                <span className="font-medium">{history[idx * 2 + 1] ?? ''}</span>
              </li>
            ))}
          </ol>
        )}
      </div>
    </div>
  );
};
