import { useState } from 'react';
import { Button, Card, CardContent, Badge, Spinner, Input } from '@social-platform/ui';
import { toMinor, HOST_RATE_BOUNDS } from '@social-platform/shared';
import { useT } from '../../lib/i18n.js';
import { useHostStatus, useApplyForHost, useSetAvailability } from './useHost.js';
import { useMyProfile, useUpdateProfile } from '../profile/useProfile.js';

const MIN_RUPEES = HOST_RATE_BOUNDS.minMinor / 100;
const MAX_RUPEES = HOST_RATE_BOUNDS.maxMinor / 100;

// Rupees (as typed) → minor units, or null when blank (clears the custom rate).
// Returns undefined when the value is invalid so the caller can flag it.
function toRateMinor(value) {
  const trimmed = value.trim();
  if (trimmed === '') return null;
  const rupees = Number(trimmed);
  if (!Number.isFinite(rupees) || rupees <= 0) return undefined;
  const minor = toMinor(rupees);
  if (!Number.isInteger(minor) || minor < HOST_RATE_BOUNDS.minMinor || minor > HOST_RATE_BOUNDS.maxMinor) {
    return undefined;
  }
  return minor;
}

function rupeeValue(minor) {
  return minor == null ? '' : String(minor / 100);
}

// A verified host sets their own per-minute rates (blank = platform default).
// The server re-validates the bounds and snapshots the rate onto each call.
function RateEditor() {
  const t = useT();
  const { data, isLoading } = useMyProfile();
  const update = useUpdateProfile();
  const [audio, setAudio] = useState(null);
  const [video, setVideo] = useState(null);
  const [error, setError] = useState(null);

  // Seed the inputs from the loaded profile once (null state = not yet seeded).
  if (!isLoading && data?.profile && audio === null && video === null) {
    setAudio(rupeeValue(data.profile.audioRatePerMinuteMinor));
    setVideo(rupeeValue(data.profile.videoRatePerMinuteMinor));
    return null; // re-render with seeded values
  }
  if (isLoading || audio === null) return null;

  function onSave() {
    setError(null);
    const audioMinor = toRateMinor(audio);
    const videoMinor = toRateMinor(video);
    if (audioMinor === undefined || videoMinor === undefined) {
      setError(t('host.rateError'));
      return;
    }
    update.mutate(
      { audioRatePerMinuteMinor: audioMinor, videoRatePerMinuteMinor: videoMinor },
      { onError: () => setError(t('host.rateError')) },
    );
  }

  return (
    <div className="space-y-3 border-t border-gray-100 pt-3">
      <div className="font-semibold text-ink">{t('host.rateTitle')}</div>
      <p className="text-sm text-ink opacity-70">
        {t('host.rateDesc')} (₹{MIN_RUPEES}–₹{MAX_RUPEES}/min)
      </p>
      <div className="grid grid-cols-2 gap-3">
        <Input
          label={t('host.rateAudio')}
          type="number"
          inputMode="decimal"
          min={MIN_RUPEES}
          max={MAX_RUPEES}
          value={audio}
          onChange={(e) => setAudio(e.target.value)}
          placeholder={t('host.rateDefault')}
        />
        <Input
          label={t('host.rateVideo')}
          type="number"
          inputMode="decimal"
          min={MIN_RUPEES}
          max={MAX_RUPEES}
          value={video}
          onChange={(e) => setVideo(e.target.value)}
          placeholder={t('host.rateDefault')}
        />
      </div>
      {error && <p role="alert" className="text-xs text-error">{error}</p>}
      {update.isSuccess && !error && (
        <p role="status" className="text-xs text-success">{t('host.rateSaved')}</p>
      )}
      <Button variant="outline" className="w-full" loading={update.isPending} onClick={onSave}>
        {t('common.save')}
      </Button>
    </div>
  );
}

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
          <RateEditor />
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
