import React, { useState } from 'react';
import { MousePointer2, Trash2, Volume2, VolumeX } from 'lucide-react';
import { PWAInstallButton } from '../components/PWAInstallButton';
import {
  applyCursorTheme,
  getCursorPreviewSvgs,
  getSavedCursorTheme,
  type CursorThemeId,
} from '../lib/customCursor';
import { offlineDB } from '../offline/db';
import { useArcadeStore } from '../store/useArcadeStore';

export const SettingsPage: React.FC = () => {
  const soundEnabled = useArcadeStore((s) => s.soundEnabled);
  const toggleSound = useArcadeStore((s) => s.toggleSound);
  const refreshLocalState = useArcadeStore((s) => s.refreshLocalState);
  const [cursorTheme, setCursorTheme] = useState<CursorThemeId>(() => getSavedCursorTheme());
  const [confirmClear, setConfirmClear] = useState(false);
  const [clearedMsg, setClearedMsg] = useState<string | null>(null);

  const handleCursorChange = (theme: CursorThemeId) => {
    setCursorTheme(theme);
    applyCursorTheme(theme);
  };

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

        <div className="border-t-2 border-neutral-200 pt-5 space-y-3">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h2 className="font-bold text-base flex items-center gap-2">
                <MousePointer2 className="w-4 h-4" /> Neobrutalist Custom Cursor
              </h2>
              <p className="text-sm text-neutral-600">
                Choose your desktop pointer pack across menus, buttons, inputs, and game canvases.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {(
              [
                { id: 'gold', label: 'Default Gold', bg: 'bg-[#FFE14D]' },
                { id: 'electric', label: 'Electric Pop', bg: 'bg-[#6685FF] text-white' },
                { id: 'system', label: 'System Default', bg: 'bg-neutral-100' },
              ] as const
            ).map((opt) => {
              const active = cursorTheme === opt.id;
              const previews = opt.id === 'system' ? null : getCursorPreviewSvgs(opt.id);
              return (
                <button
                  key={opt.id}
                  onClick={() => handleCursorChange(opt.id)}
                  className={`nb-btn p-3 text-left flex flex-col gap-2 ${
                    active ? opt.bg : 'bg-white'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-sm">{opt.label}</span>
                    {active && (
                      <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 bg-[#171717] text-[#FFE14D]">
                        ACTIVE
                      </span>
                    )}
                  </div>
                  {previews ? (
                    <div className="flex items-center gap-1.5 bg-[#FFFDF5] nb-border-2 px-2 py-1.5">
                      {Object.entries(previews).map(([name, svg]) => (
                        <img
                          key={name}
                          src={`data:image/svg+xml,${encodeURIComponent(svg)}`}
                          alt={`${opt.label} ${name} cursor`}
                          className="w-5 h-5"
                        />
                      ))}
                    </div>
                  ) : (
                    <p className="font-mono text-xs text-neutral-600 py-1.5">Standard OS cursor</p>
                  )}
                </button>
              );
            })}
          </div>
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
