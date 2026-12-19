import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { prisma } from './prisma.js';
import { dbAvailable } from '../test-helpers/db.js';
import * as payouts from './payouts.js';

// Live money-correctness tests for the withdrawal (payout) engine. They reserve
// real funds against a throwaway host's EARNINGS and assert the ledger + wallet
// stay exact and never go negative. SKIP cleanly when the DB is unreachable.

const PREFIX = 'payouttest_';
const MIN = 50000; // wallet.minWithdrawalMinor default (₹500.00)
const dbUp = await dbAvailable();
const skip = dbUp ? false : 'database unavailable';

let seq = 0;
async function mkHost(earningsMinor) {
  seq += 1;
  return prisma.user.create({
    data: {
      email: `${PREFIX}${Date.now()}_${seq}@example.test`,
      dateOfBirth: new Date('1995-01-01'),
      displayName: `Payout Host ${seq}`,
      role: 'HOST',
      profile: { create: { languages: [], interests: [] } },
      wallet: { create: { earningsMinor: BigInt(earningsMinor) } },
    },
  });
}

let adminId = null;
async function getAdminId() {
  if (!adminId) {
    seq += 1;
    const admin = await prisma.user.create({
      data: {
        email: `${PREFIX}admin_${Date.now()}_${seq}@example.test`,
        dateOfBirth: new Date('1990-01-01'),
        displayName: 'Payout Admin',
        role: 'ADMIN',
        profile: { create: { languages: [], interests: [] } },
      },
    });
    adminId = admin.id;
  }
  return adminId;
}

const earningsOf = async (userId) =>
  Number((await prisma.wallet.findUnique({ where: { userId } })).earningsMinor);

async function expectThrows(fn, code) {
  await assert.rejects(fn, (err) => {
    assert.equal(err.code, code, `expected code ${code}, got ${err.code}`);
    return true;
  });
}

after(async () => {
  if (!dbUp) return;
  const users = await prisma.user.findMany({
    where: { email: { startsWith: PREFIX } },
    select: { id: true },
  });
  const ids = users.map((u) => u.id);
  if (ids.length) {
    await prisma.withdrawal.deleteMany({ where: { hostId: { in: ids } } });
    await prisma.ledgerEntry.deleteMany({ where: { userId: { in: ids } } });
    await prisma.user.deleteMany({ where: { id: { in: ids } } });
  }
  await prisma.$disconnect();
});

test('a below-minimum request is rejected and moves no money', { skip }, async () => {
  const host = await mkHost(MIN * 2);
  await expectThrows(() => payouts.requestWithdrawal(host.id, MIN - 1), 'BELOW_MINIMUM');
  assert.equal(await earningsOf(host.id), MIN * 2); // untouched
});

test('a request above the available balance is rejected', { skip }, async () => {
  const host = await mkHost(MIN);
  await expectThrows(() => payouts.requestWithdrawal(host.id, MIN + 1), 'INSUFFICIENT_EARNINGS');
  assert.equal(await earningsOf(host.id), MIN);
});

test('a valid request reserves the funds exactly (one PAYOUT debit)', { skip }, async () => {
  const host = await mkHost(MIN * 3);
  const w = await payouts.requestWithdrawal(host.id, MIN, 'upi: test');
  assert.equal(w.status, 'PENDING');
  assert.equal(w.amountMinor, MIN);
  assert.equal(await earningsOf(host.id), MIN * 2); // reserved

  const entries = await prisma.ledgerEntry.findMany({
    where: { refType: 'withdrawal', refId: w.id },
  });
  assert.equal(entries.length, 1);
  assert.equal(entries[0].type, 'PAYOUT');
  assert.equal(Number(entries[0].amountMinor), -MIN);
  assert.equal(Number(entries[0].balanceAfterMinor), MIN * 2);
});

test('approving a withdrawal pays it without moving more money', { skip }, async () => {
  const host = await mkHost(MIN * 2);
  const w = await payouts.requestWithdrawal(host.id, MIN);
  const after = await earningsOf(host.id);
  const paid = await payouts.decideWithdrawal(w.id, await getAdminId(), { approve: true });
  assert.equal(paid.status, 'PAID');
  assert.ok(paid.payoutRef);
  assert.equal(await earningsOf(host.id), after); // unchanged — money was reserved at request
});

test('rejecting a withdrawal refunds the reserved amount; re-deciding is 409', { skip }, async () => {
  const host = await mkHost(MIN * 2);
  const w = await payouts.requestWithdrawal(host.id, MIN);
  assert.equal(await earningsOf(host.id), MIN); // reserved
  const rejected = await payouts.decideWithdrawal(w.id, await getAdminId(), { approve: false, note: 'bad details' });
  assert.equal(rejected.status, 'REJECTED');
  assert.equal(await earningsOf(host.id), MIN * 2); // refunded

  // Exactly one refund entry, and the balance never went negative.
  const refunds = await prisma.ledgerEntry.findMany({
    where: { refType: 'withdrawal', refId: w.id, type: 'ADJUSTMENT' },
  });
  assert.equal(refunds.length, 1);
  assert.equal(Number(refunds[0].amountMinor), MIN);

  const admin = await getAdminId();
  await expectThrows(() => payouts.decideWithdrawal(w.id, admin, { approve: true }), 'ALREADY_DECIDED');
});

test('earnings cannot be over-withdrawn across sequential requests', { skip }, async () => {
  const host = await mkHost(MIN * 2);
  await payouts.requestWithdrawal(host.id, MIN); // reserves half
  await payouts.requestWithdrawal(host.id, MIN); // reserves the rest → 0
  assert.equal(await earningsOf(host.id), 0);
  await expectThrows(() => payouts.requestWithdrawal(host.id, MIN), 'INSUFFICIENT_EARNINGS');
});

test('earnings summary reports available, lifetime, paid-out and pending', { skip }, async () => {
  const host = await mkHost(MIN * 3);
  const w1 = await payouts.requestWithdrawal(host.id, MIN);
  await payouts.decideWithdrawal(w1.id, await getAdminId(), { approve: true }); // paid
  await payouts.requestWithdrawal(host.id, MIN); // still pending

  const s = await payouts.getEarningsSummary(host.id);
  assert.equal(s.availableMinor, MIN); // 3*MIN - MIN(paid) - MIN(pending reserved)
  assert.equal(s.paidOutMinor, MIN);
  assert.equal(s.pending.count, 1);
  assert.equal(s.pending.amountMinor, MIN);
});
