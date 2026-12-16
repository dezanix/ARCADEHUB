import React, { useEffect, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { Check, Copy, Crown, Globe, KeyRound, Loader2, Play, RotateCcw, Trophy, Users, Wifi } from 'lucide-react';
import { OfflineGate } from '../components/OfflineGate';
import { VoiceChatBar } from '../components/VoiceChatBar';
import { LanLobbyPanel } from '../components/LanLobbyPanel';
import { getGameBySlug } from '../games/catalog';
import { resolveGameComponent } from '../games/registry';
import { UnoTableView } from '../games/uno/UnoTableView';
import { useMultiplayerRoom } from '../multiplayer/useMultiplayerRoom';
import { useLanRoom } from '../multiplayer/useLanRoom';
import { type LanGameId } from '../multiplayer/lanEngine';
import { useStandaloneRoomVoice } from '../multiplayer/useVoiceChat';
import {
  ALL_MULTIPLAYER_GAME_IDS,
  isRaceGame,
  type MultiplayerGameId,
  type RoomOptions,
} from '../multiplayer/roomEngine';
import { ensureGameAutoCached } from '../offline/downloadManager';
import { useArcadeStore } from '../store/useArcadeStore';

const GAME_LABELS: { id: MultiplayerGameId; label: string; tag: string }[] = [
  { id: 'tic-tac-toe', label: 'Tic-Tac-Toe', tag: '1v1' },
  { id: 'pixel-pong', label: 'Pixel Pong', tag: '1v1' },
  { id: 'chess-arena', label: 'Chess Arena', tag: '1v1' },
  { id: 'memory-match', label: 'Memory Match', tag: '1v1' },
  { id: 'dots-and-boxes', label: 'Dots & Boxes', tag: '1v1' },
  { id: 'cross-math', label: 'Cross Math', tag: 'Up to 14P' },
  { id: 'sliding-puzzle', label: 'Sliding Puzzle', tag: 'Up to 14P' },
];

function isLanGame(slug: string | null): slug is LanGameId {
  return slug === 'uno-no-mercy' || slug === 'cross-math' || slug === 'sliding-puzzle';
}

export const PrivateRoomPage: React.FC = () => {
  const { code: routeCode } = useParams();
  const [searchParams] = useSearchParams();
  const initialParam = searchParams.get('game');
  const initialModeParam = searchParams.get('mode');

  const ownerId = useArcadeStore((s) => s.getOwnerId());
  const username = useArcadeStore((s) => s.username);
  const profileReady = useArcadeStore((s) => s.guestProfile !== null || s.user !== null);
  const isBrowserOnline = useArcadeStore((s) => s.isBrowserOnline);
  const refreshLocalState = useArcadeStore((s) => s.refreshLocalState);

  const [connectionMode, setConnectionMode] = useState<'online' | 'lan'>(() =>
    initialModeParam === 'lan' || (!isBrowserOnline && !routeCode) ? 'lan' : 'online',
  );

  const lan = useLanRoom(
    ownerId,
    username || 'Player',
    isLanGame(initialParam) ? initialParam : undefined,
  );

  const {
    room,
    connected,
    connecting,
    error,
    connectToRoom,
    toggleReady,
    startMatch,
    updateRoomOptions,
    sendAction,
    requestRematch,
    disconnect,
  } = useMultiplayerRoom();

  const [selectedGame, setSelectedGame] = useState<MultiplayerGameId>(
    initialParam && ALL_MULTIPLAYER_GAME_IDS.includes(initialParam as MultiplayerGameId)
      ? (initialParam as MultiplayerGameId)
      : 'chess-arena',
  );
  const [hostOptions, setHostOptions] = useState<RoomOptions>({
    memoryPairs: 8,
    dotsSize: 5,
    crossDifficulty: 'medium',
    slidingSize: 4,
  });
  const [joinCode, setJoinCode] = useState(routeCode ?? '');
  const [copied, setCopied] = useState(false);

  const voice = useStandaloneRoomVoice({
    roomCode: room?.code ?? null,
    playerId: ownerId,
    playerName: username || 'Player',
  });

  useEffect(() => {
    if (room?.gameId && isBrowserOnline) {
      void ensureGameAutoCached(room.gameId).then((cached) => {
        if (cached) void refreshLocalState();
      });
    }
  }, [room?.gameId, isBrowserOnline, refreshLocalState]);

  useEffect(() => {
    if (connectionMode === 'online' && routeCode && profileReady && ownerId && !room) {
      connectToRoom({
        action: 'join_room',
        code: routeCode.toUpperCase(),
        playerId: ownerId,
        playerName: username,
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [connectionMode, routeCode, profileReady, ownerId]);

  const handleCreate = () => {
    if (connecting || !profileReady) return;
    connectToRoom({
      action: 'create_room',
      gameId: selectedGame,
      isPrivate: true,
      options: hostOptions,
      playerId: ownerId,
      playerName: username,
    });
  };

  const handleJoin = (e: React.FormEvent) => {
    e.preventDefault();
    if (connecting || !profileReady || !joinCode.trim()) return;
    connectToRoom({
      action: 'join_room',
      code: joinCode.trim().toUpperCase(),
      playerId: ownerId,
      playerName: username,
    });
  };

  const copyCode = () => {
    if (!room) return;
    navigator.clipboard?.writeText(room.code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const gameMeta = getGameBySlug(room?.gameId ?? selectedGame);
  const GameComponent = gameMeta ? resolveGameComponent(gameMeta.slug) : null;
  const me = room?.players.find((p) => p.playerId === ownerId);
  const opponent = room?.players.find((p) => p.playerId !== ownerId);
  const hostPlayer = room?.players.find((p) => p.role === 'host');
  const isRace = room ? isRaceGame(room.gameId) : false;

  const updateLobbyOption = (patch: RoomOptions) => {
    const merged = { ...hostOptions, ...patch };
    setHostOptions(merged);
    if (room && me?.role === 'host' && room.status === 'waiting') {
      updateRoomOptions(patch);
    }
  };

  const renderOptionsPicker = (gameId: MultiplayerGameId, editable: boolean, currentOpts?: RoomOptions) => {
    const opts = currentOpts ?? hostOptions;
    if (gameId === 'memory-match') {
      const activePairs = opts.memoryPairs ?? 8;
      return (
        <div className="space-y-1.5">
          <div className="font-mono text-[11px] font-bold text-neutral-600">BOARD SIZE</div>
          <div className="flex flex-wrap gap-1.5">
            {([8, 10, 18] as const).map((p) => (
              <button
                key={p}
                type="button"
                disabled={!editable}
                onClick={() => updateLobbyOption({ memoryPairs: p })}
                className={`nb-btn px-3 py-1 text-xs font-bold ${
                  activePairs === p ? 'bg-[#FF70A6]' : 'bg-white'
                } disabled:opacity-70`}
              >
                {p === 8 ? '4×4 (8 Pairs)' : p === 10 ? '4×5 (10 Pairs)' : '6×6 (18 Pairs)'}
              </button>
            ))}
          </div>
        </div>
      );
    }
    if (gameId === 'dots-and-boxes') {
      const activeSize = opts.dotsSize ?? 5;
      return (
        <div className="space-y-1.5">
          <div className="font-mono text-[11px] font-bold text-neutral-600">GRID SIZE</div>
          <div className="flex flex-wrap gap-1.5">
            {([4, 5, 6] as const).map((sz) => (
              <button
                key={sz}
                type="button"
                disabled={!editable}
                onClick={() => updateLobbyOption({ dotsSize: sz })}
                className={`nb-btn px-3 py-1 text-xs font-bold ${
                  activeSize === sz ? 'bg-[#B7F7A8]' : 'bg-white'
                } disabled:opacity-70`}
              >
                {sz}×{sz} Boxes
              </button>
            ))}
          </div>
        </div>
      );
    }
    if (gameId === 'cross-math') {
      const activeDiff = opts.crossDifficulty ?? 'medium';
      return (
        <div className="space-y-1.5">
          <div className="font-mono text-[11px] font-bold text-neutral-600">PUZZLE DIFFICULTY</div>
          <div className="flex flex-wrap gap-1.5">
            {(['easy', 'medium', 'hard'] as const).map((diff) => (
              <button
                key={diff}
                type="button"
                disabled={!editable}
                onClick={() => updateLobbyOption({ crossDifficulty: diff })}
                className={`nb-btn px-3 py-1 text-xs font-bold capitalize ${
                  activeDiff === diff ? 'bg-[#FFE14D]' : 'bg-white'
                } disabled:opacity-70`}
              >
                {diff}
              </button>
            ))}
          </div>
        </div>
      );
    }
    if (gameId === 'sliding-puzzle') {
      const activeSz = opts.slidingSize ?? 4;
      return (
        <div className="space-y-1.5">
          <div className="font-mono text-[11px] font-bold text-neutral-600">PUZZLE GRID</div>
          <div className="flex flex-wrap gap-1.5">
            {([3, 4, 5] as const).map((sz) => (
              <button
                key={sz}
                type="button"
                disabled={!editable}
                onClick={() => updateLobbyOption({ slidingSize: sz })}
                className={`nb-btn px-3 py-1 text-xs font-bold ${
                  activeSz === sz ? 'bg-[#FFE14D]' : 'bg-white'
                } disabled:opacity-70`}
              >
                {sz}×{sz} {sz === 4 ? '(15)' : ''}
              </button>
            ))}
          </div>
        </div>
      );
    }
    return null;
  };

  // === RENDER LAN MODE BODY (works 100% offline!) ===
  const renderLanSection = () => {
    // Active UNO LAN match
    if (lan.activeGameId === 'uno-no-mercy' && lan.unoRoom && lan.unoGame) {
      if (lan.unoRoom.status === 'playing') {
        return (
          <UnoTableView
            view={lan.unoGame}
            reducedMotion={false}
            muted={false}
            onToggleMute={() => {}}
            onOpenSettings={() => {}}
            onOpenRules={() => {}}
            onPauseOrLeave={lan.leaveRoom}
            onPlayCard={(cardId) => lan.sendAction({ type: 'play_card', cardId })}
            onDrawCard={() => lan.sendAction({ type: 'draw_card' })}
            onPassDrawnCard={() => lan.sendAction({ type: 'pass_drawn_card' })}
            onChooseColor={(color) => lan.sendAction({ type: 'choose_color', color })}
            onChooseSwapTarget={(targetPlayerId) =>
              lan.sendAction({ type: 'choose_swap', targetPlayerId })
            }
            onChallengeDecision={(decision) =>
              lan.sendAction({ type: 'challenge_decision', decision })
            }
            onCallUno={() => lan.sendAction({ type: 'call_uno' })}
            onCatchUno={(targetPlayerId) =>
              lan.sendAction({ type: 'catch_uno', targetPlayerId })
            }
          />
        );
      }

      if (lan.unoRoom.status === 'finished') {
        const sorted = [...lan.unoGame.players].sort((a, b) => (a.rank ?? 99) - (b.rank ?? 99));
        const winner = lan.unoGame.players.find((p) => p.id === lan.unoGame?.winnerId);
        return (
          <div className="nb-card bg-white p-6 space-y-4">
            <div className="nb-border bg-[#B7F7A8] p-5 text-center space-y-2">
              <Trophy className="w-10 h-10 mx-auto" />
              <h2 className="font-display text-3xl">
                {lan.unoGame.winnerId === ownerId ? 'VICTORY — NO MERCY!' : `${winner?.name ?? 'Winner'} WINS!`}
              </h2>
            </div>
            <div className="space-y-2">
              {sorted.map((p) => (
                <div key={p.id} className="nb-border-2 bg-[#FFFDF5] px-3 py-2 flex items-center justify-between text-xs font-bold">
                  <span>#{p.rank ?? '-'} {p.name}</span>
                  <span className="font-mono">{p.id === lan.unoGame?.winnerId ? 'WINNER' : p.eliminated ? 'MERCY OUT' : `${p.cardCount} left`}</span>
                </div>
              ))}
            </div>
            <div className="flex flex-wrap gap-3">
              {lan.isHost && (
                <button
                  type="button"
                  onClick={lan.playAgain}
                  className="nb-btn bg-[#B7F7A8] px-5 py-2.5 text-sm font-black flex items-center gap-2"
                >
                  <RotateCcw className="w-4 h-4" /> Back to LAN Lobby
                </button>
              )}
              <button type="button" onClick={lan.leaveRoom} className="nb-btn bg-white px-5 py-2.5 text-sm font-bold">
                Leave LAN Room
              </button>
            </div>
          </div>
        );
      }
    }

    // Active Cross Math / Sliding Puzzle LAN race
    if (lan.raceRoom && (lan.raceRoom.status === 'active' || lan.raceRoom.status === 'finished')) {
      const rRoom = lan.raceRoom;
      const lanMeta = getGameBySlug(rRoom.gameId);
      const LanComp = lanMeta ? resolveGameComponent(lanMeta.slug) : null;
      const rMe = rRoom.players.find((p) => p.playerId === ownerId);
      const rOpp = rRoom.players.find((p) => p.playerId !== ownerId);

      if (lanMeta && LanComp && rMe) {
        return (
          <div className="nb-card p-4 sm:p-8 bg-white space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b-2 border-[#171717] font-mono text-xs">
              <span>LAN RACE ROOM: <strong>{rRoom.code}</strong> · {rRoom.players.length} Players</span>
              <button type="button" onClick={lan.leaveRoom} className="nb-btn bg-[#FF4545] text-white px-3 py-1 text-xs font-bold">
                Exit LAN Race
              </button>
            </div>
            <LanComp
              metadata={lanMeta}
              onRegisterSdk={() => {}}
              onScoreUpdate={() => {}}
              onSaveSnapshot={() => {}}
              onMatchFinish={() => {}}
              multiplayer={{
                roomCode: rRoom.code,
                playerRole: rMe.role,
                playerId: ownerId,
                isHost: lan.isHost,
                opponentName: rOpp?.name ?? 'LAN Rivals',
                players: rRoom.players,
                roomStatus: rRoom.status,
                sendAction: lan.sendAction,
                latestServerState: rRoom.state as unknown as Record<string, unknown>,
                connected: lan.connected,
                onRematchRequest: lan.playAgain,
              }}
            />
          </div>
        );
      }
    }

    return (
      <LanLobbyPanel
        lan={lan}
        myPlayerId={ownerId}
        fixedGameId={isLanGame(initialParam) ? initialParam : undefined}
      />
    );
  };

  return (
    <div className="space-y-6">
      {/* Connection Mode Switcher (Online Cloud vs Local Wi-Fi / Hotspot LAN) */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl">Private Room</h1>
          <p className="text-sm text-neutral-700 mt-1">
            Play over the internet with a cloud code OR offline over Local Wi-Fi / Mobile Hotspot LAN.
          </p>
        </div>

        <div className="flex items-center gap-1.5 bg-[#FFFDF5] nb-border-2 p-1">
          <button
            type="button"
            onClick={() => {
              lan.leaveRoom();
              setConnectionMode('online');
            }}
            className={`px-3 py-1.5 font-mono text-xs font-bold flex items-center gap-1.5 whitespace-nowrap ${
              connectionMode === 'online' ? 'bg-[#6685FF] text-white border-2 border-[#171717]' : 'text-neutral-700 hover:bg-white'
            }`}
          >
            <Globe className="w-3.5 h-3.5" /> Online Cloud
          </button>
          <button
            type="button"
            onClick={() => {
              disconnect();
              setConnectionMode('lan');
            }}
            className={`px-3 py-1.5 font-mono text-xs font-bold flex items-center gap-1.5 whitespace-nowrap ${
              connectionMode === 'lan' ? 'bg-[#B7F7A8] text-[#171717] border-2 border-[#171717]' : 'text-neutral-700 hover:bg-white'
            }`}
          >
            <Wifi className="w-3.5 h-3.5" /> Local Wi-Fi / Hotspot LAN
          </button>
        </div>
      </div>

      {connectionMode === 'lan' ? (
        renderLanSection()
      ) : (
        <OfflineGate featureName="Online Cloud Private Rooms" mode="realtime">
          <div className="space-y-6">
            {room && (
              <div className="flex justify-end">
                <button onClick={disconnect} className="nb-btn bg-white px-4 py-2 text-sm font-bold">
                  Exit Room
                </button>
              </div>
            )}

            {error && <div className="nb-card bg-[#FF70A6] p-4 font-bold text-sm">{error}</div>}

            {!room ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="nb-card p-6 bg-white space-y-4">
                  <h2 className="font-display text-xl">Host New Private Room</h2>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {GAME_LABELS.map((g) => (
                      <button
                        key={g.id}
                        type="button"
                        onClick={() => setSelectedGame(g.id)}
                        className={`nb-btn py-2 px-2 text-xs font-bold flex flex-col items-center ${
                          selectedGame === g.id ? 'bg-[#FFE14D]' : 'bg-white'
                        }`}
                      >
                        <span>{g.label}</span>
                        <span className="font-mono text-[10px] text-neutral-600">{g.tag}</span>
                      </button>
                    ))}
                  </div>
                  {renderOptionsPicker(selectedGame, true)}
                  <button
                    onClick={handleCreate}
                    disabled={connecting || !profileReady}
                    className="nb-btn bg-[#6685FF] text-white w-full py-3 font-bold text-sm flex items-center justify-center gap-2 disabled:opacity-60"
                  >
                    {connecting ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                    {connecting ? 'Creating Private Room...' : 'Create Private Room'}
                  </button>
                </div>

                <form onSubmit={handleJoin} className="nb-card p-6 bg-white space-y-4">
                  <h2 className="font-display text-xl">Join by Room Code</h2>
                  <input
                    type="text"
                    value={joinCode}
                    onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                    placeholder="Enter 6-char code (e.g. A7K9P2)"
                    maxLength={8}
                    className="w-full nb-border-2 bg-[#FFFDF5] px-4 py-2.5 font-mono text-base uppercase tracking-widest"
                  />
                  <button
                    type="submit"
                    disabled={connecting || !profileReady || !joinCode.trim()}
                    className="nb-btn bg-[#B7F7A8] w-full py-3 font-bold text-sm flex items-center justify-center gap-2 disabled:opacity-60"
                  >
                    {connecting ? <Loader2 className="w-4 h-4 animate-spin" /> : <KeyRound className="w-4 h-4" />}
                    {connecting ? 'Joining Room...' : 'Join Room'}
                  </button>
                </form>
              </div>
            ) : room.status === 'waiting' || room.status === 'countdown' ? (
              <div className="nb-card p-6 sm:p-8 bg-white max-w-3xl space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-4 border-b-2 border-[#171717] pb-4">
                  <div>
                    <div className="font-mono text-xs text-neutral-500">
                      {gameMeta?.title ?? room.gameId} · ROOM CODE
                    </div>
                    <div className="font-display text-3xl tracking-widest">{room.code}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="nb-border-2 bg-[#FFFDF5] px-3 py-2 font-mono text-xs font-bold flex items-center gap-1.5">
                      <Users className="w-3.5 h-3.5" /> {room.players.length} / {room.maxPlayers}
                    </span>
                    <button onClick={copyCode} className="nb-btn bg-[#FFE14D] px-4 py-2 text-sm font-bold flex items-center gap-2">
                      {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                      {copied ? 'Copied' : 'Copy Code'}
                    </button>
                  </div>
                </div>

                {renderOptionsPicker(room.gameId, me?.role === 'host' && room.status === 'waiting', room.options)}

                <VoiceChatBar
                  compact
                  joined={voice.joined}
                  joining={voice.joining}
                  micMuted={voice.micMuted}
                  deafened={voice.deafened}
                  isSpeaking={voice.isSpeaking}
                  error={voice.error}
                  voicePeers={voice.voicePeers}
                  remoteStreams={voice.remoteStreams}
                  myPlayerId={ownerId}
                  onJoin={voice.joinVoice}
                  onLeave={voice.leaveVoice}
                  onToggleMute={voice.toggleMicMute}
                  onToggleDeafen={voice.toggleDeafen}
                  onClearError={voice.clearError}
                />

                <div className={`grid gap-3 ${isRace ? 'grid-cols-1 sm:grid-cols-2 md:grid-cols-3' : 'grid-cols-1 sm:grid-cols-2'}`}>
                  {room.players.map((p) => (
                    <div key={p.playerId} className="nb-border-2 bg-[#FFFDF5] p-3.5 flex items-center justify-between">
                      <div className="min-w-0">
                        <div className="font-bold truncate flex items-center gap-1.5">
                          {p.role === 'host' && <Crown className="w-3.5 h-3.5 text-[#6685FF] shrink-0" />}
                          {p.name}
                        </div>
                        <div className="font-mono text-[11px] text-neutral-600">{p.role.toUpperCase()}</div>
                      </div>
                      <span
                        className={`font-mono text-[11px] font-bold px-2 py-0.5 border border-[#171717] ${
                          isRace ? (p.connected ? 'bg-[#B7F7A8]' : 'bg-neutral-200') : p.ready ? 'bg-[#B7F7A8]' : 'bg-white'
                        }`}
                      >
                        {isRace ? (p.connected ? 'JOINED' : 'OFFLINE') : p.ready ? 'READY' : 'WAITING'}
                      </span>
                    </div>
                  ))}
                  {!isRace && room.players.length < 2 && (
                    <div className="nb-border-2 border-dashed p-4 flex items-center justify-center text-xs font-mono text-neutral-500">
                      Waiting for challenger to join...
                    </div>
                  )}
                </div>

                {room.status === 'countdown' ? (
                  <div className="nb-border-2 bg-[#FFE14D] p-4 text-center font-display text-2xl">
                    Starting in {room.countdown}...
                  </div>
                ) : isRace ? (
                  me?.role === 'host' ? (
                    <div className="space-y-2">
                      <button
                        onClick={startMatch}
                        disabled={room.players.length < 2}
                        className="nb-btn bg-[#B7F7A8] w-full py-3 font-bold text-sm flex items-center justify-center gap-2 disabled:opacity-50"
                      >
                        <Play className="w-4 h-4" /> Start Race ({room.players.length} Players)
                      </button>
                      {room.players.length < 2 && (
                        <p className="font-mono text-xs text-center text-neutral-600">
                          Invite at least 1 more player (up to 14 max) so the Host can start the race.
                        </p>
                      )}
                    </div>
                  ) : (
                    <div className="nb-border-2 bg-[#FFFDF5] p-4 text-center font-mono text-xs font-bold">
                      Waiting for Host ({hostPlayer?.name ?? 'Host'}) to start the race... ({room.players.length}/14 joined)
                    </div>
                  )
                ) : (
                  <button
                    onClick={toggleReady}
                    className="nb-btn bg-[#B7F7A8] w-full py-3 font-bold text-sm flex items-center justify-center gap-2"
                  >
                    <Play className="w-4 h-4" /> {me?.ready ? 'Cancel Ready' : 'Mark Ready'}
                  </button>
                )}
              </div>
            ) : gameMeta && GameComponent && me ? (
              <div className="nb-card p-4 sm:p-8 bg-white">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-4 mb-6 border-b-2 border-[#171717] font-mono text-xs">
                  <span>ROOM: <strong>{room.code}</strong></span>
                  {isRace ? (
                    <span>
                      RACE LOBBY: <strong>{room.players.length} / {room.maxPlayers} Players</strong> · Private Solving
                    </span>
                  ) : (
                    <span>
                      OPPONENT: <strong>{opponent?.name ?? 'Guest'}</strong> ·{' '}
                      {opponent?.connected ? 'Connected' : 'Disconnected (reconnecting window active)'}
                    </span>
                  )}
                </div>
                <div className="mb-4">
                  <VoiceChatBar
                    compact
                    joined={voice.joined}
                    joining={voice.joining}
                    micMuted={voice.micMuted}
                    deafened={voice.deafened}
                    isSpeaking={voice.isSpeaking}
                    error={voice.error}
                    voicePeers={voice.voicePeers}
                    remoteStreams={voice.remoteStreams}
                    myPlayerId={ownerId}
                    onJoin={voice.joinVoice}
                    onLeave={voice.leaveVoice}
                    onToggleMute={voice.toggleMicMute}
                    onToggleDeafen={voice.toggleDeafen}
                    onClearError={voice.clearError}
                  />
                </div>
                <GameComponent
                  metadata={gameMeta}
                  onRegisterSdk={() => {}}
                  onScoreUpdate={() => {}}
                  onSaveSnapshot={() => {}}
                  onMatchFinish={() => {}}
                  multiplayer={{
                    roomCode: room.code,
                    playerRole: me.role,
                    playerId: ownerId,
                    isHost: me.role === 'host',
                    opponentName: opponent?.name ?? 'Opponent',
                    players: room.players,
                    roomStatus: room.status,
                    sendAction,
                    latestServerState: room.state as unknown as Record<string, unknown>,
                    connected,
                    onRematchRequest: requestRematch,
                  }}
                />
              </div>
            ) : null}
          </div>
        </OfflineGate>
      )}
    </div>
  );
};
