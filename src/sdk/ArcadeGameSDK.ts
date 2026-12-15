import { useEffect, useRef } from 'react';
import type { GameMetadata } from '../types/arcade';

export type GameLifecycleStatus = 'IDLE' | 'PLAYING' | 'PAUSED' | 'GAME_OVER';

export type GameSDKEventType =
  | 'initialized'
  | 'started'
  | 'paused'
  | 'resumed'
  | 'score_changed'
  | 'state_saved'
  | 'game_over'
  | 'destroyed';

export interface GameSDKEvent {
  type: GameSDKEventType;
  gameId: string;
  timestamp: number;
  payload?: Record<string, unknown>;
}

export type GameEventListener = (event: GameSDKEvent) => void;

export interface ArcadeGameStateSnapshot {
  gameId: string;
  status: GameLifecycleStatus;
  score: number;
  level?: number;
  data?: Record<string, unknown>;
}

export interface ArcadeGameInstance {
  readonly metadata: GameMetadata;
  initialize: () => void;
  start: () => void;
  pause: () => void;
  resume: () => void;
  destroy: () => void;
  getState: () => ArcadeGameStateSnapshot;
  onEvent: (listener: GameEventListener) => () => void;
}

export interface MultiplayerContextProps {
  roomCode: string;
  playerRole: 'host' | 'guest';
  playerId?: string;
  isHost?: boolean;
  opponentName: string;
  players?: { playerId: string; name: string; role: 'host' | 'guest'; ready: boolean; connected: boolean }[];
  roomStatus?: 'waiting' | 'countdown' | 'active' | 'finished';
  sendAction: (action: Record<string, unknown>) => void;
  latestServerState: Record<string, unknown> | null;
  connected: boolean;
  onRematchRequest?: () => void;
}

export interface GameComponentProps {
  metadata: GameMetadata;
  savedState?: Record<string, unknown> | null;
  onRegisterSdk: (instance: ArcadeGameInstance) => void;
  onScoreUpdate: (score: number) => void;
  onSaveSnapshot: (payload: Record<string, unknown>, score: number, label: string) => void;
  onMatchFinish: (result: { score: number; durationSec: number; won?: boolean; mode: 'single' | 'local-2p' | 'online-1v1' }) => void;
  multiplayer?: MultiplayerContextProps;
}

export function useGameSdkBridge(options: {
  metadata: GameMetadata;
  status: GameLifecycleStatus;
  score: number;
  level?: number;
  extraState?: Record<string, unknown>;
  onInitialize?: () => void;
  onStart: () => void;
  onPause: () => void;
  onResume: () => void;
  onDestroy?: () => void;
  onRegisterSdk: (instance: ArcadeGameInstance) => void;
}) {
  const listenersRef = useRef<Set<GameEventListener>>(new Set());
  const latestRef = useRef(options);
  latestRef.current = options;

  const emit = (type: GameSDKEventType, payload?: Record<string, unknown>) => {
    const evt: GameSDKEvent = {
      type,
      gameId: latestRef.current.metadata.id,
      timestamp: Date.now(),
      payload,
    };
    listenersRef.current.forEach((fn) => fn(evt));
  };

  useEffect(() => {
    const instance: ArcadeGameInstance = {
      metadata: latestRef.current.metadata,
      initialize: () => {
        latestRef.current.onInitialize?.();
        emit('initialized');
      },
      start: () => {
        latestRef.current.onStart();
        emit('started');
      },
      pause: () => {
        latestRef.current.onPause();
        emit('paused');
      },
      resume: () => {
        latestRef.current.onResume();
        emit('resumed');
      },
      destroy: () => {
        latestRef.current.onDestroy?.();
        emit('destroyed');
        listenersRef.current.clear();
      },
      getState: () => ({
        gameId: latestRef.current.metadata.id,
        status: latestRef.current.status,
        score: latestRef.current.score,
        level: latestRef.current.level,
        data: latestRef.current.extraState,
      }),
      onEvent: (listener: GameEventListener) => {
        listenersRef.current.add(listener);
        return () => listenersRef.current.delete(listener);
      },
    };
    latestRef.current.onRegisterSdk(instance);
    return () => {
      listenersRef.current.clear();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [options.metadata.id]);

  return { emit };
}
