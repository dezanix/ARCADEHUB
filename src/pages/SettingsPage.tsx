import React, { useState } from 'react';
import { Trash2, Volume2, VolumeX } from 'lucide-react';
import { PWAInstallButton } from '../components/PWAInstallButton';
import { offlineDB } from '../offline/db';
import { useArcadeStore } from '../store/useArcadeStore';

export const SettingsPage: React.FC = () => {
  const soundEnabled = useArcadeStore((s) => s.soundEnabled);
  const toggleSound = useArcadeStore((s) => s.toggleSound);
  const refreshLocalState = useArcadeStore((s) => s.refreshLocalState);
  const [confirmClear, setConfirmClear] = useState(false);
  const [clearedMsg, setClearedMsg] = useState<string | null>(null);

  const handleClearOffline = async () => {
    await offlineDB.downloaded_games.clear();
    if (typeof window !== 'undefined' && 'caches' in window) {
      await caches.delete('arcadehub-offline-bundles-v1');
    }
    await refreshLocalState();
    setConfirmClear(false);
    setClearedMsg('Cached game packages cleared. Your saves and scores remain intact.');
  };

  return (
    <div className="space-y-6 max-w-2xl">
      <h1 className="font-display text-3xl sm:text-4xl">Settings</h1>

      <div className="nb-card p-6 bg-white space-y-6">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2 className="font-bold text-base">Web Audio Sound Effects</h2>
            <p className="text-sm text-neutral-600">Toggle synthesized arcade sound effects across all 12 games.</p>
          </div>
          <button onClick={() => toggleSound()} className="nb-btn bg-[#FFE14D] px-4 py-2 text-sm font-bold flex items-center gap-2">
            {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            {soundEnabled ? 'Enabled' : 'Muted'}
          </button>
        </div>

        <div className="border-t-2 border-neutral-200 pt-5 flex items-center justify-between gap-4">
          <div>
            <h2 className="font-bold text-base">Install ARCADEHUB App</h2>
            <p className="text-sm text-neutral-600">Install as a standalone PWA for offline home-screen launch.</p>
          </div>
          <PWAInstallButton />
        </div>

        <div className="border-t-2 border-neutral-200 pt-5 space-y-3">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h2 className="font-bold text-base">Clear Downloaded Game Packs</h2>
              <p className="text-sm text-neutral-600">Free browser cache space without deleting local saves.</p>
            </div>
            <button onClick={() => setConfirmClear(true)} className="nb-btn bg-white px-4 py-2 text-sm font-bold flex items-center gap-2">
              <Trash2 className="w-4 h-4" /> Clear Cache
            </button>
          </div>

          {confirmClear && (
            <div className="nb-border-2 bg-[#FF70A6]/30 p-4 flex items-center justify-between gap-3">
              <span className="text-sm font-bold">Confirm removing cached game bundles?</span>
              <div className="flex gap-2">
                <button onClick={handleClearOffline} className="nb-btn bg-[#171717] text-white px-3 py-1.5 text-xs font-bold">
                  Confirm
                </button>
                <button onClick={() => setConfirmClear(false)} className="nb-btn bg-white px-3 py-1.5 text-xs font-bold">
                  Cancel
                </button>
              </div>
            </div>
          )}

          {clearedMsg && <p className="text-xs font-mono font-bold text-emerald-700">{clearedMsg}</p>}
        </div>
      </div>
    </div>
  );
};
