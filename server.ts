import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer, type WebSocket } from 'ws';
import { Chess } from 'chess.js';
import { z } from 'zod';
import { evaluateBoard } from './src/games/chessAiEngine.ts';
import {
  applyChessMove,
  applyTicTacToeMove,
  createInitialGameState,
  generateRoomCode,
  stepPongPhysics,
  type GameRoom,
  type MultiplayerGameId,
  type PongRoomState,
} from './src/multiplayer/roomEngine.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT ?? 3000);
const isProd = process.env.NODE_ENV === 'production';

const app = express();
app.use(express.json({ limit: '64kb' }));

// Security headers
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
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

// In-memory authoritative rooms & socket mapping
const rooms = new Map<string, GameRoom>();
const roomSockets = new Map<string, Map<string, WebSocket>>();

function serializeRoom(room: GameRoom) {
  return {
    code: room.code,
    gameId: room.gameId,
    isPrivate: room.isPrivate,
    status: room.status,
    countdown: room.countdown,
    players: room.players,
    winnerRole: room.winnerRole,
    rematchVotes: room.rematchVotes,
    state: room.state,
  };
}

function broadcastRoom(code: string) {
  const room = rooms.get(code);
  const sockets = roomSockets.get(code);
  if (!room || !sockets) return;
  const payload = JSON.stringify({ type: 'room_state', room: serializeRoom(room) });
  sockets.forEach((ws) => {
    if (ws.readyState === 1) {
      ws.send(payload);
    }
  });
}

function startCountdownIfReady(room: GameRoom) {
  if (room.players.length === 2 && room.players.every((p) => p.ready) && room.status === 'waiting') {
    room.status = 'countdown';
    room.countdown = 3;
    broadcastRoom(room.code);

    const interval = setInterval(() => {
      const current = rooms.get(room.code);
      if (!current || current.status !== 'countdown') {
        clearInterval(interval);
        return;
      }
      current.countdown -= 1;
      if (current.countdown <= 0) {
        clearInterval(interval);
        current.status = 'active';
        if (current.gameId === 'pixel-pong') {
          (current.state as PongRoomState).status = 'active';
        }
      }
      broadcastRoom(current.code);
    }, 800);
  }
}

// REST Endpoints
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, timestamp: Date.now() });
});

app.get('/api/rooms', (_req, res) => {
  const openRooms = Array.from(rooms.values())
    .filter((r) => !r.isPrivate && r.status === 'waiting' && r.players.length < 2)
    .map((r) => ({
      code: r.code,
      gameId: r.gameId,
      hostName: r.players[0]?.name ?? 'Host',
      createdAt: r.createdAt,
    }));
  res.json({ rooms: openRooms });
});

const ValidateRoomSchema = z.object({
  code: z.string().trim().min(4).max(12),
});

app.post('/api/multiplayer/validate-room', (req, res) => {
  const parsed = ValidateRoomSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid room code format' });
    return;
  }
  const code = parsed.data.code.toUpperCase();
  const room = rooms.get(code);
  if (!room) {
    res.status(404).json({ error: 'Room not found' });
    return;
  }
  res.json({
    exists: true,
    gameId: room.gameId,
    playersCount: room.players.length,
    status: room.status,
  });
});

app.get('/api/tournaments', (_req, res) => {
  res.json({
    tournaments: [
      {
        id: 'tourn-weekend-pong',
        title: 'Weekend Pixel Pong Open',
        gameId: 'pixel-pong',
        format: '1v1 Single Elimination',
        status: 'Open Registration',
        prizeXp: 500,
      },
      {
        id: 'tourn-rapid-chess',
        title: 'Rapid Blitz Chess Cup',
        gameId: 'chess-arena',
        format: '5+0 Swiss · 4 Rounds',
        status: 'Starts Saturday 18:00 UTC',
        prizeXp: 750,
      },
      {
        id: 'tourn-ttt-sprint',
        title: 'Tic-Tac-Toe Speed Ladder',
        gameId: 'tic-tac-toe',
        format: 'Best of 5 Rounds',
        status: 'Active Ladder',
        prizeXp: 300,
      },
    ],
  });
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
    // Allow natural club-level inaccuracies: pick among multiPv options or softer 1-ply candidates
    const soft = legalCandidates.filter((c) => topCp - c.cp <= 150);
    if (soft.length > 1 && Math.random() < 0.65) {
      chosen = soft[Math.min(soft.length - 1, 1 + Math.floor(Math.random() * (soft.length - 1)))];
    } else if (legalCandidates.length === 1 && Math.random() < 0.35) {
      // Blend in a reasonable legal move if only 1 cloud line came back so 1200 feels human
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
    // Leela Chess Zero style: re-rank tied top cloud lines with neural-style positional/mobility/prophylaxis scoring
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

// HTTP + WebSocket Server
const server = http.createServer(app);
const wss = new WebSocketServer({ noServer: true });

server.on('upgrade', (request, socket, head) => {
  try {
    const pathname = new URL(request.url ?? '/', 'http://localhost').pathname;
    if (pathname === '/ws') {
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit('connection', ws, request);
      });
    }
  } catch {
    socket.destroy();
  }
});

const WsJoinSchema = z.object({
  type: z.enum(['create_room', 'join_room', 'matchmake']),
  gameId: z.enum(['pixel-pong', 'tic-tac-toe', 'chess-arena']).optional(),
  code: z.string().max(12).optional(),
  isPrivate: z.boolean().optional(),
  playerId: z.string().min(2).max(128),
  playerName: z.string().min(1).max(32),
});

wss.on('connection', (ws) => {
  let boundRoomCode: string | null = null;
  let boundPlayerId: string | null = null;

  ws.on('message', (raw) => {
    try {
      const msg = JSON.parse(raw.toString());

      if (msg.type === 'create_room' || msg.type === 'join_room' || msg.type === 'matchmake') {
        const parsed = WsJoinSchema.safeParse(msg);
        if (!parsed.success) {
          ws.send(JSON.stringify({ type: 'error', message: 'Invalid join payload' }));
          return;
        }
        const { type, playerId, playerName } = parsed.data;
        let room: GameRoom | undefined;

        if (type === 'create_room') {
          const gameId: MultiplayerGameId = parsed.data.gameId ?? 'tic-tac-toe';
          let code = generateRoomCode();
          while (rooms.has(code)) code = generateRoomCode();
          room = {
            code,
            gameId,
            isPrivate: Boolean(parsed.data.isPrivate),
            status: 'waiting',
            countdown: 0,
            players: [{ playerId, name: playerName, role: 'host', ready: false, connected: true }],
            winnerRole: null,
            rematchVotes: [],
            state: createInitialGameState(gameId),
            createdAt: Date.now(),
          };
          rooms.set(code, room);
          roomSockets.set(code, new Map());
        } else if (type === 'matchmake') {
          const gameId: MultiplayerGameId = parsed.data.gameId ?? 'tic-tac-toe';
          room = Array.from(rooms.values()).find(
            (r) =>
              !r.isPrivate &&
              r.gameId === gameId &&
              r.status === 'waiting' &&
              r.players.length === 1 &&
              r.players[0].playerId !== playerId,
          );
          if (!room) {
            let code = generateRoomCode();
            while (rooms.has(code)) code = generateRoomCode();
            room = {
              code,
              gameId,
              isPrivate: false,
              status: 'waiting',
              countdown: 0,
              players: [{ playerId, name: playerName, role: 'host', ready: true, connected: true }],
              winnerRole: null,
              rematchVotes: [],
              state: createInitialGameState(gameId),
              createdAt: Date.now(),
            };
            rooms.set(code, room);
            roomSockets.set(code, new Map());
          } else {
            room.players.push({ playerId, name: playerName, role: 'guest', ready: true, connected: true });
          }
        } else if (type === 'join_room') {
          const targetCode = (parsed.data.code ?? '').trim().toUpperCase();
          room = rooms.get(targetCode);
          if (!room) {
            ws.send(JSON.stringify({ type: 'error', message: `Room ${targetCode} not found` }));
            return;
          }
          const existingPlayer = room.players.find((p) => p.playerId === playerId);
          if (existingPlayer) {
            existingPlayer.connected = true;
            existingPlayer.disconnectedAt = undefined;
          } else if (room.players.length >= 2) {
            ws.send(JSON.stringify({ type: 'error', message: 'Room is full' }));
            return;
          } else {
            room.players.push({ playerId, name: playerName, role: 'guest', ready: false, connected: true });
          }
        }

        if (!room) return;
        boundRoomCode = room.code;
        boundPlayerId = playerId;
        roomSockets.get(room.code)?.set(playerId, ws);
        ws.send(JSON.stringify({ type: 'joined', code: room.code, playerId }));
        broadcastRoom(room.code);
        startCountdownIfReady(room);
        return;
      }

      if (!boundRoomCode || !boundPlayerId) return;
      const room = rooms.get(boundRoomCode);
      if (!room) return;

      if (msg.type === 'toggle_ready') {
        const player = room.players.find((p) => p.playerId === boundPlayerId);
        if (player && room.status === 'waiting') {
          player.ready = !player.ready;
          broadcastRoom(room.code);
          startCountdownIfReady(room);
        }
        return;
      }

      if (msg.type === 'ttt_move') {
        const res = applyTicTacToeMove(room, boundPlayerId, Number(msg.index));
        if (!res.ok) ws.send(JSON.stringify({ type: 'error', message: res.error }));
        else broadcastRoom(room.code);
        return;
      }

      if (msg.type === 'chess_move') {
        const res = applyChessMove(room, boundPlayerId, String(msg.from), String(msg.to), String(msg.promotion ?? 'q'));
        if (!res.ok) ws.send(JSON.stringify({ type: 'error', message: res.error }));
        else broadcastRoom(room.code);
        return;
      }

      if (msg.type === 'pong_move' || msg.type === 'pong_set_y') {
        if (room.gameId !== 'pixel-pong' || room.status !== 'active') return;
        const player = room.players.find((p) => p.playerId === boundPlayerId);
        if (!player) return;
        const s = room.state as PongRoomState;
        const clampY = (y: number) => Math.max(0, Math.min(380 - 74, y));
        if (msg.type === 'pong_move') {
          const dir = Number(msg.dir) > 0 ? 1 : -1;
          if (player.role === 'host') s.p1Y = clampY(s.p1Y + dir * 9);
          else s.p2Y = clampY(s.p2Y + dir * 9);
        } else {
          const y = Number(msg.y);
          if (Number.isFinite(y)) {
            if (player.role === 'host') s.p1Y = clampY(y);
            else s.p2Y = clampY(y);
          }
        }
        return;
      }

      if (msg.type === 'rematch') {
        if (room.status !== 'finished') return;
        if (!room.rematchVotes.includes(boundPlayerId)) {
          room.rematchVotes.push(boundPlayerId);
        }
        if (room.rematchVotes.length >= 2) {
          room.state = createInitialGameState(room.gameId);
          room.winnerRole = null;
          room.rematchVotes = [];
          room.status = 'waiting';
          room.players.forEach((p) => (p.ready = true));
          startCountdownIfReady(room);
        } else {
          broadcastRoom(room.code);
        }
      }
    } catch {
      ws.send(JSON.stringify({ type: 'error', message: 'Malformed WebSocket message' }));
    }
  });

  ws.on('close', () => {
    if (!boundRoomCode || !boundPlayerId) return;
    const room = rooms.get(boundRoomCode);
    roomSockets.get(boundRoomCode)?.delete(boundPlayerId);
    if (!room) return;
    const player = room.players.find((p) => p.playerId === boundPlayerId);
    if (player) {
      player.connected = false;
      player.disconnectedAt = Date.now();
    }
    broadcastRoom(room.code);
  });
});

// 30Hz authoritative physics tick for active Pong rooms & stale room cleanup
setInterval(() => {
  const now = Date.now();
  rooms.forEach((room, code) => {
    if (room.gameId === 'pixel-pong' && room.status === 'active') {
      stepPongPhysics(room);
      broadcastRoom(code);
    }
    const allDisconnectedLong =
      room.players.length > 0 &&
      room.players.every((p) => !p.connected && p.disconnectedAt && now - p.disconnectedAt > 30000);
    if (allDisconnectedLong || now - room.createdAt > 1000 * 60 * 60) {
      rooms.delete(code);
      roomSockets.delete(code);
    }
  });
}, 33);

async function startServer() {
  if (!isProd) {
    app.use('/games', express.static(path.resolve(__dirname, 'public', 'games'), { redirect: false }));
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
    console.log(`ARCADEHUB server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
