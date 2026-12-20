import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { prisma } from './prisma.js';
import { dbAvailable } from '../test-helpers/db.js';
import { analytics } from './adminAnalytics.js';

// Live tests for admin analytics. They assert the shape + types of the DB
// aggregates (exact global counts are non-deterministic alongside other suites),
// the day clamp, and that top-earner rows are capped. SKIP cleanly without a DB.

const PREFIX = 'analyticstest_';
const dbUp = await dbAvailable();
const skip = dbUp ? false : 'database unavailable';

let seq = 0;
async function mkUser() {
  seq += 1;
  return prisma.user.create({
    data: {
      email: `${PREFIX}${Date.now()}_${seq}@example.test`,
      dateOfBirth: new Date('1995-01-01'),
      displayName: `Analytics User ${seq}`,
      role: 'CUSTOMER',
      profile: { create: { languages: [], interests: [] } },
    },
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
    await prisma.giftTransaction.deleteMany({
      where: { OR: [{ senderId: { in: ids } }, { recipientId: { in: ids } }] },
    });
    await prisma.ledgerEntry.deleteMany({ where: { userId: { in: ids } } });
    await prisma.user.deleteMany({ where: { id: { in: ids } } });
  }
  await prisma.$disconnect();
});

test('analytics clamps the window to 1..90 days', { skip }, async () => {
  assert.equal((await analytics({ days: 1000 })).days, 90);
  assert.equal((await analytics({})).days, 30); // default
  assert.equal((await analytics({ days: 1 })).days, 1);
});

test('analytics returns well-typed DB aggregates', { skip }, async () => {
  // Seed a little real data so every branch runs against rows.
  const sender = await mkUser();
  const recipient = await mkUser();
  await prisma.giftTransaction.create({
    data: {
      senderId: sender.id,
      recipientId: recipient.id,
      giftCode: 'rose',
      giftName: 'Rose',
      priceMinor: 1000n,
      hostEarningMinor: 700n,
      commissionPercent: 30,
    },
  });
  await prisma.ledgerEntry.create({
    data: {
      userId: recipient.id,
      bucket: 'EARNINGS',
      type: 'GIFT_RECEIVED',
      amountMinor: 700n,
      balanceAfterMinor: 700n,
    },
  });

  const a = await analytics({ days: 30 });

  assert.ok(Array.isArray(a.signupsByDay));
  for (const row of a.signupsByDay) assert.equal(typeof row.count, 'number');
  assert.ok(Array.isArray(a.revenueByDay));
  for (const row of a.revenueByDay) assert.equal(typeof row.grossMinor, 'number');

  assert.equal(typeof a.giftStats.count, 'number');
  assert.equal(typeof a.giftStats.grossMinor, 'number');
  assert.ok(a.giftStats.count >= 1); // our seeded gift at least

  assert.equal(typeof a.callStats.total, 'number');
  assert.equal(typeof a.callStats.settled, 'number');
  assert.equal(typeof a.callStats.avgBilledSeconds, 'number');

  assert.ok(Array.isArray(a.topHosts));
  assert.ok(a.topHosts.length <= 5);
  for (const h of a.topHosts) {
    assert.equal(typeof h.userId, 'string');
    assert.equal(typeof h.displayName, 'string');
    assert.equal(typeof h.earnedMinor, 'number');
  }
});
