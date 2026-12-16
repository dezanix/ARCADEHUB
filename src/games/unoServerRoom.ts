import {
  UNO_COLORS,
  callUno,
  catchUno,
  chooseSwapTarget,
  chooseWildColor,
  createDefaultUnoOptions,
  createUnoMatch,
  drawCardAction,
  forfeitUnoPlayer,
  passDrawnCard,
  playUnoCard,
  resolvePendingDrawsOnTimeout,
  resolveWildChallenge,
  sanitizeUnoStateForPlayer,
  type UnoClientView,
  type UnoColor,
  type UnoGameState,
  type UnoMatchOptions,
} from './unoNoMercyEngine.ts';

export interface UnoLobbyPlayer {
  id: string;
  name: string;
  isHost: boolean;
  ready: boolean;
  connected: boolean;
  joinedAt: number;
  disconnectedAt?: number;
}

export interface UnoPublicRoom {
  code: string;
  status: 'waiting' | 'playing' | 'finished';
  hostId: string;
  hasPassword: boolean;
  options: UnoMatchOptions;
  players: UnoLobbyPlayer[];
  createdAt: number;
}

export interface UnoServerRoom {
  code: string;
  status: 'waiting' | 'playing' | 'finished';
  hostId: string;
  password: string | null;
  options: UnoMatchOptions;
  players: UnoLobbyPlayer[];
  game: UnoGameState | null;
  createdAt: number;
  updatedAt: number;
}

export function generateUnoRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

export function clampOnlineOptions(raw?: Partial<UnoMatchOptions>): UnoMatchOptions {
  const base = createDefaultUnoOptions(raw);
  return {
    ruleset: base.ruleset === 'custom_challenge' ? 'custom_challenge' : 'official',
    maxPlayers: Math.min(10, Math.max(2, Math.floor(Number(base.maxPlayers) || 10))),
    turnTimerSec: [0, 15, 25, 35, 45].includes(Number(base.turnTimerSec))
      ? Number(base.turnTimerSec)
      : 25,
    autoStart: Boolean(base.autoStart),
    expansionEnabled: Boolean(base.expansionEnabled),
  };
}

export function sanitizeUnoLobby(room: UnoServerRoom): UnoPublicRoom {
  return {
    code: room.code,
    status: room.status,
    hostId: room.hostId,
    hasPassword: Boolean(room.password && room.password.length > 0),
    options: { ...room.options },
    players: room.players.map((p) => ({ ...p })),
    createdAt: room.createdAt,
  };
}

export class UnoPrivateRoomManager {
  private rooms = new Map<string, UnoServerRoom>();

  getRoom(code: string): UnoServerRoom | undefined {
    return this.rooms.get(code.trim().toUpperCase());
  }

  getRoomCount(): number {
    return this.rooms.size;
  }

  createRoom(params: {
    playerId: string;
    playerName: string;
    password?: string;
    options?: Partial<UnoMatchOptions>;
  }): { ok: true; room: UnoServerRoom } | { ok: false; error: string } {
    const cleanName = params.playerName.trim().slice(0, 20) || 'Host';
    const options = clampOnlineOptions(params.options);
    let code = generateUnoRoomCode();
    let guard = 0;
    while (this.rooms.has(code) && guard < 20) {
      code = generateUnoRoomCode();
      guard += 1;
    }

    const now = Date.now();
    const room: UnoServerRoom = {
      code,
      status: 'waiting',
      hostId: params.playerId,
      password: params.password?.trim() ? params.password.trim().slice(0, 32) : null,
      options,
      players: [
        {
          id: params.playerId,
          name: cleanName,
          isHost: true,
          ready: true,
          connected: true,
          joinedAt: now,
        },
      ],
      game: null,
      createdAt: now,
      updatedAt: now,
    };

    this.rooms.set(code, room);
    return { ok: true, room };
  }

  joinRoom(params: {
    code: string;
    playerId: string;
    playerName: string;
    password?: string;
  }): { ok: true; room: UnoServerRoom; reconnected: boolean } | { ok: false; error: string } {
    const room = this.getRoom(params.code);
    if (!room) {
      return { ok: false, error: 'Private room not found. Check the room code.' };
    }

    const existing = room.players.find((p) => p.id === params.playerId);
    if (existing) {
      existing.connected = true;
      existing.disconnectedAt = undefined;
      if (params.playerName.trim()) {
        existing.name = params.playerName.trim().slice(0, 20);
      }
      if (room.game) {
        const gp = room.game.players.find((p) => p.id === params.playerId);
        if (gp) gp.connected = true;
      }
      room.updatedAt = Date.now();
      return { ok: true, room, reconnected: true };
    }

    if (room.password && room.password !== (params.password ?? '').trim()) {
      return { ok: false, error: 'Incorrect room password.' };
    }

    if (room.status !== 'waiting') {
      return { ok: false, error: 'Match has already started in this private room.' };
    }

    if (room.players.length >= room.options.maxPlayers) {
      return { ok: false, error: `Room is full (${room.options.maxPlayers}/${room.options.maxPlayers} players).` };
    }

    const cleanName = params.playerName.trim().slice(0, 20) || `Player ${room.players.length + 1}`;
    room.players.push({
      id: params.playerId,
      name: cleanName,
      isHost: false,
      ready: false,
      connected: true,
      joinedAt: Date.now(),
    });
    room.updatedAt = Date.now();
    return { ok: true, room, reconnected: false };
  }

  toggleReady(
    code: string,
    playerId: string,
  ): { ok: true; room: UnoServerRoom; autoStarted: boolean } | { ok: false; error: string } {
    const room = this.getRoom(code);
    if (!room) return { ok: false, error: 'Room not found.' };
    if (room.status !== 'waiting') return { ok: false, error: 'Match already in progress.' };
    const player = room.players.find((p) => p.id === playerId);
    if (!player) return { ok: false, error: 'Player not in room.' };

    player.ready = !player.ready;
    room.updatedAt = Date.now();

    let autoStarted = false;
    if (
      room.options.autoStart &&
      room.players.length >= 2 &&
      room.players.every((p) => p.ready && p.connected)
    ) {
      const started = this.startMatch(code, room.hostId);
      if (started.ok) autoStarted = true;
    }

    return { ok: true, room, autoStarted };
  }

  updateOptions(
    code: string,
    actorId: string,
    patch: Partial<UnoMatchOptions>,
  ): { ok: true; room: UnoServerRoom } | { ok: false; error: string } {
    const room = this.getRoom(code);
    if (!room) return { ok: false, error: 'Room not found.' };
    if (room.hostId !== actorId) return { ok: false, error: 'Only the host can change room settings.' };
    if (room.status !== 'waiting') return { ok: false, error: 'Cannot change settings after start.' };

    const nextOptions = clampOnlineOptions({ ...room.options, ...patch });
    if (nextOptions.maxPlayers < room.players.length) {
      return {
        ok: false,
        error: `Cannot lower max players below current count (${room.players.length}).`,
      };
    }
    room.options = nextOptions;
    room.updatedAt = Date.now();
    return { ok: true, room };
  }

  kickPlayer(
    code: string,
    actorId: string,
    targetId: string,
  ): { ok: true; room: UnoServerRoom; kickedId: string } | { ok: false; error: string } {
    const room = this.getRoom(code);
    if (!room) return { ok: false, error: 'Room not found.' };
    if (room.hostId !== actorId) return { ok: false, error: 'Only the host can remove players.' };
    if (room.status !== 'waiting') return { ok: false, error: 'Players cannot be removed mid-match.' };
    if (targetId === actorId) return { ok: false, error: 'Host cannot kick themselves.' };

    const idx = room.players.findIndex((p) => p.id === targetId);
    if (idx === -1) return { ok: false, error: 'Player not found in room.' };
    room.players.splice(idx, 1);
    room.updatedAt = Date.now();
    return { ok: true, room, kickedId: targetId };
  }

  startMatch(
    code: string,
    actorId: string,
  ): { ok: true; room: UnoServerRoom } | { ok: false; error: string } {
    const room = this.getRoom(code);
    if (!room) return { ok: false, error: 'Room not found.' };
    if (room.hostId !== actorId) return { ok: false, error: 'Only the host can start the match.' };
    if (room.status === 'playing') return { ok: false, error: 'Match already running.' };
    if (room.players.length < 2) return { ok: false, error: 'Need at least 2 players to start.' };

    const readyCount = room.players.filter((p) => p.ready).length;
    if (readyCount < 2) {
      return { ok: false, error: 'At least 2 players must be ready before starting.' };
    }

    room.game = createUnoMatch({
      matchId: `uno-${room.code}-${Date.now()}`,
      mode: 'online',
      players: room.players.map((p) => ({
        id: p.id,
        name: p.name,
        isAi: false,
      })),
      options: room.options,
    });
    room.status = 'playing';
    room.updatedAt = Date.now();
    return { ok: true, room };
  }

  playAgain(
    code: string,
    actorId: string,
  ): { ok: true; room: UnoServerRoom } | { ok: false; error: string } {
    const room = this.getRoom(code);
    if (!room) return { ok: false, error: 'Room not found.' };
    if (room.hostId !== actorId) return { ok: false, error: 'Only the host can restart the match.' };
    if (room.status !== 'finished') return { ok: false, error: 'Match is not finished yet.' };

    room.status = 'waiting';
    room.game = null;
    for (const p of room.players) {
      p.ready = p.id === room.hostId;
    }
    room.updatedAt = Date.now();
    return { ok: true, room };
  }

  applyGameAction(
    code: string,
    playerId: string,
    action: Record<string, unknown>,
  ): { ok: true; room: UnoServerRoom } | { ok: false; error: string } {
    const room = this.getRoom(code);
    if (!room || !room.game) return { ok: false, error: 'No active UNO match.' };
    const game = room.game;

    const kind = String(action.type ?? '');
    let res: { ok: boolean; error?: string };

    switch (kind) {
      case 'play_card':
        res = playUnoCard(
          game,
          playerId,
          String(action.cardId ?? ''),
          UNO_COLORS.includes(action.chosenColor as UnoColor)
            ? (action.chosenColor as UnoColor)
            : undefined,
        );
        break;
      case 'draw_card':
        res = drawCardAction(game, playerId);
        break;
      case 'pass_drawn_card':
        res = passDrawnCard(game, playerId);
        break;
      case 'choose_color':
        res = chooseWildColor(game, playerId, action.color as UnoColor);
        break;
      case 'choose_swap':
        res = chooseSwapTarget(game, playerId, String(action.targetPlayerId ?? ''));
        break;
      case 'challenge_decision':
        res = resolveWildChallenge(
          game,
          playerId,
          action.decision === 'challenge' ? 'challenge' : 'accept',
        );
        break;
      case 'call_uno':
        res = callUno(game, playerId);
        break;
      case 'catch_uno':
        res = catchUno(game, playerId, String(action.targetPlayerId ?? ''));
        break;
      default:
        return { ok: false, error: `Unsupported action: ${kind}` };
    }

    if (!res.ok) {
      return { ok: false, error: res.error ?? 'Action rejected.' };
    }

    if (game.turnPhase === 'finished') {
      room.status = 'finished';
    }
    room.updatedAt = Date.now();
    return { ok: true, room };
  }

  handleDisconnect(code: string, playerId: string): UnoServerRoom | null {
    const room = this.getRoom(code);
    if (!room) return null;
    const p = room.players.find((pl) => pl.id === playerId);
    if (!p) return room;
    p.connected = false;
    p.disconnectedAt = Date.now();
    if (room.game) {
      const gp = room.game.players.find((g) => g.id === playerId);
      if (gp) gp.connected = false;
    }
    room.updatedAt = Date.now();
    return room;
  }

  leaveRoom(code: string, playerId: string): UnoServerRoom | null {
    const room = this.getRoom(code);
    if (!room) return null;

    if (room.status === 'playing' && room.game) {
      forfeitUnoPlayer(room.game, playerId);
      if (room.game.turnPhase === 'finished') {
        room.status = 'finished';
      }
    }

    room.players = room.players.filter((p) => p.id !== playerId);
    if (room.players.length === 0) {
      this.rooms.delete(room.code);
      return null;
    }

    if (room.hostId === playerId) {
      const nextHost = room.players[0];
      nextHost.isHost = true;
      nextHost.ready = true;
      room.hostId = nextHost.id;
    }
    room.updatedAt = Date.now();
    return room;
  }

  tickTimers(now = Date.now()): UnoServerRoom[] {
    const changed: UnoServerRoom[] = [];
    for (const [code, room] of this.rooms.entries()) {
      // Remove disconnected lobby guests after 20s and forfeit active disconnected players after 45s
      if (room.status === 'waiting') {
        const before = room.players.length;
        const staleIds = room.players
          .filter((p) => !p.connected && p.disconnectedAt && now - p.disconnectedAt > 20000)
          .map((p) => p.id);
        for (const sid of staleIds) {
          this.leaveRoom(code, sid);
        }
        if (this.rooms.has(code) && room.players.length !== before) {
          changed.push(room);
        }
        if (now - room.updatedAt > 60 * 60 * 1000) {
          this.rooms.delete(code);
        }
        continue;
      }

      if (room.status === 'playing' && room.game) {
        let roomMutated = false;

        // Reconnect grace expiration (45s)
        for (const p of room.players) {
          if (!p.connected && p.disconnectedAt && now - p.disconnectedAt > 45000) {
            const gp = room.game.players.find((x) => x.id === p.id);
            if (gp && !gp.eliminated && !gp.finishedOut) {
              forfeitUnoPlayer(room.game, p.id, now);
              roomMutated = true;
            }
          }
        }

        // Challenge 10-second timeout -> auto ACCEPT
        if (
          room.game.turnPhase === 'wild_challenge' &&
          room.game.challenge &&
          !room.game.challenge.resolved &&
          now >= room.game.challenge.deadlineAt
        ) {
          resolveWildChallenge(room.game, room.game.challenge.challengerId, 'accept', now);
          roomMutated = true;
        } else if (
          room.game.turnDeadlineAt &&
          now >= room.game.turnDeadlineAt &&
          room.game.turnPhase !== 'finished'
        ) {
          const actorId = room.game.pendingActionPlayerId ?? room.game.players[room.game.currentPlayerIndex]?.id;
          if (actorId) {
            if (room.game.turnPhase === 'choose_color') {
              const actor = room.game.players.find((pl) => pl.id === actorId);
              const firstColored = actor?.hand.find((c) => c.color !== 'wild');
              chooseWildColor(
                room.game,
                actorId,
                firstColored && firstColored.color !== 'wild' ? firstColored.color : UNO_COLORS[0],
                now,
              );
              roomMutated = true;
            } else if (room.game.turnPhase === 'choose_swap') {
              const other = room.game.players.find(
                (pl) => !pl.eliminated && !pl.finishedOut && pl.id !== actorId,
              );
              if (other) {
                chooseSwapTarget(room.game, actorId, other.id, now);
                roomMutated = true;
              }
            } else if (room.game.turnPhase === 'drawn_playable') {
              if (room.game.mustPlayDrawnCard && room.game.drawnPlayableCardId) {
                playUnoCard(room.game, actorId, room.game.drawnPlayableCardId, UNO_COLORS[0], now);
              } else {
                passDrawnCard(room.game, actorId, now);
              }
              roomMutated = true;
            } else if (
              room.game.turnPhase === 'drawing_penalty' ||
              room.game.turnPhase === 'drawing_roulette'
            ) {
              resolvePendingDrawsOnTimeout(room.game, actorId, now);
              roomMutated = true;
            } else if (room.game.turnPhase === 'playing') {
              if (room.game.pendingDrawTotal > 0) {
                resolvePendingDrawsOnTimeout(room.game, actorId, now);
              } else {
                drawCardAction(room.game, actorId, now);
              }
              roomMutated = true;
            }
          }
        }

        if (room.game.turnPhase === 'finished') {
          room.status = 'finished';
        }
        if (roomMutated) {
          room.updatedAt = now;
          changed.push(room);
        }
      } else if (room.status === 'finished' && now - room.updatedAt > 60 * 60 * 1000) {
        this.rooms.delete(code);
      }
    }
    return changed;
  }

  getClientView(room: UnoServerRoom, playerId: string): UnoClientView | null {
    if (!room.game) return null;
    return sanitizeUnoStateForPlayer(room.game, playerId);
  }
}
