import { Link } from 'react-router-dom';
import { Button, Card, CardHeader, CardTitle, CardDescription, CardContent } from '@social-platform/ui';
import { api } from '../../lib/api.js';
import { useAuth } from '../../stores/auth.js';

// Placeholder home for a signed-in user. Real discovery/app shell lands in a
// later phase; for now it confirms the session and offers sign-out.
export default function AppHome() {
  const user = useAuth((s) => s.user);
  const clearSession = useAuth((s) => s.clearSession);

  async function onLogout() {
    try {
      await api.post('/auth/logout', {});
    } catch {
      // Even if the server call fails, drop the local session.
    }
    clearSession();
  }

  return (
    <main className="min-h-screen bg-background px-4 py-10">
      <div className="mx-auto w-full max-w-md">
        <Card>
          <CardHeader>
            <CardTitle>Hi{user?.displayName ? `, ${user.displayName}` : ''} 👋</CardTitle>
            <CardDescription>You are signed in. The rest of the app is on its way.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm text-slate-600">
              Browse people now; chat and paid calls arrive in the next phases.
            </p>
            <Link
              to="/discovery"
              className="flex w-full items-center justify-center rounded-xl bg-primary px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              Browse people
            </Link>
            <Link
              to="/matches"
              className="flex w-full items-center justify-center rounded-xl border border-primary px-4 py-2.5 text-sm font-medium text-primary transition-colors hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              Your matches
            </Link>
            <Link
              to="/chat"
              className="flex w-full items-center justify-center rounded-xl border border-primary px-4 py-2.5 text-sm font-medium text-primary transition-colors hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              Messages
            </Link>
            <Link
              to="/wallet"
              className="flex w-full items-center justify-center rounded-xl bg-primary px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              Open wallet
            </Link>
            <Link
              to="/earnings"
              className="flex w-full items-center justify-center rounded-xl border border-primary px-4 py-2.5 text-sm font-medium text-primary transition-colors hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              Earnings
            </Link>
            {user?.role === 'ADMIN' && (
              <Link
                to="/admin"
                className="flex w-full items-center justify-center rounded-xl border border-primary px-4 py-2.5 text-sm font-medium text-primary transition-colors hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                Admin console
              </Link>
            )}
            <Button variant="outline" onClick={onLogout} className="w-full">
              Sign out
            </Button>
          </CardContent>
        </Card>
      </div>
    </main>
  );
}
