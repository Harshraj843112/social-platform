import { logger } from './logger.js';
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
