import {
  CALL_STATES,
  assertTransition,
  billableSecondsFromSegments,
  runway,
  priceForSeconds,
  splitEarning,
  buildIdempotencyKey,
  applyDelta,
  LEDGER_TYPES,
  LEDGER_BUCKETS,
  HOST_RATE_BOUNDS,
} from '@social-platform/shared';
import { prisma } from './prisma.js';
import { httpError } from '../middleware/error.js';
import { getSettings } from './settings.js';

// ===========================================================================
// Phase 4 — paid-call billing engine (server-authoritative).
//
// Correctness invariants (each proven by the money tests):
//  - Billing accrues ONLY in PAID_ACTIVE segments. The free trial and every
//    unconnected / ringing / rejected interval are never charged.
//  - A call is charged on CUMULATIVE billable seconds: each charge is
//    priceForSeconds(totalBillableSeconds) − alreadyCharged, so rounding never
//    drifts the way summing many per-tick charges would.
//  - A balance can never go negative (applyDelta); when the caller can no longer
//    afford the next second, the call is billed to exactly the affordable second
//    and ended.
//  - Every money write is idempotent (unique LedgerEntry.idempotencyKey) and runs
//    inside one transaction with a FOR UPDATE lock on the wallet, so a retry or a
//    concurrent tick never double-charges and never loses an update.
//  - The host is credited their commission-split share EXACTLY ONCE, at SETTLED.
//  - Pricing / commission / trial are snapshotted on the Call, so an admin change
//    never alters a call already in progress.
// ===========================================================================

const S = CALL_STATES;

/** assertTransition, but an illegal move surfaces as a clean 409 for the API. */
function guard(from, to) {
  try {
    return assertTransition(from, to);
  } catch (error) {
    const err = httpError(409, 'ILLEGAL_CALL_TRANSITION', error.message);
    err.cause = error;
    throw err;
  }
}

async function loadCall(callId, tx = prisma) {
  const call = await tx.call.findUnique({ where: { id: callId } });
  if (!call) throw httpError(404, 'CALL_NOT_FOUND', 'Call not found.');
  return call;
}

/**
 * Snapshot the live pricing/commission/trial rules for a new call. If the callee
 * (the host being called) has set their own per-minute rate for this call type,
 * and it is within the allowed bounds, that overrides the platform default. The
 * snapshot is stored on the Call, so a later change to the host's rate or the
 * platform default never alters an in-flight or past call.
 */
async function callSnapshot(type, calleeId) {
  const s = await getSettings();
  const defaultPrice =
    type === 'VIDEO'
      ? Number(s['calling.videoPricePerMinuteMinor'])
      : Number(s['calling.audioPricePerMinuteMinor']);

  let pricePerMinuteMinor = defaultPrice;
  if (calleeId) {
    const profile = await prisma.profile.findUnique({
      where: { userId: calleeId },
      select: { audioRatePerMinuteMinor: true, videoRatePerMinuteMinor: true },
    });
    const hostRate =
      type === 'VIDEO' ? profile?.videoRatePerMinuteMinor : profile?.audioRatePerMinuteMinor;
    // Re-check the bounds here too (defence in depth) — never trust a stored value blindly.
    if (
      hostRate != null &&
      hostRate >= HOST_RATE_BOUNDS.minMinor &&
      hostRate <= HOST_RATE_BOUNDS.maxMinor
    ) {
      pricePerMinuteMinor = hostRate;
    }
  }

  return {
    pricePerMinuteMinor,
    commissionPercent: Number(s['commission.platformPercent']),
    freeTrialSeconds: Number(s['calling.freeTrialSeconds']),
  };
}

async function openSegment(tx, callId, state) {
  await tx.callSegment.create({ data: { callId, state } });
}

async function closeOpenSegments(tx, callId, now) {
  await tx.callSegment.updateMany({
    where: { callId, endedAt: null },
    data: { endedAt: now },
  });
}

/** Cumulative billable (PAID_ACTIVE) seconds so far, counting an open paid segment up to `now`. */
async function billableSecondsNow(tx, callId, now) {
  const segs = await tx.callSegment.findMany({
    where: { callId },
    select: { state: true, startedAt: true, endedAt: true },
  });
  const nowMs = now.getTime();
  const mapped = segs.map((seg) => ({
    state: seg.state,
    startedAt: seg.startedAt.getTime(),
    endedAt: (seg.endedAt ?? new Date(nowMs)).getTime(),
  }));
  return billableSecondsFromSegments(mapped);
}

/**
 * The largest cumulative second count in [billedSeconds, cap] the caller can
 * still pay for, given `available` balance (so priceForSeconds(s) − chargedMinor
 * ≤ available). Never un-bills already-charged seconds.
 */
function affordableCumulativeSeconds(price, billedSeconds, chargedMinor, available, cap) {
  if (price <= 0) return cap; // free call
  if (cap <= billedSeconds) return billedSeconds;
  // Start just past an upper estimate, then step down to the exact affordable second.
  let seconds = Math.min(cap, billedSeconds + Math.floor((available * 60) / price) + 1);
  while (seconds > billedSeconds && priceForSeconds(seconds, price) - chargedMinor > available) {
    seconds -= 1;
  }
  return seconds;
}

/**
 * Charge the caller for all billable seconds accrued up to `now`, bounded by what
 * they can afford. Updates the call's running totals. Returns the updated call,
 * whether the balance was exhausted (billable time exceeded affordable time), and
 * how much was charged this call. Must run inside a transaction.
 */
async function chargeWithinTx(tx, call, now) {
  const price = Number(call.pricePerMinuteMinor);
  const elapsed = await billableSecondsNow(tx, call.id, now);

  await tx.$queryRaw`SELECT id FROM "Wallet" WHERE "userId" = ${call.callerId} FOR UPDATE`;
  const wallet = await tx.wallet.findUnique({ where: { userId: call.callerId } });
  if (!wallet) throw httpError(404, 'WALLET_NOT_FOUND', 'Caller wallet not found.');

  const purchased = Number(wallet.purchasedMinor);
  const chargedMinor = Number(call.chargedMinor);
  const billedSeconds = call.billedSeconds;

  const affordable = affordableCumulativeSeconds(price, billedSeconds, chargedMinor, purchased, elapsed);
  const totalDue = priceForSeconds(affordable, price);
  const delta = totalDue - chargedMinor;

  let charged = 0;
  if (delta > 0) {
    const key = buildIdempotencyKey('call', call.id, `charge:${totalDue}`);
    const existing = await tx.ledgerEntry.findUnique({ where: { idempotencyKey: key } });
    if (!existing) {
      const newBalance = applyDelta(purchased, -delta); // throws if it would go negative
      await tx.ledgerEntry.create({
        data: {
          userId: call.callerId,
          bucket: LEDGER_BUCKETS.PURCHASED,
          type: LEDGER_TYPES.CALL_CHARGE,
          amountMinor: BigInt(-delta),
          balanceAfterMinor: BigInt(newBalance),
          currency: call.currency,
          idempotencyKey: key,
          refType: 'call',
          refId: call.id,
          note: `Paid call (${affordable}s)`,
        },
      });
      await tx.wallet.update({
        where: { userId: call.callerId },
        data: { purchasedMinor: BigInt(newBalance) },
      });
      charged = delta;
    }
  }

  const updated = await tx.call.update({
    where: { id: call.id },
    data: { billedSeconds: affordable, chargedMinor: BigInt(totalDue) },
  });
  return { call: updated, exhausted: affordable < elapsed, charged };
}

/**
 * Credit the host their commission-split share of everything the caller paid, then
 * move the call to SETTLED. Idempotent: a second settle is a no-op, and the host
 * credit carries a unique key so it lands at most once.
 */
async function settleWithinTx(tx, call) {
  if (call.status === S.SETTLED) return call;
  guard(call.status, S.SETTLED);

  const chargedTotal = Number(call.chargedMinor);
  if (chargedTotal > 0) {
    const { hostMinor } = splitEarning(chargedTotal, Number(call.commissionPercent));
    if (hostMinor > 0) {
      await tx.$queryRaw`SELECT id FROM "Wallet" WHERE "userId" = ${call.calleeId} FOR UPDATE`;
      const hostWallet = await tx.wallet.findUnique({ where: { userId: call.calleeId } });
      if (hostWallet) {
        const key = buildIdempotencyKey('call', call.id, 'host-earning');
        const existing = await tx.ledgerEntry.findUnique({ where: { idempotencyKey: key } });
        if (!existing) {
          const newEarnings = applyDelta(Number(hostWallet.earningsMinor), hostMinor);
          await tx.ledgerEntry.create({
            data: {
              userId: call.calleeId,
              bucket: LEDGER_BUCKETS.EARNINGS,
              type: LEDGER_TYPES.CALL_EARNING,
              amountMinor: BigInt(hostMinor),
              balanceAfterMinor: BigInt(newEarnings),
              currency: call.currency,
              idempotencyKey: key,
              refType: 'call',
              refId: call.id,
              note: 'Host earning (paid call)',
            },
          });
          await tx.wallet.update({
            where: { userId: call.calleeId },
            data: { earningsMinor: BigInt(newEarnings) },
          });
        }
      }
    }
  }
  return tx.call.update({ where: { id: call.id }, data: { status: S.SETTLED } });
}

/** Close open segments, move an in-progress call to ENDED, and settle it. */
async function finalizeWithinTx(tx, call, reason, now) {
  await closeOpenSegments(tx, call.id, now);
  guard(call.status, S.ENDED);
  const ended = await tx.call.update({
    where: { id: call.id },
    data: { status: S.ENDED, endedAt: now, endReason: reason },
  });
  return settleWithinTx(tx, ended);
}

// --------------------------------------------------------------------------
// Public operations
// --------------------------------------------------------------------------

/** Create a call (CREATED). Caller pays, callee earns. Snapshots pricing. */
export async function initiateCall({ callerId, calleeId, type = 'AUDIO' }) {
  if (callerId === calleeId) throw httpError(400, 'INVALID_CALL', 'You cannot call yourself.');
  if (type !== 'AUDIO' && type !== 'VIDEO') {
    throw httpError(400, 'INVALID_CALL_TYPE', 'Unknown call type.');
  }
  const callee = await prisma.user.findUnique({
    where: { id: calleeId },
    select: { status: true },
  });
  if (!callee || callee.status !== 'ACTIVE') {
    throw httpError(404, 'USER_NOT_FOUND', 'That user is not available.');
  }
  const blocked = await prisma.block.findFirst({
    where: {
      OR: [
        { blockerId: callerId, blockedId: calleeId },
        { blockerId: calleeId, blockedId: callerId },
      ],
    },
    select: { id: true },
  });
  if (blocked) throw httpError(403, 'BLOCKED', 'You cannot call this user.');

  const snap = await callSnapshot(type, calleeId);
  const call = await prisma.call.create({
    data: {
      callerId,
      calleeId,
      type,
      status: S.CREATED,
      pricePerMinuteMinor: BigInt(snap.pricePerMinuteMinor),
      commissionPercent: snap.commissionPercent,
      freeTrialSeconds: snap.freeTrialSeconds,
    },
  });
  return prisma.call.update({
    where: { id: call.id },
    data: { livekitRoom: `call_${call.id}` },
  });
}

/** A simple state move (ring/accept). Terminal outcomes (reject/cancel/…) settle. */
async function move(callId, to, { endReason, terminal = false } = {}) {
  return prisma.$transaction(async (tx) => {
    const call = await loadCall(callId, tx);
    if (call.status === to) return call; // idempotent
    guard(call.status, to);
    const data = { status: to };
    if (terminal) {
      data.endedAt = new Date();
      if (endReason) data.endReason = endReason;
    }
    const updated = await tx.call.update({ where: { id: callId }, data });
    return terminal ? settleWithinTx(tx, updated) : updated;
  });
}

export const ringCall = (callId) => move(callId, S.RINGING);
export const acceptCall = (callId) => move(callId, S.ACCEPTED);
export const rejectCall = (callId) => move(callId, S.REJECTED, { endReason: 'REJECTED', terminal: true });
export const cancelCall = (callId) => move(callId, S.CANCELLED, { endReason: 'CANCELLED', terminal: true });
export const failCall = (callId) => move(callId, S.FAILED, { endReason: 'FAILED', terminal: true });
export const timeoutCall = (callId) => move(callId, S.TIMEOUT, { endReason: 'TIMEOUT', terminal: true });

/** Media connected: ACCEPTED → CONNECTING → CONNECTED → FREE_TRIAL (trial segment opens). */
export async function connectCall(callId) {
  const now = new Date();
  return prisma.$transaction(async (tx) => {
    const call = await loadCall(callId, tx);
    guard(call.status, S.CONNECTING);
    await tx.call.update({ where: { id: callId }, data: { status: S.CONNECTING } });
    await tx.call.update({
      where: { id: callId },
      data: { status: S.CONNECTED, connectedAt: now },
    });
    // Always enter FREE_TRIAL (a 0s trial is expired immediately by expireTrial).
    await openSegment(tx, callId, S.FREE_TRIAL);
    return tx.call.update({ where: { id: callId }, data: { status: S.FREE_TRIAL } });
  });
}

/** Free trial ended: FREE_TRIAL → AWAITING_PAID_CONSENT (trial segment closes, unbilled). */
export async function expireTrial(callId) {
  const now = new Date();
  return prisma.$transaction(async (tx) => {
    const call = await loadCall(callId, tx);
    guard(call.status, S.AWAITING_PAID_CONSENT);
    await closeOpenSegments(tx, callId, now);
    return tx.call.update({
      where: { id: callId },
      data: { status: S.AWAITING_PAID_CONSENT },
    });
  });
}

/**
 * Caller agrees to paid billing: AWAITING_PAID_CONSENT → PAID_ACTIVE (paid segment
 * opens). If the caller cannot afford even one second, the call ends instead.
 */
export async function consentPaid(callId) {
  const now = new Date();
  return prisma.$transaction(async (tx) => {
    const call = await loadCall(callId, tx);
    guard(call.status, S.PAID_ACTIVE);

    const wallet = await tx.wallet.findUnique({ where: { userId: call.callerId } });
    if (!wallet) throw httpError(404, 'WALLET_NOT_FOUND', 'Caller wallet not found.');
    const { secondsUntilZero } = runway({
      balanceMinor: Number(wallet.purchasedMinor),
      pricePerMinuteMinor: Number(call.pricePerMinuteMinor),
    });
    if (secondsUntilZero < 1) {
      return finalizeWithinTx(tx, call, 'INSUFFICIENT_BALANCE', now);
    }

    await openSegment(tx, callId, S.PAID_ACTIVE);
    return tx.call.update({
      where: { id: callId },
      data: { status: S.PAID_ACTIVE, consentAt: now },
    });
  });
}

/**
 * A billing heartbeat: charge for paid time accrued so far. If the balance is
 * exhausted, the call is billed to the last affordable second and ended. Returns
 * the live status, how much was charged, whether it ended, and the remaining
 * runway (seconds until the balance hits zero).
 */
export async function chargeTick(callId, now = new Date()) {
  return prisma.$transaction(async (tx) => {
    const call = await loadCall(callId, tx);
    if (call.status !== S.PAID_ACTIVE) {
      return { status: call.status, charged: 0, ended: false, secondsUntilZero: 0 };
    }
    const { call: updatedCall, exhausted, charged: amount } = await chargeWithinTx(tx, call, now);
    if (exhausted) {
      const settled = await finalizeWithinTx(tx, updatedCall, 'INSUFFICIENT_BALANCE', now);
      return {
        status: settled.status,
        charged: amount,
        ended: true,
        billedSeconds: settled.billedSeconds,
        secondsUntilZero: 0,
      };
    }
    const wallet = await tx.wallet.findUnique({ where: { userId: call.callerId } });
    const { secondsUntilZero } = runway({
      balanceMinor: Number(wallet.purchasedMinor),
      pricePerMinuteMinor: Number(call.pricePerMinuteMinor),
    });
    return {
      status: S.PAID_ACTIVE,
      charged: amount,
      ended: false,
      billedSeconds: updatedCall.billedSeconds,
      secondsUntilZero,
    };
  });
}

/** End a connected/paid call: charge any outstanding paid time, then settle. */
export async function endCall(callId, reason = 'ENDED_BY_USER') {
  const now = new Date();
  return prisma.$transaction(async (tx) => {
    const call = await loadCall(callId, tx);
    let current = call;
    if (call.status === S.PAID_ACTIVE) {
      ({ call: current } = await chargeWithinTx(tx, call, now));
    }
    return finalizeWithinTx(tx, current, reason, now);
  });
}

/** Read a call, authorized to its caller or callee only (IDOR-safe). */
export async function getCall(callId, viewerId) {
  const call = await loadCall(callId);
  if (call.callerId !== viewerId && call.calleeId !== viewerId) {
    throw httpError(404, 'CALL_NOT_FOUND', 'Call not found.');
  }
  return call;
}

const peerSelect = { select: { id: true, displayName: true, profile: { select: { avatarUrl: true } } } };

/**
 * The signed-in user's call history (as caller or callee), newest first, keyset
 * paginated. IDOR-safe: the WHERE restricts rows to calls this user took part in.
 * Each row carries only the OTHER party's public fields and the money figure that
 * belongs to the viewer — the caller sees what they PAID, the host what they
 * EARNED (never the counterpart's amount).
 */
export async function listCallHistory(userId, { cursor, limit } = {}) {
  const take = Math.min(Math.max(Math.trunc(Number(limit)) || 20, 1), 50);
  const rows = await prisma.call.findMany({
    where: { OR: [{ callerId: userId }, { calleeId: userId }] },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: take + 1,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    select: {
      id: true,
      type: true,
      status: true,
      billedSeconds: true,
      chargedMinor: true,
      commissionPercent: true,
      callerId: true,
      createdAt: true,
      endedAt: true,
      endReason: true,
      caller: peerSelect,
      callee: peerSelect,
    },
  });

  const hasMore = rows.length > take;
  const page = hasMore ? rows.slice(0, take) : rows;
  const calls = page.map((row) => {
    const isCaller = row.callerId === userId;
    const other = isCaller ? row.callee : row.caller;
    const charged = Number(row.chargedMinor);
    const amountMinor = isCaller
      ? charged // what the caller paid
      : splitEarning(charged, Number(row.commissionPercent)).hostMinor; // what the host earned
    return {
      id: row.id,
      type: row.type,
      status: row.status,
      billedSeconds: row.billedSeconds,
      direction: isCaller ? 'paid' : 'earned',
      amountMinor,
      createdAt: row.createdAt,
      endedAt: row.endedAt,
      endReason: row.endReason,
      peer: { id: other.id, displayName: other.displayName, avatarUrl: other.profile?.avatarUrl ?? null },
    };
  });
  return { calls, nextCursor: hasMore ? page[page.length - 1].id : null };
}
