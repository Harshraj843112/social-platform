// Presence rules — PURE functions (no DB, no I/O, no ambient clock beyond a
// caller-supplied `now`). Used by discovery's onlineOnly filter and, later, chat
// presence. "Last seen" is whatever timestamp the API layer records; this module
// only interprets it. A timestamp may be a Date, epoch-ms Number, or ISO string;
// anything missing or unparseable is treated as OFFLINE and never throws.

/** Presence states, coarsest-to-finest. */
export const PRESENCE_STATES = Object.freeze({
  ONLINE: 'ONLINE',
  AWAY: 'AWAY',
  OFFLINE: 'OFFLINE',
});

/** Seen within this many seconds ⇒ ONLINE. */
export const DEFAULT_ONLINE_WINDOW_SECONDS = 120;
/** Seen within this many seconds (but past the online window) ⇒ AWAY. */
export const DEFAULT_AWAY_WINDOW_SECONDS = 600;

/** Normalize a Date | epoch-ms Number | ISO string to epoch ms, or NaN if unusable. */
function toEpochMs(value) {
  if (value == null) return NaN;
  if (value instanceof Date) return value.getTime();
  if (typeof value === 'number') return Number.isFinite(value) ? value : NaN;
  if (typeof value === 'string') return Date.parse(value); // NaN when unparseable
  return NaN;
}

/** Elapsed ms from lastSeen to now, or NaN if either side is unusable. */
function elapsedMs(lastSeenAt, now) {
  const seen = toEpochMs(lastSeenAt);
  const ref = toEpochMs(now);
  if (!Number.isFinite(seen) || !Number.isFinite(ref)) return NaN;
  return ref - seen;
}

/**
 * True if the user was seen within `windowSeconds`. A future timestamp (clock
 * skew) counts as online. Missing/invalid input ⇒ false. Never throws.
 */
export function isOnline(
  lastSeenAt,
  now = new Date(),
  windowSeconds = DEFAULT_ONLINE_WINDOW_SECONDS,
) {
  const elapsed = elapsedMs(lastSeenAt, now);
  if (!Number.isFinite(elapsed)) return false;
  return elapsed <= windowSeconds * 1000; // negative (future) ⇒ online
}

/**
 * Classify presence: ONLINE within the online window, AWAY within the away
 * window, otherwise OFFLINE. Missing/invalid input ⇒ OFFLINE. Never throws.
 */
export function presenceStatus(
  lastSeenAt,
  now = new Date(),
  { onlineSeconds = DEFAULT_ONLINE_WINDOW_SECONDS, awaySeconds = DEFAULT_AWAY_WINDOW_SECONDS } = {},
) {
  const elapsed = elapsedMs(lastSeenAt, now);
  if (!Number.isFinite(elapsed)) return PRESENCE_STATES.OFFLINE;
  if (elapsed <= onlineSeconds * 1000) return PRESENCE_STATES.ONLINE;
  if (elapsed <= awaySeconds * 1000) return PRESENCE_STATES.AWAY;
  return PRESENCE_STATES.OFFLINE;
}

/**
 * A short human label: 'Active now' (under a minute, or online window if larger
 * is passed via isOnline elsewhere), then 'Active Nm/Nh/Nd ago', or 'Offline'
 * for missing/invalid input. Pure integer math — no i18n dependency.
 */
export function lastSeenLabel(lastSeenAt, now = new Date()) {
  const elapsed = elapsedMs(lastSeenAt, now);
  if (!Number.isFinite(elapsed)) return 'Offline';
  if (elapsed < 60 * 1000) return 'Active now'; // includes future/skew
  const minutes = Math.floor(elapsed / (60 * 1000));
  if (minutes < 60) return `Active ${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `Active ${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `Active ${days}d ago`;
}
