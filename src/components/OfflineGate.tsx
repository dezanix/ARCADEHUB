import React from 'react';
import { Link } from 'react-router-dom';
import { WifiOff, HardDrive, ServerCrash, Gamepad2 } from 'lucide-react';
import { useArcadeStore } from '../store/useArcadeStore';

export const OfflineGate: React.FC<{
  featureName: string;
  mode?: 'online' | 'realtime';
  children: React.ReactNode;
}> = ({ featureName, mode = 'online', children }) => {
  const isBrowserOnline = useArcadeStore((s) => s.isBrowserOnline);
  const isApiReachable = useArcadeStore((s) => s.isApiReachable);
  const refreshConnectivity = useArcadeStore((s) => s.refreshConnectivity);

  if (mode === 'online' ? isBrowserOnline : isBrowserOnline && isApiReachable) {
    return <>{children}</>;
  }

  const missingRealtimeServer = mode === 'realtime' && isBrowserOnline && !isApiReachable;

  return (
    <div className="nb-card bg-[#FFE14D] p-8 max-w-xl mx-auto my-8 text-center">
      <div className="inline-flex items-center justify-center w-14 h-14 nb-border bg-white mb-4">
        {missingRealtimeServer ? (
          <ServerCrash className="w-7 h-7 text-[#171717]" />
        ) : (
          <WifiOff className="w-7 h-7 text-[#171717]" />
        )}
      </div>
      <h2 className="font-display text-2xl mb-2">
        {missingRealtimeServer
          ? `Live Multiplayer Server Unavailable for ${featureName}`
          : `Internet Required for ${featureName}`}
      </h2>
      <p className="text-sm text-[#171717] mb-6 leading-relaxed">
        {missingRealtimeServer
          ? 'This deployment is serving static frontend assets without a connected Node/WebSocket game server. Single-player games, local 2-player modes (Dots & Boxes, Tic-Tac-Toe, Memory Match, Chess), cloud saves, and global leaderboards work normally.'
          : 'You are currently offline. Online multiplayer, matchmaking, cloud sync, and global leaderboards are disabled until your connection returns. All single-player games and local saves remain available.'}
      </p>
      <div className="flex flex-wrap justify-center gap-3">
        <button onClick={() => refreshConnectivity()} className="nb-btn bg-white px-5 py-2.5 text-sm font-bold">
          Retry Connection
        </button>
        {missingRealtimeServer ? (
          <Link to="/games" className="nb-btn bg-[#B7F7A8] px-5 py-2.5 text-sm font-bold flex items-center gap-2">
            <Gamepad2 className="w-4 h-4" /> Browse All Games
          </Link>
        ) : (
          <Link to="/offline" className="nb-btn bg-[#B7F7A8] px-5 py-2.5 text-sm font-bold flex items-center gap-2">
            <HardDrive className="w-4 h-4" /> Open Offline Library
          </Link>
        )}
      </div>
    </div>
  );
};
