import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  BookOpen,
  Bot,
  Check,
  CheckCircle2,
  Copy,
  Crown,
  Globe,
  KeyRound,
  Lock,
  Play,
  RotateCcw,
  Settings,
  Share2,
  ShieldAlert,
  Sliders,
  Trash2,
  Trophy,
  UserMinus,
  Users,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { useGameSdkBridge, type GameComponentProps } from '../sdk/ArcadeGameSDK';
import { useArcadeStore } from '../store/useArcadeStore';
import {
  UNO_COLORS,
  callUno,
  catchUno,
  chooseSwapTarget,
  chooseWildColor,
  createDefaultUnoOptions,
  createUnoMatch,
  drawCardAction,
  passDrawnCard,
  playUnoCard,
  resolvePendingDrawsOnTimeout,
  resolveWildChallenge,
  sanitizeUnoStateForPlayer,
  type UnoAiDifficulty,
  type UnoClientView,
  type UnoColor,
  type UnoGameState,
  type UnoMatchOptions,
  type UnoRuleset,
} from './unoNoMercyEngine';
import {
  decideUnoAiAction,
  pickUnoCatchTarget,
  shouldAiCallUno,
} from './unoNoMercyAi';
import { useUnoOnlineRoom } from './unoOnlineClient';
import { useLanRoom } from '../multiplayer/useLanRoom';
import { LanLobbyPanel } from '../components/LanLobbyPanel';
import { unoSoundFx, type UnoAudioSettings } from './unoSoundFx';
import { UnoTableView } from './uno/UnoTableView';
import { VoiceChatBar } from '../components/VoiceChatBar';

type UnoScreen = 'menu' | 'online_lobby' | 'lan_lobby' | 'offline_setup' | 'playing' | 'game_over';

const LOCAL_SAVE_KEY = 'arcadehub_uno_no_mercy_offline_v1';
const REDUCED_MOTION_KEY = 'arcadehub_uno_reduced_motion_v1';

const AI_NAMES = [
  'Vex',
  'Peril',
  'Angst',
  'Defy',
  'Razor',
  'Jinx',
  'Blaze',
  'Torque',
  'Nova',
  'Krag',
  'Maverick',
  'Glitch',
  'Cobalt',
  'Sable',
  'Viper',
  'Onyx',
  'Fury',
];

function isValidSavedGame(raw: unknown): raw is UnoGameState {
  if (!raw || typeof raw !== 'object') return false;
  const g = raw as Partial<UnoGameState>;
  return (
    typeof g.matchId === 'string' &&
    Array.isArray(g.players) &&
    g.players.length >= 2 &&
    Array.isArray(g.discardPile) &&
    g.discardPile.length >= 1 &&
    g.turnPhase !== 'finished'
  );
}

export const UnoNoMercyGame: React.FC<GameComponentProps> = ({
  metadata,
  savedState,
  onRegisterSdk,
  onScoreUpdate,
  onSaveSnapshot,
  onMatchFinish,
}) => {
  const [searchParams, setSearchParams] = useSearchParams();
  const ownerId = useArcadeStore((s) => s.getOwnerId());
  const username = useArcadeStore((s) => s.username);
  const isBrowserOnline = useArcadeStore((s) => s.isBrowserOnline);
  const globalSoundEnabled = useArcadeStore((s) => s.soundEnabled);

  const initialTab = searchParams.get('tab');
  const initialRoomCode = searchParams.get('room') ?? '';

  const [screen, setScreen] = useState<UnoScreen>(() =>
    initialTab === 'lan'
      ? 'lan_lobby'
      : initialTab === 'online' || initialRoomCode
        ? 'online_lobby'
        : 'menu',
  );
  const [showRulesModal, setShowRulesModal] = useState(false);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [audioSettings, setAudioSettings] = useState<UnoAudioSettings>(() =>
    unoSoundFx.getSettings(),
  );
  const [reducedMotion, setReducedMotion] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const saved = window.localStorage.getItem(REDUCED_MOTION_KEY);
    if (saved !== null) return saved === 'true';
    return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  });

  // === Offline Setup & State ===
  const [offlineTotalPlayers, setOfflineTotalPlayers] = useState(4);
  const [offlineDifficulty, setOfflineDifficulty] = useState<UnoAiDifficulty>('normal');
  const [offlineRuleset, setOfflineRuleset] = useState<UnoRuleset>('official');
  const [offlineTurnTimerSec, setOfflineTurnTimerSec] = useState(0);
  const [offlineExpansion, setOfflineExpansion] = useState(false);
  const [offlineGame, setOfflineGame] = useState<UnoGameState | null>(null);
  const [savedOfflineMatch, setSavedOfflineMatch] = useState<UnoGameState | null>(() => {
    if (isValidSavedGame(savedState)) return savedState;
    if (typeof window !== 'undefined') {
      try {
        const raw = window.localStorage.getItem(LOCAL_SAVE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (isValidSavedGame(parsed)) return parsed;
        }
      } catch {
        // Ignore corrupt local save
      }
    }
    return null;
  });

  // === Online Lobby Inputs ===
  const [lobbySubTab, setLobbySubTab] = useState<'create' | 'join'>(() =>
    initialRoomCode ? 'join' : 'create',
  );
  const [createPassword, setCreatePassword] = useState('');
  const [createOptions, setCreateOptions] = useState<UnoMatchOptions>(() =>
    createDefaultUnoOptions({ maxPlayers: 10, ruleset: 'official', turnTimerSec: 25 }),
  );
  const [joinCodeInput, setJoinCodeInput] = useState(initialRoomCode.toUpperCase());
  const [joinPasswordInput, setJoinPasswordInput] = useState('');
  const [copiedMsg, setCopiedMsg] = useState<string | null>(null);
  const [pausedOffline, setPausedOffline] = useState(false);

  const online = useUnoOnlineRoom(ownerId, username || 'Player');
  const lan = useLanRoom(ownerId, username || 'Player', 'uno-no-mercy');
  const reportedFinishRef = useRef<string | null>(null);
  const lastBannerRef = useRef<string | null>(null);
  const lastDrawSeqRef = useRef<number>(0);
  const lastSwapSeqRef = useRef<number>(0);
  const activeModeRef = useRef<'offline' | 'online' | 'lan'>('offline');

  // Sync global ARCADEHUB mute state
  useEffect(() => {
    unoSoundFx.setGlobalEnabled(globalSoundEnabled);
    return () => {
      unoSoundFx.stopMusic();
    };
  }, [globalSoundEnabled]);

  // Auto-transition screen based on live online room state
  useEffect(() => {
    if (online.room) {
      activeModeRef.current = 'online';
      if (online.room.status === 'playing' && online.game) {
        setScreen('playing');
      } else if (online.room.status === 'finished' && online.game) {
        setScreen('game_over');
      } else if (online.room.status === 'waiting') {
        setScreen('online_lobby');
      }
    }
  }, [online.room, online.game]);

  // Auto-transition screen based on live LAN room state
  useEffect(() => {
    if (lan.unoRoom) {
      activeModeRef.current = 'lan';
      if (lan.unoRoom.status === 'playing' && lan.unoGame) {
        setScreen('playing');
      } else if (lan.unoRoom.status === 'finished' && lan.unoGame) {
        setScreen('game_over');
      } else if (lan.unoRoom.status === 'waiting') {
        setScreen('lan_lobby');
      }
    }
  }, [lan.unoRoom, lan.unoGame]);

  // Persist unfinished offline match in localStorage + ARCADEHUB SDK snapshot
  const persistOfflineState = useCallback(
    (next: UnoGameState | null) => {
      if (typeof window !== 'undefined') {
        try {
          if (!next || next.turnPhase === 'finished') {
            window.localStorage.removeItem(LOCAL_SAVE_KEY);
          } else {
            window.localStorage.setItem(LOCAL_SAVE_KEY, JSON.stringify(next));
          }
        } catch {
          // Ignore quota errors
        }
      }
      if (next && next.turnPhase !== 'finished') {
        setSavedOfflineMatch(next);
        const human = next.players[0];
        const played = human?.stats.cardsPlayed ?? 0;
        onSaveSnapshot(
          next as unknown as Record<string, unknown>,
          played * 10,
          `Turn ${next.turnNumber} · ${human?.hand.length ?? 0} cards`,
        );
      } else {
        setSavedOfflineMatch(null);
      }
    },
    [onSaveSnapshot],
  );

  // Active Client View (Offline human view, LAN Host/Guest view, or Server-sanitized Online view)
  const activeView: UnoClientView | null = useMemo(() => {
    if (activeModeRef.current === 'online' && online.game) {
      return online.game;
    }
    if (activeModeRef.current === 'lan' && lan.unoGame) {
      return lan.unoGame;
    }
    if (offlineGame) {
      return sanitizeUnoStateForPlayer(offlineGame, offlineGame.players[0].id);
    }
    return null;
  }, [online.game, lan.unoGame, offlineGame]);

  // Play contextual sound effects when table banner / draw / swap updates
  useEffect(() => {
    if (!activeView) return;
    if (activeView.lastSwapEvent && activeView.lastSwapEvent.seq !== lastSwapSeqRef.current) {
      lastSwapSeqRef.current = activeView.lastSwapEvent.seq;
      unoSoundFx.cardSwap();
    }
    if (activeView.lastDrawEvent && activeView.lastDrawEvent.seq !== lastDrawSeqRef.current) {
      lastDrawSeqRef.current = activeView.lastDrawEvent.seq;
      unoSoundFx.cardDraw();
    }
    if (activeView.lastEffectBanner && activeView.lastEffectBanner !== lastBannerRef.current) {
      lastBannerRef.current = activeView.lastEffectBanner;
      const b = activeView.lastEffectBanner.toUpperCase();
      if (b.includes('MERCY ELIMINATION')) unoSoundFx.elimination();
      else if (b.includes('UNO!')) unoSoundFx.unoCall();
      else if (b.includes('STACK')) unoSoundFx.stackAlert();
      else if (b.includes('BLUFF CAUGHT')) unoSoundFx.challengeWin();
      else if (b.includes('CHALLENGE FAILED')) unoSoundFx.challengeFail();
      else if (b.includes('DISCARD ALL')) unoSoundFx.cardDiscard();
      else if (b.includes('WINS')) unoSoundFx.victory();
      else if (b.includes('DREW') || b.includes('PICKED')) unoSoundFx.cardDraw();
      else unoSoundFx.cardPlay();
    }
  }, [activeView]);

  // Transition offline finished state & report match score/XP once per matchId
  useEffect(() => {
    if (!activeView || activeView.turnPhase !== 'finished') return;
    if (screen === 'playing') {
      setScreen('game_over');
    }
    if (reportedFinishRef.current === activeView.matchId) return;
    reportedFinishRef.current = activeView.matchId;

    if (activeView.mode === 'offline') {
      persistOfflineState(null);
    }

    const me = activeView.players.find((p) => p.id === activeView.myPlayerId);
    const won = activeView.winnerId === activeView.myPlayerId;
    const durationSec = Math.max(
      1,
      Math.round(((activeView.finishedAt ?? Date.now()) - activeView.startedAt) / 1000),
    );
    const score =
      (won ? 500 : 120) +
      (me?.stats.cardsPlayed ?? 0) * 15 +
      (me?.stats.stacksHit ?? 0) * 35 +
      (me?.stats.unoCatches ?? 0) * 40;

    onScoreUpdate(score);
    onMatchFinish({
      score,
      durationSec,
      won,
      mode: activeView.mode === 'online' ? 'online-1v1' : 'single',
    });
  }, [activeView, onMatchFinish, onScoreUpdate, persistOfflineState, screen]);

  // === Offline AI Turn Driver ===
  useEffect(() => {
    if (screen !== 'playing' || pausedOffline || activeModeRef.current !== 'offline' || !offlineGame) {
      return;
    }
    if (offlineGame.turnPhase === 'finished') return;

    const actorId =
      offlineGame.turnPhase === 'wild_challenge'
        ? offlineGame.challenge?.challengerId
        : offlineGame.pendingActionPlayerId ?? offlineGame.players[offlineGame.currentPlayerIndex]?.id;
    const actor = offlineGame.players.find((p) => p.id === actorId);

    // Human turn timer / challenge timer check in offline mode
    if (!actor || !actor.isAi) {
      const deadline =
        offlineGame.turnPhase === 'wild_challenge'
          ? offlineGame.challenge?.deadlineAt ?? null
          : offlineGame.turnDeadlineAt;
      if (!deadline) return;

      const msLeft = Math.max(50, deadline - Date.now());
      const timer = setTimeout(() => {
        setOfflineGame((prev) => {
          if (!prev || prev.turnPhase === 'finished') return prev;
          const next: UnoGameState = structuredClone(prev);
          if (next.turnPhase === 'wild_challenge' && next.challenge) {
            resolveWildChallenge(next, next.challenge.challengerId, 'accept');
          } else if (next.turnPhase === 'choose_color' && next.pendingActionPlayerId) {
            chooseWildColor(next, next.pendingActionPlayerId, UNO_COLORS[0]);
          } else if (next.turnPhase === 'choose_swap' && next.pendingActionPlayerId) {
            const other = next.players.find(
              (p) => !p.eliminated && !p.finishedOut && p.id !== next.pendingActionPlayerId,
            );
            if (other) chooseSwapTarget(next, next.pendingActionPlayerId, other.id);
          } else if (next.turnPhase === 'drawn_playable' && next.pendingActionPlayerId) {
            if (next.mustPlayDrawnCard && next.drawnPlayableCardId) {
              playUnoCard(next, next.pendingActionPlayerId, next.drawnPlayableCardId, UNO_COLORS[0]);
            } else {
              passDrawnCard(next, next.pendingActionPlayerId);
            }
          } else if (
            (next.turnPhase === 'drawing_penalty' || next.turnPhase === 'drawing_roulette') &&
            next.pendingActionPlayerId
          ) {
            resolvePendingDrawsOnTimeout(next, next.pendingActionPlayerId);
          } else if (next.pendingActionPlayerId) {
            if (next.pendingDrawTotal > 0) {
              resolvePendingDrawsOnTimeout(next, next.pendingActionPlayerId);
            } else {
              drawCardAction(next, next.pendingActionPlayerId);
            }
          }
          persistOfflineState(next);
          return next;
        });
      }, msLeft);
      return () => clearTimeout(timer);
    }

    const isStepDraw =
      offlineGame.turnPhase === 'drawing_penalty' || offlineGame.turnPhase === 'drawing_roulette';

    const delay = isStepDraw
      ? 300
      : actor.aiDifficulty === 'easy'
        ? 500
        : actor.aiDifficulty === 'normal'
          ? 620
          : actor.aiDifficulty === 'hard'
            ? 720
            : 800;

    const timer = setTimeout(() => {
      setOfflineGame((prev) => {
        if (!prev || prev.turnPhase === 'finished') return prev;
        const next: UnoGameState = structuredClone(prev);
        const aiDifficulty = actor.aiDifficulty ?? offlineDifficulty;
        const aiView = sanitizeUnoStateForPlayer(next, actor.id);

        // AI opportunistically catches uncalled UNO before playing
        const catchTarget = pickUnoCatchTarget(aiView, actor.id, aiDifficulty);
        if (catchTarget) {
          catchUno(next, actor.id, catchTarget);
        }

        // AI calls UNO when down to 1-2 cards
        const refreshedView = sanitizeUnoStateForPlayer(next, actor.id);
        if (shouldAiCallUno(refreshedView, actor.id, aiDifficulty)) {
          callUno(next, actor.id);
        }

        const cmd = decideUnoAiAction(sanitizeUnoStateForPlayer(next, actor.id), aiDifficulty);
        if (!cmd) return prev;

        switch (cmd.type) {
          case 'play_card':
            playUnoCard(next, actor.id, cmd.cardId, cmd.chosenColor);
            break;
          case 'draw_card':
            drawCardAction(next, actor.id);
            break;
          case 'pass_drawn_card':
            passDrawnCard(next, actor.id);
            break;
          case 'choose_color':
            chooseWildColor(next, actor.id, cmd.color);
            break;
          case 'choose_swap':
            chooseSwapTarget(next, actor.id, cmd.targetPlayerId);
            break;
          case 'challenge':
            resolveWildChallenge(next, actor.id, cmd.decision);
            break;
        }

        persistOfflineState(next);
        return next;
      });
    }, delay);

    return () => clearTimeout(timer);
  }, [offlineDifficulty, offlineGame, pausedOffline, persistOfflineState, screen]);

  // === ARCADEHUB SDK Lifecycle Bridge ===
  useGameSdkBridge({
    metadata,
    status:
      screen === 'playing'
        ? pausedOffline
          ? 'PAUSED'
          : 'PLAYING'
        : screen === 'game_over'
          ? 'GAME_OVER'
          : 'IDLE',
    score: activeView ? (activeView.players.find((p) => p.id === activeView.myPlayerId)?.stats.cardsPlayed ?? 0) * 15 : 0,
    level: activeView?.turnNumber ?? 1,
    onStart: () => {
      if (savedOfflineMatch) {
        resumeSavedOffline();
      } else {
        setScreen('offline_setup');
      }
    },
    onPause: () => {
      if (activeModeRef.current === 'offline' && screen === 'playing') {
        setPausedOffline(true);
      }
    },
    onResume: () => setPausedOffline(false),
    onRegisterSdk,
  });

  // === Offline Actions ===
  const startOfflineMatch = () => {
    const clampedTotal = Math.max(2, Math.min(18, offlineTotalPlayers));
    const players = [
      { id: ownerId || 'human', name: username || 'You', isAi: false },
      ...Array.from({ length: clampedTotal - 1 }).map((_, idx) => ({
        id: `ai-${idx + 1}`,
        name: `${AI_NAMES[idx % AI_NAMES.length]} (AI)`,
        isAi: true,
        aiDifficulty: offlineDifficulty,
      })),
    ];

    const match = createUnoMatch({
      mode: 'offline',
      players,
      options: {
        ruleset: offlineRuleset,
        maxPlayers: clampedTotal,
        turnTimerSec: offlineTurnTimerSec,
        autoStart: false,
        expansionEnabled: offlineExpansion,
      },
    });
    activeModeRef.current = 'offline';
    reportedFinishRef.current = null;
    lastBannerRef.current = null;
    lastDrawSeqRef.current = 0;
    lastSwapSeqRef.current = 0;
    setPausedOffline(false);
    setOfflineGame(match);
    persistOfflineState(match);
    unoSoundFx.cardShuffle();
    setScreen('playing');
  };

  const resumeSavedOffline = () => {
    if (!savedOfflineMatch) return;
    activeModeRef.current = 'offline';
    reportedFinishRef.current = null;
    setPausedOffline(false);
    setOfflineGame(structuredClone(savedOfflineMatch));
    setScreen('playing');
  };

  const dispatchAction = (action: Record<string, unknown>) => {
    if (activeModeRef.current === 'online') {
      online.sendGameAction(action);
      return;
    }
    if (activeModeRef.current === 'lan') {
      lan.sendAction(action);
      return;
    }
    setOfflineGame((prev) => {
      if (!prev) return prev;
      const next: UnoGameState = structuredClone(prev);
      const myId = next.players[0].id;
      let res: { ok: boolean } = { ok: false };

      switch (action.type) {
        case 'play_card':
          res = playUnoCard(next, myId, String(action.cardId ?? ''), action.chosenColor as UnoColor | undefined);
          break;
        case 'draw_card':
          res = drawCardAction(next, myId);
          break;
        case 'pass_drawn_card':
          res = passDrawnCard(next, myId);
          break;
        case 'choose_color':
          res = chooseWildColor(next, myId, action.color as UnoColor);
          break;
        case 'choose_swap':
          res = chooseSwapTarget(next, myId, String(action.targetPlayerId ?? ''));
          break;
        case 'challenge_decision':
          res = resolveWildChallenge(next, myId, action.decision === 'challenge' ? 'challenge' : 'accept');
          break;
        case 'call_uno':
          res = callUno(next, myId);
          break;
        case 'catch_uno':
          res = catchUno(next, myId, String(action.targetPlayerId ?? ''));
          break;
      }

      if (!res.ok) return prev;
      persistOfflineState(next);
      return next;
    });
  };

  const updateAudio = (patch: Partial<UnoAudioSettings>) => {
    setAudioSettings(unoSoundFx.updateSettings(patch));
  };

  const toggleReducedMotion = () => {
    setReducedMotion((prev) => {
      const next = !prev;
      if (typeof window !== 'undefined') {
        try {
          window.localStorage.setItem(REDUCED_MOTION_KEY, String(next));
        } catch {
          // Ignore
        }
      }
      return next;
    });
  };

  const copyInviteText = async (code: string, includeLink: boolean) => {
    if (typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    url.searchParams.set('tab', 'online');
    url.searchParams.set('room', code);
    const payload = includeLink ? url.toString() : code;
    try {
      await navigator.clipboard.writeText(payload);
      setCopiedMsg(includeLink ? 'Invite link copied!' : 'Room code copied!');
      setTimeout(() => setCopiedMsg(null), 2200);
    } catch {
      setCopiedMsg(`Room Code: ${code}`);
    }
  };

  const returnToMenu = () => {
    if (activeModeRef.current === 'online' && online.room) {
      online.leaveRoom();
    }
    if (activeModeRef.current === 'lan' && lan.roomCode) {
      lan.leaveRoom();
    }
    setPausedOffline(false);
    setScreen('menu');
    if (searchParams.has('room') || searchParams.has('tab')) {
      setSearchParams({}, { replace: true });
    }
  };

  // ==================== RENDER ====================
  return (
    <div className="bg-[#F4F0E8] text-[#151515] font-sans w-full">
      {/* === SCREEN 1: MAIN MENU === */}
      {screen === 'menu' && (
        <div className="border-[3px] border-[#151515] bg-[#FFFFFF] p-3.5 sm:p-7 space-y-5" style={{ boxShadow: '6px 6px 0 #151515' }}>
          <div className="bg-[#FF4545] border-[3px] border-[#151515] p-4 sm:p-7 text-white flex flex-col md:flex-row md:items-center justify-between gap-4" style={{ boxShadow: '5px 5px 0 #151515' }}>
            <div>
              <div className="inline-block bg-[#FFE600] text-[#151515] border-2 border-[#151515] px-2.5 py-0.5 font-mono text-xs font-bold mb-2">
                BRUTAL EDITION · PRIVATE ONLINE & OFFLINE AI
              </div>
              <h2
                className="font-display font-black text-3xl sm:text-5xl tracking-tight text-[#FFE600]"
                style={{ textShadow: '3px 3px 0 #151515' }}
              >
                UNO NO MERCY
              </h2>
              <p className="mt-2 text-sm text-white/95 max-w-xl font-medium">
                Stack Draw +2/+4/+6/+10 penalties, trigger 7-Swaps &amp; 0-Passes, survive the 25-card Mercy Rule, and outlast up to 10 players in Private Rooms or Offline vs AI.
              </p>
            </div>
            <div className="flex flex-wrap gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setShowRulesModal(true)}
                className="nb-btn bg-[#FFFFFF] text-[#151515] px-4 py-2.5 text-xs font-black flex items-center gap-1.5"
              >
                <BookOpen className="w-4 h-4" /> Rules &amp; Cards
              </button>
              <button
                type="button"
                onClick={() => setShowSettingsModal(true)}
                className="nb-btn bg-[#FFE600] text-[#151515] px-4 py-2.5 text-xs font-black flex items-center gap-1.5"
              >
                <Settings className="w-4 h-4" /> Settings &amp; Audio
              </button>
            </div>
          </div>

          {savedOfflineMatch && (
            <div className="bg-[#70E000] border-[3px] border-[#151515] p-4 flex flex-wrap items-center justify-between gap-3" style={{ boxShadow: '4px 4px 0 #151515' }}>
              <div>
                <div className="font-display font-black text-base">UNFINISHED OFFLINE MATCH FOUND</div>
                <div className="font-mono text-xs">
                  Turn #{savedOfflineMatch.turnNumber} ·{' '}
                  {savedOfflineMatch.players.filter((p) => !p.eliminated && !p.finishedOut).length}/
                  {savedOfflineMatch.players.length} players remaining
                </div>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={resumeSavedOffline}
                  className="nb-btn bg-[#FFE600] px-4 py-2 text-xs font-black flex items-center gap-1.5"
                >
                  <Play className="w-4 h-4 fill-current" /> Resume Offline Match
                </button>
                <button
                  type="button"
                  onClick={() => persistOfflineState(null)}
                  className="nb-btn bg-[#FFFFFF] px-3 py-2 text-xs font-bold flex items-center gap-1"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Discard
                </button>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {/* Online Private Room Card */}
            <div className="border-[3px] border-[#151515] bg-[#4169FF] text-white p-5 flex flex-col justify-between gap-4" style={{ boxShadow: '5px 5px 0 #151515' }}>
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="bg-[#151515] text-[#FFE600] px-2.5 py-0.5 font-mono text-[11px] font-bold">
                    2–10 PLAYERS · INTERNET
                  </span>
                  <Globe className="w-6 h-6" />
                </div>
                <h3 className="font-display font-black text-2xl">Online Private Room</h3>
                <p className="text-xs text-white/90 leading-relaxed">
                  Create an invite-only cloud room with optional password, host controls, voice chat, and Official or Custom Challenge rules.
                </p>
              </div>
              {isBrowserOnline ? (
                <button
                  type="button"
                  onClick={() => setScreen('online_lobby')}
                  className="nb-btn bg-[#FFE600] text-[#151515] w-full py-3 text-sm font-black flex items-center justify-center gap-2"
                >
                  <KeyRound className="w-4 h-4" /> Open Online Lobby
                </button>
              ) : (
                <div className="bg-[#151515] text-[#FFE600] px-3 py-2.5 font-mono text-xs font-bold flex items-center gap-2">
                  <WifiOff className="w-4 h-4 shrink-0" /> Internet required for Cloud Rooms (use LAN!).
                </div>
              )}
            </div>

            {/* Local Wi-Fi / Hotspot LAN Card */}
            <div className="border-[3px] border-[#151515] bg-[#70E000] text-[#151515] p-5 flex flex-col justify-between gap-4" style={{ boxShadow: '5px 5px 0 #151515' }}>
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="bg-[#151515] text-[#70E000] px-2.5 py-0.5 font-mono text-[11px] font-bold">
                    WI-FI / HOTSPOT · NO INTERNET
                  </span>
                  <Wifi className="w-6 h-6" />
                </div>
                <h3 className="font-display font-black text-2xl">Local LAN Multiplayer</h3>
                <p className="text-xs text-[#151515]/90 leading-relaxed">
                  Play 2–10 players directly over Mobile Hotspot QR P2P or Local Wi-Fi with friends nearby — works completely without mobile data!
                </p>
              </div>
              <button
                type="button"
                onClick={() => setScreen('lan_lobby')}
                className="nb-btn bg-[#FFFFFF] text-[#151515] w-full py-3 text-sm font-black flex items-center justify-center gap-2"
              >
                <Wifi className="w-4 h-4" /> Open LAN / Hotspot Lobby
              </button>
            </div>

            {/* Offline Single Player vs AI Card */}
            <div className="border-[3px] border-[#151515] bg-[#FFE600] text-[#151515] p-5 flex flex-col justify-between gap-4" style={{ boxShadow: '5px 5px 0 #151515' }}>
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="bg-[#151515] text-white px-2.5 py-0.5 font-mono text-[11px] font-bold">
                    1 HUMAN + AI · OFFLINE
                  </span>
                  <Bot className="w-6 h-6" />
                </div>
                <h3 className="font-display font-black text-2xl">Offline vs AI</h3>
                <p className="text-xs text-[#151515]/90 leading-relaxed">
                  Play solo anytime with zero connection! Choose up to 18 total players, 4 AI tiers (Easy to Expert), and automatic local save &amp; resume.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setScreen('offline_setup')}
                className="nb-btn bg-[#FFFFFF] text-[#151515] w-full py-3 text-sm font-black flex items-center justify-center gap-2"
              >
                <Play className="w-4 h-4 fill-current" /> Configure Offline Match
              </button>
            </div>
          </div>

          <div className="border-2 border-[#151515] bg-[#F4F0E8] px-4 py-2.5 font-mono text-[11px] text-neutral-700">
            <strong>Rulebook Note:</strong> Official physical Mattel UNO Show &apos;Em No Mercy supports 2–6 players. Supporting up to 10 online players is a custom digital adaptation of the ruleset.
          </div>
        </div>
      )}

      {/* === SCREEN 2: ONLINE PRIVATE ROOM LOBBY === */}
      {screen === 'online_lobby' && (
        <div className="border-[3px] border-[#151515] bg-[#FFFFFF] p-3.5 sm:p-7 space-y-4 sm:space-y-5" style={{ boxShadow: '6px 6px 0 #151515' }}>
          <div className="flex flex-wrap items-center justify-between gap-3 border-b-[3px] border-[#151515] pb-4">
            <div>
              <h2 className="font-display font-black text-2xl">Private Multiplayer Lobby</h2>
              <p className="font-mono text-xs text-neutral-600 mt-0.5">
                Invite-only private rooms (2–10 players) · No public rooms or random matchmaking
              </p>
            </div>
            <button
              type="button"
              onClick={returnToMenu}
              className="nb-btn bg-[#F4F0E8] px-3 py-2 text-xs font-bold"
            >
              Back to Menu
            </button>
          </div>

          {(online.error || online.kickedReason) && (
            <div className="border-2 border-[#151515] bg-[#FF4545] text-white px-4 py-3 text-xs font-bold flex items-center justify-between gap-2">
              <span>{online.kickedReason ?? online.error}</span>
              <button type="button" onClick={online.clearError} className="underline">
                Dismiss
              </button>
            </div>
          )}

          {!online.room ? (
            <div className="space-y-5">
              <div className="grid grid-cols-2 gap-2 max-w-sm">
                <button
                  type="button"
                  onClick={() => setLobbySubTab('create')}
                  className={`nb-btn py-2.5 text-xs font-black ${
                    lobbySubTab === 'create' ? 'bg-[#FFE600]' : 'bg-[#F4F0E8]'
                  }`}
                >
                  Create Private Room
                </button>
                <button
                  type="button"
                  onClick={() => setLobbySubTab('join')}
                  className={`nb-btn py-2.5 text-xs font-black ${
                    lobbySubTab === 'join' ? 'bg-[#4169FF] text-white' : 'bg-[#F4F0E8]'
                  }`}
                >
                  Join With Code
                </button>
              </div>

              {lobbySubTab === 'create' ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-[#F4F0E8] border-2 border-[#151515] p-4">
                  <div className="space-y-3">
                    <div>
                      <label className="block font-mono text-xs font-bold mb-1">RULESET</label>
                      <select
                        value={createOptions.ruleset}
                        onChange={(e) =>
                          setCreateOptions((o) => ({ ...o, ruleset: e.target.value as UnoRuleset }))
                        }
                        className="w-full border-2 border-[#151515] bg-[#FFFFFF] px-3 py-2 text-sm font-bold"
                      >
                        <option value="official">Official UNO No Mercy</option>
                        <option value="custom_challenge">Custom Challenge Rules (Wild Reverse +4 Bluff)</option>
                      </select>
                    </div>
                    <div>
                      <label className="block font-mono text-xs font-bold mb-1">
                        MAX PLAYERS (2–10): {createOptions.maxPlayers}
                      </label>
                      <input
                        type="range"
                        min={2}
                        max={10}
                        value={createOptions.maxPlayers}
                        onChange={(e) =>
                          setCreateOptions((o) => ({ ...o, maxPlayers: Number(e.target.value) }))
                        }
                        className="w-full accent-[#151515]"
                      />
                    </div>
                    <div>
                      <label className="block font-mono text-xs font-bold mb-1">TURN TIMER</label>
                      <select
                        value={createOptions.turnTimerSec}
                        onChange={(e) =>
                          setCreateOptions((o) => ({ ...o, turnTimerSec: Number(e.target.value) }))
                        }
                        className="w-full border-2 border-[#151515] bg-[#FFFFFF] px-3 py-2 text-sm font-bold"
                      >
                        <option value={0}>No Turn Timer</option>
                        <option value={15}>15 seconds</option>
                        <option value={25}>25 seconds (Standard)</option>
                        <option value={35}>35 seconds</option>
                        <option value={45}>45 seconds</option>
                      </select>
                    </div>
                  </div>

                  <div className="space-y-3 flex flex-col justify-between">
                    <div className="space-y-3">
                      <div>
                        <label className="block font-mono text-xs font-bold mb-1">
                          OPTIONAL ROOM PASSWORD
                        </label>
                        <input
                          type="password"
                          value={createPassword}
                          onChange={(e) => setCreatePassword(e.target.value)}
                          placeholder="Leave blank for code-only access"
                          maxLength={32}
                          className="w-full border-2 border-[#151515] bg-[#FFFFFF] px-3 py-2 text-sm"
                        />
                      </div>

                      <label className="flex items-center gap-2 text-xs font-bold cursor-pointer">
                        <input
                          type="checkbox"
                          checked={createOptions.autoStart}
                          onChange={(e) =>
                            setCreateOptions((o) => ({ ...o, autoStart: e.target.checked }))
                          }
                          className="w-4 h-4 accent-[#151515]"
                        />
                        Auto-start match when all players (2+) are ready
                      </label>

                      <label className="flex items-center gap-2 text-xs font-bold cursor-pointer">
                        <input
                          type="checkbox"
                          checked={createOptions.expansionEnabled}
                          onChange={(e) =>
                            setCreateOptions((o) => ({ ...o, expansionEnabled: e.target.checked }))
                          }
                          className="w-4 h-4 accent-[#151515]"
                        />
                        Include Optional Expansion Cards (Off by default)
                      </label>
                    </div>

                    <button
                      type="button"
                      disabled={online.connecting}
                      onClick={() => online.createRoom(createPassword, createOptions)}
                      className="nb-btn bg-[#FFE600] w-full py-3 text-sm font-black"
                    >
                      {online.connecting ? 'Creating Room...' : 'Create Private UNO Room'}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="max-w-md bg-[#F4F0E8] border-2 border-[#151515] p-4 space-y-3">
                  <div>
                    <label className="block font-mono text-xs font-bold mb-1">ROOM CODE</label>
                    <input
                      type="text"
                      value={joinCodeInput}
                      onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                      placeholder="e.g. X7K9P2"
                      maxLength={8}
                      className="w-full border-2 border-[#151515] bg-[#FFFFFF] px-3 py-2.5 font-mono text-lg font-bold tracking-widest uppercase"
                    />
                  </div>
                  <div>
                    <label className="block font-mono text-xs font-bold mb-1">
                      PASSWORD (IF REQUIRED)
                    </label>
                    <input
                      type="password"
                      value={joinPasswordInput}
                      onChange={(e) => setJoinPasswordInput(e.target.value)}
                      placeholder="Optional room password"
                      maxLength={32}
                      className="w-full border-2 border-[#151515] bg-[#FFFFFF] px-3 py-2 text-sm"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={online.connecting || joinCodeInput.trim().length < 4}
                    onClick={() => online.joinRoom(joinCodeInput, joinPasswordInput)}
                    className="nb-btn bg-[#4169FF] text-white w-full py-3 text-sm font-black"
                  >
                    {online.connecting ? 'Joining...' : 'Join Private Room'}
                  </button>
                </div>
              )}
            </div>
          ) : (
            /* === ACTIVE WAITING ROOM === */
            (() => {
              const room = online.room;
              const isHost = room.hostId === ownerId;
              const me = room.players.find((p) => p.id === ownerId);
              const readyCount = room.players.filter((p) => p.ready).length;
              const canHostStart = isHost && room.players.length >= 2 && readyCount >= 2;

              return (
                <div className="space-y-5">
                  <div className="bg-[#FFE600] border-[3px] border-[#151515] p-4 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="font-mono text-xs font-bold flex items-center gap-1.5">
                        PRIVATE ROOM CODE
                        {room.hasPassword && (
                          <span className="bg-[#151515] text-white px-1.5 py-0.5 text-[10px] inline-flex items-center gap-1">
                            <Lock className="w-3 h-3" /> LOCKED
                          </span>
                        )}
                      </div>
                      <div className="font-mono font-black text-3xl tracking-widest mt-0.5">
                        {room.code}
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => copyInviteText(room.code, false)}
                        className="nb-btn bg-[#FFFFFF] px-3 py-2 text-xs font-bold flex items-center gap-1.5"
                      >
                        <Copy className="w-3.5 h-3.5" /> Copy Code
                      </button>
                      <button
                        type="button"
                        onClick={() => copyInviteText(room.code, true)}
                        className="nb-btn bg-[#70E000] px-3 py-2 text-xs font-black flex items-center gap-1.5"
                      >
                        <Share2 className="w-3.5 h-3.5" /> Share Invite Link
                      </button>
                      <button
                        type="button"
                        onClick={online.leaveRoom}
                        className="nb-btn bg-[#FF4545] text-white px-3 py-2 text-xs font-bold"
                      >
                        Leave Room
                      </button>
                    </div>
                  </div>

                  {copiedMsg && (
                    <div className="border-2 border-[#151515] bg-[#70E000] px-3 py-1.5 font-mono text-xs font-bold">
                      {copiedMsg}
                    </div>
                  )}

                  <VoiceChatBar
                    compact
                    joined={online.voice.joined}
                    joining={online.voice.joining}
                    micMuted={online.voice.micMuted}
                    deafened={online.voice.deafened}
                    isSpeaking={online.voice.isSpeaking}
                    error={online.voice.error}
                    voicePeers={online.voice.voicePeers}
                    remoteStreams={online.voice.remoteStreams}
                    myPlayerId={ownerId}
                    onJoin={online.voice.joinVoice}
                    onLeave={online.voice.leaveVoice}
                    onToggleMute={online.voice.toggleMicMute}
                    onToggleDeafen={online.voice.toggleDeafen}
                    onClearError={online.voice.clearError}
                  />

                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                    {/* Player Roster */}
                    <div className="lg:col-span-7 border-2 border-[#151515] bg-[#F4F0E8] p-4 space-y-3">
                      <div className="flex items-center justify-between">
                        <h3 className="font-display font-black text-lg flex items-center gap-2">
                          <Users className="w-5 h-5" /> Players ({room.players.length}/{room.options.maxPlayers})
                        </h3>
                        <span className="font-mono text-xs font-bold">
                          {readyCount} Ready (min 2 to start)
                        </span>
                      </div>

                      <div className="space-y-2">
                        {room.players.map((p) => (
                          <div
                            key={p.id}
                            className="bg-[#FFFFFF] border-2 border-[#151515] px-3 py-2 flex items-center justify-between gap-2"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              {p.isHost && <Crown className="w-4 h-4 text-[#FF4545] shrink-0" />}
                              <span className="font-bold text-sm truncate">
                                {p.name} {p.id === ownerId ? '(You)' : ''}
                              </span>
                              {!p.connected && (
                                <span className="font-mono text-[10px] text-[#FF4545] font-bold">
                                  RECONNECTING
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <span
                                className={`border-2 border-[#151515] px-2 py-0.5 font-mono text-[11px] font-bold ${
                                  p.ready ? 'bg-[#70E000]' : 'bg-neutral-200'
                                }`}
                              >
                                {p.ready ? 'READY' : 'WAITING'}
                              </span>
                              {isHost && p.id !== ownerId && (
                                <button
                                  type="button"
                                  onClick={() => online.kickPlayer(p.id)}
                                  className="nb-btn bg-[#FF4545] text-white p-1.5"
                                  title={`Remove ${p.name}`}
                                >
                                  <UserMinus className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Host Controls / Room Settings */}
                    <div className="lg:col-span-5 border-2 border-[#151515] bg-[#FFFFFF] p-4 flex flex-col justify-between gap-4">
                      <div className="space-y-3">
                        <h3 className="font-display font-black text-lg flex items-center gap-2">
                          <Sliders className="w-5 h-5" /> Room Rules &amp; Controls
                        </h3>
                        <div>
                          <label className="block font-mono text-[11px] font-bold mb-1">RULESET</label>
                          <select
                            disabled={!isHost}
                            value={room.options.ruleset}
                            onChange={(e) =>
                              online.updateOptions({ ruleset: e.target.value as UnoRuleset })
                            }
                            className="w-full border-2 border-[#151515] bg-[#F4F0E8] px-3 py-1.5 text-xs font-bold disabled:opacity-70"
                          >
                            <option value="official">Official UNO No Mercy</option>
                            <option value="custom_challenge">Custom Challenge Rules (Wild +4 Bluff)</option>
                          </select>
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="block font-mono text-[11px] font-bold mb-1">
                              PLAYER LIMIT
                            </label>
                            <select
                              disabled={!isHost}
                              value={room.options.maxPlayers}
                              onChange={(e) =>
                                online.updateOptions({ maxPlayers: Number(e.target.value) })
                              }
                              className="w-full border-2 border-[#151515] bg-[#F4F0E8] px-2 py-1.5 text-xs font-bold disabled:opacity-70"
                            >
                              {[2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
                                <option key={n} value={n} disabled={n < room.players.length}>
                                  {n} Players
                                </option>
                              ))}
                            </select>
                          </div>

                          <div>
                            <label className="block font-mono text-[11px] font-bold mb-1">
                              TURN TIMER
                            </label>
                            <select
                              disabled={!isHost}
                              value={room.options.turnTimerSec}
                              onChange={(e) =>
                                online.updateOptions({ turnTimerSec: Number(e.target.value) })
                              }
                              className="w-full border-2 border-[#151515] bg-[#F4F0E8] px-2 py-1.5 text-xs font-bold disabled:opacity-70"
                            >
                              <option value={0}>Off</option>
                              <option value={15}>15s</option>
                              <option value={25}>25s</option>
                              <option value={35}>35s</option>
                              <option value={45}>45s</option>
                            </select>
                          </div>
                        </div>

                        <label className="flex items-center gap-2 text-xs font-bold">
                          <input
                            type="checkbox"
                            disabled={!isHost}
                            checked={room.options.autoStart}
                            onChange={(e) => online.updateOptions({ autoStart: e.target.checked })}
                            className="w-4 h-4 accent-[#151515]"
                          />
                          Auto-start when all ready
                        </label>

                        <label className="flex items-center gap-2 text-xs font-bold">
                          <input
                            type="checkbox"
                            disabled={!isHost}
                            checked={room.options.expansionEnabled}
                            onChange={(e) =>
                              online.updateOptions({ expansionEnabled: e.target.checked })
                            }
                            className="w-4 h-4 accent-[#151515]"
                          />
                          Expansion Deck (Off by default)
                        </label>
                      </div>

                      <div className="space-y-2">
                        <button
                          type="button"
                          onClick={online.toggleReady}
                          className={`nb-btn w-full py-2.5 text-xs font-black flex items-center justify-center gap-1.5 ${
                            me?.ready ? 'bg-[#70E000]' : 'bg-[#FFE600]'
                          }`}
                        >
                          <CheckCircle2 className="w-4 h-4" />
                          {me?.ready ? 'Ready! (Click to Unready)' : 'Mark Yourself Ready'}
                        </button>

                        {isHost && (
                          <button
                            type="button"
                            disabled={!canHostStart}
                            onClick={online.startMatch}
                            className={`nb-btn w-full py-3 text-sm font-black ${
                              canHostStart
                                ? 'bg-[#4169FF] text-white'
                                : 'bg-neutral-200 text-neutral-500 cursor-not-allowed'
                            }`}
                          >
                            {canHostStart
                              ? `Start Match (${room.players.length} Players)`
                              : 'Need at least 2 Ready Players'}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })()
          )}
        </div>
      )}

      {/* === SCREEN 2B: LOCAL WI-FI / HOTSPOT LAN LOBBY === */}
      {screen === 'lan_lobby' && (
        <LanLobbyPanel
          lan={lan}
          myPlayerId={ownerId}
          fixedGameId="uno-no-mercy"
          onBack={returnToMenu}
        />
      )}

      {/* === SCREEN 3: OFFLINE SINGLE PLAYER VS AI SETUP === */}
      {screen === 'offline_setup' && (
        <div className="border-[3px] border-[#151515] bg-[#FFFFFF] p-3.5 sm:p-7 space-y-5" style={{ boxShadow: '6px 6px 0 #151515' }}>
          <div className="flex flex-wrap items-center justify-between gap-3 border-b-[3px] border-[#151515] pb-4">
            <div>
              <h2 className="font-display font-black text-2xl">Offline Single Player vs AI</h2>
              <p className="font-mono text-xs text-neutral-600 mt-0.5">
                100% local &amp; offline · Configurable AI count (1 Human + {offlineTotalPlayers - 1} AI) · Auto-saved locally
              </p>
            </div>
            <button
              type="button"
              onClick={() => setScreen('menu')}
              className="nb-btn bg-[#F4F0E8] px-3 py-2 text-xs font-bold"
            >
              Back to Menu
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-4 bg-[#F4F0E8] border-2 border-[#151515] p-4">
              <div>
                <div className="flex items-center justify-between font-mono text-xs font-bold mb-1">
                  <span>TOTAL PARTICIPANTS</span>
                  <span className="bg-[#FFE600] border border-[#151515] px-2 py-0.5">
                    {offlineTotalPlayers} Players (1 You + {offlineTotalPlayers - 1} AI)
                  </span>
                </div>
                <input
                  type="range"
                  min={2}
                  max={18}
                  value={offlineTotalPlayers}
                  onChange={(e) => setOfflineTotalPlayers(Number(e.target.value))}
                  className="w-full accent-[#151515]"
                />
                <div className="flex justify-between font-mono text-[10px] text-neutral-600 mt-1">
                  <span>2 (1v1 Duel)</span>
                  <span>6 (Official Table)</span>
                  <span>10+</span>
                  <span>18 (Chaos)</span>
                </div>
              </div>

              <div>
                <label className="block font-mono text-xs font-bold mb-1.5">AI DIFFICULTY</label>
                <div className="grid grid-cols-2 gap-2">
                  {(['easy', 'normal', 'hard', 'expert'] as UnoAiDifficulty[]).map((tier) => (
                    <button
                      key={tier}
                      type="button"
                      onClick={() => setOfflineDifficulty(tier)}
                      className={`nb-btn py-2 px-3 text-left text-xs font-bold ${
                        offlineDifficulty === tier ? 'bg-[#FFE600]' : 'bg-[#FFFFFF]'
                      }`}
                    >
                      <div className="font-display font-black uppercase">{tier}</div>
                      <div className="font-mono text-[10px] text-neutral-600">
                        {tier === 'easy'
                          ? 'Random legal plays'
                          : tier === 'normal'
                            ? 'Color & penalty smart'
                            : tier === 'hard'
                              ? 'Card counts & stacking'
                              : 'Mercy kills & bluffs'}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="space-y-4 bg-[#F4F0E8] border-2 border-[#151515] p-4 flex flex-col justify-between">
              <div className="space-y-4">
                <div>
                  <label className="block font-mono text-xs font-bold mb-1.5">RULESET</label>
                  <select
                    value={offlineRuleset}
                    onChange={(e) => setOfflineRuleset(e.target.value as UnoRuleset)}
                    className="w-full border-2 border-[#151515] bg-[#FFFFFF] px-3 py-2 text-sm font-bold"
                  >
                    <option value="official">Official UNO Show &apos;Em No Mercy</option>
                    <option value="custom_challenge">Custom Challenge Rules (Wild Reverse +4 Bluff)</option>
                  </select>
                </div>

                <div>
                  <label className="block font-mono text-xs font-bold mb-1.5">TURN TIMER</label>
                  <select
                    value={offlineTurnTimerSec}
                    onChange={(e) => setOfflineTurnTimerSec(Number(e.target.value))}
                    className="w-full border-2 border-[#151515] bg-[#FFFFFF] px-3 py-2 text-sm font-bold"
                  >
                    <option value={0}>No Timer (Relaxed)</option>
                    <option value={15}>15 seconds</option>
                    <option value={25}>25 seconds</option>
                    <option value={35}>35 seconds</option>
                  </select>
                </div>

                <label className="flex items-center gap-2 text-xs font-bold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={offlineExpansion}
                    onChange={(e) => setOfflineExpansion(e.target.checked)}
                    className="w-4 h-4 accent-[#151515]"
                  />
                  Enable Optional Expansion Cards (Off by default — pure 168-card core)
                </label>
              </div>

              <button
                type="button"
                onClick={startOfflineMatch}
                className="nb-btn bg-[#70E000] w-full py-3.5 text-base font-black flex items-center justify-center gap-2"
              >
                <Play className="w-5 h-5 fill-current" /> Deal Cards &amp; Start Match
              </button>
            </div>
          </div>
        </div>
      )}

      {/* === SCREEN 4: ACTIVE GAMEPLAY === */}
      {screen === 'playing' && activeView && (
        <div className="relative">
          <UnoTableView
            view={activeView}
            reducedMotion={reducedMotion}
            muted={audioSettings.muted || !globalSoundEnabled}
            voiceProps={
              activeModeRef.current === 'online'
                ? {
                    joined: online.voice.joined,
                    joining: online.voice.joining,
                    micMuted: online.voice.micMuted,
                    deafened: online.voice.deafened,
                    isSpeaking: online.voice.isSpeaking,
                    error: online.voice.error,
                    voicePeers: online.voice.voicePeers,
                    remoteStreams: online.voice.remoteStreams,
                    onJoin: online.voice.joinVoice,
                    onLeave: online.voice.leaveVoice,
                    onToggleMute: online.voice.toggleMicMute,
                    onToggleDeafen: online.voice.toggleDeafen,
                    onClearError: online.voice.clearError,
                  }
                : undefined
            }
            onToggleMute={() => updateAudio({ muted: !audioSettings.muted })}
            onOpenSettings={() => setShowSettingsModal(true)}
            onOpenRules={() => setShowRulesModal(true)}
            onPauseOrLeave={() => {
              if (activeModeRef.current === 'offline') {
                setPausedOffline(true);
              } else {
                setShowSettingsModal(true);
              }
            }}
            onPlayCard={(cardId) => dispatchAction({ type: 'play_card', cardId })}
            onDrawCard={() => dispatchAction({ type: 'draw_card' })}
            onPassDrawnCard={() => dispatchAction({ type: 'pass_drawn_card' })}
            onChooseColor={(color) => dispatchAction({ type: 'choose_color', color })}
            onChooseSwapTarget={(targetPlayerId) =>
              dispatchAction({ type: 'choose_swap', targetPlayerId })
            }
            onChallengeDecision={(decision) =>
              dispatchAction({ type: 'challenge_decision', decision })
            }
            onCallUno={() => dispatchAction({ type: 'call_uno' })}
            onCatchUno={(targetPlayerId) =>
              dispatchAction({ type: 'catch_uno', targetPlayerId })
            }
          />

          {pausedOffline && (
            <div className="fixed inset-0 z-50 bg-[#151515]/70 flex items-center justify-center p-4">
              <div className="bg-[#FFFFFF] border-[3px] border-[#151515] p-6 max-w-sm w-full space-y-4" style={{ boxShadow: '8px 8px 0 #FFE600' }}>
                <h3 className="font-display font-black text-2xl">MATCH PAUSED</h3>
                <p className="text-xs text-neutral-700 font-medium">
                  Your offline progress is saved locally. Resume now or return to the menu anytime.
                </p>
                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={() => setPausedOffline(false)}
                    className="nb-btn bg-[#70E000] w-full py-2.5 text-sm font-black"
                  >
                    Resume Match
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPausedOffline(false);
                      setShowSettingsModal(true);
                    }}
                    className="nb-btn bg-[#F4F0E8] w-full py-2.5 text-xs font-bold"
                  >
                    Audio &amp; Motion Settings
                  </button>
                  <button
                    type="button"
                    onClick={returnToMenu}
                    className="nb-btn bg-[#FFE600] w-full py-2.5 text-xs font-bold"
                  >
                    Save &amp; Return to Menu
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* === SCREEN 5: GAME OVER === */}
      {screen === 'game_over' && activeView && (
        <div className="border-[3px] border-[#151515] bg-[#FFFFFF] p-3.5 sm:p-8 space-y-5" style={{ boxShadow: '6px 6px 0 #151515' }}>
          {(() => {
            const winner = activeView.players.find((p) => p.id === activeView.winnerId);
            const iWon = activeView.winnerId === activeView.myPlayerId;
            const sortedStandings = [...activeView.players].sort(
              (a, b) => (a.rank ?? 99) - (b.rank ?? 99),
            );
            const isOnlineHost =
              activeModeRef.current === 'online' && online.room?.hostId === ownerId;
            const isLanHost =
              activeModeRef.current === 'lan' && lan.isHost;

            return (
              <>
                <div
                  className={`border-[3px] border-[#151515] p-4 sm:p-6 text-center space-y-2 ${
                    iWon ? 'bg-[#70E000]' : 'bg-[#FFE600]'
                  }`}
                  style={{ boxShadow: '5px 5px 0 #151515' }}
                >
                  <Trophy className="w-9 h-9 sm:w-10 sm:h-10 mx-auto" />
                  <h2 className="font-display font-black text-2xl sm:text-4xl">
                    {iWon ? 'VICTORY — NO MERCY!' : `${winner?.name ?? 'Winner'} WINS!`}
                  </h2>
                  <p className="font-mono text-[11px] sm:text-xs font-bold uppercase">
                    {activeView.winReason === 'last_standing'
                      ? 'Won by Last Player Standing (All rivals hit 25+ Mercy Rule)'
                      : activeView.winReason === 'forfeit'
                        ? 'Won after opponent forfeit'
                        : 'Won by emptying entire hand'}
                    {' · '}
                    {activeView.turnNumber} Turns
                  </p>
                </div>

                {activeModeRef.current === 'online' && online.room && (
                  <VoiceChatBar
                    compact
                    joined={online.voice.joined}
                    joining={online.voice.joining}
                    micMuted={online.voice.micMuted}
                    deafened={online.voice.deafened}
                    isSpeaking={online.voice.isSpeaking}
                    error={online.voice.error}
                    voicePeers={online.voice.voicePeers}
                    remoteStreams={online.voice.remoteStreams}
                    myPlayerId={ownerId}
                    onJoin={online.voice.joinVoice}
                    onLeave={online.voice.leaveVoice}
                    onToggleMute={online.voice.toggleMicMute}
                    onToggleDeafen={online.voice.toggleDeafen}
                    onClearError={online.voice.clearError}
                  />
                )}

                {/* Mobile compact standings cards */}
                <div className="sm:hidden space-y-2">
                  {sortedStandings.map((p) => (
                    <div
                      key={p.id}
                      className={`border-2 border-[#151515] p-2.5 flex items-center justify-between gap-2 text-xs ${
                        p.id === activeView.myPlayerId ? 'bg-[#FFE600]/40 font-bold' : 'bg-[#FFFFFF]'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="font-display font-black">
                          #{p.rank ?? '-'} {p.name}
                        </div>
                        <div className="font-mono text-[10px] text-neutral-600 mt-0.5">
                          Played {p.stats.cardsPlayed} · Drawn {p.stats.cardsDrawn} · Stacks {p.stats.stacksHit}
                        </div>
                      </div>
                      <span
                        className={`px-2 py-0.5 font-mono text-[10px] font-bold border border-[#151515] shrink-0 ${
                          p.id === activeView.winnerId
                            ? 'bg-[#70E000]'
                            : p.finishedOut
                              ? 'bg-[#B7F7A8]'
                              : p.eliminated
                                ? 'bg-[#FF4545] text-white'
                                : 'bg-[#F4F0E8]'
                        }`}
                      >
                        {p.id === activeView.winnerId
                          ? 'WINNER'
                          : p.finishedOut
                            ? `FINISHED #${p.rank ?? '-'}`
                            : p.eliminated
                              ? 'MERCY OUT'
                              : `${p.cardCount} LEFT`}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="hidden sm:block overflow-x-auto border-2 border-[#151515]">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-[#151515] text-white font-mono">
                        <th className="p-2.5">Rank</th>
                        <th className="p-2.5">Player</th>
                        <th className="p-2.5">Status</th>
                        <th className="p-2.5 text-right">Played</th>
                        <th className="p-2.5 text-right">Drawn</th>
                        <th className="p-2.5 text-right">Stacks</th>
                        <th className="p-2.5 text-right">UNO Catches</th>
                      </tr>
                    </thead>
                    <tbody>
                      {sortedStandings.map((p) => (
                        <tr
                          key={p.id}
                          className={`border-t-2 border-[#151515] ${
                            p.id === activeView.myPlayerId ? 'bg-[#FFE600]/40 font-bold' : 'bg-[#FFFFFF]'
                          }`}
                        >
                          <td className="p-2.5 font-display font-black">#{p.rank ?? '-'}</td>
                          <td className="p-2.5">{p.name}</td>
                          <td className="p-2.5 font-mono">
                            {p.id === activeView.winnerId ? (
                              <span className="bg-[#70E000] border border-[#151515] px-1.5 py-0.5 font-bold">
                                WINNER
                              </span>
                            ) : p.finishedOut ? (
                              <span className="bg-[#B7F7A8] border border-[#151515] px-1.5 py-0.5 font-bold">
                                FINISHED #{p.rank ?? '-'}
                              </span>
                            ) : p.eliminated ? (
                              <span className="bg-[#FF4545] text-white px-1.5 py-0.5 font-bold">
                                MERCY OUT ({p.stats.peakHandSize} peak)
                              </span>
                            ) : (
                              <span>{p.cardCount} cards left</span>
                            )}
                          </td>
                          <td className="p-2.5 text-right tabular-nums">{p.stats.cardsPlayed}</td>
                          <td className="p-2.5 text-right tabular-nums">{p.stats.cardsDrawn}</td>
                          <td className="p-2.5 text-right tabular-nums">{p.stats.stacksHit}</td>
                          <td className="p-2.5 text-right tabular-nums">{p.stats.unoCatches}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="flex flex-wrap gap-3">
                  {activeModeRef.current === 'offline' ? (
                    <button
                      type="button"
                      onClick={startOfflineMatch}
                      className="nb-btn bg-[#70E000] px-6 py-3 text-sm font-black flex items-center gap-2"
                    >
                      <RotateCcw className="w-4 h-4" /> Play Again
                    </button>
                  ) : isOnlineHost ? (
                    <button
                      type="button"
                      onClick={online.playAgain}
                      className="nb-btn bg-[#70E000] px-6 py-3 text-sm font-black flex items-center gap-2"
                    >
                      <RotateCcw className="w-4 h-4" /> Back to Lobby (Play Again)
                    </button>
                  ) : isLanHost ? (
                    <button
                      type="button"
                      onClick={lan.playAgain}
                      className="nb-btn bg-[#70E000] px-6 py-3 text-sm font-black flex items-center gap-2"
                    >
                      <RotateCcw className="w-4 h-4" /> Back to LAN Lobby (Play Again)
                    </button>
                  ) : (
                    <span className="border-2 border-[#151515] bg-[#F4F0E8] px-4 py-3 font-mono text-xs font-bold">
                      Waiting for host to return room to lobby...
                    </span>
                  )}

                  <button
                    type="button"
                    onClick={returnToMenu}
                    className="nb-btn bg-[#FFFFFF] px-6 py-3 text-sm font-bold"
                  >
                    Return to Main Menu
                  </button>
                </div>
              </>
            );
          })()}
        </div>
      )}

      {/* === MODAL: RULES & CARD EFFECTS === */}
      {showRulesModal && (
        <div className="fixed inset-0 z-50 bg-[#151515]/75 flex items-center justify-center p-4">
          <div className="bg-[#FFFFFF] border-[3px] border-[#151515] max-w-2xl w-full max-h-[85vh] flex flex-col" style={{ boxShadow: '8px 8px 0 #FFE600' }}>
            <div className="flex items-center justify-between bg-[#FFE600] border-b-[3px] border-[#151515] px-5 py-3">
              <h3 className="font-display font-black text-xl">UNO NO MERCY — RULES &amp; CARDS</h3>
              <button type="button" onClick={() => setShowRulesModal(false)} className="nb-btn bg-white p-1">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 overflow-y-auto space-y-4 text-xs leading-relaxed">
              <div className="border-2 border-[#151515] bg-[#F4F0E8] p-3 space-y-1">
                <div className="font-display font-black text-sm">CORE NO MERCY RULES</div>
                <ul className="list-disc pl-4 space-y-1">
                  <li><strong>Mercy Rule (25 Cards):</strong> Reaching 25+ cards eliminates you immediately! Last survivor wins.</li>
                  <li><strong>Stacking:</strong> Stack equal or higher Draw cards (+2 → +2/+4/+6/+10, +4 → +4/+6/+10, +6 → +6/+10, +10 → +10).</li>
                  <li><strong>Cannot Play:</strong> Draw cards until you find a playable card, then play it immediately.</li>
                  <li><strong>7&apos;s Swap &amp; 0&apos;s Pass:</strong> Playing 7 swaps hands with any active player. Playing 0 passes all hands simultaneously in turn direction.</li>
                  <li><strong>UNO Call / Catch:</strong> Call UNO at 1–2 cards. If caught uncalled at 1 card before the next player acts, draw +2!</li>
                  <li><strong>Player Count Note:</strong> Physical Mattel UNO Show &apos;Em No Mercy is for 2–6 players; 10-player online private rooms are a custom digital adaptation.</li>
                </ul>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="border-2 border-[#151515] p-3 space-y-1">
                  <div className="font-display font-black text-sm">COLORED ACTIONS</div>
                  <p><strong>Draw +2 / +4:</strong> Stackable penalty cards.</p>
                  <p><strong>Skip / Skip Everyone:</strong> Skip next player, OR skip everyone else to play again.</p>
                  <p><strong>Reverse:</strong> Flips turn direction (acts as Skip in 2P).</p>
                  <p><strong>Discard All:</strong> Discard every card in your hand matching that color at once.</p>
                </div>
                <div className="border-2 border-[#151515] p-3 space-y-1">
                  <div className="font-display font-black text-sm">WILD CARDS</div>
                  <p><strong>Wild +6 / Wild +10:</strong> Pick color &amp; stack massive penalties.</p>
                  <p><strong>Wild Reverse +4:</strong> Flips direction +4 penalty (in 2P, bounces back to you unless stacked).</p>
                  <p><strong>Wild Color Roulette:</strong> Next player draws until getting the chosen color &amp; loses turn.</p>
                </div>
              </div>

              <div className="border-2 border-[#151515] bg-[#4169FF]/10 p-3 space-y-1.5">
                <div className="font-display font-black text-sm flex items-center gap-1.5">
                  <ShieldAlert className="w-4 h-4" /> CUSTOM CHALLENGE MODE (OPTIONAL RULESET)
                </div>
                <ul className="list-disc pl-4 space-y-1">
                  <li><strong>Exact-Value Stacking:</strong> Stack only matching draw values (+2 on +2, +4 on +4, +6 on +6, +10 on +10).</li>
                  <li><strong>Wild Reverse +4:</strong> In 3+ players, target may <em>Challenge</em> (+0/+6), counter with <em>Wild Reverse +4</em>, or <em>Draw +4</em>. In 1v1 solo, it reverses direction only (no +4 draw or stack).</li>
                  <li><strong>Wild Color Card &amp; Draw 1:</strong> Plain Wild changes color only. With no match, draw 1 card and pass if it still doesn&apos;t match.</li>
                  <li><strong>UNO Catch (+4) &amp; Final Duel:</strong> Uncalled UNO catches draw +4. Matches continue after early finishers until the final 1v1 duel ends.</li>
                </ul>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* === MODAL: AUDIO & MOTION SETTINGS === */}
      {showSettingsModal && (
        <div className="fixed inset-0 z-50 bg-[#151515]/75 flex items-center justify-center p-4">
          <div className="bg-[#FFFFFF] border-[3px] border-[#151515] max-w-md w-full p-5 space-y-4" style={{ boxShadow: '8px 8px 0 #4169FF' }}>
            <div className="flex items-center justify-between border-b-2 border-[#151515] pb-2">
              <h3 className="font-display font-black text-xl">AUDIO &amp; ACCESSIBILITY</h3>
              <button type="button" onClick={() => setShowSettingsModal(false)} className="nb-btn bg-[#F4F0E8] p-1">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs font-bold">
              <label className="flex items-center justify-between border-2 border-[#151515] bg-[#F4F0E8] p-2.5 cursor-pointer">
                <span>Mute All UNO Audio</span>
                <input
                  type="checkbox"
                  checked={audioSettings.muted}
                  onChange={(e) => updateAudio({ muted: e.target.checked })}
                  className="w-4 h-4 accent-[#151515]"
                />
              </label>

              <div>
                <div className="flex justify-between font-mono mb-1">
                  <span>MASTER VOLUME</span>
                  <span>{Math.round(audioSettings.masterVolume * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={Math.round(audioSettings.masterVolume * 100)}
                  onChange={(e) => updateAudio({ masterVolume: Number(e.target.value) / 100 })}
                  className="w-full accent-[#151515]"
                />
              </div>

              <div>
                <div className="flex justify-between font-mono mb-1">
                  <span>CARD SFX VOLUME</span>
                  <span>{Math.round(audioSettings.sfxVolume * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={Math.round(audioSettings.sfxVolume * 100)}
                  onChange={(e) => updateAudio({ sfxVolume: Number(e.target.value) / 100 })}
                  className="w-full accent-[#151515]"
                />
              </div>

              <label className="flex items-center justify-between border-2 border-[#151515] bg-[#F4F0E8] p-2.5 cursor-pointer">
                <span>Background Synth Beat (Optional)</span>
                <input
                  type="checkbox"
                  checked={audioSettings.musicEnabled}
                  onChange={(e) => updateAudio({ musicEnabled: e.target.checked })}
                  className="w-4 h-4 accent-[#151515]"
                />
              </label>

              <div>
                <div className="flex justify-between font-mono mb-1">
                  <span>MUSIC VOLUME</span>
                  <span>{Math.round(audioSettings.musicVolume * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={Math.round(audioSettings.musicVolume * 100)}
                  onChange={(e) => updateAudio({ musicVolume: Number(e.target.value) / 100 })}
                  className="w-full accent-[#151515]"
                />
              </div>

              <label className="flex items-center justify-between border-2 border-[#151515] bg-[#F4F0E8] p-2.5 cursor-pointer">
                <span>Reduced Motion Animations</span>
                <input
                  type="checkbox"
                  checked={reducedMotion}
                  onChange={toggleReducedMotion}
                  className="w-4 h-4 accent-[#151515]"
                />
              </label>
            </div>

            {((activeModeRef.current === 'online' && online.room) ||
              (activeModeRef.current === 'lan' && lan.roomCode)) && (
              <button
                type="button"
                onClick={() => {
                  setShowSettingsModal(false);
                  returnToMenu();
                }}
                className="nb-btn bg-[#FF4545] text-white w-full py-2.5 text-xs font-black"
              >
                {activeModeRef.current === 'lan' ? 'Leave LAN Match' : 'Leave Private Online Match'}
              </button>
            )}

            <button
              type="button"
              onClick={() => setShowSettingsModal(false)}
              className="nb-btn bg-[#FFE600] w-full py-2.5 text-xs font-black flex items-center justify-center gap-1.5"
            >
              <Check className="w-4 h-4" /> Done
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
