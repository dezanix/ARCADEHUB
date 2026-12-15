import React from 'react';
import { Link, NavLink } from 'react-router-dom';
import { RefreshCw, Settings, Wifi, WifiOff } from 'lucide-react';
import { useArcadeStore } from '../store/useArcadeStore';

export const AppLayout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const isApiReachable = useArcadeStore((s) => s.isApiReachable);
  const pendingSyncCount = useArcadeStore((s) => s.pendingSyncCount);
  const isSyncing = useArcadeStore((s) => s.isSyncing);
  const syncNow = useArcadeStore((s) => s.syncNow);
  const user = useArcadeStore((s) => s.user);
  const username = useArcadeStore((s) => s.username);

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    `text-sm font-bold whitespace-nowrap shrink-0 pb-0.5 transition-colors ${
      isActive ? 'underline decoration-[3px] underline-offset-4 text-[#171717]' : 'text-neutral-700 hover:text-[#171717] hover:underline hover:underline-offset-4'
    }`;

  return (
    <div className="min-h-screen flex flex-col bg-[#FFFDF5] text-[#171717]">
      {/* Strict 3-Zone Top Navigation Bar */}
      <header className="sticky top-0 z-40 bg-[#FFE14D] border-b-[3px] border-[#171717]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single text element wordmark */}
          <Link
            to="/"
            aria-label="ARCADEHUB"
            className="font-display text-xl sm:text-2xl tracking-wide text-[#171717] whitespace-nowrap shrink-0 inline-flex items-center"
          >
            {'ARCADEHUB'.split('').map((char, idx) => (
              <span
                key={idx}
                aria-hidden="true"
                className="nb-logo-letter"
                style={{ animationDelay: `${-(idx * 0.35)}s` }}
              >
                {char}
              </span>
            ))}
          </Link>

          {/* Zone 2: 5 concise single-line nav links */}
          <nav className="hidden md:flex items-center gap-6">
            <NavLink to="/games" className={navLinkClass}>Games</NavLink>
            <NavLink to="/offline" className={navLinkClass}>Offline</NavLink>
            <NavLink to="/multiplayer" className={navLinkClass}>Multiplayer</NavLink>
            <NavLink to="/leaderboards" className={navLinkClass}>Leaderboards</NavLink>
            <NavLink to="/profile" className={navLinkClass}>Profile</NavLink>
          </nav>

          {/* Zone 3: Settings icon + primary Play Now action */}
          <div className="shrink-0 flex items-center gap-2">
            <Link
              to="/settings"
              aria-label="Settings"
              title="Settings"
              className="nb-btn bg-white text-[#171717] p-2 inline-flex items-center justify-center"
            >
              <Settings className="w-4 h-4" />
            </Link>
            <Link
              to="/play/snake-rush"
              className="nb-btn bg-[#171717] text-white px-4 py-2 text-xs sm:text-sm font-bold whitespace-nowrap shrink-0 inline-block"
            >
              Play Now
            </Link>
          </div>
        </div>
      </header>

      {/* Real-time Offline / Sync Notice Bar (shown only when offline or pending cloud sync exists) */}
      {(!isApiReachable || pendingSyncCount > 0) && (
        <div className={`border-b-[3px] border-[#171717] px-4 py-2 text-xs sm:text-sm font-mono ${isApiReachable ? 'bg-[#B7F7A8]' : 'bg-[#FF70A6]'}`}>
          <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-bold">
              {isApiReachable ? <Wifi className="w-4 h-4" /> : <WifiOff className="w-4 h-4" />}
              <span>
                {isApiReachable
                  ? `${pendingSyncCount} local update${pendingSyncCount === 1 ? '' : 's'} queued for cloud sync`
                  : 'Offline Mode — Single-player games & local saves active. Online multiplayer disabled.'}
              </span>
            </div>
            {isApiReachable && user && (
              <button
                onClick={() => syncNow()}
                disabled={isSyncing}
                className="nb-btn bg-white px-3 py-1 text-xs font-bold flex items-center gap-1.5"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
                {isSyncing ? 'Syncing...' : 'Sync Now'}
              </button>
            )}
          </div>
        </div>
      )}

      {/* Mobile Nav Strip */}
      <nav className="md:hidden flex items-center gap-4 overflow-x-auto px-4 py-2.5 bg-white border-b-[3px] border-[#171717]">
        <NavLink to="/games" className={navLinkClass}>Games</NavLink>
        <NavLink to="/offline" className={navLinkClass}>Offline</NavLink>
        <NavLink to="/multiplayer" className={navLinkClass}>Multiplayer</NavLink>
        <NavLink to="/leaderboards" className={navLinkClass}>Leaderboards</NavLink>
        <NavLink to="/profile" className={navLinkClass}>Profile</NavLink>
        <NavLink to="/settings" className={navLinkClass}>Settings</NavLink>
      </nav>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-8">
        {children}
      </main>

      <footer className="border-t-[3px] border-[#171717] bg-white mt-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 grid grid-cols-1 md:grid-cols-3 gap-8 text-sm">
          <div>
            <div className="font-display text-lg mb-2">ARCADEHUB</div>
            <p className="text-neutral-700 leading-relaxed">
              Play anywhere, compete everywhere. Built for instant offline single-player sessions and server-verified online competition.
            </p>
            <p className="mt-2 font-mono text-xs text-neutral-600">
              Active Identity: {username} ({user ? 'Registered' : 'Guest'})
            </p>
          </div>
          <div className="grid grid-cols-2 gap-2 font-medium">
            <Link to="/downloads" className="hover:underline">Downloads</Link>
            <Link to="/matchmaking" className="hover:underline">Matchmaking</Link>
            <Link to="/room" className="hover:underline">Private Rooms</Link>
            <Link to="/tournaments" className="hover:underline">Tournaments</Link>
            <Link to="/community" className="hover:underline">Community</Link>
            <Link to="/achievements" className="hover:underline">Achievements</Link>
          </div>
          <div className="grid grid-cols-2 gap-2 font-medium">
            <Link to="/friends" className="hover:underline">Friends</Link>
            <Link to="/notifications" className="hover:underline">Notifications</Link>
            <Link to="/settings" className="hover:underline">Settings</Link>
            <Link to="/auth" className="hover:underline">{user ? 'Account' : 'Sign In / Migrate'}</Link>
          </div>
        </div>
      </footer>
    </div>
  );
};
