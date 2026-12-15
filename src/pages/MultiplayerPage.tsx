import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { KeyRound, RefreshCw, Swords, Trophy, Users } from 'lucide-react';
import { OfflineGate } from '../components/OfflineGate';
import { GAME_CATALOG } from '../games/catalog';
import { GameArtwork } from '../components/GameArtwork';
import { isRaceGame, type MultiplayerGameId } from '../multiplayer/roomEngine';
import { subscribeOpenLobbiesRtdb, type PublicRoomSummary } from '../multiplayer/rtdbService';

export const MultiplayerPage: React.FC = () => {
  const mpGames = GAME_CATALOG.filter((g) => g.multiplayerSupported);
  const duelGames = mpGames.filter((g) => !isRaceGame(g.slug as MultiplayerGameId));
  const raceGames = mpGames.filter((g) => isRaceGame(g.slug as MultiplayerGameId));
  const [rooms, setRooms] = useState<PublicRoomSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [lobbyError, setLobbyError] = useState<string | null>(null);
  const [subKey, setSubKey] = useState(0);

  useEffect(() => {
    setLoading(true);
    setLobbyError(null);
    const unsubscribe = subscribeOpenLobbiesRtdb(
      (list) => {
        setRooms(list);
        setLoading(false);
      },
      (errMsg) => {
        setLobbyError(errMsg);
        setRooms([]);
        setLoading(false);
      },
    );
    return () => unsubscribe();
  }, [subKey]);

  return (
    <OfflineGate featureName="Online Multiplayer" mode="realtime">
      <div className="space-y-8">
        <div className="nb-card bg-[#6685FF] text-white p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div>
            <h1 className="font-display text-3xl sm:text-4xl">Multiplayer Arena</h1>
            <p className="mt-2 text-sm text-white/90 max-w-2xl">
              Live Firebase Realtime Database rooms for 1v1 duels and private up-to-14 player speed races.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link to="/matchmaking" className="nb-btn bg-[#FFE14D] text-[#171717] px-5 py-2.5 text-sm font-bold flex items-center gap-2">
              <Swords className="w-4 h-4" /> Quick Matchmaking
            </Link>
            <Link to="/room" className="nb-btn bg-white text-[#171717] px-5 py-2.5 text-sm font-bold flex items-center gap-2">
              <KeyRound className="w-4 h-4" /> Private Room
            </Link>
          </div>
        </div>

        <section className="space-y-4">
          <h2 className="font-display text-2xl">Online 1v1 Titles</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {duelGames.map((game) => (
              <div key={game.id} className="nb-card overflow-hidden flex flex-col">
                <div className="aspect-[4/3] border-b-[3px] border-[#171717]">
                  <GameArtwork game={game} />
                </div>
                <div className="p-4 flex-1 flex flex-col justify-between gap-4">
                  <div>
                    <h3 className="font-display text-xl">{game.title}</h3>
                    <p className="text-xs font-mono text-neutral-600 mt-1">{game.genre} · Real-Time 1v1</p>
                  </div>
                  <div className="flex gap-2">
                    <Link
                      to={`/matchmaking?game=${game.slug}`}
                      className="nb-btn bg-[#FFE14D] px-4 py-2 text-xs font-bold flex-1 text-center"
                    >
                      Find Match
                    </Link>
                    <Link
                      to={`/room?game=${game.slug}`}
                      className="nb-btn bg-white px-4 py-2 text-xs font-bold text-center"
                    >
                      Create Room
                    </Link>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-2xl flex items-center gap-2">
              <Trophy className="w-6 h-6" /> Private Puzzle Races (Up to 14 Players)
            </h2>
            <span className="font-mono text-xs font-bold bg-[#FFE14D] nb-border-2 px-3 py-1">
              PRIVATE ROOMS ONLY · HOST STARTS · LAST PLAYER LOSES
            </span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {raceGames.map((game) => (
              <div key={game.id} className="nb-card overflow-hidden flex flex-col sm:flex-row">
                <div className="sm:w-52 aspect-[4/3] sm:aspect-auto border-b-[3px] sm:border-b-0 sm:border-r-[3px] border-[#171717] shrink-0">
                  <GameArtwork game={game} />
                </div>
                <div className="p-5 flex-1 flex flex-col justify-between gap-4 bg-white">
                  <div>
                    <h3 className="font-display text-xl">{game.title}</h3>
                    <p className="text-xs font-mono text-neutral-600 mt-1">
                      Up to 14 Players · Identical Shared Puzzle · Private Solving
                    </p>
                    <p className="text-xs text-neutral-700 mt-2">
                      First to solve places 1st, then 2nd, 3rd... Last unsolved player loses when everyone else finishes.
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <Link
                      to={`/room?game=${game.slug}`}
                      className="nb-btn bg-[#6685FF] text-white px-4 py-2 text-xs font-bold flex-1 text-center flex items-center justify-center gap-1.5"
                    >
                      <KeyRound className="w-3.5 h-3.5" /> Create Private Room
                    </Link>
                    <Link
                      to={`/room?join=1&game=${game.slug}`}
                      className="nb-btn bg-[#B7F7A8] px-4 py-2 text-xs font-bold text-center"
                    >
                      Join Code
                    </Link>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="nb-card p-6 bg-white space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-xl flex items-center gap-2">
              <Users className="w-5 h-5" /> Open Lobbies
            </h2>
            <button onClick={() => setSubKey((k) => k + 1)} className="nb-btn bg-white px-3 py-1.5 text-xs font-bold flex items-center gap-1.5">
              <RefreshCw className="w-3.5 h-3.5" /> Refresh
            </button>
          </div>
          {lobbyError && (
            <div className="nb-border-2 bg-[#FF70A6] p-3 text-xs font-bold">{lobbyError}</div>
          )}
          {loading ? (
            <p className="font-mono text-sm text-neutral-600">Checking live lobbies...</p>
          ) : rooms.length === 0 ? (
            <p className="text-sm text-neutral-600">
              No public lobbies waiting right now. Start a Quick Match or create a Private Room to invite friends.
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
              {rooms.map((r) => (
                <Link
                  key={r.code}
                  to={`/room/${r.code}`}
                  className="nb-border-2 bg-[#FFFDF5] p-3 hover:bg-[#FFE14D] transition-colors flex items-center justify-between"
                >
                  <div>
                    <div className="font-bold text-sm">{r.gameId}</div>
                    <div className="font-mono text-xs text-neutral-600">
                      Host: {r.hostName} · {r.playersCount}/{r.maxPlayers}
                    </div>
                  </div>
                  <span className="font-mono text-xs font-bold">{r.code}</span>
                </Link>
              ))}
            </div>
          )}
        </section>
      </div>
    </OfflineGate>
  );
};
