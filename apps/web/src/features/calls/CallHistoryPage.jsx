import { Link } from 'react-router-dom';
import {
  Button,
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  Avatar,
  Badge,
  Skeleton,
  EmptyState,
} from '@social-platform/ui';
import { showMoney } from '../wallet/queries.js';
import { useT } from '../../lib/i18n.js';
import { useCallHistory } from './useCallHistory.js';

function PhoneIcon(props) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" {...props}>
      <path d="M6.6 10.8a15 15 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.25 11 11 0 0 0 3.5.56 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.3a1 1 0 0 1 1 1 11 11 0 0 0 .56 3.5 1 1 0 0 1-.25 1z" />
    </svg>
  );
}

// Whole seconds → m:ss (a call is billed in whole seconds server-side).
function formatDuration(seconds) {
  const s = Math.max(0, Math.trunc(Number(seconds) || 0));
  const m = Math.floor(s / 60);
  return `${m}:${String(s % 60).padStart(2, '0')}`;
}

function formatDate(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
}

function CallRow({ call }) {
  const t = useT();
  const earned = call.direction === 'earned';
  return (
    <li className="flex items-start justify-between gap-3 py-3">
      <div className="flex min-w-0 items-start gap-3">
        <Avatar src={call.peer?.avatarUrl} name={call.peer?.displayName} size={36} />
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="truncate text-sm font-semibold text-ink">
              {call.peer?.displayName || '—'}
            </span>
            <Badge tone="neutral">
              {call.type === 'VIDEO' ? t('callHistory.video') : t('callHistory.audio')}
            </Badge>
          </div>
          <div className="truncate text-xs text-ink opacity-60">
            {formatDate(call.createdAt)} · {formatDuration(call.billedSeconds)}
          </div>
        </div>
      </div>
      <div className="shrink-0 text-right">
        <div className={`text-sm font-semibold ${earned ? 'text-success' : 'text-ink'}`}>
          {earned ? '+' : ''}
          {showMoney(call.amountMinor)}
        </div>
        <div className="text-xs text-ink opacity-60">
          {earned ? t('callHistory.earned') : t('callHistory.paid')}
        </div>
      </div>
    </li>
  );
}

// Read-only history of the signed-in user's calls. Keyset-paginated; the server
// owns each row's money figure (paid as a caller, earned as a host) and never
// sends the other party's private fields.
export default function CallHistoryPage() {
  const t = useT();
  const {
    data,
    isPending,
    isError,
    error,
    refetch,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
  } = useCallHistory();

  const calls = data?.pages.flatMap((page) => page.calls ?? []) ?? [];

  return (
    <main className="min-h-screen bg-background px-4 py-10">
      <div className="mx-auto w-full max-w-lg space-y-6">
        <div className="flex items-center justify-between">
          <Link to="/app" className="text-sm font-medium text-primary hover:underline">
            {t('common.back')}
          </Link>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>{t('callHistory.title')}</CardTitle>
            <CardDescription>{t('callHistory.subtitle')}</CardDescription>
          </CardHeader>
          <CardContent>
            {isPending ? (
              <div className="space-y-2">
                <Skeleton className="h-14 w-full" />
                <Skeleton className="h-14 w-full" />
                <Skeleton className="h-14 w-full" />
              </div>
            ) : isError ? (
              <div role="alert" className="rounded-lg bg-error/10 px-3 py-2 text-sm text-error">
                <p>{error?.message || t('callHistory.loadError')}</p>
                <Button variant="outline" size="sm" className="mt-2" onClick={() => refetch()}>
                  {t('common.tryAgain')}
                </Button>
              </div>
            ) : calls.length === 0 ? (
              <EmptyState
                icon={PhoneIcon}
                title={t('callHistory.emptyTitle')}
                message={t('callHistory.emptyMsg')}
              />
            ) : (
              <div className="space-y-3">
                <ul className="divide-y divide-gray-100">
                  {calls.map((call) => (
                    <CallRow key={call.id} call={call} />
                  ))}
                </ul>
                {hasNextPage && (
                  <Button
                    variant="outline"
                    className="w-full"
                    onClick={() => fetchNextPage()}
                    loading={isFetchingNextPage}
                  >
                    {t('common.loadMore')}
                  </Button>
                )}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </main>
  );
}
