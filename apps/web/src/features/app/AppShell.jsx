import { NavLink, Outlet, useLocation } from 'react-router-dom';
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
  ChevronRight,
  MessagesSquare,
} from 'lucide-react';
import { Avatar } from '@social-platform/ui';
import { useAuth } from '../../stores/auth.js';
import { useT } from '../../lib/i18n.js';

// Signed-in application shell. Desktop: a full-width CSS-grid layout with a fixed
// left navigation rail and a flexible main region (no global max-width — pages
// own their own widths). Mobile: a bottom tab bar. The global notification bell
// and call centre are mounted separately (RequireAuth). The right-hand rail
// (recent chats etc.) is page-specific content (see the home screen), not part of
// this shell, so each page keeps a layout appropriate to its purpose.

const PRIMARY = [
  { to: '/app', icon: Home, key: 'nav.home', end: true },
  { to: '/discovery', icon: Compass, key: 'nav.discover' },
  { to: '/chat', icon: MessageCircle, key: 'nav.messages' },
  { to: '/matches', icon: Heart, key: 'nav.matchesShort' },
  { to: '/profile', icon: User, key: 'nav.profileShort' },
];

const SECONDARY = [
  { to: '/wallet', icon: Wallet, key: 'nav.wallet' },
  { to: '/earnings', icon: TrendingUp, key: 'nav.earnings' },
  { to: '/premium', icon: Crown, key: 'nav.premium' },
  { to: '/referral', icon: Gift, key: 'nav.invite' },
  { to: '/support', icon: LifeBuoy, key: 'nav.support' },
  { to: '/settings', icon: Settings, key: 'nav.settings' },
];

// Five primary destinations for the mobile bottom bar.
const TABS = PRIMARY;

export default function AppShell() {
  const t = useT();
  const user = useAuth((s) => s.user);
  const location = useLocation();

  const secondary =
    user?.role === 'ADMIN' ? [...SECONDARY, { to: '/admin', icon: Shield, key: 'nav.admin' }] : SECONDARY;

  const inConversation = /^\/chat\/.+/.test(location.pathname);

  const sideCls = ({ isActive }) =>
    `flex items-center gap-3 rounded-xl px-3 py-2.5 text-[15px] font-medium transition ${
      isActive ? 'bg-primary/10 font-semibold text-primary' : 'text-muted hover:bg-surface2 hover:text-ink'
    }`;

  const tabCls = ({ isActive }) =>
    `flex flex-1 flex-col items-center justify-center gap-1 py-2 text-[11px] font-medium transition ${
      isActive ? 'text-primary' : 'text-muted hover:text-ink'
    }`;

  return (
    <div className="min-h-screen bg-background text-ink lg:grid lg:grid-cols-[248px_minmax(0,1fr)]">
      {/* Desktop left navigation */}
      <aside className="sticky top-0 hidden h-screen flex-col border-r border-border bg-surface px-3 py-5 lg:flex">
        <NavLink to="/app" className="mb-6 flex items-center gap-2 px-2">
          <MessagesSquare className="h-7 w-7 text-primary" />
          <span className="text-xl font-bold tracking-tight">Connect</span>
        </NavLink>

        <nav className="flex flex-1 flex-col gap-1 overflow-y-auto">
          {PRIMARY.map((item) => (
            <NavLink key={item.to} to={item.to} end={item.end} className={sideCls}>
              <item.icon className="h-5 w-5 shrink-0" strokeWidth={2} />
              {t(item.key)}
            </NavLink>
          ))}
          <div className="my-3 h-px bg-border" />
          {secondary.map((item) => (
            <NavLink key={item.to} to={item.to} className={sideCls}>
              <item.icon className="h-5 w-5 shrink-0" strokeWidth={2} />
              {t(item.key)}
            </NavLink>
          ))}
        </nav>

        {/* User profile pinned at the bottom */}
        <NavLink
          to="/profile"
          className="mt-3 flex items-center gap-3 rounded-xl border border-border px-2.5 py-2 transition hover:bg-surface2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <Avatar src={user?.avatarUrl} name={user?.displayName} size={36} />
          <span className="min-w-0 flex-1 truncate text-sm font-semibold">{user?.displayName ?? 'You'}</span>
          <ChevronRight className="h-4 w-4 shrink-0 text-muted" />
        </NavLink>
      </aside>

      {/* Page content */}
      <div className={`min-w-0 ${inConversation ? '' : 'pb-20 lg:pb-0'}`}>
        <Outlet />
      </div>

      {/* Mobile bottom navigation */}
      {!inConversation && (
        <nav
          className="fixed inset-x-0 bottom-0 z-20 flex border-t border-border bg-surface/95 backdrop-blur lg:hidden"
          style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
          aria-label="Primary"
        >
          {TABS.map((item) => (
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
