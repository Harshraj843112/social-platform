import { prisma } from './prisma.js';
import { httpError } from '../middleware/error.js';
import { applyDelta, LEDGER_BUCKETS, LEDGER_TYPES } from '@social-platform/shared';
import { getSetting } from './settings.js';

// Premium subscription — MOCK billing: it is paid for with the user's own coins
// (a real PURCHASED-bucket debit), never real money. Buying premium:
//  - locks the wallet FOR UPDATE and refuses if the balance is short (applyDelta
//    forbids going negative),
//  - writes one idempotency-keyed PREMIUM_PURCHASE ledger debit (a replayed key
//    never charges twice), a PremiumPurchase audit row, and extends the user's
//    entitlement from max(now, current expiry) by the configured days.
// Price and duration come from settings (admin-editable), never hardcoded here.

async function readPlan() {
  const [priceMinor, days] = await Promise.all([
    getSetting('premium.monthlyPriceMinor'),
    getSetting('premium.monthlyDays'),
  ]);
  return { priceMinor: Number(priceMinor) || 0, days: Number(days) || 0 };
}

function isActive(premiumUntil, now = new Date()) {
  return Boolean(premiumUntil) && new Date(premiumUntil).getTime() > now.getTime();
}

/** The user's premium entitlement plus the current plan price/duration. */
export async function getPremiumStatus(userId) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { premiumUntil: true },
  });
  if (!user) throw httpError(404, 'USER_NOT_FOUND', 'User not found.');
  const plan = await readPlan();
  return {
    active: isActive(user.premiumUntil),
    premiumUntil: user.premiumUntil,
    priceMinor: plan.priceMinor,
    days: plan.days,
  };
}

/**
 * Buy one premium period with coins. Idempotent on `idempotencyKey`. Returns the
 * updated premium status; throws 400 INSUFFICIENT_BALANCE if the user cannot
 * afford it.
 */
export async function purchasePremium({ userId, idempotencyKey }) {
  if (typeof idempotencyKey !== 'string' || idempotencyKey.length === 0) {
    throw httpError(400, 'IDEMPOTENCY_KEY_REQUIRED', 'An idempotency key is required.');
  }
  const { priceMinor, days } = await readPlan();
  if (priceMinor <= 0 || days <= 0) {
    throw httpError(409, 'PREMIUM_NOT_AVAILABLE', 'Premium is not available right now.');
  }

  return prisma.$transaction(async (tx) => {
    // Fast replay check — a known key needs no lock.
    const existing = await tx.ledgerEntry.findUnique({ where: { idempotencyKey } });
    if (existing) return statusFromUser(await tx.user.findUnique({ where: { id: userId } }), priceMinor, days);

    await tx.$queryRaw`SELECT id FROM "Wallet" WHERE "userId" = ${userId} FOR UPDATE`;

    // Re-check under the lock.
    const raced = await tx.ledgerEntry.findUnique({ where: { idempotencyKey } });
    if (raced) return statusFromUser(await tx.user.findUnique({ where: { id: userId } }), priceMinor, days);

    const wallet = await tx.wallet.findUnique({ where: { userId } });
    if (!wallet) throw httpError(404, 'WALLET_NOT_FOUND', 'Wallet not found.');
    const purchased = Number(wallet.purchasedMinor);
    if (priceMinor > purchased) {
      throw httpError(400, 'INSUFFICIENT_BALANCE', 'You do not have enough coins for premium.');
    }
    const newPurchased = applyDelta(purchased, -priceMinor);

    const user = await tx.user.findUnique({ where: { id: userId }, select: { premiumUntil: true } });
    const now = new Date();
    const base = isActive(user.premiumUntil, now) ? new Date(user.premiumUntil) : now;
    const expiresAt = new Date(base.getTime() + days * 24 * 60 * 60 * 1000);

    const purchase = await tx.premiumPurchase.create({
      data: { userId, priceMinor: BigInt(priceMinor), days, startedAt: now, expiresAt },
    });

    await tx.ledgerEntry.create({
      data: {
        userId,
        bucket: LEDGER_BUCKETS.PURCHASED,
        type: LEDGER_TYPES.PREMIUM_PURCHASE,
        amountMinor: BigInt(-priceMinor),
        balanceAfterMinor: BigInt(newPurchased),
        currency: wallet.currency,
        idempotencyKey,
        refType: 'premium',
        refId: purchase.id,
        note: `Premium — ${days} days (mock billing, coins spent)`,
      },
    });

    await tx.wallet.update({ where: { userId }, data: { purchasedMinor: BigInt(newPurchased) } });
    const updated = await tx.user.update({ where: { id: userId }, data: { premiumUntil: expiresAt } });

    return statusFromUser(updated, priceMinor, days);
  });
}

function statusFromUser(user, priceMinor, days) {
  return {
    active: isActive(user.premiumUntil),
    premiumUntil: user.premiumUntil,
    priceMinor,
    days,
  };
}
