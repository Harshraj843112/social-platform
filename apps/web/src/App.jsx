import { Routes, Route } from 'react-router-dom';
import Landing from './features/landing/Landing.jsx';
import SignupPage from './features/auth/SignupPage.jsx';
import LoginPage from './features/auth/LoginPage.jsx';
import RequireAuth from './features/auth/RequireAuth.jsx';
import AppShell from './features/app/AppShell.jsx';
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

// Top-level routes. The marketing landing and auth pages are public; every
// authenticated page renders inside the shared AppShell (sidebar + bottom nav),
// which is itself gated by RequireAuth. Keeping the authed pages as nested
// routes under one layout element means the shell mounts once and persists
// across in-app navigation.
export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Landing />} />
      <Route path="/signup" element={<SignupPage />} />
      <Route path="/login" element={<LoginPage />} />
      <Route
        element={
          <RequireAuth>
            <AppShell />
          </RequireAuth>
        }
      >
        <Route path="/app" element={<AppHome />} />
        <Route path="/wallet" element={<WalletPage />} />
        <Route path="/profile" element={<ProfilePage />} />
        <Route path="/referral" element={<ReferralPage />} />
        <Route path="/premium" element={<PremiumPage />} />
        <Route path="/support" element={<SupportPage />} />
        <Route path="/discovery" element={<DiscoveryPage />} />
        <Route path="/matches" element={<MatchesPage />} />
        <Route path="/chat" element={<ChatPage />} />
        <Route path="/chat/:conversationId" element={<ChatPage />} />
        <Route path="/calls" element={<CallHistoryPage />} />
        <Route path="/earnings" element={<EarningsPage />} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="/admin" element={<AdminPage />} />
      </Route>
    </Routes>
  );
}
