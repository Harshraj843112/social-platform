import { useInfiniteQuery } from '@tanstack/react-query';
import { Button, Badge, Skeleton, EmptyState } from '@social-platform/ui';
import { api } from '../../lib/api.js';
import { useAuth } from '../../stores/auth.js';
import { walletKeys, showMoney } from './queries.js';

// Friendly labels for the ledger types (mirrors the Prisma LedgerType enum).
const TYPE_LABELS = {
  RECHARGE: 'Top-up',
  CALL_CHARGE: 'Call',
  CALL_REFUND: 'Refund',
  CALL_EARNING: 'Call earning',
  GIFT_SENT: 'Gift sent',
  GIFT_RECEIVED: 'Gift received',
  PAYOUT: 'Payout',
  PROMO_CREDIT: 'Promo credit',
  ADJUSTMENT: 'Adjustment',
};

function ReceiptIcon(props) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" {...props}>
      <path d="M6 3h12v18l-3-2-3 2-3-2-3 2V3Z" />
      <path d="M9 8h6M9 12h6" />
    </svg>
  );
}

function formatDate(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
}

// Cursor-paginated wallet history with a load-more control. Amounts are signed
// minor units (credit +, debit -); formatMoney shows the sign for debits and we
// add a leading '+' for credits.
export default function TransactionsList() {
  const userId = useAuth((s) => s.user?.id);
  const {
    data,
    isPending,
    isError,
    error,
    refetch,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
  } = useInfiniteQuery({
    queryKey: walletKeys.transactions(userId),
    queryFn: ({ pageParam }) =>
      api.get(`/wallet/transactions${pageParam ? `?cursor=${encodeURIComponent(pageParam)}` : ''}`),
    initialPageParam: null,
    getNextPageParam: (lastPage) => lastPage?.nextCursor ?? undefined,
    enabled: Boolean(userId),
  });

  if (isPending) {
    return (
      <div className="space-y-2">
        <Skeleton className="h-12 w-full" />
        <Skeleton className="h-12 w-full" />
        <Skeleton className="h-12 w-full" />
      </div>
    );
  }

  if (isError) {
    return (
      <div role="alert" className="rounded-lg bg-error/10 px-3 py-2 text-sm text-error">
        <p>{error?.message || 'Could not load your transactions.'}</p>
        <Button variant="outline" size="sm" className="mt-2" onClick={() => refetch()}>
          Try again
        </Button>
      </div>
    );
  }

  const entries = data.pages.flatMap((page) => page.entries ?? []);

  if (entries.length === 0) {
    return (
      <EmptyState
        icon={ReceiptIcon}
        title="No transactions yet"
        message="Your top-ups, calls and gifts will show up here."
      />
    );
  }

  return (
    <div className="space-y-3">
      <ul className="divide-y divide-gray-100">
        {entries.map((entry) => {
          const credit = entry.amountMinor >= 0;
          return (
            <li key={entry.id} className="flex items-center justify-between gap-3 py-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="truncate text-sm font-medium text-ink">
                    {TYPE_LABELS[entry.type] || entry.type}
                  </span>
                  <Badge tone="neutral">{entry.bucket}</Badge>
                </div>
                <div className="truncate text-xs text-ink opacity-60">
                  {formatDate(entry.createdAt)}
                  {entry.note ? ` · ${entry.note}` : ''}
                </div>
              </div>
              <div
                className={`shrink-0 text-sm font-semibold ${credit ? 'text-success' : 'text-ink'}`}
              >
                {credit ? '+' : ''}
                {showMoney(entry.amountMinor)}
              </div>
            </li>
          );
        })}
      </ul>

      {hasNextPage && (
        <Button
          variant="outline"
          className="w-full"
          onClick={() => fetchNextPage()}
          loading={isFetchingNextPage}
        >
          Load more
        </Button>
      )}
    </div>
  );
}
