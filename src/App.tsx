/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Toaster } from 'sonner';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AuthProvider } from './contexts/AuthContext';
import { NotificationProvider } from './contexts/NotificationContext';
import { AuthGuard } from './components/AuthGuard';
import { LandingPage } from './pages/LandingPage';
import { LoginPage } from './pages/LoginPage';
import { Timeline } from './pages/Timeline';
import { Threads } from './pages/Threads';
import { ChatRoom } from './pages/ChatRoom';
import { Wallet } from './pages/Wallet';
import { Notifications } from './pages/Notifications';
import { Profile } from './pages/Profile';
import { HelpCenter } from './pages/HelpCenter';
import { Feedback } from './pages/Feedback';
import { Admin } from './pages/Admin';

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <NotificationProvider>
          <BrowserRouter>
            <Toaster position="top-right" richColors closeButton />
            <Routes>
              <Route path="/" element={<LandingPage />} />
              <Route path="/login" element={<LoginPage />} />

              <Route
                path="/timeline"
                element={
                  <AuthGuard>
                    <Timeline />
                  </AuthGuard>
                }
              />
              <Route
                path="/threads"
                element={
                  <AuthGuard>
                    <Threads />
                  </AuthGuard>
                }
              />
              <Route
                path="/threads/:threadId"
                element={
                  <AuthGuard>
                    <ChatRoom />
                  </AuthGuard>
                }
              />
              <Route
                path="/wallet"
                element={
                  <AuthGuard>
                    <Wallet />
                  </AuthGuard>
                }
              />
              <Route
                path="/notifications"
                element={
                  <AuthGuard>
                    <Notifications />
                  </AuthGuard>
                }
              />
              <Route
                path="/profile"
                element={
                  <AuthGuard>
                    <Profile />
                  </AuthGuard>
                }
              />
              <Route
                path="/help-center"
                element={
                  <AuthGuard>
                    <HelpCenter />
                  </AuthGuard>
                }
              />
              <Route
                path="/feedback"
                element={
                  <AuthGuard>
                    <Feedback />
                  </AuthGuard>
                }
              />
              <Route
                path="/admin"
                element={
                  <AuthGuard adminOnly>
                    <Admin />
                  </AuthGuard>
                }
              />

              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </BrowserRouter>
        </NotificationProvider>
      </AuthProvider>
    </ErrorBoundary>
  );
}
