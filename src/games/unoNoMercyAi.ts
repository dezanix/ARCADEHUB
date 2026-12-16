import {
  UNO_COLORS,
  getCardDrawValue,
  type UnoAiDifficulty,
  type UnoCard,
  type UnoClientView,
  type UnoColor,
  type UnoPublicPlayer,
} from './unoNoMercyEngine';

export type UnoAiCommand =
  | { type: 'play_card'; cardId: string; chosenColor?: UnoColor }
  | { type: 'draw_card' }
  | { type: 'pass_drawn_card' }
  | { type: 'choose_color'; color: UnoColor }
  | { type: 'choose_swap'; targetPlayerId: string }
  | { type: 'challenge'; decision: 'challenge' | 'accept' };

function pickBestHandColor(hand: UnoCard[], fallback: UnoColor = 'red'): UnoColor {
  const counts: Record<UnoColor, number> = { red: 0, yellow: 0, green: 0, blue: 0 };
  for (const c of hand) {
    if (c.color !== 'wild') {
      counts[c.color] += c.type === 'discard_all' ? 2.2 : 1;
    }
  }
  let best: UnoColor = fallback;
  let bestScore = -1;
  for (const color of UNO_COLORS) {
    if (counts[color] > bestScore) {
      bestScore = counts[color];
      best = color;
    }
  }
  return bestScore <= 0 ? UNO_COLORS[Math.floor(Math.random() * UNO_COLORS.length)] : best;
}

function getNeighborPlayers(view: UnoClientView, myPlayerId: string): {
  next: UnoPublicPlayer | null;
  prev: UnoPublicPlayer | null;
  others: UnoPublicPlayer[];
} {
  const n = view.players.length;
  const myIdx = view.players.findIndex((p) => p.id === myPlayerId);
  if (myIdx === -1 || n < 2) return { next: null, prev: null, others: [] };

  let next: UnoPublicPlayer | null = null;
  let prev: UnoPublicPlayer | null = null;

  for (let step = 1; step < n; step++) {
    const candidate = view.players[(myIdx + view.direction * step + n * 4) % n];
    if (!candidate.eliminated && !candidate.finishedOut) {
      next = candidate;
      break;
    }
  }
  for (let step = 1; step < n; step++) {
    const candidate = view.players[(myIdx - view.direction * step + n * 4) % n];
    if (!candidate.eliminated && !candidate.finishedOut) {
      prev = candidate;
      break;
    }
  }

  const others = view.players.filter((p) => !p.eliminated && !p.finishedOut && p.id !== myPlayerId);
  return { next, prev, others };
}

function pickBestSwapTarget(view: UnoClientView, aiId: string, difficulty: UnoAiDifficulty): string | null {
  const others = view.players.filter((p) => !p.eliminated && !p.finishedOut && p.id !== aiId);
  if (others.length === 0) return null;

  if (difficulty === 'easy') {
    return others[Math.floor(Math.random() * others.length)].id;
  }

  // Prefer the player with the FEWEST cards (especially someone about to win with 1-2 cards)
  const sorted = [...others].sort((a, b) => a.cardCount - b.cardCount);
  if (difficulty === 'normal' && sorted.length > 1 && Math.random() < 0.2) {
    return sorted[1].id;
  }
  return sorted[0].id;
}

function scoreCardForHardOrExpert(
  view: UnoClientView,
  card: UnoCard,
  difficulty: UnoAiDifficulty,
): number {
  const hand = view.myHand;
  const { next, prev, others } = getNeighborPlayers(view, view.myPlayerId);
  const nextCount = next?.cardCount ?? 7;
  const prevCount = prev?.cardCount ?? 7;
  const minOpponentCount = others.reduce((m, p) => Math.min(m, p.cardCount), 99);
  const isExpert = difficulty === 'expert';

  // If stacking is active, prefer lowest legal draw card so we save +10/+6 for emergencies unless next player is near Mercy limit (25)
  if (view.pendingDrawTotal > 0) {
    const val = getCardDrawValue(card);
    if (isExpert && nextCount >= 18) {
      return 100 + val; // Push neighbor toward 25-card Mercy elimination!
    }
    if (isExpert && nextCount <= 2) {
      return 90 + val;
    }
    return 100 - val;
  }

  let score = 20;

  // Discard All dumps every card of that color -> massive value when holding >= 2 of that color
  if (card.type === 'discard_all') {
    const sameColorCount = hand.filter((c) => c.color === card.color).length;
    score += sameColorCount * 16;
  }

  // 0 Pass Hands: awesome if our remaining hand is BIGGER than the previous player's hand, bad if ours is tiny!
  if (card.type === 'number' && card.value === 0) {
    const myAfter = hand.length - 1;
    const diff = myAfter - prevCount;
    score += diff * (isExpert ? 9 : 6);
    if (myAfter <= 2 && prevCount >= 5) score -= 35;
  }

  // 7 Swap Hands: great when our remaining hand is bigger than smallest opponent
  if (card.type === 'number' && card.value === 7) {
    const myAfter = hand.length - 1;
    const gain = myAfter - minOpponentCount;
    score += gain * (isExpert ? 10 : 7);
    if (myAfter <= 1) score -= 45;
  }

  // Aggressive disruption when next player is dangerously low (<= 3 cards) or near Mercy (>= 18 cards)
  const threatBoost = nextCount <= 2 ? 32 : nextCount <= 4 ? 14 : 0;
  const mercyKillBoost = nextCount >= 18 && isExpert ? 26 : 0;

  if (card.type === 'draw2' || card.type === 'draw4') {
    score += 12 + getCardDrawValue(card) * 1.5 + threatBoost + mercyKillBoost;
  } else if (card.type === 'skip') {
    score += 14 + threatBoost;
  } else if (card.type === 'skip_all') {
    score += 24 + (hand.length <= 3 ? 20 : 0);
  } else if (card.type === 'reverse') {
    if (others.length === 1) {
      score += 24; // Acts like Skip in 2P
    } else if (prev && prev.cardCount > nextCount + 2) {
      score += 18;
    } else {
      score += 6;
    }
  } else if (card.type === 'wild_color_roulette') {
    score += 10 + threatBoost + mercyKillBoost - (isExpert ? 8 : 4);
  } else if (card.type === 'wild_reverse_draw4' || card.type === 'wild_draw6' || card.type === 'wild_draw10') {
    // Save heavy Wilds unless pressured, closing out, or attacking a threat
    score -= 10;
    if (threatBoost > 0 || mercyKillBoost > 0) score += 28;
    if (hand.length <= 3) score += 18;
  } else if (card.type === 'wild') {
    score -= 6;
  } else if (card.type === 'number') {
    // Prefer color we hold more of (to clear colors cleanly) and slightly higher numbers
    const colorFreq = hand.filter((c) => c.color === card.color).length;
    score += 12 + colorFreq * 2 + (card.value ?? 0) * 0.4;
  }

  return score;
}

export function decideUnoAiAction(
  view: UnoClientView,
  difficulty: UnoAiDifficulty,
): UnoAiCommand | null {
  const aiId = view.myPlayerId;

  if (view.turnPhase === 'wild_challenge' && view.challenge?.challengerId === aiId) {
    // If holding a Wild Reverse +4 in Custom Challenge mode, counter-stack instead of risking +6!
    if (view.legalCardIds.length > 0 && (difficulty !== 'easy' || Math.random() < 0.5)) {
      const counterCard = view.myHand.find((c) => view.legalCardIds.includes(c.id));
      if (counterCard) {
        const remaining = view.myHand.filter((c) => c.id !== counterCard.id);
        return {
          type: 'play_card',
          cardId: counterCard.id,
          chosenColor: pickBestHandColor(remaining, view.activeColor),
        };
      }
    }

    const offender = view.players.find((p) => p.id === view.challenge?.offenderId);
    const offenderCount = offender?.cardCount ?? 5;

    if (difficulty === 'easy') {
      return { type: 'challenge', decision: Math.random() < 0.25 ? 'challenge' : 'accept' };
    }
    if (difficulty === 'normal') {
      return { type: 'challenge', decision: offenderCount >= 5 && Math.random() < 0.4 ? 'challenge' : 'accept' };
    }
    // Hard / Expert: higher card count means higher likelihood offender bluffed while holding previousColor
    const bluffProb = offenderCount >= 8 ? 0.62 : offenderCount >= 4 ? 0.35 : 0.12;
    const threshold = difficulty === 'expert' ? bluffProb : bluffProb * 0.9;
    return { type: 'challenge', decision: Math.random() < threshold ? 'challenge' : 'accept' };
  }

  if (view.currentPlayerId !== aiId && view.pendingActionPlayerId !== aiId) {
    return null;
  }

  if (view.turnPhase === 'drawing_penalty' || view.turnPhase === 'drawing_roulette') {
    return { type: 'draw_card' };
  }

  if (view.turnPhase === 'choose_color') {
    const color =
      difficulty === 'easy'
        ? UNO_COLORS[Math.floor(Math.random() * UNO_COLORS.length)]
        : pickBestHandColor(view.myHand, view.activeColor);
    return { type: 'choose_color', color };
  }

  if (view.turnPhase === 'choose_swap') {
    const target = pickBestSwapTarget(view, aiId, difficulty);
    if (target) return { type: 'choose_swap', targetPlayerId: target };
    return null;
  }

  if (view.turnPhase === 'drawn_playable' && view.drawnPlayableCardId) {
    const card = view.myHand.find((c) => c.id === view.drawnPlayableCardId);
    if (card) {
      return {
        type: 'play_card',
        cardId: card.id,
        chosenColor: card.color === 'wild' ? pickBestHandColor(view.myHand, view.activeColor) : undefined,
      };
    }
    return { type: 'pass_drawn_card' };
  }

  const legalCards = view.myHand.filter((c) => view.legalCardIds.includes(c.id));
  if (legalCards.length === 0) {
    return { type: 'draw_card' };
  }

  let chosen: UnoCard;
  if (difficulty === 'easy') {
    chosen = legalCards[Math.floor(Math.random() * legalCards.length)];
  } else if (difficulty === 'normal') {
    // Normal: prefer colored matches over wilds; lowest draw card when stacking
    const sorted = [...legalCards].sort((a, b) => {
      if (view.pendingDrawTotal > 0) {
        return getCardDrawValue(a) - getCardDrawValue(b);
      }
      const aWild = a.color === 'wild' ? 1 : 0;
      const bWild = b.color === 'wild' ? 1 : 0;
      if (aWild !== bWild) return aWild - bWild;
      return (b.value ?? 5) - (a.value ?? 5);
    });
    chosen = sorted[0];
  } else {
    const scored = [...legalCards].sort(
      (a, b) => scoreCardForHardOrExpert(view, b, difficulty) - scoreCardForHardOrExpert(view, a, difficulty),
    );
    chosen = scored[0];
  }

  const remainingHand = view.myHand.filter((c) => c.id !== chosen.id);
  const chosenColor =
    chosen.color === 'wild'
      ? difficulty === 'easy'
        ? UNO_COLORS[Math.floor(Math.random() * UNO_COLORS.length)]
        : pickBestHandColor(remainingHand, view.activeColor)
      : undefined;

  return {
    type: 'play_card',
    cardId: chosen.id,
    chosenColor,
  };
}

export function shouldAiCallUno(
  view: UnoClientView,
  aiId: string,
  difficulty: UnoAiDifficulty,
): boolean {
  const me = view.players.find((p) => p.id === aiId && !p.eliminated && !p.finishedOut);
  if (!me || me.calledUno || me.cardCount > 2 || me.cardCount === 0) return false;
  if (me.cardCount === 2 && view.currentPlayerId === aiId && view.legalCardIds.length > 0) {
    if (difficulty === 'easy') return Math.random() < 0.35;
    if (difficulty === 'normal') return Math.random() < 0.7;
    return true;
  }
  if (me.cardCount === 1) {
    if (difficulty === 'easy') return Math.random() < 0.45;
    return true;
  }
  return false;
}

export function pickUnoCatchTarget(
  view: UnoClientView,
  aiId: string,
  difficulty: UnoAiDifficulty,
): string | null {
  const vulnerable = view.players.find(
    (p) =>
      !p.eliminated &&
      !p.finishedOut &&
      p.id !== aiId &&
      p.cardCount === 1 &&
      !p.calledUno &&
      p.unoVulnerable,
  );
  if (!vulnerable) return null;
  if (difficulty === 'easy' && Math.random() < 0.65) return null;
  if (difficulty === 'normal' && Math.random() < 0.25) return null;
  return vulnerable.id;
}
