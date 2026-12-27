import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Button,
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  Input,
  Badge,
  Skeleton,
  EmptyState,
} from '@social-platform/ui';
import { toMinor, DEFAULT_SETTINGS } from '@social-platform/shared';
import { showMoney } from '../wallet/queries.js';
import { useT } from '../../lib/i18n.js';
import { useEarnings, useEarningsTimeline, useWithdrawals, useRequestWithdrawal } from './useEarnings.js';

// Reuses the wallet feature's `showMoney` (formatMoney over integer minor units)
// so money renders identically across wallet and earnings. Minimum withdrawal
// comes from the shared admin-editable settings (a flat dotted-key map).
const MIN_WITHDRAWAL_MINOR = DEFAULT_SETTINGS['wallet.minWithdrawalMinor'].value;

const STATUS_TONE = { PENDING: 'warning', PAID: 'success', REJECTED: 'error' };
const STATUS_LABEL = { PENDING: 'Pending', PAID: 'Paid', REJECTED: 'Rejected' };

// Friendly messages for the server's withdrawal error codes.
const ERROR_MESSAGES = {
  BELOW_MINIMUM: `The minimum withdrawal is ${showMoney(MIN_WITHDRAWAL_MINOR)}.`,
  INSUFFICIENT_EARNINGS: 'That is more than your available balance.',
  INVALID_AMOUNT: 'Enter a valid amount greater than zero.',
};

function CoinsIcon(props) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" {...props}>
      <ellipse cx="12" cy="6" rx="8" ry="3" />
      <path d="M4 6v6c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6" />
    </svg>
  );
}

function Tile({ label, value, sub, highlight = false }) {
  if (highlight) {
    return (
      <div className="rounded-2xl bg-gradient-to-br from-primary to-secondary p-4 text-white shadow-card">
        <div className="text-xs opacity-90">{label}</div>
        <div className="mt-1 text-xl font-bold tabular-nums">{value}</div>
        {sub != null && <div className="mt-0.5 text-xs opacity-80">{sub}</div>}
      </div>
    );
  }
  return (
    <div className="rounded-xl border border-border bg-surface2 p-3">
      <div className="text-xs text-muted">{label}</div>
      <div className="mt-1 text-lg font-semibold tabular-nums text-ink">{value}</div>
      {sub != null && <div className="mt-0.5 text-xs text-muted">{sub}</div>}
    </div>
  );
}

function formatDate(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
}

function shortDay(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

// Dependency-free stacked bar chart of daily earnings (calls vs gifts) over a
// 7/30/90-day window. Heights are a % of the window's busiest day; each column
// stacks gifts (lighter) on top of calls. Only days that had earnings appear.
function EarningsChart() {
  const t = useT();
  const [days, setDays] = useState(30);
  const { data, isPending, isError, error, refetch } = useEarningsTimeline(days);
  const series = data?.series ?? [];
  const max = Math.max(1, ...series.map((d) => d.totalMinor));

  return (
    <div className="space-y-3">
      <div className="flex gap-2">
        {[7, 30, 90].map((d) => (
          <Button key={d} size="sm" variant={days === d ? 'primary' : 'outline'} onClick={() => setDays(d)}>
            {d}d
          </Button>
        ))}
      </div>

      {isPending ? (
        <Skeleton className="h-36 w-full" />
      ) : isError ? (
        <div role="alert" className="rounded-lg bg-error/10 px-3 py-2 text-sm text-error">
          <p>{error?.message || t('earnings.chartError')}</p>
          <Button variant="outline" size="sm" className="mt-2" onClick={() => refetch()}>
            {t('common.tryAgain')}
          </Button>
        </div>
      ) : series.length === 0 ? (
        <EmptyState icon={CoinsIcon} title={t('earnings.chartEmptyTitle')} message={t('earnings.chartEmptyMsg')} />
      ) : (
        <>
          <div className="grid grid-cols-3 gap-3">
            <Tile label={t('earnings.chartTotal')} value={showMoney(data.totals.totalMinor)} highlight />
            <Tile label={t('earnings.chartCalls')} value={showMoney(data.totals.callMinor)} />
            <Tile label={t('earnings.chartGifts')} value={showMoney(data.totals.giftMinor)} />
          </div>
          <div className="flex h-32 items-end gap-1 overflow-x-auto pt-1">
            {series.map((d) => (
              <div
                key={d.day}
                className="flex min-w-3 flex-1 flex-col justify-end"
                title={`${shortDay(d.day)}: ${showMoney(d.totalMinor)} — ${t('earnings.chartCalls')} ${showMoney(d.callMinor)}, ${t('earnings.chartGifts')} ${showMoney(d.giftMinor)}`}
              >
                <div
                  className="flex w-full flex-col overflow-hidden rounded-t"
                  style={{ height: `${Math.round((d.totalMinor / max) * 100)}%` }}
                >
                  <div
                    className="w-full bg-primary/40"
                    style={{ height: `${d.totalMinor ? Math.round((d.giftMinor / d.totalMinor) * 100) : 0}%` }}
                  />
                  <div className="w-full flex-1 bg-primary" />
                </div>
              </div>
            ))}
          </div>
          <div className="flex gap-4 text-xs text-ink opacity-70">
            <span className="flex items-center gap-1">
              <span className="inline-block h-3 w-3 rounded-sm bg-primary" /> {t('earnings.chartCalls')}
            </span>
            <span className="flex items-center gap-1">
              <span className="inline-block h-3 w-3 rounded-sm bg-primary/40" /> {t('earnings.chartGifts')}
            </span>
          </div>
        </>
      )}
    </div>
  );
}

function SummarySection() {
  const t = useT();
  const { data, isPending, isError, error, refetch } = useEarnings();

  if (isPending) {
    return (
      <div className="grid grid-cols-2 gap-3">
        <Skeleton className="h-16 w-full" />
        <Skeleton className="h-16 w-full" />
        <Skeleton className="h-16 w-full" />
        <Skeleton className="h-16 w-full" />
      </div>
    );
  }
  if (isError) {
    return (
      <div role="alert" className="rounded-lg bg-error/10 px-3 py-2 text-sm text-error">
        <p>{error?.message || t('earnings.loadError')}</p>
        <Button variant="outline" size="sm" className="mt-2" onClick={() => refetch()}>
          {t('common.tryAgain')}
        </Button>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-2 gap-3">
      <Tile label={t('earnings.available')} value={showMoney(data.availableMinor)} highlight />
      <Tile label={t('earnings.lifetime')} value={showMoney(data.lifetimeEarnedMinor)} />
      <Tile label={t('earnings.paidOut')} value={showMoney(data.paidOutMinor)} />
      <Tile
        label={t('earnings.pending')}
        value={showMoney(data.pending.amountMinor)}
        sub={data.pending.count === 1 ? '1 request' : `${data.pending.count} requests`}
      />
    </div>
  );
}

function WithdrawForm() {
  const t = useT();
  const { data } = useEarnings();
  const request = useRequestWithdrawal();
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [fieldError, setFieldError] = useState(null);

  const availableMinor = data?.availableMinor ?? 0;

  function onSubmit(e) {
    e.preventDefault();
    setFieldError(null);
    request.reset();

    const rupees = Number(amount);
    if (!Number.isFinite(rupees) || rupees <= 0) {
      setFieldError('Enter an amount greater than zero.');
      return;
    }
    const amountMinor = toMinor(rupees);
    if (!Number.isInteger(amountMinor) || amountMinor <= 0) {
      setFieldError('Enter a whole-rupee amount.');
      return;
    }
    if (amountMinor < MIN_WITHDRAWAL_MINOR) {
      setFieldError(`The minimum withdrawal is ${showMoney(MIN_WITHDRAWAL_MINOR)}.`);
      return;
    }
    if (amountMinor > availableMinor) {
      setFieldError(`That is more than your available balance (${showMoney(availableMinor)}).`);
      return;
    }

    request.mutate(
      { amountMinor, note: note.trim() || undefined },
      {
        onSuccess: () => {
          setAmount('');
          setNote('');
        },
      },
    );
  }

  const serverError =
    request.isError && (ERROR_MESSAGES[request.error?.code] || request.error?.message);

  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      <Input
        label={t('earnings.amountLabel')}
        type="number"
        inputMode="decimal"
        min="1"
        step="1"
        value={amount}
        onChange={(e) => {
          setAmount(e.target.value);
          setFieldError(null);
        }}
        placeholder={`e.g. ${Math.round(MIN_WITHDRAWAL_MINOR / 100)}`}
        error={fieldError}
      />
      <Input
        label={t('earnings.noteLabel')}
        type="text"
        maxLength={200}
        value={note}
        onChange={(e) => setNote(e.target.value)}
        placeholder="e.g. UPI id / bank reference"
      />
      <p className="text-xs text-ink opacity-70">
        Minimum {showMoney(MIN_WITHDRAWAL_MINOR)}. The amount is held from your available balance
        until an admin approves the payout.
      </p>

      {serverError && (
        <p role="alert" className="rounded-lg bg-error/10 px-3 py-2 text-sm text-error">
          {serverError}
        </p>
      )}
      {request.isSuccess && (
        <p role="status" className="rounded-lg bg-success/10 px-3 py-2 text-sm text-success">
          {t('earnings.requested')}
        </p>
      )}

      <Button type="submit" className="w-full" loading={request.isPending}>
        {t('earnings.requestBtn')}
      </Button>
    </form>
  );
}

function WithdrawalsHistory() {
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
  } = useWithdrawals();

  if (isPending) {
    return (
      <div className="space-y-2">
        <Skeleton className="h-14 w-full" />
        <Skeleton className="h-14 w-full" />
        <Skeleton className="h-14 w-full" />
      </div>
    );
  }
  if (isError) {
    return (
      <div role="alert" className="rounded-lg bg-error/10 px-3 py-2 text-sm text-error">
        <p>{error?.message || t('earnings.wdLoadError')}</p>
        <Button variant="outline" size="sm" className="mt-2" onClick={() => refetch()}>
          {t('common.tryAgain')}
        </Button>
      </div>
    );
  }

  const withdrawals = data.pages.flatMap((page) => page.withdrawals ?? []);

  if (withdrawals.length === 0) {
    return (
      <EmptyState
        icon={CoinsIcon}
        title={t('earnings.emptyTitle')}
        message={t('earnings.emptyMsg')}
      />
    );
  }

  return (
    <div className="space-y-3">
      <ul className="divide-y divide-border">
        {withdrawals.map((w) => (
          <li key={w.id} className="flex items-start justify-between gap-3 py-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-sm font-semibold text-ink">{showMoney(w.amountMinor)}</span>
                <Badge tone={STATUS_TONE[w.status]}>{STATUS_LABEL[w.status] || w.status}</Badge>
              </div>
              <div className="truncate text-xs text-ink opacity-60">
                {formatDate(w.createdAt)}
                {w.note ? ` · ${w.note}` : ''}
              </div>
              {w.adminNote && (
                <div className="truncate text-xs text-ink opacity-60">Admin: {w.adminNote}</div>
              )}
              {w.payoutRef && (
                <div className="truncate text-xs text-ink opacity-60">Ref: {w.payoutRef}</div>
              )}
            </div>
          </li>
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
  );
}

// Host earnings dashboard: balances, a withdrawal request form, and payout
// history. All money is server-authoritative and shown from integer minor units.
export default function EarningsPage() {
  const t = useT();
  return (
    <main className="min-h-screen bg-background px-4 py-10">
      <div className="mx-auto w-full max-w-lg space-y-6">
        <div className="flex items-center justify-between">
          <Link to="/app" className="text-sm font-medium text-primary hover:underline">
            {t('common.back')}
          </Link>
          <span className="text-xs text-ink opacity-60">{t('earnings.mocked')}</span>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>{t('earnings.title')}</CardTitle>
            <CardDescription>{t('earnings.subtitle')}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <SummarySection />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t('earnings.chartTitle')}</CardTitle>
            <CardDescription>{t('earnings.chartSubtitle')}</CardDescription>
          </CardHeader>
          <CardContent>
            <EarningsChart />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t('earnings.requestTitle')}</CardTitle>
            <CardDescription>{t('earnings.requestSub')}</CardDescription>
          </CardHeader>
          <CardContent>
            <WithdrawForm />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t('earnings.historyTitle')}</CardTitle>
            <CardDescription>{t('earnings.historySub')}</CardDescription>
          </CardHeader>
          <CardContent>
            <WithdrawalsHistory />
          </CardContent>
        </Card>
      </div>
    </main>
  );
}
