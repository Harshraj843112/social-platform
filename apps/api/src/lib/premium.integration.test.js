import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { prisma } from './prisma.js';
import { dbAvailable } from '../test-helpers/db.js';
import { getPremiumStatus, purchasePremium } from './premium.js';

// Live money tests for premium (mock billing with coins). They prove: a purchase
// debits PURCHASED coins and activates premium; a replayed idempotency key never
// double-charges; a second purchase extends the expiry; and an unaffordable
// purchase is refused with the balance untouched. SKIP cleanly without a DB.

const PREFIX = 'premiumtest_';
const dbUp = await dbAvailable();
const skip = dbUp ? false : 'database unavailable';

let seq = 0;
async function mkUser(purchasedMinor = 0) {
  seq += 1;
  const user = await prisma.user.create({
    data: {
      email: `${PREFIX}${Date.now()}_${seq}@example.test`,
      dateOfBirth: new Date('1995-01-01'),
      displayName: `Premium User ${seq}`,
      role: 'CUSTOMER',
      profile: { create: { languages: [], interests: [] } },
      wallet: { create: { purchasedMinor: BigInt(purchasedMinor) } },
    },
  });
  return user;
}

async function purchasedOf(userId) {
  const w = await prisma.wallet.findUnique({ where: { userId } });
  return Number(w.purchasedMinor);
}

after(async () => {
  if (!dbUp) return;
  const users = await prisma.user.findMany({
    where: { email: { startsWith: PREFIX } },
    select: { id: true },
  });
  const ids = users.map((u) => u.id);
  if (ids.length) {
    await prisma.premiumPurchase.deleteMany({ where: { userId: { in: ids } } });
    await prisma.ledgerEntry.deleteMany({ where: { userId: { in: ids } } });
    await prisma.wallet.deleteMany({ where: { userId: { in: ids } } });
    await prisma.user.deleteMany({ where: { id: { in: ids } } });
  }
  await prisma.$disconnect();
});

test('a new user is not premium', { skip }, async () => {
  const user = await mkUser();
  const status = await getPremiumStatus(user.id);
  assert.equal(status.active, false);
  assert.equal(status.premiumUntil, null);
  assert.ok(status.priceMinor > 0);
  assert.ok(status.days > 0);
});

test('buying premium debits coins and activates it', { skip }, async () => {
  const { priceMinor } = await getPremiumStatus((await mkUser()).id); // read the plan price
  const user = await mkUser(priceMinor * 3); // fund 3x the price
  const before = await purchasedOf(user.id);

  const status = await purchasePremium({ userId: user.id, idempotencyKey: `prem-${user.id}-1` });
  assert.equal(status.active, true);
  assert.ok(new Date(status.premiumUntil).getTime() > Date.now());
  assert.equal(await purchasedOf(user.id), before - priceMinor);
});

test('a replayed idempotency key never charges twice', { skip }, async () => {
  const { priceMinor } = await getPremiumStatus((await mkUser()).id);
  const user = await mkUser(priceMinor * 3);
  const key = `prem-${user.id}-dup`;

  const first = await purchasePremium({ userId: user.id, idempotencyKey: key });
  const afterFirst = await purchasedOf(user.id);

  const second = await purchasePremium({ userId: user.id, idempotencyKey: key });
  assert.equal(await purchasedOf(user.id), afterFirst); // no second charge
  assert.equal(
    new Date(second.premiumUntil).getTime(),
    new Date(first.premiumUntil).getTime(), // expiry unchanged on replay
  );
});

test('a second purchase extends the expiry by another period', { skip }, async () => {
  const { priceMinor, days } = await getPremiumStatus((await mkUser()).id);
  const user = await mkUser(priceMinor * 3);

  const first = await purchasePremium({ userId: user.id, idempotencyKey: `ext-${user.id}-1` });
  const second = await purchasePremium({ userId: user.id, idempotencyKey: `ext-${user.id}-2` });

  const delta =
    new Date(second.premiumUntil).getTime() - new Date(first.premiumUntil).getTime();
  // Extended from the existing expiry by ~days (allow a few seconds of clock slack).
  const expected = days * 24 * 60 * 60 * 1000;
  assert.ok(Math.abs(delta - expected) < 5000, `expected ~${expected}ms extension, got ${delta}`);
});

test('an unaffordable purchase is refused and nothing is charged', { skip }, async () => {
  const user = await mkUser(0); // no coins
  await assert.rejects(
    () => purchasePremium({ userId: user.id, idempotencyKey: `broke-${user.id}` }),
    (err) => err.code === 'INSUFFICIENT_BALANCE',
  );
  assert.equal(await purchasedOf(user.id), 0);
  const status = await getPremiumStatus(user.id);
  assert.equal(status.active, false);
});

test('an unaffordable purchase leaves no ledger entry and no purchase row', { skip }, async () => {
  const { priceMinor } = await getPremiumStatus((await mkUser()).id);
  const user = await mkUser(priceMinor - 1); // one coin short
  await assert.rejects(
    () => purchasePremium({ userId: user.id, idempotencyKey: `short-${user.id}` }),
    (err) => err.code === 'INSUFFICIENT_BALANCE',
  );
  // The whole thing is one transaction, so a refusal must roll back completely.
  assert.equal(await purchasedOf(user.id), priceMinor - 1); // balance untouched
  assert.equal(await prisma.premiumPurchase.count({ where: { userId: user.id } }), 0);
  assert.equal(await prisma.ledgerEntry.count({ where: { userId: user.id } }), 0);
});

test('a replayed key yields exactly one purchase row and one ledger debit', { skip }, async () => {
  const { priceMinor } = await getPremiumStatus((await mkUser()).id);
  const user = await mkUser(priceMinor * 3);
  const key = `once-${user.id}`;

  await purchasePremium({ userId: user.id, idempotencyKey: key });
  await purchasePremium({ userId: user.id, idempotencyKey: key }); // replay

  assert.equal(await purchasedOf(user.id), priceMinor * 3 - priceMinor); // charged once
  assert.equal(await prisma.premiumPurchase.count({ where: { userId: user.id } }), 1);
  assert.equal(await prisma.ledgerEntry.count({ where: { idempotencyKey: key } }), 1);
});
