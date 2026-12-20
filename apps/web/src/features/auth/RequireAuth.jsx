import { useEffect } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { Spinner } from '@social-platform/ui';
import { useAuth } from '../../stores/auth.js';
import CallCenter from '../calls/CallCenter.jsx';
import NotificationBell from '../notifications/NotificationBell.jsx';

// Route guard. If a token was restored from storage (status 'loading'), verify
// it once via /auth/me before deciding; otherwise redirect anonymous users to
// the login page, remembering where they were headed.
export default function RequireAuth({ children }) {
  const status = useAuth((s) => s.status);
  const accessToken = useAuth((s) => s.accessToken);
  const loadMe = useAuth((s) => s.loadMe);
  const location = useLocation();

  useEffect(() => {
    if (status === 'loading') loadMe();
  }, [status, loadMe]);

  if (status === 'loading') {
    return (
      <div className="grid min-h-screen place-items-center bg-background">
        <Spinner label="Loading your account" />
      </div>
    );
  }

  if (status !== 'authed' || !accessToken) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }

  return (
    <>
      {children}
      <NotificationBell />
      <CallCenter />
    </>
  );
}
