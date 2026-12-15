import React, { useEffect, useRef, useState } from 'react';
import { RotateCcw, Trophy } from 'lucide-react';
import { useGameSdkBridge, type GameComponentProps, type GameLifecycleStatus } from '../sdk/ArcadeGameSDK';
import { soundFx } from '../sdk/soundFx';
import type { MemoryMatchRoomState } from '../multiplayer/roomEngine';

const SYMBOLS = [
  '★', '◆', '▲', '●', '■', '✦', '✚', '✖', '✿', '☀', '☾', '⚡', '♠', '♥', '♦', '♣', '❖', '◈',
];

interface Card {
  id: number;
  symbol: string;
  flipped: boolean;
  matched: boolean;
  matchedBy?: 'host' | 'guest' | null;
}

function buildDeck(pairs: number): Card[] {
  const chosen = SYMBOLS.slice(0, pairs);
  const raw = [...chosen, ...chosen].map((symbol, idx) => ({
    id: idx,
    symbol,
    flipped: false,
    matched: false,
  }));
  for (let i = raw.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [raw[i], raw[j]] = [raw[j], raw[i]];
  }
  return raw;
}

export const MemoryMatchGame: React.FC<GameComponentProps> = ({
  metadata,
  onRegisterSdk,
  onScoreUpdate,
  onMatchFinish,
  multiplayer,
}) => {
  const [pairs, setPairs] = useState<8 | 10 | 18>(8);
  const [cards, setCards] = useState<Card[]>(() => buildDeck(8));
  const [openIndices, setOpenIndices] = useState<number[]>([]);
  const [moves, setMoves] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [status, setStatus] = useState<GameLifecycleStatus>('PLAYING');
  const startTimeRef = useRef(Date.now());

  // Online multiplayer mirrors
  const [remoteState, setRemoteState] = useState<MemoryMatchRoomState | null>(null);
  const prevMatchCountRef = useRef(0);

  useEffect(() => {
    if (!multiplayer?.latestServerState) return;
    const s = multiplayer.latestServerState as unknown as MemoryMatchRoomState;
    if (!s || !Array.isArray(s.cards)) return;

    setRemoteState(s);
    setPairs(s.pairs);
    setMoves(s.moves);
    setCards(
      s.cards.map((c) => ({
        id: c.id,
        symbol: c.symbol,
        flipped: c.flipped,
        matched: c.matchedBy !== null,
        matchedBy: c.matchedBy,
      })),
    );
    const totalMatched = s.hostPairs + s.guestPairs;
    if (totalMatched > prevMatchCountRef.current) {
      soundFx.score();
    }
    prevMatchCountRef.current = totalMatched;

    if (s.winner) {
      setStatus('GAME_OVER');
      if (s.winner === multiplayer.playerRole) soundFx.win();
    } else {
      setStatus('PLAYING');
    }
  }, [multiplayer?.latestServerState, multiplayer?.playerRole]);

  const resetDeck = (pairCount: 8 | 10 | 18 = pairs) => {
    if (multiplayer) return;
    setPairs(pairCount);
    setCards(buildDeck(pairCount));
    setOpenIndices([]);
    setMoves(0);
    setElapsed(0);
    setStatus('PLAYING');
    startTimeRef.current = Date.now();
  };

  useGameSdkBridge({
    metadata,
    status,
    score: multiplayer
      ? (multiplayer.playerRole === 'host' ? (remoteState?.hostPairs ?? 0) : (remoteState?.guestPairs ?? 0)) * 100
      : Math.max(0, pairs * 100 - moves * 10),
    onStart: () => resetDeck(pairs),
    onPause: () => setStatus('PAUSED'),
    onResume: () => setStatus('PLAYING'),
    onRegisterSdk,
  });

  useEffect(() => {
    if (status !== 'PLAYING' || multiplayer) return;
    const t = setInterval(() => setElapsed((e) => e + 1), 1000);
    return () => clearInterval(t);
  }, [status, multiplayer]);

  const handleCardClick = (idx: number) => {
    if (multiplayer) {
      if (!remoteState || remoteState.winner || remoteState.locked) return;
      if (remoteState.turn !== multiplayer.playerRole) return;
      const target = remoteState.cards[idx];
      if (!target || target.flipped || target.matchedBy !== null) return;
      soundFx.move();
      multiplayer.sendAction({ type: 'memory_flip', index: idx });
      return;
    }

    if (status !== 'PLAYING' || openIndices.length >= 2) return;
    if (cards[idx].flipped || cards[idx].matched) return;

    const next = cards.map((c, i) => (i === idx ? { ...c, flipped: true } : c));
    const nextOpen = [...openIndices, idx];
    setCards(next);
    setOpenIndices(nextOpen);
    soundFx.move();

    if (nextOpen.length === 2) {
      const nextMoves = moves + 1;
      setMoves(nextMoves);
      const [a, b] = nextOpen;
      if (next[a].symbol === next[b].symbol) {
        const matchedDeck = next.map((c, i) => (i === a || i === b ? { ...c, matched: true } : c));
        setCards(matchedDeck);
        setOpenIndices([]);
        soundFx.score();

        if (matchedDeck.every((c) => c.matched)) {
          const finalScore = Math.max(100, pairs * 140 - nextMoves * 12 - elapsed * 2);
          setStatus('GAME_OVER');
          soundFx.win();
          onScoreUpdate(finalScore);
          onMatchFinish({
            score: finalScore,
            durationSec: (Date.now() - startTimeRef.current) / 1000,
            won: true,
            mode: 'single',
          });
        }
      } else {
        setTimeout(() => {
          setCards((cur) => cur.map((c, i) => (i === a || i === b ? { ...c, flipped: false } : c)));
          setOpenIndices([]);
        }, 650);
      }
    }
  };

  const cols = pairs === 18 ? 6 : pairs === 10 ? 5 : 4;
  const cardSizeClass =
    pairs === 18
      ? 'w-12 h-14 sm:w-16 sm:h-[72px] md:w-20 md:h-[88px] lg:w-[88px] lg:h-[96px] text-xl sm:text-2xl md:text-3xl'
      : pairs === 10
        ? 'w-14 h-16 sm:w-20 sm:h-24 md:w-24 md:h-28 lg:w-28 lg:h-32 text-2xl md:text-3xl lg:text-4xl'
        : 'w-16 h-20 sm:w-24 sm:h-28 md:w-28 md:h-32 lg:w-32 lg:h-36 text-2xl sm:text-3xl md:text-4xl';

  const myRole = multiplayer?.playerRole;
  const isMyTurn = multiplayer && remoteState ? remoteState.turn === myRole && !remoteState.winner : false;
  const myPairs = remoteState ? (myRole === 'host' ? remoteState.hostPairs : remoteState.guestPairs) : 0;
  const oppPairs = remoteState ? (myRole === 'host' ? remoteState.guestPairs : remoteState.hostPairs) : 0;

  return (
    <div className="w-full flex flex-col items-center gap-4">
      {!multiplayer ? (
        <>
          <div className="flex flex-wrap justify-center gap-2">
            {([8, 10, 18] as const).map((p) => (
              <button
                key={p}
                onClick={() => resetDeck(p)}
                className={`nb-btn px-3 py-1.5 text-xs font-bold ${pairs === p ? 'bg-[#FF70A6]' : 'bg-white'}`}
              >
                {p === 8 ? '4x4 Easy' : p === 10 ? '4x5 Medium' : '6x6 Master'}
              </button>
            ))}
          </div>

          <div className="flex w-full max-w-md md:max-w-xl items-center justify-between nb-border-2 bg-[#FFFDF5] px-4 py-2.5 font-mono text-sm md:text-base">
            <span>MOVES: <strong className="tabular-nums">{moves}</strong></span>
            <span>TIME: <strong className="tabular-nums">{elapsed}s</strong></span>
            <span>MATCHED: <strong className="tabular-nums">{cards.filter((c) => c.matched).length / 2}/{pairs}</strong></span>
          </div>
        </>
      ) : (
        <div className="w-full max-w-xl grid grid-cols-3 gap-3">
          <div
            className={`nb-border px-3 py-2.5 flex items-center justify-between ${
              isMyTurn ? 'bg-[#6685FF] text-white shadow-[4px_4px_0px_#171717]' : 'bg-white'
            }`}
          >
            <span className="font-mono text-xs font-bold">YOU</span>
            <span className="font-display text-2xl tabular-nums">{myPairs}</span>
          </div>

          <div className="nb-border bg-[#FFFDF5] px-3 py-2 text-center flex flex-col justify-center">
            <div className="font-mono text-[10px] font-bold text-neutral-600">
              {remoteState?.winner ? 'MATCH OVER' : 'ACTIVE TURN'}
            </div>
            <div className="font-display text-sm">
              {remoteState?.winner
                ? remoteState.winner === 'DRAW'
                  ? 'TIE GAME'
                  : remoteState.winner === myRole
                    ? 'YOU WIN!'
                    : `${multiplayer.opponentName} WINS`
                : isMyTurn
                  ? 'YOUR TURN'
                  : `${multiplayer.opponentName}`}
            </div>
          </div>

          <div
            className={`nb-border px-3 py-2.5 flex items-center justify-between ${
              !isMyTurn && !remoteState?.winner ? 'bg-[#FF70A6] text-[#171717] shadow-[4px_4px_0px_#171717]' : 'bg-white'
            }`}
          >
            <span className="font-mono text-xs font-bold truncate">{multiplayer.opponentName}</span>
            <span className="font-display text-2xl tabular-nums">{oppPairs}</span>
          </div>
        </div>
      )}

      <div
        className="grid gap-2.5 md:gap-3 bg-[#171717] p-3 md:p-4 nb-border nb-shadow-lg"
        style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
      >
        {cards.map((card, idx) => {
          let bgClass = 'bg-[#6685FF] text-white hover:bg-[#5270e8]';
          if (card.matched) {
            if (multiplayer) {
              bgClass =
                card.matchedBy === myRole
                  ? 'bg-[#B7F7A8] text-[#171717]'
                  : 'bg-[#FF70A6] text-[#171717]';
            } else {
              bgClass = 'bg-[#B7F7A8] text-[#171717]';
            }
          } else if (card.flipped) {
            bgClass = 'bg-[#FFE14D] text-[#171717]';
          }

          return (
            <button
              key={card.id}
              onClick={() => handleCardClick(idx)}
              disabled={Boolean(multiplayer && (!isMyTurn || remoteState?.locked))}
              className={`${cardSizeClass} relative flex items-center justify-center font-display nb-border-2 transition-colors ${bgClass}`}
            >
              {card.flipped || card.matched ? card.symbol : '?'}
              {multiplayer && card.matched && (
                <span className="absolute bottom-0.5 right-1 font-mono text-[9px] font-bold">
                  {card.matchedBy === myRole ? 'YOU' : 'OPP'}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {!multiplayer && status === 'GAME_OVER' && (
        <div className="nb-card bg-[#B7F7A8] px-6 py-3 text-center font-bold">
          All {pairs} pairs matched in {moves} moves ({elapsed}s)!
        </div>
      )}

      {multiplayer ? (
        remoteState?.winner && (
          <div className="flex flex-col items-center gap-3">
            <div className="nb-card bg-[#FFE14D] px-6 py-3 text-center font-bold flex items-center gap-2">
              <Trophy className="w-5 h-5" />
              {remoteState.winner === 'DRAW'
                ? `Tie Game (${myPairs} — ${oppPairs})`
                : remoteState.winner === myRole
                  ? `You Win ${myPairs} — ${oppPairs}!`
                  : `${multiplayer.opponentName} Wins ${oppPairs} — ${myPairs}`}
            </div>
            <button
              onClick={() => multiplayer.onRematchRequest?.()}
              className="nb-btn bg-[#FFE14D] px-5 py-2 text-sm font-bold flex items-center gap-2"
            >
              <RotateCcw className="w-4 h-4" /> Request Rematch
            </button>
          </div>
        )
      ) : (
        <button onClick={() => resetDeck(pairs)} className="nb-btn bg-[#FFE14D] px-5 py-2 text-sm font-bold flex items-center gap-2">
          <RotateCcw className="w-4 h-4" /> Shuffle New Deck
        </button>
      )}
    </div>
  );
};
