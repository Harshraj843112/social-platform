import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Button,
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  Spinner,
  EmptyState,
} from '@social-platform/ui';
import { showMoney } from '../wallet/queries.js';
import { useReferral } from './useReferral.js';

// A small "copy to clipboard" button that confirms for a moment after copying.
function CopyButton({ value, label = 'Copy' }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard blocked (permissions / insecure context) — the value is still
      // visible on screen for the user to select and copy manually.
      setCopied(false);
    }
  }

  return (
    <Button type="button" variant="outline" size="sm" onClick={copy} aria-live="off">
      {copied ? 'Copied' : label}
    </Button>
  );
}

function Tile({ label, value }) {
  return (
    <div className="rounded-xl border border-primary/15 bg-surface p-4 text-center">
      <p className="text-2xl font-bold text-ink">{value}</p>
      <p className="mt-1 text-xs text-ink opacity-70">{label}</p>
    </div>
  );
}

export default function ReferralPage() {
  const { data, isLoading, isError, error, refetch } = useReferral();
  const code = data?.code ?? '';
  const shareLink = code ? `${window.location.origin}/signup?ref=${code}` : '';

  return (
    <main className="min-h-screen bg-background px-4 py-10">
      <div className="mx-auto w-full max-w-xl">
        <Link
          to="/app"
          className="mb-4 inline-block rounded text-sm font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          ← Back
        </Link>

        <Card>
          <CardHeader>
            <CardTitle>Invite friends</CardTitle>
            <CardDescription>
              Share your code. When a friend joins with it, you both get bonus coins.
            </CardDescription>
          </CardHeader>

          <CardContent>
            {isLoading ? (
              <div className="flex justify-center py-10">
                <Spinner label="Loading your invite code" />
              </div>
            ) : isError ? (
              <EmptyState
                title="Could not load your invite code"
                message={error?.message || 'Please try again.'}
                action={
                  <Button variant="outline" onClick={() => refetch()}>
                    Retry
                  </Button>
                }
              />
            ) : (
              <div className="space-y-6">
                <div>
                  <p className="mb-1 text-sm font-medium text-ink">Your invite code</p>
                  <div className="flex items-center gap-3">
                    <span className="flex-1 rounded-xl border border-primary/30 bg-surface px-4 py-3 text-center text-2xl font-bold tracking-widest text-ink">
                      {code}
                    </span>
                    <CopyButton value={code} />
                  </div>
                </div>

                <div>
                  <p className="mb-1 text-sm font-medium text-ink">Your invite link</p>
                  <div className="flex items-center gap-3">
                    <span className="flex-1 truncate rounded-xl border border-primary/30 bg-surface px-3 py-2 text-sm text-ink opacity-80">
                      {shareLink}
                    </span>
                    <CopyButton value={shareLink} label="Copy link" />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <Tile label="Friends joined" value={data.totalReferrals} />
                  <Tile label="Bonus earned" value={showMoney(data.totalEarnedMinor)} />
                </div>

                <p className="text-sm text-ink opacity-70">
                  Both you and your friend receive bonus coins once they sign up with your code.
                  Bonus coins are promotional credit — real, but added by the platform, not a purchase.
                </p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </main>
  );
}
