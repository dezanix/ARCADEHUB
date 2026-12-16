import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import {
  Download,
  Gamepad2,
  KeyRound,
  Menu,
  RefreshCw,
  Settings,
  Swords,
  Trophy,
  User,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { useArcadeStore } from '../store/useArcadeStore';

export const AppLayout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const isBrowserOnline = useArcadeStore((s) => s.isBrowserOnline);
  const pendingSyncCount = useArcadeStore((s) => s.pendingSyncCount);
  const isSyncing = useArcadeStore((s) => s.isSyncing);
  const syncNow = useArcadeStore((s) => s.syncNow);
  const user = useArcadeStore((s) => s.user);
  const username = useArcadeStore((s) => s.username);

  const [menuPhase, setMenuPhase] = useState<'closed' | 'open' | 'closing'>('closed');
  const closeTimerRef = useRef<number | null>(null);
  const location = useLocation();

  const mobileMenuOpen = menuPhase === 'open';
  const mobileMenuVisible = menuPhase !== 'closed';

  const openMobileMenu = useCallback(() => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    setMenuPhase('open');
  }, []);

  const closeMobileMenu = useCallback(() => {
    setMenuPhase((current) => {
      if (current === 'closed' || current === 'closing') return current;
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
      }
      closeTimerRef.current = window.setTimeout(() => {
        setMenuPhase('closed');
        closeTimerRef.current = null;
      }, 180);
      return 'closing';
    });
  }, []);

  const toggleMobileMenu = useCallback(() => {
    if (menuPhase === 'open') {
      closeMobileMenu();
    } else {
      openMobileMenu();
    }
  }, [menuPhase, closeMobileMenu, openMobileMenu]);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    setMenuPhase('closed');
  }, [location.pathname]);

  useEffect(() => {
    if (menuPhase !== 'open') return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeMobileMenu();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [menuPhase, closeMobileMenu]);

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    `text-xs lg:text-sm font-bold whitespace-nowrap shrink-0 pb-0.5 transition-colors ${
      isActive ? 'underline decoration-[3px] underline-offset-4 text-[#171717]' : 'text-neutral-700 hover:text-[#171717] hover:underline hover:underline-offset-4'
    }`;

  const mobileNavLinkClass = ({ isActive }: { isActive: boolean }) =>
    `mobile-menu-item min-h-[48px] px-3.5 py-2.5 border-[3px] border-[#171717] flex items-center gap-3 font-bold text-sm transition-transform active:translate-x-[1px] active:translate-y-[1px] ${
      isActive
        ? 'bg-[#FFE14D] text-[#171717] shadow-[3px_3px_0px_#171717]'
        : 'bg-white text-[#171717] shadow-[2px_2px_0px_#171717] hover:bg-[#FFF8CC]'
    }`;

  return (
    <div className="min-h-screen flex flex-col bg-[#FFFDF5] text-[#171717]">
      {/* Strict 3-Zone Top Navigation Bar */}
      <header className="sticky top-0 z-40 bg-[#FFE14D] border-b-[3px] border-[#171717]">
        <div className="max-w-7xl mx-auto px-4 md:px-5 lg:px-6 h-16 flex items-center justify-between gap-2 md:gap-3 lg:gap-8">
          {/* Zone 1: Single text element wordmark */}
          <Link
            to="/"
            aria-label="ARCADEHUB"
            className="font-display text-lg sm:text-xl lg:text-2xl tracking-wide text-[#171717] whitespace-nowrap shrink-0 inline-flex items-center"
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

          {/* Zone 2: 5 concise single-line nav links (tablet & desktop) */}
          <nav className="hidden md:flex items-center md:gap-3.5 lg:gap-6">
            <NavLink to="/games" className={navLinkClass}>Games</NavLink>
            <NavLink to="/offline" className={navLinkClass}>Offline</NavLink>
            <NavLink to="/multiplayer" className={navLinkClass}>Multiplayer</NavLink>
            <NavLink to="/leaderboards" className={navLinkClass}>Leaderboards</NavLink>
            <NavLink to="/profile" className={navLinkClass}>Profile</NavLink>
          </nav>

          {/* Zone 3: Settings icon (tablet/desktop), Play Now action, and Mobile Menu toggle */}
          <div className="shrink-0 flex items-center gap-2">
            <Link
              to="/settings"
              aria-label="Settings"
              title="Settings"
              className="hidden md:inline-flex nb-btn bg-white text-[#171717] p-1.5 lg:p-2 items-center justify-center"
            >
              <Settings className="w-4 h-4" />
            </Link>
            <Link
              to="/play/uno-no-mercy"
              className="nb-btn bg-[#171717] text-white px-3.5 md:px-3 lg:px-4 min-h-[44px] md:min-h-0 py-2 text-xs lg:text-sm font-bold whitespace-nowrap shrink-0 inline-flex items-center justify-center"
            >
              Play Now
            </Link>
            <button
              type="button"
              onClick={toggleMobileMenu}
              aria-expanded={mobileMenuOpen}
              aria-controls="mobile-nav-menu"
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              className="md:hidden nb-btn bg-white text-[#171717] min-h-[44px] min-w-[44px] inline-flex items-center justify-center"
            >
              <span className={`inline-flex transition-transform duration-200 ease-out ${mobileMenuOpen ? 'rotate-90 scale-105' : 'rotate-0 scale-100'}`}>
                {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Slide-Down Navigation Menu Drawer */}
      {mobileMenuVisible && (
        <div className="md:hidden fixed inset-x-0 top-16 bottom-0 z-30">
          <div
            className={`mobile-menu-backdrop absolute inset-0 bg-black/45 ${
              menuPhase === 'closing' ? 'mobile-menu-backdrop-out' : 'mobile-menu-backdrop-in'
            }`}
            aria-hidden="true"
            onClick={closeMobileMenu}
          />
          <nav
            id="mobile-nav-menu"
            aria-label="Mobile navigation"
            className={`mobile-menu-panel relative bg-[#FFFDF5] border-b-[4px] border-[#171717] shadow-[0_6px_0_#171717] max-h-full overflow-y-auto px-4 py-4 space-y-4 ${
              menuPhase === 'closing' ? 'mobile-menu-panel-out' : 'mobile-menu-panel-in'
            }`}
          >
            <div className="grid grid-cols-2 gap-2.5">
              <NavLink to="/games" className={mobileNavLinkClass} style={{ animationDelay: '30ms' }} onClick={closeMobileMenu}>
                <Gamepad2 className="w-4 h-4 shrink-0" />
                <span>Games</span>
              </NavLink>
              <NavLink to="/offline" className={mobileNavLinkClass} style={{ animationDelay: '65ms' }} onClick={closeMobileMenu}>
                <Download className="w-4 h-4 shrink-0" />
                <span>Offline</span>
              </NavLink>
              <NavLink to="/multiplayer" className={mobileNavLinkClass} style={{ animationDelay: '100ms' }} onClick={closeMobileMenu}>
                <Swords className="w-4 h-4 shrink-0" />
                <span>Multiplayer</span>
              </NavLink>
              <NavLink to="/leaderboards" className={mobileNavLinkClass} style={{ animationDelay: '135ms' }} onClick={closeMobileMenu}>
                <Trophy className="w-4 h-4 shrink-0" />
                <span>Leaderboards</span>
              </NavLink>
              <NavLink to="/profile" className={mobileNavLinkClass} style={{ animationDelay: '170ms' }} onClick={closeMobileMenu}>
                <User className="w-4 h-4 shrink-0" />
                <span>Profile</span>
              </NavLink>
              <NavLink to="/settings" className={mobileNavLinkClass} style={{ animationDelay: '205ms' }} onClick={closeMobileMenu}>
                <Settings className="w-4 h-4 shrink-0" />
                <span>Settings</span>
              </NavLink>
            </div>

            <div className="pt-3 border-t-[2px] border-[#171717] grid grid-cols-2 gap-2.5">
              <Link
                to="/room"
                onClick={closeMobileMenu}
                style={{ animationDelay: '240ms' }}
                className="mobile-menu-item min-h-[44px] px-3 py-2 bg-[#6685FF] text-white border-[3px] border-[#171717] shadow-[2px_2px_0px_#171717] flex items-center justify-center gap-2 text-xs font-bold"
              >
                <KeyRound className="w-3.5 h-3.5 shrink-0" />
                <span>Private Rooms</span>
              </Link>
              <Link
                to="/matchmaking"
                onClick={closeMobileMenu}
                style={{ animationDelay: '275ms' }}
                className="mobile-menu-item min-h-[44px] px-3 py-2 bg-[#FF70A6] text-[#171717] border-[3px] border-[#171717] shadow-[2px_2px_0px_#171717] flex items-center justify-center gap-2 text-xs font-bold"
              >
                <Swords className="w-3.5 h-3.5 shrink-0" />
                <span>Find Match</span>
              </Link>
            </div>

            <div
              style={{ animationDelay: '300ms' }}
              className="mobile-menu-item flex items-center justify-between gap-2 pt-1 text-xs font-mono text-neutral-700"
            >
              <span className="truncate">Player: {username}</span>
              <Link
                to="/auth"
                onClick={closeMobileMenu}
                className="font-bold underline text-[#171717] shrink-0 py-1"
              >
                {user ? 'Account' : 'Sign In / Migrate'}
              </Link>
            </div>
          </nav>
        </div>
      )}

      {/* Real-time Offline / Sync Notice Bar (shown only when offline or pending cloud sync exists) */}
      {(!isBrowserOnline || pendingSyncCount > 0) && (
        <div className={`border-b-[3px] border-[#171717] px-4 py-2 text-xs sm:text-sm font-mono ${isBrowserOnline ? 'bg-[#B7F7A8]' : 'bg-[#FF70A6]'}`}>
          <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-bold">
              {isBrowserOnline ? <Wifi className="w-4 h-4" /> : <WifiOff className="w-4 h-4" />}
              <span>
                {isBrowserOnline
                  ? `${pendingSyncCount} local update${pendingSyncCount === 1 ? '' : 's'} queued for cloud sync`
                  : 'Offline Mode — Single-player games & local saves active. Online features disabled.'}
              </span>
            </div>
            {isBrowserOnline && user && (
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
