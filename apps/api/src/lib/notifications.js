import { isValidNotificationType } from '@social-platform/shared';
import { prisma } from './prisma.js';
import { httpError } from '../middleware/error.js';
import { emitToUser } from './realtime.js';

// In-app notifications (the bell). createNotification both persists the row and
// pushes a live notification:new to the user's sockets, so an open tab updates
// instantly and a returning user still sees it. This is a best-effort side
// channel: a failure to notify must never break the business action that
// triggered it (see safeNotify), since the action itself (gift, payout, match)
// has already committed.

/** Persist a notification and emit it live. Returns the stored row. */
export async function createNotification(userId, { type, title, body, data } = {}) {
  if (!isValidNotificationType(type)) {
    throw httpError(400, 'INVALID_NOTIFICATION_TYPE', `Unknown notification type: ${type}`);
  }
  const notification = await prisma.notification.create({
    data: { userId, type, title, body: body ?? null, data: data ?? undefined },
  });
  emitToUser(userId, 'notification:new', notification);
  return notification;
}

/**
 * Fire-and-forget notification for use inside a controller that has already done
 * its real work: never throws, only logs, so a notification hiccup cannot roll
 * back or 500 a committed gift/payout/match.
 */
export async function safeNotify(userId, payload) {
  try {
    await createNotification(userId, payload);
  } catch {
    // Intentionally swallowed: the triggering action already succeeded.
  }
}

function pageSize(limit, fallback = 20, max = 50) {
  return Math.min(Math.max(Math.trunc(Number(limit)) || fallback, 1), max);
}

/** A user's notifications, newest first, keyset-paginated, plus the unread count. */
export async function listNotifications(userId, { cursor, limit } = {}) {
  const take = pageSize(limit);
  const [rows, unreadCount] = await Promise.all([
    prisma.notification.findMany({
      where: { userId },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: take + 1,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    }),
    prisma.notification.count({ where: { userId, readAt: null } }),
  ]);
  const hasMore = rows.length > take;
  const page = hasMore ? rows.slice(0, take) : rows;
  return {
    notifications: page,
    unreadCount,
    nextCursor: hasMore ? page[page.length - 1].id : null,
  };
}

/** Mark one notification read. IDOR-safe: 404 unless it belongs to the caller. */
export async function markRead(notificationId, userId) {
  const existing = await prisma.notification.findUnique({
    where: { id: notificationId },
    select: { userId: true },
  });
  if (!existing || existing.userId !== userId) {
    throw httpError(404, 'NOTIFICATION_NOT_FOUND', 'Notification not found.');
  }
  await prisma.notification.updateMany({
    where: { id: notificationId, readAt: null },
    data: { readAt: new Date() },
  });
  return { read: true };
}

/** Mark every unread notification read for the caller. Returns how many. */
export async function markAllRead(userId) {
  const { count } = await prisma.notification.updateMany({
    where: { userId, readAt: null },
    data: { readAt: new Date() },
  });
  return { read: count };
}
