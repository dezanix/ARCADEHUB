import React, { useEffect, useState } from 'react';
import { Bell } from 'lucide-react';
import { offlineDB } from '../offline/db';
import { useArcadeStore } from '../store/useArcadeStore';

export const NotificationsPage: React.FC = () => {
  const ownerId = useArcadeStore((s) => s.getOwnerId());
  const pendingSyncCount = useArcadeStore((s) => s.pendingSyncCount);
  const [items, setItems] = useState<{ id: string; title: string; body: string; time: number }[]>([]);

  useEffect(() => {
    offlineDB.local_achievements
      .where('ownerId')
      .equals(ownerId)
      .toArray()
      .then((achs) => {
        const list = achs.map((a) => ({
          id: a.id,
          title: `Unlocked: ${a.title}`,
          body: `${a.description} (+${a.xpReward} XP)`,
          time: a.unlockedAt,
        }));
        if (pendingSyncCount > 0) {
          list.unshift({
            id: 'sync-pending',
            title: 'Cloud Sync Pending',
            body: `${pendingSyncCount} local item(s) waiting for cloud sync.`,
            time: Date.now(),
          });
        }
        setItems(list.sort((a, b) => b.time - a.time));
      });
  }, [ownerId, pendingSyncCount]);

  return (
    <div className="space-y-6">
      <h1 className="font-display text-3xl sm:text-4xl">Notifications</h1>

      {items.length === 0 ? (
        <div className="nb-card p-8 bg-white text-center">
          <Bell className="w-8 h-8 mx-auto mb-2 text-neutral-400" />
          <p className="font-bold">You are all caught up.</p>
          <p className="text-sm text-neutral-600 mt-1">
            Achievement unlocks, friend requests, and sync notices appear here.
          </p>
        </div>
      ) : (
        <div className="space-y-3 max-w-2xl">
          {items.map((n) => (
            <div key={n.id} className="nb-card p-4 bg-white">
              <div className="font-bold text-sm">{n.title}</div>
              <p className="text-sm text-neutral-700 mt-0.5">{n.body}</p>
              <div className="font-mono text-[11px] text-neutral-500 mt-1">
                {new Date(n.time).toLocaleString()}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
