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
import { useT } from '../../lib/i18n.js';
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
  if (highlight) {
    return (
      <div className="rounded-2xl bg-gradient-to-br from-primary to-secondary p-5 text-white shadow-card">
        <div className="text-xs opacity-90">{label}</div>
        <div className="mt-1 text-3xl font-bold tabular-nums">{showMoney(minor)}</div>
      </div>
    );
  }
  return (
    <div className="rounded-xl border border-border bg-surface2 p-3">
      <div className="text-xs text-muted">{label}</div>
      <div className="mt-1 text-lg font-semibold tabular-nums text-ink">{showMoney(minor)}</div>
    </div>
  );
}

// Wallet balances + a (sandbox) top-up + transaction history. Money is shown
// from integer minor units via formatMoney; the server stays authoritative.
export default function WalletPage() {
  const t = useT();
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
            {t('common.back')}
          </Link>
          <span className="text-xs text-ink opacity-60">{t('wallet.sandbox')}</span>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>{t('wallet.title')}</CardTitle>
            <CardDescription>{t('wallet.subtitle')}</CardDescription>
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
                <p>{error?.message || t('wallet.loadError')}</p>
                <Button variant="outline" size="sm" className="mt-2" onClick={() => refetch()}>
                  {t('common.tryAgain')}
                </Button>
              </div>
            ) : wallet ? (
              <>
                <BalanceTile label={t('wallet.total')} minor={wallet.totalMinor} highlight />
                <div className="grid grid-cols-3 gap-3">
                  <BalanceTile label={t('wallet.purchased')} minor={wallet.purchasedMinor} />
                  <BalanceTile label={t('wallet.promo')} minor={wallet.promoMinor} />
                  <BalanceTile label={t('wallet.earnings')} minor={wallet.earningsMinor} />
                </div>
                <Button size="lg" className="w-full" onClick={() => setRechargeOpen(true)}>
                  {t('wallet.topUp')}
                </Button>
              </>
            ) : (
              <EmptyState
                icon={WalletIcon}
                title={t('wallet.emptyTitle')}
                message={t('wallet.emptyMsg')}
              />
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t('wallet.transactions')}</CardTitle>
            <CardDescription>{t('wallet.transactionsSub')}</CardDescription>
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
