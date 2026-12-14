import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { collection, getDocs, limit, orderBy, query } from 'firebase/firestore';
import { Users } from 'lucide-react';
import { OfflineGate } from '../components/OfflineGate';
import { db as firestore } from '../lib/firebase';

interface CommunityPlayer {
  uid: string;
  username: string;
  level: number;
  xp: number;
  wins: number;
}

export const CommunityPage: React.FC = () => {
  const [players, setPlayers] = useState<CommunityPlayer[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const q = query(collection(firestore, 'users'), orderBy('xp', 'desc'), limit(12));
    getDocs(q)
      .then((snap) => {
        setPlayers(
          snap.docs.map((d) => ({
            uid: d.id,
            username: String(d.data().username ?? 'Player'),
            level: Number(d.data().level ?? 1),
            xp: Number(d.data().xp ?? 0),
            wins: Number(d.data().wins ?? 0),
          })),
        );
      })
      .catch(() => setPlayers([]))
      .finally(() => setLoading(false));
  }, []);

  return (
    <OfflineGate featureName="Community Hub">
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-3xl sm:text-4xl">Community</h1>
            <p className="text-sm text-neutral-700 mt-1">
              Top registered ARCADEHUB players, active multiplayer arenas, and seasonal challenges.
            </p>
          </div>
          <Link to="/friends" className="nb-btn bg-[#B7F7A8] px-4 py-2 text-sm font-bold flex items-center gap-2">
            <Users className="w-4 h-4" /> Manage Friends
          </Link>
        </div>

        <div className="nb-card bg-white p-6">
          <h2 className="font-display text-xl mb-4">Top Registered Players by XP</h2>
          {loading ? (
            <p className="font-mono text-sm">Loading community profiles...</p>
          ) : players.length === 0 ? (
            <p className="text-sm text-neutral-600">
              No registered player profiles yet. Sign in to create the first public profile on this deployment!
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {players.map((p, idx) => (
                <div key={p.uid} className="nb-border-2 bg-[#FFFDF5] p-4 flex items-center justify-between">
                  <div>
                    <div className="font-bold">#{idx + 1} {p.username}</div>
                    <div className="font-mono text-xs text-neutral-600 tabular-nums">
                      LVL {p.level} · {p.wins} wins
                    </div>
                  </div>
                  <div className="font-mono text-sm font-bold tabular-nums">{p.xp} XP</div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </OfflineGate>
  );
};
