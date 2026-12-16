import React, { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { KeyRound, Loader2, Swords } from 'lucide-react';
import { OfflineGate } from '../components/OfflineGate';
import { VoiceChatBar } from '../components/VoiceChatBar';
import { getGameBySlug } from '../games/catalog';
import { resolveGameComponent } from '../games/registry';
import { useMultiplayerRoom } from '../multiplayer/useMultiplayerRoom';
import { useStandaloneRoomVoice } from '../multiplayer/useVoiceChat';
import { isRaceGame, MATCHMAKING_GAME_IDS, type MultiplayerGameId } from '../multiplayer/roomEngine';
import { ensureGameAutoCached } from '../offline/downloadManager';
import { useArcadeStore } from '../store/useArcadeStore';

const MATCHMAKING_CARDS: { id: MultiplayerGameId; label: string }[] = [
  { id: 'tic-tac-toe', label: 'Tic-Tac-Toe' },
  { id: 'pixel-pong', label: 'Pixel Pong' },
  { id: 'chess-arena', label: 'Chess Arena' },
  { id: 'memory-match', label: 'Memory Match' },
  { id: 'dots-and-boxes', label: 'Dots & Boxes' },
];

export const MatchmakingPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const rawParam = searchParams.get('game') as MultiplayerGameId | null;
  const requestedPrivateOnly = rawParam !== null && isRaceGame(rawParam);

  const [selectedGame, setSelectedGame] = useState<MultiplayerGameId>(
    rawParam && MATCHMAKING_GAME_IDS.includes(rawParam) ? rawParam : 'tic-tac-toe',
  );

  const ownerId = useArcadeStore((s) => s.getOwnerId());
  const username = useArcadeStore((s) => s.username);
  const profileReady = useArcadeStore((s) => s.guestProfile !== null || s.user !== null);
  const isBrowserOnline = useArcadeStore((s) => s.isBrowserOnline);
  const refreshLocalState = useArcadeStore((s) => s.refreshLocalState);
  const { room, connected, connecting, error, connectToRoom, sendAction, requestRematch, disconnect } = useMultiplayerRoom();
  const voice = useStandaloneRoomVoice({
    roomCode: room?.code ?? null,
    playerId: ownerId,
    playerName: username || 'Player',
  });

  React.useEffect(() => {
    if (room?.gameId && isBrowserOnline) {
      void ensureGameAutoCached(room.gameId).then((cached) => {
        if (cached) void refreshLocalState();
      });
    }
  }, [room?.gameId, isBrowserOnline, refreshLocalState]);

  const startQueue = () => {
    if (connecting || !profileReady) return;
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
    <OfflineGate featureName="Matchmaking" mode="realtime">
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

        {requestedPrivateOnly && !room && (
          <div className="nb-card bg-[#FFE14D] p-5 flex flex-wrap items-center justify-between gap-4">
            <div className="text-sm font-bold">
              {rawParam === 'cross-math' ? 'Cross Math' : '15 Sliding Puzzle'} uses Private Rooms only (up to 14 players, Host starts).
            </div>
            <Link
              to={`/room?game=${rawParam}`}
              className="nb-btn bg-[#6685FF] text-white px-4 py-2 text-xs font-bold flex items-center gap-1.5"
            >
              <KeyRound className="w-4 h-4" /> Open Private Room
            </Link>
          </div>
        )}

        {error && <div className="nb-card bg-[#FF70A6] p-4 font-bold text-sm">{error}</div>}

        {!room ? (
          <div className="nb-card p-6 sm:p-8 bg-white max-w-2xl space-y-5">
            <div>
              <label className="block font-mono text-xs font-bold mb-2">SELECT 1V1 GAME</label>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {MATCHMAKING_CARDS.map((g) => (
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
              disabled={connecting || !profileReady}
              className="nb-btn bg-[#6685FF] text-white w-full py-3 font-bold flex items-center justify-center gap-2 disabled:opacity-60"
            >
              {connecting ? <Loader2 className="w-5 h-5 animate-spin" /> : <Swords className="w-5 h-5" />}
              {connecting ? 'Searching Matchmaking...' : 'Find Opponent Now'}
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
        ) : gameMeta && GameComponent && me ? (
          <div className="nb-card p-4 sm:p-8 bg-white">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-4 mb-4 border-b-2 border-[#171717] font-mono text-xs">
              <span>ROOM: <strong>{room.code}</strong></span>
              <span>OPPONENT: <strong>{opponent?.name ?? 'Waiting'}</strong> ({opponent?.connected ? 'Connected' : 'Disconnected'})</span>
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
  );
};
