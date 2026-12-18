import { prisma } from './prisma.js';
import { httpError } from '../middleware/error.js';
import {
  applyDelta,
  signedAmountFor,
  resolveBucket,
  validateRecharge,
  LEDGER_TYPES,
  DEFAULT_MIN_RECHARGE_MINOR,
} from '@social-platform/shared';

// Phase 2 wallet layer. The money math lives in @social-platform/shared (pure,
// tested); this file is only the DB boundary. The Prisma balance/amount columns
// are BigInt (minor units); the ledger core works in Numbers, so we convert at
// the edges — these integer paise sums are exact as Numbers.
//
// NOTE: recharge() is a MOCK/sandbox credit. There is deliberately NO real
// payment integration here — a real gateway + webhook confirmation comes later.

/** Shape a Wallet row into a Number-based summary (never leaks BigInt to JSON). */
function summaryFromWallet(wallet) {
  const purchasedMinor = Number(wallet.purchasedMinor);
  const promoMinor = Number(wallet.promoMinor);
  const earningsMinor = Number(wallet.earningsMinor);
  return {
    purchasedMinor,
    promoMinor,
    earningsMinor,
    totalMinor: purchasedMinor + promoMinor + earningsMinor,
    currency: wallet.currency,
  };
}

/** The authenticated user's balance summary. */
export async function getWalletSummary(userId) {
  const wallet = await prisma.wallet.findUnique({ where: { userId } });
  if (!wallet) throw httpError(404, 'WALLET_NOT_FOUND', 'Wallet not found.');
  return summaryFromWallet(wallet);
}

/**
 * Mock recharge: credit the PURCHASED bucket. Idempotent and free of lost
 * updates:
 *  - `idempotencyKey` is unique on LedgerEntry; the same key never credits twice.
 *  - the whole operation runs in one interactive transaction, and we take a
 *    `SELECT ... FOR UPDATE` row lock on the wallet so two concurrent recharges
 *    of the same wallet serialize (neither reads a stale balance), and the entry
 *    plus the updated balance are written together or not at all.
 */
export async function recharge({ userId, amountMinor, idempotencyKey }) {
  if (typeof idempotencyKey !== 'string' || idempotencyKey.length === 0) {
    throw httpError(400, 'IDEMPOTENCY_KEY_REQUIRED', 'An idempotency key is required.');
  }
  // Authoritative minimum/shape check lives in the shared rule; translate its
  // throw into a 400 (keeping the original as the cause).
  try {
    validateRecharge(amountMinor);
  } catch (validationError) {
    const err = httpError(
      400,
      'INVALID_RECHARGE_AMOUNT',
      `Recharge must be a positive integer of at least ${DEFAULT_MIN_RECHARGE_MINOR} minor units.`,
    );
    err.cause = validationError;
    throw err;
  }

  return prisma.$transaction(async (tx) => {
    // 1) Fast idempotency check — a clear replay needs no lock.
    const existing = await tx.ledgerEntry.findUnique({ where: { idempotencyKey } });
    if (existing) {
      return summaryFromWallet(await tx.wallet.findUnique({ where: { userId } }));
    }

    // 2) Lock the wallet row so concurrent recharges can't lose an update.
    await tx.$queryRaw`SELECT id FROM "Wallet" WHERE "userId" = ${userId} FOR UPDATE`;

    // 3) Re-check idempotency under the lock: a concurrent request with the same
    //    key may have committed between step 1 and acquiring the lock.
    const alreadyApplied = await tx.ledgerEntry.findUnique({ where: { idempotencyKey } });
    if (alreadyApplied) {
      return summaryFromWallet(await tx.wallet.findUnique({ where: { userId } }));
    }

    // 4) Read the locked wallet, compute the new balance with the shared core,
    //    then write the ledger entry and the updated balance together.
    const wallet = await tx.wallet.findUnique({ where: { userId } });
    if (!wallet) throw httpError(404, 'WALLET_NOT_FOUND', 'Wallet not found.');

    const delta = signedAmountFor(LEDGER_TYPES.RECHARGE, amountMinor); // +amountMinor
    const newBalanceMinor = applyDelta(Number(wallet.purchasedMinor), delta);

    await tx.ledgerEntry.create({
      data: {
        userId,
        bucket: resolveBucket(LEDGER_TYPES.RECHARGE), // PURCHASED
        type: LEDGER_TYPES.RECHARGE,
        amountMinor: BigInt(delta),
        balanceAfterMinor: BigInt(newBalanceMinor),
        currency: wallet.currency,
        idempotencyKey,
        refType: 'recharge',
        refId: idempotencyKey,
        note: 'Mock recharge (sandbox — no real payment processed)',
      },
    });

    const updated = await tx.wallet.update({
      where: { userId },
      data: { purchasedMinor: BigInt(newBalanceMinor) },
    });

    return summaryFromWallet(updated);
  });
}

/**
 * Newest-first, cursor-paginated transaction history for a user. The cursor is
 * the last entry's id; ordering is (createdAt desc, id desc) so it is stable even
 * when two entries share a timestamp. Returns up to `limit` entries (default 20,
 * max 100) and a `nextCursor` (null when there are no more).
 */
export async function listTransactions(userId, { cursor, limit } = {}) {
  const take = Math.min(Math.max(Math.trunc(Number(limit)) || 20, 1), 100);
  const rows = await prisma.ledgerEntry.findMany({
    where: { userId },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: take + 1, // one extra row tells us whether a next page exists
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
  });

  const hasMore = rows.length > take;
  const page = hasMore ? rows.slice(0, take) : rows;
  return {
    entries: page.map((entry) => ({
      id: entry.id,
      type: entry.type,
      bucket: entry.bucket,
      amountMinor: Number(entry.amountMinor),
      balanceAfterMinor: Number(entry.balanceAfterMinor),
      currency: entry.currency,
      refType: entry.refType,
      refId: entry.refId,
      note: entry.note,
      createdAt: entry.createdAt,
    })),
    nextCursor: hasMore ? page[page.length - 1].id : null,
  };
}
