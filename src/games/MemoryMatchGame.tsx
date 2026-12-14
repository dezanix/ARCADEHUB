import React, { useEffect, useRef, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { useGameSdkBridge, type GameComponentProps, type GameLifecycleStatus } from '../sdk/ArcadeGameSDK';
import { soundFx } from '../sdk/soundFx';

const SYMBOLS = [
  '★', '◆', '▲', '●', '■', '✦', '✚', '✖', '✿', '☀', '☾', '⚡', '♠', '♥', '♦', '♣', '❖', '◈',
];

interface Card {
  id: number;
  symbol: string;
  flipped: boolean;
  matched: boolean;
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
}) => {
  const [pairs, setPairs] = useState<8 | 10 | 18>(8);
  const [cards, setCards] = useState<Card[]>(() => buildDeck(8));
  const [openIndices, setOpenIndices] = useState<number[]>([]);
  const [moves, setMoves] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [status, setStatus] = useState<GameLifecycleStatus>('PLAYING');
  const startTimeRef = useRef(Date.now());

  const resetDeck = (pairCount: 8 | 10 | 18 = pairs) => {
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
    score: Math.max(0, pairs * 100 - moves * 10),
    onStart: () => resetDeck(pairs),
    onPause: () => setStatus('PAUSED'),
    onResume: () => setStatus('PLAYING'),
    onRegisterSdk,
  });

  useEffect(() => {
    if (status !== 'PLAYING') return;
    const t = setInterval(() => setElapsed((e) => e + 1), 1000);
    return () => clearInterval(t);
  }, [status]);

  const handleCardClick = (idx: number) => {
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

  return (
    <div className="w-full flex flex-col items-center gap-4">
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

      <div
        className="grid gap-2.5 md:gap-3 bg-[#171717] p-3 md:p-4 nb-border nb-shadow-lg"
        style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
      >
        {cards.map((card, idx) => (
          <button
            key={card.id}
            onClick={() => handleCardClick(idx)}
            className={`${cardSizeClass} flex items-center justify-center font-display nb-border-2 transition-colors ${
              card.matched
                ? 'bg-[#B7F7A8]'
                : card.flipped
                  ? 'bg-[#FFE14D]'
                  : 'bg-[#6685FF] text-white hover:bg-[#5270e8]'
            }`}
          >
            {card.flipped || card.matched ? card.symbol : '?'}
          </button>
        ))}
      </div>

      {status === 'GAME_OVER' && (
        <div className="nb-card bg-[#B7F7A8] px-6 py-3 text-center font-bold">
          All {pairs} pairs matched in {moves} moves ({elapsed}s)!
        </div>
      )}

      <button onClick={() => resetDeck(pairs)} className="nb-btn bg-[#FFE14D] px-5 py-2 text-sm font-bold flex items-center gap-2">
        <RotateCcw className="w-4 h-4" /> Shuffle New Deck
      </button>
    </div>
  );
};
