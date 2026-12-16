export type UnoColor = 'red' | 'yellow' | 'green' | 'blue';
export type UnoCardColor = UnoColor | 'wild';

export type UnoCardType =
  | 'number'
  | 'draw2'
  | 'draw4'
  | 'skip'
  | 'skip_all'
  | 'reverse'
  | 'discard_all'
  | 'wild'
  | 'wild_reverse_draw4'
  | 'wild_draw6'
  | 'wild_draw10'
  | 'wild_color_roulette';

export interface UnoCard {
  id: string;
  color: UnoCardColor;
  type: UnoCardType;
  value?: number; // 0-9 for number cards
  drawValue?: number; // 2, 4, 6, 10 for draw/stack cards
}

export type UnoRuleset = 'official' | 'custom_challenge';
export type UnoAiDifficulty = 'easy' | 'normal' | 'hard' | 'expert';
export type UnoTurnPhase =
  | 'playing'
  | 'drawing_penalty'
  | 'drawing_roulette'
  | 'drawn_playable'
  | 'choose_color'
  | 'choose_swap'
  | 'wild_challenge'
  | 'finished';

export interface UnoMatchOptions {
  ruleset: UnoRuleset;
  maxPlayers: number;
  turnTimerSec: number; // 0 = no timer, or 15 / 25 / 35 / 45
  autoStart: boolean;
  expansionEnabled: boolean; // False by default (official Mattel core deck)
}

export interface UnoPlayerState {
  id: string;
  name: string;
  isAi: boolean;
  aiDifficulty?: UnoAiDifficulty;
  seatIndex: number;
  avatarColor: string;
  hand: UnoCard[];
  calledUno: boolean;
  unoVulnerable: boolean;
  eliminated: boolean;
  finishedOut?: boolean;
  eliminationReason?: 'mercy_25' | 'forfeit';
  rank?: number;
  connected: boolean;
  stats: {
    cardsPlayed: number;
    cardsDrawn: number;
    stacksHit: number;
    unoCalls: number;
    unoCatches: number;
    challengesWon: number;
    challengesLost: number;
    peakHandSize: number;
  };
}

export interface UnoPublicPlayer {
  id: string;
  name: string;
  isAi: boolean;
  aiDifficulty?: UnoAiDifficulty;
  seatIndex: number;
  avatarColor: string;
  cardCount: number;
  calledUno: boolean;
  unoVulnerable: boolean;
  eliminated: boolean;
  finishedOut?: boolean;
  eliminationReason?: 'mercy_25' | 'forfeit';
  rank?: number;
  connected: boolean;
  stats: UnoPlayerState['stats'];
}

export interface UnoChallengeState {
  offenderId: string;
  challengerId: string;
  previousColor: UnoColor;
  chosenColor: UnoColor;
  hadMatchingColor: boolean;
  penaltyAmount: number;
  failPenaltyAmount: number;
  deadlineAt: number;
  resolved: boolean;
}

export interface UnoLogEntry {
  id: string;
  timestamp: number;
  text: string;
  tone: 'info' | 'action' | 'penalty' | 'uno' | 'challenge' | 'win';
}

export interface UnoDrawVisualEvent {
  seq: number;
  playerId: string;
  playerName: string;
  kind: 'normal' | 'penalty' | 'roulette' | 'uno_catch' | 'challenge_penalty';
  count: number;
  remaining: number;
  targetColor?: UnoColor;
  hitTargetColor?: boolean;
  drawnCard?: UnoCard;
}

export interface UnoSwapVisualEvent {
  seq: number;
  kind: 'swap_7' | 'pass_0';
  actorId: string;
  actorName: string;
  targetId?: string;
  targetName?: string;
  actorNewCount: number;
  targetNewCount?: number;
}

export interface UnoGameState {
  matchId: string;
  mode: 'offline' | 'online';
  options: UnoMatchOptions;
  players: UnoPlayerState[];
  drawPile: UnoCard[];
  discardPile: UnoCard[];
  activeColor: UnoColor;
  direction: 1 | -1;
  currentPlayerIndex: number;
  turnPhase: UnoTurnPhase;
  pendingActionPlayerId: string | null;
  pendingWildCard: UnoCard | null;
  pendingPreviousColor: UnoColor | null;
  pendingHadMatchingColor: boolean;
  pendingDrawTotal: number;
  pendingDrawValue: number;
  pendingDrawSourceId: string | null;
  pendingRouletteCount: number;
  drawnPlayableCardId: string | null;
  mustPlayDrawnCard: boolean;
  challenge: UnoChallengeState | null;
  turnNumber: number;
  turnDeadlineAt: number | null;
  startedAt: number;
  finishedAt: number | null;
  winnerId: string | null;
  winReason: 'empty_hand' | 'last_standing' | 'forfeit' | null;
  eventLog: UnoLogEntry[];
  lastEffectBanner: string | null;
  visualSeq: number;
  lastDrawEvent: UnoDrawVisualEvent | null;
  lastSwapEvent: UnoSwapVisualEvent | null;
}

export interface UnoClientView {
  matchId: string;
  mode: 'offline' | 'online';
  options: UnoMatchOptions;
  myPlayerId: string;
  myHand: UnoCard[];
  legalCardIds: string[];
  players: UnoPublicPlayer[];
  drawPileCount: number;
  topDiscard: UnoCard;
  discardCount: number;
  activeColor: UnoColor;
  direction: 1 | -1;
  currentPlayerId: string;
  currentPlayerIndex: number;
  turnPhase: UnoTurnPhase;
  pendingActionPlayerId: string | null;
  pendingDrawTotal: number;
  pendingDrawValue: number;
  pendingRouletteCount: number;
  drawnPlayableCardId: string | null;
  mustPlayDrawnCard: boolean;
  challenge: Omit<UnoChallengeState, 'hadMatchingColor'> | null;
  turnNumber: number;
  turnDeadlineAt: number | null;
  startedAt: number;
  finishedAt: number | null;
  winnerId: string | null;
  winReason: 'empty_hand' | 'last_standing' | 'forfeit' | null;
  eventLog: UnoLogEntry[];
  lastEffectBanner: string | null;
  lastDrawEvent: UnoDrawVisualEvent | null;
  lastSwapEvent: UnoSwapVisualEvent | null;
}

export interface UnoActionResult {
  ok: boolean;
  error?: string;
  events: string[];
}

export const UNO_COLORS: UnoColor[] = ['red', 'yellow', 'green', 'blue'];

export const SEAT_AVATAR_COLORS = [
  '#FFE600',
  '#FF4545',
  '#4169FF',
  '#70E000',
  '#FF70A6',
  '#00D4FF',
  '#FF9F1C',
  '#B7F7A8',
  '#C77DFF',
  '#FFFFFF',
];

export const MERCY_CARD_LIMIT = 25;
export const CHALLENGE_WINDOW_MS = 10000;

export function createDefaultUnoOptions(overrides?: Partial<UnoMatchOptions>): UnoMatchOptions {
  return {
    ruleset: 'official',
    maxPlayers: 10,
    turnTimerSec: 25,
    autoStart: false,
    expansionEnabled: false,
    ...overrides,
  };
}

let cardUidCounter = 0;
function nextCardId(prefix: string): string {
  cardUidCounter += 1;
  return `${prefix}-${cardUidCounter}-${Math.random().toString(36).slice(2, 6)}`;
}

/**
 * Generates the official 168-card Mattel UNO Show 'Em No Mercy core deck:
 * - 80 Number cards (0-9 x 2 per color x 4 colors)
 * - 12 Draw 2 (3 per color)
 * - 8 Draw 4 (2 per color)
 * - 12 Skip (3 per color)
 * - 8 Skip Everyone (2 per color)
 * - 12 Reverse (3 per color)
 * - 12 Discard All (3 per color)
 * - 8 Wild Reverse Draw 4
 * - 4 Wild Draw 6
 * - 4 Wild Draw 10
 * - 8 Wild Color Roulette
 * Total = 168 cards.
 *
 * When expansionEnabled is true (off by default), appends optional expansion Wilds & heavy hitters.
 */
export function createUnoDeck(options?: {
  expansionEnabled?: boolean;
  deckCopies?: number;
  includePlainWild?: boolean;
}): UnoCard[] {
  const copies = Math.max(1, options?.deckCopies ?? 1);
  const cards: UnoCard[] = [];

  for (let copy = 0; copy < copies; copy++) {
    for (const color of UNO_COLORS) {
      // Numbers 0-9: 2 each per color = 20 per color (80 total)
      for (let num = 0; num <= 9; num++) {
        for (let i = 0; i < 2; i++) {
          cards.push({ id: nextCardId(`${color[0]}${num}`), color, type: 'number', value: num });
        }
      }
      // Draw 2: 3 per color = 12
      for (let i = 0; i < 3; i++) {
        cards.push({ id: nextCardId(`${color[0]}d2`), color, type: 'draw2', drawValue: 2 });
      }
      // Draw 4: 2 per color = 8
      for (let i = 0; i < 2; i++) {
        cards.push({ id: nextCardId(`${color[0]}d4`), color, type: 'draw4', drawValue: 4 });
      }
      // Skip: 3 per color = 12
      for (let i = 0; i < 3; i++) {
        cards.push({ id: nextCardId(`${color[0]}sk`), color, type: 'skip' });
      }
      // Skip Everyone: 2 per color = 8
      for (let i = 0; i < 2; i++) {
        cards.push({ id: nextCardId(`${color[0]}sa`), color, type: 'skip_all' });
      }
      // Reverse: 3 per color = 12
      for (let i = 0; i < 3; i++) {
        cards.push({ id: nextCardId(`${color[0]}rv`), color, type: 'reverse' });
      }
      // Discard All: 3 per color = 12
      for (let i = 0; i < 3; i++) {
        cards.push({ id: nextCardId(`${color[0]}da`), color, type: 'discard_all' });
      }
    }

    // Wild cards: 8 + 4 + 4 + 8 = 24
    for (let i = 0; i < 8; i++) {
      cards.push({ id: nextCardId('wr4'), color: 'wild', type: 'wild_reverse_draw4', drawValue: 4 });
    }
    for (let i = 0; i < 4; i++) {
      cards.push({ id: nextCardId('wd6'), color: 'wild', type: 'wild_draw6', drawValue: 6 });
    }
    for (let i = 0; i < 4; i++) {
      cards.push({ id: nextCardId('wd10'), color: 'wild', type: 'wild_draw10', drawValue: 10 });
    }
    for (let i = 0; i < 8; i++) {
      cards.push({ id: nextCardId('wcr'), color: 'wild', type: 'wild_color_roulette' });
    }

    if (options?.expansionEnabled || options?.includePlainWild) {
      for (let i = 0; i < 4; i++) {
        cards.push({ id: nextCardId('xw'), color: 'wild', type: 'wild' });
      }
    }

    if (options?.expansionEnabled) {
      // Optional No Mercy Expansion pack (disabled by default)
      for (let i = 0; i < 2; i++) {
        cards.push({ id: nextCardId('xwd6'), color: 'wild', type: 'wild_draw6', drawValue: 6 });
        cards.push({ id: nextCardId('xwd10'), color: 'wild', type: 'wild_draw10', drawValue: 10 });
      }
      for (const color of UNO_COLORS) {
        cards.push({ id: nextCardId(`x${color[0]}d4`), color, type: 'draw4', drawValue: 4 });
      }
    }
  }

  return cards;
}

export function shuffleUnoDeck(cards: UnoCard[], rng: () => number = Math.random): UnoCard[] {
  const copy = [...cards];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function formatUnoCardLabel(card: UnoCard): string {
  const colorPrefix = card.color === 'wild' ? '' : `${card.color.toUpperCase()} `;
  switch (card.type) {
    case 'number':
      return `${colorPrefix}${card.value}`;
    case 'draw2':
      return `${colorPrefix}+2`;
    case 'draw4':
      return `${colorPrefix}+4`;
    case 'skip':
      return `${colorPrefix}SKIP`;
    case 'skip_all':
      return `${colorPrefix}SKIP ALL`;
    case 'reverse':
      return `${colorPrefix}REVERSE`;
    case 'discard_all':
      return `${colorPrefix}DISCARD ALL`;
    case 'wild':
      return 'WILD';
    case 'wild_reverse_draw4':
      return 'WILD REVERSE +4';
    case 'wild_draw6':
      return 'WILD +6';
    case 'wild_draw10':
      return 'WILD +10';
    case 'wild_color_roulette':
      return 'WILD COLOR ROULETTE';
  }
}

export function getCardDrawValue(card: UnoCard): number {
  if (typeof card.drawValue === 'number') return card.drawValue;
  switch (card.type) {
    case 'draw2':
      return 2;
    case 'draw4':
    case 'wild_reverse_draw4':
      return 4;
    case 'wild_draw6':
      return 6;
    case 'wild_draw10':
      return 10;
    default:
      return 0;
  }
}

function addLog(
  state: UnoGameState,
  text: string,
  tone: UnoLogEntry['tone'] = 'info',
): void {
  state.eventLog.unshift({
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: Date.now(),
    text,
    tone,
  });
  if (state.eventLog.length > 40) {
    state.eventLog.length = 40;
  }
}

export function isUnoPlayerActive(
  player: Pick<UnoPlayerState, 'eliminated' | 'finishedOut'>,
): boolean {
  return !player.eliminated && !player.finishedOut;
}

export function getActivePlayers(state: UnoGameState): UnoPlayerState[] {
  return state.players.filter((p) => !p.eliminated && !p.finishedOut);
}

export function getNextActivePlayerIndex(
  state: UnoGameState,
  fromIndex: number,
  steps = 1,
  directionOverride?: 1 | -1,
): number {
  const n = state.players.length;
  if (n === 0) return 0;
  const dir = directionOverride ?? state.direction;
  let idx = ((fromIndex % n) + n) % n;
  let remaining = Math.max(1, steps);
  let guard = 0;

  while (remaining > 0 && guard < n * (steps + 2)) {
    idx = (idx + dir + n) % n;
    if (isUnoPlayerActive(state.players[idx])) {
      remaining -= 1;
    }
    guard += 1;
  }
  return idx;
}

export function reshuffleDiscardIntoDraw(state: UnoGameState): number {
  if (state.discardPile.length <= 1) return 0;
  const top = state.discardPile[state.discardPile.length - 1];
  const recycled = state.discardPile.slice(0, -1);
  state.discardPile = [top];
  state.drawPile.push(...shuffleUnoDeck(recycled));
  return recycled.length;
}

function drawSingleCard(state: UnoGameState): UnoCard | null {
  if (state.drawPile.length === 0) {
    reshuffleDiscardIntoDraw(state);
  }
  if (state.drawPile.length === 0) return null;
  return state.drawPile.pop() ?? null;
}

function finalizeRanksAndWinner(
  state: UnoGameState,
  winner: UnoPlayerState,
  reason: UnoGameState['winReason'],
  now = Date.now(),
): void {
  winner.rank = 1;
  state.winnerId = winner.id;
  state.winReason = reason;
  state.turnPhase = 'finished';
  state.pendingActionPlayerId = null;
  state.pendingWildCard = null;
  state.drawnPlayableCardId = null;
  state.challenge = null;
  state.turnDeadlineAt = null;
  state.finishedAt = now;

  // Rank remaining active players by fewest cards, then eliminated players keep their assigned rank
  const unrankedActive = state.players
    .filter((p) => p.id !== winner.id && !p.eliminated)
    .sort((a, b) => a.hand.length - b.hand.length || a.seatIndex - b.seatIndex);
  let rankCursor = 2;
  for (const p of unrankedActive) {
    p.rank = rankCursor++;
  }
  const eliminatedWithoutRank = state.players
    .filter((p) => p.eliminated && !p.rank)
    .sort((a, b) => a.seatIndex - b.seatIndex);
  for (const p of eliminatedWithoutRank) {
    p.rank = rankCursor++;
  }

  addLog(state, `${winner.name} wins the match!`, 'win');
  state.lastEffectBanner = `${winner.name} WINS!`;
}

function finalizeTournamentMatch(
  state: UnoGameState,
  lastSurvivor: UnoPlayerState | null,
  reasonIfNoFinisher: UnoGameState['winReason'],
  now = Date.now(),
): void {
  const finishers = state.players
    .filter((p) => p.finishedOut)
    .sort((a, b) => (a.rank ?? 99) - (b.rank ?? 99));

  if (finishers.length === 0) {
    if (lastSurvivor) {
      finalizeRanksAndWinner(state, lastSurvivor, reasonIfNoFinisher, now);
    }
    return;
  }

  const champion = finishers[0];
  champion.rank = champion.rank ?? 1;

  if (lastSurvivor && !lastSurvivor.rank) {
    lastSurvivor.rank = finishers.length + 1;
  }

  const unrankedEliminated = state.players
    .filter((p) => p.eliminated && !p.rank)
    .sort((a, b) => a.seatIndex - b.seatIndex);
  let fallbackCursor = finishers.length + (lastSurvivor ? 2 : 1);
  for (const p of unrankedEliminated) {
    p.rank = fallbackCursor++;
  }

  state.winnerId = champion.id;
  state.winReason = 'empty_hand';
  state.turnPhase = 'finished';
  state.pendingActionPlayerId = null;
  state.pendingWildCard = null;
  state.drawnPlayableCardId = null;
  state.challenge = null;
  state.turnDeadlineAt = null;
  state.finishedAt = now;

  addLog(
    state,
    `FINAL DUEL COMPLETE! ${champion.name} takes #1 Champion${lastSurvivor ? ` (${lastSurvivor.name} is last remaining)` : ''}!`,
    'win',
  );
  state.lastEffectBanner = `${champion.name} WINS!`;
}

export function checkMercyRule(
  state: UnoGameState,
  player: UnoPlayerState,
  now = Date.now(),
): boolean {
  if (player.eliminated || player.finishedOut) return false;
  if (player.hand.length > player.stats.peakHandSize) {
    player.stats.peakHandSize = player.hand.length;
  }
  if (player.hand.length < MERCY_CARD_LIMIT) return false;

  const eliminatedBefore = state.players.filter((p) => p.eliminated).length;
  player.eliminated = true;
  player.eliminationReason = 'mercy_25';
  player.calledUno = false;
  player.unoVulnerable = false;
  player.rank = state.players.length - eliminatedBefore;

  // Recycle eliminated player's cards back to bottom of draw pile
  if (player.hand.length > 0) {
    const returned = shuffleUnoDeck(player.hand);
    state.drawPile = [...returned, ...state.drawPile];
    player.hand = [];
  }

  addLog(state, `NO MERCY! ${player.name} hit ${MERCY_CARD_LIMIT}+ cards and was ELIMINATED!`, 'penalty');
  state.lastEffectBanner = `MERCY ELIMINATION: ${player.name}!`;

  const remaining = getActivePlayers(state);
  if (remaining.length <= 1) {
    finalizeTournamentMatch(state, remaining[0] ?? null, 'last_standing', now);
  }
  return true;
}

function setNextTurnDeadline(state: UnoGameState, now = Date.now()): void {
  if (state.turnPhase === 'finished') {
    state.turnDeadlineAt = null;
    return;
  }
  if (state.turnPhase === 'wild_challenge' && state.challenge) {
    state.turnDeadlineAt = state.challenge.deadlineAt;
    return;
  }
  const current = state.players[state.currentPlayerIndex];
  if (current?.isAi || state.options.turnTimerSec <= 0) {
    state.turnDeadlineAt = null;
    return;
  }
  state.turnDeadlineAt = now + state.options.turnTimerSec * 1000;
}

function advanceTurn(
  state: UnoGameState,
  fromIndex: number,
  steps = 1,
  now = Date.now(),
): void {
  if (state.turnPhase === 'finished') return;
  const active = getActivePlayers(state);
  if (active.length <= 1) {
    finalizeTournamentMatch(state, active[0] ?? null, 'last_standing', now);
    return;
  }
  const nextIdx =
    steps === 0 && state.players[fromIndex] && isUnoPlayerActive(state.players[fromIndex])
      ? fromIndex
      : getNextActivePlayerIndex(state, fromIndex, Math.max(1, steps));
  state.currentPlayerIndex = nextIdx;
  state.turnPhase = 'playing';
  state.pendingActionPlayerId = state.players[nextIdx].id;
  state.pendingRouletteCount = 0;
  state.drawnPlayableCardId = null;
  state.mustPlayDrawnCard = false;
  state.turnNumber += 1;
  setNextTurnDeadline(state, now);
}

function clearUnoVulnerabilityOnTurnAction(state: UnoGameState, actingPlayerId: string): void {
  for (const p of state.players) {
    if (p.id !== actingPlayerId && p.unoVulnerable) {
      p.unoVulnerable = false;
    }
  }
}

export function createUnoMatch(params: {
  matchId?: string;
  mode: 'offline' | 'online';
  players: { id: string; name: string; isAi?: boolean; aiDifficulty?: UnoAiDifficulty }[];
  options?: Partial<UnoMatchOptions>;
  rng?: () => number;
}): UnoGameState {
  const options = createDefaultUnoOptions(params.options);
  const rng = params.rng ?? Math.random;
  const totalPlayers = params.players.length;
  if (totalPlayers < 2) {
    throw new Error('UNO No Mercy requires at least 2 players.');
  }

  // Official core deck has 168 cards (enough for up to 20 players with 7 cards each = 140 cards).
  // For oversized offline tables (> 14 players), include a second deck copy so draw piles remain healthy.
  const deckCopies = totalPlayers > 14 ? Math.ceil((totalPlayers * 10) / 168) : 1;
  let drawPile = shuffleUnoDeck(
    createUnoDeck({
      expansionEnabled: options.expansionEnabled,
      deckCopies,
      includePlainWild: options.ruleset === 'custom_challenge',
    }),
    rng,
  );

  const players: UnoPlayerState[] = params.players.map((p, idx) => ({
    id: p.id,
    name: p.name,
    isAi: Boolean(p.isAi),
    aiDifficulty: p.aiDifficulty,
    seatIndex: idx,
    avatarColor: SEAT_AVATAR_COLORS[idx % SEAT_AVATAR_COLORS.length],
    hand: [],
    calledUno: false,
    unoVulnerable: false,
    eliminated: false,
    finishedOut: false,
    connected: true,
    stats: {
      cardsPlayed: 0,
      cardsDrawn: 0,
      stacksHit: 0,
      unoCalls: 0,
      unoCatches: 0,
      challengesWon: 0,
      challengesLost: 0,
      peakHandSize: 7,
    },
  }));

  // Deal 7 cards to each player
  for (let c = 0; c < 7; c++) {
    for (const p of players) {
      const dealt = drawPile.pop();
      if (dealt) p.hand.push(dealt);
    }
  }

  // Starting card rulebook procedure: avoid starting on an Action or Wild card (or 0/7 special number)
  // so Turn 1 starts cleanly on a pure colored number card.
  let startCardIndex = -1;
  for (let i = drawPile.length - 1; i >= 0; i--) {
    const candidate = drawPile[i];
    if (candidate.type === 'number' && candidate.value !== 0 && candidate.value !== 7) {
      startCardIndex = i;
      break;
    }
  }
  if (startCardIndex === -1) {
    // Fallback to any colored number card
    startCardIndex = drawPile.findIndex((c) => c.type === 'number');
  }
  if (startCardIndex === -1) startCardIndex = drawPile.length - 1;

  const [startCard] = drawPile.splice(startCardIndex, 1);
  drawPile = shuffleUnoDeck(drawPile, rng);

  const now = Date.now();
  const state: UnoGameState = {
    matchId: params.matchId ?? `uno-${now}-${Math.random().toString(36).slice(2, 7)}`,
    mode: params.mode,
    options,
    players,
    drawPile,
    discardPile: [startCard],
    activeColor: startCard.color === 'wild' ? 'red' : startCard.color,
    direction: 1,
    currentPlayerIndex: 0, // Player to dealer's left starts
    turnPhase: 'playing',
    pendingActionPlayerId: players[0].id,
    pendingWildCard: null,
    pendingPreviousColor: null,
    pendingHadMatchingColor: false,
    pendingDrawTotal: 0,
    pendingDrawValue: 0,
    pendingDrawSourceId: null,
    pendingRouletteCount: 0,
    drawnPlayableCardId: null,
    mustPlayDrawnCard: false,
    challenge: null,
    turnNumber: 1,
    turnDeadlineAt: null,
    startedAt: now,
    finishedAt: null,
    winnerId: null,
    winReason: null,
    eventLog: [],
    lastEffectBanner: `Match started! Top card: ${formatUnoCardLabel(startCard)}`,
    visualSeq: 0,
    lastDrawEvent: null,
    lastSwapEvent: null,
  };

  addLog(
    state,
    `Match started (${options.ruleset === 'custom_challenge' ? 'Custom Challenge' : 'Official No Mercy'}). Starting card: ${formatUnoCardLabel(startCard)}.`,
    'info',
  );
  setNextTurnDeadline(state, now);
  return state;
}

export function canCardBePlayed(
  state: UnoGameState,
  card: UnoCard,
  topDiscard?: UnoCard,
): boolean {
  const top = topDiscard ?? state.discardPile[state.discardPile.length - 1];
  if (!top) return false;

  if (state.turnPhase === 'wild_challenge') {
    return (
      state.options.ruleset === 'custom_challenge' &&
      getActivePlayers(state).length >= 3 &&
      card.type === 'wild_reverse_draw4'
    );
  }

  // If stacking penalty is active:
  // - Official: equal or higher draw value (>=)
  // - Custom Challenge: exact same draw value only (+2 on +2, +4 on +4, +6 on +6, +10 on +10);
  //   and in 1v1 solo (2 active players), Wild Reverse +4 cannot stack.
  if (state.pendingDrawTotal > 0) {
    const val = getCardDrawValue(card);
    if (state.options.ruleset === 'custom_challenge') {
      if (card.type === 'wild_reverse_draw4' && getActivePlayers(state).length === 2) {
        return false;
      }
      return val > 0 && val === state.pendingDrawValue;
    }
    return val > 0 && val >= state.pendingDrawValue;
  }

  if (card.color === 'wild') return true;
  if (card.color === state.activeColor) return true;
  if (card.type === 'number' && top.type === 'number' && card.value === top.value) return true;
  if (card.type !== 'number' && card.type === top.type) return true;
  return false;
}

export function getLegalCardIds(state: UnoGameState, playerId: string): string[] {
  if (state.turnPhase === 'finished') return [];
  const current = state.players[state.currentPlayerIndex];
  if (!current || current.id !== playerId || !isUnoPlayerActive(current)) return [];

  if (state.turnPhase === 'drawn_playable' && state.drawnPlayableCardId) {
    const drawn = current.hand.find((c) => c.id === state.drawnPlayableCardId);
    return drawn && canCardBePlayed(state, drawn) ? [drawn.id] : [];
  }

  if (
    state.options.ruleset === 'custom_challenge' &&
    state.turnPhase === 'wild_challenge' &&
    state.challenge?.challengerId === playerId &&
    getActivePlayers(state).length >= 3
  ) {
    return current.hand
      .filter((c) => c.type === 'wild_reverse_draw4')
      .map((c) => c.id);
  }

  if (state.turnPhase !== 'playing') return [];
  return current.hand.filter((c) => canCardBePlayed(state, c)).map((c) => c.id);
}

function finalizeCardResolution(
  state: UnoGameState,
  playerIdx: number,
  card: UnoCard,
  chosenWildColor: UnoColor | null,
  hadMatchingColorBeforeWild: boolean,
  previousColorBeforeWild: UnoColor,
  now: number,
): UnoActionResult {
  const player = state.players[playerIdx];
  const events: string[] = [];

  // Handle player emptying their hand
  if (player.hand.length === 0) {
    if (card.color !== 'wild') {
      state.activeColor = card.color;
    } else if (chosenWildColor) {
      state.activeColor = chosenWildColor;
    }

    if (state.options.ruleset !== 'custom_challenge') {
      finalizeRanksAndWinner(state, player, 'empty_hand', now);
      events.push(`${player.name} emptied their hand and won!`);
      return { ok: true, events };
    }

    // Custom Challenge Rules: match continues until only 1 active player remains after the final duel
    player.finishedOut = true;
    player.calledUno = false;
    player.unoVulnerable = false;
    const finishRank = state.players.filter((p) => p.finishedOut).length;
    player.rank = finishRank;

    const remaining = getActivePlayers(state);
    if (remaining.length <= 1) {
      finalizeTournamentMatch(state, remaining[0] ?? null, 'empty_hand', now);
      events.push(`${player.name} finished #${finishRank} — match ended!`);
      return { ok: true, events };
    }

    if (card.type === 'reverse' || card.type === 'wild_reverse_draw4') {
      state.direction = state.direction === 1 ? -1 : 1;
    }
    if (
      card.type === 'draw2' ||
      card.type === 'draw4' ||
      card.type === 'wild_draw6' ||
      card.type === 'wild_draw10' ||
      card.type === 'wild_reverse_draw4'
    ) {
      const val = getCardDrawValue(card);
      state.pendingDrawTotal += val;
      state.pendingDrawValue = Math.max(state.pendingDrawValue, val);
      state.pendingDrawSourceId = player.id;
      player.stats.stacksHit += 1;
    }

    const steps = card.type === 'skip' ? 2 : 1;
    const duelMsg =
      remaining.length === 2
        ? 'FINAL 1v1 DUEL BEGINS!'
        : `${remaining.length} players remaining!`;
    addLog(state, `${player.name} finished #${finishRank}! ${duelMsg}`, 'win');
    state.lastEffectBanner =
      remaining.length === 2
        ? `${player.name} #${finishRank} — FINAL DUEL!`
        : `${player.name} FINISHED #${finishRank}! (${remaining.length} LEFT)`;
    advanceTurn(state, playerIdx, steps, now);
    events.push(`${player.name} finished #${finishRank}`);
    return { ok: true, events };
  }

  // Flag UNO vulnerability if down to 1 card without pre-calling UNO
  if (player.hand.length === 1 && !player.calledUno) {
    player.unoVulnerable = true;
  } else if (player.hand.length > 1) {
    player.calledUno = false;
    player.unoVulnerable = false;
  }

  // Apply card color
  if (card.color !== 'wild') {
    state.activeColor = card.color;
  } else if (chosenWildColor) {
    state.activeColor = chosenWildColor;
  }

  const activeCount = getActivePlayers(state).length;

  // Handle Discard All (already stripped matching cards inside playUnoCard, or double-check here)
  if (card.type === 'number') {
    if (card.value === 0) {
      // 0's Pass Rule: every active player passes their entire hand to the next active player simultaneously
      const activeIndices = state.players
        .map((p, idx) => (isUnoPlayerActive(p) ? idx : -1))
        .filter((idx) => idx >= 0);

      if (activeIndices.length >= 2) {
        const order: number[] = [];
        let cursor = playerIdx;
        for (let i = 0; i < activeIndices.length; i++) {
          order.push(cursor);
          cursor = getNextActivePlayerIndex(state, cursor, 1);
        }
        const capturedHands = order.map((idx) => state.players[idx].hand);
        for (let i = 0; i < order.length; i++) {
          const receiverIdx = order[(i + 1) % order.length];
          const receiver = state.players[receiverIdx];
          receiver.hand = capturedHands[i];
          receiver.calledUno = receiver.hand.length === 1 ? receiver.calledUno : false;
          receiver.unoVulnerable = receiver.hand.length === 1 && !receiver.calledUno;
          if (receiver.hand.length > receiver.stats.peakHandSize) {
            receiver.stats.peakHandSize = receiver.hand.length;
          }
        }
        addLog(state, `${player.name} played 0 — ALL HANDS PASSED!`, 'action');
        state.lastEffectBanner = `0 PLAYED: PASS HANDS!`;
        state.visualSeq = (state.visualSeq ?? 0) + 1;
        state.lastSwapEvent = {
          seq: state.visualSeq,
          kind: 'pass_0',
          actorId: player.id,
          actorName: player.name,
          actorNewCount: player.hand.length,
        };
        events.push('All hands passed');
      }
      advanceTurn(state, playerIdx, 1, now);
      return { ok: true, events };
    }

    if (card.value === 7) {
      // 7's Swap Rule: player must choose another active player to swap hands with
      if (activeCount >= 2) {
        state.turnPhase = 'choose_swap';
        state.pendingActionPlayerId = player.id;
        state.lastEffectBanner = `${player.name} played 7 — choose a hand to SWAP!`;
        addLog(state, `${player.name} played 7 — choosing swap target.`, 'action');
        setNextTurnDeadline(state, now);
        events.push('Choose swap target');
        return { ok: true, events };
      }
      advanceTurn(state, playerIdx, 1, now);
      return { ok: true, events };
    }

    advanceTurn(state, playerIdx, 1, now);
    return { ok: true, events };
  }

  switch (card.type) {
    case 'discard_all': {
      const msg = `${player.name} played DISCARD ALL (${state.activeColor.toUpperCase()})!`;
      addLog(state, msg, 'action');
      state.lastEffectBanner = msg;
      advanceTurn(state, playerIdx, 1, now);
      return { ok: true, events: [msg] };
    }

    case 'skip': {
      const skippedIdx = getNextActivePlayerIndex(state, playerIdx, 1);
      const skippedName = state.players[skippedIdx]?.name ?? 'Next player';
      addLog(state, `${player.name} skipped ${skippedName}!`, 'action');
      state.lastEffectBanner = `SKIPPED ${skippedName}!`;
      advanceTurn(state, playerIdx, 2, now);
      return { ok: true, events: [`Skipped ${skippedName}`] };
    }

    case 'skip_all': {
      addLog(state, `${player.name} played SKIP EVERYONE — plays again!`, 'action');
      state.lastEffectBanner = `SKIP EVERYONE! ${player.name} goes again!`;
      advanceTurn(state, playerIdx, 0, now);
      return { ok: true, events: [`${player.name} skipped everyone`] };
    }

    case 'reverse': {
      state.direction = state.direction === 1 ? -1 : 1;
      if (activeCount === 2) {
        addLog(state, `${player.name} played REVERSE (2P Skip) — plays again!`, 'action');
        state.lastEffectBanner = `REVERSE! ${player.name} plays again!`;
        advanceTurn(state, playerIdx, 0, now);
      } else {
        addLog(
          state,
          `${player.name} reversed direction (${state.direction === 1 ? 'Clockwise' : 'Counter-Clockwise'})!`,
          'action',
        );
        state.lastEffectBanner = `DIRECTION REVERSED!`;
        advanceTurn(state, playerIdx, 1, now);
      }
      return { ok: true, events: ['Direction reversed'] };
    }

    case 'draw2':
    case 'draw4': {
      const val = getCardDrawValue(card);
      state.pendingDrawTotal += val;
      state.pendingDrawValue = val;
      state.pendingDrawSourceId = player.id;
      player.stats.stacksHit += 1;
      addLog(
        state,
        `${player.name} played ${formatUnoCardLabel(card)} (Stack total: +${state.pendingDrawTotal})!`,
        'penalty',
      );
      state.lastEffectBanner = `STACK AT +${state.pendingDrawTotal}!`;
      advanceTurn(state, playerIdx, 1, now);
      return { ok: true, events: [`Stack +${state.pendingDrawTotal}`] };
    }

    case 'wild': {
      addLog(state, `${player.name} played WILD → ${state.activeColor.toUpperCase()}`, 'action');
      state.lastEffectBanner = `COLOR → ${state.activeColor.toUpperCase()}`;
      advanceTurn(state, playerIdx, 1, now);
      return { ok: true, events: [`Color ${state.activeColor}`] };
    }

    case 'wild_draw6':
    case 'wild_draw10': {
      const val = getCardDrawValue(card);
      state.pendingDrawTotal += val;
      state.pendingDrawValue = val;
      state.pendingDrawSourceId = player.id;
      player.stats.stacksHit += 1;
      addLog(
        state,
        `${player.name} played WILD +${val} → ${state.activeColor.toUpperCase()} (Stack: +${state.pendingDrawTotal})!`,
        'penalty',
      );
      state.lastEffectBanner = `WILD +${val} (${state.activeColor.toUpperCase()}) · STACK +${state.pendingDrawTotal}!`;
      advanceTurn(state, playerIdx, 1, now);
      return { ok: true, events: [`Wild +${val}`] };
    }

    case 'wild_color_roulette': {
      const targetIdx = getNextActivePlayerIndex(state, playerIdx, 1);
      const target = state.players[targetIdx];
      state.currentPlayerIndex = targetIdx;
      state.turnPhase = 'drawing_roulette';
      state.pendingActionPlayerId = target.id;
      state.pendingRouletteCount = 0;
      state.drawnPlayableCardId = null;
      state.mustPlayDrawnCard = false;

      addLog(
        state,
        `COLOR ROULETTE (${state.activeColor.toUpperCase()})! ${target.name} must pick cards 1-by-1 until finding ${state.activeColor.toUpperCase()}!`,
        'penalty',
      );
      state.lastEffectBanner = `COLOR ROULETTE (${state.activeColor.toUpperCase()}) → ${target.name} picks 1-by-1!`;
      setNextTurnDeadline(state, now);
      return { ok: true, events: [`Color Roulette started on ${target.name}`] };
    }

    case 'wild_reverse_draw4': {
      // Reverse direction first
      state.direction = state.direction === 1 ? -1 : 1;

      if (activeCount === 2) {
        if (state.options.ruleset === 'custom_challenge') {
          // Custom Rules 1v1 (solo): acts as Reverse only (no +4 draw, no stack)
          addLog(
            state,
            `${player.name} played WILD REVERSE +4 (${state.activeColor.toUpperCase()}) in 1v1 — Reverse only (no +4 draw/stack)!`,
            'action',
          );
          state.lastEffectBanner = `1v1 REVERSE → ${state.activeColor.toUpperCase()}!`;
          advanceTurn(state, playerIdx, 0, now);
          return { ok: true, events: ['1v1 Wild Reverse (no +4 draw/stack)'] };
        }

        // Official 2-player rule: direction reverses and penalty returns to the player who played it!
        player.stats.stacksHit += 1;
        state.pendingDrawTotal += 4;
        state.pendingDrawValue = Math.max(state.pendingDrawValue, 4);
        state.pendingDrawSourceId = player.id;
        addLog(
          state,
          `2P WILD REVERSE +4 (${state.activeColor.toUpperCase()})! Penalty (+${state.pendingDrawTotal}) bounced back to ${player.name}!`,
          'penalty',
        );
        state.lastEffectBanner = `2P REVERSE +4 BOUNCE → ${player.name}!`;
        advanceTurn(state, playerIdx, 0, now);
        return { ok: true, events: ['2P Wild Reverse Draw 4 bounced back'] };
      }

      player.stats.stacksHit += 1;

      const nextIdx = getNextActivePlayerIndex(state, playerIdx, 1);
      const target = state.players[nextIdx];

      // Custom Challenge mode: only open challenge if not already part of an active stack
      if (state.options.ruleset === 'custom_challenge' && state.pendingDrawTotal === 0) {
        state.currentPlayerIndex = nextIdx;
        state.turnPhase = 'wild_challenge';
        state.pendingActionPlayerId = target.id;
        state.pendingDrawSourceId = player.id;
        state.challenge = {
          offenderId: player.id,
          challengerId: target.id,
          previousColor: previousColorBeforeWild,
          chosenColor: state.activeColor,
          hadMatchingColor: hadMatchingColorBeforeWild,
          penaltyAmount: 4,
          failPenaltyAmount: 6,
          deadlineAt: now + CHALLENGE_WINDOW_MS,
          resolved: false,
        };
        addLog(
          state,
          `${player.name} played WILD REVERSE +4 (${state.activeColor.toUpperCase()})! ${target.name} can CHALLENGE or ACCEPT (10s).`,
          'challenge',
        );
        state.lastEffectBanner = `${target.name}: CHALLENGE or ACCEPT +4?`;
        setNextTurnDeadline(state, now);
        return { ok: true, events: ['Challenge window opened'] };
      }

      // Official No Mercy mode (or stacked on existing penalty)
      state.pendingDrawTotal += 4;
      state.pendingDrawValue = Math.max(state.pendingDrawValue, 4);
      state.pendingDrawSourceId = player.id;
      addLog(
        state,
        `${player.name} played WILD REVERSE +4 (${state.activeColor.toUpperCase()})! Stack at +${state.pendingDrawTotal} for ${target.name}.`,
        'penalty',
      );
      state.lastEffectBanner = `WILD REVERSE +4 → ${target.name} (+${state.pendingDrawTotal})`;
      advanceTurn(state, playerIdx, 1, now);
      return { ok: true, events: [`Wild Reverse +4 on ${target.name}`] };
    }
  }
}

export function playUnoCard(
  state: UnoGameState,
  playerId: string,
  cardId: string,
  optionalChosenColor?: UnoColor,
  now = Date.now(),
): UnoActionResult {
  if (state.turnPhase === 'finished') {
    return { ok: false, error: 'Match is already finished.', events: [] };
  }
  const playerIdx = state.currentPlayerIndex;
  const player = state.players[playerIdx];
  if (!player || player.id !== playerId || !isUnoPlayerActive(player)) {
    return { ok: false, error: 'It is not your turn.', events: [] };
  }
  const isWildCounterPlay =
    state.options.ruleset === 'custom_challenge' &&
    state.turnPhase === 'wild_challenge' &&
    state.challenge?.challengerId === playerId &&
    getActivePlayers(state).length >= 3;

  if (state.turnPhase !== 'playing' && state.turnPhase !== 'drawn_playable' && !isWildCounterPlay) {
    return { ok: false, error: `Cannot play card during phase: ${state.turnPhase}.`, events: [] };
  }
  if (state.turnPhase === 'drawn_playable' && state.drawnPlayableCardId !== cardId) {
    return { ok: false, error: 'You may only play the card you just drew.', events: [] };
  }

  const cardIndex = player.hand.findIndex((c) => c.id === cardId);
  if (cardIndex === -1) {
    return { ok: false, error: 'Card not found in hand.', events: [] };
  }
  const card = player.hand[cardIndex];
  if (!canCardBePlayed(state, card)) {
    return { ok: false, error: 'That card cannot be played on the current discard.', events: [] };
  }

  if (isWildCounterPlay && state.challenge) {
    state.pendingDrawTotal += state.challenge.penaltyAmount;
    state.pendingDrawValue = Math.max(state.pendingDrawValue, state.challenge.penaltyAmount);
    state.pendingDrawSourceId = state.challenge.offenderId;
    state.challenge = null;
  }

  clearUnoVulnerabilityOnTurnAction(state, playerId);

  const previousColor = state.activeColor;
  const hadMatchingColor =
    card.type === 'wild_reverse_draw4' &&
    player.hand.some((c) => c.id !== card.id && c.color === previousColor);

  // Remove played card
  player.hand.splice(cardIndex, 1);
  player.stats.cardsPlayed += 1;

  // Discard All: also remove all remaining cards of the same color from hand
  if (card.type === 'discard_all') {
    const extras = player.hand.filter((c) => c.color === card.color);
    if (extras.length > 0) {
      player.hand = player.hand.filter((c) => c.color !== card.color);
      player.stats.cardsPlayed += extras.length;
      state.discardPile.push(...extras);
    }
  }

  state.discardPile.push(card);
  state.drawnPlayableCardId = null;
  state.mustPlayDrawnCard = false;

  if (card.color === 'wild') {
    if (player.hand.length === 0) {
      return finalizeCardResolution(
        state,
        playerIdx,
        card,
        optionalChosenColor ?? previousColor,
        hadMatchingColor,
        previousColor,
        now,
      );
    }
    if (optionalChosenColor) {
      return finalizeCardResolution(
        state,
        playerIdx,
        card,
        optionalChosenColor,
        hadMatchingColor,
        previousColor,
        now,
      );
    }
    // Wait for player to pick color
    state.turnPhase = 'choose_color';
    state.pendingActionPlayerId = player.id;
    state.pendingWildCard = card;
    state.pendingPreviousColor = previousColor;
    state.pendingHadMatchingColor = hadMatchingColor;
    state.lastEffectBanner = `${player.name} is choosing the Wild color...`;
    setNextTurnDeadline(state, now);
    return { ok: true, events: ['Choose a Wild color'] };
  }

  return finalizeCardResolution(
    state,
    playerIdx,
    card,
    null,
    false,
    previousColor,
    now,
  );
}

export function chooseWildColor(
  state: UnoGameState,
  playerId: string,
  color: UnoColor,
  now = Date.now(),
): UnoActionResult {
  if (state.turnPhase !== 'choose_color' || state.pendingActionPlayerId !== playerId) {
    return { ok: false, error: 'Not expecting a color choice from you.', events: [] };
  }
  if (!UNO_COLORS.includes(color)) {
    return { ok: false, error: 'Invalid UNO color.', events: [] };
  }
  const card = state.pendingWildCard;
  const prevColor = state.pendingPreviousColor ?? state.activeColor;
  const hadMatch = state.pendingHadMatchingColor;

  state.pendingWildCard = null;
  state.pendingPreviousColor = null;
  state.pendingHadMatchingColor = false;

  if (!card) {
    state.activeColor = color;
    advanceTurn(state, state.currentPlayerIndex, 1, now);
    return { ok: true, events: [`Color set to ${color}`] };
  }

  return finalizeCardResolution(
    state,
    state.currentPlayerIndex,
    card,
    color,
    hadMatch,
    prevColor,
    now,
  );
}

export function chooseSwapTarget(
  state: UnoGameState,
  playerId: string,
  targetPlayerId: string,
  now = Date.now(),
): UnoActionResult {
  if (state.turnPhase !== 'choose_swap' || state.pendingActionPlayerId !== playerId) {
    return { ok: false, error: 'Not expecting a hand swap target.', events: [] };
  }
  const player = state.players[state.currentPlayerIndex];
  const target = state.players.find((p) => p.id === targetPlayerId && isUnoPlayerActive(p));
  if (!player || !target || target.id === player.id) {
    return { ok: false, error: 'Choose another active player to swap hands with.', events: [] };
  }

  const tempHand = player.hand;
  player.hand = target.hand;
  target.hand = tempHand;

  player.calledUno = player.hand.length === 1 ? player.calledUno : false;
  player.unoVulnerable = player.hand.length === 1 && !player.calledUno;
  target.calledUno = target.hand.length === 1 ? target.calledUno : false;
  target.unoVulnerable = target.hand.length === 1 && !target.calledUno;

  if (player.hand.length > player.stats.peakHandSize) {
    player.stats.peakHandSize = player.hand.length;
  }
  if (target.hand.length > target.stats.peakHandSize) {
    target.stats.peakHandSize = target.hand.length;
  }

  addLog(state, `${player.name} SWAPPED HANDS with ${target.name}!`, 'action');
  state.lastEffectBanner = `${player.name} ⇄ ${target.name} HANDS SWAPPED!`;
  state.visualSeq = (state.visualSeq ?? 0) + 1;
  state.lastSwapEvent = {
    seq: state.visualSeq,
    kind: 'swap_7',
    actorId: player.id,
    actorName: player.name,
    targetId: target.id,
    targetName: target.name,
    actorNewCount: player.hand.length,
    targetNewCount: target.hand.length,
  };

  advanceTurn(state, state.currentPlayerIndex, 1, now);
  return { ok: true, events: [`Swapped hands with ${target.name}`] };
}

export function drawCardAction(
  state: UnoGameState,
  playerId: string,
  now = Date.now(),
): UnoActionResult {
  if (state.turnPhase === 'finished') {
    return { ok: false, error: 'Match is already finished.', events: [] };
  }
  const playerIdx = state.currentPlayerIndex;
  const player = state.players[playerIdx];
  if (!player || player.id !== playerId || !isUnoPlayerActive(player)) {
    return { ok: false, error: 'It is not your turn.', events: [] };
  }
  if (
    state.turnPhase !== 'playing' &&
    state.turnPhase !== 'drawing_penalty' &&
    state.turnPhase !== 'drawing_roulette'
  ) {
    return { ok: false, error: 'Cannot draw right now.', events: [] };
  }

  clearUnoVulnerabilityOnTurnAction(state, playerId);

  // Case 1: Wild Color Roulette — pick 1 card per click until activeColor is obtained or Mercy hits
  if (state.turnPhase === 'drawing_roulette') {
    const drawn = drawSingleCard(state);
    if (!drawn) {
      addLog(state, `${player.name} finished Color Roulette (draw pile empty).`, 'penalty');
      state.lastEffectBanner = `ROULETTE ENDED — NO CARDS LEFT`;
      state.pendingRouletteCount = 0;
      advanceTurn(state, playerIdx, 1, now);
      return { ok: true, events: ['Color Roulette ended (empty deck)'] };
    }

    player.hand.push(drawn);
    player.stats.cardsDrawn += 1;
    state.pendingRouletteCount = (state.pendingRouletteCount ?? 0) + 1;
    if (player.hand.length > 1) {
      player.calledUno = false;
      player.unoVulnerable = false;
    }

    const hitColor = drawn.color === state.activeColor;
    const hitCap = state.pendingRouletteCount >= 30;
    state.visualSeq = (state.visualSeq ?? 0) + 1;
    state.lastDrawEvent = {
      seq: state.visualSeq,
      playerId: player.id,
      playerName: player.name,
      kind: 'roulette',
      count: state.pendingRouletteCount,
      remaining: hitColor || hitCap ? 0 : 1,
      targetColor: state.activeColor,
      hitTargetColor: hitColor,
      drawnCard: drawn,
    };

    const eliminated = checkMercyRule(state, player, now);
    if (eliminated) {
      addLog(
        state,
        `COLOR ROULETTE (${state.activeColor.toUpperCase()})! ${player.name} drew ${state.pendingRouletteCount} card(s) — MERCY ELIMINATED!`,
        'penalty',
      );
      state.pendingRouletteCount = 0;
      if (state.winnerId === null) {
        advanceTurn(state, playerIdx, 1, now);
      }
      return { ok: true, events: ['Color Roulette Mercy elimination'] };
    }

    if (hitColor || hitCap) {
      const totalDrawn = state.pendingRouletteCount;
      addLog(
        state,
        `COLOR ROULETTE (${state.activeColor.toUpperCase()})! ${player.name} drew ${totalDrawn} card${totalDrawn === 1 ? '' : 's'}${hitColor ? '' : ' (deck limit)'} and lost their turn!`,
        'penalty',
      );
      state.lastEffectBanner = hitColor
        ? `ROULETTE HIT ${state.activeColor.toUpperCase()} (${totalDrawn} cards)! Turn lost`
        : `ROULETTE ENDED (${totalDrawn} cards)! Turn lost`;
      state.pendingRouletteCount = 0;
      advanceTurn(state, playerIdx, 1, now);
      return { ok: true, events: [`Color Roulette complete (${totalDrawn} cards)`] };
    }

    state.lastEffectBanner = `ROULETTE (${state.activeColor.toUpperCase()}): ${player.name} picked #${state.pendingRouletteCount} — pick again!`;
    setNextTurnDeadline(state, now);
    return { ok: true, events: ['Roulette picked 1 card'] };
  }

  // Case 2: Active Draw Penalty Stack — pick 1 card per click until pendingDrawTotal === 0
  if (state.pendingDrawTotal > 0) {
    state.turnPhase = 'drawing_penalty';
    const card = drawSingleCard(state);
    state.pendingDrawTotal = Math.max(0, state.pendingDrawTotal - 1);

    if (card) {
      player.hand.push(card);
      player.stats.cardsDrawn += 1;
      if (player.hand.length > 1) {
        player.calledUno = false;
        player.unoVulnerable = false;
      }
    }

    state.visualSeq = (state.visualSeq ?? 0) + 1;
    state.lastDrawEvent = {
      seq: state.visualSeq,
      playerId: player.id,
      playerName: player.name,
      kind: 'penalty',
      count: 1,
      remaining: state.pendingDrawTotal,
      drawnCard: card ?? undefined,
    };

    const eliminated = checkMercyRule(state, player, now);
    if (eliminated) {
      state.pendingDrawTotal = 0;
      state.pendingDrawValue = 0;
      state.pendingDrawSourceId = null;
      addLog(state, `${player.name} drew a penalty card — MERCY ELIMINATED!`, 'penalty');
      state.lastEffectBanner = `MERCY ELIMINATION: ${player.name}!`;
      if (state.winnerId === null) {
        advanceTurn(state, playerIdx, 1, now);
      }
      return { ok: true, events: ['Penalty draw Mercy elimination'] };
    }

    if (state.pendingDrawTotal === 0 || !card) {
      state.pendingDrawTotal = 0;
      state.pendingDrawValue = 0;
      state.pendingDrawSourceId = null;
      addLog(state, `${player.name} finished picking penalty cards and lost their turn.`, 'penalty');
      state.lastEffectBanner = `${player.name} finished penalty draw`;
      advanceTurn(state, playerIdx, 1, now);
      return { ok: true, events: ['Finished penalty draw'] };
    }

    state.pendingActionPlayerId = player.id;
    state.lastEffectBanner = `${player.name} picked 1 card (${state.pendingDrawTotal} left to pick)`;
    setNextTurnDeadline(state, now);
    return { ok: true, events: [`Picked 1 penalty card (${state.pendingDrawTotal} left)`] };
  }

  // Case 3: Normal draw — ALWAYS pick 1 card per click!
  const hadLegalBefore = getLegalCardIds(state, playerId).length > 0;
  const drawn = drawSingleCard(state);
  if (!drawn) {
    advanceTurn(state, playerIdx, 1, now);
    return { ok: true, events: ['No cards left to draw'] };
  }

  player.hand.push(drawn);
  player.stats.cardsDrawn += 1;
  player.calledUno = false;
  player.unoVulnerable = false;

  state.visualSeq = (state.visualSeq ?? 0) + 1;
  state.lastDrawEvent = {
    seq: state.visualSeq,
    playerId: player.id,
    playerName: player.name,
    kind: 'normal',
    count: 1,
    remaining: 0,
    drawnCard: drawn,
  };

  if (checkMercyRule(state, player, now)) {
    if (state.winnerId === null) advanceTurn(state, playerIdx, 1, now);
    return { ok: true, events: [`${player.name} hit Mercy limit`] };
  }

  if (canCardBePlayed(state, drawn)) {
    state.turnPhase = 'drawn_playable';
    state.drawnPlayableCardId = drawn.id;
    state.mustPlayDrawnCard = state.options.ruleset === 'custom_challenge' ? false : !hadLegalBefore;
    state.lastEffectBanner = `${player.name} picked a playable card!`;
    setNextTurnDeadline(state, now);
    return { ok: true, events: ['Drew a playable card'] };
  }

  if (hadLegalBefore || state.options.ruleset === 'custom_challenge') {
    const noMatchCustom = !hadLegalBefore && state.options.ruleset === 'custom_challenge';
    addLog(
      state,
      noMatchCustom
        ? `${player.name} drew 1 card (no match — turn passed).`
        : `${player.name} drew 1 card.`,
      'info',
    );
    state.lastEffectBanner = noMatchCustom
      ? `${player.name} drew 1 (no match)`
      : `${player.name} drew 1 card`;
    advanceTurn(state, playerIdx, 1, now);
    return { ok: true, events: ['Drew 1 card'] };
  }

  // Official rulebook: player had 0 playable cards and drew an unplayable card -> keep picking 1-by-1
  addLog(state, `${player.name} picked 1 card (no match yet — pick again).`, 'info');
  state.lastEffectBanner = `${player.name} picked 1 card — pick again!`;
  setNextTurnDeadline(state, now);
  return { ok: true, events: ['Picked 1 unplayable card — pick again'] };
}

/**
 * Completes any remaining penalty or roulette draws automatically if a turn timer expires mid-draw.
 */
export function resolvePendingDrawsOnTimeout(
  state: UnoGameState,
  playerId: string,
  now = Date.now(),
): void {
  let guard = 0;
  while (
    guard < 35 &&
    state.turnPhase !== 'finished' &&
    state.players[state.currentPlayerIndex]?.id === playerId &&
    (state.turnPhase === 'drawing_penalty' ||
      state.turnPhase === 'drawing_roulette' ||
      (state.turnPhase === 'playing' && state.pendingDrawTotal > 0))
  ) {
    const res = drawCardAction(state, playerId, now);
    if (!res.ok) break;
    guard += 1;
  }
}

export function passDrawnCard(
  state: UnoGameState,
  playerId: string,
  now = Date.now(),
): UnoActionResult {
  const player = state.players[state.currentPlayerIndex];
  if (!player || player.id !== playerId || state.turnPhase !== 'drawn_playable') {
    return { ok: false, error: 'No drawn card to keep.', events: [] };
  }
  if (state.mustPlayDrawnCard) {
    return { ok: false, error: 'You had no playable cards, so you must play the card you drew.', events: [] };
  }
  state.drawnPlayableCardId = null;
  state.mustPlayDrawnCard = false;
  addLog(state, `${player.name} kept the drawn card.`, 'info');
  advanceTurn(state, state.currentPlayerIndex, 1, now);
  return { ok: true, events: ['Kept drawn card'] };
}

export function resolveWildChallenge(
  state: UnoGameState,
  actorId: string,
  decision: 'challenge' | 'accept',
  now = Date.now(),
): UnoActionResult {
  if (state.turnPhase !== 'wild_challenge' || !state.challenge) {
    return { ok: false, error: 'No active Wild Reverse +4 challenge.', events: [] };
  }
  if (state.challenge.resolved) {
    return { ok: false, error: 'Challenge already resolved.', events: [] };
  }
  if (actorId !== state.challenge.challengerId) {
    return { ok: false, error: 'Only the targeted player can Challenge or Accept.', events: [] };
  }

  state.challenge.resolved = true;
  const { offenderId, challengerId, hadMatchingColor, penaltyAmount, failPenaltyAmount } =
    state.challenge;
  const offender = state.players.find((p) => p.id === offenderId);
  const challenger = state.players.find((p) => p.id === challengerId);
  const challengerIdx = state.players.findIndex((p) => p.id === challengerId);
  state.challenge = null;

  if (!offender || !challenger || challengerIdx === -1) {
    advanceTurn(state, state.currentPlayerIndex, 1, now);
    return { ok: true, events: ['Challenge aborted due to missing player'] };
  }

  if (decision === 'accept') {
    // Normal +4 penalty applies (with option to stack +4/+6/+10 or draw 4)
    state.pendingDrawTotal += penaltyAmount;
    state.pendingDrawValue = Math.max(state.pendingDrawValue, penaltyAmount);
    state.pendingDrawSourceId = offender.id;
    state.turnPhase = 'playing';
    state.currentPlayerIndex = challengerIdx;
    state.pendingActionPlayerId = challenger.id;
    addLog(
      state,
      `${challenger.name} ACCEPTED Wild Reverse +4 (Stack: +${state.pendingDrawTotal}).`,
      'challenge',
    );
    state.lastEffectBanner = `${challenger.name} accepted +${state.pendingDrawTotal}!`;
    setNextTurnDeadline(state, now);
    return { ok: true, events: ['Challenge accepted'] };
  }

  // Challenger clicked CHALLENGE
  if (hadMatchingColor) {
    // Bluff caught! Offender draws 4 cards; Challenger draws 0 & plays immediately.
    challenger.stats.challengesWon += 1;
    let drawn = 0;
    for (let i = 0; i < penaltyAmount; i++) {
      const c = drawSingleCard(state);
      if (!c) break;
      offender.hand.push(c);
      offender.stats.cardsDrawn += 1;
      drawn += 1;
      if (offender.hand.length >= MERCY_CARD_LIMIT) break;
    }
    if (offender.hand.length > 1) {
      offender.calledUno = false;
      offender.unoVulnerable = false;
    }
    const offenderElim = checkMercyRule(state, offender, now);
    addLog(
      state,
      `BLUFF CAUGHT! ${offender.name} had the matching color and drew +${drawn}${offenderElim ? ' (ELIMINATED!)' : ''}! ${challenger.name} plays!`,
      'challenge',
    );
    state.lastEffectBanner = `BLUFF CAUGHT! ${offender.name} drew +${drawn}!`;

    if (state.winnerId !== null) {
      return { ok: true, events: ['Bluff caught -> match ended'] };
    }

    state.turnPhase = 'playing';
    state.currentPlayerIndex = challengerIdx;
    state.pendingActionPlayerId = challenger.id;
    setNextTurnDeadline(state, now);
    return { ok: true, events: ['Bluff caught'] };
  }

  // Challenge failed! Offender did NOT bluff -> Challenger draws 6 cards and loses their turn.
  challenger.stats.challengesLost += 1;
  let drawn = 0;
  for (let i = 0; i < failPenaltyAmount; i++) {
    const c = drawSingleCard(state);
    if (!c) break;
    challenger.hand.push(c);
    challenger.stats.cardsDrawn += 1;
    drawn += 1;
    if (challenger.hand.length >= MERCY_CARD_LIMIT) break;
  }
  if (challenger.hand.length > 1) {
    challenger.calledUno = false;
    challenger.unoVulnerable = false;
  }
  const challengerElim = checkMercyRule(state, challenger, now);
  addLog(
    state,
    `CHALLENGE FAILED! ${offender.name} was clean — ${challenger.name} drew +${drawn}${challengerElim ? ' (ELIMINATED!)' : ' and lost their turn!'}`,
    'penalty',
  );
  state.lastEffectBanner = `CHALLENGE FAILED! ${challenger.name} drew +${drawn}!`;

  if (state.winnerId !== null) {
    return { ok: true, events: ['Failed challenge -> match ended'] };
  }

  advanceTurn(state, challengerIdx, 1, now);
  return { ok: true, events: ['Challenge failed'] };
}

export function callUno(state: UnoGameState, playerId: string): UnoActionResult {
  const player = state.players.find((p) => p.id === playerId && isUnoPlayerActive(p));
  if (!player) return { ok: false, error: 'Player not found.', events: [] };
  if (player.hand.length > 2 || player.hand.length === 0) {
    return { ok: false, error: 'You can only call UNO when down to 1 or 2 cards.', events: [] };
  }
  if (player.calledUno) {
    return { ok: true, events: [] };
  }
  player.calledUno = true;
  player.unoVulnerable = false;
  player.stats.unoCalls += 1;
  addLog(state, `${player.name} shouted UNO!`, 'uno');
  state.lastEffectBanner = `UNO! — ${player.name}`;
  return { ok: true, events: [`${player.name} called UNO`] };
}

export function catchUno(
  state: UnoGameState,
  catcherId: string,
  targetId: string,
  now = Date.now(),
): UnoActionResult {
  if (state.turnPhase === 'finished') return { ok: false, error: 'Match finished.', events: [] };
  const catcher = state.players.find((p) => p.id === catcherId && isUnoPlayerActive(p));
  const target = state.players.find((p) => p.id === targetId && isUnoPlayerActive(p));
  if (!catcher || !target || catcher.id === target.id) {
    return { ok: false, error: 'Invalid UNO catch target.', events: [] };
  }
  if (target.hand.length !== 1 || target.calledUno || !target.unoVulnerable) {
    return { ok: false, error: `${target.name} cannot be caught right now.`, events: [] };
  }

  target.unoVulnerable = false;
  target.calledUno = false;
  catcher.stats.unoCatches += 1;

  const catchPenaltyCount = state.options.ruleset === 'custom_challenge' ? 4 : 2;
  let drawn = 0;
  for (let i = 0; i < catchPenaltyCount; i++) {
    const c = drawSingleCard(state);
    if (!c) break;
    target.hand.push(c);
    target.stats.cardsDrawn += 1;
    drawn += 1;
  }

  const elim = checkMercyRule(state, target, now);
  addLog(
    state,
    `UNO CAUGHT! ${catcher.name} caught ${target.name} (+${drawn} penalty)${elim ? ' — ELIMINATED!' : '!'}`,
    'uno',
  );
  state.lastEffectBanner = `${catcher.name} caught ${target.name} (+${drawn})!`;
  return { ok: true, events: [`${catcher.name} caught ${target.name}`] };
}

export function forfeitUnoPlayer(
  state: UnoGameState,
  playerId: string,
  now = Date.now(),
): UnoActionResult {
  const playerIdx = state.players.findIndex((p) => p.id === playerId);
  if (playerIdx === -1) return { ok: false, error: 'Player not found.', events: [] };
  const player = state.players[playerIdx];
  if (player.eliminated || player.finishedOut) return { ok: true, events: [] };

  const eliminatedBefore = state.players.filter((p) => p.eliminated).length;
  player.eliminated = true;
  player.eliminationReason = 'forfeit';
  player.connected = false;
  player.rank = state.players.length - eliminatedBefore;
  if (player.hand.length > 0) {
    state.drawPile = [...shuffleUnoDeck(player.hand), ...state.drawPile];
    player.hand = [];
  }

  addLog(state, `${player.name} disconnected/forfeited the match.`, 'penalty');

  const remaining = getActivePlayers(state);
  if (remaining.length <= 1) {
    finalizeTournamentMatch(state, remaining[0] ?? null, 'forfeit', now);
    return { ok: true, events: [`${remaining[0]?.name ?? 'Winner'} wins by forfeit`] };
  }

  if (state.challenge && (state.challenge.offenderId === playerId || state.challenge.challengerId === playerId)) {
    state.challenge = null;
    state.turnPhase = 'playing';
  }

  if (state.currentPlayerIndex === playerIdx || state.pendingActionPlayerId === playerId) {
    state.pendingWildCard = null;
    state.drawnPlayableCardId = null;
    state.mustPlayDrawnCard = false;
    state.pendingRouletteCount = 0;
    state.pendingDrawTotal = 0;
    state.pendingDrawValue = 0;
    advanceTurn(state, playerIdx, 1, now);
  }
  return { ok: true, events: [`${player.name} forfeited`] };
}

/**
 * Strips all opponent hand contents, draw pile, discard deck history, and challenge bluff truth
 * so clients only ever receive their own hand and public counts.
 */
export function sanitizeUnoStateForPlayer(state: UnoGameState, playerId: string): UnoClientView {
  const viewer = state.players.find((p) => p.id === playerId);
  const topDiscard = state.discardPile[state.discardPile.length - 1];
  const current = state.players[state.currentPlayerIndex];

  return {
    matchId: state.matchId,
    mode: state.mode,
    options: state.options,
    myPlayerId: playerId,
    myHand: viewer ? viewer.hand.map((c) => ({ ...c })) : [],
    legalCardIds: viewer ? getLegalCardIds(state, playerId) : [],
    players: state.players.map((p) => ({
      id: p.id,
      name: p.name,
      isAi: p.isAi,
      aiDifficulty: p.aiDifficulty,
      seatIndex: p.seatIndex,
      avatarColor: p.avatarColor,
      cardCount: p.hand.length,
      calledUno: p.calledUno,
      unoVulnerable: p.unoVulnerable,
      eliminated: p.eliminated,
      finishedOut: Boolean(p.finishedOut),
      eliminationReason: p.eliminationReason,
      rank: p.rank,
      connected: p.connected,
      stats: { ...p.stats },
    })),
    drawPileCount: state.drawPile.length,
    topDiscard: { ...topDiscard },
    discardCount: state.discardPile.length,
    activeColor: state.activeColor,
    direction: state.direction,
    currentPlayerId: current?.id ?? '',
    currentPlayerIndex: state.currentPlayerIndex,
    turnPhase: state.turnPhase,
    pendingActionPlayerId: state.pendingActionPlayerId,
    pendingDrawTotal: state.pendingDrawTotal,
    pendingDrawValue: state.pendingDrawValue,
    pendingRouletteCount: state.pendingRouletteCount ?? 0,
    drawnPlayableCardId:
      state.pendingActionPlayerId === playerId ? state.drawnPlayableCardId : null,
    mustPlayDrawnCard:
      state.pendingActionPlayerId === playerId ? Boolean(state.mustPlayDrawnCard) : false,
    challenge: state.challenge
      ? {
          offenderId: state.challenge.offenderId,
          challengerId: state.challenge.challengerId,
          previousColor: state.challenge.previousColor,
          chosenColor: state.challenge.chosenColor,
          penaltyAmount: state.challenge.penaltyAmount,
          failPenaltyAmount: state.challenge.failPenaltyAmount,
          deadlineAt: state.challenge.deadlineAt,
          resolved: state.challenge.resolved,
        }
      : null,
    turnNumber: state.turnNumber,
    turnDeadlineAt: state.turnDeadlineAt,
    startedAt: state.startedAt,
    finishedAt: state.finishedAt,
    winnerId: state.winnerId,
    winReason: state.winReason,
    eventLog: state.eventLog.map((e) => ({ ...e })),
    lastEffectBanner: state.lastEffectBanner,
    lastDrawEvent: state.lastDrawEvent
      ? {
          ...state.lastDrawEvent,
          // Strictly hide drawn card identity from all other players!
          drawnCard:
            state.lastDrawEvent.playerId === playerId && state.lastDrawEvent.drawnCard
              ? { ...state.lastDrawEvent.drawnCard }
              : undefined,
        }
      : null,
    lastSwapEvent: state.lastSwapEvent ? { ...state.lastSwapEvent } : null,
  };
}
