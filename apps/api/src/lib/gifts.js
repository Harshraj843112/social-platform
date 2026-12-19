import {
  applyDelta,
  buildIdempotencyKey,
  splitEarning,
  giftByCode,
  LEDGER_BUCKETS,
  LEDGER_TYPES,
} from '@social-platform/shared';
import { prisma } from './prisma.js';
import { httpError } from '../middleware/error.js';
import { getSettings } from './settings.js';
import { assertActiveTarget, assertNotBlocked } from './userGuards.js';

// Virtual gifts — a money boundary, so it follows the same safety model as
// lib/calls.js and lib/payouts.js: the whole move (sender PURCHASED debit +
// recipient EARNINGS credit) happens in ONE transaction, both wallets are
// FOR UPDATE-locked in a stable id order (no deadlock), balances can never go
// negative (applyDelta), and each ledger write is idempotency-keyed. Price,
// host share and commission % are snapshotted on the GiftTransaction so a later
// catalog/commission change never rewrites a gift already sent.
//
// Funding: like calls, a gift is paid from PURCHASED coins only (GIFT_SENT debits
// PURCHASED); promo coins do not fund gifts.

function toJson(gift) {
  return {
    ...gift,
    priceMinor: Number(gift.priceMinor),
    hostEarningMinor: Number(gift.hostEarningMinor),
  };
}

function pageSize(limit, fallback = 20, max = 50) {
  return Math.min(Math.max(Math.trunc(Number(limit)) || fallback, 1), max);
}

/**
 * Send a virtual gift. Returns the stored GiftTransaction (money columns as
 * Numbers) plus the recipient id so the caller can push a realtime event.
 */
export async function sendGift(senderId, recipientId, giftCode) {
  if (senderId === recipientId) {
    throw httpError(400, 'INVALID_GIFT', 'You cannot send a gift to yourself.');
  }
  const gift = giftByCode(giftCode);
  if (!gift) throw httpError(404, 'UNKNOWN_GIFT', 'That gift does not exist.');

  await assertActiveTarget(recipientId);
  await assertNotBlocked(senderId, recipientId);

  const settings = await getSettings();
  const commissionPercent = Number(settings['commission.platformPercent']);
  const price = gift.priceMinor;
  const { hostMinor } = splitEarning(price, commissionPercent);

  const result = await prisma.$transaction(async (tx) => {
    // Lock both wallets in a stable order so two concurrent gifts between the same
    // pair can never deadlock.
    const [lockA, lockB] = [senderId, recipientId].sort();
    await tx.$queryRaw`SELECT id FROM "Wallet" WHERE "userId" = ${lockA} FOR UPDATE`;
    await tx.$queryRaw`SELECT id FROM "Wallet" WHERE "userId" = ${lockB} FOR UPDATE`;

    const senderWallet = await tx.wallet.findUnique({ where: { userId: senderId } });
    const purchased = senderWallet ? Number(senderWallet.purchasedMinor) : 0;
    if (price > purchased) {
      throw httpError(400, 'INSUFFICIENT_BALANCE', 'You do not have enough coins for this gift.');
    }

    const giftTx = await tx.giftTransaction.create({
      data: {
        senderId,
        recipientId,
        giftCode: gift.code,
        giftName: gift.name,
        priceMinor: BigInt(price),
        hostEarningMinor: BigInt(hostMinor),
        commissionPercent,
        currency: senderWallet?.currency ?? 'INR',
      },
    });

    // Debit the sender's PURCHASED balance.
    const newPurchased = applyDelta(purchased, -price);
    await tx.ledgerEntry.create({
      data: {
        userId: senderId,
        bucket: LEDGER_BUCKETS.PURCHASED,
        type: LEDGER_TYPES.GIFT_SENT,
        amountMinor: BigInt(-price),
        balanceAfterMinor: BigInt(newPurchased),
        currency: giftTx.currency,
        idempotencyKey: buildIdempotencyKey('gift', giftTx.id, 'debit'),
        refType: 'gift',
        refId: giftTx.id,
        note: `Gift sent: ${gift.name}`,
      },
    });
    await tx.wallet.update({
      where: { userId: senderId },
      data: { purchasedMinor: BigInt(newPurchased) },
    });

    // Credit the recipient's EARNINGS (host share after commission).
    if (hostMinor > 0) {
      let recipientWallet = await tx.wallet.findUnique({ where: { userId: recipientId } });
      if (!recipientWallet) {
        recipientWallet = await tx.wallet.create({ data: { userId: recipientId } });
      }
      const newEarnings = applyDelta(Number(recipientWallet.earningsMinor), hostMinor);
      await tx.ledgerEntry.create({
        data: {
          userId: recipientId,
          bucket: LEDGER_BUCKETS.EARNINGS,
          type: LEDGER_TYPES.GIFT_RECEIVED,
          amountMinor: BigInt(hostMinor),
          balanceAfterMinor: BigInt(newEarnings),
          currency: giftTx.currency,
          idempotencyKey: buildIdempotencyKey('gift', giftTx.id, 'credit'),
          refType: 'gift',
          refId: giftTx.id,
          note: `Gift received: ${gift.name}`,
        },
      });
      await tx.wallet.update({
        where: { userId: recipientId },
        data: { earningsMinor: BigInt(newEarnings) },
      });
    }

    return giftTx;
  });

  return { recipientId, gift: toJson(result) };
}

/**
 * A user's gift history, newest first, keyset-paginated. direction 'sent' lists
 * gifts they sent, 'received' lists gifts they got; each row carries the other
 * party's public summary (id, displayName, avatarUrl).
 */
export async function listGifts(userId, { direction = 'received', cursor, limit } = {}) {
  const take = pageSize(limit);
  const where = direction === 'sent' ? { senderId: userId } : { recipientId: userId };
  const otherRel = direction === 'sent' ? 'recipient' : 'sender';
  const rows = await prisma.giftTransaction.findMany({
    where,
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: take + 1,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    include: {
      [otherRel]: {
        select: { id: true, displayName: true, profile: { select: { avatarUrl: true } } },
      },
    },
  });
  const hasMore = rows.length > take;
  const page = hasMore ? rows.slice(0, take) : rows;
  const gifts = page.map((row) => {
    const other = row[otherRel];
    return {
      id: row.id,
      giftCode: row.giftCode,
      giftName: row.giftName,
      priceMinor: Number(row.priceMinor),
      hostEarningMinor: Number(row.hostEarningMinor),
      createdAt: row.createdAt,
      peer: {
        id: other.id,
        displayName: other.displayName,
        avatarUrl: other.profile?.avatarUrl ?? null,
      },
    };
  });
  return { gifts, nextCursor: hasMore ? page[page.length - 1].id : null };
}
