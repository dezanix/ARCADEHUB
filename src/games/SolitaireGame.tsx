import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Lightbulb,
  Pause,
  Play,
  RotateCcw,
  Save,
  Sparkles,
  Trophy,
  Undo2,
} from 'lucide-react';
import { useGameSdkBridge, type GameComponentProps, type GameLifecycleStatus } from '../sdk/ArcadeGameSDK';
import { soundFx } from '../sdk/soundFx';

export type Suit = 'S' | 'H' | 'D' | 'C';

export interface PlayingCard {
  id: string;
  suit: Suit;
  rank: number; // 1 (A) .. 13 (K)
  faceUp: boolean;
}

export interface KlondikeState {
  stock: PlayingCard[];
  waste: PlayingCard[];
  foundations: [PlayingCard[], PlayingCard[], PlayingCard[], PlayingCard[]];
  tableau: PlayingCard[][];
  score: number;
  moves: number;
}

type SelectionSource =
  | { zone: 'waste' }
  | { zone: 'foundation'; pileIndex: number }
  | { zone: 'tableau'; colIndex: number; cardIndex: number };

const SUITS: Suit[] = ['S', 'H', 'D', 'C'];
const SUIT_SYMBOLS: Record<Suit, string> = {
  S: '♠',
  H: '♥',
  D: '♦',
  C: '♣',
};

export function isRedSuit(suit: Suit): boolean {
  return suit === 'H' || suit === 'D';
}

export function formatRank(rank: number): string {
  if (rank === 1) return 'A';
  if (rank === 11) return 'J';
  if (rank === 12) return 'Q';
  if (rank === 13) return 'K';
  return String(rank);
}

export function createShuffledDeck(): PlayingCard[] {
  const deck: PlayingCard[] = [];
  for (const suit of SUITS) {
    for (let rank = 1; rank <= 13; rank++) {
      deck.push({ id: `${suit}${rank}`, suit, rank, faceUp: false });
    }
  }
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

export function dealKlondike(customDeck?: PlayingCard[]): KlondikeState {
  const deck = customDeck ? customDeck.map((c) => ({ ...c, faceUp: false })) : createShuffledDeck();
  const tableau: PlayingCard[][] = [[], [], [], [], [], [], []];
  let cursor = 0;

  for (let col = 0; col < 7; col++) {
    for (let row = 0; row <= col; row++) {
      const card = { ...deck[cursor++] };
      card.faceUp = row === col;
      tableau[col].push(card);
    }
  }

  const stock = deck.slice(cursor).map((c) => ({ ...c, faceUp: false }));
  return {
    stock,
    waste: [],
    foundations: [[], [], [], []],
    tableau,
    score: 0,
    moves: 0,
  };
}

export function canMoveToFoundation(card: PlayingCard, pile: PlayingCard[]): boolean {
  if (pile.length === 0) {
    return card.rank === 1;
  }
  const top = pile[pile.length - 1];
  return card.suit === top.suit && card.rank === top.rank + 1;
}

export function canMoveToTableau(card: PlayingCard, column: PlayingCard[]): boolean {
  if (column.length === 0) {
    return card.rank === 13;
  }
  const top = column[column.length - 1];
  if (!top.faceUp) return false;
  return isRedSuit(card.suit) !== isRedSuit(top.suit) && card.rank === top.rank - 1;
}

export function isGameWon(state: KlondikeState): boolean {
  return state.foundations.every((pile) => pile.length === 13);
}

function cloneState(s: KlondikeState): KlondikeState {
  return {
    stock: s.stock.map((c) => ({ ...c })),
    waste: s.waste.map((c) => ({ ...c })),
    foundations: [
      s.foundations[0].map((c) => ({ ...c })),
      s.foundations[1].map((c) => ({ ...c })),
      s.foundations[2].map((c) => ({ ...c })),
      s.foundations[3].map((c) => ({ ...c })),
    ],
    tableau: s.tableau.map((col) => col.map((c) => ({ ...c }))),
    score: s.score,
    moves: s.moves,
  };
}

function formatTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const SolitaireGame: React.FC<GameComponentProps> = ({
  metadata,
  savedState,
  onRegisterSdk,
  onScoreUpdate,
  onSaveSnapshot,
  onMatchFinish,
}) => {
  const [drawCount, setDrawCount] = useState<1 | 3>(() => (savedState?.drawCount === 3 ? 3 : 1));
  const [game, setGame] = useState<KlondikeState>(() => {
    if (savedState?.game && typeof savedState.game === 'object') {
      return savedState.game as KlondikeState;
    }
    return dealKlondike();
  });
  const [history, setHistory] = useState<KlondikeState[]>([]);
  const [selected, setSelected] = useState<SelectionSource | null>(null);
  const [hintIds, setHintIds] = useState<string[]>([]);
  const [elapsedSec, setElapsedSec] = useState<number>(() => Number(savedState?.elapsedSec ?? 0));
  const [status, setStatus] = useState<GameLifecycleStatus>('PLAYING');
  const [autoCompleting, setAutoCompleting] = useState(false);

  const dragPayloadRef = useRef<SelectionSource | null>(null);
  const wonReportedRef = useRef(false);

  const startNewGame = useCallback(
    (nextDraw: 1 | 3 = drawCount) => {
      setDrawCount(nextDraw);
      const fresh = dealKlondike();
      setGame(fresh);
      setHistory([]);
      setSelected(null);
      setHintIds([]);
      setElapsedSec(0);
      setAutoCompleting(false);
      wonReportedRef.current = false;
      setStatus('PLAYING');
      onScoreUpdate(0);
      soundFx.move();
    },
    [drawCount, onScoreUpdate],
  );

  useGameSdkBridge({
    metadata,
    status,
    score: game.score,
    onStart: () => startNewGame(drawCount),
    onPause: () => setStatus((s) => (s === 'PLAYING' ? 'PAUSED' : s)),
    onResume: () => setStatus((s) => (s === 'PAUSED' ? 'PLAYING' : s)),
    onRegisterSdk,
  });

  // Timer tick while playing
  useEffect(() => {
    if (status !== 'PLAYING' || game.moves === 0) return;
    const id = window.setInterval(() => {
      setElapsedSec((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [status, game.moves]);

  // Trigger win state cleanly
  useEffect(() => {
    if (isGameWon(game) && !wonReportedRef.current) {
      wonReportedRef.current = true;
      setAutoCompleting(false);
      const speedBonus = Math.max(100, 900 - elapsedSec * 2);
      const finalScore = game.score + speedBonus;
      setGame((prev) => ({ ...prev, score: finalScore }));
      onScoreUpdate(finalScore);
      setStatus('GAME_OVER');
      soundFx.win();
      onMatchFinish({
        score: finalScore,
        durationSec: Math.max(5, elapsedSec),
        won: true,
        mode: 'single',
      });
    }
  }, [game, elapsedSec, onMatchFinish, onScoreUpdate]);

  const canAutoComplete = useMemo(() => {
    if (status !== 'PLAYING' || isGameWon(game)) return false;
    if (game.stock.length > 0 || game.waste.length > 0) return false;
    return game.tableau.every((col) => col.every((card) => card.faceUp));
  }, [game, status]);

  const commitState = useCallback(
    (next: KlondikeState, sound: 'move' | 'score' = 'move') => {
      setHistory((prev) => [...prev.slice(-49), cloneState(game)]);
      setGame(next);
      setSelected(null);
      setHintIds([]);
      onScoreUpdate(next.score);
      if (sound === 'score') soundFx.score();
      else soundFx.move();
    },
    [game, onScoreUpdate],
  );

  // Auto-complete loop when all tableau cards are uncovered and stock/waste empty
  useEffect(() => {
    if (!autoCompleting || status !== 'PLAYING') return;
    const timer = window.setTimeout(() => {
      // Find lowest rank face-up top card on tableau that fits a foundation
      const next = cloneState(game);
      let moved = false;
      for (let col = 0; col < 7 && !moved; col++) {
        const pile = next.tableau[col];
        if (pile.length === 0) continue;
        const card = pile[pile.length - 1];
        for (let f = 0; f < 4; f++) {
          if (canMoveToFoundation(card, next.foundations[f])) {
            pile.pop();
            next.foundations[f].push(card);
            next.score += 10;
            next.moves += 1;
            moved = true;
            break;
          }
        }
      }
      if (moved) {
        setGame(next);
        onScoreUpdate(next.score);
        soundFx.score();
      } else {
        setAutoCompleting(false);
      }
    }, 85);
    return () => window.clearTimeout(timer);
  }, [autoCompleting, game, status, onScoreUpdate]);

  const handleDrawStock = useCallback(() => {
    if (status !== 'PLAYING' || autoCompleting) return;
    const next = cloneState(game);
    if (next.stock.length > 0) {
      const count = Math.min(drawCount, next.stock.length);
      for (let i = 0; i < count; i++) {
        const card = next.stock.pop()!;
        card.faceUp = true;
        next.waste.push(card);
      }
      next.moves += 1;
      commitState(next, 'move');
    } else if (next.waste.length > 0) {
      next.stock = next.waste.reverse().map((c) => ({ ...c, faceUp: false }));
      next.waste = [];
      next.score = Math.max(0, next.score - 20);
      next.moves += 1;
      commitState(next, 'move');
    }
  }, [game, drawCount, status, autoCompleting, commitState]);

  const getMovingCards = useCallback(
    (src: SelectionSource): PlayingCard[] => {
      if (src.zone === 'waste') {
        return game.waste.length > 0 ? [game.waste[game.waste.length - 1]] : [];
      }
      if (src.zone === 'foundation') {
        const f = game.foundations[src.pileIndex];
        return f.length > 0 ? [f[f.length - 1]] : [];
      }
      const col = game.tableau[src.colIndex];
      if (src.cardIndex < 0 || src.cardIndex >= col.length) return [];
      return col.slice(src.cardIndex);
    },
    [game],
  );

  const executeMoveToFoundation = useCallback(
    (src: SelectionSource, targetPileIdx: number): boolean => {
      if (src.zone === 'foundation') return false;
      const cards = getMovingCards(src);
      if (cards.length !== 1) return false;
      const card = cards[0];
      if (!canMoveToFoundation(card, game.foundations[targetPileIdx])) return false;

      const next = cloneState(game);
      if (src.zone === 'waste') {
        next.waste.pop();
      } else {
        next.tableau[src.colIndex].pop();
        const col = next.tableau[src.colIndex];
        if (col.length > 0 && !col[col.length - 1].faceUp) {
          col[col.length - 1].faceUp = true;
          next.score += 5;
        }
      }
      next.foundations[targetPileIdx].push(card);
      next.score += 10;
      next.moves += 1;
      commitState(next, 'score');
      return true;
    },
    [game, getMovingCards, commitState],
  );

  const executeMoveToTableau = useCallback(
    (src: SelectionSource, targetColIdx: number): boolean => {
      if (src.zone === 'tableau' && src.colIndex === targetColIdx) return false;
      const cards = getMovingCards(src);
      if (cards.length === 0 || !cards[0].faceUp) return false;
      if (!canMoveToTableau(cards[0], game.tableau[targetColIdx])) return false;

      const next = cloneState(game);
      if (src.zone === 'waste') {
        next.waste.pop();
        next.score += 5;
      } else if (src.zone === 'foundation') {
        next.foundations[src.pileIndex].pop();
        next.score = Math.max(0, next.score - 15);
      } else {
        const fromCol = next.tableau[src.colIndex];
        fromCol.splice(src.cardIndex);
        if (fromCol.length > 0 && !fromCol[fromCol.length - 1].faceUp) {
          fromCol[fromCol.length - 1].faceUp = true;
          next.score += 5;
        }
      }
      next.tableau[targetColIdx].push(...cards);
      next.moves += 1;
      commitState(next, 'move');
      return true;
    },
    [game, getMovingCards, commitState],
  );

  const tryAutoMove = useCallback(
    (src: SelectionSource): boolean => {
      const cards = getMovingCards(src);
      if (cards.length === 0) return false;
      if (cards.length === 1) {
        for (let f = 0; f < 4; f++) {
          if (executeMoveToFoundation(src, f)) return true;
        }
      }
      for (let col = 0; col < 7; col++) {
        if (src.zone === 'tableau' && src.colIndex === col) continue;
        // Avoid pointless King shuffle from empty-bottomed col to empty col
        if (src.zone === 'tableau' && src.cardIndex === 0 && game.tableau[col].length === 0) continue;
        if (executeMoveToTableau(src, col)) return true;
      }
      return false;
    },
    [getMovingCards, executeMoveToFoundation, executeMoveToTableau, game.tableau],
  );

  const handleCardClick = (src: SelectionSource) => {
    if (status !== 'PLAYING' || autoCompleting) return;

    if (!selected) {
      setSelected(src);
      return;
    }

    // Clicking exact same card -> attempt auto-move!
    const sameWaste = selected.zone === 'waste' && src.zone === 'waste';
    const sameFound =
      selected.zone === 'foundation' && src.zone === 'foundation' && selected.pileIndex === src.pileIndex;
    const sameTab =
      selected.zone === 'tableau' &&
      src.zone === 'tableau' &&
      selected.colIndex === src.colIndex &&
      selected.cardIndex === src.cardIndex;

    if (sameWaste || sameFound || sameTab) {
      if (!tryAutoMove(selected)) {
        setSelected(null);
      }
      return;
    }

    // Attempt move from `selected` onto `src` destination
    if (src.zone === 'foundation') {
      if (executeMoveToFoundation(selected, src.pileIndex)) return;
    } else if (src.zone === 'tableau') {
      if (executeMoveToTableau(selected, src.colIndex)) return;
    }

    // If invalid target, switch selection to clicked source
    setSelected(src);
  };

  const handleUndo = () => {
    if (history.length === 0 || status !== 'PLAYING' || autoCompleting) return;
    const prev = history[history.length - 1];
    setHistory((h) => h.slice(0, -1));
    setGame(prev);
    setSelected(null);
    setHintIds([]);
    onScoreUpdate(prev.score);
    soundFx.move();
  };

  const handleHint = () => {
    if (status !== 'PLAYING') return;
    // 1. Check Waste -> Foundation
    if (game.waste.length > 0) {
      const topW = game.waste[game.waste.length - 1];
      for (let f = 0; f < 4; f++) {
        if (canMoveToFoundation(topW, game.foundations[f])) {
          setHintIds([topW.id]);
          return;
        }
      }
    }
    // 2. Check Tableau top -> Foundation
    for (let col = 0; col < 7; col++) {
      const pile = game.tableau[col];
      if (pile.length === 0) continue;
      const topC = pile[pile.length - 1];
      for (let f = 0; f < 4; f++) {
        if (canMoveToFoundation(topC, game.foundations[f])) {
          setHintIds([topC.id]);
          return;
        }
      }
    }
    // 3. Check Tableau -> Tableau that reveals a face-down card or clears space for a King
    for (let col = 0; col < 7; col++) {
      const pile = game.tableau[col];
      const firstFaceUp = pile.findIndex((c) => c.faceUp);
      if (firstFaceUp === -1) continue;
      const head = pile[firstFaceUp];
      for (let dest = 0; dest < 7; dest++) {
        if (dest === col) continue;
        if (firstFaceUp === 0 && game.tableau[dest].length === 0) continue;
        if (canMoveToTableau(head, game.tableau[dest])) {
          setHintIds([head.id]);
          return;
        }
      }
    }
    // 4. Check Waste -> Tableau
    if (game.waste.length > 0) {
      const topW = game.waste[game.waste.length - 1];
      for (let dest = 0; dest < 7; dest++) {
        if (canMoveToTableau(topW, game.tableau[dest])) {
          setHintIds([topW.id]);
          return;
        }
      }
    }
    // 5. Fallback hint: draw from Stock
    setHintIds(['__STOCK__']);
  };

  const renderCardFace = (card: PlayingCard, isSelected: boolean, isHinted: boolean, compact = false) => {
    const red = isRedSuit(card.suit);
    const rankStr = formatRank(card.rank);
    const sym = SUIT_SYMBOLS[card.suit];

    return (
      <div
        className={`w-full h-full bg-white border-2 border-[#171717] flex flex-col justify-between p-1 sm:p-1.5 select-none transition-transform ${
          isSelected
            ? 'ring-3 ring-[#FFE14D] -translate-y-0.5 shadow-[4px_4px_0px_#171717]'
            : isHinted
              ? 'ring-3 ring-[#6685FF] shadow-[4px_4px_0px_#6685FF]'
              : 'shadow-[2px_2px_0px_#171717]'
        }`}
      >
        <div className={`flex items-center justify-between leading-none font-display ${red ? 'text-[#E11D48]' : 'text-[#171717]'}`}>
          <span className={compact ? 'text-xs sm:text-sm' : 'text-sm sm:text-base'}>{rankStr}</span>
          <span className={compact ? 'text-xs sm:text-sm' : 'text-sm sm:text-base'}>{sym}</span>
        </div>
        {!compact && (
          <div className={`text-center text-xl sm:text-3xl leading-none ${red ? 'text-[#E11D48]' : 'text-[#171717]'}`}>
            {sym}
          </div>
        )}
        <div className={`hidden sm:flex items-center justify-between leading-none font-display rotate-180 ${red ? 'text-[#E11D48]' : 'text-[#171717]'}`}>
          <span className="text-xs sm:text-sm">{rankStr}</span>
          <span className="text-xs sm:text-sm">{sym}</span>
        </div>
      </div>
    );
  };

  const renderCardBack = () => (
    <div className="w-full h-full bg-[#6685FF] border-2 border-[#171717] shadow-[2px_2px_0px_#171717] p-1 flex items-center justify-center">
      <div className="w-full h-full border-2 border-[#171717] bg-[#FFE14D]/25 flex items-center justify-center">
        <div className="w-3 h-3 sm:w-4 sm:h-4 rotate-45 bg-[#FFE14D] border-2 border-[#171717]" />
      </div>
    </div>
  );

  const visibleWaste = game.waste.slice(-3);

  return (
    <div className="w-full max-w-[920px] flex flex-col gap-4 select-none">
      {/* Top Action Deck */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-1.5 bg-[#FFFDF5] nb-border-2 p-1">
          {([1, 3] as (1 | 3)[]).map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => startNewGame(mode)}
              className={`px-3 py-1.5 font-mono text-xs font-bold transition-colors ${
                drawCount === mode
                  ? 'bg-[#FFE14D] text-[#171717] border-2 border-[#171717]'
                  : 'text-neutral-700 hover:bg-white'
              }`}
            >
              Draw {mode}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canAutoComplete && !autoCompleting && (
            <button
              type="button"
              onClick={() => setAutoCompleting(true)}
              className="nb-btn bg-[#B7F7A8] px-3 py-1.5 text-xs font-bold flex items-center gap-1.5"
            >
              <Sparkles className="w-3.5 h-3.5" /> Auto-Complete
            </button>
          )}
          <button
            type="button"
            onClick={handleHint}
            disabled={status !== 'PLAYING'}
            className="nb-btn bg-white px-3 py-1.5 text-xs font-bold flex items-center gap-1.5 disabled:opacity-40"
          >
            <Lightbulb className="w-3.5 h-3.5" /> Hint
          </button>
          <button
            type="button"
            onClick={handleUndo}
            disabled={history.length === 0 || status !== 'PLAYING' || autoCompleting}
            className="nb-btn bg-white px-3 py-1.5 text-xs font-bold flex items-center gap-1.5 disabled:opacity-40"
          >
            <Undo2 className="w-3.5 h-3.5" /> Undo
          </button>
          <button
            type="button"
            onClick={() => setStatus((s) => (s === 'PAUSED' ? 'PLAYING' : s === 'PLAYING' ? 'PAUSED' : s))}
            disabled={status === 'GAME_OVER'}
            className="nb-btn bg-white px-3 py-1.5 text-xs font-bold flex items-center gap-1.5 disabled:opacity-40"
          >
            {status === 'PAUSED' ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
            {status === 'PAUSED' ? 'Resume' : 'Pause'}
          </button>
          <button
            type="button"
            onClick={() =>
              onSaveSnapshot(
                { game, drawCount, elapsedSec },
                game.score,
                `Draw ${drawCount} · ${game.score} pts`,
              )
            }
            disabled={status === 'GAME_OVER'}
            className="nb-btn bg-[#B7F7A8] px-3 py-1.5 text-xs font-bold flex items-center gap-1.5 disabled:opacity-40"
          >
            <Save className="w-3.5 h-3.5" /> Save
          </button>
          <button
            type="button"
            onClick={() => startNewGame(drawCount)}
            className="nb-btn bg-[#FFE14D] px-3 py-1.5 text-xs font-bold flex items-center gap-1.5"
          >
            <RotateCcw className="w-3.5 h-3.5" /> New Deal
          </button>
        </div>
      </div>

      {/* Live Metrics Strip */}
      <div className="grid grid-cols-3 gap-2.5 sm:gap-4">
        <div className="nb-border bg-[#FFFDF5] px-3 py-2 flex items-center justify-between">
          <span className="font-mono text-[11px] font-bold text-neutral-600">SCORE</span>
          <span className="font-display text-lg sm:text-xl tabular-nums">{game.score}</span>
        </div>
        <div className="nb-border bg-[#FFE14D] px-3 py-2 flex items-center justify-between">
          <span className="font-mono text-[11px] font-bold text-[#171717]">MOVES</span>
          <span className="font-display text-lg sm:text-xl tabular-nums">{game.moves}</span>
        </div>
        <div className="nb-border bg-[#B7F7A8] px-3 py-2 flex items-center justify-between">
          <span className="font-mono text-[11px] font-bold text-[#171717]">TIME</span>
          <span className="font-display text-lg sm:text-xl tabular-nums">{formatTime(elapsedSec)}</span>
        </div>
      </div>

      {/* Main Felt Board (Neobrutalist Mint Felt Table) */}
      <div className="relative w-full nb-border nb-shadow-lg bg-[#166534] p-2.5 sm:p-4 lg:p-5">
        {/* Top Row: Stock + Waste | 4 Foundations */}
        <div className="grid grid-cols-7 gap-1.5 sm:gap-3 mb-4 sm:mb-6">
          {/* Stock Pile (Col 1) */}
          <div className="aspect-[5/7]">
            <button
              type="button"
              onClick={handleDrawStock}
              aria-label={game.stock.length > 0 ? `Draw from stock (${game.stock.length} left)` : 'Recycle waste to stock'}
              className={`w-full h-full relative block ${
                hintIds.includes('__STOCK__') ? 'ring-3 ring-[#FFE14D]' : ''
              }`}
            >
              {game.stock.length > 0 ? (
                <div className="w-full h-full relative">
                  {renderCardBack()}
                  <span className="absolute bottom-1 right-1 bg-[#171717] text-[#FFE14D] px-1 font-mono text-[10px] font-bold">
                    {game.stock.length}
                  </span>
                </div>
              ) : (
                <div className="w-full h-full border-2 border-dashed border-[#B7F7A8]/70 bg-[#14532D] flex flex-col items-center justify-center text-[#B7F7A8]">
                  <RotateCcw className="w-5 h-5" />
                </div>
              )}
            </button>
          </div>

          {/* Waste Pile (Col 2) */}
          <div className="aspect-[5/7] relative">
            {visibleWaste.length === 0 ? (
              <div className="w-full h-full border-2 border-dashed border-white/25 bg-[#14532D]/50" />
            ) : (
              visibleWaste.map((card, idx) => {
                const isTop = idx === visibleWaste.length - 1;
                const offsetX = drawCount === 3 ? idx * 10 : 0;
                const isSel = selected?.zone === 'waste' && isTop;
                const isHint = hintIds.includes(card.id) && isTop;
                return (
                  <div
                    key={card.id}
                    draggable={isTop && status === 'PLAYING'}
                    onDragStart={() => {
                      if (isTop) dragPayloadRef.current = { zone: 'waste' };
                    }}
                    onClick={() => isTop && handleCardClick({ zone: 'waste' })}
                    onDoubleClick={() => isTop && tryAutoMove({ zone: 'waste' })}
                    style={{ left: `${offsetX}px` }}
                    className={`absolute inset-0 w-full h-full ${isTop ? 'cursor-pointer z-10' : 'pointer-events-none opacity-90'}`}
                  >
                    {renderCardFace(card, isSel, isHint)}
                  </div>
                );
              })
            )}
          </div>

          {/* Spacer (Col 3) */}
          <div aria-hidden="true" />

          {/* 4 Foundation Piles (Cols 4..7) */}
          {game.foundations.map((pile, fIdx) => {
            const topCard = pile.length > 0 ? pile[pile.length - 1] : null;
            const isSel = selected?.zone === 'foundation' && selected.pileIndex === fIdx;
            const suitGuide = SUIT_SYMBOLS[SUITS[fIdx]];

            return (
              <div
                key={fIdx}
                className="aspect-[5/7]"
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  if (dragPayloadRef.current) {
                    executeMoveToFoundation(dragPayloadRef.current, fIdx);
                    dragPayloadRef.current = null;
                  }
                }}
              >
                <button
                  type="button"
                  onClick={() => {
                    if (selected) {
                      if (!executeMoveToFoundation(selected, fIdx)) {
                        setSelected(topCard ? { zone: 'foundation', pileIndex: fIdx } : null);
                      }
                    } else if (topCard) {
                      setSelected({ zone: 'foundation', pileIndex: fIdx });
                    }
                  }}
                  aria-label={`Foundation pile ${fIdx + 1}${topCard ? `: ${formatRank(topCard.rank)} ${SUIT_SYMBOLS[topCard.suit]}` : ' empty'}`}
                  className="w-full h-full block"
                >
                  {topCard ? (
                    renderCardFace(topCard, isSel, false)
                  ) : (
                    <div className="w-full h-full border-2 border-dashed border-[#FFE14D]/70 bg-[#14532D] flex flex-col items-center justify-center">
                      <span className="font-display text-lg sm:text-2xl text-[#FFE14D]/60">{suitGuide}</span>
                      <span className="font-mono text-[9px] font-bold text-[#FFE14D]/60">A</span>
                    </div>
                  )}
                </button>
              </div>
            );
          })}
        </div>

        {/* 7 Tableau Columns */}
        <div
          className="grid grid-cols-7 gap-1.5 sm:gap-3"
          style={{
            minHeight: `${Math.max(330, Math.max(1, ...game.tableau.map((c) => c.length)) * 24 + 165)}px`,
          }}
        >
          {game.tableau.map((col, colIdx) => (
            <div
              key={colIdx}
              className="relative"
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                if (dragPayloadRef.current) {
                  executeMoveToTableau(dragPayloadRef.current, colIdx);
                  dragPayloadRef.current = null;
                }
              }}
            >
              {col.length === 0 ? (
                <button
                  type="button"
                  onClick={() => selected && executeMoveToTableau(selected, colIdx)}
                  aria-label={`Empty column ${colIdx + 1}`}
                  className="w-full aspect-[5/7] border-2 border-dashed border-white/30 bg-[#14532D]/50 flex items-center justify-center font-display text-sm text-white/40"
                >
                  K
                </button>
              ) : (
                col.map((card, cardIdx) => {
                  const topOffset = cardIdx * 22;
                  const isSel =
                    selected?.zone === 'tableau' &&
                    selected.colIndex === colIdx &&
                    cardIdx >= selected.cardIndex;
                  const isHint = hintIds.includes(card.id);

                  return (
                    <div
                      key={card.id}
                      draggable={card.faceUp && status === 'PLAYING'}
                      onDragStart={() => {
                        if (card.faceUp) {
                          dragPayloadRef.current = { zone: 'tableau', colIndex: colIdx, cardIndex: cardIdx };
                        }
                      }}
                      onClick={(e) => {
                        e.stopPropagation();
                        if (!card.faceUp) return;
                        handleCardClick({ zone: 'tableau', colIndex: colIdx, cardIndex: cardIdx });
                      }}
                      onDoubleClick={(e) => {
                        e.stopPropagation();
                        if (!card.faceUp) return;
                        tryAutoMove({ zone: 'tableau', colIndex: colIdx, cardIndex: cardIdx });
                      }}
                      style={{ top: `${topOffset}px`, zIndex: cardIdx + 1 }}
                      className={`absolute left-0 right-0 aspect-[5/7] ${
                        card.faceUp ? 'cursor-pointer' : 'cursor-default'
                      }`}
                    >
                      {card.faceUp
                        ? renderCardFace(card, isSel, isHint, cardIdx < col.length - 1)
                        : renderCardBack()}
                    </div>
                  );
                })
              )}
            </div>
          ))}
        </div>

        {/* Pause Curtain */}
        {status === 'PAUSED' && (
          <div className="absolute inset-0 bg-[#171717]/92 flex flex-col items-center justify-center p-6 text-center z-40">
            <h3 className="font-display text-3xl text-[#FFE14D] mb-2">SOLITAIRE PAUSED</h3>
            <p className="font-mono text-xs text-neutral-300 mb-5">Timer paused at {formatTime(elapsedSec)}</p>
            <button
              type="button"
              onClick={() => setStatus('PLAYING')}
              className="nb-btn bg-[#B7F7A8] px-6 py-2.5 text-sm font-bold flex items-center gap-2"
            >
              <Play className="w-4 h-4" /> Resume Deal
            </button>
          </div>
        )}

        {/* Victory Curtain */}
        {status === 'GAME_OVER' && (
          <div className="absolute inset-0 bg-[#FFE14D]/95 flex flex-col items-center justify-center p-6 text-center z-40 border-[3px] border-[#171717]">
            <Trophy className="w-12 h-12 text-[#171717] mb-2" />
            <h3 className="font-display text-3xl sm:text-4xl text-[#171717]">SOLITAIRE CLEARED</h3>
            <p className="font-mono text-xs sm:text-sm font-bold text-[#171717] mt-2 mb-5">
              {game.moves} moves · {formatTime(elapsedSec)} · Score {game.score}
            </p>
            <button
              type="button"
              onClick={() => startNewGame(drawCount)}
              className="nb-btn bg-[#171717] text-[#FFE14D] px-6 py-2.5 text-sm font-bold flex items-center gap-2"
            >
              <RotateCcw className="w-4 h-4" /> Deal New Game
            </button>
          </div>
        )}
      </div>

      <p className="font-mono text-xs text-neutral-600 text-center">
        Drag cards, tap to select and place, or double-click any card to auto-send it to a Foundation or column.
      </p>
    </div>
  );
};
