import React from 'react';
import { Link } from 'react-router-dom';
import { Trophy } from 'lucide-react';
import { OfflineGate } from '../components/OfflineGate';

interface TournamentItem {
  id: string;
  title: string;
  gameId: string;
  format: string;
  status: string;
  prizeXp: number;
}

const TOURNAMENT_SCHEDULE: TournamentItem[] = [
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
];

export const TournamentsPage: React.FC = () => {
  return (
    <OfflineGate featureName="Online Tournaments" mode="realtime">
      <div className="space-y-6">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl">Online Tournaments</h1>
          <p className="text-sm text-neutral-700 mt-1">
            Scheduled competitive brackets across Pixel Pong, Chess Arena, and Tic-Tac-Toe Arena.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {TOURNAMENT_SCHEDULE.map((t) => (
            <div key={t.id} className="nb-card p-6 bg-white flex flex-col justify-between gap-4">
              <div>
                <div className="flex items-center justify-between mb-3">
                  <Trophy className="w-6 h-6" />
                  <span className="font-mono text-xs font-bold">{t.prizeXp} XP</span>
                </div>
                <h2 className="font-display text-xl">{t.title}</h2>
                <p className="font-mono text-xs text-neutral-600 mt-2">
                  {t.format} · {t.status}
                </p>
              </div>
              <div className="flex gap-2">
                <Link
                  to={`/matchmaking?game=${t.gameId}`}
                  className="nb-btn bg-[#FFE14D] px-4 py-2 text-xs font-bold flex-1 text-center"
                >
                  Enter Qualifier
                </Link>
                <Link
                  to={`/play/${t.gameId}`}
                  className="nb-btn bg-white px-4 py-2 text-xs font-bold text-center"
                >
                  Practice
                </Link>
              </div>
            </div>
          ))}
        </div>
      </div>
    </OfflineGate>
  );
};
