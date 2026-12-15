import React from 'react';
import { Link } from 'react-router-dom';
import { WifiOff, HardDrive } from 'lucide-react';
import { useArcadeStore } from '../store/useArcadeStore';

export const OfflineGate: React.FC<{
  featureName: string;
  mode?: 'online' | 'realtime';
  children: React.ReactNode;
}> = ({ featureName, children }) => {
  const isBrowserOnline = useArcadeStore((s) => s.isBrowserOnline);
  const refreshConnectivity = useArcadeStore((s) => s.refreshConnectivity);

  if (isBrowserOnline) {
    return <>{children}</>;
  }

  return (
    <div className="nb-card bg-[#FFE14D] p-8 max-w-xl mx-auto my-8 text-center">
      <div className="inline-flex items-center justify-center w-14 h-14 nb-border bg-white mb-4">
        <WifiOff className="w-7 h-7 text-[#171717]" />
      </div>
      <h2 className="font-display text-2xl mb-2">Internet Required for {featureName}</h2>
      <p className="text-sm text-[#171717] mb-6 leading-relaxed">
        You are currently offline. Online multiplayer, matchmaking, cloud sync, and global leaderboards are disabled until your connection returns. All single-player games and local saves remain available.
      </p>
      <div className="flex flex-wrap justify-center gap-3">
        <button onClick={() => refreshConnectivity()} className="nb-btn bg-white px-5 py-2.5 text-sm font-bold">
          Retry Connection
        </button>
        <Link to="/offline" className="nb-btn bg-[#B7F7A8] px-5 py-2.5 text-sm font-bold flex items-center gap-2">
          <HardDrive className="w-4 h-4" /> Open Offline Library
        </Link>
      </div>
    </div>
  );
};
