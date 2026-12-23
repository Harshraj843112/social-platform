import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Button, Skeleton, EmptyState } from '@social-platform/ui';
import { useT } from '../../lib/i18n.js';
import { useMatches, useUnmatch } from '../discovery/useSocial.js';
import ProfileCard from '../discovery/ProfileCard.jsx';

// A match card with an Unmatch action (two-step confirm). Unmatch dissolves the
// pairing on both sides; the server removes both likes.
function MatchItem({ profile }) {
  const t = useT();
  const unmatch = useUnmatch();
  const [confirming, setConfirming] = useState(false);
  return (
    <div className="space-y-2">
      <ProfileCard profile={profile} actions={false} />
      {confirming ? (
        <div className="flex gap-2">
          <Button
            variant="outline"
            size="sm"
            className="flex-1"
            onClick={() => setConfirming(false)}
            disabled={unmatch.isPending}
          >
            {t('common.cancel')}
          </Button>
          <Button
            size="sm"
            className="flex-1 bg-error text-white hover:bg-error/90"
            loading={unmatch.isPending}
            onClick={() => unmatch.mutate(profile.id)}
          >
            {t('matches.unmatchConfirm')}
          </Button>
        </div>
      ) : (
        <Button
          variant="outline"
          size="sm"
          className="w-full border-error/50 text-error hover:bg-error/5"
          onClick={() => setConfirming(true)}
        >
          {t('matches.unmatch')}
        </Button>
      )}
    </div>
  );
}

// People who liked you back. Cursor-paginated; cards render without actions
// (you already matched) — a "Message" action arrives with chat in a later phase.
function HeartIcon(props) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" {...props}>
      <path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.6l-1-1a5.5 5.5 0 0 0-7.8 7.8l1 1L12 21l7.8-7.6 1-1a5.5 5.5 0 0 0 0-7.8Z" />
    </svg>
  );
}

export default function MatchesPage() {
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
  } = useMatches();

  const matches = data?.pages.flatMap((page) => page.matches ?? []) ?? [];

  return (
    <main className="min-h-screen bg-background px-4 py-10">
      <div className="mx-auto w-full max-w-3xl space-y-6">
        <div className="flex items-center justify-between">
          <Link to="/app" className="text-sm font-medium text-primary hover:underline">
            {t('common.back')}
          </Link>
          <h1 className="text-lg font-semibold text-ink">{t('nav.matches')}</h1>
        </div>

        {isPending ? (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
            {Array.from({ length: 6 }).map((_, index) => (
              <Skeleton key={index} className="h-52 w-full" />
            ))}
          </div>
        ) : isError ? (
          <div role="alert" className="rounded-lg bg-error/10 px-3 py-2 text-sm text-error">
            <p>{error?.message || t('matches.loadError')}</p>
            <Button variant="outline" size="sm" className="mt-2" onClick={() => refetch()}>
              {t('common.tryAgain')}
            </Button>
          </div>
        ) : matches.length === 0 ? (
          <EmptyState
            icon={HeartIcon}
            title={t('matches.emptyTitle')}
            message={t('matches.emptyMsg')}
          />
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
              {matches.map((profile) => (
                <MatchItem key={profile.id} profile={profile} />
              ))}
            </div>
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
      </div>
    </main>
  );
}
