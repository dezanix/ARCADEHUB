import React, { useState } from 'react';
import { LogIn, LogOut, ShieldCheck } from 'lucide-react';
import { logOut, signInWithGoogle } from '../lib/firebase';
import { useArcadeStore } from '../store/useArcadeStore';

export const AuthPage: React.FC = () => {
  const user = useArcadeStore((s) => s.user);
  const username = useArcadeStore((s) => s.username);
  const guestProfile = useArcadeStore((s) => s.guestProfile);
  const isBrowserOnline = useArcadeStore((s) => s.isBrowserOnline);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleGoogleSignIn = async () => {
    setError(null);
    setBusy(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sign-in could not be completed.';
      if (msg.includes('auth/unauthorized-domain')) {
        setError(`Domain "${window.location.hostname}" is not authorized in Firebase Authentication yet. Add it under Firebase Console → Authentication → Settings → Authorized domains.`);
      } else {
        setError(msg);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-xl mx-auto space-y-6">
      <h1 className="font-display text-3xl sm:text-4xl">Player Account</h1>

      {user ? (
        <div className="nb-card bg-white p-6 sm:p-8 space-y-5">
          <div className="flex items-center gap-3">
            <ShieldCheck className="w-7 h-7 text-emerald-700" />
            <div>
              <div className="font-display text-xl">{username}</div>
              <div className="font-mono text-xs text-neutral-600">{user.email}</div>
            </div>
          </div>

          <p className="text-sm text-neutral-700 leading-relaxed">
            Your registered account is active. Eligible local saves and favorites migrate automatically and sync to the cloud whenever you are online.
          </p>

          <button onClick={() => logOut()} className="nb-btn bg-[#FF70A6] px-5 py-2.5 text-sm font-bold flex items-center gap-2">
            <LogOut className="w-4 h-4" /> Sign Out (Return to Guest Mode)
          </button>
        </div>
      ) : (
        <div className="nb-card bg-white p-6 sm:p-8 space-y-5">
          <div>
            <div className="font-mono text-xs text-neutral-600">CURRENT SESSION: GUEST MODE</div>
            <h2 className="font-display text-2xl mt-1">{guestProfile?.displayName ?? 'Guest Player'}</h2>
          </div>

          <p className="text-sm text-neutral-700 leading-relaxed">
            No account is required to play all 12 games offline. Signing in with Google creates a cloud profile, preserves your local preferences, and safely migrates eligible saved games without altering verified leaderboard integrity.
          </p>

          {error && <div className="nb-border-2 bg-[#FF70A6] p-3 text-xs font-bold">{error}</div>}

          <button
            onClick={handleGoogleSignIn}
            disabled={busy || !isBrowserOnline}
            className="nb-btn bg-[#FFE14D] w-full py-3 text-sm font-bold flex items-center justify-center gap-2"
          >
            <LogIn className="w-4 h-4" />
            {!isBrowserOnline ? 'Internet Required to Sign In' : busy ? 'Connecting...' : 'Sign In with Google'}
          </button>
        </div>
      )}
    </div>
  );
};
