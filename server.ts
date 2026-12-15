import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { Chess } from 'chess.js';
import { z } from 'zod';
import { evaluateBoard } from './src/games/chessAiEngine.ts';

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
