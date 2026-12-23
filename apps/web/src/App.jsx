import { Routes, Route } from 'react-router-dom';
import Landing from './features/landing/Landing.jsx';
import SignupPage from './features/auth/SignupPage.jsx';
import LoginPage from './features/auth/LoginPage.jsx';
import RequireAuth from './features/auth/RequireAuth.jsx';
import AppHome from './features/app/AppHome.jsx';
import WalletPage from './features/wallet/WalletPage.jsx';
import DiscoveryPage from './features/discovery/DiscoveryPage.jsx';
import MatchesPage from './features/matches/MatchesPage.jsx';
import ChatPage from './features/chat/ChatPage.jsx';
import CallHistoryPage from './features/calls/CallHistoryPage.jsx';
import SettingsPage from './features/settings/SettingsPage.jsx';
import EarningsPage from './features/earnings/EarningsPage.jsx';
import ProfilePage from './features/profile/ProfilePage.jsx';
import ReferralPage from './features/referral/ReferralPage.jsx';
import PremiumPage from './features/premium/PremiumPage.jsx';
import SupportPage from './features/support/SupportPage.jsx';
import AdminPage from './features/admin/AdminPage.jsx';

// Top-level routes. The marketing landing stays public at '/'; auth pages are
// public; '/app' is gated behind a verified session.
export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Landing />} />
      <Route path="/signup" element={<SignupPage />} />
      <Route path="/login" element={<LoginPage />} />
      <Route
        path="/app"
        element={
          <RequireAuth>
            <AppHome />
          </RequireAuth>
        }
      />
      <Route
        path="/wallet"
        element={
          <RequireAuth>
            <WalletPage />
          </RequireAuth>
        }
      />
      <Route
        path="/profile"
        element={
          <RequireAuth>
            <ProfilePage />
          </RequireAuth>
        }
      />
      <Route
        path="/referral"
        element={
          <RequireAuth>
            <ReferralPage />
          </RequireAuth>
        }
      />
      <Route
        path="/premium"
        element={
          <RequireAuth>
            <PremiumPage />
          </RequireAuth>
        }
      />
      <Route
        path="/support"
        element={
          <RequireAuth>
            <SupportPage />
          </RequireAuth>
        }
      />
      <Route
        path="/discovery"
        element={
          <RequireAuth>
            <DiscoveryPage />
          </RequireAuth>
        }
      />
      <Route
        path="/matches"
        element={
          <RequireAuth>
            <MatchesPage />
          </RequireAuth>
        }
      />
      <Route
        path="/chat"
        element={
          <RequireAuth>
            <ChatPage />
          </RequireAuth>
        }
      />
      <Route
        path="/chat/:conversationId"
        element={
          <RequireAuth>
            <ChatPage />
          </RequireAuth>
        }
      />
      <Route
        path="/calls"
        element={
          <RequireAuth>
            <CallHistoryPage />
          </RequireAuth>
        }
      />
      <Route
        path="/earnings"
        element={
          <RequireAuth>
            <EarningsPage />
          </RequireAuth>
        }
      />
      <Route
        path="/settings"
        element={
          <RequireAuth>
            <SettingsPage />
          </RequireAuth>
        }
      />
      <Route
        path="/admin"
        element={
          <RequireAuth>
            <AdminPage />
          </RequireAuth>
        }
      />
    </Routes>
  );
}
