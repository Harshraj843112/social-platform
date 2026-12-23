import { Link } from 'react-router-dom';
import { Button, Card, CardHeader, CardTitle, CardDescription, CardContent } from '@social-platform/ui';
import { api } from '../../lib/api.js';
import { useAuth } from '../../stores/auth.js';
import { useT } from '../../lib/i18n.js';
import PrefsBar from './PrefsBar.jsx';
import HostPanel from '../host/HostPanel.jsx';

// Placeholder home for a signed-in user. Real discovery/app shell lands in a
// later phase; for now it confirms the session and offers sign-out.
export default function AppHome() {
  const t = useT();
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
            <CardTitle>
              {t('home.greeting')}
              {user?.displayName ? `, ${user.displayName}` : ''} 👋
            </CardTitle>
            <CardDescription>{t('home.signedIn')}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <PrefsBar />
            <p className="text-sm text-ink opacity-70">{t('home.browseHint')}</p>
            <HostPanel />
            <Link
              to="/profile"
              className="flex w-full items-center justify-center rounded-xl border border-primary px-4 py-2.5 text-sm font-medium text-primary transition-colors hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              {t('nav.profile')}
            </Link>
            <Link
              to="/referral"
              className="flex w-full items-center justify-center rounded-xl border border-primary px-4 py-2.5 text-sm font-medium text-primary transition-colors hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              {t('nav.invite')}
            </Link>
            <Link
              to="/discovery"
              className="flex w-full items-center justify-center rounded-xl bg-primary px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              {t('nav.browse')}
            </Link>
            <Link
              to="/matches"
              className="flex w-full items-center justify-center rounded-xl border border-primary px-4 py-2.5 text-sm font-medium text-primary transition-colors hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              {t('nav.matches')}
            </Link>
            <Link
              to="/chat"
              className="flex w-full items-center justify-center rounded-xl border border-primary px-4 py-2.5 text-sm font-medium text-primary transition-colors hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              {t('nav.messages')}
            </Link>
            <Link
              to="/calls"
              className="flex w-full items-center justify-center rounded-xl border border-primary px-4 py-2.5 text-sm font-medium text-primary transition-colors hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              {t('nav.callHistory')}
            </Link>
            <Link
              to="/wallet"
              className="flex w-full items-center justify-center rounded-xl bg-primary px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              {t('nav.wallet')}
            </Link>
            <Link
              to="/earnings"
              className="flex w-full items-center justify-center rounded-xl border border-primary px-4 py-2.5 text-sm font-medium text-primary transition-colors hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              {t('nav.earnings')}
            </Link>
            <Link
              to="/premium"
              className="flex w-full items-center justify-center rounded-xl border border-primary px-4 py-2.5 text-sm font-medium text-primary transition-colors hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              {t('nav.premium')}
            </Link>
            <Link
              to="/support"
              className="flex w-full items-center justify-center rounded-xl border border-primary px-4 py-2.5 text-sm font-medium text-primary transition-colors hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              {t('nav.support')}
            </Link>
            <Link
              to="/settings"
              className="flex w-full items-center justify-center rounded-xl border border-primary px-4 py-2.5 text-sm font-medium text-primary transition-colors hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              {t('nav.settings')}
            </Link>
            {user?.role === 'ADMIN' && (
              <Link
                to="/admin"
                className="flex w-full items-center justify-center rounded-xl border border-primary px-4 py-2.5 text-sm font-medium text-primary transition-colors hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                {t('nav.admin')}
              </Link>
            )}
            <Button variant="outline" onClick={onLogout} className="w-full">
              {t('nav.signOut')}
            </Button>
          </CardContent>
        </Card>
      </div>
    </main>
  );
}
