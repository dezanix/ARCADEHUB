import os from 'os';
import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer, type WebSocket } from 'ws';
import { Chess } from 'chess.js';
import { z } from 'zod';
import { evaluateBoard } from './src/games/chessAiEngine.ts';
import {
  UnoPrivateRoomManager,
  sanitizeUnoLobby,
  type UnoServerRoom,
} from './src/games/unoServerRoom.ts';
import { sanitizeUnoStateForPlayer } from './src/games/unoNoMercyEngine.ts';
import {
  createInitialGameState,
  forfeitRacePlayer,
  generateRoomCode,
  getMaxPlayersForGame,
  initializeRaceRun,
  sanitizeRoomStateForClient,
  submitCrossMathSolve,
  submitSlidingSolve,
  type CrossMathRaceState,
  type GameRoom,
  type RoomOptions,
  type SlidingPuzzleRaceState,
} from './src/multiplayer/roomEngine.ts';
import type { LanDiscoveredRoom, LanGameId } from './src/multiplayer/lanEngine.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT ?? 3000);
const isProd = process.env.NODE_ENV === 'production';

const app = express();
app.use(express.json({ limit: '64kb' }));

// Security & optional cross-origin headers for decoupled static frontends
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  if (req.path.startsWith('/api')) {
    const origin = req.headers.origin;
    if (origin) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
    }
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
  }
  next();
});

// Simple IP rate limiter for API endpoints
const ipWindow = new Map<string, { count: number; resetAt: number }>();
app.use('/api', (req, res, next) => {
  const ip = req.ip ?? 'local';
  const now = Date.now();
  const bucket = ipWindow.get(ip);
  if (!bucket || now > bucket.resetAt) {
    ipWindow.set(ip, { count: 1, resetAt: now + 60000 });
    next();
    return;
  }
  bucket.count += 1;
  if (bucket.count > 180) {
    res.status(429).json({ error: 'Rate limit exceeded. Please slow down.' });
    return;
  }
  next();
});

// Health & Optional Online Chess Engine Proxy (multiplayer runs natively on Firebase RTDB)
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, timestamp: Date.now() });
});

app.get('/api/lan-info', (_req, res) => {
  const ifaces = os.networkInterfaces();
  const urls: string[] = [];
  for (const entries of Object.values(ifaces)) {
    if (!entries) continue;
    for (const info of entries) {
      if (info.family === 'IPv4' && !info.internal) {
        urls.push(`http://${info.address}:${PORT}`);
      }
    }
  }
  res.json({ ok: true, port: PORT, urls });
});

const ChessEngineSchema = z.object({
  fen: z.string().min(10).max(120),
  engineId: z.enum(['elo-1200', 'elo-1500', 'elo-1800', 'elo-2100', 'lc0-latest']),
});

function parseUciToMove(chess: Chess, uci: string) {
  const clean = uci.trim().toLowerCase();
  if (clean.length < 4) return null;
  const from = clean.slice(0, 2);
  const to = clean.slice(2, 4);
  const promotion = clean.length >= 5 ? (clean[4] as 'q' | 'r' | 'b' | 'n') : undefined;
  try {
    const test = new Chess(chess.fen());
    const mv = test.move(promotion ? { from, to, promotion } : { from, to });
    if (!mv) return null;
    return { from: mv.from, to: mv.to, promotion: mv.promotion, san: mv.san };
  } catch {
    return null;
  }
}

app.post('/api/chess/engine', async (req, res) => {
  const parsed = ChessEngineSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid chess engine request' });
    return;
  }

  let chess: Chess;
  try {
    chess = new Chess(parsed.data.fen);
  } catch {
    res.status(400).json({ error: 'Invalid FEN position' });
    return;
  }
  if (chess.isGameOver()) {
    res.status(400).json({ error: 'Position is already game over' });
    return;
  }

  const { engineId, fen } = parsed.data;
  const sfDepth =
    engineId === 'elo-1200'
      ? 6
      : engineId === 'elo-1500'
        ? 8
        : engineId === 'elo-1800'
          ? 11
          : engineId === 'elo-2100'
            ? 14
            : 15;

  const [lichessRes, stockfishRes] = await Promise.allSettled([
    fetch(`https://lichess.org/api/cloud-eval?fen=${encodeURIComponent(fen)}&multiPv=5`, {
      signal: AbortSignal.timeout(2400),
    }).then(async (r) => (r.ok ? r.json() : null)),
    fetch(`https://stockfish.online/api/s/v2.php?fen=${encodeURIComponent(fen)}&depth=${sfDepth}`, {
      signal: AbortSignal.timeout(4200),
    }).then(async (r) => (r.ok ? r.json() : null)),
  ]);

  interface CandidateLine {
    uci: string;
    cp: number;
    depth: number;
    provider: string;
  }

  const candidates: CandidateLine[] = [];
  const sideSign = chess.turn() === 'w' ? 1 : -1;

  if (lichessRes.status === 'fulfilled' && lichessRes.value && Array.isArray(lichessRes.value.pvs)) {
    const cloudDepth = Number(lichessRes.value.depth ?? 40);
    for (const pv of lichessRes.value.pvs) {
      const firstUci = typeof pv.moves === 'string' ? pv.moves.split(' ')[0] : '';
      if (!firstUci) continue;
      const cp =
        typeof pv.mate === 'number'
          ? (pv.mate > 0 ? 10000 - pv.mate : -10000 - pv.mate) * sideSign
          : Number(pv.cp ?? 0) * sideSign;
      candidates.push({ uci: firstUci, cp, depth: cloudDepth, provider: 'Lichess Cloud' });
    }
  }

  if (stockfishRes.status === 'fulfilled' && stockfishRes.value?.success && typeof stockfishRes.value.bestmove === 'string') {
    const parts = stockfishRes.value.bestmove.split(/\s+/);
    const bmIdx = parts.indexOf('bestmove');
    const uci = bmIdx >= 0 ? parts[bmIdx + 1] : parts[0];
    if (uci && uci !== '(none)') {
      const evalCp =
        typeof stockfishRes.value.mate === 'number'
          ? (stockfishRes.value.mate > 0 ? 10000 : -10000) * sideSign
          : Math.round(Number(stockfishRes.value.evaluation ?? 0) * 100) * sideSign;
      if (!candidates.some((c) => c.uci === uci)) {
        candidates.push({ uci, cp: evalCp, depth: sfDepth, provider: 'Stockfish Online' });
      }
    }
  }

  const legalCandidates = candidates
    .map((c) => ({ ...c, parsed: parseUciToMove(chess, c.uci) }))
    .filter((c): c is CandidateLine & { parsed: NonNullable<ReturnType<typeof parseUciToMove>> } => c.parsed !== null);

  if (legalCandidates.length === 0) {
    res.status(503).json({ error: 'Online chess engines temporarily unavailable' });
    return;
  }

  legalCandidates.sort((a, b) => b.cp - a.cp);
  const topCp = legalCandidates[0].cp;
  let chosen = legalCandidates[0];

  if (engineId === 'elo-1200') {
    const soft = legalCandidates.filter((c) => topCp - c.cp <= 150);
    if (soft.length > 1 && Math.random() < 0.65) {
      chosen = soft[Math.min(soft.length - 1, 1 + Math.floor(Math.random() * (soft.length - 1)))];
    } else if (legalCandidates.length === 1 && Math.random() < 0.35) {
      const allLegal = chess.moves({ verbose: true });
      const decent = allLegal.filter((m) => {
        const tmp = new Chess(fen);
        tmp.move(m);
        return !tmp.isCheckmate();
      });
      if (decent.length > 1) {
        const pick = decent[Math.floor(Math.random() * Math.min(decent.length, 6))];
        const parsedPick = parseUciToMove(chess, `${pick.from}${pick.to}${pick.promotion ?? ''}`);
        if (parsedPick) {
          res.json({
            ...parsedPick,
            source: 'online',
            provider: 'Stockfish Online (1200 Elo)',
            depth: sfDepth,
            evalCp: chosen.cp,
          });
          return;
        }
      }
    }
  } else if (engineId === 'elo-1500') {
    const close = legalCandidates.filter((c) => topCp - c.cp <= 45);
    if (close.length > 1 && Math.random() < 0.45) {
      chosen = close[1];
    }
  } else if (engineId === 'elo-1800') {
    const close = legalCandidates.filter((c) => topCp - c.cp <= 15);
    if (close.length > 1 && Math.random() < 0.25) {
      chosen = close[1];
    }
  } else if (engineId === 'lc0-latest') {
    const elite = legalCandidates.filter((c) => topCp - c.cp <= 22);
    let bestNeuralScore = -Infinity;
    for (const c of elite) {
      const sim = new Chess(fen);
      sim.move({ from: c.parsed.from, to: c.parsed.to, promotion: c.parsed.promotion });
      const positional = evaluateBoard(sim, true) * sideSign;
      const combined = c.cp * 1.2 + positional * 0.15;
      if (combined > bestNeuralScore) {
        bestNeuralScore = combined;
        chosen = c;
      }
    }
  }

  res.json({
    ...chosen.parsed,
    source: 'online',
    provider: engineId === 'lc0-latest' ? `Lc0-BT4 (${chosen.provider})` : chosen.provider,
    depth: chosen.depth,
    evalCp: chosen.cp,
  });
});

const server = http.createServer(app);

// === Server-Authoritative UNO No Mercy 10-Player Private Rooms (/ws/uno) ===
const unoRooms = new UnoPrivateRoomManager();
const unoWss = new WebSocketServer({ noServer: true });
const unoSocketsByPlayer = new Map<string, { ws: WebSocket; roomCode: string }>();
const unoVoiceMembers = new Map<string, Map<string, { name: string; muted: boolean }>>();

function sendWs(ws: WebSocket, payload: Record<string, unknown>) {
  if (ws.readyState === ws.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

function getUnoVoicePeerList(roomCode: string) {
  const members = unoVoiceMembers.get(roomCode);
  if (!members) return [];
  return Array.from(members.entries()).map(([playerId, info]) => ({
    playerId,
    name: info.name,
    muted: info.muted,
  }));
}

function broadcastUnoVoicePeers(room: UnoServerRoom) {
  const peers = getUnoVoicePeerList(room.code);
  for (const p of room.players) {
    const conn = unoSocketsByPlayer.get(`${room.code}:${p.id}`);
    if (conn && conn.ws.readyState === conn.ws.OPEN) {
      sendWs(conn.ws, { type: 'uno_voice_peers', peers });
    }
  }
}

function removeUnoVoiceMember(roomCode: string, playerId: string) {
  const members = unoVoiceMembers.get(roomCode);
  if (!members || !members.has(playerId)) return;
  members.delete(playerId);
  if (members.size === 0) {
    unoVoiceMembers.delete(roomCode);
  }
  const room = unoRooms.getRoom(roomCode);
  if (room) {
    broadcastUnoVoicePeers(room);
  }
}

function broadcastUnoRoom(room: UnoServerRoom) {
  const lobby = sanitizeUnoLobby(room);
  for (const p of room.players) {
    const conn = unoSocketsByPlayer.get(`${room.code}:${p.id}`);
    if (conn && conn.ws.readyState === conn.ws.OPEN) {
      sendWs(conn.ws, {
        type: 'uno_room_state',
        room: lobby,
        game: room.game ? sanitizeUnoStateForPlayer(room.game, p.id) : null,
      });
    }
  }
}

unoWss.on('connection', (ws) => {
  let boundRoomCode: string | null = null;
  let boundPlayerId: string | null = null;

  ws.on('message', (raw) => {
    let msg: Record<string, unknown>;
    try {
      msg = JSON.parse(String(raw));
    } catch {
      sendWs(ws, { type: 'uno_error', error: 'Invalid JSON payload.' });
      return;
    }

    const kind = String(msg.type ?? '');
    if (kind === 'ping') {
      sendWs(ws, { type: 'pong', timestamp: Date.now() });
      return;
    }

    if (kind === 'create_room') {
      const playerId = String(msg.playerId ?? '').trim();
      const playerName = String(msg.playerName ?? 'Host').trim();
      if (!playerId) {
        sendWs(ws, { type: 'uno_error', error: 'Missing playerId.' });
        return;
      }
      if (boundRoomCode && boundPlayerId) {
        removeUnoVoiceMember(boundRoomCode, boundPlayerId);
        const left = unoRooms.leaveRoom(boundRoomCode, boundPlayerId);
        unoSocketsByPlayer.delete(`${boundRoomCode}:${boundPlayerId}`);
        if (left) broadcastUnoRoom(left);
      }
      const created = unoRooms.createRoom({
        playerId,
        playerName,
        password: typeof msg.password === 'string' ? msg.password : undefined,
        options: (msg.options as Record<string, unknown> | undefined) ?? undefined,
      });
      if (!created.ok) {
        sendWs(ws, { type: 'uno_error', error: created.error });
        return;
      }
      boundRoomCode = created.room.code;
      boundPlayerId = playerId;
      unoSocketsByPlayer.set(`${boundRoomCode}:${boundPlayerId}`, { ws, roomCode: boundRoomCode });
      broadcastUnoRoom(created.room);
      sendWs(ws, { type: 'uno_voice_peers', peers: getUnoVoicePeerList(boundRoomCode) });
      return;
    }

    if (kind === 'join_room') {
      const code = String(msg.code ?? '').trim().toUpperCase();
      const playerId = String(msg.playerId ?? '').trim();
      const playerName = String(msg.playerName ?? 'Player').trim();
      if (!code || !playerId) {
        sendWs(ws, { type: 'uno_error', error: 'Room code and playerId are required.' });
        return;
      }
      if (boundRoomCode && boundPlayerId && (boundRoomCode !== code || boundPlayerId !== playerId)) {
        removeUnoVoiceMember(boundRoomCode, boundPlayerId);
        const left = unoRooms.leaveRoom(boundRoomCode, boundPlayerId);
        unoSocketsByPlayer.delete(`${boundRoomCode}:${boundPlayerId}`);
        if (left) broadcastUnoRoom(left);
      }
      const joined = unoRooms.joinRoom({
        code,
        playerId,
        playerName,
        password: typeof msg.password === 'string' ? msg.password : undefined,
      });
      if (!joined.ok) {
        sendWs(ws, { type: 'uno_error', error: joined.error });
        return;
      }
      boundRoomCode = joined.room.code;
      boundPlayerId = playerId;
      unoSocketsByPlayer.set(`${boundRoomCode}:${boundPlayerId}`, { ws, roomCode: boundRoomCode });
      broadcastUnoRoom(joined.room);
      sendWs(ws, { type: 'uno_voice_peers', peers: getUnoVoicePeerList(boundRoomCode) });
      return;
    }

    if (!boundRoomCode || !boundPlayerId) {
      sendWs(ws, { type: 'uno_error', error: 'Join or create a private room first.' });
      return;
    }

    if (kind === 'leave_room') {
      removeUnoVoiceMember(boundRoomCode, boundPlayerId);
      const left = unoRooms.leaveRoom(boundRoomCode, boundPlayerId);
      unoSocketsByPlayer.delete(`${boundRoomCode}:${boundPlayerId}`);
      boundRoomCode = null;
      boundPlayerId = null;
      sendWs(ws, { type: 'uno_left' });
      if (left) broadcastUnoRoom(left);
      return;
    }

    if (kind === 'voice_join') {
      const room = unoRooms.getRoom(boundRoomCode);
      if (!room) return;
      const p = room.players.find((pl) => pl.id === boundPlayerId);
      if (!p) return;
      let members = unoVoiceMembers.get(boundRoomCode);
      if (!members) {
        members = new Map();
        unoVoiceMembers.set(boundRoomCode, members);
      }
      members.set(boundPlayerId, { name: p.name, muted: false });
      broadcastUnoVoicePeers(room);
      return;
    }

    if (kind === 'voice_leave') {
      removeUnoVoiceMember(boundRoomCode, boundPlayerId);
      return;
    }

    if (kind === 'voice_mute') {
      const room = unoRooms.getRoom(boundRoomCode);
      const members = unoVoiceMembers.get(boundRoomCode);
      const entry = members?.get(boundPlayerId);
      if (room && entry) {
        entry.muted = Boolean(msg.muted);
        broadcastUnoVoicePeers(room);
      }
      return;
    }

    if (kind === 'voice_signal') {
      const targetId = String(msg.targetId ?? '');
      if (!targetId || targetId === boundPlayerId) return;
      const targetConn = unoSocketsByPlayer.get(`${boundRoomCode}:${targetId}`);
      if (targetConn && targetConn.ws.readyState === targetConn.ws.OPEN) {
        sendWs(targetConn.ws, {
          type: 'uno_voice_signal',
          fromId: boundPlayerId,
          signal: msg.signal,
        });
      }
      return;
    }

    if (kind === 'toggle_ready') {
      const res = unoRooms.toggleReady(boundRoomCode, boundPlayerId);
      if (!res.ok) {
        sendWs(ws, { type: 'uno_error', error: res.error });
        return;
      }
      broadcastUnoRoom(res.room);
      return;
    }

    if (kind === 'update_options') {
      const res = unoRooms.updateOptions(
        boundRoomCode,
        boundPlayerId,
        (msg.options as Record<string, unknown>) ?? {},
      );
      if (!res.ok) {
        sendWs(ws, { type: 'uno_error', error: res.error });
        return;
      }
      broadcastUnoRoom(res.room);
      return;
    }

    if (kind === 'kick_player') {
      const targetId = String(msg.targetId ?? '');
      const res = unoRooms.kickPlayer(boundRoomCode, boundPlayerId, targetId);
      if (!res.ok) {
        sendWs(ws, { type: 'uno_error', error: res.error });
        return;
      }
      removeUnoVoiceMember(boundRoomCode, res.kickedId);
      const targetConn = unoSocketsByPlayer.get(`${boundRoomCode}:${res.kickedId}`);
      if (targetConn) {
        sendWs(targetConn.ws, { type: 'uno_kicked', reason: 'Removed from private room by host.' });
        unoSocketsByPlayer.delete(`${boundRoomCode}:${res.kickedId}`);
      }
      broadcastUnoRoom(res.room);
      return;
    }

    if (kind === 'start_match') {
      const res = unoRooms.startMatch(boundRoomCode, boundPlayerId);
      if (!res.ok) {
        sendWs(ws, { type: 'uno_error', error: res.error });
        return;
      }
      broadcastUnoRoom(res.room);
      return;
    }

    if (kind === 'play_again') {
      const res = unoRooms.playAgain(boundRoomCode, boundPlayerId);
      if (!res.ok) {
        sendWs(ws, { type: 'uno_error', error: res.error });
        return;
      }
      broadcastUnoRoom(res.room);
      return;
    }

    if (kind === 'game_action') {
      const action = (msg.action as Record<string, unknown>) ?? {};
      const res = unoRooms.applyGameAction(boundRoomCode, boundPlayerId, action);
      if (!res.ok) {
        sendWs(ws, { type: 'uno_error', error: res.error });
        return;
      }
      broadcastUnoRoom(res.room);
      return;
    }
  });

  ws.on('close', () => {
    if (boundRoomCode && boundPlayerId) {
      const key = `${boundRoomCode}:${boundPlayerId}`;
      const current = unoSocketsByPlayer.get(key);
      if (current?.ws === ws) {
        unoSocketsByPlayer.delete(key);
        removeUnoVoiceMember(boundRoomCode, boundPlayerId);
        const updated = unoRooms.handleDisconnect(boundRoomCode, boundPlayerId);
        if (updated) broadcastUnoRoom(updated);
      }
    }
  });
});

// === General Multiplayer WebRTC Voice Signaling Relay (/ws/voice) ===
const voiceWss = new WebSocketServer({ noServer: true });
const voiceRooms = new Map<
  string,
  Map<string, { ws: WebSocket; playerId: string; name: string; joinedVoice: boolean; muted: boolean }>
>();

function broadcastVoiceRoomPeers(roomCode: string) {
  const roomMap = voiceRooms.get(roomCode);
  if (!roomMap) return;
  const peers = Array.from(roomMap.values())
    .filter((entry) => entry.joinedVoice)
    .map((entry) => ({
      playerId: entry.playerId,
      name: entry.name,
      muted: entry.muted,
    }));
  for (const entry of roomMap.values()) {
    sendWs(entry.ws, { type: 'voice_peers', peers });
  }
}

voiceWss.on('connection', (ws) => {
  let boundRoom: string | null = null;
  let boundPeerId: string | null = null;

  ws.on('message', (raw) => {
    let msg: Record<string, unknown>;
    try {
      msg = JSON.parse(String(raw));
    } catch {
      return;
    }

    const kind = String(msg.type ?? '');
    if (kind === 'ping') {
      sendWs(ws, { type: 'pong', timestamp: Date.now() });
      return;
    }

    if (kind === 'voice_room_join') {
      const code = String(msg.roomCode ?? '').trim().toUpperCase();
      const playerId = String(msg.playerId ?? '').trim();
      const playerName = String(msg.playerName ?? 'Player').trim().slice(0, 32) || 'Player';
      if (!code || !playerId) return;

      if (boundRoom && boundPeerId && (boundRoom !== code || boundPeerId !== playerId)) {
        const oldMap = voiceRooms.get(boundRoom);
        oldMap?.delete(boundPeerId);
        if (oldMap && oldMap.size === 0) voiceRooms.delete(boundRoom);
        else broadcastVoiceRoomPeers(boundRoom);
      }

      boundRoom = code;
      boundPeerId = playerId;
      let roomMap = voiceRooms.get(code);
      if (!roomMap) {
        roomMap = new Map();
        voiceRooms.set(code, roomMap);
      }
      roomMap.set(playerId, {
        ws,
        playerId,
        name: playerName,
        joinedVoice: false,
        muted: false,
      });
      broadcastVoiceRoomPeers(code);
      return;
    }

    if (!boundRoom || !boundPeerId) return;
    const roomMap = voiceRooms.get(boundRoom);
    const self = roomMap?.get(boundPeerId);
    if (!roomMap || !self) return;

    if (kind === 'voice_join') {
      self.joinedVoice = true;
      self.muted = false;
      broadcastVoiceRoomPeers(boundRoom);
      return;
    }

    if (kind === 'voice_leave') {
      self.joinedVoice = false;
      self.muted = false;
      broadcastVoiceRoomPeers(boundRoom);
      return;
    }

    if (kind === 'voice_mute') {
      self.muted = Boolean(msg.muted);
      broadcastVoiceRoomPeers(boundRoom);
      return;
    }

    if (kind === 'voice_signal') {
      const targetId = String(msg.targetId ?? '');
      if (!targetId || targetId === boundPeerId) return;
      const target = roomMap.get(targetId);
      if (target && target.ws.readyState === target.ws.OPEN) {
        sendWs(target.ws, {
          type: 'voice_signal',
          fromId: boundPeerId,
          signal: msg.signal,
        });
      }
    }
  });

  ws.on('close', () => {
    if (!boundRoom || !boundPeerId) return;
    const roomMap = voiceRooms.get(boundRoom);
    if (!roomMap) return;
    const cur = roomMap.get(boundPeerId);
    if (cur && cur.ws === ws) {
      roomMap.delete(boundPeerId);
      if (roomMap.size === 0) {
        voiceRooms.delete(boundRoom);
      } else {
        broadcastVoiceRoomPeers(boundRoom);
      }
    }
  });
});

// === Local Wi-Fi / Hotspot LAN Relay (/ws/lan) for UNO, Cross Math & 15 Sliding Puzzle ===
const lanWss = new WebSocketServer({ noServer: true });
const lanUnoRooms = new UnoPrivateRoomManager();
const lanUnoList = new Map<string, { code: string; hostName: string; hasPassword: boolean }>();
const lanRaceRooms = new Map<string, { room: GameRoom; password: string | null }>();
const lanSockets = new Map<
  WebSocket,
  { roomCode: string | null; gameId: LanGameId | null; playerId: string | null }
>();

function getLanOpenRooms(): LanDiscoveredRoom[] {
  const list: LanDiscoveredRoom[] = [];
  for (const [code, meta] of lanUnoList.entries()) {
    const r = lanUnoRooms.getRoom(code);
    if (!r) {
      lanUnoList.delete(code);
      continue;
    }
    if (r.status === 'waiting') {
      list.push({
        code: r.code,
        gameId: 'uno-no-mercy',
        hostName: meta.hostName,
        playersCount: r.players.length,
        maxPlayers: r.options.maxPlayers,
        hasPassword: meta.hasPassword,
        source: 'ws',
      });
    }
  }
  for (const [code, entry] of lanRaceRooms.entries()) {
    if (entry.room.status === 'waiting') {
      const host = entry.room.players.find((p) => p.role === 'host');
      list.push({
        code,
        gameId: entry.room.gameId as LanGameId,
        hostName: host?.name ?? 'Host',
        playersCount: entry.room.players.length,
        maxPlayers: entry.room.maxPlayers,
        hasPassword: Boolean(entry.password),
        source: 'ws',
      });
    }
  }
  return list;
}

function broadcastLanDiscoveredRooms() {
  const rooms = getLanOpenRooms();
  for (const [sock, meta] of lanSockets.entries()) {
    if (!meta.roomCode && sock.readyState === sock.OPEN) {
      sendWs(sock, { type: 'lan_rooms', rooms });
    }
  }
}

function broadcastLanRoom(code: string) {
  const uno = lanUnoRooms.getRoom(code);
  if (uno) {
    const lobby = sanitizeUnoLobby(uno);
    for (const [sock, meta] of lanSockets.entries()) {
      if (meta.roomCode === code && meta.playerId && sock.readyState === sock.OPEN) {
        sendWs(sock, {
          type: 'lan_state',
          gameId: 'uno-no-mercy',
          unoRoom: lobby,
          unoGame: uno.game ? sanitizeUnoStateForPlayer(uno.game, meta.playerId) : null,
          raceRoom: null,
        });
      }
    }
    broadcastLanDiscoveredRooms();
    return;
  }

  const race = lanRaceRooms.get(code);
  if (race) {
    const sanitized: GameRoom = {
      ...race.room,
      state: sanitizeRoomStateForClient(race.room),
    };
    for (const [sock, meta] of lanSockets.entries()) {
      if (meta.roomCode === code && sock.readyState === sock.OPEN) {
        sendWs(sock, {
          type: 'lan_state',
          gameId: race.room.gameId as LanGameId,
          unoRoom: null,
          unoGame: null,
          raceRoom: sanitized,
        });
      }
    }
    broadcastLanDiscoveredRooms();
  }
}

function detachLanSocket(ws: WebSocket, notifyLeave = false) {
  const meta = lanSockets.get(ws);
  if (!meta || !meta.roomCode || !meta.playerId) return;
  const { roomCode, gameId, playerId } = meta;
  meta.roomCode = null;
  meta.gameId = null;

  if (gameId === 'uno-no-mercy') {
    const updated = lanUnoRooms.leaveRoom(roomCode, playerId);
    if (!updated) {
      lanUnoList.delete(roomCode);
      broadcastLanDiscoveredRooms();
    } else {
      broadcastLanRoom(roomCode);
    }
  } else {
    const entry = lanRaceRooms.get(roomCode);
    if (entry) {
      const { room } = entry;
      if (room.status === 'active') {
        forfeitRacePlayer(room, playerId);
      }
      room.players = room.players.filter((p) => p.playerId !== playerId);
      if (room.players.length === 0) {
        lanRaceRooms.delete(roomCode);
        broadcastLanDiscoveredRooms();
      } else {
        if (!room.players.some((p) => p.role === 'host')) {
          room.players[0].role = 'host';
          room.players[0].ready = true;
        }
        broadcastLanRoom(roomCode);
      }
    }
  }

  if (notifyLeave && ws.readyState === ws.OPEN) {
    sendWs(ws, { type: 'lan_left' });
  }
}

lanWss.on('connection', (ws) => {
  lanSockets.set(ws, { roomCode: null, gameId: null, playerId: null });
  sendWs(ws, { type: 'lan_rooms', rooms: getLanOpenRooms() });

  ws.on('message', (raw) => {
    let msg: Record<string, unknown>;
    try {
      msg = JSON.parse(String(raw));
    } catch {
      sendWs(ws, { type: 'lan_error', error: 'Invalid LAN message payload.' });
      return;
    }

    const kind = String(msg.type ?? '');
    const meta = lanSockets.get(ws);
    if (!meta) return;

    if (kind === 'lan_ping') {
      sendWs(ws, { type: 'lan_pong', timestamp: Date.now() });
      return;
    }

    if (kind === 'lan_list_rooms') {
      sendWs(ws, { type: 'lan_rooms', rooms: getLanOpenRooms() });
      return;
    }

    if (kind === 'lan_create_room') {
      const gameId = String(msg.gameId ?? '') as LanGameId;
      const playerId = String(msg.playerId ?? '').trim();
      const playerName = String(msg.playerName ?? 'Host').trim().slice(0, 20) || 'Host';
      const password = typeof msg.password === 'string' && msg.password.trim() ? msg.password.trim().slice(0, 32) : undefined;
      if (!playerId || !['uno-no-mercy', 'cross-math', 'sliding-puzzle'].includes(gameId)) {
        sendWs(ws, { type: 'lan_error', error: 'Unsupported LAN game or missing player ID.' });
        return;
      }

      detachLanSocket(ws);
      meta.playerId = playerId;

      if (gameId === 'uno-no-mercy') {
        const created = lanUnoRooms.createRoom({
          playerId,
          playerName,
          password,
          options: (msg.unoOptions as Record<string, unknown> | undefined) ?? undefined,
        });
        if (!created.ok) {
          sendWs(ws, { type: 'lan_error', error: created.error });
          return;
        }
        lanUnoList.set(created.room.code, {
          code: created.room.code,
          hostName: playerName,
          hasPassword: Boolean(password),
        });
        meta.roomCode = created.room.code;
        meta.gameId = 'uno-no-mercy';
        broadcastLanRoom(created.room.code);
        return;
      }

      let code = generateRoomCode();
      while (lanRaceRooms.has(code) || lanUnoRooms.getRoom(code)) {
        code = generateRoomCode();
      }
      const raceOptions = (msg.raceOptions as RoomOptions | undefined) ?? {};
      const room: GameRoom = {
        code,
        gameId,
        isPrivate: true,
        maxPlayers: getMaxPlayersForGame(gameId),
        options: raceOptions,
        status: 'waiting',
        countdown: 0,
        players: [
          {
            playerId,
            name: playerName,
            role: 'host',
            ready: true,
            connected: true,
            joinedAt: Date.now(),
          },
        ],
        winnerRole: null,
        rematchVotes: [],
        state: createInitialGameState(gameId, raceOptions),
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
      lanRaceRooms.set(code, { room, password: password ?? null });
      meta.roomCode = code;
      meta.gameId = gameId;
      broadcastLanRoom(code);
      return;
    }

    if (kind === 'lan_join_room') {
      const code = String(msg.code ?? '').trim().toUpperCase();
      const playerId = String(msg.playerId ?? '').trim();
      const playerName = String(msg.playerName ?? 'Player').trim().slice(0, 20) || 'Player';
      const password = typeof msg.password === 'string' ? msg.password.trim() : '';
      if (!code || !playerId) {
        sendWs(ws, { type: 'lan_error', error: 'Room code and player ID are required.' });
        return;
      }

      detachLanSocket(ws);
      meta.playerId = playerId;

      const unoRoom = lanUnoRooms.getRoom(code);
      if (unoRoom) {
        const joined = lanUnoRooms.joinRoom({ code, playerId, playerName, password });
        if (!joined.ok) {
          sendWs(ws, { type: 'lan_error', error: joined.error });
          return;
        }
        meta.roomCode = joined.room.code;
        meta.gameId = 'uno-no-mercy';
        broadcastLanRoom(joined.room.code);
        return;
      }

      const raceEntry = lanRaceRooms.get(code);
      if (!raceEntry) {
        sendWs(ws, { type: 'lan_error', error: 'LAN room not found. Check the code or Wi-Fi connection.' });
        return;
      }
      if (raceEntry.password && raceEntry.password !== password) {
        sendWs(ws, { type: 'lan_error', error: 'Incorrect room password.' });
        return;
      }
      const { room } = raceEntry;
      const existing = room.players.find((p) => p.playerId === playerId);
      if (existing) {
        existing.connected = true;
        existing.name = playerName;
      } else {
        if (room.status !== 'waiting') {
          sendWs(ws, { type: 'lan_error', error: 'Race already started in this LAN room.' });
          return;
        }
        if (room.players.length >= room.maxPlayers) {
          sendWs(ws, { type: 'lan_error', error: 'LAN room is full.' });
          return;
        }
        room.players.push({
          playerId,
          name: playerName,
          role: 'guest',
          ready: false,
          connected: true,
          joinedAt: Date.now(),
        });
      }
      meta.roomCode = code;
      meta.gameId = room.gameId as LanGameId;
      broadcastLanRoom(code);
      return;
    }

    if (kind === 'lan_leave_room') {
      detachLanSocket(ws, true);
      return;
    }

    if (!meta.roomCode || !meta.playerId || !meta.gameId) {
      sendWs(ws, { type: 'lan_error', error: 'Join or host a LAN room first.' });
      return;
    }

    const { roomCode, gameId, playerId } = meta;

    if (gameId === 'uno-no-mercy') {
      if (kind === 'lan_toggle_ready') {
        const res = lanUnoRooms.toggleReady(roomCode, playerId);
        if (!res.ok) sendWs(ws, { type: 'lan_error', error: res.error });
        else broadcastLanRoom(roomCode);
        return;
      }
      if (kind === 'lan_update_options') {
        const res = lanUnoRooms.updateOptions(
          roomCode,
          playerId,
          (msg.unoOptions as Record<string, unknown> | undefined) ?? {},
        );
        if (!res.ok) sendWs(ws, { type: 'lan_error', error: res.error });
        else broadcastLanRoom(roomCode);
        return;
      }
      if (kind === 'lan_kick_player') {
        const targetId = String(msg.targetId ?? '');
        const res = lanUnoRooms.kickPlayer(roomCode, playerId, targetId);
        if (!res.ok) {
          sendWs(ws, { type: 'lan_error', error: res.error });
          return;
        }
        for (const [sock, sMeta] of lanSockets.entries()) {
          if (sMeta.roomCode === roomCode && sMeta.playerId === res.kickedId) {
            sMeta.roomCode = null;
            sMeta.gameId = null;
            sendWs(sock, { type: 'lan_kicked', reason: 'Removed by LAN Host.' });
          }
        }
        broadcastLanRoom(roomCode);
        return;
      }
      if (kind === 'lan_start_match') {
        const res = lanUnoRooms.startMatch(roomCode, playerId);
        if (!res.ok) sendWs(ws, { type: 'lan_error', error: res.error });
        else broadcastLanRoom(roomCode);
        return;
      }
      if (kind === 'lan_play_again') {
        const res = lanUnoRooms.playAgain(roomCode, playerId);
        if (!res.ok) sendWs(ws, { type: 'lan_error', error: res.error });
        else broadcastLanRoom(roomCode);
        return;
      }
      if (kind === 'lan_game_action') {
        const res = lanUnoRooms.applyGameAction(
          roomCode,
          playerId,
          (msg.action as Record<string, unknown> | undefined) ?? {},
        );
        if (!res.ok) sendWs(ws, { type: 'lan_error', error: res.error });
        else broadcastLanRoom(roomCode);
        return;
      }
      return;
    }

    // Cross Math & Sliding Puzzle LAN rooms
    const raceEntry = lanRaceRooms.get(roomCode);
    if (!raceEntry) {
      sendWs(ws, { type: 'lan_error', error: 'LAN room closed.' });
      return;
    }
    const { room } = raceEntry;
    const actor = room.players.find((p) => p.playerId === playerId);
    if (!actor) return;

    if (kind === 'lan_toggle_ready') {
      if (room.status === 'waiting') {
        actor.ready = !actor.ready;
        broadcastLanRoom(roomCode);
      }
      return;
    }

    if (kind === 'lan_update_options') {
      if (actor.role !== 'host' || room.status !== 'waiting') return;
      const patch = (msg.raceOptions as RoomOptions | undefined) ?? {};
      room.options = { ...(room.options ?? {}), ...patch };
      room.state = createInitialGameState(room.gameId, room.options);
      broadcastLanRoom(roomCode);
      return;
    }

    if (kind === 'lan_kick_player') {
      if (actor.role !== 'host' || room.status !== 'waiting') return;
      const targetId = String(msg.targetId ?? '');
      if (!targetId || targetId === playerId) return;
      room.players = room.players.filter((p) => p.playerId !== targetId);
      for (const [sock, sMeta] of lanSockets.entries()) {
        if (sMeta.roomCode === roomCode && sMeta.playerId === targetId) {
          sMeta.roomCode = null;
          sMeta.gameId = null;
          sendWs(sock, { type: 'lan_kicked', reason: 'Removed by LAN Host.' });
        }
      }
      broadcastLanRoom(roomCode);
      return;
    }

    if (kind === 'lan_start_match') {
      if (actor.role !== 'host') {
        sendWs(ws, { type: 'lan_error', error: 'Only host can start the LAN race.' });
        return;
      }
      if (room.players.length < 2) {
        sendWs(ws, { type: 'lan_error', error: 'Need at least 2 players to start.' });
        return;
      }
      room.state = createInitialGameState(room.gameId, room.options ?? {});
      initializeRaceRun(room);
      room.status = 'active';
      broadcastLanRoom(roomCode);
      return;
    }

    if (kind === 'lan_play_again') {
      if (actor.role !== 'host') return;
      room.state = createInitialGameState(room.gameId, room.options ?? {});
      initializeRaceRun(room);
      room.status = 'active';
      room.winnerRole = null;
      broadcastLanRoom(roomCode);
      return;
    }

    if (kind === 'lan_game_action') {
      const action = (msg.action as Record<string, unknown> | undefined) ?? {};
      if (action.type === 'cross_math_solve' && room.gameId === 'cross-math') {
        const placements = Array.isArray(action.placements)
          ? (action.placements as { r: number; c: number; value: number }[])
          : [];
        const res = submitCrossMathSolve(room, playerId, placements);
        if (!res.ok) sendWs(ws, { type: 'lan_error', error: res.error ?? 'Invalid submission' });
        else broadcastLanRoom(roomCode);
      } else if (action.type === 'sliding_solve' && room.gameId === 'sliding-puzzle') {
        const moveIndices = Array.isArray(action.moveIndices)
          ? (action.moveIndices as number[])
          : [];
        const res = submitSlidingSolve(room, playerId, moveIndices);
        if (!res.ok) sendWs(ws, { type: 'lan_error', error: res.error ?? 'Invalid submission' });
        else broadcastLanRoom(roomCode);
      }
      void (null as unknown as CrossMathRaceState | SlidingPuzzleRaceState);
    }
  });

  ws.on('close', () => {
    detachLanSocket(ws, false);
    lanSockets.delete(ws);
  });
});

server.on('upgrade', (req, socket, head) => {
  try {
    const pathname = new URL(req.url ?? '/', 'http://localhost').pathname;
    if (pathname === '/ws/uno') {
      unoWss.handleUpgrade(req, socket, head, (ws) => {
        unoWss.emit('connection', ws, req);
      });
    } else if (pathname === '/ws/voice') {
      voiceWss.handleUpgrade(req, socket, head, (ws) => {
        voiceWss.emit('connection', ws, req);
      });
    } else if (pathname === '/ws/lan') {
      lanWss.handleUpgrade(req, socket, head, (ws) => {
        lanWss.emit('connection', ws, req);
      });
    }
  } catch {
    socket.destroy();
  }
});

setInterval(() => {
  const changed = unoRooms.tickTimers(Date.now());
  for (const room of changed) {
    broadcastUnoRoom(room);
  }
  const lanChanged = lanUnoRooms.tickTimers(Date.now());
  for (const room of lanChanged) {
    broadcastLanRoom(room.code);
  }
}, 500);

async function startServer() {
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ws: { server, path: '/vite-hmr' },
        hmr: process.env.DISABLE_HMR === 'true' ? false : { server, path: '/vite-hmr' },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir, { redirect: false }));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`ARCADEHUB dev/static server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();

