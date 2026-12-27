import { Link } from 'react-router-dom';
import { Compass, Wallet, TrendingUp, Crown, Gift, LifeBuoy, Settings, LogOut } from 'lucide-react';
import { api } from '../../lib/api.js';
import { useAuth } from '../../stores/auth.js';
import { useT } from '../../lib/i18n.js';
import HostPanel from '../host/HostPanel.jsx';

// Signed-in home. Lives inside AppShell (which provides the sidebar + bottom
// nav), so this screen is content, not navigation: a welcome hero with the
// primary "browse" call-to-action, the host status panel, and a compact
// Quick access grid for the secondary destinations that are not in the main nav.
const QUICK = [
  { to: '/wallet', icon: Wallet, key: 'nav.wallet' },
  { to: '/earnings', icon: TrendingUp, key: 'nav.earnings' },
  { to: '/premium', icon: Crown, key: 'nav.premium' },
  { to: '/referral', icon: Gift, key: 'nav.invite' },
  { to: '/support', icon: LifeBuoy, key: 'nav.support' },
  { to: '/settings', icon: Settings, key: 'nav.settings' },
];

export default function AppHome() {
  const t = useT();
  const user = useAuth((s) => s.user);
  const clearSession = useAuth((s) => s.clearSession);

  async function onLogout() {
    try {
      await api.post('/auth/logout', {});
    } catch {
      // drop the local session regardless
    }
    clearSession();
  }

  return (
    <main className="min-h-screen bg-background px-4 py-6">
      <div className="mx-auto w-full max-w-3xl space-y-6">
        <section className="overflow-hidden rounded-3xl bg-gradient-to-br from-primary to-secondary p-6 text-white shadow-float sm:p-8">
          <p className="text-sm opacity-90">{t('home.signedIn')}</p>
          <h1 className="mt-1 text-2xl font-bold sm:text-3xl">
            {t('home.greeting')}
            {user?.displayName ? `, ${user.displayName}` : ''} 👋
          </h1>
          <p className="mt-2 max-w-md text-sm opacity-90">{t('home.browseHint')}</p>
          <Link
            to="/discovery"
            className="mt-5 inline-flex items-center gap-2 rounded-xl bg-white px-5 py-2.5 text-sm font-semibold text-primary shadow-sm transition hover:bg-white/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            <Compass className="h-4 w-4" /> {t('nav.browse')}
          </Link>
        </section>

        <HostPanel />

        <section>
          <h2 className="mb-3 px-1 text-sm font-semibold text-muted">{t('home.quickAccess')}</h2>
          <div className="grid grid-cols-3 gap-3 sm:grid-cols-6">
            {QUICK.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                className="flex flex-col items-center gap-2 rounded-2xl border border-border bg-surface p-3 text-center text-xs font-medium text-ink shadow-card transition hover:-translate-y-0.5 hover:border-primary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <span className="grid h-10 w-10 place-items-center rounded-xl bg-primary/10 text-primary">
                  <item.icon className="h-5 w-5" />
                </span>
                {t(item.key)}
              </Link>
            ))}
          </div>
        </section>

        <div className="flex justify-center lg:hidden">
          <button
            type="button"
            onClick={onLogout}
            className="inline-flex items-center gap-2 rounded-xl border border-border px-5 py-2 text-sm font-medium text-muted transition hover:bg-surface2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <LogOut className="h-4 w-4" /> {t('nav.signOut')}
          </button>
        </div>
      </div>
    </main>
  );
}
