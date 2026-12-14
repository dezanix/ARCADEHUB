import React, { useEffect, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { Check, Copy, KeyRound, Play } from 'lucide-react';
import { OfflineGate } from '../components/OfflineGate';
import { getGameBySlug } from '../games/catalog';
import { resolveGameComponent } from '../games/registry';
import { useMultiplayerRoom } from '../multiplayer/useMultiplayerRoom';
import type { MultiplayerGameId } from '../multiplayer/roomEngine';
import { useArcadeStore } from '../store/useArcadeStore';

export const PrivateRoomPage: React.FC = () => {
  const { code: routeCode } = useParams();
  const [searchParams] = useSearchParams();
  const initialGame = (searchParams.get('game') as MultiplayerGameId) || 'chess-arena';

  const ownerId = useArcadeStore((s) => s.getOwnerId());
  const username = useArcadeStore((s) => s.username);
  const { room, connected, error, connectToRoom, toggleReady, sendAction, requestRematch, disconnect } =
    useMultiplayerRoom();

  const [selectedGame, setSelectedGame] = useState<MultiplayerGameId>(
    ['pixel-pong', 'tic-tac-toe', 'chess-arena'].includes(initialGame) ? initialGame : 'chess-arena',
  );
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

  return (
    <OfflineGate featureName="Private Rooms">
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-3xl sm:text-4xl">Private Room</h1>
            <p className="text-sm text-neutral-700 mt-1">
              Create an invite-only 6-character code or enter a friend&apos;s room code.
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
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: 'tic-tac-toe', label: 'Tic-Tac-Toe' },
                    { id: 'pixel-pong', label: 'Pixel Pong' },
                    { id: 'chess-arena', label: 'Chess Arena' },
                  ] as const
                ).map((g) => (
                  <button
                    key={g.id}
                    onClick={() => setSelectedGame(g.id)}
                    className={`nb-btn py-2 px-2 text-xs font-bold ${
                      selectedGame === g.id ? 'bg-[#FFE14D]' : 'bg-white'
                    }`}
                  >
                    {g.label}
                  </button>
                ))}
              </div>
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
          <div className="nb-card p-6 sm:p-8 bg-white max-w-2xl space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b-2 border-[#171717] pb-4">
              <div>
                <div className="font-mono text-xs text-neutral-500">ROOM CODE</div>
                <div className="font-display text-3xl tracking-widest">{room.code}</div>
              </div>
              <button onClick={copyCode} className="nb-btn bg-[#FFE14D] px-4 py-2 text-sm font-bold flex items-center gap-2">
                {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                {copied ? 'Copied' : 'Copy Code'}
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {room.players.map((p) => (
                <div key={p.playerId} className="nb-border-2 bg-[#FFFDF5] p-4 flex items-center justify-between">
                  <div>
                    <div className="font-bold">{p.name}</div>
                    <div className="font-mono text-xs text-neutral-600">{p.role.toUpperCase()}</div>
                  </div>
                  <span className={`font-mono text-xs font-bold px-2 py-1 border border-[#171717] ${p.ready ? 'bg-[#B7F7A8]' : 'bg-white'}`}>
                    {p.ready ? 'READY' : 'WAITING'}
                  </span>
                </div>
              ))}
              {room.players.length < 2 && (
                <div className="nb-border-2 border-dashed p-4 flex items-center justify-center text-xs font-mono text-neutral-500">
                  Waiting for challenger to join...
                </div>
              )}
            </div>

            {room.status === 'countdown' ? (
              <div className="nb-border-2 bg-[#FFE14D] p-4 text-center font-display text-2xl">
                Starting in {room.countdown}...
              </div>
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
              <span>
                OPPONENT: <strong>{opponent?.name ?? 'Guest'}</strong> ·{' '}
                {opponent?.connected ? 'Connected' : 'Disconnected (reconnecting window active)'}
              </span>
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
                opponentName: opponent?.name ?? 'Opponent',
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
