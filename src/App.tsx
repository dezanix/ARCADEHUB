import React, { useCallback, useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AppLayout } from './components/AppLayout';
import { ErrorBoundary } from './components/ErrorBoundary';
import { PreloaderIntro } from './components/PreloaderIntro';
import { applyCursorTheme, getSavedCursorTheme } from './lib/customCursor';
import { useArcadeStore } from './store/useArcadeStore';

import { HomePage } from './pages/HomePage';
import { ExplorePage } from './pages/ExplorePage';
import { GameDetailsPage } from './pages/GameDetailsPage';
import { GameArenaPage } from './pages/GameArenaPage';
import { OfflineLibraryPage } from './pages/OfflineLibraryPage';
import { DownloadsPage } from './pages/DownloadsPage';
import { MultiplayerPage } from './pages/MultiplayerPage';
import { MatchmakingPage } from './pages/MatchmakingPage';
import { PrivateRoomPage } from './pages/PrivateRoomPage';
import { LeaderboardsPage } from './pages/LeaderboardsPage';
import { TournamentsPage } from './pages/TournamentsPage';
import { CommunityPage } from './pages/CommunityPage';
import { ProfilePage } from './pages/ProfilePage';
import { AchievementsPage } from './pages/AchievementsPage';
import { FriendsPage } from './pages/FriendsPage';
import { NotificationsPage } from './pages/NotificationsPage';
import { SettingsPage } from './pages/SettingsPage';
import { AuthPage } from './pages/AuthPage';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      staleTime: 30_000,
    },
  },
});

function AppBoot({ children }: { children: React.ReactNode }) {
  const initializeApp = useArcadeStore((s) => s.initializeApp);
  useEffect(() => {
    applyCursorTheme(getSavedCursorTheme());
    initializeApp();
  }, [initializeApp]);
  return <>{children}</>;
}

export default function App() {
  const [showPreloader, setShowPreloader] = useState(true);
  const handlePreloaderDone = useCallback(() => setShowPreloader(false), []);

  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <BrowserRouter>
          <AppBoot>
            {showPreloader && <PreloaderIntro onComplete={handlePreloaderDone} />}
            <AppLayout>
              <Routes>
                <Route path="/" element={<HomePage />} />
                <Route path="/games" element={<ExplorePage />} />
                <Route path="/games/:slug" element={<GameDetailsPage />} />
                <Route path="/play/:slug" element={<GameArenaPage />} />
                <Route path="/offline" element={<OfflineLibraryPage />} />
                <Route path="/downloads" element={<DownloadsPage />} />
                <Route path="/multiplayer" element={<MultiplayerPage />} />
                <Route path="/matchmaking" element={<MatchmakingPage />} />
                <Route path="/room" element={<PrivateRoomPage />} />
                <Route path="/room/:code" element={<PrivateRoomPage />} />
                <Route path="/leaderboards" element={<LeaderboardsPage />} />
                <Route path="/tournaments" element={<TournamentsPage />} />
                <Route path="/community" element={<CommunityPage />} />
                <Route path="/profile" element={<ProfilePage />} />
                <Route path="/achievements" element={<AchievementsPage />} />
                <Route path="/friends" element={<FriendsPage />} />
                <Route path="/notifications" element={<NotificationsPage />} />
                <Route path="/settings" element={<SettingsPage />} />
                <Route path="/auth" element={<AuthPage />} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </AppLayout>
          </AppBoot>
        </BrowserRouter>
      </QueryClientProvider>
    </ErrorBoundary>
  );
}
