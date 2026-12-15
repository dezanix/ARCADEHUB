# ARCADEHUB

**Play Anywhere. Compete Everywhere.**

ARCADEHUB is an offline-first browser gaming platform styled in a bold **Neobrutalist** arcade aesthetic. It pairs **14 built-in native games** and **8 verified open-source HTML5 titles** with local IndexedDB save states, Service Worker offline bundle caching, custom cursor themes, and real-time WebSocket 1v1 multiplayer.

---

## Features

- **22 Offline-Ready Browser Games**: 14 native React/Canvas games built specifically for ARCADEHUB plus 8 MIT-licensed open-source HTML5 titles running inside a sandboxed Neobrutalist cabinet iframe adapter.
- **Offline-First PWA**: Workbox Service Worker precaching (`vite-plugin-pwa`), IndexedDB (`Dexie`), and Cache Storage allow individual games or the Essential Pack to run cleanly without internet connectivity.
- **Real-Time 1v1 Multiplayer**: Server-authoritative WebSocket rooms (`/ws`) with matchmaking, private 6-character room codes, ready countdowns, and rematch voting for **Pixel Pong**, **Tic-Tac-Toe Arena**, and **Chess Arena**.
- **Chess AI Engine Tiers**: Play against selectable difficulty profiles (`1200`, `1500`, `1800`, `2100` Elo, and `Lc0-BT4` style evaluation) powered by `/api/chess/engine` with local fallback when offline.
- **Progression, Achievements & Cloud Sync**: XP/leveling, local leaderboards, unlockable achievements, and optional Firebase Authentication + Firestore sync.
- **Neobrutalist UI & Custom Cursors**: High-contrast `#171717` hard borders, crisp drop shadows, synthesized Web Audio sound effects (`soundFx`), and selectable Neobrutalist cursor sets in **Settings**.

---

## Game Library (22 Playable Titles)

### Native ARCADEHUB Engines (14 Games)

| Game | Genre | Players | Highlights |
| --- | --- | --- | --- |
| **Snake Rush** | Arcade | 1P | Progressive speed ramps, combo pickups, custom snake head design |
| **Pixel Pong** | Sports | 1P / 2P / Online 1v1 | Adaptive AI, local 2P split controls, 30Hz server-authoritative WebSocket 1v1 |
| **Tic-Tac-Toe Arena** | Strategy | 1P / 2P / Online 1v1 | Minimax AI tiers, local pass-and-play, private online rooms |
| **Space Blaster** | Shooter | 1P | Wave-based starfighter, dual-cannon/shield drops, boss encounters |
| **Block Master** | Puzzle | 1P | 10×20 falling blocks with wall-kick rotation & ghost preview |
| **Chess Arena** | Strategy | 1P / 2P / Online 1v1 | Powered by `chess.js`, piece/side selection, unlimited & 30m clocks, Elo/Lc0 AI, online 1v1 |
| **Pixel Runner** | Runner | 1P | Endless side-scroller with procedural hazards & coin multipliers |
| **Mine Hunter** | Logic | 1P | Safe first click, flood-fill reveal, flag toggle, 3 grid sizes |
| **Number Merge** | Puzzle | 1P | 2048-style grid merging with single-step undo & swipe controls |
| **Memory Match** | Puzzle | 1P | 4×4, 4×5, and 6×6 card-matching boards with personal records |
| **Brick Breaker** | Arcade | 1P | Multi-stage levels, multi-ball & wide-paddle power-ups |
| **Sudoku Master** | Logic | 1P | Guaranteed unique-solution 9×9 generator, pencil notes, hints, conflict highlights |
| **15 Sliding Puzzle** | Puzzle | 1P | Guaranteed-solvable 3×3 / 4×4 / 5×5 boards, multi-tile row shifts, undo, keyboard & swipe |
| **Klondike Solitaire** | Strategy | 1P | Draw 1 & Draw 3 modes, drag/tap/double-click moves, hints, undo, auto-complete |

### Integrated Open-Source HTML5 Games (8 Games — Sandboxed Cabinet)

All third-party HTML5 titles and their local dependencies (Phaser 4 runtime, fonts, and bundles) are self-hosted under `public/games/` with zero external runtime CDN dependencies:

| Game | Genre | License | Original Author & Source |
| --- | --- | --- | --- |
| **Neon Pinball** | Arcade | MIT | TM Hospitality Strategies · [TMHSDigital/GH-Arcade](https://github.com/TMHSDigital/GH-Arcade) |
| **Neon Golf** | Sports | MIT | TM Hospitality Strategies · [TMHSDigital/GH-Arcade](https://github.com/TMHSDigital/GH-Arcade) |
| **Neon Tanks** | Shooter | MIT | TM Hospitality Strategies · [TMHSDigital/GH-Arcade](https://github.com/TMHSDigital/GH-Arcade) |
| **Neon Lander** | Arcade | MIT | TM Hospitality Strategies · [TMHSDigital/GH-Arcade](https://github.com/TMHSDigital/GH-Arcade) |
| **Neon Nonogram** | Logic | MIT | TM Hospitality Strategies · [TMHSDigital/GH-Arcade](https://github.com/TMHSDigital/GH-Arcade) |
| **Neon Circuit** | Puzzle | MIT | TM Hospitality Strategies · [TMHSDigital/GH-Arcade](https://github.com/TMHSDigital/GH-Arcade) |
| **Aim Trainer** | Shooter | MIT | Jeffrey Hamilton · [JeffreyHamilton6399/arcadia](https://github.com/JeffreyHamilton6399/arcadia) |
| **Reaction Time** | Logic | MIT | Jeffrey Hamilton · [JeffreyHamilton6399/arcadia](https://github.com/JeffreyHamilton6399/arcadia) |

---

## Tech Stack

- **Frontend**: React 19, TypeScript, Vite 8, Tailwind CSS v4, React Router v7, Zustand, TanStack Query, Lucide Icons, Motion
- **Offline & Storage**: Vite PWA (`vite-plugin-pwa` / Workbox), Dexie (IndexedDB), Cache Storage API
- **Backend & Real-Time**: Node.js, Express, `ws` WebSockets, Zod, `tsx`
- **Game & Rules Engines**: `chess.js`, custom Canvas/React game engines, `ArcadeGameSDK` lifecycle bridge
- **Testing**: Vitest

---

## Project Structure

```text
├── public/
│   └── games/                  # Self-hosted open-source HTML5 bundles, shared assets & LICENSE.txt
├── src/
│   ├── components/             # Layout, GameCard, Bespoke SVG GameArtwork, Neobrutalist primitives
│   ├── games/                  # 14 native game components, ExternalIframeGameAdapter, catalog & registry
│   ├── lib/                    # Custom cursor manager, Firebase client helpers
│   ├── multiplayer/            # Server-authoritative room state & Pong/Chess/Tic-Tac-Toe physics
│   ├── offline/                # Dexie DB & Cache Storage download manager
│   ├── pages/                  # Home, Explore, Game Details, Arena, Offline Library, Multiplayer, Settings, Profile
│   ├── sdk/                    # ArcadeGameSDK lifecycle hooks & Web Audio soundFx synthesizer
│   └── store/                  # Zustand global arcade state
├── tests/
│   └── arcadehub.test.ts       # Catalog, asset integrity, multiplayer, Sudoku, Chess, Sliding Puzzle & Solitaire tests
├── server.ts                   # Express API + WebSocket multiplayer server + Vite dev middleware
└── vite.config.ts              # Vite + Workbox PWA configuration
```

---

## Getting Started

### Prerequisites

- **Node.js** `>= 20`
- **npm** (or `bun`)

### Installation

```bash
git clone <your-repository-url>
cd arcadehub
npm install
```

### Environment Variables

Copy `.env.example` to `.env` if needed for deployment or optional AI/cloud features:

```bash
cp .env.example .env
```

### Development Server

Starts Express, the WebSocket server (`/ws`), and Vite middleware on port `3000`:

```bash
npm run dev
```

Open `http://localhost:3000` in your browser.

### Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Run full-stack Express + WebSocket + Vite dev server on port 3000 |
| `npm run build` | Build production frontend & Workbox Service Worker into `dist/` |
| `npm start` | Start production server (`NODE_ENV=production` serves `dist/`) |
| `npm run lint` | Run TypeScript type check (`tsc --noEmit`) |
| `npm test` | Run Vitest test suite (`tests/arcadehub.test.ts`) |
| `npm run preview` | Preview built Vite bundle |

---

## Third-Party Attributions & Licenses

- **Native ARCADEHUB Modules**: Built for ARCADEHUB (`Apache-2.0`).
- **Chess Arena**: Uses [`chess.js`](https://github.com/jhlywa/chess.js) (`BSD-2-Clause`).
- **GH-Arcade Titles**: Licensed under `MIT` (`Copyright (c) 2026 TM Hospitality Strategies`), bundling local `Press Start 2P` and `Space Grotesk` fonts under `SIL OFL 1.1` and Phaser 4 (`MIT`).
- **Arcadia Titles**: Licensed under `MIT` (`Copyright (c) 2026 Jeffrey Hamilton`).
- Each imported game folder inside `public/games/<slug>/` retains its original `LICENSE.txt`, and full attribution is surfaced directly inside the in-game cabinet drawer and Game Details pages.
