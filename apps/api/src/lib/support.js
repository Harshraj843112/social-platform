import { z } from 'zod';
import { prisma } from './prisma.js';
import { httpError } from '../middleware/error.js';

// Support / help desk. A user files a ticket (subject + message); an admin can
// reply once and set a status. No money and no sensitive data — the owner lookup
// returned to admins exposes only public info (id, displayName), never email/DOB.

const SUPPORT_STATUSES = ['OPEN', 'RESOLVED', 'CLOSED'];

/** Create-ticket input. Defined here (not shared) as it is API-only for now. */
export const createTicketSchema = z.object({
  subject: z.string().trim().min(3, 'Subject is too short.').max(120, 'Subject is too long.'),
  message: z.string().trim().min(5, 'Please describe your issue.').max(2000, 'Message is too long.'),
});

const ownerSelect = { select: { id: true, displayName: true } };

function clampLimit(limit, fallback = 20, max = 50) {
  return Math.min(Math.max(Math.trunc(Number(limit)) || fallback, 1), max);
}

function toTicket(t) {
  return {
    id: t.id,
    subject: t.subject,
    message: t.message,
    status: t.status,
    adminReply: t.adminReply,
    createdAt: t.createdAt,
    updatedAt: t.updatedAt,
    ...(t.user ? { user: { id: t.user.id, displayName: t.user.displayName } } : {}),
  };
}

/** File a new support ticket for a user. */
export async function createTicket(userId, { subject, message }) {
  const ticket = await prisma.supportTicket.create({
    data: { userId, subject, message },
  });
  return toTicket(ticket);
}

/**
 * A user's OWN tickets, newest first, keyset-paginated on (createdAt, id). Scoped
 * to `userId` so one user can never read another's tickets (IDOR-safe).
 */
export async function listMyTickets(userId, { cursor, limit } = {}) {
  const take = clampLimit(limit);
  const rows = await prisma.supportTicket.findMany({
    where: { userId },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: take + 1,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
  });
  const hasMore = rows.length > take;
  const page = hasMore ? rows.slice(0, take) : rows;
  return { tickets: page.map(toTicket), nextCursor: hasMore ? page[page.length - 1].id : null };
}

/**
 * Admin view: every ticket, optional status filter, same keyset pagination. Each
 * row carries only the owner's PUBLIC fields (id, displayName).
 */
export async function listAllTickets({ status, cursor, limit } = {}) {
  if (status && !SUPPORT_STATUSES.includes(status)) {
    throw httpError(400, 'INVALID_STATUS', `status must be one of ${SUPPORT_STATUSES.join(', ')}.`);
  }
  const take = clampLimit(limit);
  const rows = await prisma.supportTicket.findMany({
    where: status ? { status } : undefined,
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: take + 1,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    include: { user: ownerSelect },
  });
  const hasMore = rows.length > take;
  const page = hasMore ? rows.slice(0, take) : rows;
  return { tickets: page.map(toTicket), nextCursor: hasMore ? page[page.length - 1].id : null };
}

/** Admin: add the reply and set a status (default RESOLVED). 404 if missing. */
export async function replyToTicket(ticketId, { reply, status = 'RESOLVED' } = {}) {
  if (!SUPPORT_STATUSES.includes(status)) {
    throw httpError(400, 'INVALID_STATUS', `status must be one of ${SUPPORT_STATUSES.join(', ')}.`);
  }
  const trimmed = typeof reply === 'string' ? reply.trim() : '';
  if (!trimmed) throw httpError(400, 'REPLY_REQUIRED', 'A reply message is required.');
  if (trimmed.length > 2000) throw httpError(400, 'REPLY_TOO_LONG', 'Reply is too long.');

  const existing = await prisma.supportTicket.findUnique({ where: { id: ticketId } });
  if (!existing) throw httpError(404, 'TICKET_NOT_FOUND', 'Support ticket not found.');

  const updated = await prisma.supportTicket.update({
    where: { id: ticketId },
    data: { adminReply: trimmed, status },
  });
  return toTicket(updated);
}
