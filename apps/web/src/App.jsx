import { Routes, Route } from 'react-router-dom';
import Landing from './features/landing/Landing.jsx';
import SignupPage from './features/auth/SignupPage.jsx';
import LoginPage from './features/auth/LoginPage.jsx';
import RequireAuth from './features/auth/RequireAuth.jsx';
import AppHome from './features/app/AppHome.jsx';
import WalletPage from './features/wallet/WalletPage.jsx';
import DiscoveryPage from './features/discovery/DiscoveryPage.jsx';
import MatchesPage from './features/matches/MatchesPage.jsx';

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
    </Routes>
  );
}
