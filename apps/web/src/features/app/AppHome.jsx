import { Link } from 'react-router-dom';
import { Avatar } from '@social-platform/ui';
import { api } from '../../lib/api.js';
import { useAuth } from '../../stores/auth.js';
import { useT } from '../../lib/i18n.js';
import PrefsBar from './PrefsBar.jsx';
import HostPanel from '../host/HostPanel.jsx';
import NotificationBell from '../notifications/NotificationBell.jsx';

// Signed-in home / app shell: a greeting header, a prominent "browse" hero, and a
// responsive grid of destination tiles. Tiles are data-driven (no copy-pasted
// markup) and styled with the shared design tokens so light/dark both work.
const TILES = [
  { to: '/matches', icon: '💜', key: 'nav.matches' },
  { to: '/chat', icon: '💬', key: 'nav.messages' },
  { to: '/calls', icon: '📞', key: 'nav.callHistory' },
  { to: '/wallet', icon: '👛', key: 'nav.wallet' },
  { to: '/earnings', icon: '💰', key: 'nav.earnings' },
  { to: '/premium', icon: '⭐', key: 'nav.premium' },
  { to: '/profile', icon: '👤', key: 'nav.profile' },
  { to: '/referral', icon: '🎁', key: 'nav.invite' },
  { to: '/support', icon: '🛟', key: 'nav.support' },
  { to: '/settings', icon: '⚙️', key: 'nav.settings' },
];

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

  const tiles = user?.role === 'ADMIN' ? [...TILES, { to: '/admin', icon: '🛡️', key: 'nav.admin' }] : TILES;

  return (
    <main className="min-h-screen bg-background text-ink">
      {/* Top bar */}
      <header className="sticky top-0 z-10 border-b border-ink/10 bg-surface/80 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3">
          <Link to="/app" className="flex items-center gap-2 font-semibold">
            <span className="grid h-8 w-8 place-items-center rounded-xl bg-primary text-white">◆</span>
            <span className="hidden sm:inline">Connect</span>
          </Link>
          <div className="flex items-center gap-2">
            <div className="hidden md:block">
              <PrefsBar />
            </div>
            <NotificationBell />
            <Link to="/profile" title={user?.displayName}>
              <Avatar src={user?.avatarUrl} name={user?.displayName} size={36} />
            </Link>
          </div>
        </div>
      </header>

      <div className="mx-auto w-full max-w-5xl px-4 py-6 sm:py-8">
        {/* Hero */}
        <section className="overflow-hidden rounded-3xl bg-gradient-to-br from-primary to-secondary p-6 text-white shadow-lg sm:p-8">
          <p className="text-sm/relaxed opacity-90">{t('home.signedIn')}</p>
          <h1 className="mt-1 text-2xl font-bold sm:text-3xl">
            {t('home.greeting')}
            {user?.displayName ? `, ${user.displayName}` : ''} 👋
          </h1>
          <p className="mt-2 max-w-md text-sm opacity-90">{t('home.browseHint')}</p>
          <Link
            to="/discovery"
            className="mt-5 inline-flex items-center gap-2 rounded-xl bg-white px-5 py-2.5 text-sm font-semibold text-primary shadow-sm transition hover:bg-white/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            🔍 {t('nav.browse')}
          </Link>
        </section>

        {/* Host panel (only meaningful for hosts; self-contained) */}
        <div className="mt-6">
          <HostPanel />
        </div>

        {/* Destination tiles */}
        <section className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {tiles.map((tile) => (
            <Link
              key={tile.to}
              to={tile.to}
              className="group flex flex-col gap-2 rounded-2xl border border-ink/10 bg-surface p-4 shadow-sm transition hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <span className="grid h-11 w-11 place-items-center rounded-xl bg-primary/10 text-2xl">{tile.icon}</span>
              <span className="font-medium">{t(tile.key)}</span>
            </Link>
          ))}
        </section>

        <div className="mt-8 flex justify-center">
          <button
            type="button"
            onClick={onLogout}
            className="rounded-xl border border-ink/15 px-5 py-2 text-sm font-medium text-ink/70 transition hover:bg-ink/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            {t('nav.signOut')}
          </button>
        </div>
      </div>
    </main>
  );
}
