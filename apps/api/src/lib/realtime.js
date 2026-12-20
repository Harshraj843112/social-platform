import { logger } from './logger.js';
import { prisma } from './prisma.js';
import { chargeTick } from './calls.js';

// Realtime signalling + the server-driven billing clock. Kept out of lib/calls.js
// so the money engine stays pure/DB-only; the socket server registers its io
// instance here and the call controller calls these helpers after state changes.
//
// IMPORTANT: billing is driven by a SERVER interval, never by a client timer — a
// client could pause or lie. The loop calls the (idempotent, tested) chargeTick
// every few seconds and ends the call when the balance is exhausted.

let io = null;

export function setIo(instance) {
  io = instance;
}

/** Emit to every socket a user has open (their personal room). No-op without io. */
export function emitToUser(userId, event, payload) {
  if (!io || !userId) return;
  io.to(`user:${userId}`).emit(event, payload);
}

/** Emit to both participants of a call. */
export function emitToCall(call, event, payload) {
  emitToUser(call.callerId, event, payload);
  emitToUser(call.calleeId, event, payload);
}

// --- presence (who is online) ---
// An in-process count of open sockets per user (a user may have several tabs).
// lastSeenAt is touched in the DB on connect/disconnect and flushed in ONE bulk
// update every PRESENCE_FLUSH_MS while anyone is online, so discovery/profile can
// show a live "online" dot (shared presenceStatus uses the freshness window)
// without a write per heartbeat per socket.
const onlineCounts = new Map(); // userId -> open socket count
const PRESENCE_FLUSH_MS = 45000;
let presenceInterval = null;

function touchLastSeen(userIds) {
  if (!userIds.length) return;
  prisma.user
    .updateMany({ where: { id: { in: userIds } }, data: { lastSeenAt: new Date() } })
    .catch((err) => logger.error({ err }, 'presence: lastSeen touch failed'));
}

function ensurePresenceFlush() {
  if (presenceInterval) return;
  presenceInterval = setInterval(() => {
    const ids = [...onlineCounts.keys()];
    if (ids.length) {
      touchLastSeen(ids);
    } else {
      clearInterval(presenceInterval);
      presenceInterval = null;
    }
  }, PRESENCE_FLUSH_MS);
  presenceInterval.unref?.();
}

/** Record that a user opened a socket; marks them online immediately. */
export function markOnline(userId) {
  onlineCounts.set(userId, (onlineCounts.get(userId) ?? 0) + 1);
  touchLastSeen([userId]);
  ensurePresenceFlush();
}

/** Record that a user closed a socket; stamps a final lastSeen when their last tab goes. */
export function markOffline(userId) {
  const next = (onlineCounts.get(userId) ?? 0) - 1;
  if (next <= 0) {
    onlineCounts.delete(userId);
    touchLastSeen([userId]);
  } else {
    onlineCounts.set(userId, next);
  }
}

/** True if the user currently has at least one socket open on this server. */
export function isUserOnline(userId) {
  return onlineCounts.has(userId);
}

const BILLING_TICK_MS = 5000;
const loops = new Map(); // callId -> interval handle

/** Begin charging a PAID_ACTIVE call on the server clock; ends it when funds run out. */
export function startBillingLoop(call) {
  if (loops.has(call.id)) return;
  const handle = setInterval(async () => {
    try {
      const result = await chargeTick(call.id);
      emitToUser(call.callerId, 'call:billing', {
        callId: call.id,
        status: result.status,
        billedSeconds: result.billedSeconds,
        secondsUntilZero: result.secondsUntilZero,
      });
      if (result.ended || result.status === 'SETTLED') {
        emitToCall(call, 'call:ended', { callId: call.id, reason: 'INSUFFICIENT_BALANCE' });
        stopBillingLoop(call.id);
      }
    } catch (err) {
      logger.error({ err, callId: call.id }, 'billing loop tick failed; stopping loop');
      stopBillingLoop(call.id);
    }
  }, BILLING_TICK_MS);
  handle.unref?.(); // never keep the process alive for a billing timer
  loops.set(call.id, handle);
}

/** Stop a call's billing loop (on hang-up / settle). Idempotent. */
export function stopBillingLoop(callId) {
  const handle = loops.get(callId);
  if (handle) {
    clearInterval(handle);
    loops.delete(callId);
  }
}
