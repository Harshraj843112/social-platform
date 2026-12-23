import { Button, Card, CardContent, Badge, Spinner } from '@social-platform/ui';
import { useT } from '../../lib/i18n.js';
import { useHostStatus, useApplyForHost, useSetAvailability } from './useHost.js';

// Shown on the home hub. Adapts to where the signed-in user is in the host
// journey: apply → pending review → verified host (with an availability toggle).
export default function HostPanel() {
  const t = useT();
  const { data, isLoading, isError } = useHostStatus();
  const apply = useApplyForHost();
  const availability = useSetAvailability();

  if (isLoading) {
    return (
      <Card>
        <CardContent className="flex justify-center p-6">
          <Spinner label={t('host.loading')} />
        </CardContent>
      </Card>
    );
  }
  if (isError || !data) {
    return (
      <Card>
        <CardContent className="p-6 text-sm text-ink opacity-70">{t('host.loadError')}</CardContent>
      </Card>
    );
  }

  const { isHost, verificationStatus, isAvailable } = data;

  // Verified host → availability control.
  if (isHost && verificationStatus === 'VERIFIED') {
    return (
      <Card>
        <CardContent className="space-y-3 p-6">
          <div className="flex items-center justify-between">
            <div className="font-semibold text-ink">{t('host.availableTitle')}</div>
            <Badge tone={isAvailable ? 'success' : 'neutral'}>
              {isAvailable ? t('host.availableOn') : t('host.availableOff')}
            </Badge>
          </div>
          <p className="text-sm text-ink opacity-70">{t('host.availableDesc')}</p>
          <Button
            variant={isAvailable ? 'outline' : 'default'}
            className="w-full"
            loading={availability.isPending}
            onClick={() => availability.mutate(!isAvailable)}
          >
            {isAvailable ? t('host.goOffline') : t('host.goAvailable')}
          </Button>
        </CardContent>
      </Card>
    );
  }

  // Application under review.
  if (verificationStatus === 'PENDING') {
    return (
      <Card>
        <CardContent className="space-y-1 p-6">
          <div className="font-semibold text-ink">{t('host.pendingTitle')}</div>
          <p className="text-sm text-ink opacity-70">{t('host.pendingDesc')}</p>
        </CardContent>
      </Card>
    );
  }

  // Not a host yet (UNVERIFIED or REJECTED) → invite to apply.
  const rejected = verificationStatus === 'REJECTED';
  return (
    <Card>
      <CardContent className="space-y-3 p-6">
        <div className="font-semibold text-ink">{t('host.becomeTitle')}</div>
        <p className="text-sm text-ink opacity-70">
          {rejected ? t('host.rejectedDesc') : t('host.becomeDesc')}
        </p>
        {apply.isError && (
          <p role="alert" className="text-xs text-error">
            {apply.error?.message || t('host.applyError')}
          </p>
        )}
        <Button className="w-full" loading={apply.isPending} onClick={() => apply.mutate()}>
          {rejected ? t('host.reapply') : t('host.apply')}
        </Button>
      </CardContent>
    </Card>
  );
}
