import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownUp,
  ArrowLeftRight,
  ArrowRight,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  History,
  Layers,
  LayoutGrid,
  Mic,
  Pause,
  RotateCcw,
  RotateCw,
  ShieldAlert,
  Skull,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  MERCY_CARD_LIMIT,
  UNO_COLORS,
  formatUnoCardLabel,
  type UnoCard,
  type UnoClientView,
  type UnoColor,
  type UnoDrawVisualEvent,
  type UnoPublicPlayer,
  type UnoSwapVisualEvent,
} from '../unoNoMercyEngine';
import { VoiceChatBar } from '../../components/VoiceChatBar';
import type { VoicePeerState } from '../../multiplayer/useVoiceChat';
import { UNO_COLOR_HEX, UnoCardBack, UnoCardView } from './UnoCardView';

export interface UnoVoiceProps {
  joined: boolean;
  joining: boolean;
  micMuted: boolean;
  deafened: boolean;
  isSpeaking: boolean;
  error: string | null;
  voicePeers: VoicePeerState[];
  remoteStreams: Map<string, MediaStream>;
  onJoin: () => void;
  onLeave: () => void;
  onToggleMute: () => void;
  onToggleDeafen: () => void;
  onClearError: () => void;
}

export interface UnoTableViewProps {
  view: UnoClientView;
  reducedMotion: boolean;
  muted: boolean;
  voiceProps?: UnoVoiceProps;
  onToggleMute: () => void;
  onOpenSettings: () => void;
  onOpenRules: () => void;
  onPauseOrLeave: () => void;
  onPlayCard: (cardId: string) => void;
  onDrawCard: () => void;
  onPassDrawnCard: () => void;
  onChooseColor: (color: UnoColor) => void;
  onChooseSwapTarget: (targetPlayerId: string) => void;
  onChallengeDecision: (decision: 'challenge' | 'accept') => void;
  onCallUno: () => void;
  onCatchUno: (targetPlayerId: string) => void;
}

const COLOR_ORDER: Record<UnoColor | 'wild', number> = {
  red: 0,
  yellow: 1,
  green: 2,
  blue: 3,
  wild: 4,
};

function sortHand(hand: UnoCard[], mode: 'color' | 'value'): UnoCard[] {
  return [...hand].sort((a, b) => {
    if (mode === 'color') {
      const ca = COLOR_ORDER[a.color];
      const cb = COLOR_ORDER[b.color];
      if (ca !== cb) return ca - cb;
      if (a.type !== b.type) return a.type.localeCompare(b.type);
      return (a.value ?? 0) - (b.value ?? 0);
    }
    const va = a.type === 'number' ? (a.value ?? 0) : 50 + (a.drawValue ?? 10);
    const vb = b.type === 'number' ? (b.value ?? 0) : 50 + (b.drawValue ?? 10);
    if (va !== vb) return va - vb;
    return COLOR_ORDER[a.color] - COLOR_ORDER[b.color];
  });
}

export const UnoTableView: React.FC<UnoTableViewProps> = ({
  view,
  reducedMotion,
  muted,
  voiceProps,
  onToggleMute,
  onOpenSettings,
  onOpenRules,
  onPauseOrLeave,
  onPlayCard,
  onDrawCard,
  onPassDrawnCard,
  onChooseColor,
  onChooseSwapTarget,
  onChallengeDecision,
  onCallUno,
  onCatchUno,
}) => {
  const [sortMode, setSortMode] = useState<'color' | 'value'>('color');
  const [handLayout, setHandLayout] = useState<'stack' | 'grid'>('stack');
  const [showLogDrawer, setShowLogDrawer] = useState(false);
  const [dragOverDiscard, setDragOverDiscard] = useState(false);
  const [nowTick, setNowTick] = useState(() => Date.now());
  const [activeDrawAnim, setActiveDrawAnim] = useState<UnoDrawVisualEvent | null>(null);
  const [activeSwapAnim, setActiveSwapAnim] = useState<UnoSwapVisualEvent | null>(null);
  const [newlyPickedId, setNewlyPickedId] = useState<string | null>(null);

  const handScrollRef = useRef<HTMLDivElement | null>(null);
  const lastDrawSeqRef = useRef<number>(view.lastDrawEvent?.seq ?? 0);
  const lastSwapSeqRef = useRef<number>(view.lastSwapEvent?.seq ?? 0);

  useEffect(() => {
    if (!view.turnDeadlineAt && view.turnPhase !== 'wild_challenge') return;
    const id = setInterval(() => setNowTick(Date.now()), 250);
    return () => clearInterval(id);
  }, [view.turnDeadlineAt, view.turnPhase]);

  const swapSeq = view.lastSwapEvent?.seq ?? 0;
  const drawSeq = view.lastDrawEvent?.seq ?? 0;

  useEffect(() => {
    lastDrawSeqRef.current = view.lastDrawEvent?.seq ?? 0;
    lastSwapSeqRef.current = view.lastSwapEvent?.seq ?? 0;
    setActiveDrawAnim(null);
    setActiveSwapAnim(null);
    setNewlyPickedId(null);
  }, [view.matchId]);

  useEffect(() => {
    const evt = view.lastDrawEvent;
    if (!evt || evt.seq === lastDrawSeqRef.current) return;
    lastDrawSeqRef.current = evt.seq;
    setActiveDrawAnim(evt);
    if (evt.playerId === view.myPlayerId && evt.drawnCard?.id) {
      setNewlyPickedId(evt.drawnCard.id);
    }
  }, [drawSeq, view.myPlayerId]);

  useEffect(() => {
    if (!activeDrawAnim) return;
    const seq = activeDrawAnim.seq;
    const t = setTimeout(() => {
      setActiveDrawAnim((cur) => (cur?.seq === seq ? null : cur));
    }, 950);
    return () => clearTimeout(t);
  }, [activeDrawAnim?.seq]);

  useEffect(() => {
    if (!newlyPickedId) return;
    const id = newlyPickedId;
    const t = setTimeout(() => {
      setNewlyPickedId((cur) => (cur === id ? null : cur));
    }, 1250);
    return () => clearTimeout(t);
  }, [newlyPickedId]);

  useEffect(() => {
    const evt = view.lastSwapEvent;
    if (!evt || evt.seq === lastSwapSeqRef.current) return;
    lastSwapSeqRef.current = evt.seq;
    setActiveSwapAnim(evt);
  }, [swapSeq]);

  useEffect(() => {
    if (!activeSwapAnim) return;
    const seq = activeSwapAnim.seq;
    const t = setTimeout(() => {
      setActiveSwapAnim((cur) => (cur?.seq === seq ? null : cur));
    }, 1350);
    return () => clearTimeout(t);
  }, [activeSwapAnim?.seq]);

  useEffect(() => {
    if (view.turnPhase === 'choose_swap' || view.turnPhase === 'finished') {
      setActiveSwapAnim(null);
    }
  }, [view.turnPhase]);

  const myPlayer = view.players.find((p) => p.id === view.myPlayerId);
  const isMyTurn = view.currentPlayerId === view.myPlayerId && view.turnPhase !== 'finished';
  const canDrawClick =
    isMyTurn &&
    (view.turnPhase === 'playing' ||
      view.turnPhase === 'drawing_penalty' ||
      view.turnPhase === 'drawing_roulette');
  const mustChooseColor =
    view.turnPhase === 'choose_color' && view.pendingActionPlayerId === view.myPlayerId;
  const mustChooseSwap =
    view.turnPhase === 'choose_swap' && view.pendingActionPlayerId === view.myPlayerId;
  const mustResolveChallenge =
    view.turnPhase === 'wild_challenge' && view.challenge?.challengerId === view.myPlayerId;
  const mustDecideDrawn =
    view.turnPhase === 'drawn_playable' && view.pendingActionPlayerId === view.myPlayerId;

  const activePlayer = view.players[view.currentPlayerIndex];
  const legalSet = useMemo(() => new Set(view.legalCardIds), [view.legalCardIds]);
  const sortedHand = useMemo(() => sortHand(view.myHand, sortMode), [view.myHand, sortMode]);

  // Exact upcoming turn sequence starting at currentPlayerIndex in current direction
  const { turnOrder, turnStepMap } = useMemo(() => {
    const n = view.players.length;
    const ordered: UnoPublicPlayer[] = [];
    const stepById = new Map<string, number>();
    if (n === 0) return { turnOrder: ordered, turnStepMap: stepById };

    let cursor = ((view.currentPlayerIndex % n) + n) % n;
    for (let guard = 0; guard < n; guard++) {
      const p = view.players[cursor];
      if (p && !p.eliminated && !p.finishedOut && !stepById.has(p.id)) {
        stepById.set(p.id, ordered.length); // 0 = NOW, 1 = NEXT, 2 = IN 2...
        ordered.push(p);
      }
      cursor = (cursor + view.direction + n) % n;
    }
    return { turnOrder: ordered, turnStepMap: stepById };
  }, [view.players, view.currentPlayerIndex, view.direction]);

  // Opponents arranged around table clockwise after myPlayer
  const opponents = useMemo(() => {
    const myIdx = view.players.findIndex((p) => p.id === view.myPlayerId);
    if (myIdx === -1) return view.players;
    const ordered: UnoPublicPlayer[] = [];
    for (let offset = 1; offset < view.players.length; offset++) {
      ordered.push(view.players[(myIdx + offset) % view.players.length]);
    }
    return ordered;
  }, [view.players, view.myPlayerId]);

  const secondsLeft = view.turnDeadlineAt
    ? Math.max(0, Math.ceil((view.turnDeadlineAt - nowTick) / 1000))
    : null;

  const canCallUno =
    Boolean(myPlayer) &&
    !myPlayer?.eliminated &&
    !myPlayer?.finishedOut &&
    !myPlayer?.calledUno &&
    view.myHand.length > 0 &&
    view.myHand.length <= 2;

  const catchableOpponents = opponents.filter(
    (p) => !p.eliminated && !p.finishedOut && p.cardCount === 1 && !p.calledUno && p.unoVulnerable,
  );

  const myTurnDistance = turnStepMap.get(view.myPlayerId);

  const speakingSet = useMemo(() => {
    const s = new Set<string>();
    if (voiceProps) {
      for (const peer of voiceProps.voicePeers) {
        const active =
          peer.playerId === view.myPlayerId
            ? voiceProps.isSpeaking && !voiceProps.micMuted
            : peer.speaking && !peer.muted;
        if (active) s.add(peer.playerId);
      }
    }
    return s;
  }, [voiceProps, view.myPlayerId]);

  const gridColsClass =
    opponents.length === 1
      ? 'grid-cols-1 max-w-xs mx-auto w-full'
      : opponents.length === 2
        ? 'grid-cols-2'
        : opponents.length <= 4
          ? 'grid-cols-2 sm:grid-cols-4'
          : opponents.length <= 6
            ? 'grid-cols-3 sm:grid-cols-3 lg:grid-cols-6'
            : 'grid-cols-3 sm:grid-cols-4 lg:grid-cols-5';

  const handleDropOnDiscard = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragOverDiscard(false);
    const cardId = e.dataTransfer.getData('text/uno-card-id');
    if (cardId && legalSet.has(cardId) && isMyTurn) {
      onPlayCard(cardId);
    }
  };

  const showArenaModalPrompt =
    mustChooseColor || mustChooseSwap || mustDecideDrawn || view.turnPhase === 'wild_challenge';

  const scrollHandBy = (delta: number) => {
    handScrollRef.current?.scrollBy({ left: delta, behavior: reducedMotion ? 'auto' : 'smooth' });
  };

  const stackOverlapClass =
    sortedHand.length <= 5
      ? ''
      : sortedHand.length <= 9
        ? 'first:ml-0 -ml-3 sm:-ml-2'
        : sortedHand.length <= 15
          ? 'first:ml-0 -ml-5 sm:-ml-4'
          : 'first:ml-0 -ml-7 sm:-ml-6';

  const isMyHandSwapped =
    Boolean(activeSwapAnim) &&
    (activeSwapAnim?.kind === 'pass_0' ||
      activeSwapAnim?.actorId === view.myPlayerId ||
      activeSwapAnim?.targetId === view.myPlayerId);

  return (
    <div className="bg-[#F4F0E8] border-[3px] border-[#151515] p-2 sm:p-4 space-y-2.5 select-none relative w-full">
      {/* === 1. TOP COMPACT HUD (ZERO WRAP JITTER) === */}
      <div className="flex flex-wrap items-center justify-between gap-1.5 bg-[#FFFFFF] border-[3px] border-[#151515] px-2.5 py-2">
        <div className="flex flex-wrap items-center gap-1.5 min-w-0">
          <span className="bg-[#151515] text-[#FFE600] font-display font-black text-[11px] sm:text-xs px-2 py-0.5 tracking-wide shrink-0">
            UNO NO MERCY
          </span>
          <span className="border-2 border-[#151515] bg-[#F4F0E8] px-1.5 py-0.5 font-mono text-[10px] sm:text-[11px] font-bold uppercase hidden sm:inline-block">
            {view.options.ruleset === 'custom_challenge' ? 'Challenge' : 'Official'}
          </span>
          <span className="border-2 border-[#151515] bg-[#FFE600] px-1.5 py-0.5 font-mono text-[10px] sm:text-[11px] font-bold tabular-nums">
            T#{view.turnNumber}
          </span>
          <span className="border-2 border-[#151515] bg-[#FFFFFF] px-1.5 py-0.5 font-mono text-[10px] sm:text-[11px] font-bold flex items-center gap-1">
            {view.direction === 1 ? (
              <>
                <RotateCw className="w-3 h-3" /> CW
              </>
            ) : (
              <>
                <RotateCcw className="w-3 h-3" /> CCW
              </>
            )}
          </span>
          <span
            className="border-2 border-[#151515] px-1.5 py-0.5 font-mono text-[10px] sm:text-[11px] font-bold uppercase"
            style={{
              backgroundColor: UNO_COLOR_HEX[view.activeColor],
              color: view.activeColor === 'yellow' || view.activeColor === 'green' ? '#151515' : '#FFFFFF',
            }}
          >
            {view.activeColor}
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {secondsLeft !== null && (
            <span
              className={`border-2 border-[#151515] w-9 text-center py-0.5 font-mono text-[11px] font-bold tabular-nums ${
                secondsLeft <= 5 ? 'bg-[#FF4545] text-white' : 'bg-[#FFE600] text-[#151515]'
              }`}
            >
              {secondsLeft}s
            </span>
          )}
          <button
            type="button"
            onClick={() => setShowLogDrawer(true)}
            className="nb-btn bg-[#FFFFFF] px-2 py-1 text-[11px] font-bold flex items-center gap-1"
            title="Match Log"
          >
            <History className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Log</span>
          </button>
          <button
            type="button"
            onClick={onOpenRules}
            className="nb-btn bg-[#FFFFFF] px-2 py-1 text-[11px] font-bold flex items-center gap-1"
            title="Rules"
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Rules</span>
          </button>
          <button
            type="button"
            onClick={onToggleMute}
            className="nb-btn bg-[#FFFFFF] p-1"
            aria-label={muted ? 'Unmute UNO sounds' : 'Mute UNO sounds'}
          >
            {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
          </button>
          <button
            type="button"
            onClick={onOpenSettings}
            className="nb-btn bg-[#FFFFFF] px-2 py-1 text-[11px] font-bold hidden sm:inline-flex"
          >
            Audio
          </button>
          <button
            type="button"
            onClick={onPauseOrLeave}
            className="nb-btn bg-[#FFE600] px-2 py-1 text-[11px] font-black flex items-center gap-1"
          >
            <Pause className="w-3.5 h-3.5" /> Menu
          </button>
        </div>
      </div>

      {/* === ONLINE MULTIPLAYER VOICE CHAT BAR === */}
      {view.mode === 'online' && voiceProps && (
        <VoiceChatBar
          compact
          joined={voiceProps.joined}
          joining={voiceProps.joining}
          micMuted={voiceProps.micMuted}
          deafened={voiceProps.deafened}
          isSpeaking={voiceProps.isSpeaking}
          error={voiceProps.error}
          voicePeers={voiceProps.voicePeers}
          remoteStreams={voiceProps.remoteStreams}
          myPlayerId={view.myPlayerId}
          onJoin={voiceProps.onJoin}
          onLeave={voiceProps.onLeave}
          onToggleMute={voiceProps.onToggleMute}
          onToggleDeafen={voiceProps.onToggleDeafen}
          onClearError={voiceProps.onClearError}
        />
      )}

      {/* === 2. LIVE TURN SEQUENCE TRACKER ("KAR PORE KE MARBE") === */}
      <div className="bg-[#FFFFFF] border-[3px] border-[#151515] px-2.5 py-1.5 flex items-center gap-2">
        <div className="shrink-0 flex items-center gap-1 font-mono text-[10px] sm:text-[11px] font-black uppercase bg-[#151515] text-white px-2 py-1">
          {view.direction === 1 ? <RotateCw className="w-3 h-3 text-[#FFE600]" /> : <RotateCcw className="w-3 h-3 text-[#FFE600]" />}
          <span>TURN ORDER</span>
        </div>
        <div className="flex items-center gap-1 overflow-x-auto no-scrollbar py-0.5 flex-1">
          {turnOrder.map((p, idx) => {
            const isNow = idx === 0;
            const isNext = idx === 1;
            const isMe = p.id === view.myPlayerId;
            const hitWithStack = isNow && view.pendingDrawTotal > 0;
            return (
              <React.Fragment key={p.id}>
                {idx > 0 && <ArrowRight className="w-3.5 h-3.5 text-[#151515] shrink-0" />}
                <div
                  className={`shrink-0 border-2 border-[#151515] px-2 py-0.5 font-mono text-[10px] sm:text-[11px] font-bold flex items-center gap-1 transition-colors duration-200 ${
                    hitWithStack
                      ? 'bg-[#FF4545] text-white'
                      : isNow
                        ? 'bg-[#FFE600] text-[#151515]'
                        : isNext
                          ? 'bg-[#70E000] text-[#151515]'
                          : isMe
                            ? 'bg-[#4169FF] text-white'
                            : 'bg-[#F4F0E8] text-[#151515]'
                  }`}
                >
                  <span>
                    {isNow ? 'NOW▶' : isNext ? 'NEXT' : `#${idx + 1}`}
                  </span>
                  <span className="truncate max-w-[78px] sm:max-w-[110px]">
                    {isMe ? 'YOU' : p.name.replace(' (AI)', '')}
                  </span>
                  <span className="opacity-80 tabular-nums">({p.cardCount})</span>
                </div>
              </React.Fragment>
            );
          })}
        </div>
      </div>

      {/* === 3. FIXED-HEIGHT OPPONENTS GRID (NO SHIFTING TILES) === */}
      <div className={`grid ${gridColsClass} gap-1.5 sm:gap-2`}>
        {opponents.map((opp) => {
          const step = turnStepMap.get(opp.id);
          const isTurn = step === 0;
          const isNext = step === 1;
          const isOut = opp.eliminated || Boolean(opp.finishedOut);
          const isDangerMercy = !isOut && opp.cardCount >= 20;
          const isCatchable = !isOut && opp.cardCount === 1 && !opp.calledUno && opp.unoVulnerable;
          const canBeSwapped = mustChooseSwap && !isOut;
          const isOppSpeaking = speakingSet.has(opp.id);
          const isOppSwapped =
            Boolean(activeSwapAnim) &&
            (activeSwapAnim?.kind === 'pass_0' ||
              activeSwapAnim?.actorId === opp.id ||
              activeSwapAnim?.targetId === opp.id);
          const isOppDrawing = Boolean(activeDrawAnim && activeDrawAnim.playerId === opp.id);

          return (
            <div
              key={opp.id}
              className={`border-[3px] border-[#151515] p-1.5 sm:p-2 h-[72px] sm:h-[78px] flex flex-col justify-between overflow-hidden relative transition-colors duration-200 ${
                opp.finishedOut
                  ? 'bg-[#70E000]/30'
                  : opp.eliminated
                    ? 'bg-neutral-300 opacity-65'
                    : isOppSwapped
                      ? 'bg-[#4169FF]/25 ring-2 ring-[#4169FF]'
                      : isTurn
                        ? 'bg-[#FFE600]'
                        : isNext
                          ? 'bg-[#70E000]/25'
                          : isDangerMercy
                            ? 'bg-[#FF4545]/20'
                            : 'bg-[#FFFFFF]'
              } ${
                !reducedMotion && isOppSwapped
                  ? 'uno-swap-shake'
                  : !reducedMotion && isOppDrawing
                    ? 'uno-opp-draw-pulse'
                    : ''
              }`}
              style={{ boxShadow: isTurn ? '3px 3px 0 #151515' : '2px 2px 0 #151515' }}
            >
              {isOppSwapped && (
                <span className="pointer-events-none absolute top-0.5 right-0.5 z-20 bg-[#4169FF] text-white border border-[#151515] px-1 font-mono text-[8px] font-black uppercase">
                  {activeSwapAnim?.kind === 'pass_0' ? '↻ PASS!' : '⇄ SWAP!'}
                </span>
              )}
              {!isOppSwapped && isOppDrawing && (
                <span className="pointer-events-none absolute top-0.5 right-0.5 z-20 bg-[#FFE600] text-[#151515] border border-[#151515] px-1 font-mono text-[8px] font-black uppercase">
                  +1 PICK
                </span>
              )}
              <div className="flex items-center justify-between gap-1">
                <div className="flex items-center gap-1.5 min-w-0">
                  <div
                    className="w-5 h-5 sm:w-6 sm:h-6 border-2 border-[#151515] shrink-0 flex items-center justify-center font-display font-black text-[10px] sm:text-xs text-[#151515]"
                    style={{ backgroundColor: opp.avatarColor }}
                  >
                    {opp.name.slice(0, 1).toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <div className="font-bold text-[11px] sm:text-xs truncate leading-tight flex items-center gap-1">
                      <span className="truncate">{opp.name}</span>
                      {isOppSpeaking && (
                        <Mic className="w-3 h-3 text-[#15803D] shrink-0" aria-label="Speaking" />
                      )}
                    </div>
                    <div className="font-mono text-[9px] sm:text-[10px] uppercase leading-tight font-bold">
                      {opp.finishedOut ? (
                        <span className="text-[#15803D]">FINISHED #{opp.rank ?? '-'}</span>
                      ) : opp.eliminated ? (
                        <span className="text-[#FF4545]">ELIMINATED</span>
                      ) : isTurn ? (
                        <span className="bg-[#151515] text-[#FFE600] px-1">▶ PLAYING</span>
                      ) : isNext ? (
                        <span className="bg-[#70E000] border border-[#151515] px-1">NEXT ➔</span>
                      ) : (
                        <span className="text-neutral-600">
                          {step !== undefined ? `IN ${step} TURN${step > 1 ? 'S' : ''}` : opp.isAi ? 'AI' : 'PLAYER'}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {opp.finishedOut ? (
                  <span className="bg-[#70E000] border-2 border-[#151515] text-[#151515] px-1.5 py-0.5 font-display font-black text-[10px] shrink-0">
                    #{opp.rank ?? '-'}
                  </span>
                ) : opp.eliminated ? (
                  <span className="bg-[#151515] text-[#FF4545] px-1 py-0.5 font-mono text-[9px] font-bold flex items-center gap-0.5 shrink-0">
                    <Skull className="w-2.5 h-2.5" /> OUT
                  </span>
                ) : (
                  <div
                    className={`border-2 border-[#151515] px-1.5 py-0.5 font-display font-black text-xs sm:text-sm tabular-nums shrink-0 leading-none ${
                      isDangerMercy
                        ? 'bg-[#FF4545] text-white'
                        : opp.cardCount === 1
                          ? 'bg-[#70E000] text-[#151515]'
                          : 'bg-[#F4F0E8] text-[#151515]'
                    }`}
                    title={`${opp.cardCount}/${MERCY_CARD_LIMIT} cards before Mercy elimination`}
                  >
                    {opp.cardCount}
                  </div>
                )}
              </div>

              {/* Fixed-height bottom strip inside tile */}
              <div className="h-5 flex items-center justify-between gap-1 overflow-hidden">
                {!isOut && (
                  <>
                    <div className="flex -space-x-3 overflow-hidden">
                      {Array.from({ length: Math.min(4, opp.cardCount) }).map((_, idx) => (
                        <UnoCardBack key={idx} size="xs" />
                      ))}
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      {opp.calledUno && opp.cardCount <= 2 && (
                        <span className="bg-[#151515] text-[#FFE600] px-1 font-display font-black text-[9px]">
                          UNO!
                        </span>
                      )}
                      {isCatchable && (
                        <button
                          type="button"
                          onClick={() => onCatchUno(opp.id)}
                          className="bg-[#FF4545] text-white border border-[#151515] px-1.5 py-0.5 text-[9px] font-black cursor-pointer"
                        >
                          CATCH!
                        </button>
                      )}
                      {canBeSwapped && (
                        <button
                          type="button"
                          onClick={() => onChooseSwapTarget(opp.id)}
                          className="bg-[#4169FF] text-white border border-[#151515] px-1.5 py-0.5 text-[9px] font-black cursor-pointer"
                        >
                          SWAP
                        </button>
                      )}
                    </div>
                  </>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* === 4. FIXED-HEIGHT CENTER ARENA (NEVER JUMPS VERTICALLY OR HORIZONTALLY) === */}
      <div
        className="bg-[#FF4545] border-[3px] border-[#151515] p-3 sm:p-4 relative overflow-hidden h-[238px] sm:h-[278px] flex flex-col justify-between"
        style={{ boxShadow: '5px 5px 0 #151515' }}
      >
        <div
          className="absolute inset-0 pointer-events-none opacity-15"
          style={{
            backgroundImage: 'radial-gradient(#151515 1.5px, transparent 1.5px)',
            backgroundSize: '14px 14px',
          }}
        />

        {/* Fixed single-line status + single-line event banner */}
        <div className="relative z-10 flex items-center justify-between gap-2 h-8">
          <div className="bg-[#151515] text-white border-2 border-[#FFFFFF] px-2.5 py-1 text-[11px] sm:text-xs font-mono font-bold truncate max-w-[52%] sm:max-w-none">
            {isMyTurn ? (
              <span className="text-[#FFE600]">▶ YOUR TURN</span>
            ) : (
              <span>
                WAIT: <strong className="text-[#FFE600]">{activePlayer?.name ?? '...'}</strong>
              </span>
            )}
          </div>
          <div
            key={view.lastEffectBanner ?? 'idle'}
            className={`bg-[#FFFFFF] border-2 border-[#151515] px-2.5 py-1 text-[11px] sm:text-xs font-bold text-[#151515] truncate max-w-[46%] sm:max-w-[55%] ${
              !reducedMotion ? 'uno-banner-pop' : ''
            }`}
          >
            {view.lastEffectBanner ?? 'Play a matching card or draw'}
          </div>
        </div>

        {/* Center Draw Pile + Color/Stack + Discard Pile */}
        <div className="relative z-10 flex items-center justify-center gap-3 sm:gap-10 flex-1">
          {/* Draw Pile */}
          <div className="flex flex-col items-center gap-1 relative">
            <button
              type="button"
              onClick={onDrawCard}
              disabled={!canDrawClick}
              className={`relative transition-transform duration-150 ${
                canDrawClick
                  ? `cursor-pointer hover:-translate-y-0.5 active:scale-[0.95] ${
                      !reducedMotion &&
                      (view.turnPhase === 'drawing_penalty' ||
                        view.turnPhase === 'drawing_roulette' ||
                        view.legalCardIds.length === 0)
                        ? 'uno-draw-nudge'
                        : ''
                    }`
                  : 'cursor-not-allowed opacity-85'
              }`}
              title={
                view.turnPhase === 'drawing_roulette'
                  ? `Click to pick 1 card until getting ${view.activeColor.toUpperCase()}`
                  : view.pendingDrawTotal > 0
                    ? `Click to pick 1 penalty card (${view.pendingDrawTotal} left)`
                    : 'Pick 1 card from deck'
              }
            >
              <div
                key={`deck-snap-${activeDrawAnim?.seq ?? 0}`}
                className={!reducedMotion && activeDrawAnim ? 'uno-draw-snap' : ''}
              >
                <UnoCardBack size="lg" />
              </div>
              <span className="absolute -top-2 -right-2 bg-[#FFE600] border-2 border-[#151515] px-1.5 py-0.5 font-mono text-[10px] sm:text-[11px] font-bold text-[#151515] tabular-nums">
                {view.drawPileCount}
              </span>
            </button>

            {/* Flying picked card animation out of Draw Pile */}
            {activeDrawAnim && !reducedMotion && (
              <div
                key={`fly-${activeDrawAnim.seq}`}
                className={`pointer-events-none absolute top-4 left-1/2 -translate-x-1/2 z-30 ${
                  activeDrawAnim.playerId === view.myPlayerId
                    ? 'uno-pick-fly-self'
                    : 'uno-pick-fly-opp'
                }`}
              >
                {activeDrawAnim.playerId === view.myPlayerId && activeDrawAnim.drawnCard ? (
                  <UnoCardView card={activeDrawAnim.drawnCard} size="sm" reducedMotion />
                ) : (
                  <UnoCardBack size="sm" />
                )}
              </div>
            )}

            {/* Brief picked card label for local player */}
            {activeDrawAnim &&
              activeDrawAnim.playerId === view.myPlayerId &&
              activeDrawAnim.drawnCard && (
                <div
                  key={`pick-tag-${activeDrawAnim.seq}`}
                  className="pointer-events-none absolute -top-6 left-1/2 -translate-x-1/2 z-30 bg-[#70E000] text-[#151515] border-2 border-[#151515] px-2 py-0.5 font-mono text-[9px] sm:text-[10px] font-black whitespace-nowrap"
                >
                  +1 {formatUnoCardLabel(activeDrawAnim.drawnCard)}
                </div>
              )}

            <span
              className={`px-2 py-0.5 font-mono text-[10px] font-bold whitespace-nowrap border border-[#151515] ${
                canDrawClick && view.turnPhase === 'drawing_roulette'
                  ? 'bg-[#FFE600] text-[#151515]'
                  : canDrawClick && (view.pendingDrawTotal > 0 || view.legalCardIds.length === 0)
                    ? 'bg-[#FFE600] text-[#151515]'
                    : 'bg-[#151515] text-white'
              }`}
            >
              {isMyTurn && view.turnPhase === 'drawing_roulette'
                ? `PICK 1 (${view.activeColor.toUpperCase()})`
                : isMyTurn && (view.pendingDrawTotal > 0 || view.turnPhase === 'drawing_penalty')
                  ? `PICK 1 (${view.pendingDrawTotal} LEFT)`
                  : isMyTurn && view.legalCardIds.length === 0
                    ? 'PICK 1 CARD'
                    : 'DRAW 1'}
            </span>
          </div>

          {/* Active Color + Direction + Penalty */}
          <div className="flex flex-col items-center justify-center gap-1.5 w-20 sm:w-24">
            <div
              key={`${view.activeColor}-${view.direction}`}
              className={`w-14 h-14 sm:w-20 sm:h-20 border-[3px] border-[#151515] flex flex-col items-center justify-center shrink-0 transition-colors duration-200 ${
                !reducedMotion ? 'uno-color-pop' : ''
              }`}
              style={{
                backgroundColor: UNO_COLOR_HEX[view.activeColor],
                color: view.activeColor === 'yellow' || view.activeColor === 'green' ? '#151515' : '#FFFFFF',
                boxShadow: '4px 4px 0 #151515',
              }}
            >
              {view.direction === 1 ? (
                <RotateCw className="w-5 h-5 sm:w-7 sm:h-7 stroke-[2.5]" />
              ) : (
                <RotateCcw className="w-5 h-5 sm:w-7 sm:h-7 stroke-[2.5]" />
              )}
              <span className="font-display font-black text-[9px] sm:text-[10px] uppercase mt-0.5">
                {view.activeColor}
              </span>
            </div>
            <div className="h-6 flex items-center justify-center">
              {view.turnPhase === 'drawing_roulette' ? (
                <div
                  className={`bg-[#FFE600] border-2 border-[#151515] px-2 py-0.5 font-display font-black text-[10px] text-[#151515] tabular-nums whitespace-nowrap ${
                    !reducedMotion ? 'uno-stack-pulse' : ''
                  }`}
                >
                  ROULETTE #{view.pendingRouletteCount}
                </div>
              ) : view.pendingDrawTotal > 0 ? (
                <div
                  className={`bg-[#FFE600] border-2 border-[#151515] px-2 py-0.5 font-display font-black text-[11px] text-[#151515] tabular-nums whitespace-nowrap ${
                    !reducedMotion ? 'uno-stack-pulse' : ''
                  }`}
                >
                  {view.turnPhase === 'drawing_penalty'
                    ? `${view.pendingDrawTotal} LEFT`
                    : `STACK +${view.pendingDrawTotal}`}
                </div>
              ) : (
                <span className="bg-[#151515]/80 text-white px-2 py-0.5 font-mono text-[9px] font-bold whitespace-nowrap">
                  {view.direction === 1 ? 'CLOCKWISE' : 'COUNTER-CW'}
                </span>
              )}
            </div>
          </div>

          {/* Discard Pile */}
          <div
            onDragOver={(e) => {
              if (isMyTurn) {
                e.preventDefault();
                setDragOverDiscard(true);
              }
            }}
            onDragLeave={() => setDragOverDiscard(false)}
            onDrop={handleDropOnDiscard}
            className={`flex flex-col items-center gap-1 p-1 transition-colors duration-150 ${
              dragOverDiscard ? 'bg-[#FFE600]/60 border-2 border-dashed border-[#151515]' : ''
            }`}
          >
            <UnoCardView
              key={`${view.topDiscard.id}-${view.discardCount}`}
              card={view.topDiscard}
              size="lg"
              reducedMotion={reducedMotion}
              entranceAnim="slam"
            />
            <span className="bg-[#FFFFFF] border-2 border-[#151515] text-[#151515] px-2 py-0.5 font-mono text-[10px] font-bold max-w-[115px] sm:max-w-none truncate">
              {formatUnoCardLabel(view.topDiscard)}
            </span>
          </div>
        </div>

        {/* Animated 7-Swap / 0-Pass Visual Overlay INSIDE Fixed-Height Arena */}
        {activeSwapAnim && !showArenaModalPrompt && (
          <div
            key={`swap-overlay-${activeSwapAnim.seq}`}
            className="pointer-events-none absolute inset-0 z-20 bg-[#151515]/70 flex items-center justify-center p-3"
          >
            {activeSwapAnim.kind === 'swap_7' ? (
              <div
                className={`bg-[#FFFFFF] border-[3px] border-[#151515] px-4 py-3 max-w-md w-full space-y-2 text-center ${
                  !reducedMotion ? 'uno-modal-in' : ''
                }`}
                style={{ boxShadow: '6px 6px 0 #4169FF' }}
              >
                <div className="font-display font-black text-xs sm:text-sm uppercase text-[#4169FF] flex items-center justify-center gap-1.5">
                  <ArrowLeftRight className="w-4 h-4" /> HANDS SWAPPED!
                </div>
                <div className="flex items-center justify-between gap-2 pt-1">
                  <div className="border-2 border-[#151515] bg-[#FFE600] px-2.5 py-1.5 font-display font-black text-xs truncate max-w-[36%]">
                    {activeSwapAnim.actorId === view.myPlayerId ? 'YOU' : activeSwapAnim.actorName}
                    <div className="font-mono text-[10px] font-bold">({activeSwapAnim.actorNewCount} cards)</div>
                  </div>
                  <div className="relative flex items-center justify-center flex-1 h-12 overflow-hidden">
                    <div className={!reducedMotion ? 'uno-swap-fly-right' : ''}>
                      <UnoCardBack size="xs" />
                    </div>
                    <ArrowLeftRight className="w-5 h-5 text-[#151515] mx-2 shrink-0" />
                    <div className={!reducedMotion ? 'uno-swap-fly-left' : ''}>
                      <UnoCardBack size="xs" />
                    </div>
                  </div>
                  <div className="border-2 border-[#151515] bg-[#70E000] px-2.5 py-1.5 font-display font-black text-xs truncate max-w-[36%]">
                    {activeSwapAnim.targetId === view.myPlayerId ? 'YOU' : activeSwapAnim.targetName}
                    <div className="font-mono text-[10px] font-bold">({activeSwapAnim.targetNewCount ?? '?'} cards)</div>
                  </div>
                </div>
              </div>
            ) : (
              <div
                className={`bg-[#FFE600] border-[3px] border-[#151515] px-5 py-3.5 text-center space-y-1.5 ${
                  !reducedMotion ? 'uno-modal-in' : ''
                }`}
                style={{ boxShadow: '6px 6px 0 #FFFFFF' }}
              >
                <RotateCw className={`w-8 h-8 mx-auto text-[#151515] ${!reducedMotion ? 'uno-pass-spin' : ''}`} />
                <div className="font-display font-black text-sm uppercase">
                  0 PLAYED — ALL HANDS PASSED!
                </div>
                <div className="font-mono text-[11px] font-bold">
                  Triggered by {activeSwapAnim.actorId === view.myPlayerId ? 'YOU' : activeSwapAnim.actorName}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Overlay Turn Prompt INSIDE the fixed-height arena so page NEVER shifts */}
        {showArenaModalPrompt && (
          <div className="absolute inset-0 z-30 bg-[#151515]/80 flex items-center justify-center p-3">
            {mustChooseColor && (
              <div
                className={`w-full max-w-sm bg-[#FFFFFF] border-[3px] border-[#151515] p-4 space-y-3 ${
                  !reducedMotion ? 'uno-modal-in' : ''
                }`}
                style={{ boxShadow: '5px 5px 0 #FFE600' }}
              >
                <div className="font-display font-black text-sm sm:text-base text-center">
                  CHOOSE ACTIVE COLOR
                </div>
                <div className="grid grid-cols-4 gap-2">
                  {UNO_COLORS.map((color) => (
                    <button
                      key={color}
                      type="button"
                      onClick={() => onChooseColor(color)}
                      className="nb-btn py-2.5 sm:py-3 font-display font-black text-xs uppercase"
                      style={{
                        backgroundColor: UNO_COLOR_HEX[color],
                        color: color === 'yellow' || color === 'green' ? '#151515' : '#FFFFFF',
                      }}
                    >
                      {color}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {mustChooseSwap && (
              <div
                className={`w-full max-w-md bg-[#FFFFFF] border-[3px] border-[#151515] p-4 space-y-2.5 max-h-full overflow-y-auto ${
                  !reducedMotion ? 'uno-modal-in' : ''
                }`}
                style={{ boxShadow: '5px 5px 0 #FFE600' }}
              >
                <div className="font-display font-black text-xs sm:text-sm text-center">
                  7 PLAYED — PICK HAND TO SWAP WITH
                </div>
                <div className="flex flex-wrap justify-center gap-2">
                  {opponents
                    .filter((o) => !o.eliminated && !o.finishedOut)
                    .map((opp) => (
                      <button
                        key={opp.id}
                        type="button"
                        onClick={() => onChooseSwapTarget(opp.id)}
                        className="nb-btn bg-[#4169FF] text-white px-3 py-1.5 text-xs font-bold"
                      >
                        {opp.name} ({opp.cardCount})
                      </button>
                    ))}
                </div>
              </div>
            )}

            {mustDecideDrawn && view.drawnPlayableCardId && (
              <div
                className={`w-full max-w-sm bg-[#FFE600] border-[3px] border-[#151515] p-4 space-y-3 text-center ${
                  !reducedMotion ? 'uno-modal-in' : ''
                }`}
                style={{ boxShadow: '5px 5px 0 #FFFFFF' }}
              >
                <div className="font-display font-black text-sm">
                  PICKED A PLAYABLE CARD!
                </div>
                {(() => {
                  const drawn = view.myHand.find((c) => c.id === view.drawnPlayableCardId);
                  return drawn ? (
                    <div className="font-mono text-xs font-bold bg-[#FFFFFF] border-2 border-[#151515] inline-block px-2.5 py-0.5">
                      {formatUnoCardLabel(drawn)}
                    </div>
                  ) : null;
                })()}
                <div className={`grid gap-2 ${view.mustPlayDrawnCard ? 'grid-cols-1' : 'grid-cols-2'}`}>
                  <button
                    type="button"
                    onClick={() => onPlayCard(view.drawnPlayableCardId!)}
                    className="nb-btn bg-[#70E000] py-2 text-xs font-black"
                  >
                    {view.mustPlayDrawnCard ? 'Play Drawn Card' : 'Play Now'}
                  </button>
                  {!view.mustPlayDrawnCard && (
                    <button
                      type="button"
                      onClick={onPassDrawnCard}
                      className="nb-btn bg-[#FFFFFF] py-2 text-xs font-bold"
                    >
                      Keep Card
                    </button>
                  )}
                </div>
              </div>
            )}

            {view.turnPhase === 'wild_challenge' && view.challenge && (
              <div
                className={`w-full max-w-md bg-[#FFE600] border-[3px] border-[#151515] p-3.5 space-y-2.5 ${
                  !reducedMotion ? 'uno-modal-in' : ''
                }`}
                style={{ boxShadow: '5px 5px 0 #FFFFFF' }}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 font-display font-black text-xs sm:text-sm">
                    <ShieldAlert className="w-4 h-4" />
                    WILD REVERSE +4 CHALLENGE
                  </div>
                  {secondsLeft !== null && (
                    <span className="bg-[#151515] text-[#FFE600] px-2 py-0.5 font-mono text-xs font-bold tabular-nums">
                      {secondsLeft}s
                    </span>
                  )}
                </div>
                <p className="text-[11px] sm:text-xs font-bold leading-snug">
                  {view.players.find((p) => p.id === view.challenge?.offenderId)?.name} played Wild Reverse +4 (prev color:{' '}
                  <span className="uppercase">{view.challenge.previousColor}</span>).{' '}
                  {mustResolveChallenge
                    ? 'Did they bluff while holding that color?'
                    : `Waiting for ${view.players.find((p) => p.id === view.challenge?.challengerId)?.name}...`}
                </p>
                {mustResolveChallenge && (
                  <div className="space-y-2">
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => onChallengeDecision('challenge')}
                        className="nb-btn bg-[#FF4545] text-white py-2 text-[11px] font-black"
                      >
                        CHALLENGE (+0 / +6)
                      </button>
                      <button
                        type="button"
                        onClick={() => onChallengeDecision('accept')}
                        className="nb-btn bg-[#FFFFFF] py-2 text-[11px] font-black"
                      >
                        DRAW +4 (Accept)
                      </button>
                    </div>
                    {view.legalCardIds.length > 0 && (
                      <button
                        type="button"
                        onClick={() => onPlayCard(view.legalCardIds[0])}
                        className="nb-btn bg-[#4169FF] text-white w-full py-2 text-[11px] font-black"
                      >
                        PLAY WILD REVERSE +4 (COUNTER +8)
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* === 5. PLAYER HAND DOCK (HORIZONTAL SCROLL + CARD STACKING FOR LARGE HANDS) === */}
      <div
        className={`bg-[#FFFFFF] border-[3px] border-[#151515] p-2.5 sm:p-4 space-y-2 ${
          isMyHandSwapped
            ? `ring-4 ring-[#4169FF] ${!reducedMotion ? 'uno-hand-swap-wave' : ''}`
            : isMyTurn
              ? 'ring-4 ring-[#FFE600]'
              : ''
        }`}
        style={{ boxShadow: '5px 5px 0 #151515' }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-display font-black text-xs sm:text-sm flex items-center gap-1">
              <span>
                YOUR HAND (
                {myPlayer?.finishedOut
                  ? `FINISHED #${myPlayer.rank ?? '-'}`
                  : myPlayer?.eliminated
                    ? 'OUT'
                    : `${view.myHand.length}/${MERCY_CARD_LIMIT}`}
                )
              </span>
              {speakingSet.has(view.myPlayerId) && (
                <Mic className="w-3.5 h-3.5 text-[#15803D]" aria-label="You are speaking" />
              )}
            </span>

            {!myPlayer?.eliminated && !myPlayer?.finishedOut && myTurnDistance !== undefined && (
              <span
                className={`border-2 border-[#151515] px-2 py-0.5 font-mono text-[10px] sm:text-[11px] font-black ${
                  myTurnDistance === 0
                    ? 'bg-[#FFE600]'
                    : myTurnDistance === 1
                      ? 'bg-[#70E000]'
                      : 'bg-[#F4F0E8]'
                }`}
              >
                {myTurnDistance === 0
                  ? view.turnPhase === 'drawing_roulette'
                    ? `ROULETTE: PICK ${view.activeColor.toUpperCase()} 1-BY-1`
                    : view.pendingDrawTotal > 0
                      ? `PICK +${view.pendingDrawTotal} ONE BY ONE`
                      : `▶ YOUR TURN (${view.legalCardIds.length} PLAYABLE)`
                  : myTurnDistance === 1
                    ? 'YOU ARE NEXT ➔'
                    : `YOUR TURN IN ${myTurnDistance}`}
              </span>
            )}

            {!myPlayer?.eliminated && !myPlayer?.finishedOut && view.myHand.length >= 20 && (
              <span className="bg-[#FF4545] text-white border-2 border-[#151515] px-1.5 py-0.5 font-mono text-[10px] font-bold flex items-center gap-1">
                <AlertTriangle className="w-3 h-3" /> MERCY!
              </span>
            )}

            {myPlayer?.calledUno && view.myHand.length <= 2 && (
              <span className="bg-[#70E000] border-2 border-[#151515] px-1.5 py-0.5 font-display font-black text-[10px]">
                UNO SAFE
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {catchableOpponents.map((target) => (
              <button
                key={target.id}
                type="button"
                onClick={() => onCatchUno(target.id)}
                className="nb-btn bg-[#FF4545] text-white px-2.5 py-1 text-[11px] font-black"
              >
                CATCH {target.name.replace(' (AI)', '').toUpperCase()} (+{view.options.ruleset === 'custom_challenge' ? 4 : 2})
              </button>
            ))}

            <button
              type="button"
              onClick={onCallUno}
              disabled={!canCallUno}
              className={`nb-btn px-3 py-1 text-[11px] sm:text-xs font-black ${
                canCallUno
                  ? 'bg-[#FFE600] text-[#151515]'
                  : 'bg-neutral-200 text-neutral-500 cursor-not-allowed'
              }`}
            >
              SHOUT UNO!
            </button>

            <button
              type="button"
              onClick={() => setSortMode((m) => (m === 'color' ? 'value' : 'color'))}
              className="nb-btn bg-[#F4F0E8] px-2.5 py-1 text-[11px] font-bold flex items-center gap-1"
            >
              <ArrowDownUp className="w-3 h-3" />
              {sortMode === 'color' ? 'Color' : 'Rank'}
            </button>

            {handLayout === 'stack' && sortedHand.length >= 6 && (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => scrollHandBy(-180)}
                  className="nb-btn bg-[#F4F0E8] p-1"
                  aria-label="Scroll hand left"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => scrollHandBy(180)}
                  className="nb-btn bg-[#F4F0E8] p-1"
                  aria-label="Scroll hand right"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => setHandLayout((l) => (l === 'stack' ? 'grid' : 'stack'))}
              className="nb-btn bg-[#F4F0E8] px-2 py-1 text-[11px] font-bold flex items-center gap-1"
              title="Switch between Horizontal Card Stack or Full Grid"
            >
              {handLayout === 'stack' ? (
                <>
                  <Layers className="w-3 h-3" /> Stack
                </>
              ) : (
                <>
                  <LayoutGrid className="w-3 h-3" /> Grid
                </>
              )}
            </button>
          </div>
        </div>

        {myPlayer?.finishedOut ? (
          <div className="bg-[#70E000] border-2 border-[#151515] text-[#151515] p-4 text-center font-display font-black text-xs sm:text-sm">
            YOU FINISHED #{myPlayer.rank ?? 1}! WATCHING REMAINING PLAYERS BATTLE THROUGH THE FINAL DUEL.
          </div>
        ) : myPlayer?.eliminated ? (
          <div className="bg-[#151515] text-[#FF4545] p-4 text-center font-display font-black text-xs sm:text-sm">
            ELIMINATED BY {MERCY_CARD_LIMIT}-CARD NO MERCY RULE — SPECTATING REMAINING PLAYERS.
          </div>
        ) : handLayout === 'stack' ? (
          <div className="space-y-1">
            <div
              ref={handScrollRef}
              className="overflow-x-auto pt-5 pb-3 px-2 bg-[#F4F0E8]/60 border-2 border-[#151515]"
            >
              <div className={`flex items-end min-w-min ${sortedHand.length <= 5 ? 'gap-2' : ''}`}>
                {sortedHand.map((card) => {
                  const isPlayable = isMyTurn && legalSet.has(card.id);
                  const shouldDim = isMyTurn && view.turnPhase === 'playing' && !isPlayable;
                  const isJustPicked = newlyPickedId === card.id;
                  return (
                    <UnoCardView
                      key={card.id}
                      card={card}
                      size="md"
                      stacked={sortedHand.length > 5}
                      className={stackOverlapClass}
                      playable={isPlayable}
                      dimmed={shouldDim}
                      selected={view.drawnPlayableCardId === card.id || isJustPicked}
                      reducedMotion={reducedMotion}
                      entranceAnim={isJustPicked ? 'pick' : 'deal'}
                      draggable={isPlayable}
                      onDragStartCard={(c, e) => {
                        e.dataTransfer.setData('text/uno-card-id', c.id);
                      }}
                      onClick={() => {
                        if (isPlayable) onPlayCard(card.id);
                      }}
                    />
                  );
                })}
              </div>
            </div>
            {sortedHand.length >= 6 && (
              <div className="flex items-center justify-between font-mono text-[10px] text-neutral-600 px-0.5">
                <span>Swipe or use arrows to scroll all {sortedHand.length} stacked cards</span>
                <span>{view.legalCardIds.length} playable</span>
              </div>
            )}
          </div>
        ) : (
          <div className="pt-2 grid grid-cols-4 sm:grid-cols-7 md:grid-cols-9 lg:grid-cols-11 gap-2 sm:gap-2.5 max-h-[300px] sm:max-h-[340px] overflow-y-auto pr-0.5">
            {sortedHand.map((card) => {
              const isPlayable = isMyTurn && legalSet.has(card.id);
              const shouldDim = isMyTurn && view.turnPhase === 'playing' && !isPlayable;
              const isJustPicked = newlyPickedId === card.id;
              return (
                <UnoCardView
                  key={card.id}
                  card={card}
                  size="compact"
                  playable={isPlayable}
                  dimmed={shouldDim}
                  selected={view.drawnPlayableCardId === card.id || isJustPicked}
                  reducedMotion={reducedMotion}
                  entranceAnim={isJustPicked ? 'pick' : 'deal'}
                  draggable={isPlayable}
                  onDragStartCard={(c, e) => {
                    e.dataTransfer.setData('text/uno-card-id', c.id);
                  }}
                  onClick={() => {
                    if (isPlayable) onPlayCard(card.id);
                  }}
                />
              );
            })}
          </div>
        )}
      </div>

      {/* === FLOATING EVENT LOG MODAL (NEVER SHIFTS TABLE WIDTH) === */}
      {showLogDrawer && (
        <div className="fixed inset-0 z-50 bg-[#151515]/70 flex items-center justify-center p-4">
          <div className="bg-[#FFFFFF] border-[3px] border-[#151515] max-w-md w-full max-h-[75vh] flex flex-col" style={{ boxShadow: '6px 6px 0 #FFE600' }}>
            <div className="flex items-center justify-between bg-[#FFE600] border-b-[3px] border-[#151515] px-4 py-2.5">
              <span className="font-display font-black text-sm uppercase">
                Match Event Log ({view.eventLog.length})
              </span>
              <button
                type="button"
                onClick={() => setShowLogDrawer(false)}
                className="nb-btn bg-[#FFFFFF] p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-3 space-y-1.5 font-mono text-xs">
              {view.eventLog.map((entry) => (
                <div
                  key={entry.id}
                  className={`border-l-4 pl-2 py-1 ${
                    entry.tone === 'penalty'
                      ? 'border-[#FF4545] bg-[#FF4545]/10'
                      : entry.tone === 'uno'
                        ? 'border-[#FFE600] bg-[#FFE600]/25'
                        : entry.tone === 'challenge'
                          ? 'border-[#4169FF] bg-[#4169FF]/10'
                          : entry.tone === 'win'
                            ? 'border-[#70E000] bg-[#70E000]/25 font-bold'
                            : 'border-[#151515]'
                  }`}
                >
                  {entry.text}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
