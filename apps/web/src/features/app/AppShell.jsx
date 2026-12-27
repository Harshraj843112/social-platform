import { NavLink, Outlet, useNavigate, useLocation } from 'react-router-dom';
import {
  Home,
  Compass,
  MessageCircle,
  Heart,
  User,
  Wallet,
  TrendingUp,
  Crown,
  Gift,
  LifeBuoy,
  Settings,
  Shield,
  LogOut,
} from 'lucide-react';
import { api } from '../../lib/api.js';
import { useAuth } from '../../stores/auth.js';
import { useT } from '../../lib/i18n.js';
import PrefsBar from './PrefsBar.jsx';

// The signed-in application shell: a desktop left sidebar and a mobile bottom
// navigation bar, shared by every authenticated page via a layout route. The
// global notification bell + call centre are mounted separately (RequireAuth),
// so they are deliberately not repeated here. Pages render their own <main>
// inside <Outlet/>; this component only provides the chrome and spacing.

// Five primary destinations (bottom tabs on mobile, top of the sidebar on desktop).
const PRIMARY = [
  { to: '/app', icon: Home, key: 'nav.home', end: true },
  { to: '/discovery', icon: Compass, key: 'nav.discover' },
  { to: '/chat', icon: MessageCircle, key: 'nav.messages' },
  { to: '/matches', icon: Heart, key: 'nav.matchesShort' },
  { to: '/profile', icon: User, key: 'nav.profileShort' },
];

// Secondary destinations — sidebar only on desktop; surfaced on the home screen
// (Quick access) for mobile so nothing becomes unreachable.
const SECONDARY = [
  { to: '/wallet', icon: Wallet, key: 'nav.wallet' },
  { to: '/earnings', icon: TrendingUp, key: 'nav.earnings' },
  { to: '/premium', icon: Crown, key: 'nav.premium' },
  { to: '/referral', icon: Gift, key: 'nav.invite' },
  { to: '/support', icon: LifeBuoy, key: 'nav.support' },
  { to: '/settings', icon: Settings, key: 'nav.settings' },
];

export default function AppShell() {
  const t = useT();
  const user = useAuth((s) => s.user);
  const clearSession = useAuth((s) => s.clearSession);
  const navigate = useNavigate();
  const location = useLocation();

  async function onLogout() {
    try {
      await api.post('/auth/logout', {});
    } catch {
      // drop the local session regardless
    }
    clearSession();
    navigate('/login', { replace: true });
  }

  const secondary =
    user?.role === 'ADMIN' ? [...SECONDARY, { to: '/admin', icon: Shield, key: 'nav.admin' }] : SECONDARY;

  // Hide the bottom nav inside an open conversation so it never covers the
  // message composer (the chat list at /chat still shows it).
  const inConversation = /^\/chat\/.+/.test(location.pathname);

  const sideCls = ({ isActive }) =>
    `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
      isActive ? 'bg-primary/10 text-primary' : 'text-muted hover:bg-surface2 hover:text-ink'
    }`;

  const tabCls = ({ isActive }) =>
    `flex flex-1 flex-col items-center justify-center gap-1 py-2 text-[11px] font-medium transition ${
      isActive ? 'text-primary' : 'text-muted hover:text-ink'
    }`;

  return (
    <div className="min-h-screen bg-background text-ink">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-20 hidden w-64 flex-col border-r border-border bg-surface px-4 py-5 lg:flex">
        <NavLink to="/app" className="mb-6 flex items-center gap-2 px-1 font-semibold">
          <span className="grid h-8 w-8 place-items-center rounded-xl bg-primary text-white">◆</span>
          Connect
        </NavLink>
        <nav className="flex flex-col gap-1">
          {PRIMARY.map((item) => (
            <NavLink key={item.to} to={item.to} end={item.end} className={sideCls}>
              <item.icon className="h-5 w-5 shrink-0" />
              {t(item.key)}
            </NavLink>
          ))}
          <div className="my-3 h-px bg-border" />
          {secondary.map((item) => (
            <NavLink key={item.to} to={item.to} className={sideCls}>
              <item.icon className="h-5 w-5 shrink-0" />
              {t(item.key)}
            </NavLink>
          ))}
        </nav>
        <div className="mt-auto space-y-3 pt-4">
          <PrefsBar />
          <button
            type="button"
            onClick={onLogout}
            className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-muted transition hover:bg-surface2 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <LogOut className="h-5 w-5 shrink-0" />
            {t('nav.signOut')}
          </button>
        </div>
      </aside>

      {/* Page content */}
      <div className="lg:pl-64">
        <div className={inConversation ? '' : 'pb-20 lg:pb-0'}>
          <Outlet />
        </div>
      </div>

      {/* Mobile bottom navigation */}
      {!inConversation && (
        <nav
          className="fixed inset-x-0 bottom-0 z-20 flex border-t border-border bg-surface/95 backdrop-blur lg:hidden"
          style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
          aria-label="Primary"
        >
          {PRIMARY.map((item) => (
            <NavLink key={item.to} to={item.to} end={item.end} className={tabCls}>
              <item.icon className="h-6 w-6" />
              {t(item.key)}
            </NavLink>
          ))}
        </nav>
      )}
    </div>
  );
}
