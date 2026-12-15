import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Trophy } from 'lucide-react';
import { OfflineGate } from '../components/OfflineGate';
import { getApiUrl } from '../lib/backendUrl';

interface TournamentItem {
  id: string;
  title: string;
  gameId: string;
  format: string;
  status: string;
  prizeXp: number;
}

export const TournamentsPage: React.FC = () => {
  const [tournaments, setTournaments] = useState<TournamentItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch(getApiUrl('/api/tournaments'))
      .then((r) => {
        const ct = r.headers.get('content-type') ?? '';
        if (!r.ok || !ct.includes('application/json')) return { tournaments: [] };
        return r.json();
      })
      .then((d) => setTournaments(d.tournaments ?? []))
      .catch(() => setTournaments([]))
      .finally(() => setLoading(false));
  }, []);

  return (
    <OfflineGate featureName="Online Tournaments" mode="realtime">
      <div className="space-y-6">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl">Online Tournaments</h1>
          <p className="text-sm text-neutral-700 mt-1">
            Scheduled competitive brackets across Pixel Pong, Chess Arena, and Tic-Tac-Toe Arena.
          </p>
        </div>

        {loading ? (
          <div className="nb-card p-8 font-mono text-sm">Loading tournament schedule...</div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {tournaments.map((t) => (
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
        )}
      </div>
    </OfflineGate>
  );
};
