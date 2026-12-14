import React, { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Loader2, Swords } from 'lucide-react';
import { OfflineGate } from '../components/OfflineGate';
import { getGameBySlug } from '../games/catalog';
import { resolveGameComponent } from '../games/registry';
import { useMultiplayerRoom } from '../multiplayer/useMultiplayerRoom';
import type { MultiplayerGameId } from '../multiplayer/roomEngine';
import { useArcadeStore } from '../store/useArcadeStore';

export const MatchmakingPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const initialGame = (searchParams.get('game') as MultiplayerGameId) || 'tic-tac-toe';
  const [selectedGame, setSelectedGame] = useState<MultiplayerGameId>(
    ['pixel-pong', 'tic-tac-toe', 'chess-arena'].includes(initialGame) ? initialGame : 'tic-tac-toe',
  );

  const ownerId = useArcadeStore((s) => s.getOwnerId());
  const username = useArcadeStore((s) => s.username);
  const { room, connected, error, connectToRoom, sendAction, requestRematch, disconnect } = useMultiplayerRoom();

  const startQueue = () => {
    connectToRoom({
      action: 'matchmake',
      gameId: selectedGame,
      playerId: ownerId,
      playerName: username,
    });
  };

  const gameMeta = getGameBySlug(room?.gameId ?? selectedGame);
  const GameComponent = gameMeta ? resolveGameComponent(gameMeta.slug) : null;
  const me = room?.players.find((p) => p.playerId === ownerId);
  const opponent = room?.players.find((p) => p.playerId !== ownerId);

  return (
    <OfflineGate featureName="Matchmaking">
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-3xl sm:text-4xl">Quick Matchmaking</h1>
            <p className="text-sm text-neutral-700 mt-1">
              Automatically pair with the next online challenger in a server-verified 1v1 room.
            </p>
          </div>
          {room && (
            <button onClick={disconnect} className="nb-btn bg-white px-4 py-2 text-sm font-bold">
              Leave Match
            </button>
          )}
        </div>

        {error && <div className="nb-card bg-[#FF70A6] p-4 font-bold text-sm">{error}</div>}

        {!room ? (
          <div className="nb-card p-6 sm:p-8 bg-white max-w-xl space-y-5">
            <div>
              <label className="block font-mono text-xs font-bold mb-2">SELECT GAME</label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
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
                    className={`nb-btn py-2.5 px-3 text-sm font-bold ${
                      selectedGame === g.id ? 'bg-[#FFE14D]' : 'bg-white'
                    }`}
                  >
                    {g.label}
                  </button>
                ))}
              </div>
            </div>

            <button
              onClick={startQueue}
              className="nb-btn bg-[#6685FF] text-white w-full py-3 font-bold flex items-center justify-center gap-2"
            >
              <Swords className="w-5 h-5" /> Find Opponent Now
            </button>
          </div>
        ) : room.status === 'waiting' || room.status === 'countdown' ? (
          <div className="nb-card bg-[#FFE14D] p-8 max-w-xl text-center space-y-4">
            <Loader2 className="w-10 h-10 mx-auto animate-spin" />
            <h2 className="font-display text-2xl">
              {room.status === 'countdown'
                ? `Match Starting in ${room.countdown}...`
                : `Searching for Opponent (${room.code})`}
            </h2>
            <p className="font-mono text-xs">
              Share room code <strong>{room.code}</strong> or wait for another queued player.
            </p>
          </div>
        ) : gameMeta && GameComponent && me ? (
          <div className="nb-card p-4 sm:p-8 bg-white">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-4 mb-6 border-b-2 border-[#171717] font-mono text-xs">
              <span>ROOM: <strong>{room.code}</strong></span>
              <span>OPPONENT: <strong>{opponent?.name ?? 'Waiting'}</strong> ({opponent?.connected ? 'Connected' : 'Disconnected'})</span>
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
