import {
  applyDelta,
  buildIdempotencyKey,
  LEDGER_BUCKETS,
  LEDGER_TYPES,
} from '@social-platform/shared';
import { prisma } from './prisma.js';
import { httpError } from '../middleware/error.js';
import { getSettings } from './settings.js';

// Host earnings & withdrawals (payouts) — the money boundary. Same safety model
// as lib/calls.js:
//  - Funds are RESERVED at request time: the requested amount is debited from the
//    host's EARNINGS bucket immediately, so a host can never request more than is
//    available or double-spend a pending payout (applyDelta forbids going
//    negative).
//  - Every money write is idempotent (unique LedgerEntry.idempotencyKey) and runs
//    inside one transaction with a FOR UPDATE lock on the wallet.
//  - A rejection REFUNDS the reserved amount with a compensating ADJUSTMENT entry
//    (the ledger is append-only — money is never un-written, only offset).
//  - A paid withdrawal moves no new money (it was debited at request); it just
//    records the payout reference.

/** Serialise a Withdrawal's BigInt amount so res.json never throws. */
function toJson(w) {
  return { ...w, amountMinor: Number(w.amountMinor) };
}

function pageSize(limit, fallback = 20, max = 50) {
  return Math.min(Math.max(Math.trunc(Number(limit)) || fallback, 1), max);
}

/**
 * Request a withdrawal of `amountMinor` (minor units) from the host's earnings.
 * Validates the minimum and available balance, reserves the funds (PAYOUT debit)
 * and creates a PENDING withdrawal — all in one transaction. Returns the
 * withdrawal.
 */
export async function requestWithdrawal(hostId, amountMinor, note) {
  const amount = Math.trunc(Number(amountMinor));
  if (!Number.isInteger(amount) || amount <= 0) {
    throw httpError(400, 'INVALID_AMOUNT', 'The withdrawal amount must be a positive integer.');
  }
  const settings = await getSettings();
  const minMinor = Number(settings['wallet.minWithdrawalMinor']);
  if (amount < minMinor) {
    throw httpError(
      400,
      'BELOW_MINIMUM',
      `The minimum withdrawal is ${minMinor} (minor units).`,
    );
  }

  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "Wallet" WHERE "userId" = ${hostId} FOR UPDATE`;
    const wallet = await tx.wallet.findUnique({ where: { userId: hostId } });
    const available = wallet ? Number(wallet.earningsMinor) : 0;
    if (amount > available) {
      throw httpError(400, 'INSUFFICIENT_EARNINGS', 'You do not have that much to withdraw.');
    }

    const withdrawal = await tx.withdrawal.create({
      data: {
        hostId,
        amountMinor: BigInt(amount),
        currency: wallet?.currency ?? 'INR',
        note: note ?? null,
      },
    });

    const newBalance = applyDelta(available, -amount); // throws if it would go negative
    await tx.ledgerEntry.create({
      data: {
        userId: hostId,
        bucket: LEDGER_BUCKETS.EARNINGS,
        type: LEDGER_TYPES.PAYOUT,
        amountMinor: BigInt(-amount),
        balanceAfterMinor: BigInt(newBalance),
        currency: withdrawal.currency,
        idempotencyKey: buildIdempotencyKey('withdrawal', withdrawal.id, 'debit'),
        refType: 'withdrawal',
        refId: withdrawal.id,
        note: 'Withdrawal requested (funds reserved)',
      },
    });
    await tx.wallet.update({
      where: { userId: hostId },
      data: { earningsMinor: BigInt(newBalance) },
    });

    return toJson(withdrawal);
  });
}

/**
 * Admin decision on a PENDING withdrawal. approve=true marks it PAID (the money
 * was already reserved at request, so nothing moves — a mock payout reference is
 * recorded). approve=false REJECTS it and refunds the reserved amount back to the
 * host's earnings with a compensating ADJUSTMENT entry. 409 if it is not PENDING.
 */
export async function decideWithdrawal(withdrawalId, adminId, { approve, note } = {}) {
  const existing = await prisma.withdrawal.findUnique({ where: { id: withdrawalId } });
  if (!existing) throw httpError(404, 'WITHDRAWAL_NOT_FOUND', 'Withdrawal not found.');
  if (existing.status !== 'PENDING') {
    throw httpError(409, 'ALREADY_DECIDED', 'This withdrawal has already been decided.');
  }

  return prisma.$transaction(async (tx) => {
    if (approve) {
      const paid = await tx.withdrawal.update({
        where: { id: withdrawalId },
        data: {
          status: 'PAID',
          decidedById: adminId,
          decidedAt: new Date(),
          adminNote: note ?? null,
          payoutRef: `mockpay_${withdrawalId}`, // real gateway/bank ref when payouts are wired
        },
      });
      return toJson(paid);
    }

    // Reject → refund the reserved amount (idempotent compensating credit).
    const amount = Number(existing.amountMinor);
    await tx.$queryRaw`SELECT id FROM "Wallet" WHERE "userId" = ${existing.hostId} FOR UPDATE`;
    const wallet = await tx.wallet.findUnique({ where: { userId: existing.hostId } });
    const key = buildIdempotencyKey('withdrawal', withdrawalId, 'refund');
    const already = await tx.ledgerEntry.findUnique({ where: { idempotencyKey: key } });
    if (wallet && !already) {
      const newBalance = applyDelta(Number(wallet.earningsMinor), amount);
      await tx.ledgerEntry.create({
        data: {
          userId: existing.hostId,
          bucket: LEDGER_BUCKETS.EARNINGS,
          type: LEDGER_TYPES.ADJUSTMENT,
          amountMinor: BigInt(amount),
          balanceAfterMinor: BigInt(newBalance),
          currency: existing.currency,
          idempotencyKey: key,
          refType: 'withdrawal',
          refId: withdrawalId,
          note: 'Withdrawal rejected — refund',
        },
      });
      await tx.wallet.update({
        where: { userId: existing.hostId },
        data: { earningsMinor: BigInt(newBalance) },
      });
    }

    const rejected = await tx.withdrawal.update({
      where: { id: withdrawalId },
      data: {
        status: 'REJECTED',
        decidedById: adminId,
        decidedAt: new Date(),
        adminNote: note ?? null,
      },
    });
    return toJson(rejected);
  });
}

/**
 * List withdrawals newest-first, keyset-paginated. With `hostId` it is a host's
 * own history; without it (admin) it is everyone's, optionally filtered by status.
 */
export async function listWithdrawals({ hostId, status, cursor, limit } = {}) {
  const take = pageSize(limit);
  const where = {};
  if (hostId) where.hostId = hostId;
  if (status) where.status = status;
  const rows = await prisma.withdrawal.findMany({
    where,
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: take + 1,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    ...(hostId
      ? {}
      : { include: { host: { select: { id: true, displayName: true } } } }),
  });
  const hasMore = rows.length > take;
  const page = hasMore ? rows.slice(0, take) : rows;
  return {
    withdrawals: page.map(toJson),
    nextCursor: hasMore ? page[page.length - 1].id : null,
  };
}

/**
 * A host's earnings summary. All figures via DB aggregates (never a table load):
 *   availableMinor    — spendable EARNINGS balance (the wallet)
 *   lifetimeEarnedMinor — sum of positive EARNINGS ledger credits
 *   paidOutMinor      — sum of PAID withdrawals
 *   pending           — count + total of PENDING withdrawals
 */
export async function getEarningsSummary(hostId) {
  const [wallet, credits, paid, pending] = await Promise.all([
    prisma.wallet.findUnique({ where: { userId: hostId }, select: { earningsMinor: true } }),
    prisma.ledgerEntry.aggregate({
      where: { userId: hostId, bucket: LEDGER_BUCKETS.EARNINGS, amountMinor: { gt: 0 } },
      _sum: { amountMinor: true },
    }),
    prisma.withdrawal.aggregate({
      where: { hostId, status: 'PAID' },
      _sum: { amountMinor: true },
    }),
    prisma.withdrawal.aggregate({
      where: { hostId, status: 'PENDING' },
      _sum: { amountMinor: true },
      _count: { _all: true },
    }),
  ]);
  return {
    availableMinor: Number(wallet?.earningsMinor ?? 0n),
    lifetimeEarnedMinor: Number(credits._sum.amountMinor ?? 0n),
    paidOutMinor: Number(paid._sum.amountMinor ?? 0n),
    pending: {
      count: pending._count._all,
      amountMinor: Number(pending._sum.amountMinor ?? 0n),
    },
  };
}

/** Clamp a timeline window to a sane 7..90 days (default 30). */
function clampDays(days) {
  return Math.min(Math.max(Math.trunc(Number(days)) || 30, 7), 90);
}

/**
 * A host's daily earnings over a trailing window, split by source (calls vs
 * gifts). Scoped to hostId; the sum is grouped BY DAY in the database (date_trunc)
 * so it stays cheap as the ledger grows — never loaded into memory. Earnings are
 * the positive EARNINGS-bucket credits (CALL_EARNING + GIFT_RECEIVED). Returns a
 * row per day that actually had earnings; the client fills gaps for the chart.
 */
export async function earningsTimeline(hostId, { days } = {}) {
  const windowDays = clampDays(days);
  const start = new Date(Date.now() - windowDays * 24 * 60 * 60 * 1000);
  const rows = await prisma.$queryRaw`
    SELECT date_trunc('day', "createdAt") AS "day",
           COALESCE(SUM(CASE WHEN "type"::text = 'CALL_EARNING' THEN "amountMinor" ELSE 0 END), 0)::bigint AS "callMinor",
           COALESCE(SUM(CASE WHEN "type"::text = 'GIFT_RECEIVED' THEN "amountMinor" ELSE 0 END), 0)::bigint AS "giftMinor"
    FROM "LedgerEntry"
    WHERE "userId" = ${hostId}
      AND "bucket"::text = 'EARNINGS'
      AND "amountMinor" > 0
      AND "createdAt" >= ${start}
    GROUP BY 1 ORDER BY 1`;

  const series = rows.map((r) => {
    const callMinor = Number(r.callMinor);
    const giftMinor = Number(r.giftMinor);
    return { day: r.day, callMinor, giftMinor, totalMinor: callMinor + giftMinor };
  });
  const totals = series.reduce(
    (acc, d) => ({
      callMinor: acc.callMinor + d.callMinor,
      giftMinor: acc.giftMinor + d.giftMinor,
      totalMinor: acc.totalMinor + d.totalMinor,
    }),
    { callMinor: 0, giftMinor: 0, totalMinor: 0 },
  );
  return { days: windowDays, series, totals };
}
