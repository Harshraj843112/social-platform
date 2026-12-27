import { useEffect, useRef, useState } from 'react';
import { Avatar } from '@social-platform/ui';
import { DEFAULT_SETTINGS } from '@social-platform/shared';
import { Mic, MicOff, Video, VideoOff, Phone, PhoneOff } from 'lucide-react';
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

/** A circular media/call control. */
function RoundBtn({ onClick, disabled, tone = 'neutral', icon: Icon, label }) {
  const tones = {
    neutral: 'bg-white/15 text-white hover:bg-white/25',
    danger: 'bg-error text-white hover:opacity-90',
    success: 'bg-success text-white hover:opacity-90',
  };
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      className={`grid h-14 w-14 place-items-center rounded-full transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-zinc-900 disabled:opacity-50 ${tones[tone]}`}
    >
      <Icon className="h-6 w-6" />
    </button>
  );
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
  const ringing = phase === 'outgoing' || phase === 'incoming' || phase === 'connecting';
  const fullVideo = isVideo && connected;

  function toggleMic() {
    const next = setMicEnabled(!micOn);
    if (next != null) setMicOn(next);
  }
  function toggleCam() {
    const next = setCameraEnabled(!camOn);
    if (next != null) setCamOn(next);
  }

  return (
    <div className="fixed inset-0 z-50 flex items-stretch justify-center bg-black/70 backdrop-blur-sm sm:items-center sm:p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Call"
        className="relative flex w-full max-w-sm flex-col overflow-hidden bg-gradient-to-b from-zinc-900 to-zinc-950 text-white shadow-float sm:max-h-[92vh] sm:rounded-3xl"
      >
        {/* Remote audio always plays (hidden); video calls also show the frames. */}
        <audio ref={remoteAudioRef} autoPlay className="hidden" />

        {fullVideo ? (
          <div className="relative flex-1 bg-black" style={{ minHeight: '60vh' }}>
            <video ref={remoteVideoRef} autoPlay playsInline className="h-full w-full object-cover" aria-label={`${name}'s video`} />
            <video
              ref={localVideoRef}
              autoPlay
              playsInline
              muted
              className="absolute bottom-4 right-4 h-32 w-24 rounded-xl border border-white/25 object-cover shadow-lg"
              aria-label="Your video"
            />
            <div className="pointer-events-none absolute inset-x-0 top-0 bg-gradient-to-b from-black/70 to-transparent p-4">
              <div className="text-lg font-semibold">{name}</div>
              <StatusLine phase={phase} role={role} endReason={endReason} isVideo={isVideo} />
              {phase === 'active' && <Runway runway={runway} compact />}
            </div>
          </div>
        ) : (
          <div className="flex flex-1 flex-col items-center justify-center gap-4 px-6 py-10 text-center">
            <div className="relative">
              <span
                className={`absolute -inset-2 rounded-full ${ringing ? 'animate-ping bg-primary/30' : 'bg-transparent'}`}
                aria-hidden="true"
              />
              <Avatar src={peer?.avatarUrl} name={name} size={112} className="ring-4 ring-white/10" />
            </div>
            <div>
              <div className="text-2xl font-semibold">{name}</div>
              <StatusLine phase={phase} role={role} endReason={endReason} isVideo={isVideo} />
            </div>

            {phase === 'trial' && <TrialTimer call={call} role={role} />}
            {phase === 'active' && <Runway runway={runway} />}

            {phase === 'consent' && role === 'caller' && (
              <p className="max-w-xs text-sm text-white/80">
                Free trial over. Continue at <b>{rupeesPerMin(call?.pricePerMinuteMinor)}</b>, charged by the second. You can hang up any time.
              </p>
            )}
            {mediaError && connected && (
              <p role="alert" className="rounded-lg bg-error/20 px-3 py-2 text-xs text-white">{mediaError}</p>
            )}
            {phase === 'error' && (
              <p role="alert" className="rounded-lg bg-error/20 px-3 py-2 text-sm text-white">
                {errorMessage || 'Something went wrong with the call.'}
              </p>
            )}
          </div>
        )}

        {/* Controls */}
        <div className={`${fullVideo ? 'absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent' : ''} px-6 pb-7 pt-4`}>
          {phase === 'consent' && role === 'caller' && (
            <button
              type="button"
              onClick={consent}
              className="mb-4 w-full rounded-xl bg-primary px-5 py-3 text-sm font-semibold text-white transition hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              Continue (paid)
            </button>
          )}

          <div className="flex items-center justify-center gap-4">
            {phase === 'incoming' && (
              <>
                <RoundBtn tone="danger" onClick={reject} icon={PhoneOff} label="Decline" />
                <RoundBtn tone="success" onClick={accept} icon={Phone} label="Accept" />
              </>
            )}

            {connected && (
              <>
                <RoundBtn onClick={toggleMic} icon={micOn ? Mic : MicOff} label={micOn ? 'Mute' : 'Unmute'} />
                {isVideo && <RoundBtn onClick={toggleCam} icon={camOn ? Video : VideoOff} label={camOn ? 'Camera off' : 'Camera on'} />}
                <RoundBtn tone="danger" onClick={hangUp} icon={PhoneOff} label="End call" />
              </>
            )}

            {(phase === 'outgoing' || phase === 'connecting') && (
              <RoundBtn tone="danger" onClick={hangUp} icon={PhoneOff} label={phase === 'outgoing' ? 'Cancel' : 'Hang up'} />
            )}

            {(phase === 'ended' || phase === 'error') && (
              <button
                type="button"
                onClick={reset}
                className="w-full rounded-xl border border-white/25 px-5 py-3 text-sm font-semibold text-white transition hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                Close
              </button>
            )}
          </div>
        </div>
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
  return <div className="mt-0.5 text-sm text-white/60">{text}</div>;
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

  return (
    <div>
      <div className="text-4xl font-bold tabular-nums text-white">{mmss(left)}</div>
      <div className="text-xs text-white/60">free trial left</div>
    </div>
  );
}

function Runway({ runway, compact = false }) {
  const secondsUntilZero = runway?.secondsUntilZero;
  const billed = runway?.billedSeconds ?? 0;
  const low = secondsUntilZero != null && secondsUntilZero <= LOW_BALANCE_SECONDS;
  return (
    <div className={compact ? 'mt-1' : 'space-y-1'}>
      <div className={`font-bold tabular-nums text-white ${compact ? 'text-xl' : 'text-4xl'}`}>{mmss(billed)}</div>
      {secondsUntilZero == null ? (
        <div className="text-xs text-white/60">Billing…</div>
      ) : (
        <div className={`text-xs ${low ? 'font-semibold text-error' : 'text-white/60'}`}>
          {low ? `Low balance — about ${mmss(secondsUntilZero)} left` : `About ${mmss(secondsUntilZero)} of balance left`}
        </div>
      )}
    </div>
  );
}
