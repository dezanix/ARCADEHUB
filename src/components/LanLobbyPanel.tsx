import React, { useState } from 'react';
import {
  CheckCircle2,
  Copy,
  Check,
  Crown,
  Loader2,
  Lock,
  Play,
  QrCode,
  Radio,
  RefreshCw,
  Sliders,
  UserMinus,
  Users,
  Wifi,
} from 'lucide-react';
import {
  createDefaultUnoOptions,
  type UnoMatchOptions,
  type UnoRuleset,
} from '../games/unoNoMercyEngine';
import type { CrossDifficulty } from '../games/crossMathEngine';
import type { PuzzleSize } from '../games/slidingPuzzleEngine';
import type { RoomOptions } from '../multiplayer/roomEngine';
import { LAN_GAME_LABELS, type LanGameId } from '../multiplayer/lanEngine';
import type { UseLanRoomResult } from '../multiplayer/useLanRoom';
import { LanQrDisplay, LanQrScanner } from './LanQrTools';

interface LanLobbyPanelProps {
  lan: UseLanRoomResult;
  myPlayerId: string;
  fixedGameId?: LanGameId;
  onBack?: () => void;
}

export const LanLobbyPanel: React.FC<LanLobbyPanelProps> = ({
  lan,
  myPlayerId,
  fixedGameId,
  onBack,
}) => {
  const [selectedGame, setSelectedGame] = useState<LanGameId>(fixedGameId ?? 'uno-no-mercy');
  const [subTab, setSubTab] = useState<'host' | 'join'>('host');
  const [joinMethod, setJoinMethod] = useState<'code' | 'qr'>('qr');
  const [password, setPassword] = useState('');
  const [joinCode, setJoinCode] = useState('');
  const [joinPassword, setJoinPassword] = useState('');
  const [customServerUrl, setCustomServerUrl] = useState('');
  const [copiedCode, setCopiedCode] = useState(false);

  const [unoOpts, setUnoOpts] = useState<UnoMatchOptions>(() =>
    createDefaultUnoOptions({ maxPlayers: 10, ruleset: 'official', turnTimerSec: 25 }),
  );
  const [crossDifficulty, setCrossDifficulty] = useState<CrossDifficulty>('medium');
  const [slidingSize, setSlidingSize] = useState<PuzzleSize>(4);

  const targetGame = fixedGameId ?? selectedGame;

  const copyRoomCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      // ignore
    }
  };

  // === ACTIVE WAITING LOBBY ===
  if (lan.roomCode && (lan.unoRoom || lan.raceRoom)) {
    const activeGame = lan.activeGameId ?? targetGame;
    const isUno = activeGame === 'uno-no-mercy' && lan.unoRoom;
    const uRoom = lan.unoRoom;
    const rRoom = lan.raceRoom;

    const players = isUno && uRoom
      ? uRoom.players.map((p) => ({
          id: p.id,
          name: p.name,
          isHost: p.isHost,
          ready: p.ready,
          connected: p.connected,
        }))
      : (rRoom?.players ?? []).map((p) => ({
          id: p.playerId,
          name: p.name,
          isHost: p.role === 'host',
          ready: p.ready,
          connected: p.connected,
        }));

    const maxPlayers = isUno && uRoom ? uRoom.options.maxPlayers : rRoom?.maxPlayers ?? 14;
    const readyCount = players.filter((p) => p.ready).length;
    const me = players.find((p) => p.id === myPlayerId);
    const canStart = isUno
      ? lan.isHost && players.length >= 2 && readyCount >= 2
      : lan.isHost && players.length >= 2;

    const transportLabel =
      lan.transportMode === 'p2p'
        ? 'HOTSPOT P2P (NO INTERNET NEEDED)'
        : lan.transportMode === 'ws'
          ? 'LOCAL WI-FI SERVER'
          : 'SAME-DEVICE LAN';

    return (
      <div className="border-[3px] border-[#151515] bg-white p-4 sm:p-6 space-y-5" style={{ boxShadow: '6px 6px 0 #151515' }}>
        {/* Header Bar */}
        <div className="bg-[#FFE14D] border-[3px] border-[#151515] p-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="font-mono text-[11px] font-bold flex flex-wrap items-center gap-2">
              <span>{LAN_GAME_LABELS[activeGame].title.toUpperCase()}</span>
              <span className="bg-[#151515] text-[#FFE14D] px-2 py-0.5">{transportLabel}</span>
              {uRoom?.hasPassword && (
                <span className="bg-[#FF4545] text-white px-2 py-0.5 inline-flex items-center gap-1">
                  <Lock className="w-3 h-3" /> PASSWORD
                </span>
              )}
            </div>
            <div className="font-mono font-black text-3xl tracking-widest mt-1">
              {lan.roomCode}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => copyRoomCode(lan.roomCode!)}
              className="nb-btn bg-white px-3 py-2 text-xs font-bold flex items-center gap-1.5 whitespace-nowrap"
            >
              {copiedCode ? <Check className="w-3.5 h-3.5 text-green-700" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedCode ? 'Copied' : 'Copy Code'}
            </button>
            <button
              type="button"
              onClick={() => {
                lan.leaveRoom();
              }}
              className="nb-btn bg-[#FF4545] text-white px-3 py-2 text-xs font-bold whitespace-nowrap"
            >
              Leave LAN Room
            </button>
          </div>
        </div>

        {(lan.error || lan.kickedReason) && (
          <div className="border-2 border-[#151515] bg-[#FF70A6] px-4 py-2.5 text-xs font-bold flex items-center justify-between gap-2">
            <span>{lan.kickedReason ?? lan.error}</span>
            <button type="button" onClick={lan.clearError} className="underline">
              Dismiss
            </button>
          </div>
        )}

        {/* Hotspot WebRTC P2P Pairing Card (Host Only) */}
        {lan.isHost && lan.transportMode === 'p2p' && (
          <div className="border-[3px] border-[#151515] bg-[#FFFDF5] p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-display font-black text-lg flex items-center gap-2">
                  <QrCode className="w-5 h-5" /> Add Friends Over Mobile Hotspot / Wi-Fi (Zero Internet)
                </h3>
                <p className="font-mono text-[11px] text-neutral-700 mt-0.5">
                  1. Friend scans or pastes Step 1 QR below → 2. Scan or paste their ARC-A reply QR on the right!
                </p>
              </div>
              <button
                type="button"
                onClick={() => void lan.createQrInvite()}
                className="nb-btn bg-[#FFE14D] px-3 py-2 text-xs font-black flex items-center gap-1.5 whitespace-nowrap"
              >
                <QrCode className="w-3.5 h-3.5" /> {lan.pendingInvite ? 'Refresh Guest QR' : 'New Guest QR Invite'}
              </button>
            </div>

            {lan.pendingInvite ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <LanQrDisplay
                  value={lan.pendingInvite.offerToken}
                  title={`Step 1: Guest Scans Invite (#${lan.pendingInvite.inviteId})`}
                  subtitle="Friend opens Join LAN -> Scan Host QR"
                  accentBg="bg-[#FFE14D]"
                />
                <div className="border-2 border-[#151515] bg-[#B7F7A8]/40 p-3 sm:p-4 space-y-2">
                  <div className="font-display font-black text-sm">
                    Step 2: Scan / Paste Guest Reply (ARC-A)
                  </div>
                  <p className="font-mono text-[11px] text-neutral-700">
                    Once your friend scans Step 1, their screen shows a Reply QR. Scan or paste it here to link them!
                  </p>
                  <LanQrScanner
                    onDecoded={(token) => {
                      void lan.acceptGuestAnswer(token);
                    }}
                    placeholder="Paste friend's ARC-A:... reply token"
                    submitLabel="Link Friend to Room"
                  />
                </div>
              </div>
            ) : (
              <div className="border-2 border-dashed border-[#151515] bg-white p-4 text-center font-mono text-xs text-neutral-700">
                Friend linked! Click <strong>New Guest QR Invite</strong> anytime to pair another player (up to {maxPlayers}).
              </div>
            )}
          </div>
        )}

        {/* Local Wi-Fi Server URLs Helper */}
        {lan.isHost && lan.transportMode === 'ws' && lan.lanUrls.urls.length > 0 && (
          <div className="border-2 border-[#151515] bg-[#B7F7A8] p-3 font-mono text-xs space-y-1">
            <div className="font-bold">Friends on same Wi-Fi can open any of these addresses or enter the IP in LAN Server:</div>
            <div className="flex flex-wrap gap-2">
              {lan.lanUrls.urls.map((u) => (
                <span key={u} className="bg-white border border-[#151515] px-2 py-0.5 font-bold">
                  {u}
                </span>
              ))}
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Player Roster */}
          <div className="lg:col-span-7 border-2 border-[#151515] bg-[#FFFDF5] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-black text-lg flex items-center gap-2">
                <Users className="w-5 h-5" /> Players ({players.length}/{maxPlayers})
              </h3>
              <span className="font-mono text-xs font-bold">
                {isUno ? `${readyCount} Ready (min 2)` : 'Min 2 to Race'}
              </span>
            </div>

            <div className="space-y-2">
              {players.map((p) => (
                <div
                  key={p.id}
                  className="bg-white border-2 border-[#151515] px-3 py-2 flex items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    {p.isHost && <Crown className="w-4 h-4 text-[#FF4545] shrink-0" />}
                    <span className="font-bold text-sm truncate">
                      {p.name} {p.id === myPlayerId ? '(You)' : ''}
                    </span>
                    {!p.connected && (
                      <span className="font-mono text-[10px] text-[#FF4545] font-bold">OFFLINE</span>
                    )}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className={`border-2 border-[#151515] px-2 py-0.5 font-mono text-[11px] font-bold ${
                        p.ready ? 'bg-[#B7F7A8]' : 'bg-neutral-200'
                      }`}
                    >
                      {isUno ? (p.ready ? 'READY' : 'WAITING') : 'JOINED'}
                    </span>
                    {lan.isHost && p.id !== myPlayerId && (
                      <button
                        type="button"
                        onClick={() => lan.kickPlayer(p.id)}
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

          {/* Room Controls & Settings */}
          <div className="lg:col-span-5 border-2 border-[#151515] bg-white p-4 flex flex-col justify-between gap-4">
            <div className="space-y-3">
              <h3 className="font-display font-black text-lg flex items-center gap-2">
                <Sliders className="w-5 h-5" /> LAN Match Settings
              </h3>

              {isUno && uRoom ? (
                <>
                  <div>
                    <label className="block font-mono text-[11px] font-bold mb-1">RULESET</label>
                    <select
                      disabled={!lan.isHost}
                      value={uRoom.options.ruleset}
                      onChange={(e) =>
                        lan.updateOptions({ unoOptions: { ruleset: e.target.value as UnoRuleset } })
                      }
                      className="w-full border-2 border-[#151515] bg-[#FFFDF5] px-2.5 py-1.5 text-xs font-bold disabled:opacity-70"
                    >
                      <option value="official">Official UNO No Mercy</option>
                      <option value="custom_challenge">Custom Challenge Rules (Wild +4 Bluff)</option>
                    </select>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block font-mono text-[11px] font-bold mb-1">MAX PLAYERS</label>
                      <select
                        disabled={!lan.isHost}
                        value={uRoom.options.maxPlayers}
                        onChange={(e) =>
                          lan.updateOptions({ unoOptions: { maxPlayers: Number(e.target.value) } })
                        }
                        className="w-full border-2 border-[#151515] bg-[#FFFDF5] px-2 py-1.5 text-xs font-bold disabled:opacity-70"
                      >
                        {[2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
                          <option key={n} value={n} disabled={n < players.length}>
                            {n} Players
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block font-mono text-[11px] font-bold mb-1">TURN TIMER</label>
                      <select
                        disabled={!lan.isHost}
                        value={uRoom.options.turnTimerSec}
                        onChange={(e) =>
                          lan.updateOptions({ unoOptions: { turnTimerSec: Number(e.target.value) } })
                        }
                        className="w-full border-2 border-[#151515] bg-[#FFFDF5] px-2 py-1.5 text-xs font-bold disabled:opacity-70"
                      >
                        <option value={0}>Off</option>
                        <option value={15}>15s</option>
                        <option value={25}>25s</option>
                        <option value={35}>35s</option>
                        <option value={45}>45s</option>
                      </select>
                    </div>
                  </div>
                </>
              ) : activeGame === 'cross-math' && rRoom ? (
                <div>
                  <label className="block font-mono text-[11px] font-bold mb-1.5">PUZZLE DIFFICULTY</label>
                  <div className="flex flex-wrap gap-1.5">
                    {(['easy', 'medium', 'hard'] as CrossDifficulty[]).map((d) => (
                      <button
                        key={d}
                        type="button"
                        disabled={!lan.isHost}
                        onClick={() => lan.updateOptions({ raceOptions: { crossDifficulty: d } })}
                        className={`nb-btn px-3 py-1.5 text-xs font-bold capitalize whitespace-nowrap ${
                          (rRoom.options?.crossDifficulty ?? 'medium') === d ? 'bg-[#FFE14D]' : 'bg-white'
                        } disabled:opacity-70`}
                      >
                        {d}
                      </button>
                    ))}
                  </div>
                </div>
              ) : rRoom ? (
                <div>
                  <label className="block font-mono text-[11px] font-bold mb-1.5">PUZZLE GRID</label>
                  <div className="flex flex-wrap gap-1.5">
                    {([3, 4, 5] as PuzzleSize[]).map((sz) => (
                      <button
                        key={sz}
                        type="button"
                        disabled={!lan.isHost}
                        onClick={() => lan.updateOptions({ raceOptions: { slidingSize: sz } })}
                        className={`nb-btn px-3 py-1.5 text-xs font-bold whitespace-nowrap ${
                          (rRoom.options?.slidingSize ?? 4) === sz ? 'bg-[#FFE14D]' : 'bg-white'
                        } disabled:opacity-70`}
                      >
                        {sz}×{sz} {sz === 4 ? '(15)' : ''}
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>

            <div className="space-y-2">
              {isUno && (
                <button
                  type="button"
                  onClick={lan.toggleReady}
                  className={`nb-btn w-full py-2.5 text-xs font-black flex items-center justify-center gap-1.5 whitespace-nowrap ${
                    me?.ready ? 'bg-[#B7F7A8]' : 'bg-[#FFE14D]'
                  }`}
                >
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  {me?.ready ? 'Ready! (Click to Unready)' : 'Mark Yourself Ready'}
                </button>
              )}

              {lan.isHost ? (
                <button
                  type="button"
                  disabled={!canStart}
                  onClick={lan.startMatch}
                  className={`nb-btn w-full py-3 text-sm font-black flex items-center justify-center gap-2 whitespace-nowrap ${
                    canStart ? 'bg-[#6685FF] text-white' : 'bg-neutral-200 text-neutral-500 cursor-not-allowed'
                  }`}
                >
                  <Play className="w-4 h-4 shrink-0" />
                  {canStart ? `Start LAN Match (${players.length}P)` : 'Waiting for 2+ Players'}
                </button>
              ) : (
                <div className="border-2 border-[#151515] bg-[#FFFDF5] p-3 text-center font-mono text-xs font-bold">
                  Waiting for LAN Host to start...
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // === HOST / JOIN SETUP VIEW ===
  return (
    <div className="border-[3px] border-[#151515] bg-white p-4 sm:p-6 space-y-5" style={{ boxShadow: '6px 6px 0 #151515' }}>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b-[3px] border-[#151515] pb-4">
        <div>
          <div className="inline-flex items-center gap-1.5 bg-[#B7F7A8] border-2 border-[#151515] px-2.5 py-0.5 font-mono text-[11px] font-bold mb-1">
            <Wifi className="w-3.5 h-3.5" /> LOCAL WI-FI &amp; MOBILE HOTSPOT LAN
          </div>
          <h2 className="font-display font-black text-2xl">
            {fixedGameId ? `${LAN_GAME_LABELS[fixedGameId].title} — LAN Lobby` : 'LAN Multiplayer Lobby'}
          </h2>
          <p className="font-mono text-xs text-neutral-600 mt-0.5">
            Play over Mobile Hotspot (zero internet needed via QR P2P) or same Wi-Fi network.
          </p>
        </div>
        {onBack && (
          <button type="button" onClick={onBack} className="nb-btn bg-[#FFFDF5] px-3 py-2 text-xs font-bold whitespace-nowrap">
            Back
          </button>
        )}
      </div>

      {(lan.error || lan.kickedReason) && (
        <div className="border-2 border-[#151515] bg-[#FF70A6] px-4 py-2.5 text-xs font-bold flex items-center justify-between gap-2">
          <span>{lan.kickedReason ?? lan.error}</span>
          <button type="button" onClick={lan.clearError} className="underline">
            Dismiss
          </button>
        </div>
      )}

      {/* Guest Step 2 Answer QR Display while waiting for Host to scan/accept */}
      {lan.guestAnswerToken && (
        <div className="border-[3px] border-[#151515] bg-[#B7F7A8]/35 p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="font-display font-black text-base">
              Almost Connected! Show This Reply QR to the Host
            </div>
            <button
              type="button"
              onClick={lan.leaveRoom}
              className="nb-btn bg-white px-2.5 py-1 text-xs font-bold"
            >
              Cancel
            </button>
          </div>
          <LanQrDisplay
            value={lan.guestAnswerToken}
            title={`Reply Code for Room ${lan.roomCode ?? ''}`}
            subtitle="Host clicks Scan/Paste Guest Reply on their screen — once paired, this closes automatically!"
            accentBg="bg-[#B7F7A8]"
          />
        </div>
      )}

      {/* Host vs Join Tabs */}
      <div className="grid grid-cols-2 gap-2 max-w-sm">
        <button
          type="button"
          onClick={() => setSubTab('host')}
          className={`nb-btn py-2.5 text-xs font-black whitespace-nowrap ${
            subTab === 'host' ? 'bg-[#FFE14D]' : 'bg-[#FFFDF5]'
          }`}
        >
          Host LAN Room
        </button>
        <button
          type="button"
          onClick={() => setSubTab('join')}
          className={`nb-btn py-2.5 text-xs font-black whitespace-nowrap ${
            subTab === 'join' ? 'bg-[#6685FF] text-white' : 'bg-[#FFFDF5]'
          }`}
        >
          Join LAN Room
        </button>
      </div>

      {subTab === 'host' ? (
        <div className="space-y-4">
          {!fixedGameId && (
            <div>
              <div className="font-mono text-xs font-bold mb-1.5">SELECT LAN GAME</div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {(['uno-no-mercy', 'cross-math', 'sliding-puzzle'] as LanGameId[]).map((gId) => (
                  <button
                    key={gId}
                    type="button"
                    onClick={() => setSelectedGame(gId)}
                    className={`nb-btn py-2.5 px-3 text-xs font-black text-left ${
                      selectedGame === gId ? 'bg-[#FFE14D]' : 'bg-white'
                    }`}
                  >
                    <div>{LAN_GAME_LABELS[gId].title}</div>
                    <div className="font-mono text-[10px] text-neutral-600">
                      Up to {LAN_GAME_LABELS[gId].maxPlayers} Players
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-[#FFFDF5] border-2 border-[#151515] p-4">
            <div className="space-y-3">
              {targetGame === 'uno-no-mercy' && (
                <>
                  <div>
                    <label className="block font-mono text-xs font-bold mb-1">RULESET</label>
                    <select
                      value={unoOpts.ruleset}
                      onChange={(e) =>
                        setUnoOpts((o) => ({ ...o, ruleset: e.target.value as UnoRuleset }))
                      }
                      className="w-full border-2 border-[#151515] bg-white px-3 py-2 text-xs font-bold"
                    >
                      <option value="official">Official UNO No Mercy</option>
                      <option value="custom_challenge">Custom Challenge Rules</option>
                    </select>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block font-mono text-xs font-bold mb-1">
                        MAX PLAYERS: {unoOpts.maxPlayers}
                      </label>
                      <input
                        type="range"
                        min={2}
                        max={10}
                        value={unoOpts.maxPlayers}
                        onChange={(e) =>
                          setUnoOpts((o) => ({ ...o, maxPlayers: Number(e.target.value) }))
                        }
                        className="w-full accent-[#151515]"
                      />
                    </div>
                    <div>
                      <label className="block font-mono text-xs font-bold mb-1">TURN TIMER</label>
                      <select
                        value={unoOpts.turnTimerSec}
                        onChange={(e) =>
                          setUnoOpts((o) => ({ ...o, turnTimerSec: Number(e.target.value) }))
                        }
                        className="w-full border-2 border-[#151515] bg-white px-2 py-1.5 text-xs font-bold"
                      >
                        <option value={0}>Off</option>
                        <option value={15}>15s</option>
                        <option value={25}>25s</option>
                        <option value={35}>35s</option>
                        <option value={45}>45s</option>
                      </select>
                    </div>
                  </div>
                </>
              )}

              {targetGame === 'cross-math' && (
                <div>
                  <label className="block font-mono text-xs font-bold mb-1.5">PUZZLE DIFFICULTY</label>
                  <div className="flex flex-wrap gap-2">
                    {(['easy', 'medium', 'hard'] as CrossDifficulty[]).map((d) => (
                      <button
                        key={d}
                        type="button"
                        onClick={() => setCrossDifficulty(d)}
                        className={`nb-btn px-3 py-1.5 text-xs font-bold capitalize ${
                          crossDifficulty === d ? 'bg-[#FFE14D]' : 'bg-white'
                        }`}
                      >
                        {d}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {targetGame === 'sliding-puzzle' && (
                <div>
                  <label className="block font-mono text-xs font-bold mb-1.5">PUZZLE GRID</label>
                  <div className="flex flex-wrap gap-2">
                    {([3, 4, 5] as PuzzleSize[]).map((sz) => (
                      <button
                        key={sz}
                        type="button"
                        onClick={() => setSlidingSize(sz)}
                        className={`nb-btn px-3 py-1.5 text-xs font-bold ${
                          slidingSize === sz ? 'bg-[#FFE14D]' : 'bg-white'
                        }`}
                      >
                        {sz}×{sz} {sz === 4 ? '(15)' : ''}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <label className="block font-mono text-xs font-bold mb-1">OPTIONAL PASSWORD</label>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Leave blank for open LAN access"
                  maxLength={32}
                  className="w-full border-2 border-[#151515] bg-white px-3 py-2 text-xs"
                />
              </div>
            </div>

            <div className="space-y-3 flex flex-col justify-between">
              <div className="border-2 border-[#151515] bg-white p-3 space-y-1.5 text-xs">
                <div className="font-display font-black text-sm">Choose Host Method</div>
                <p className="text-neutral-700 leading-relaxed">
                  <strong>Hotspot P2P QR:</strong> Works completely offline between phones over Mobile Hotspot or static web hosting — zero server required.
                </p>
                <p className="text-neutral-700 leading-relaxed">
                  <strong>Local Wi-Fi Server:</strong> Fastest 6-char code join when running ARCADEHUB locally on your laptop/PC Wi-Fi.
                </p>
              </div>

              <div className="space-y-2">
                <button
                  type="button"
                  disabled={lan.connecting}
                  onClick={() =>
                    void lan.hostP2pRoom({
                      gameId: targetGame,
                      password,
                      unoOptions: unoOpts,
                      raceOptions: { crossDifficulty, slidingSize } satisfies RoomOptions,
                    })
                  }
                  className="nb-btn bg-[#B7F7A8] w-full py-3 text-xs font-black flex items-center justify-center gap-2 whitespace-nowrap"
                >
                  {lan.connecting ? <Loader2 className="w-4 h-4 animate-spin" /> : <QrCode className="w-4 h-4" />}
                  Host Hotspot / P2P LAN Room (No Internet)
                </button>

                <button
                  type="button"
                  disabled={lan.connecting}
                  onClick={() =>
                    lan.hostWsRoom(
                      {
                        gameId: targetGame,
                        password,
                        unoOptions: unoOpts,
                        raceOptions: { crossDifficulty, slidingSize } satisfies RoomOptions,
                      },
                      customServerUrl,
                    )
                  }
                  className="nb-btn bg-[#FFE14D] w-full py-2.5 text-xs font-black flex items-center justify-center gap-2 whitespace-nowrap"
                >
                  <Wifi className="w-4 h-4" /> Host on Local Wi-Fi Server (Code Join)
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Discovered Nearby Rooms (Same Device or Local Wi-Fi Server) */}
          <div className="border-2 border-[#151515] bg-[#FFFDF5] p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="font-mono text-xs font-bold flex items-center gap-1.5">
                <Radio className="w-4 h-4 text-[#6685FF]" /> DISCOVERED NEARBY LAN ROOMS ({lan.discoveredRooms.length})
              </div>
              <button
                type="button"
                onClick={() => lan.refreshWsRooms(customServerUrl)}
                className="nb-btn bg-white px-2.5 py-1 text-[11px] font-bold flex items-center gap-1 whitespace-nowrap"
              >
                <RefreshCw className="w-3 h-3" /> Scan Wi-Fi
              </button>
            </div>

            {lan.discoveredRooms.length === 0 ? (
              <p className="font-mono text-[11px] text-neutral-600">
                No automatic Wi-Fi broadcasts detected yet. On Mobile Hotspot between phones, use <strong>Scan Host QR / Paste Invite</strong> below!
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {lan.discoveredRooms.map((r) => (
                  <button
                    key={`${r.source}:${r.code}`}
                    type="button"
                    onClick={() =>
                      lan.joinByCode(r.code, {
                        password: joinPassword,
                        serverUrl: customServerUrl,
                        preferWs: r.source === 'ws',
                      })
                    }
                    className="nb-btn bg-white hover:bg-[#FFE14D] p-2.5 text-left flex items-center justify-between gap-2"
                  >
                    <div>
                      <div className="font-bold text-xs">{LAN_GAME_LABELS[r.gameId].title}</div>
                      <div className="font-mono text-[10px] text-neutral-600">
                        Host: {r.hostName} · {r.playersCount}/{r.maxPlayers} · {r.source === 'ws' ? 'Wi-Fi' : 'Tab LAN'}
                      </div>
                    </div>
                    <span className="font-mono font-black text-xs bg-[#FFE14D] border border-[#151515] px-2 py-0.5">
                      {r.code}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Join Switch: Hotspot QR vs Room Code */}
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setJoinMethod('qr')}
              className={`nb-btn px-3 py-2 text-xs font-black flex items-center gap-1.5 whitespace-nowrap ${
                joinMethod === 'qr' ? 'bg-[#B7F7A8]' : 'bg-white'
              }`}
            >
              <QrCode className="w-3.5 h-3.5" /> Hotspot QR / Token (No Server)
            </button>
            <button
              type="button"
              onClick={() => setJoinMethod('code')}
              className={`nb-btn px-3 py-2 text-xs font-black flex items-center gap-1.5 whitespace-nowrap ${
                joinMethod === 'code' ? 'bg-[#FFE14D]' : 'bg-white'
              }`}
            >
              <Wifi className="w-3.5 h-3.5" /> Wi-Fi Server Room Code
            </button>
          </div>

          {joinMethod === 'qr' ? (
            <div className="border-2 border-[#151515] bg-[#FFFDF5] p-4 space-y-3">
              <div>
                <label className="block font-mono text-xs font-bold mb-1">
                  ROOM PASSWORD (ONLY IF HOST SET ONE)
                </label>
                <input
                  type="password"
                  value={joinPassword}
                  onChange={(e) => setJoinPassword(e.target.value)}
                  placeholder="Optional password"
                  maxLength={32}
                  className="w-full max-w-xs border-2 border-[#151515] bg-white px-3 py-1.5 text-xs"
                />
              </div>
              <LanQrScanner
                onDecoded={(token) => {
                  void lan.joinWithQrOffer(token, joinPassword);
                }}
                placeholder="Paste Host's ARC-O:... invite token here"
                submitLabel="Generate Reply QR & Join"
              />
            </div>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                lan.joinByCode(joinCode, {
                  password: joinPassword,
                  serverUrl: customServerUrl,
                });
              }}
              className="border-2 border-[#151515] bg-[#FFFDF5] p-4 space-y-3 max-w-md"
            >
              <div>
                <label className="block font-mono text-xs font-bold mb-1">ROOM CODE</label>
                <input
                  type="text"
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                  placeholder="e.g. X7K9P2"
                  maxLength={8}
                  className="w-full border-2 border-[#151515] bg-white px-3 py-2 font-mono text-base font-bold tracking-widest uppercase"
                />
              </div>
              <div>
                <label className="block font-mono text-xs font-bold mb-1">
                  LOCAL WI-FI SERVER IP (OPTIONAL)
                </label>
                <input
                  type="text"
                  value={customServerUrl}
                  onChange={(e) => setCustomServerUrl(e.target.value)}
                  placeholder="Leave blank for current host, or e.g. 192.168.43.1:3000"
                  className="w-full border-2 border-[#151515] bg-white px-3 py-2 font-mono text-xs"
                />
              </div>
              <div>
                <label className="block font-mono text-xs font-bold mb-1">PASSWORD (IF SET)</label>
                <input
                  type="password"
                  value={joinPassword}
                  onChange={(e) => setJoinPassword(e.target.value)}
                  placeholder="Optional password"
                  maxLength={32}
                  className="w-full border-2 border-[#151515] bg-white px-3 py-2 text-xs"
                />
              </div>
              <button
                type="submit"
                disabled={lan.connecting || joinCode.trim().length < 4}
                className="nb-btn bg-[#6685FF] text-white w-full py-2.5 text-xs font-black disabled:opacity-50"
              >
                {lan.connecting ? 'Connecting...' : 'Join LAN Room'}
              </button>
            </form>
          )}
        </div>
      )}
    </div>
  );
};
