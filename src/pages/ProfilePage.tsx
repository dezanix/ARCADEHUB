import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Award, Play, Save, Settings, UserCheck } from 'lucide-react';
import { doc, setDoc } from 'firebase/firestore';
import { db as firestore } from '../lib/firebase';
import { getGameBySlug } from '../games/catalog';
import { offlineDB } from '../offline/db';
import { useArcadeStore } from '../store/useArcadeStore';
import type { LocalGameSave, LocalGameSession } from '../types/arcade';

export const ProfilePage: React.FC = () => {
  const user = useArcadeStore((s) => s.user);
  const guestProfile = useArcadeStore((s) => s.guestProfile);
  const ownerId = useArcadeStore((s) => s.getOwnerId());
  const username = useArcadeStore((s) => s.username);
  const avatarColor = useArcadeStore((s) => s.avatarColor);
  const xp = useArcadeStore((s) => s.xp);
  const level = useArcadeStore((s) => s.level);
  const favorites = useArcadeStore((s) => s.favorites);
  const refreshLocalState = useArcadeStore((s) => s.refreshLocalState);

  const [saves, setSaves] = useState<LocalGameSave[]>([]);
  const [sessions, setSessions] = useState<LocalGameSession[]>([]);
  const [editName, setEditName] = useState(username);
  const [savedToast, setSavedToast] = useState(false);

  useEffect(() => {
    setEditName(username);
  }, [username]);

  useEffect(() => {
    Promise.all([
      offlineDB.local_game_saves.where('ownerId').equals(ownerId).toArray(),
      offlineDB.local_game_sessions.where('ownerId').equals(ownerId).toArray(),
    ]).then(([s, sess]) => {
      setSaves(s.sort((a, b) => b.updatedAt - a.updatedAt));
      setSessions(sess.sort((a, b) => b.createdAt - a.createdAt).slice(0, 10));
    });
  }, [ownerId]);

  const handleUpdateName = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = editName.trim().slice(0, 32);
    if (!trimmed) return;
    if (user) {
      await setDoc(
        doc(firestore, 'users', user.uid),
        { username: trimmed, updatedAt: new Date().toISOString() },
        { merge: true },
      );
    } else if (guestProfile) {
      await offlineDB.guest_profiles.update(guestProfile.id, {
        displayName: trimmed,
        updatedAt: Date.now(),
      });
    }
    await refreshLocalState();
    setSavedToast(true);
    setTimeout(() => setSavedToast(false), 2000);
  };

  const xpIntoLevel = xp % 250;

  return (
    <div className="space-y-8">
      <div className="nb-card bg-white p-6 sm:p-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
        <div className="flex items-center gap-5">
          <div
            className="w-20 h-20 nb-border flex items-center justify-center font-display text-3xl shrink-0"
            style={{ backgroundColor: avatarColor }}
          >
            {username.slice(0, 2).toUpperCase()}
          </div>
          <div>
            <p className="font-mono text-xs text-neutral-600">
              {user ? 'REGISTERED PLAYER · CLOUD SYNC ENABLED' : 'GUEST IDENTITY · LOCAL STORAGE'}
            </p>
            <h1 className="font-display text-3xl mt-0.5">{username}</h1>
            <div className="mt-2 flex items-center gap-3 font-mono text-xs">
              <span className="font-bold">LEVEL {level}</span>
              <span className="tabular-nums">{xp} Total XP</span>
            </div>
            <div className="mt-1.5 w-48 h-3 nb-border-2 bg-[#FFFDF5] overflow-hidden">
              <div className="h-full bg-[#6685FF]" style={{ width: `${(xpIntoLevel / 250) * 100}%` }} />
            </div>
          </div>
        </div>

        <div className="flex flex-wrap gap-3">
          <Link to="/achievements" className="nb-btn bg-[#FFE14D] px-4 py-2 text-sm font-bold flex items-center gap-1.5">
            <Award className="w-4 h-4" /> Achievements
          </Link>
          <Link to="/settings" className="nb-btn bg-white px-4 py-2 text-sm font-bold flex items-center gap-1.5">
            <Settings className="w-4 h-4" /> Settings
          </Link>
          <Link to="/auth" className="nb-btn bg-[#B7F7A8] px-4 py-2 text-sm font-bold flex items-center gap-1.5">
            <UserCheck className="w-4 h-4" /> {user ? 'Manage Account' : 'Upgrade to Cloud Account'}
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <form onSubmit={handleUpdateName} className="nb-card p-6 bg-white space-y-4">
          <h2 className="font-display text-xl">Display Name</h2>
          <div className="flex gap-2">
            <input
              type="text"
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              maxLength={32}
              className="flex-1 nb-border-2 bg-[#FFFDF5] px-3 py-2 text-sm font-bold"
            />
            <button type="submit" className="nb-btn bg-[#FFE14D] px-4 py-2 text-sm font-bold">
              Update
            </button>
          </div>
          {savedToast && <p className="text-xs font-mono font-bold text-emerald-700">Name updated.</p>}
        </form>

        <div className="nb-card p-6 bg-white space-y-3">
          <h2 className="font-display text-xl">Favorite Games ({favorites.length})</h2>
          {favorites.length === 0 ? (
            <p className="text-sm text-neutral-600">Tap the heart icon on any game card to pin favorites here.</p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {favorites.map((id) => {
                const g = getGameBySlug(id);
                return g ? (
                  <Link key={id} to={`/play/${g.slug}`} className="nb-btn bg-[#FFFDF5] px-3 py-1.5 text-xs font-bold">
                    {g.title}
                  </Link>
                ) : null;
              })}
            </div>
          )}
        </div>
      </div>

      {/* Saved Games */}
      <section className="nb-card p-6 bg-white space-y-4">
        <h2 className="font-display text-xl flex items-center gap-2">
          <Save className="w-5 h-5" /> Saved Game Snapshots ({saves.length})
        </h2>
        {saves.length === 0 ? (
          <p className="text-sm text-neutral-600">
            No active mid-game saves yet. Use the Save button inside Block Master, Chess Arena, Number Merge, or Sudoku Master.
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {saves.map((s) => {
              const g = getGameBySlug(s.gameId);
              return (
                <div key={s.id} className="nb-border-2 bg-[#FFFDF5] p-4 flex flex-col justify-between gap-3">
                  <div>
                    <div className="font-bold">{g?.title ?? s.gameId}</div>
                    <div className="font-mono text-xs text-neutral-600 mt-1">{s.label}</div>
                    <div className="font-mono text-[11px] text-neutral-500 mt-1">
                      Sync: {s.syncStatus} · {new Date(s.updatedAt).toLocaleString()}
                    </div>
                  </div>
                  <Link to={`/play/${s.gameId}`} className="nb-btn bg-[#FFE14D] px-4 py-2 text-xs font-bold flex items-center justify-center gap-1.5">
                    <Play className="w-3.5 h-3.5 fill-current" /> Resume
                  </Link>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Play History */}
      <section className="nb-card p-6 bg-white space-y-4">
        <h2 className="font-display text-xl">Recent Local Sessions</h2>
        {sessions.length === 0 ? (
          <p className="text-sm text-neutral-600">Play any game to start building your session history.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b-2 border-[#171717] font-mono text-xs">
                  <th className="py-2">GAME</th>
                  <th className="py-2">MODE</th>
                  <th className="py-2">SCORE</th>
                  <th className="py-2">SYNC</th>
                </tr>
              </thead>
              <tbody>
                {sessions.map((sess) => (
                  <tr key={sess.id} className="border-b border-neutral-200">
                    <td className="py-2 font-bold">{getGameBySlug(sess.gameId)?.title ?? sess.gameId}</td>
                    <td className="py-2 font-mono text-xs">{sess.mode}</td>
                    <td className="py-2 font-mono tabular-nums">{sess.score}</td>
                    <td className="py-2 font-mono text-xs">{sess.syncStatus}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
