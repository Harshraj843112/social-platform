import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Button,
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  Badge,
  Spinner,
} from '@social-platform/ui';
import { showMoney } from '../wallet/queries.js';
import { usePremium, usePurchasePremium } from './usePremium.js';

function formatDate(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

export default function PremiumPage() {
  const { data, isLoading, isError, error, refetch } = usePremium();
  const purchase = usePurchasePremium();
  const [done, setDone] = useState(false);

  function onBuy() {
    setDone(false);
    const label = data?.active ? 'Extend your premium for' : 'Buy premium for';
    if (!window.confirm(`${label} ${showMoney(data.priceMinor)} in coins?`)) return;
    purchase.mutate(undefined, { onSuccess: () => setDone(true) });
  }

  const insufficient = purchase.isError && purchase.error?.code === 'INSUFFICIENT_BALANCE';

  return (
    <main className="min-h-screen bg-background px-4 py-10">
      <div className="mx-auto w-full max-w-md">
        <Link
          to="/app"
          className="mb-4 inline-block rounded text-sm font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          ← Back
        </Link>

        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <CardTitle>Premium</CardTitle>
              {data?.active && <Badge tone="primary">Active</Badge>}
            </div>
            <CardDescription>Paid with your coins — no real money.</CardDescription>
          </CardHeader>

          <CardContent className="space-y-4">
            {isLoading ? (
              <div className="flex justify-center py-8">
                <Spinner label="Loading premium" />
              </div>
            ) : isError ? (
              <div className="space-y-3">
                <p role="alert" className="text-sm text-error">
                  {error?.message || 'Could not load premium. Please try again.'}
                </p>
                <Button variant="outline" onClick={() => refetch()}>
                  Retry
                </Button>
              </div>
            ) : (
              <>
                <p className="text-sm text-ink">
                  {data.active ? (
                    <>
                      Premium is <span className="font-medium">active until {formatDate(data.premiumUntil)}</span>.
                    </>
                  ) : (
                    'You are not premium yet.'
                  )}
                </p>

                <div className="rounded-xl border border-primary/30 bg-surface p-4">
                  <div className="flex items-baseline justify-between">
                    <span className="font-semibold text-ink">{showMoney(data.priceMinor)}</span>
                    <span className="text-sm text-ink opacity-70">{data.days} days</span>
                  </div>
                  <p className="mt-2 text-sm text-ink opacity-70">
                    What you get right now: a <span className="font-medium text-ink">Premium</span>{' '}
                    badge on your profile and on your discovery card. More perks may be added later.
                  </p>
                </div>

                {insufficient ? (
                  <p role="alert" className="text-sm text-error">
                    Not enough coins.{' '}
                    <Link to="/wallet" className="font-medium text-primary hover:underline">
                      Add coins
                    </Link>{' '}
                    and try again.
                  </p>
                ) : (
                  purchase.isError && (
                    <p role="alert" className="text-sm text-error">
                      {purchase.error?.message || 'Could not complete the purchase. Please try again.'}
                    </p>
                  )
                )}

                {done && !purchase.isPending && (
                  <p role="status" className="text-sm text-success">
                    Done — premium is active until {formatDate(data.premiumUntil)}.
                  </p>
                )}

                <Button className="w-full" onClick={onBuy} loading={purchase.isPending}>
                  {data.active ? 'Extend premium' : 'Get Premium'}
                </Button>
              </>
            )}
          </CardContent>
        </Card>
      </div>
    </main>
  );
}
