import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Button,
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  Skeleton,
} from '@social-platform/ui';
import { useT } from '../../lib/i18n.js';
import { useAuth } from '../../stores/auth.js';
import { useMyProfile, useUpdateProfile, useDeleteAccount } from '../profile/useProfile.js';

// Accessible on/off switch. Local, not a shared component yet — it is used only
// here; promote to packages/ui if a second screen needs it.
function Toggle({ checked, onChange, disabled, label }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-50 ${
        checked ? 'bg-primary' : 'bg-ink/20'
      }`}
    >
      <span
        className={`inline-block h-5 w-5 transform rounded-full bg-white transition-transform ${
          checked ? 'translate-x-5' : 'translate-x-0.5'
        }`}
      />
    </button>
  );
}

function PrivacyRow({ title, desc, checked, onChange, busy }) {
  return (
    <div className="flex items-start justify-between gap-4 py-3">
      <div className="min-w-0">
        <div className="text-sm font-medium text-ink">{title}</div>
        <div className="text-xs text-ink opacity-60">{desc}</div>
      </div>
      <Toggle checked={checked} onChange={onChange} disabled={busy} label={title} />
    </div>
  );
}

function PrivacySection() {
  const t = useT();
  const { data, isPending, isError, error, refetch } = useMyProfile();
  const update = useUpdateProfile();

  if (isPending) return <Skeleton className="h-24 w-full" />;
  if (isError) {
    return (
      <div role="alert" className="rounded-lg bg-error/10 px-3 py-2 text-sm text-error">
        <p>{error?.message || t('settings.loadError')}</p>
        <Button variant="outline" size="sm" className="mt-2" onClick={() => refetch()}>
          {t('common.tryAgain')}
        </Button>
      </div>
    );
  }

  const profile = data.profile;

  return (
    <div className="divide-y divide-gray-100">
      <PrivacyRow
        title={t('settings.discoverableTitle')}
        desc={t('settings.discoverableDesc')}
        checked={profile.discoverable}
        busy={update.isPending}
        onChange={(value) => update.mutate({ discoverable: value })}
      />
      <PrivacyRow
        title={t('settings.onlineStatusTitle')}
        desc={t('settings.onlineStatusDesc')}
        checked={profile.showOnlineStatus}
        busy={update.isPending}
        onChange={(value) => update.mutate({ showOnlineStatus: value })}
      />
      {update.isError && (
        <p role="alert" className="pt-3 text-sm text-error">
          {update.error?.message || t('settings.saveError')}
        </p>
      )}
    </div>
  );
}

function DangerZone() {
  const t = useT();
  const navigate = useNavigate();
  const clearSession = useAuth((s) => s.clearSession);
  const del = useDeleteAccount();
  const [confirming, setConfirming] = useState(false);

  function onDelete() {
    del.mutate(undefined, {
      onSuccess: () => {
        clearSession();
        navigate('/', { replace: true });
      },
    });
  }

  return (
    <div className="space-y-3">
      <p className="text-sm text-ink opacity-70">{t('settings.deleteDesc')}</p>
      {del.isError && (
        <p role="alert" className="rounded-lg bg-error/10 px-3 py-2 text-sm text-error">
          {del.error?.message || t('settings.deleteError')}
        </p>
      )}
      {!confirming ? (
        <Button variant="outline" className="w-full border-error text-error hover:bg-error/5" onClick={() => setConfirming(true)}>
          {t('settings.deleteBtn')}
        </Button>
      ) : (
        <div className="space-y-2 rounded-lg border border-error/40 bg-error/5 p-3">
          <p className="text-sm font-medium text-error">{t('settings.deleteConfirm')}</p>
          <div className="flex gap-2">
            <Button variant="outline" className="flex-1" onClick={() => setConfirming(false)} disabled={del.isPending}>
              {t('common.cancel')}
            </Button>
            <Button
              className="flex-1 bg-error text-white hover:bg-error/90"
              onClick={onDelete}
              loading={del.isPending}
            >
              {t('settings.deleteConfirmBtn')}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

// Account settings: privacy toggles (discovery opt-out, hide online status) and
// a danger zone to delete the account. Money/role are not edited here.
export default function SettingsPage() {
  const t = useT();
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
            <CardTitle>{t('settings.privacyTitle')}</CardTitle>
            <CardDescription>{t('settings.privacySubtitle')}</CardDescription>
          </CardHeader>
          <CardContent>
            <PrivacySection />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t('settings.dangerTitle')}</CardTitle>
            <CardDescription>{t('settings.dangerSubtitle')}</CardDescription>
          </CardHeader>
          <CardContent>
            <DangerZone />
          </CardContent>
        </Card>
      </div>
    </main>
  );
}
