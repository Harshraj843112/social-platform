import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { NOTIFICATION_TYPES } from '@social-platform/shared';
import { prisma } from './prisma.js';
import { dbAvailable } from '../test-helpers/db.js';
import * as notifications from './notifications.js';

// Live tests for the notification bell: persistence, unread counts, IDOR-safe
// mark-read, and that safeNotify never throws. SKIP cleanly without a DB.

const PREFIX = 'notiftest_';
const dbUp = await dbAvailable();
const skip = dbUp ? false : 'database unavailable';

let seq = 0;
async function mkUser() {
  seq += 1;
  return prisma.user.create({
    data: {
      email: `${PREFIX}${Date.now()}_${seq}@example.test`,
      dateOfBirth: new Date('1995-01-01'),
      displayName: `Notif User ${seq}`,
      role: 'CUSTOMER',
      profile: { create: { languages: [], interests: [] } },
    },
  });
}

const notif = (userId) => ({
  type: NOTIFICATION_TYPES.GIFT_RECEIVED,
  title: 'You received a Rose 🎁',
  body: 'Open to see who sent it.',
  data: { giftCode: 'rose' },
  userId,
});

after(async () => {
  if (!dbUp) return;
  const users = await prisma.user.findMany({
    where: { email: { startsWith: PREFIX } },
    select: { id: true },
  });
  const ids = users.map((u) => u.id);
  if (ids.length) {
    await prisma.notification.deleteMany({ where: { userId: { in: ids } } });
    await prisma.user.deleteMany({ where: { id: { in: ids } } });
  }
  await prisma.$disconnect();
});

test('createNotification persists a row; an unknown type is rejected', { skip }, async () => {
  const u = await mkUser();
  const n = await notifications.createNotification(u.id, notif(u.id));
  assert.equal(n.userId, u.id);
  assert.equal(n.type, NOTIFICATION_TYPES.GIFT_RECEIVED);
  assert.equal(n.readAt, null);

  await assert.rejects(
    () => notifications.createNotification(u.id, { type: 'MADE_UP', title: 'x' }),
    (err) => err.code === 'INVALID_NOTIFICATION_TYPE',
  );
});

test('listNotifications returns newest first with an unread count', { skip }, async () => {
  const u = await mkUser();
  await notifications.createNotification(u.id, { ...notif(u.id), title: 'first' });
  await new Promise((r) => setTimeout(r, 5));
  await notifications.createNotification(u.id, { ...notif(u.id), title: 'second' });

  const { notifications: list, unreadCount } = await notifications.listNotifications(u.id);
  assert.equal(list.length, 2);
  assert.equal(list[0].title, 'second'); // newest first
  assert.equal(unreadCount, 2);
});

test('markRead is IDOR-safe and clears the unread count', { skip }, async () => {
  const owner = await mkUser();
  const stranger = await mkUser();
  const n = await notifications.createNotification(owner.id, notif(owner.id));

  await assert.rejects(
    () => notifications.markRead(n.id, stranger.id),
    (err) => err.code === 'NOTIFICATION_NOT_FOUND',
  );

  await notifications.markRead(n.id, owner.id);
  const { unreadCount } = await notifications.listNotifications(owner.id);
  assert.equal(unreadCount, 0);
});

test('markAllRead clears every unread and reports the count', { skip }, async () => {
  const u = await mkUser();
  await notifications.createNotification(u.id, notif(u.id));
  await notifications.createNotification(u.id, notif(u.id));
  const { read } = await notifications.markAllRead(u.id);
  assert.equal(read, 2);
  const again = await notifications.markAllRead(u.id);
  assert.equal(again.read, 0);
});

test('safeNotify never throws, even on a bad type', { skip }, async () => {
  const u = await mkUser();
  await notifications.safeNotify(u.id, { type: 'NOT_REAL', title: 'x' }); // must not throw
  const { notifications: list } = await notifications.listNotifications(u.id);
  assert.equal(list.length, 0); // nothing persisted
});
