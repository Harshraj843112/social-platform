import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Button,
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  Skeleton,
  EmptyState,
} from '@social-platform/ui';
import { api } from '../../lib/api.js';
import { useAuth } from '../../stores/auth.js';
import { walletKeys, showMoney } from './queries.js';
import RechargeDialog from './RechargeDialog.jsx';
import TransactionsList from './TransactionsList.jsx';

function WalletIcon(props) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" {...props}>
      <rect x="3" y="6" width="18" height="13" rx="2" />
      <path d="M3 10h18M16 14h.01" />
    </svg>
  );
}

function BalanceTile({ label, minor, highlight = false }) {
  return (
    <div
      className={`rounded-xl border p-3 ${
        highlight ? 'border-primary bg-primary/5' : 'border-gray-200 bg-surface'
      }`}
    >
      <div className="text-xs text-ink opacity-70">{label}</div>
      <div className={`mt-1 text-lg font-semibold ${highlight ? 'text-primary' : 'text-ink'}`}>
        {showMoney(minor)}
      </div>
    </div>
  );
}

// Wallet balances + a (sandbox) top-up + transaction history. Money is shown
// from integer minor units via formatMoney; the server stays authoritative.
export default function WalletPage() {
  const userId = useAuth((s) => s.user?.id);
  const [rechargeOpen, setRechargeOpen] = useState(false);

  const { data, isPending, isError, error, refetch } = useQuery({
    queryKey: walletKeys.balance(userId),
    queryFn: () => api.get('/wallet/me'),
    enabled: Boolean(userId),
  });

  const wallet = data?.wallet;

  return (
    <main className="min-h-screen bg-background px-4 py-10">
      <div className="mx-auto w-full max-w-lg space-y-6">
        <div className="flex items-center justify-between">
          <Link to="/app" className="text-sm font-medium text-primary hover:underline">
            ← Back
          </Link>
          <span className="text-xs text-ink opacity-60">Sandbox — not real money</span>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Your wallet</CardTitle>
            <CardDescription>
              Coins for calls and gifts. In test mode, top-ups are simulated — no real payment.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {isPending ? (
              <div className="space-y-3">
                <Skeleton className="h-20 w-full" />
                <div className="grid grid-cols-3 gap-3">
                  <Skeleton className="h-16 w-full" />
                  <Skeleton className="h-16 w-full" />
                  <Skeleton className="h-16 w-full" />
                </div>
              </div>
            ) : isError ? (
              <div role="alert" className="rounded-lg bg-error/10 px-3 py-2 text-sm text-error">
                <p>{error?.message || 'Could not load your wallet.'}</p>
                <Button variant="outline" size="sm" className="mt-2" onClick={() => refetch()}>
                  Try again
                </Button>
              </div>
            ) : wallet ? (
              <>
                <BalanceTile label="Total balance" minor={wallet.totalMinor} highlight />
                <div className="grid grid-cols-3 gap-3">
                  <BalanceTile label="Purchased" minor={wallet.purchasedMinor} />
                  <BalanceTile label="Promo" minor={wallet.promoMinor} />
                  <BalanceTile label="Earnings" minor={wallet.earningsMinor} />
                </div>
                <Button size="lg" className="w-full" onClick={() => setRechargeOpen(true)}>
                  Top up (test)
                </Button>
              </>
            ) : (
              <EmptyState
                icon={WalletIcon}
                title="No wallet yet"
                message="Your wallet will appear once your account is fully set up."
              />
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Transactions</CardTitle>
            <CardDescription>Your recent wallet activity.</CardDescription>
          </CardHeader>
          <CardContent>
            <TransactionsList />
          </CardContent>
        </Card>
      </div>

      {rechargeOpen && <RechargeDialog onClose={() => setRechargeOpen(false)} />}
    </main>
  );
}
