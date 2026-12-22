import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { prisma } from './prisma.js';
import { dbAvailable } from '../test-helpers/db.js';
import {
  getOrCreateReferralCode,
  getReferralSummary,
  applyReferral,
  safeApplyReferral,
} from './referral.js';

// Live money tests for the referral programme. They prove: a code is minted once
// and is stable; a valid referral credits BOTH wallets PROMO coins and records a
// Referral row; and the operation is safe against self-referral, unknown codes,
// and double-application (no second credit). SKIP cleanly without a DB.

const PREFIX = 'referraltest_';
const dbUp = await dbAvailable();
const skip = dbUp ? false : 'database unavailable';

let seq = 0;
async function mkUser() {
  seq += 1;
  return prisma.user.create({
    data: {
      email: `${PREFIX}${Date.now()}_${seq}@example.test`,
      dateOfBirth: new Date('1995-01-01'),
      displayName: `Referral User ${seq}`,
      role: 'CUSTOMER',
      profile: { create: { languages: [], interests: [] } },
      wallet: { create: {} },
    },
  });
}

async function promoOf(userId) {
  const w = await prisma.wallet.findUnique({ where: { userId } });
  return Number(w.promoMinor);
}

after(async () => {
  if (!dbUp) return;
  const users = await prisma.user.findMany({
    where: { email: { startsWith: PREFIX } },
    select: { id: true },
  });
  const ids = users.map((u) => u.id);
  if (ids.length) {
    await prisma.referral.deleteMany({
      where: { OR: [{ referrerId: { in: ids } }, { referredUserId: { in: ids } }] },
    });
    await prisma.ledgerEntry.deleteMany({ where: { userId: { in: ids } } });
    await prisma.wallet.deleteMany({ where: { userId: { in: ids } } });
    await prisma.user.deleteMany({ where: { id: { in: ids } } });
  }
  await prisma.$disconnect();
});

test('referral code is minted once and stays stable', { skip }, async () => {
  const user = await mkUser();
  const code1 = await getOrCreateReferralCode(user.id);
  assert.equal(typeof code1, 'string');
  assert.ok(code1.length >= 6);
  const code2 = await getOrCreateReferralCode(user.id);
  assert.equal(code2, code1); // stable, not regenerated
});

test('a valid referral credits both wallets and records it', { skip }, async () => {
  const referrer = await mkUser();
  const referred = await mkUser();
  const code = await getOrCreateReferralCode(referrer.id);

  const before = { referrer: await promoOf(referrer.id), referred: await promoOf(referred.id) };
  const res = await applyReferral({ code, referredUserId: referred.id });

  assert.equal(res.applied, true);
  assert.ok(res.referrerBonusMinor > 0);
  assert.ok(res.referredBonusMinor > 0);

  assert.equal(await promoOf(referrer.id), before.referrer + res.referrerBonusMinor);
  assert.equal(await promoOf(referred.id), before.referred + res.referredBonusMinor);

  const summary = await getReferralSummary(referrer.id);
  assert.equal(summary.totalReferrals, 1);
  assert.equal(summary.totalEarnedMinor, res.referrerBonusMinor);
});

test('a user cannot be referred twice (no double credit)', { skip }, async () => {
  const referrer = await mkUser();
  const referred = await mkUser();
  const code = await getOrCreateReferralCode(referrer.id);

  const first = await applyReferral({ code, referredUserId: referred.id });
  assert.equal(first.applied, true);
  const promoAfterFirst = await promoOf(referred.id);

  const second = await applyReferral({ code, referredUserId: referred.id });
  assert.equal(second.applied, false);
  assert.equal(second.reason, 'ALREADY_REFERRED');
  assert.equal(await promoOf(referred.id), promoAfterFirst); // unchanged
});

test('two concurrent applies of the same code credit the referrer exactly once', { skip }, async () => {
  const referrer = await mkUser();
  const referred = await mkUser();
  const code = await getOrCreateReferralCode(referrer.id);

  const before = { referrer: await promoOf(referrer.id), referred: await promoOf(referred.id) };

  // Race two applies for the SAME (code, referredUser). The FOR UPDATE lock
  // serialises them; the loser must see the committed row (ALREADY_REFERRED) or
  // fail safely — never a second credit.
  const [r1, r2] = await Promise.all([
    safeApplyReferral({ code, referredUserId: referred.id }),
    safeApplyReferral({ code, referredUserId: referred.id }),
  ]);

  const applied = [r1, r2].filter((r) => r.applied);
  assert.equal(applied.length, 1, 'exactly one apply should win the race');

  const rows = await prisma.referral.count({ where: { referredUserId: referred.id } });
  assert.equal(rows, 1, 'exactly one Referral row');

  const winner = applied[0];
  // Each wallet credited by exactly ONE bonus, not two.
  assert.equal(await promoOf(referrer.id), before.referrer + winner.referrerBonusMinor);
  assert.equal(await promoOf(referred.id), before.referred + winner.referredBonusMinor);

  // Exactly one PROMO credit landed for each side (no duplicate ledger write).
  const referrerCredits = await prisma.ledgerEntry.count({
    where: { userId: referrer.id, refType: 'referral' },
  });
  assert.equal(referrerCredits, 1);
});

test('self-referral and unknown codes award nothing', { skip }, async () => {
  const user = await mkUser();
  const code = await getOrCreateReferralCode(user.id);

  const self = await applyReferral({ code, referredUserId: user.id });
  assert.equal(self.applied, false);
  assert.equal(self.reason, 'SELF');

  const unknown = await applyReferral({ code: 'NOSUCHCODE', referredUserId: user.id });
  assert.equal(unknown.applied, false);
  assert.equal(unknown.reason, 'INVALID_CODE');

  const blank = await applyReferral({ code: '', referredUserId: user.id });
  assert.equal(blank.applied, false);
  assert.equal(blank.reason, 'NO_CODE');
});
