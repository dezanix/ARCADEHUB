import React, { useEffect, useState } from 'react';
import { collection, getDocs, limit, orderBy, query, where } from 'firebase/firestore';
import { ShieldCheck, Trophy } from 'lucide-react';
import { db as firestore } from '../lib/firebase';
import { GAME_CATALOG } from '../games/catalog';
import { offlineDB } from '../offline/db';
import { useArcadeStore } from '../store/useArcadeStore';
import type { LocalScore } from '../types/arcade';

interface GlobalScoreRow {
  id: string;
  username: string;
  gameId: string;
  score: number;
  verified: boolean;
  mode: string;
}

export const LeaderboardsPage: React.FC = () => {
  const [selectedGame, setSelectedGame] = useState<string>('snake-rush');
  const [tab, setTab] = useState<'global' | 'local'>('local');
  const [localScores, setLocalScores] = useState<LocalScore[]>([]);
  const [globalScores, setGlobalScores] = useState<GlobalScoreRow[]>([]);
  const [loadingGlobal, setLoadingGlobal] = useState(false);

  const isBrowserOnline = useArcadeStore((s) => s.isBrowserOnline);

  useEffect(() => {
    offlineDB.local_scores
      .where('gameId')
      .equals(selectedGame)
      .toArray()
      .then((rows) => {
        setLocalScores(rows.sort((a, b) => b.score - a.score).slice(0, 20));
      });
  }, [selectedGame]);

  useEffect(() => {
    if (tab !== 'global' || !isBrowserOnline) return;
    let active = true;
    setLoadingGlobal(true);
    const q = query(
      collection(firestore, 'scores'),
      where('gameId', '==', selectedGame),
      where('verified', '==', true),
      orderBy('score', 'desc'),
      limit(25),
    );
    getDocs(q)
      .then((snap) => {
        if (!active) return;
        setGlobalScores(
          snap.docs.map((d) => ({
            id: d.id,
            username: String(d.data().username ?? 'Player'),
            gameId: String(d.data().gameId ?? selectedGame),
            score: Number(d.data().score ?? 0),
            verified: Boolean(d.data().verified),
            mode: String(d.data().mode ?? 'online'),
          })),
        );
      })
      .catch(() => {
        if (active) setGlobalScores([]);
      })
      .finally(() => {
        if (active) setLoadingGlobal(false);
      });
    return () => {
      active = false;
    };
  }, [tab, selectedGame, isBrowserOnline]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl sm:text-4xl">Leaderboards</h1>
        <p className="text-sm text-neutral-700 mt-1">
          Server-verified global competitive rankings remain strictly separated from local offline high scores.
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex gap-2">
          <button
            onClick={() => setTab('local')}
            className={`nb-btn px-4 py-2 text-sm font-bold ${tab === 'local' ? 'bg-[#FFE14D]' : 'bg-white'}`}
          >
            Local High Scores
          </button>
          <button
            onClick={() => setTab('global')}
            disabled={!isBrowserOnline}
            className={`nb-btn px-4 py-2 text-sm font-bold flex items-center gap-1.5 ${
              tab === 'global' ? 'bg-[#6685FF] text-white' : 'bg-white'
            }`}
          >
            <ShieldCheck className="w-4 h-4" />
            {isBrowserOnline ? 'Global Verified' : 'Global (Offline)'}
          </button>
        </div>

        <select
          aria-label="Filter leaderboard by game"
          value={selectedGame}
          onChange={(e) => setSelectedGame(e.target.value)}
          className="nb-border-2 bg-white px-4 py-2 text-sm font-bold"
        >
          {GAME_CATALOG.map((g) => (
            <option key={g.id} value={g.id}>
              {g.title}
            </option>
          ))}
        </select>
      </div>

      {tab === 'local' ? (
        <div className="nb-card bg-white overflow-x-auto">
          {localScores.length === 0 ? (
            <div className="p-8 text-center">
              <Trophy className="w-8 h-8 mx-auto mb-2 text-neutral-400" />
              <p className="font-bold">No local scores recorded for this game yet.</p>
              <p className="text-sm text-neutral-600 mt-1">Play a round offline or online to set your personal best.</p>
            </div>
          ) : (
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b-[3px] border-[#171717] bg-[#FFFDF5] font-mono text-xs">
                  <th className="p-3.5">RANK</th>
                  <th className="p-3.5">PLAYER</th>
                  <th className="p-3.5">MODE</th>
                  <th className="p-3.5">TRUST LEVEL</th>
                  <th className="p-3.5 text-right">SCORE</th>
                </tr>
              </thead>
              <tbody>
                {localScores.map((row, idx) => (
                  <tr key={row.id} className="border-b border-neutral-200">
                    <td className="p-3.5 font-mono font-bold tabular-nums">#{idx + 1}</td>
                    <td className="p-3.5 font-bold">{row.playerName}</td>
                    <td className="p-3.5 font-mono text-xs">{row.mode}</td>
                    <td className="p-3.5 font-mono text-xs text-neutral-600">Local (Unverified)</td>
                    <td className="p-3.5 text-right font-mono font-bold tabular-nums">{row.score}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      ) : (
        <div className="nb-card bg-white overflow-x-auto">
          {loadingGlobal ? (
            <div className="p-8 text-center font-mono text-sm">Loading verified rankings...</div>
          ) : globalScores.length === 0 ? (
            <div className="p-8 text-center">
              <ShieldCheck className="w-8 h-8 mx-auto mb-2 text-[#6685FF]" />
              <p className="font-bold">No verified competitive entries recorded for this title yet.</p>
              <p className="text-sm text-neutral-600 mt-1">
                Win online 1v1 matches while signed in to post verified leaderboard results.
              </p>
            </div>
          ) : (
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b-[3px] border-[#171717] bg-[#FFFDF5] font-mono text-xs">
                  <th className="p-3.5">RANK</th>
                  <th className="p-3.5">PLAYER</th>
                  <th className="p-3.5">MODE</th>
                  <th className="p-3.5 text-right">SCORE</th>
                </tr>
              </thead>
              <tbody>
                {globalScores.map((row, idx) => (
                  <tr key={row.id} className="border-b border-neutral-200">
                    <td className="p-3.5 font-mono font-bold tabular-nums">#{idx + 1}</td>
                    <td className="p-3.5 font-bold">{row.username}</td>
                    <td className="p-3.5 font-mono text-xs">{row.mode}</td>
                    <td className="p-3.5 text-right font-mono font-bold tabular-nums">{row.score}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
    </div>
  );
};
