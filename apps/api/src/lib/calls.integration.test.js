import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { priceForSeconds, splitEarning, CALL_STATES } from '@social-platform/shared';
import { prisma } from './prisma.js';
import { dbAvailable } from '../test-helpers/db.js';
import * as calls from './calls.js';

// Live money-correctness tests for the paid-call billing engine. They run against
// the real database when it is reachable, and SKIP cleanly when it is not (CI with
// no DB), so the suite never errors for lack of a database.
//
// Each test creates its own throwaway users (email prefix `calltest_`) and the
// `after` hook removes them (calls + segments + ledger + users) so repeated runs
// stay idempotent.

const PREFIX = 'calltest_';
const dbUp = await dbAvailable();
const skip = dbUp ? false : 'database unavailable';

let seq = 0;
async function mkUser(balanceMinor, role = 'CUSTOMER') {
  seq += 1;
  return prisma.user.create({
    data: {
      email: `${PREFIX}${Date.now()}_${seq}@example.test`,
      dateOfBirth: new Date('1995-01-01'),
      displayName: `Call Test ${seq}`,
      role,
      profile: { create: { languages: [], interests: [] } },
      wallet: { create: { purchasedMinor: BigInt(balanceMinor) } },
    },
  });
}

const walletOf = (userId) => prisma.wallet.findUnique({ where: { userId } });
const purchased = async (userId) => Number((await walletOf(userId)).purchasedMinor);
const earnings = async (userId) => Number((await walletOf(userId)).earningsMinor);

async function toPaidActive(callerId, calleeId) {
  let call = await calls.initiateCall({ callerId, calleeId, type: 'AUDIO' });
  call = await calls.ringCall(call.id);
  call = await calls.acceptCall(call.id);
  call = await calls.connectCall(call.id); // FREE_TRIAL
  call = await calls.expireTrial(call.id); // AWAITING_PAID_CONSENT
  call = await calls.consentPaid(call.id); // PAID_ACTIVE
  return call;
}

async function paidSegmentStartMs(callId) {
  const seg = await prisma.callSegment.findFirst({
    where: { callId, state: CALL_STATES.PAID_ACTIVE },
    orderBy: { startedAt: 'desc' },
  });
  return seg.startedAt.getTime();
}

after(async () => {
  try {
    const users = await prisma.user.findMany({
      where: { email: { startsWith: PREFIX } },
      select: { id: true },
    });
    const ids = users.map((u) => u.id);
    if (ids.length) {
      await prisma.call.deleteMany({
        where: { OR: [{ callerId: { in: ids } }, { calleeId: { in: ids } }] },
      }); // CallSegment cascades with Call
      await prisma.ledgerEntry.deleteMany({ where: { userId: { in: ids } } });
      await prisma.user.deleteMany({ where: { id: { in: ids } } });
    }
  } catch {
    // best-effort cleanup
  }
  await prisma.$disconnect();
});

test('happy path: only paid seconds billed; host gets the commission split', { skip }, async () => {
  const caller = await mkUser(100000); // ₹1000
  const host = await mkUser(0, 'HOST');

  const call = await toPaidActive(caller.id, host.id);
  const price = Number(call.pricePerMinuteMinor);
  const start = await paidSegmentStartMs(call.id);

  await calls.chargeTick(call.id, new Date(start + 60_000)); // 60s of paid time
  const settled = await calls.endCall(call.id, 'DONE');

  const due = priceForSeconds(60, price);
  const { hostMinor } = splitEarning(due, Number(call.commissionPercent));

  assert.equal(settled.status, CALL_STATES.SETTLED);
  assert.equal(settled.billedSeconds, 60);
  assert.equal(Number(settled.chargedMinor), due);
  assert.equal(await purchased(caller.id), 100000 - due); // free trial never billed
  assert.equal(await earnings(host.id), hostMinor);
});

test('insufficient balance at consent: call ends, nothing billed', { skip }, async () => {
  const caller = await mkUser(0);
  const host = await mkUser(0, 'HOST');

  let call = await calls.initiateCall({ callerId: caller.id, calleeId: host.id });
  call = await calls.ringCall(call.id);
  call = await calls.acceptCall(call.id);
  call = await calls.connectCall(call.id);
  call = await calls.expireTrial(call.id);
  call = await calls.consentPaid(call.id); // cannot afford → ends

  assert.equal(call.status, CALL_STATES.SETTLED);
  assert.equal(Number(call.chargedMinor), 0);
  assert.equal(await purchased(caller.id), 0);
  assert.equal(await earnings(host.id), 0);
  const paidSegments = await prisma.callSegment.count({
    where: { callId: call.id, state: CALL_STATES.PAID_ACTIVE },
  });
  assert.equal(paidSegments, 0); // paid billing never started
});

test('balance exhaustion mid-call: billed to the last affordable second, never negative', { skip }, async () => {
  const caller = await mkUser(100000);
  const host = await mkUser(0, 'HOST');
  const probe = await mkUser(0, 'HOST');
  // Discover the live price via a throwaway call, then fund exactly 30s of it.
  const priceCall = await calls.initiateCall({ callerId: caller.id, calleeId: probe.id });
  const price = Number(priceCall.pricePerMinuteMinor);
  const budget = priceForSeconds(30, price);
  await prisma.wallet.update({
    where: { userId: caller.id },
    data: { purchasedMinor: BigInt(budget) },
  });

  const call = await toPaidActive(caller.id, host.id);
  const start = await paidSegmentStartMs(call.id);
  const result = await calls.chargeTick(call.id, new Date(start + 600_000)); // 10 min of demand

  const fresh = await prisma.call.findUnique({ where: { id: call.id } });
  assert.equal(result.ended, true);
  assert.equal(fresh.status, CALL_STATES.SETTLED);
  assert.ok(fresh.billedSeconds < 600, 'must stop before the full demand');
  assert.equal(Number(fresh.chargedMinor), priceForSeconds(fresh.billedSeconds, price));
  const callerBal = await purchased(caller.id);
  assert.ok(callerBal >= 0, 'balance never goes negative');
  assert.equal(callerBal, budget - Number(fresh.chargedMinor));
  const { hostMinor } = splitEarning(Number(fresh.chargedMinor), Number(call.commissionPercent));
  assert.equal(await earnings(host.id), hostMinor);
});

test('rejected call: settled with no charge', { skip }, async () => {
  const caller = await mkUser(100000);
  const host = await mkUser(0, 'HOST');
  let call = await calls.initiateCall({ callerId: caller.id, calleeId: host.id });
  call = await calls.ringCall(call.id);
  call = await calls.rejectCall(call.id);

  assert.equal(call.status, CALL_STATES.SETTLED);
  assert.equal(Number(call.chargedMinor), 0);
  assert.equal(await purchased(caller.id), 100000);
  assert.equal(await earnings(host.id), 0);
});

test('idempotent charge tick: the same instant never double-charges', { skip }, async () => {
  const caller = await mkUser(100000);
  const host = await mkUser(0, 'HOST');
  const call = await toPaidActive(caller.id, host.id);
  const price = Number(call.pricePerMinuteMinor);
  const start = await paidSegmentStartMs(call.id);
  const at = new Date(start + 20_000);

  await calls.chargeTick(call.id, at);
  const afterFirst = await purchased(caller.id);
  await calls.chargeTick(call.id, at); // identical instant
  const afterSecond = await purchased(caller.id);

  assert.equal(afterFirst, 100000 - priceForSeconds(20, price));
  assert.equal(afterSecond, afterFirst); // no double charge
  const charges = await prisma.ledgerEntry.count({
    where: { refType: 'call', refId: call.id, type: 'CALL_CHARGE' },
  });
  assert.equal(charges, 1);
});

test('duplicate end is rejected and never double-credits the host', { skip }, async () => {
  const caller = await mkUser(100000);
  const host = await mkUser(0, 'HOST');
  const call = await toPaidActive(caller.id, host.id);
  const start = await paidSegmentStartMs(call.id);
  await calls.chargeTick(call.id, new Date(start + 30_000));
  await calls.endCall(call.id, 'DONE');

  const hostAfterFirst = await earnings(host.id);
  await assert.rejects(() => calls.endCall(call.id, 'DONE')); // SETTLED → ENDED is illegal
  assert.equal(await earnings(host.id), hostAfterFirst); // unchanged
  const earns = await prisma.ledgerEntry.count({
    where: { refType: 'call', refId: call.id, type: 'CALL_EARNING' },
  });
  assert.equal(earns, 1);
});

test('free-trial time is not billable', { skip }, async () => {
  const caller = await mkUser(100000);
  const host = await mkUser(0, 'HOST');
  let call = await calls.initiateCall({ callerId: caller.id, calleeId: host.id });
  call = await calls.ringCall(call.id);
  call = await calls.acceptCall(call.id);
  call = await calls.connectCall(call.id); // FREE_TRIAL
  // A tick during the trial charges nothing (status is not PAID_ACTIVE).
  const trialStart = (
    await prisma.callSegment.findFirst({
      where: { callId: call.id, state: CALL_STATES.FREE_TRIAL },
    })
  ).startedAt.getTime();
  const res = await calls.chargeTick(call.id, new Date(trialStart + 15_000));
  assert.equal(res.charged, 0);
  assert.equal(res.status, CALL_STATES.FREE_TRIAL);
  assert.equal(await purchased(caller.id), 100000);
});

// ---------------------------------------------------------------------------
// MASTER spec §7 — billing acceptance. Each expected amount is computed BY HAND
// here (independently of the engine's own functions), then asserted against the
// engine. Fixture price is fixed at ₹6.00/min = 600 paise/min = ₹0.10/paid-second
// so the arithmetic is exact.
// ---------------------------------------------------------------------------

// Observed rounding rule (documented, not assumed): the engine rounds paid time to
// the nearest whole second (billableSecondsFromSegments → Math.round(ms/1000)), so
// 14.999s bills as 15, 15.001s as 15, and 0.5s as 1. This is slightly generous vs
// flooring; it is the approved behaviour these cases lock in.
test('clock boundaries: paid seconds round to nearest, charged at ₹0.10/s', { skip }, async () => {
  const PRICE = 600; // paise per minute = ₹0.10 per second
  const cases = [
    [0, 0],
    [1000, 1],
    [14_999, 15],
    [15_000, 15],
    [15_001, 15],
    [16_000, 16],
    [20_000, 20],
    [59_000, 59],
    [60_000, 60],
    [61_000, 61],
  ];
  for (const [ms, expectedSeconds] of cases) {
    const caller = await mkUser(1_000_000); // amply funded so affordability never caps
    const host = await mkUser(0, 'HOST');
    const call = await toPaidActive(caller.id, host.id);
    await prisma.call.update({ where: { id: call.id }, data: { pricePerMinuteMinor: BigInt(PRICE) } });
    const start = await paidSegmentStartMs(call.id);

    await calls.chargeTick(call.id, new Date(start + ms));

    const fresh = await prisma.call.findUnique({ where: { id: call.id } });
    const expectedMinor = Math.round((PRICE * expectedSeconds) / 60); // computed independently
    assert.equal(fresh.billedSeconds, expectedSeconds, `${ms}ms → ${expectedSeconds}s`);
    assert.equal(Number(fresh.chargedMinor), expectedMinor, `${ms}ms → ${expectedMinor} paise`);
  }
});

test('exact fixture: 10 paid seconds debits ₹1.00, host +₹0.80, platform +₹0.20', { skip }, async () => {
  const caller = await mkUser(100_000); // ₹1000, so 10s is affordable
  const host = await mkUser(0, 'HOST');
  const call = await toPaidActive(caller.id, host.id);
  // ₹0.10/paid-second, 20% platform commission.
  await prisma.call.update({
    where: { id: call.id },
    data: { pricePerMinuteMinor: BigInt(600), commissionPercent: 20 },
  });
  const start = await paidSegmentStartMs(call.id);

  await calls.chargeTick(call.id, new Date(start + 10_000)); // exactly 10 paid seconds
  const settled = await calls.endCall(call.id, 'DONE');

  // Hand-computed, independent of the engine: 10s × ₹0.10 = ₹1.00 = 100 paise.
  // Platform keeps 20% = 20 paise; host receives the remaining 80 paise.
  assert.equal(settled.billedSeconds, 10);
  assert.equal(Number(settled.chargedMinor), 100);
  assert.equal(await purchased(caller.id), 100_000 - 100); // caller debited exactly ₹1.00
  assert.equal(await earnings(host.id), 80); // host +₹0.80 (platform keeps ₹0.20)
});

test('declined paid continuation: hanging up at the consent prompt debits ₹0.00', { skip }, async () => {
  const caller = await mkUser(100_000);
  const host = await mkUser(0, 'HOST');
  let call = await calls.initiateCall({ callerId: caller.id, calleeId: host.id });
  call = await calls.ringCall(call.id);
  call = await calls.acceptCall(call.id);
  call = await calls.connectCall(call.id); // FREE_TRIAL
  call = await calls.expireTrial(call.id); // AWAITING_PAID_CONSENT — paid time never started
  const ended = await calls.endCall(call.id, 'DECLINED_PAID'); // caller declines to continue

  assert.equal(ended.status, CALL_STATES.SETTLED);
  assert.equal(Number(ended.chargedMinor), 0); // nothing billed for a declined continuation
  assert.equal(await purchased(caller.id), 100_000); // caller's balance untouched
  assert.equal(await earnings(host.id), 0);
  const paidSegments = await prisma.callSegment.count({
    where: { callId: call.id, state: CALL_STATES.PAID_ACTIVE },
  });
  assert.equal(paidSegments, 0);
});

test("a host's own rate is snapshotted onto the call, with fallback and bounds guard", { skip }, async () => {
  const caller = await mkUser(100000);
  const host = await mkUser(0, 'HOST');
  const plainHost = await mkUser(0, 'HOST'); // no custom rate → platform default

  // Host sets a VIDEO rate within bounds; leaves AUDIO on the default.
  await prisma.profile.update({
    where: { userId: host.id },
    data: { videoRatePerMinuteMinor: 4000 },
  });

  const videoCall = await calls.initiateCall({ callerId: caller.id, calleeId: host.id, type: 'VIDEO' });
  assert.equal(Number(videoCall.pricePerMinuteMinor), 4000, 'video uses the host rate');

  // Default-audio call to the plain host captures the platform default for AUDIO.
  const defaultAudioCall = await calls.initiateCall({ callerId: caller.id, calleeId: plainHost.id, type: 'AUDIO' });
  const defaultAudio = Number(defaultAudioCall.pricePerMinuteMinor);

  // The rate-setting host has no AUDIO rate → same default.
  const hostAudioCall = await calls.initiateCall({ callerId: caller.id, calleeId: host.id, type: 'AUDIO' });
  assert.equal(Number(hostAudioCall.pricePerMinuteMinor), defaultAudio, 'audio falls back to the default');

  // Defence in depth: an out-of-bounds value stored directly is ignored at snapshot time.
  await prisma.profile.update({
    where: { userId: host.id },
    data: { audioRatePerMinuteMinor: 999999 }, // above HOST_RATE_BOUNDS.maxMinor
  });
  const guardedCall = await calls.initiateCall({ callerId: caller.id, calleeId: host.id, type: 'AUDIO' });
  assert.equal(Number(guardedCall.pricePerMinuteMinor), defaultAudio, 'an out-of-bounds rate is ignored');
});
