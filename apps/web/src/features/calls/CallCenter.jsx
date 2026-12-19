import { useEffect, useState } from 'react';
import { Avatar, Button, Card, CardContent } from '@social-platform/ui';
import { DEFAULT_SETTINGS } from '@social-platform/shared';
import { useAuth } from '../../stores/auth.js';
import { ensureSocket } from '../../lib/socket.js';
import { useCallStore } from './callStore.js';

// Mounted once inside the authed app. It owns the shared socket, routes call
// lifecycle events into the call store, and renders the full-screen call overlay.
// The server is authoritative for billing; the trial countdown here is display
// only and simply tells the server (once) when the free trial has elapsed.

// DEFAULT_SETTINGS is a flat map of dotted keys → { value } (mirrors AppSetting).
const LOW_BALANCE_SECONDS = DEFAULT_SETTINGS['calling.lowBalanceWarningSeconds'].value;

function mmss(totalSeconds) {
  const s = Math.max(0, Math.floor(totalSeconds));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

function rupeesPerMin(minor) {
  return `₹${Math.round((minor ?? 0) / 100)}/min`;
}

export default function CallCenter() {
  const accessToken = useAuth((s) => s.accessToken);

  useEffect(() => {
    const socket = ensureSocket();
    if (!socket) return undefined;
    const store = () => useCallStore.getState();

    const handlers = {
      'call:incoming': (p) => store().receiveIncoming(p),
      'call:accepted': () => store().onAccepted(),
      'call:rejected': () => store().onRejected(),
      'call:cancelled': () => store().onCancelled(),
      'call:connected': () => store().onConnected(),
      'call:consent-required': () => store().onConsentRequired(),
      'call:paid-started': () => store().onPaidStarted(),
      'call:billing': (p) => store().onBilling(p),
      'call:ended': (p) => store().onEnded(p),
    };
    for (const [event, fn] of Object.entries(handlers)) socket.on(event, fn);
    return () => {
      for (const [event, fn] of Object.entries(handlers)) socket.off(event, fn);
    };
  }, [accessToken]);

  const phase = useCallStore((s) => s.phase);
  if (phase === 'idle') return null;
  return <CallOverlay />;
}

function CallOverlay() {
  const { phase, role, peer, call, runway, endReason, errorMessage } = useCallStore();
  const accept = useCallStore((s) => s.accept);
  const reject = useCallStore((s) => s.reject);
  const consent = useCallStore((s) => s.consent);
  const hangUp = useCallStore((s) => s.hangUp);
  const reset = useCallStore((s) => s.reset);

  const name = peer?.displayName ?? 'Someone';

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/60 p-0 sm:items-center sm:p-4">
      <div role="dialog" aria-modal="true" aria-label="Call" className="w-full max-w-sm">
        <Card>
          <CardContent className="flex flex-col items-center gap-4 p-6 text-center">
            <Avatar src={peer?.avatarUrl} name={name} size={88} />
            <div>
              <div className="text-lg font-semibold text-ink">{name}</div>
              <StatusLine phase={phase} role={role} endReason={endReason} />
            </div>

            {phase === 'trial' && <TrialTimer call={call} role={role} />}

            {phase === 'active' && <Runway runway={runway} />}

            {phase === 'consent' && role === 'caller' && (
              <p className="text-sm text-ink opacity-80">
                Free trial over. Continue at <b>{rupeesPerMin(call?.pricePerMinuteMinor)}</b>,
                charged by the second. You can hang up any time.
              </p>
            )}

            {phase === 'error' && (
              <p role="alert" className="rounded-lg bg-error/10 px-3 py-2 text-sm text-error">
                {errorMessage || 'Something went wrong with the call.'}
              </p>
            )}

            <div className="flex w-full gap-2 pt-1">
              {phase === 'incoming' && (
                <>
                  <Button variant="outline" className="flex-1" onClick={reject}>
                    Decline
                  </Button>
                  <Button className="flex-1" onClick={accept}>
                    Accept
                  </Button>
                </>
              )}

              {(phase === 'outgoing' || phase === 'connecting' || phase === 'trial') && (
                <Button variant="outline" className="w-full" onClick={hangUp}>
                  {phase === 'outgoing' ? 'Cancel' : 'Hang up'}
                </Button>
              )}

              {phase === 'consent' &&
                (role === 'caller' ? (
                  <>
                    <Button variant="outline" className="flex-1" onClick={hangUp}>
                      Hang up
                    </Button>
                    <Button className="flex-1" onClick={consent}>
                      Continue (paid)
                    </Button>
                  </>
                ) : (
                  <Button variant="outline" className="w-full" onClick={hangUp}>
                    Hang up
                  </Button>
                ))}

              {phase === 'active' && (
                <Button variant="outline" className="w-full" onClick={hangUp}>
                  Hang up
                </Button>
              )}

              {(phase === 'ended' || phase === 'error') && (
                <Button className="w-full" onClick={reset}>
                  Close
                </Button>
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function StatusLine({ phase, role, endReason }) {
  const text = {
    outgoing: 'Calling…',
    incoming: role === 'callee' ? 'Incoming call' : 'Ringing…',
    connecting: 'Connecting…',
    trial: 'Free trial — audio connected (demo)',
    consent: role === 'caller' ? 'Paid time needed' : 'Waiting for the caller to continue…',
    active: 'On a paid call — audio connected (demo)',
    ended:
      endReason === 'REJECTED'
        ? 'Call declined'
        : endReason === 'INSUFFICIENT_BALANCE'
          ? 'Call ended — balance ran out'
          : 'Call ended',
    error: 'Call problem',
  }[phase];
  return <div className="mt-0.5 text-sm text-ink opacity-60">{text}</div>;
}

// Display-only free-trial countdown. The caller tells the server once when it
// reaches zero; the server (not this timer) decides what the trial was worth.
function TrialTimer({ call, role }) {
  const total = call?.freeTrialSeconds ?? 0;
  const [left, setLeft] = useState(total);
  const expireTrial = useCallStore((s) => s.expireTrial);

  useEffect(() => {
    if (left <= 0) {
      if (role === 'caller') expireTrial();
      return undefined;
    }
    const t = setTimeout(() => setLeft((n) => n - 1), 1000);
    return () => clearTimeout(t);
  }, [left, role, expireTrial]);

  return <div className="text-3xl font-bold tabular-nums text-primary">{mmss(left)}</div>;
}

function Runway({ runway }) {
  const secondsUntilZero = runway?.secondsUntilZero;
  const billed = runway?.billedSeconds ?? 0;
  const low = secondsUntilZero != null && secondsUntilZero <= LOW_BALANCE_SECONDS;
  return (
    <div className="space-y-1">
      <div className="text-3xl font-bold tabular-nums text-ink">{mmss(billed)}</div>
      {secondsUntilZero == null ? (
        <div className="text-xs text-ink opacity-60">Billing…</div>
      ) : (
        <div className={`text-xs ${low ? 'font-semibold text-error' : 'text-ink opacity-60'}`}>
          {low
            ? `Low balance — about ${mmss(secondsUntilZero)} left`
            : `About ${mmss(secondsUntilZero)} of balance left`}
        </div>
      )}
    </div>
  );
}
