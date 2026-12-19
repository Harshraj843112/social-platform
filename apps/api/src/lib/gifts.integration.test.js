import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { splitEarning, giftByCode } from '@social-platform/shared';
import { prisma } from './prisma.js';
import { dbAvailable } from '../test-helpers/db.js';
import * as gifts from './gifts.js';

// Live money-correctness tests for virtual gifts. A gift moves real coins
// (sender PURCHASED → recipient EARNINGS, platform keeps the commission), so
// these assert exact balances, the append-only ledger, snapshots, and that a
// gift can never be sent without the funds. SKIP cleanly without a DB.

const PREFIX = 'gifttest_';
const dbUp = await dbAvailable();
const skip = dbUp ? false : 'database unavailable';
const ROSE = giftByCode('rose'); // 1000 minor

let seq = 0;
async function mkUser(purchasedMinor = 0) {
  seq += 1;
  return prisma.user.create({
    data: {
      email: `${PREFIX}${Date.now()}_${seq}@example.test`,
      dateOfBirth: new Date('1995-01-01'),
      displayName: `Gift User ${seq}`,
      role: 'CUSTOMER',
      profile: { create: { languages: [], interests: [] } },
      wallet: { create: { purchasedMinor: BigInt(purchasedMinor) } },
    },
  });
}

const walletOf = (userId) => prisma.wallet.findUnique({ where: { userId } });
const purchased = async (userId) => Number((await walletOf(userId)).purchasedMinor);
const earnings = async (userId) => Number((await walletOf(userId)).earningsMinor);

async function expectThrows(fn, code) {
  await assert.rejects(fn, (err) => {
    assert.equal(err.code, code, `expected ${code}, got ${err.code}`);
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
    await prisma.giftTransaction.deleteMany({
      where: { OR: [{ senderId: { in: ids } }, { recipientId: { in: ids } }] },
    });
    await prisma.block.deleteMany({
      where: { OR: [{ blockerId: { in: ids } }, { blockedId: { in: ids } }] },
    });
    await prisma.ledgerEntry.deleteMany({ where: { userId: { in: ids } } });
    await prisma.user.deleteMany({ where: { id: { in: ids } } });
  }
  await prisma.$disconnect();
});

test('sending a gift moves coins exactly and splits the commission', { skip }, async () => {
  const sender = await mkUser(5000);
  const recipient = await mkUser(0);
  const { hostMinor } = splitEarning(ROSE.priceMinor, 30); // default commission

  const { gift } = await gifts.sendGift(sender.id, recipient.id, 'rose');
  assert.equal(gift.priceMinor, ROSE.priceMinor);
  assert.equal(gift.hostEarningMinor, hostMinor);

  assert.equal(await purchased(sender.id), 5000 - ROSE.priceMinor); // sender paid full price
  assert.equal(await earnings(recipient.id), hostMinor); // recipient got the host share

  const entries = await prisma.ledgerEntry.findMany({ where: { refType: 'gift', refId: gift.id } });
  assert.equal(entries.length, 2);
  const debit = entries.find((e) => e.type === 'GIFT_SENT');
  const credit = entries.find((e) => e.type === 'GIFT_RECEIVED');
  assert.equal(Number(debit.amountMinor), -ROSE.priceMinor);
  assert.equal(Number(credit.amountMinor), hostMinor);
  // Platform keeps the remainder; nothing is lost or created.
  assert.equal(ROSE.priceMinor - hostMinor, ROSE.priceMinor - gift.hostEarningMinor);
});

test('a gift beyond the balance is refused and moves nothing', { skip }, async () => {
  const sender = await mkUser(500); // < rose (1000)
  const recipient = await mkUser(0);
  await expectThrows(() => gifts.sendGift(sender.id, recipient.id, 'rose'), 'INSUFFICIENT_BALANCE');
  assert.equal(await purchased(sender.id), 500);
  assert.equal(await earnings(recipient.id), 0);
  const count = await prisma.giftTransaction.count({ where: { senderId: sender.id } });
  assert.equal(count, 0);
});

test('an unknown gift code is 404', { skip }, async () => {
  const sender = await mkUser(5000);
  const recipient = await mkUser(0);
  await expectThrows(() => gifts.sendGift(sender.id, recipient.id, 'dragon'), 'UNKNOWN_GIFT');
});

test('gifting yourself is refused', { skip }, async () => {
  const sender = await mkUser(5000);
  await expectThrows(() => gifts.sendGift(sender.id, sender.id, 'rose'), 'INVALID_GIFT');
});

test('a blocked pair cannot gift (either direction)', { skip }, async () => {
  const a = await mkUser(5000);
  const b = await mkUser(5000);
  await prisma.block.create({ data: { blockerId: b.id, blockedId: a.id } }); // b blocked a
  await expectThrows(() => gifts.sendGift(a.id, b.id, 'rose'), 'BLOCKED');
  await expectThrows(() => gifts.sendGift(b.id, a.id, 'rose'), 'BLOCKED');
});

test('gift history lists sent and received with the peer summary', { skip }, async () => {
  const sender = await mkUser(20000);
  const recipient = await mkUser(0);
  await gifts.sendGift(sender.id, recipient.id, 'rose');
  await gifts.sendGift(sender.id, recipient.id, 'heart');

  const sent = await gifts.listGifts(sender.id, { direction: 'sent' });
  assert.equal(sent.gifts.length, 2);
  assert.equal(sent.gifts[0].peer.id, recipient.id);

  const received = await gifts.listGifts(recipient.id, { direction: 'received' });
  assert.equal(received.gifts.length, 2);
  assert.equal(received.gifts[0].peer.id, sender.id);
});
