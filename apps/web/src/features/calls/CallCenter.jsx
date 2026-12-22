import { useEffect, useRef, useState } from 'react';
import { Avatar, Button, Card, CardContent } from '@social-platform/ui';
import { DEFAULT_SETTINGS } from '@social-platform/shared';
import { useAuth } from '../../stores/auth.js';
import { ensureSocket } from '../../lib/socket.js';
import { useCallStore } from './callStore.js';
import { startMedia, stopMedia, setMicEnabled, setCameraEnabled } from './webrtc.js';

// Mounted once inside the authed app. It owns the shared socket, routes call
// lifecycle events into the call store, and renders the full-screen call overlay.
// The server is authoritative for billing; the trial countdown here is display
// only and simply tells the server (once) when the free trial has elapsed.
//
// Media is real WebRTC (see webrtc.js): we start the mic/camera and the peer
// connection once the call is connected, and release everything when it ends.

// DEFAULT_SETTINGS is a flat map of dotted keys → { value } (mirrors AppSetting).
const LOW_BALANCE_SECONDS = DEFAULT_SETTINGS['calling.lowBalanceWarningSeconds'].value;

// Phases where both sides are connected and media should be flowing.
const CONNECTED_PHASES = new Set(['trial', 'consent', 'active']);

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
  const isVideo = call?.type === 'VIDEO';

  const [remoteStream, setRemoteStream] = useState(null);
  const [localStream, setLocalStream] = useState(null);
  const [micOn, setMicOn] = useState(true);
  const [camOn, setCamOn] = useState(true);
  const [mediaError, setMediaError] = useState(null);
  const startedRef = useRef(false);

  const remoteAudioRef = useRef(null);
  const remoteVideoRef = useRef(null);
  const localVideoRef = useRef(null);

  // Start media once the call is connected; stop it when the call ends. Release
  // the camera/mic on unmount too, so hanging up always turns the camera light off.
  useEffect(() => {
    let cancelled = false;
    if (CONNECTED_PHASES.has(phase) && !startedRef.current && call?.id && peer?.id) {
      startedRef.current = true;
      const socket = ensureSocket();
      startMedia({
        callId: call.id,
        peerId: peer.id,
        role,
        type: call?.type ?? 'AUDIO',
        socket,
        onRemoteStream: (s) => !cancelled && setRemoteStream(s),
        onError: (msg) => !cancelled && setMediaError(msg),
      }).then((res) => {
        if (!cancelled && res?.localStream) setLocalStream(res.localStream);
      });
    }
    return () => {
      cancelled = true;
    };
  }, [phase, call?.id, peer?.id, role, call?.type]);

  // Tear down media when the call is over, and whenever the overlay unmounts.
  useEffect(() => {
    if ((phase === 'ended' || phase === 'error') && startedRef.current) {
      stopMedia();
      startedRef.current = false;
      setRemoteStream(null);
      setLocalStream(null);
    }
  }, [phase]);

  useEffect(() => () => stopMedia(), []);

  // Bind the media streams to their elements.
  useEffect(() => {
    if (remoteAudioRef.current) remoteAudioRef.current.srcObject = remoteStream;
    if (remoteVideoRef.current) remoteVideoRef.current.srcObject = remoteStream;
  }, [remoteStream, isVideo, phase]);

  useEffect(() => {
    if (localVideoRef.current) localVideoRef.current.srcObject = localStream;
  }, [localStream, isVideo, phase]);

  const connected = CONNECTED_PHASES.has(phase);

  function toggleMic() {
    const next = setMicEnabled(!micOn);
    if (next != null) setMicOn(next);
  }
  function toggleCam() {
    const next = setCameraEnabled(!camOn);
    if (next != null) setCamOn(next);
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/60 p-0 sm:items-center sm:p-4">
      <div role="dialog" aria-modal="true" aria-label="Call" className="w-full max-w-sm">
        <Card>
          <CardContent className="flex flex-col items-center gap-4 p-6 text-center">
            {/* Remote audio always plays (hidden); video calls also show the frames. */}
            <audio ref={remoteAudioRef} autoPlay className="hidden" />

            {isVideo && connected ? (
              <div className="relative w-full overflow-hidden rounded-xl bg-ink/90" style={{ aspectRatio: '3 / 4' }}>
                <video
                  ref={remoteVideoRef}
                  autoPlay
                  playsInline
                  className="h-full w-full object-cover"
                  aria-label={`${name}'s video`}
                />
                <video
                  ref={localVideoRef}
                  autoPlay
                  playsInline
                  muted
                  className="absolute bottom-2 right-2 h-24 w-20 rounded-lg border border-white/30 object-cover"
                  aria-label="Your video"
                />
                <div className="absolute left-2 top-2 rounded bg-ink/60 px-2 py-0.5 text-xs font-medium text-white">
                  {name}
                </div>
              </div>
            ) : (
              <Avatar src={peer?.avatarUrl} name={name} size={88} />
            )}

            <div>
              <div className="text-lg font-semibold text-ink">{name}</div>
              <StatusLine phase={phase} role={role} endReason={endReason} isVideo={isVideo} />
            </div>

            {phase === 'trial' && <TrialTimer call={call} role={role} />}

            {phase === 'active' && <Runway runway={runway} />}

            {phase === 'consent' && role === 'caller' && (
              <p className="text-sm text-ink opacity-80">
                Free trial over. Continue at <b>{rupeesPerMin(call?.pricePerMinuteMinor)}</b>,
                charged by the second. You can hang up any time.
              </p>
            )}

            {mediaError && connected && (
              <p role="alert" className="rounded-lg bg-error/10 px-3 py-2 text-xs text-error">
                {mediaError}
              </p>
            )}

            {phase === 'error' && (
              <p role="alert" className="rounded-lg bg-error/10 px-3 py-2 text-sm text-error">
                {errorMessage || 'Something went wrong with the call.'}
              </p>
            )}

            {/* Mic / camera controls while connected. */}
            {connected && (
              <div className="flex w-full justify-center gap-2">
                <Button
                  variant="outline"
                  className="flex-1"
                  onClick={toggleMic}
                  aria-pressed={!micOn}
                >
                  {micOn ? 'Mute' : 'Unmute'}
                </Button>
                {isVideo && (
                  <Button
                    variant="outline"
                    className="flex-1"
                    onClick={toggleCam}
                    aria-pressed={!camOn}
                  >
                    {camOn ? 'Camera off' : 'Camera on'}
                  </Button>
                )}
              </div>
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

function StatusLine({ phase, role, endReason, isVideo }) {
  const medium = isVideo ? 'video' : 'audio';
  const text = {
    outgoing: 'Calling…',
    incoming: role === 'callee' ? 'Incoming call' : 'Ringing…',
    connecting: 'Connecting…',
    trial: `Free trial — ${medium} connected`,
    consent: role === 'caller' ? 'Paid time needed' : 'Waiting for the caller to continue…',
    active: `On a paid call — ${medium} connected`,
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
