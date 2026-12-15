import React, { useEffect, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { Check, Copy, Crown, KeyRound, Play, Users } from 'lucide-react';
import { OfflineGate } from '../components/OfflineGate';
import { getGameBySlug } from '../games/catalog';
import { resolveGameComponent } from '../games/registry';
import { useMultiplayerRoom } from '../multiplayer/useMultiplayerRoom';
import {
  ALL_MULTIPLAYER_GAME_IDS,
  isRaceGame,
  type MultiplayerGameId,
  type RoomOptions,
} from '../multiplayer/roomEngine';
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

export const PrivateRoomPage: React.FC = () => {
  const { code: routeCode } = useParams();
  const [searchParams] = useSearchParams();
  const initialParam = searchParams.get('game') as MultiplayerGameId | null;

  const ownerId = useArcadeStore((s) => s.getOwnerId());
  const username = useArcadeStore((s) => s.username);
  const {
    room,
    connected,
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
    initialParam && ALL_MULTIPLAYER_GAME_IDS.includes(initialParam) ? initialParam : 'chess-arena',
  );
  const [hostOptions, setHostOptions] = useState<RoomOptions>({
    memoryPairs: 8,
    dotsSize: 5,
    crossDifficulty: 'medium',
    slidingSize: 4,
  });
  const [joinCode, setJoinCode] = useState(routeCode ?? '');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (routeCode && ownerId && !room) {
      connectToRoom({
        action: 'join_room',
        code: routeCode.toUpperCase(),
        playerId: ownerId,
        playerName: username,
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routeCode, ownerId]);

  const handleCreate = () => {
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
    if (!joinCode.trim()) return;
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

  return (
    <OfflineGate featureName="Private Rooms" mode="realtime">
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-3xl sm:text-4xl">Private Room</h1>
            <p className="text-sm text-neutral-700 mt-1">
              Host invite-only 1v1 duels or up-to-14 player speed races with a 6-character code.
            </p>
          </div>
          {room && (
            <button onClick={disconnect} className="nb-btn bg-white px-4 py-2 text-sm font-bold">
              Exit Room
            </button>
          )}
        </div>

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
              <button onClick={handleCreate} className="nb-btn bg-[#6685FF] text-white w-full py-3 font-bold text-sm">
                Create Private Room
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
              <button type="submit" className="nb-btn bg-[#B7F7A8] w-full py-3 font-bold text-sm flex items-center justify-center gap-2">
                <KeyRound className="w-4 h-4" /> Join Room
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
  );
};
