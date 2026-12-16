import type { CrossDifficulty } from '../games/crossMathEngine';
import type { PuzzleSize } from '../games/slidingPuzzleEngine';
import type { UnoClientView, UnoMatchOptions } from '../games/unoNoMercyEngine';
import type { UnoPublicRoom } from '../games/unoServerRoom';
import type { GameRoom, RoomOptions } from './roomEngine';

export type LanGameId = 'uno-no-mercy' | 'cross-math' | 'sliding-puzzle';
export type LanTransportMode = 'p2p' | 'ws' | 'broadcast';

export interface LanCreateConfig {
  gameId: LanGameId;
  password?: string;
  unoOptions?: Partial<UnoMatchOptions>;
  raceOptions?: {
    crossDifficulty?: CrossDifficulty;
    slidingSize?: PuzzleSize;
  };
}

export interface LanSignalEnvelope {
  v: 1;
  t: 'o' | 'a';
  g: LanGameId;
  c: string; // room code
  i: string; // invite slot id
  p: string; // sender playerId
  n: string; // sender name
  pwd?: string; // optional password hash/flag hint
  s: string; // SDP string
}

export interface LanDiscoveredRoom {
  code: string;
  gameId: LanGameId;
  hostName: string;
  playersCount: number;
  maxPlayers: number;
  hasPassword: boolean;
  source: 'broadcast' | 'ws';
}

export interface LanHostSummary {
  urls: string[];
  port: number;
}

function toBase64Url(input: string): string {
  const bytes = new TextEncoder().encode(input);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function fromBase64Url(encoded: string): string {
  const padded = encoded.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((encoded.length + 3) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

/**
 * Strips unnecessary audio/video SDP bloat while preserving ICE credentials,
 * fingerprints, and SCTP data-channel lines so QR codes remain crisp and scannable.
 */
export function compactLanSdp(sdp: string): string {
  return sdp
    .split(/\r?\n/)
    .filter((line) => line.trim().length > 0)
    .filter((line) => !line.startsWith('a=extmap:'))
    .join('\n');
}

export function expandLanSdp(sdp: string): string {
  return sdp.endsWith('\r\n') ? sdp : sdp.replace(/\r?\n/g, '\r\n') + '\r\n';
}

export function encodeLanSignal(payload: LanSignalEnvelope): string {
  const prefix = payload.t === 'o' ? 'ARC-O:' : 'ARC-A:';
  return prefix + toBase64Url(JSON.stringify(payload));
}

export function decodeLanSignal(raw: string): LanSignalEnvelope | null {
  try {
    const clean = raw.trim();
    const body =
      clean.startsWith('ARC-O:') || clean.startsWith('ARC-A:')
        ? clean.slice(6)
        : clean;
    const parsed = JSON.parse(fromBase64Url(body)) as Partial<LanSignalEnvelope>;
    if (
      parsed.v !== 1 ||
      (parsed.t !== 'o' && parsed.t !== 'a') ||
      (parsed.g !== 'uno-no-mercy' && parsed.g !== 'cross-math' && parsed.g !== 'sliding-puzzle') ||
      typeof parsed.c !== 'string' ||
      typeof parsed.i !== 'string' ||
      typeof parsed.p !== 'string' ||
      typeof parsed.s !== 'string'
    ) {
      return null;
    }
    return {
      v: 1,
      t: parsed.t,
      g: parsed.g,
      c: parsed.c.toUpperCase(),
      i: parsed.i,
      p: parsed.p,
      n: typeof parsed.n === 'string' && parsed.n.trim() ? parsed.n.trim().slice(0, 20) : 'Player',
      pwd: typeof parsed.pwd === 'string' ? parsed.pwd : undefined,
      s: parsed.s,
    };
  } catch {
    return null;
  }
}

export function createLanRtcPeer(): RTCPeerConnection {
  const online = typeof navigator !== 'undefined' ? navigator.onLine : false;
  return new RTCPeerConnection({
    iceServers: online ? [{ urls: 'stun:stun.l.google.com:19302' }] : [],
  });
}

/**
 * Waits for local Wi-Fi / Hotspot host ICE candidates cleanly without stalling
 * when mobile data / internet is completely disabled.
 */
export async function gatherIceCandidatesQuick(
  pc: RTCPeerConnection,
  maxWaitMs = 1500,
): Promise<void> {
  if (pc.iceGatheringState === 'complete') return;

  await new Promise<void>((resolve) => {
    let settled = false;
    let softTimer: number | null = null;
    const finish = () => {
      if (settled) return;
      settled = true;
      pc.removeEventListener('icegatheringstatechange', onState);
      pc.removeEventListener('icecandidate', onCand);
      if (softTimer !== null) window.clearTimeout(softTimer);
      window.clearTimeout(hardTimer);
      resolve();
    };

    const onState = () => {
      if (pc.iceGatheringState === 'complete') {
        finish();
      }
    };

    const onCand = (evt: RTCPeerConnectionIceEvent) => {
      if (evt.candidate === null) {
        finish();
        return;
      }
      if (softTimer === null) {
        softTimer = window.setTimeout(finish, 480);
      }
    };

    const hardTimer = window.setTimeout(finish, maxWaitMs);
    pc.addEventListener('icegatheringstatechange', onState);
    pc.addEventListener('icecandidate', onCand);
  });
}

export function normalizeLanServerWsUrl(rawHostOrUrl?: string): string {
  if (typeof window === 'undefined') return 'ws://localhost:3000/ws/lan';
  const trimmed = (rawHostOrUrl ?? '').trim();
  if (!trimmed) {
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${proto}//${window.location.host}/ws/lan`;
  }
  if (trimmed.startsWith('ws://') || trimmed.startsWith('wss://')) {
    return trimmed.endsWith('/ws/lan') ? trimmed : `${trimmed.replace(/\/$/, '')}/ws/lan`;
  }
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    const u = new URL(trimmed);
    const proto = u.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${proto}//${u.host}/ws/lan`;
  }
  const hostOnly = trimmed.replace(/\/+$/, '');
  return `ws://${hostOnly}/ws/lan`;
}

export type LanWirePacket =
  | {
      type: 'lan_state';
      gameId: LanGameId;
      unoRoom?: UnoPublicRoom | null;
      unoGame?: UnoClientView | null;
      raceRoom?: GameRoom | null;
    }
  | { type: 'lan_error'; error: string }
  | { type: 'lan_kicked'; reason: string }
  | { type: 'lan_toggle_ready' }
  | { type: 'lan_update_options'; unoOptions?: Partial<UnoMatchOptions>; raceOptions?: RoomOptions }
  | { type: 'lan_game_action'; action: Record<string, unknown> }
  | { type: 'lan_leave' };

export const LAN_GAME_LABELS: Record<LanGameId, { title: string; maxPlayers: number }> = {
  'uno-no-mercy': { title: 'UNO No Mercy', maxPlayers: 10 },
  'cross-math': { title: 'Cross Math Race', maxPlayers: 14 },
  'sliding-puzzle': { title: '15 Sliding Puzzle Race', maxPlayers: 14 },
};
