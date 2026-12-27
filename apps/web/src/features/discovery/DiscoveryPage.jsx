import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Button, Card, CardContent, Input, Skeleton, EmptyState } from '@social-platform/ui';
import { useT } from '../../lib/i18n.js';
import { useDiscovery } from './useDiscovery.js';
import ProfileCard from './ProfileCard.jsx';

// Discovery browse screen. A filter form (applied on submit, not per keystroke,
// so typing never fires a request) over a cursor-paginated grid of people, with
// full loading / error / empty / success states. `onlineOnly` is sent but the
// server treats it as a no-op until a presence column exists.

const EMPTY_FILTERS = {
  ageMin: '',
  ageMax: '',
  gender: '',
  city: '',
  languages: '',
  interests: '',
  onlineOnly: false,
};

function UsersIcon(props) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" {...props}>
      <path d="M16 19v-1a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v1" />
      <circle cx="9" cy="7" r="4" />
      <path d="M22 19v-1a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
    </svg>
  );
}

export default function DiscoveryPage() {
  const t = useT();
  const [draft, setDraft] = useState(EMPTY_FILTERS);
  const [applied, setApplied] = useState(EMPTY_FILTERS);

  const {
    data,
    isPending,
    isError,
    error,
    refetch,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
  } = useDiscovery(applied);

  const onField = (key) => (event) => setDraft((d) => ({ ...d, [key]: event.target.value }));

  function onSubmit(event) {
    event.preventDefault();
    setApplied(draft);
  }

  function onReset() {
    setDraft(EMPTY_FILTERS);
    setApplied(EMPTY_FILTERS);
  }

  const profiles = data?.pages.flatMap((page) => page.profiles ?? []) ?? [];

  return (
    <main className="min-h-screen bg-background px-4 py-10">
      <div className="mx-auto w-full max-w-6xl space-y-6">
        <div className="flex items-center justify-between">
          <Link to="/app" className="text-sm font-medium text-primary hover:underline">
            {t('common.back')}
          </Link>
          <h1 className="text-lg font-semibold text-ink">{t('discovery.title')}</h1>
        </div>

        <Card>
          <CardContent className="p-4">
            <form onSubmit={onSubmit} className="space-y-3">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                <Input
                  label={t('discovery.ageMin')}
                  type="number"
                  inputMode="numeric"
                  min={18}
                  max={99}
                  value={draft.ageMin}
                  onChange={onField('ageMin')}
                  placeholder="18"
                />
                <Input
                  label={t('discovery.ageMax')}
                  type="number"
                  inputMode="numeric"
                  min={18}
                  max={99}
                  value={draft.ageMax}
                  onChange={onField('ageMax')}
                  placeholder="99"
                />
                <Input label={t('discovery.gender')} value={draft.gender} onChange={onField('gender')} placeholder={t('discovery.any')} />
                <Input label={t('discovery.city')} value={draft.city} onChange={onField('city')} placeholder={t('discovery.any')} />
                <Input
                  label={t('discovery.languages')}
                  value={draft.languages}
                  onChange={onField('languages')}
                  placeholder="hindi, english"
                />
                <Input
                  label={t('discovery.interests')}
                  value={draft.interests}
                  onChange={onField('interests')}
                  placeholder="music, travel"
                />
              </div>
              <label className="flex items-center gap-2 text-sm text-ink">
                <input
                  type="checkbox"
                  checked={draft.onlineOnly}
                  onChange={(event) => setDraft((d) => ({ ...d, onlineOnly: event.target.checked }))}
                  className="h-4 w-4 rounded border-gray-300 text-primary focus-visible:ring-2 focus-visible:ring-primary"
                />
                {t('discovery.onlineOnly')}
              </label>
              <div className="flex gap-2">
                <Button type="submit" className="flex-1">
                  {t('discovery.apply')}
                </Button>
                <Button type="button" variant="outline" onClick={onReset}>
                  {t('common.reset')}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        {isPending ? (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
            {Array.from({ length: 8 }).map((_, index) => (
              <Skeleton key={index} className="aspect-[4/5] w-full rounded-2xl" />
            ))}
          </div>
        ) : isError ? (
          <div role="alert" className="rounded-lg bg-error/10 px-3 py-2 text-sm text-error">
            <p>{error?.message || t('discovery.loadError')}</p>
            <Button variant="outline" size="sm" className="mt-2" onClick={() => refetch()}>
              {t('common.tryAgain')}
            </Button>
          </div>
        ) : profiles.length === 0 ? (
          <EmptyState
            icon={UsersIcon}
            title={t('discovery.emptyTitle')}
            message={t('discovery.emptyMsg')}
          />
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
              {profiles.map((profile) => (
                <ProfileCard key={profile.id} profile={profile} />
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
