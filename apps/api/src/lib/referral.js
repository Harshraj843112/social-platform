import { randomBytes } from 'node:crypto';
import { prisma } from './prisma.js';
import { httpError } from '../middleware/error.js';
import { applyDelta, LEDGER_BUCKETS, LEDGER_TYPES } from '@social-platform/shared';
import { getSetting } from './settings.js';
import { logger } from './logger.js';

// Referral programme. Every user has a shareable invite code; when a new user
// signs up with someone's code, BOTH get a one-time PROMO-coin bonus (amounts
// come from settings, never hardcoded). The credit is a real ledger write:
//  - both wallets are locked FOR UPDATE in a stable order (no deadlock),
//  - each credit is idempotency-keyed on the Referral id, so it can never
//    double-credit, and `applyReferral` is best-effort — a bad / self / already-
//    used code never blocks the signup, it simply awards no bonus.

// Unambiguous alphabet (no 0/O/1/I) for codes people may type by hand.
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const CODE_LENGTH = 8;

function generateCode() {
  const bytes = randomBytes(CODE_LENGTH);
  let code = '';
  for (let i = 0; i < CODE_LENGTH; i += 1) {
    code += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  }
  return code;
}

/** Normalise a user-supplied code (trim + uppercase); '' for anything unusable. */
export function normalizeCode(raw) {
  return typeof raw === 'string' ? raw.trim().toUpperCase() : '';
}

/**
 * The user's own invite code, minting and persisting one on first use. Retries a
 * few times on the (astronomically unlikely) unique-collision before giving up.
 */
export async function getOrCreateReferralCode(userId) {
  const existing = await prisma.user.findUnique({
    where: { id: userId },
    select: { referralCode: true },
  });
  if (!existing) throw httpError(404, 'USER_NOT_FOUND', 'User not found.');
  if (existing.referralCode) return existing.referralCode;

  for (let attempt = 0; attempt < 5; attempt += 1) {
    const code = generateCode();
    try {
      const updated = await prisma.user.update({
        where: { id: userId },
        data: { referralCode: code },
        select: { referralCode: true },
      });
      return updated.referralCode;
    } catch (err) {
      // P2002 = unique violation: another row already has this code. Try again.
      if (err?.code === 'P2002') continue;
      throw err;
    }
  }
  throw httpError(500, 'REFERRAL_CODE_FAILED', 'Could not generate a referral code. Please retry.');
}

/** A user's referral stats for the share screen. */
export async function getReferralSummary(userId) {
  const code = await getOrCreateReferralCode(userId);
  const [count, agg] = await Promise.all([
    prisma.referral.count({ where: { referrerId: userId } }),
    prisma.referral.aggregate({
      where: { referrerId: userId },
      _sum: { referrerBonusMinor: true },
    }),
  ]);
  return {
    code,
    totalReferrals: count,
    totalEarnedMinor: Number(agg._sum.referrerBonusMinor ?? 0n),
  };
}

/**
 * Apply a referral for a brand-new user. Best-effort: returns
 * { applied: false, reason } for any non-fatal case (no code, unknown code,
 * self-referral, already referred) instead of throwing, so signup never fails
 * because of a referral. On success both wallets are credited PROMO coins in one
 * transaction and a Referral row records the (snapshotted) bonuses.
 */
export async function applyReferral({ code, referredUserId }) {
  const normalized = normalizeCode(code);
  if (!normalized) return { applied: false, reason: 'NO_CODE' };

  const referrer = await prisma.user.findUnique({
    where: { referralCode: normalized },
    select: { id: true, status: true },
  });
  if (!referrer || referrer.status !== 'ACTIVE') return { applied: false, reason: 'INVALID_CODE' };
  if (referrer.id === referredUserId) return { applied: false, reason: 'SELF' };

  // referredUserId is unique on Referral, so a user can be referred only once.
  const already = await prisma.referral.findUnique({ where: { referredUserId } });
  if (already) return { applied: false, reason: 'ALREADY_REFERRED' };

  const referrerBonusMinor = Number(await getSetting('referral.referrerBonusMinor')) || 0;
  const referredBonusMinor = Number(await getSetting('referral.referredBonusMinor')) || 0;

  const result = await prisma.$transaction(async (tx) => {
    // Lock both wallets in a stable order so concurrent referrals never deadlock.
    const [lockA, lockB] = [referrer.id, referredUserId].sort();
    await tx.$queryRaw`SELECT id FROM "Wallet" WHERE "userId" = ${lockA} FOR UPDATE`;
    await tx.$queryRaw`SELECT id FROM "Wallet" WHERE "userId" = ${lockB} FOR UPDATE`;

    // Guard against a concurrent duplicate that committed between the check above
    // and acquiring the lock (referredUserId is unique, so create would throw).
    const raced = await tx.referral.findUnique({ where: { referredUserId } });
    if (raced) return { applied: false, reason: 'ALREADY_REFERRED' };

    const referral = await tx.referral.create({
      data: {
        referrerId: referrer.id,
        referredUserId,
        referrerBonusMinor: BigInt(referrerBonusMinor),
        referredBonusMinor: BigInt(referredBonusMinor),
      },
    });

    await creditPromo(tx, referrer.id, referrerBonusMinor, referral.id, 'referrer', 'Referral reward');
    await creditPromo(tx, referredUserId, referredBonusMinor, referral.id, 'referred', 'Welcome bonus');

    return { applied: true, referralId: referral.id, referrerBonusMinor, referredBonusMinor };
  });

  return result;
}

/** Credit `amount` PROMO coins to a wallet inside an open transaction, idempotently. */
async function creditPromo(tx, userId, amount, referralId, role, note) {
  if (amount <= 0) return;
  const wallet = await tx.wallet.findUnique({ where: { userId } });
  if (!wallet) throw httpError(404, 'WALLET_NOT_FOUND', 'Wallet not found.');
  const newPromo = applyDelta(Number(wallet.promoMinor), amount);
  await tx.ledgerEntry.create({
    data: {
      userId,
      bucket: LEDGER_BUCKETS.PROMO,
      type: LEDGER_TYPES.PROMO_CREDIT,
      amountMinor: BigInt(amount),
      balanceAfterMinor: BigInt(newPromo),
      currency: wallet.currency,
      idempotencyKey: `referral:${referralId}:${role}`,
      refType: 'referral',
      refId: referralId,
      note,
    },
  });
  await tx.wallet.update({ where: { userId }, data: { promoMinor: BigInt(newPromo) } });
}

// Fire-and-forget wrapper for the signup path: applies a referral but never lets
// a referral problem surface as a signup failure (it is a bonus, not a gate).
export async function safeApplyReferral(args) {
  try {
    return await applyReferral(args);
  } catch (err) {
    logger.error({ err }, 'applyReferral failed (signup continues without bonus)');
    return { applied: false, reason: 'ERROR' };
  }
}
