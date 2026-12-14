import React, { useEffect, useState } from 'react';
import { Award, Lock } from 'lucide-react';
import { ACHIEVEMENT_CATALOG } from '../games/catalog';
import { offlineDB } from '../offline/db';
import { useArcadeStore } from '../store/useArcadeStore';
import type { LocalAchievement } from '../types/arcade';

export const AchievementsPage: React.FC = () => {
  const ownerId = useArcadeStore((s) => s.getOwnerId());
  const [unlocked, setUnlocked] = useState<LocalAchievement[]>([]);

  useEffect(() => {
    offlineDB.local_achievements.where('ownerId').equals(ownerId).toArray().then(setUnlocked);
  }, [ownerId]);

  const unlockedMap = new Map(unlocked.map((a) => [a.achievementId, a]));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl sm:text-4xl">Achievements</h1>
        <p className="text-sm text-neutral-700 mt-1">
          Unlocked {unlocked.length} of {ACHIEVEMENT_CATALOG.length} milestones. Offline unlocks stay marked as local until verified online.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {ACHIEVEMENT_CATALOG.map((def) => {
          const item = unlockedMap.get(def.id);
          return (
            <div
              key={def.id}
              className={`nb-card p-5 flex items-start justify-between gap-4 ${
                item ? 'bg-[#B7F7A8]' : 'bg-white opacity-85'
              }`}
            >
              <div className="flex items-start gap-3">
                <div className="w-11 h-11 nb-border-2 bg-white flex items-center justify-center shrink-0">
                  {item ? <Award className="w-5 h-5 text-[#171717]" /> : <Lock className="w-5 h-5 text-neutral-400" />}
                </div>
                <div>
                  <h2 className="font-display text-lg">{def.title}</h2>
                  <p className="text-sm text-neutral-800 mt-0.5">{def.description}</p>
                  <p className="font-mono text-xs text-neutral-600 mt-1">
                    Goal: {def.conditionLabel} · +{def.xpReward} XP
                  </p>
                </div>
              </div>
              <span className="font-mono text-xs font-bold shrink-0">
                {item ? 'UNLOCKED' : 'LOCKED'}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
};
