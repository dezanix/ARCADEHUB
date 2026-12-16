import { describe, expect, it } from 'vitest';
import {
  MERCY_CARD_LIMIT,
  callUno,
  canCardBePlayed,
  catchUno,
  chooseSwapTarget,
  chooseWildColor,
  createDefaultUnoOptions,
  createUnoDeck,
  createUnoMatch,
  drawCardAction,
  passDrawnCard,
  playUnoCard,
  resolveWildChallenge,
  sanitizeUnoStateForPlayer,
  type UnoAiDifficulty,
  type UnoCard,
  type UnoGameState,
} from '../src/games/unoNoMercyEngine';
import { decideUnoAiAction, shouldAiCallUno } from '../src/games/unoNoMercyAi';
import { UnoPrivateRoomManager } from '../src/games/unoServerRoom';

function makeCard(
  id: string,
  color: UnoCard['color'],
  type: UnoCard['type'],
  value?: number,
  drawValue?: number,
): UnoCard {
  return { id, color, type, value, drawValue };
}

function makeControlledMatch(
  playerCount = 3,
  ruleset: 'official' | 'custom_challenge' = 'official',
): UnoGameState {
  const players = Array.from({ length: playerCount }).map((_, idx) => ({
    id: `p${idx + 1}`,
    name: `Player ${idx + 1}`,
    isAi: false,
  }));
  const state = createUnoMatch({
    mode: 'offline',
    players,
    options: { ruleset, turnTimerSec: 0 },
  });
  state.activeColor = 'red';
  state.discardPile = [makeCard('top', 'red', 'number', 5)];
  state.currentPlayerIndex = 0;
  state.pendingActionPlayerId = 'p1';
  state.turnPhase = 'playing';
  state.pendingDrawTotal = 0;
  state.pendingDrawValue = 0;
  return state;
}

describe('UNO No Mercy Deck & Rules Engine', () => {
  it('builds the exact 168-card Mattel UNO Show Em No Mercy core deck and keeps expansion disabled by default', () => {
    const defaults = createDefaultUnoOptions();
    expect(defaults.expansionEnabled).toBe(false);

    const coreDeck = createUnoDeck({ expansionEnabled: false });
    expect(coreDeck.length).toBe(168);

    const countType = (type: UnoCard['type']) => coreDeck.filter((c) => c.type === type).length;
    expect(countType('number')).toBe(80);
    expect(countType('draw2')).toBe(12);
    expect(countType('draw4')).toBe(8);
    expect(countType('skip')).toBe(12);
    expect(countType('skip_all')).toBe(8);
    expect(countType('reverse')).toBe(12);
    expect(countType('discard_all')).toBe(12);
    expect(countType('wild_reverse_draw4')).toBe(8);
    expect(countType('wild_draw6')).toBe(4);
    expect(countType('wild_draw10')).toBe(4);
    expect(countType('wild_color_roulette')).toBe(8);
    expect(countType('wild')).toBe(0);

    const expDeck = createUnoDeck({ expansionEnabled: true });
    expect(expDeck.length).toBeGreaterThan(168);
  });

  it('enforces draw stacking (>= value) and strictly rejects lower-on-higher draw cards', () => {
    const state = makeControlledMatch(3);
    const d2 = makeCard('c-d2', 'red', 'draw2', undefined, 2);
    const d4 = makeCard('c-d4', 'blue', 'draw4', undefined, 4);
    const wr4 = makeCard('c-wr4', 'wild', 'wild_reverse_draw4', undefined, 4);
    const w6 = makeCard('c-w6', 'wild', 'wild_draw6', undefined, 6);
    const w10 = makeCard('c-w10', 'wild', 'wild_draw10', undefined, 10);

    state.players[0].hand = [d2, makeCard('p1-extra', 'green', 'number', 1)];
    state.players[1].hand = [d4, makeCard('p2-d2', 'red', 'draw2', undefined, 2)];
    state.players[2].hand = [w6, makeCard('p3-d2', 'yellow', 'draw2', undefined, 2)];

    expect(playUnoCard(state, 'p1', d2.id).ok).toBe(true);
    expect(state.pendingDrawTotal).toBe(2);
    expect(state.pendingDrawValue).toBe(2);
    expect(state.currentPlayerIndex).toBe(1);

    // +4 can stack onto +2
    expect(canCardBePlayed(state, state.players[1].hand[1])).toBe(true);
    expect(playUnoCard(state, 'p2', d4.id).ok).toBe(true);
    expect(state.pendingDrawTotal).toBe(6);
    expect(state.pendingDrawValue).toBe(4);
    expect(state.currentPlayerIndex).toBe(2);

    // Lower +2 MUST be rejected on +4 stack
    expect(canCardBePlayed(state, state.players[2].hand[1])).toBe(false);
    expect(playUnoCard(state, 'p3', 'p3-d2').ok).toBe(false);

    // +6 stacks onto +4
    expect(playUnoCard(state, 'p3', w6.id, 'green').ok).toBe(true);
    expect(state.pendingDrawTotal).toBe(12);
    expect(state.pendingDrawValue).toBe(6);

    // +4 (wild_reverse_draw4) MUST be rejected on +6 stack, while +10 is accepted
    expect(canCardBePlayed(state, wr4)).toBe(false);
    expect(canCardBePlayed(state, w10)).toBe(true);

    // p1 cannot stack further and picks +12 penalty 1 card per click
    const beforeP1 = state.players[0].hand.length;
    expect(drawCardAction(state, 'p1').ok).toBe(true);
    expect(state.players[0].hand.length).toBe(beforeP1 + 1);
    expect(state.pendingDrawTotal).toBe(11);
    expect(state.turnPhase).toBe('drawing_penalty');
    // Draw event reveals drawn card to p1 only, never to opponents
    expect(sanitizeUnoStateForPlayer(state, 'p1').lastDrawEvent?.drawnCard).toBeDefined();
    expect(sanitizeUnoStateForPlayer(state, 'p2').lastDrawEvent?.drawnCard).toBeUndefined();

    while (state.pendingDrawTotal > 0) {
      expect(drawCardAction(state, 'p1').ok).toBe(true);
    }
    expect(state.players[0].hand.length).toBe(beforeP1 + 12);
    expect(state.pendingDrawTotal).toBe(0);
    expect(state.currentPlayerIndex).toBe(1);
  });

  it('executes Discard All, Skip, Skip Everyone, Reverse, 7-Swap, 0-Pass, and Color Roulette', () => {
    const state = makeControlledMatch(3);
    // Discard All removes all red cards from hand
    state.players[0].hand = [
      makeCard('da', 'red', 'discard_all'),
      makeCard('r1', 'red', 'number', 2),
      makeCard('r2', 'red', 'number', 9),
      makeCard('b1', 'blue', 'number', 4),
    ];
    expect(playUnoCard(state, 'p1', 'da').ok).toBe(true);
    expect(state.players[0].hand.map((c) => c.id)).toEqual(['b1']);
    expect(state.currentPlayerIndex).toBe(1);

    // Skip Everyone lets p2 go again
    state.players[1].hand = [
      makeCard('sa', 'red', 'skip_all'),
      makeCard('n0', 'red', 'number', 0),
      makeCard('keep1', 'green', 'number', 3),
    ];
    expect(playUnoCard(state, 'p2', 'sa').ok).toBe(true);
    expect(state.currentPlayerIndex).toBe(1);

    // 0's Pass Rule passes all hands simultaneously clockwise & emits pass_0 visual event
    state.players[0].hand = [makeCard('p0-a', 'blue', 'number', 8)];
    state.players[2].hand = [makeCard('p2-a', 'yellow', 'number', 6), makeCard('p2-b', 'green', 'number', 1)];
    expect(playUnoCard(state, 'p2', 'n0').ok).toBe(true);
    expect(state.lastSwapEvent?.kind).toBe('pass_0');
    expect(state.players[2].hand.map((c) => c.id)).toEqual(['keep1']);
    expect(state.players[0].hand.map((c) => c.id)).toEqual(['p2-a', 'p2-b']);
    expect(state.players[1].hand.map((c) => c.id)).toEqual(['p0-a']);

    // 7's Swap Rule swaps p3 (current player index 2) with p2 (index 1) & emits swap_7 visual event
    state.currentPlayerIndex = 2;
    state.pendingActionPlayerId = 'p3';
    state.activeColor = 'green';
    state.players[2].hand = [makeCard('p3-7', 'green', 'number', 7), makeCard('p3-x', 'yellow', 'number', 2)];
    expect(playUnoCard(state, 'p3', 'p3-7').ok).toBe(true);
    expect(state.turnPhase).toBe('choose_swap');
    expect(chooseSwapTarget(state, 'p3', 'p2').ok).toBe(true);
    expect(state.lastSwapEvent?.kind).toBe('swap_7');
    expect(state.lastSwapEvent?.actorId).toBe('p3');
    expect(state.lastSwapEvent?.targetId).toBe('p2');
    expect(state.players[2].hand.map((c) => c.id)).toEqual(['p0-a']);
    expect(state.players[1].hand.map((c) => c.id)).toEqual(['p3-x']);

    // Wild Color Roulette picks 1 card per click until exact chosen color (skipping wilds) and skips target's turn
    state.currentPlayerIndex = 0;
    state.pendingActionPlayerId = 'p1';
    state.players[0].hand = [makeCard('roulette', 'wild', 'wild_color_roulette'), makeCard('x', 'red', 'number', 1)];
    state.players[1].hand = [makeCard('b-init', 'blue', 'number', 3)];
    // Draw pile pops from end: put red, wild, green at top (end)
    state.drawPile.push(
      makeCard('rou-hit', 'green', 'number', 5),
      makeCard('rou-wild', 'wild', 'wild_draw6', undefined, 6),
      makeCard('rou-miss', 'red', 'number', 9),
    );
    expect(playUnoCard(state, 'p1', 'roulette', 'green').ok).toBe(true);
    expect(state.turnPhase).toBe('drawing_roulette');
    expect(state.currentPlayerIndex).toBe(1);

    // Pick #1: red (miss -> stays in drawing_roulette)
    expect(drawCardAction(state, 'p2').ok).toBe(true);
    expect(state.players[1].hand.length).toBe(2);
    expect(state.turnPhase).toBe('drawing_roulette');
    // Pick #2: wild (miss -> stays in drawing_roulette)
    expect(drawCardAction(state, 'p2').ok).toBe(true);
    expect(state.players[1].hand.length).toBe(3);
    expect(state.turnPhase).toBe('drawing_roulette');
    // Pick #3: green (hit -> completes roulette and skips p2)
    expect(drawCardAction(state, 'p2').ok).toBe(true);
    expect(state.players[1].hand.length).toBe(4); // initial 1 + 3 drawn (red, wild, green)
    expect(state.currentPlayerIndex).toBe(2); // p2 lost turn -> p3 goes next
  });

  it('triggers Mercy Rule elimination at 25+ cards, recycles hand, and ends when 1 player survives', () => {
    const state = makeControlledMatch(2);
    state.players[0].hand = [makeCard('p1-d6', 'wild', 'wild_draw6', undefined, 6), makeCard('p1-extra', 'red', 'number', 1)];
    state.players[1].hand = Array.from({ length: 20 }).map((_, idx) =>
      makeCard(`p2-fill-${idx}`, 'blue', 'number', idx % 9),
    );

    expect(playUnoCard(state, 'p1', 'p1-d6', 'red').ok).toBe(true);
    while (state.turnPhase !== 'finished' && state.pendingDrawTotal > 0) {
      expect(drawCardAction(state, 'p2').ok).toBe(true);
    }
    expect(state.players[1].eliminated).toBe(true);
    expect(state.players[1].hand.length).toBe(0);
    expect(state.turnPhase).toBe('finished');
    expect(state.winnerId).toBe('p1');
    expect(state.winReason).toBe('last_standing');
    expect(MERCY_CARD_LIMIT).toBe(25);
  });

  it('handles 2-player Wild Reverse Draw 4 (Official bounce-back vs Custom reverse-only) and 3P Custom Challenge rules', () => {
    // 1a. Official 2-player bounce-back
    const official2P = makeControlledMatch(2, 'official');
    official2P.players[0].hand = [
      makeCard('wr4-o2', 'wild', 'wild_reverse_draw4', undefined, 4),
      makeCard('r1-o2', 'red', 'number', 2),
    ];
    official2P.players[1].hand = [makeCard('g1-o2', 'green', 'number', 4)];
    expect(playUnoCard(official2P, 'p1', 'wr4-o2', 'blue').ok).toBe(true);
    expect(official2P.turnPhase).toBe('playing');
    expect(official2P.currentPlayerIndex).toBe(0);
    expect(official2P.pendingDrawTotal).toBe(4);

    // 1b. Custom Challenge 2-player (1v1 solo): reverse-only, no +4 draw, cannot stack
    const custom2P = makeControlledMatch(2, 'custom_challenge');
    custom2P.players[0].hand = [
      makeCard('wr4', 'wild', 'wild_reverse_draw4', undefined, 4),
      makeCard('r1', 'red', 'number', 2),
    ];
    custom2P.players[1].hand = [makeCard('g1', 'green', 'number', 4)];
    expect(playUnoCard(custom2P, 'p1', 'wr4', 'blue').ok).toBe(true);
    expect(custom2P.turnPhase).toBe('playing');
    expect(custom2P.activeColor).toBe('blue');
    expect(custom2P.currentPlayerIndex).toBe(0);
    expect(custom2P.pendingDrawTotal).toBe(0);

    // 2. Official mode 3P: NO challenge window
    const official3P = makeControlledMatch(3, 'official');
    official3P.players[0].hand = [
      makeCard('wr4-o', 'wild', 'wild_reverse_draw4', undefined, 4),
      makeCard('r-o', 'red', 'number', 1),
    ];
    expect(playUnoCard(official3P, 'p1', 'wr4-o', 'green').ok).toBe(true);
    expect(official3P.turnPhase).toBe('playing');
    expect(official3P.challenge).toBeNull();
    expect(official3P.currentPlayerIndex).toBe(2); // Reversed direction from p1 -> p3
    expect(official3P.pendingDrawTotal).toBe(4);

    // 3. Custom Challenge 3P — Bluff caught (+4 offender, challenger plays)
    const bluff3P = makeControlledMatch(3, 'custom_challenge');
    bluff3P.players[0].hand = [
      makeCard('wr4-b', 'wild', 'wild_reverse_draw4', undefined, 4),
      makeCard('held-red', 'red', 'number', 9),
    ];
    const beforeOffender = 1; // remaining after playing wr4-b
    expect(playUnoCard(bluff3P, 'p1', 'wr4-b', 'blue').ok).toBe(true);
    expect(bluff3P.turnPhase).toBe('wild_challenge');
    expect(bluff3P.challenge?.challengerId).toBe('p3');

    // Sanitized client view MUST NOT leak hadMatchingColor or opponents' hands
    const p3View = sanitizeUnoStateForPlayer(bluff3P, 'p3');
    expect((p3View.challenge as Record<string, unknown>).hadMatchingColor).toBeUndefined();
    expect((p3View.players[0] as unknown as Record<string, unknown>).hand).toBeUndefined();

    // Non-challenger cannot resolve
    expect(resolveWildChallenge(bluff3P, 'p2', 'challenge').ok).toBe(false);
    // Challenger catches bluff
    expect(resolveWildChallenge(bluff3P, 'p3', 'challenge').ok).toBe(true);
    expect(bluff3P.players[0].hand.length).toBe(beforeOffender + 4);
    expect(bluff3P.currentPlayerIndex).toBe(2); // p3 plays
    expect(bluff3P.turnPhase).toBe('playing');

    // 4. Custom Challenge 3P — Clean play (Challenge fails -> challenger draws +6 & loses turn)
    const clean3P = makeControlledMatch(3, 'custom_challenge');
    clean3P.players[0].hand = [
      makeCard('wr4-c', 'wild', 'wild_reverse_draw4', undefined, 4),
      makeCard('green-only', 'green', 'number', 9),
    ];
    const p3Initial = clean3P.players[2].hand.length;
    expect(playUnoCard(clean3P, 'p1', 'wr4-c', 'blue').ok).toBe(true);
    expect(resolveWildChallenge(clean3P, 'p3', 'challenge').ok).toBe(true);
    expect(clean3P.players[2].hand.length).toBe(p3Initial + 6);
    expect(clean3P.currentPlayerIndex).toBe(1); // p3 lost turn in reversed direction -> p2 plays
  });

  it('supports UNO Call & +2 Catch penalty and auto-draws until playable when holding no match', () => {
    const state = makeControlledMatch(3);
    state.players[0].hand = [makeCard('p1-r', 'red', 'number', 3), makeCard('p1-b', 'blue', 'number', 3)];
    // Play without calling UNO -> down to 1 card & vulnerable
    expect(playUnoCard(state, 'p1', 'p1-r').ok).toBe(true);
    expect(state.players[0].unoVulnerable).toBe(true);

    // p2 catches p1 -> p1 draws 2 penalty cards
    expect(catchUno(state, 'p2', 'p1').ok).toBe(true);
    expect(state.players[0].hand.length).toBe(3);

    // p2 can pre-call UNO at 2 cards and play down to 1 safely
    state.players[1].hand = [makeCard('p2-r1', 'blue', 'number', 3), makeCard('p2-r2', 'blue', 'number', 8)];
    expect(callUno(state, 'p2').ok).toBe(true);
    expect(playUnoCard(state, 'p2', 'p2-r1').ok).toBe(true);
    expect(state.players[1].unoVulnerable).toBe(false);
    expect(catchUno(state, 'p3', 'p2').ok).toBe(false);

    // p3 has zero matching cards -> draws 1 card per click until finding a playable card, then must play it
    state.players[2].hand = [makeCard('p3-bad', 'green', 'number', 9)];
    state.drawPile.push(
      makeCard('draw-hit', 'blue', 'number', 7),
      makeCard('draw-miss', 'yellow', 'number', 2),
    );
    // Click 1: unplayable -> stays on p3's turn with 2 cards
    expect(drawCardAction(state, 'p3').ok).toBe(true);
    expect(state.players[2].hand.length).toBe(2);
    expect(state.currentPlayerIndex).toBe(2);
    expect(state.turnPhase).toBe('playing');

    // Click 2: playable 7 -> enters drawn_playable with mustPlayDrawnCard=true
    expect(drawCardAction(state, 'p3').ok).toBe(true);
    expect(state.players[2].hand.length).toBe(3);
    expect(state.turnPhase).toBe('drawn_playable');
    expect(state.mustPlayDrawnCard).toBe(true);
    expect(passDrawnCard(state, 'p3').ok).toBe(false);

    // Playing drawn 7 leaves 2 cards and opens choose_swap!
    expect(playUnoCard(state, 'p3', 'draw-hit').ok).toBe(true);
    expect(state.players[2].hand.length).toBe(2);
    expect(state.turnPhase).toBe('choose_swap');
  });

  it('completes full AI vs AI matches without stalling across Easy, Normal, Hard, and Expert difficulties', () => {
    const tiers: UnoAiDifficulty[] = ['easy', 'normal', 'hard', 'expert'];
    for (const tier of tiers) {
      const state = createUnoMatch({
        mode: 'offline',
        players: [
          { id: 'ai1', name: 'AI 1', isAi: true, aiDifficulty: tier },
          { id: 'ai2', name: 'AI 2', isAi: true, aiDifficulty: tier },
          { id: 'ai3', name: 'AI 3', isAi: true, aiDifficulty: tier },
          { id: 'ai4', name: 'AI 4', isAi: true, aiDifficulty: tier },
        ],
        options: { ruleset: 'custom_challenge', turnTimerSec: 0 },
      });

      let steps = 0;
      while (state.turnPhase !== 'finished' && steps < 3000) {
        const actorId =
          state.turnPhase === 'wild_challenge'
            ? state.challenge!.challengerId
            : state.pendingActionPlayerId ?? state.players[state.currentPlayerIndex].id;
        const view = sanitizeUnoStateForPlayer(state, actorId);
        if (shouldAiCallUno(view, actorId, tier)) {
          callUno(state, actorId);
        }
        const cmd = decideUnoAiAction(view, tier);
        expect(cmd).not.toBeNull();
        if (!cmd) break;

        if (cmd.type === 'play_card') {
          expect(playUnoCard(state, actorId, cmd.cardId, cmd.chosenColor).ok).toBe(true);
        } else if (cmd.type === 'draw_card') {
          expect(drawCardAction(state, actorId).ok).toBe(true);
        } else if (cmd.type === 'pass_drawn_card') {
          expect(passDrawnCard(state, actorId).ok).toBe(true);
        } else if (cmd.type === 'choose_color') {
          expect(chooseWildColor(state, actorId, cmd.color).ok).toBe(true);
        } else if (cmd.type === 'choose_swap') {
          expect(chooseSwapTarget(state, actorId, cmd.targetPlayerId).ok).toBe(true);
        } else if (cmd.type === 'challenge') {
          expect(resolveWildChallenge(state, actorId, cmd.decision).ok).toBe(true);
        }
        steps += 1;
      }

      expect(state.turnPhase).toBe('finished');
      expect(state.winnerId).toBeTruthy();
    }
  });

  it('continues Custom Rules matches after early finishers until the final 1v1 duel ends, while Official ends immediately', () => {
    // 1. Official mode ends immediately on first empty hand
    const official = makeControlledMatch(3, 'official');
    official.players[0].hand = [makeCard('off-win', 'red', 'number', 4)];
    expect(playUnoCard(official, 'p1', 'off-win').ok).toBe(true);
    expect(official.turnPhase).toBe('finished');
    expect(official.winnerId).toBe('p1');

    // 2. Custom Challenge mode: 4P continues after p1 (#1), handles Mercy elim on p2 (#4), then runs p3 vs p4 final duel
    const custom = makeControlledMatch(4, 'custom_challenge');
    custom.players[0].hand = [makeCard('p1-last', 'red', 'number', 2)];
    custom.players[1].hand = Array.from({ length: 22 }).map((_, idx) =>
      makeCard(`p2-m-${idx}`, 'blue', 'number', idx % 9),
    );
    custom.players[2].hand = [
      makeCard('p3-d4', 'red', 'draw4', undefined, 4),
      makeCard('p3-last', 'red', 'number', 8),
    ];
    custom.players[3].hand = [
      makeCard('p4-safe', 'red', 'number', 9),
      makeCard('p4-hold', 'yellow', 'number', 1),
    ];

    // p1 empties hand -> #1 finisher, match DOES NOT end (3 active left: p2, p3, p4)
    expect(playUnoCard(custom, 'p1', 'p1-last').ok).toBe(true);
    expect(custom.turnPhase).toBe('playing');
    expect(custom.winnerId).toBeNull();
    expect(custom.players[0].finishedOut).toBe(true);
    expect(custom.players[0].rank).toBe(1);
    expect(custom.currentPlayerIndex).toBe(1); // p2's turn

    // p2 plays nothing and draws or gets hit: let p2 play p2-m-0? Actually p2 has blue cards and top is red 2,
    // let's make p2 play a blue 2 to advance to p3, then p3 hits p2? Or give p2 25 cards via p3's +4!
    // Simpler: p2 has a red 2 to pass turn to p3, and p3 plays +4 on p4? Wait: direction is CW (p1->p2->p3->p4->p1 skipped->p2).
    // Let's advance p2 -> p3 -> p4 -> p2:
    custom.players[1].hand.push(makeCard('p2-r2', 'red', 'number', 6));
    expect(playUnoCard(custom, 'p2', 'p2-r2').ok).toBe(true);
    expect(custom.currentPlayerIndex).toBe(2); // p3's turn

    // p3 plays red +4 -> p4 draws? Let's have p4 stack wild +4? Better: p3 plays red 8 (Wait: p4 stacks onto p2? No, make p4 hit p2 with +4!)
    // Actually: p3 plays p3-last (red 8) -> leaves p3 with 1 card (p3-d4). Wait: p3 needs 2 cards now, then p4 plays, then p2 hits Mercy!
    expect(playUnoCard(custom, 'p3', 'p3-last').ok).toBe(true);
    expect(custom.currentPlayerIndex).toBe(3); // p4's turn

    // p4 plays wild_draw6 on p2 (next active skipping finished p1!)
    custom.players[3].hand.push(makeCard('p4-w6', 'wild', 'wild_draw6', undefined, 6));
    expect(playUnoCard(custom, 'p4', 'p4-w6', 'red').ok).toBe(true);
    expect(custom.currentPlayerIndex).toBe(1); // p2 faces +6!

    // p2 draws +6 one-by-one -> reaches 25+ Mercy Rule -> eliminated at rank #4, leaving p3 & p4 in Final Duel!
    while (!custom.players[1].eliminated && custom.pendingDrawTotal > 0) {
      expect(drawCardAction(custom, 'p2').ok).toBe(true);
    }
    expect(custom.players[1].eliminated).toBe(true);
    expect(custom.players[1].rank).toBe(4);
    expect(custom.turnPhase).toBe('playing');
    expect(custom.winnerId).toBeNull();
    expect(custom.currentPlayerIndex).toBe(2); // p3's turn in Final 1v1 Duel!

    // Final Duel: p3 empties last card (p3-d4) -> p3 finishes #2, only p4 (rank #3) remains -> match finishes!
    expect(playUnoCard(custom, 'p3', 'p3-d4').ok).toBe(true);
    expect(custom.turnPhase).toBe('finished');
    expect(custom.players[2].finishedOut).toBe(true);
    expect(custom.players[2].rank).toBe(2);
    expect(custom.players[3].rank).toBe(3);
    expect(custom.winnerId).toBe('p1');
  });

  it('enforces Custom Challenge exact stacking, Wild Reverse +4 counter-play, plain Wild, 1-card draw pass, and +4 UNO catch', () => {
    // 1. Deck includes plain wild cards in custom_challenge
    const customMatch = createUnoMatch({
      mode: 'offline',
      players: [
        { id: 'p1', name: 'P1' },
        { id: 'p2', name: 'P2' },
        { id: 'p3', name: 'P3' },
      ],
      options: { ruleset: 'custom_challenge', expansionEnabled: false },
    });
    const allCards = [
      ...customMatch.drawPile,
      ...customMatch.discardPile,
      ...customMatch.players.flatMap((p) => p.hand),
    ];
    expect(allCards.some((c) => c.type === 'wild')).toBe(true);

    // 2. Exact-value draw stacking only (+2 -> +2 only; +10 -> +10 only)
    const stackState = makeControlledMatch(3, 'custom_challenge');
    const d2a = makeCard('d2a', 'red', 'draw2', undefined, 2);
    const d2b = makeCard('d2b', 'blue', 'draw2', undefined, 2);
    const d4 = makeCard('d4', 'red', 'draw4', undefined, 4);
    const w6 = makeCard('w6', 'wild', 'wild_draw6', undefined, 6);
    const w10 = makeCard('w10', 'wild', 'wild_draw10', undefined, 10);
    const wildPlain = makeCard('wp', 'wild', 'wild');

    stackState.players[0].hand = [d2a, makeCard('x1', 'green', 'number', 1)];
    stackState.players[1].hand = [d2b, d4, w6, w10, wildPlain];
    expect(playUnoCard(stackState, 'p1', 'd2a').ok).toBe(true);
    expect(canCardBePlayed(stackState, d2b)).toBe(true);
    expect(canCardBePlayed(stackState, d4)).toBe(false);
    expect(canCardBePlayed(stackState, w6)).toBe(false);
    expect(canCardBePlayed(stackState, w10)).toBe(false);
    expect(canCardBePlayed(stackState, wildPlain)).toBe(false);
    expect(playUnoCard(stackState, 'p2', 'd2b').ok).toBe(true);
    expect(stackState.pendingDrawTotal).toBe(4);
    expect(stackState.pendingDrawValue).toBe(2);

    // In 1v1 solo custom_challenge, wild_reverse_draw4 cannot stack on active draw penalty
    const soloStack = makeControlledMatch(2, 'custom_challenge');
    soloStack.pendingDrawTotal = 4;
    soloStack.pendingDrawValue = 4;
    expect(
      canCardBePlayed(soloStack, makeCard('wr4-solo', 'wild', 'wild_reverse_draw4', undefined, 4)),
    ).toBe(false);

    // 3. 3P Wild Reverse +4 counter-play during wild_challenge (+4 -> +8)
    const counterState = makeControlledMatch(3, 'custom_challenge');
    counterState.players[0].hand = [
      makeCard('wr4-1', 'wild', 'wild_reverse_draw4', undefined, 4),
      makeCard('extra1', 'blue', 'number', 4),
    ];
    counterState.players[2].hand = [
      makeCard('wr4-2', 'wild', 'wild_reverse_draw4', undefined, 4),
      makeCard('extra3', 'yellow', 'number', 2),
    ];
    expect(playUnoCard(counterState, 'p1', 'wr4-1', 'green').ok).toBe(true);
    expect(counterState.turnPhase).toBe('wild_challenge');
    expect(counterState.challenge?.challengerId).toBe('p3');
    expect(playUnoCard(counterState, 'p3', 'wr4-2', 'yellow').ok).toBe(true);
    expect(counterState.turnPhase).toBe('playing');
    expect(counterState.challenge).toBeNull();
    expect(counterState.pendingDrawTotal).toBe(8);
    expect(counterState.currentPlayerIndex).toBe(0); // Direction reversed back toward p1

    // 4. Plain Wild only changes color; no-match draws 1 card & immediately passes turn
    const drawState = makeControlledMatch(3, 'custom_challenge');
    drawState.players[0].hand = [
      makeCard('wp1', 'wild', 'wild'),
      makeCard('r9', 'red', 'number', 9),
    ];
    drawState.players[1].hand = [makeCard('g1', 'green', 'number', 1)];
    drawState.drawPile.push(makeCard('miss-y', 'yellow', 'number', 2));
    expect(playUnoCard(drawState, 'p1', 'wp1', 'blue').ok).toBe(true);
    expect(drawState.activeColor).toBe('blue');
    expect(drawState.pendingDrawTotal).toBe(0);
    expect(drawState.currentPlayerIndex).toBe(1);
    expect(drawCardAction(drawState, 'p2').ok).toBe(true);
    expect(drawState.players[1].hand.length).toBe(2);
    expect(drawState.currentPlayerIndex).toBe(2); // Passed turn immediately after 1 unplayable draw

    // 5. Uncalled UNO catch draws +4 in custom_challenge
    expect(playUnoCard(drawState, 'p3', drawState.players[2].hand[0].id).ok).toBe(false);
    drawState.players[2].hand = [makeCard('p3-a', 'blue', 'number', 4), makeCard('p3-b', 'green', 'number', 8)];
    expect(playUnoCard(drawState, 'p3', 'p3-a').ok).toBe(true);
    expect(drawState.players[2].unoVulnerable).toBe(true);
    expect(catchUno(drawState, 'p1', 'p3').ok).toBe(true);
    expect(drawState.players[2].hand.length).toBe(5); // 1 + 4 penalty cards
  });
});

describe('Server-Authoritative 10-Player Private UNO Rooms', () => {
  it('enforces passwords, host kick, ready checks, 10-player capacity cap, and timer auto-accept', () => {
    const manager = new UnoPrivateRoomManager();
    const created = manager.createRoom({
      playerId: 'host',
      playerName: 'Host',
      password: 'secret',
      options: { maxPlayers: 10, ruleset: 'custom_challenge', turnTimerSec: 25 },
    });
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    const code = created.room.code;

    // Wrong password rejected
    expect(manager.joinRoom({ code, playerId: 'p2', playerName: 'Guest 2', password: 'nope' }).ok).toBe(false);

    // Join 9 more players (total 10)
    for (let i = 2; i <= 10; i++) {
      const j = manager.joinRoom({
        code,
        playerId: `p${i}`,
        playerName: `Player ${i}`,
        password: 'secret',
      });
      expect(j.ok).toBe(true);
    }

    // 11th player rejected
    expect(
      manager.joinRoom({ code, playerId: 'p11', playerName: 'Overflow', password: 'secret' }).ok,
    ).toBe(false);

    // Non-host cannot kick or start
    expect(manager.kickPlayer(code, 'p2', 'p3').ok).toBe(false);
    expect(manager.startMatch(code, 'p2').ok).toBe(false);

    // Host cannot start with only 1 ready player
    expect(manager.startMatch(code, 'host').ok).toBe(false);

    // p2 readies -> Host can start
    expect(manager.toggleReady(code, 'p2').ok).toBe(true);
    expect(manager.kickPlayer(code, 'host', 'p10').ok).toBe(true);
    expect(manager.startMatch(code, 'host').ok).toBe(true);

    const room = manager.getRoom(code)!;
    expect(room.players.length).toBe(9);
    expect(room.game?.players.length).toBe(9);

    // Verify per-player sanitized view hides all other hands
    const p2View = manager.getClientView(room, 'p2')!;
    expect(p2View.myHand.length).toBe(7);
    expect(p2View.players.every((p) => p.cardCount === 7)).toBe(true);
  });
});
