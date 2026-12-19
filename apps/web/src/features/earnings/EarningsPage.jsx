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
import { useEarnings, useWithdrawals, useRequestWithdrawal } from './useEarnings.js';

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
  return (
    <div
      className={`rounded-xl border p-3 ${
        highlight ? 'border-primary bg-primary/5' : 'border-gray-200 bg-surface'
      }`}
    >
      <div className="text-xs text-ink opacity-70">{label}</div>
      <div className={`mt-1 text-lg font-semibold ${highlight ? 'text-primary' : 'text-ink'}`}>
        {value}
      </div>
      {sub != null && <div className="mt-0.5 text-xs text-ink opacity-60">{sub}</div>}
    </div>
  );
}

function formatDate(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
}

function SummarySection() {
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
        <p>{error?.message || 'Could not load your earnings.'}</p>
        <Button variant="outline" size="sm" className="mt-2" onClick={() => refetch()}>
          Try again
        </Button>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-2 gap-3">
      <Tile label="Available" value={showMoney(data.availableMinor)} highlight />
      <Tile label="Lifetime earned" value={showMoney(data.lifetimeEarnedMinor)} />
      <Tile label="Paid out" value={showMoney(data.paidOutMinor)} />
      <Tile
        label="Pending"
        value={showMoney(data.pending.amountMinor)}
        sub={data.pending.count === 1 ? '1 request' : `${data.pending.count} requests`}
      />
    </div>
  );
}

function WithdrawForm() {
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
        label="Amount to withdraw (₹)"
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
        label="Note (optional)"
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
          Withdrawal requested. You can track it below.
        </p>
      )}

      <Button type="submit" className="w-full" loading={request.isPending}>
        Request withdrawal
      </Button>
    </form>
  );
}

function WithdrawalsHistory() {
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
        <p>{error?.message || 'Could not load your withdrawals.'}</p>
        <Button variant="outline" size="sm" className="mt-2" onClick={() => refetch()}>
          Try again
        </Button>
      </div>
    );
  }

  const withdrawals = data.pages.flatMap((page) => page.withdrawals ?? []);

  if (withdrawals.length === 0) {
    return (
      <EmptyState
        icon={CoinsIcon}
        title="No withdrawals yet"
        message="Once you request a payout, it will show up here with its status."
      />
    );
  }

  return (
    <div className="space-y-3">
      <ul className="divide-y divide-gray-100">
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
          Load more
        </Button>
      )}
    </div>
  );
}

// Host earnings dashboard: balances, a withdrawal request form, and payout
// history. All money is server-authoritative and shown from integer minor units.
export default function EarningsPage() {
  return (
    <main className="min-h-screen bg-background px-4 py-10">
      <div className="mx-auto w-full max-w-lg space-y-6">
        <div className="flex items-center justify-between">
          <Link to="/app" className="text-sm font-medium text-primary hover:underline">
            ← Back
          </Link>
          <span className="text-xs text-ink opacity-60">Payouts are mocked in test mode</span>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Your earnings</CardTitle>
            <CardDescription>
              What you’ve earned from paid calls, and what you can cash out.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <SummarySection />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Request a withdrawal</CardTitle>
            <CardDescription>
              Cash out your available earnings. An admin reviews each request.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <WithdrawForm />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Withdrawal history</CardTitle>
            <CardDescription>Your payout requests and their status.</CardDescription>
          </CardHeader>
          <CardContent>
            <WithdrawalsHistory />
          </CardContent>
        </Card>
      </div>
    </main>
  );
}
