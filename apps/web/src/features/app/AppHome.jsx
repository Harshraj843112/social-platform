import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { SlidersHorizontal, Wallet, MessagesSquare } from 'lucide-react';
import { Button, Skeleton, EmptyState } from '@social-platform/ui';
import { api } from '../../lib/api.js';
import { useAuth } from '../../stores/auth.js';
import { useT } from '../../lib/i18n.js';
import { walletKeys, showMoney } from '../wallet/queries.js';
import { useDiscovery } from '../discovery/useDiscovery.js';
import ProfileCard from '../discovery/ProfileCard.jsx';
import RightRail from './RightRail.jsx';

// Signed-in home = the discovery feed ("Meet people"). Photography-led profile
// cards in a responsive grid (1 col phone → 2 tablet/laptop → 3 wide), with a
// quick filter-chip row and, on large desktop, a right rail (wallet + recent
// chats). Advanced filters live on the dedicated Discovery page (the Filters
// button), so this screen stays a fast, visual browse. All states handled:
// loading (skeletons), error (retry), empty, success. No fabricated activity —
// every card and chat is real data from the server.

const EMPTY = { ageMin: '', ageMax: '', gender: '', city: '', languages: '', interests: '', onlineOnly: false };

const CHIPS = [
  { id: 'foryou', key: 'home.forYou', filter: {} },
  { id: 'online', key: 'common.onlineNow', filter: { onlineOnly: true } },
  { id: 'hindi', key: 'filter.hindi', filter: { languages: 'hindi' } },
  { id: 'music', key: 'filter.music', filter: { interests: 'music' } },
  { id: 'travel', key: 'filter.travel', filter: { interests: 'travel' } },
];

function UsersIcon(props) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" {...props}>
      <path d="M16 19v-1a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v1" />
      <circle cx="9" cy="7" r="4" />
      <path d="M22 19v-1a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
    </svg>
  );
}

export default function AppHome() {
  const t = useT();
  const user = useAuth((s) => s.user);
  const [chip, setChip] = useState('foryou');

  const applied = { ...EMPTY, ...(CHIPS.find((c) => c.id === chip)?.filter ?? {}) };
  const { data, isPending, isError, error, refetch, fetchNextPage, hasNextPage, isFetchingNextPage } =
    useDiscovery(applied);

  const walletQ = useQuery({
    queryKey: walletKeys.balance(user?.id),
    queryFn: () => api.get('/wallet/me'),
    enabled: Boolean(user?.id),
  });
  const balance = walletQ.data?.wallet?.totalMinor;

  const profiles = data?.pages.flatMap((page) => page.profiles ?? []) ?? [];

  return (
    <main className="min-h-screen bg-background">
      <div className="mx-auto flex w-full max-w-[1700px]">
        {/* Center column */}
        <div className="min-w-0 flex-1 px-4 pb-10 pt-4 sm:px-6 sm:pt-6 lg:px-8">
          {/* Mobile brand + wallet (desktop shows these in the sidebar / right rail) */}
          <div className="mb-4 flex items-center justify-between lg:hidden">
            <span className="flex items-center gap-2 text-lg font-bold">
              <MessagesSquare className="h-6 w-6 text-primary" /> Connect
            </span>
            <div className="flex items-center gap-2">
              <Link
                to="/wallet"
                className="inline-flex items-center gap-1.5 rounded-full bg-soft px-3 py-1.5 text-sm font-semibold text-primary"
              >
                <Wallet className="h-4 w-4" />
                {balance != null ? showMoney(balance) : '—'}
              </Link>
              {/* room for the global floating notification bell */}
              <span className="w-9" aria-hidden="true" />
            </div>
          </div>

          {/* Heading + Filters */}
          <div className="mb-4 flex items-end justify-between gap-3">
            <div>
              <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{t('home.meetPeople')}</h1>
              <p className="mt-1 text-sm text-muted">{t('home.meetSub')}</p>
            </div>
            <Link
              to="/discovery"
              className="inline-flex shrink-0 items-center gap-2 rounded-full border border-border bg-surface px-4 py-2 text-sm font-semibold text-ink transition hover:bg-surface2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <SlidersHorizontal className="h-4 w-4" /> {t('discovery.filtersBtn')}
            </Link>
          </div>

          {/* Filter chips (scrollable on mobile) */}
          <div className="-mx-4 mb-5 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {CHIPS.map((c) => {
              const active = c.id === chip;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setChip(c.id)}
                  aria-pressed={active}
                  className={`shrink-0 whitespace-nowrap rounded-full px-4 py-2 text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                    active ? 'bg-primary text-white' : 'bg-soft text-ink hover:bg-primary/10'
                  }`}
                >
                  {t(c.key)}
                </button>
              );
            })}
          </div>

          {/* Feed */}
          {isPending ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 2xl:grid-cols-3">
              {Array.from({ length: 6 }).map((_, i) => (
                <Skeleton key={i} className="aspect-[3/4] w-full rounded-2xl" />
              ))}
            </div>
          ) : isError ? (
            <div role="alert" className="rounded-xl bg-error/10 px-4 py-3 text-sm text-error">
              <p>{error?.message || t('discovery.loadError')}</p>
              <Button variant="outline" size="sm" className="mt-2" onClick={() => refetch()}>
                {t('common.tryAgain')}
              </Button>
            </div>
          ) : profiles.length === 0 ? (
            <EmptyState icon={UsersIcon} title={t('discovery.emptyTitle')} message={t('discovery.emptyMsg')} />
          ) : (
            <div className="space-y-5">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 2xl:grid-cols-3">
                {profiles.map((profile) => (
                  <ProfileCard key={profile.id} profile={profile} />
                ))}
              </div>
              {hasNextPage && (
                <Button variant="outline" className="w-full" onClick={() => fetchNextPage()} loading={isFetchingNextPage}>
                  {t('common.loadMore')}
                </Button>
              )}
            </div>
          )}
        </div>

        {/* Right rail (large desktop only) */}
        <RightRail />
      </div>
    </main>
  );
}
