import { prisma } from './prisma.js';
import { httpError } from '../middleware/error.js';
import { assertActiveTarget, assertNotBlocked } from './userGuards.js';
import { publicAge } from '@social-platform/shared';

// Phase 3 1:1 chat — the DB boundary. A conversation is keyed by the SORTED pair
// of user ids, so opening a chat from either side lands on the same row. Blocks
// are enforced at send time (assertNotBlocked), and every read is scoped to a
// participant so no one can read someone else's thread (IDOR-safe).

const MAX_BODY = 2000;

/** Sort a pair so (userAId, userBId) is stable however the chat is opened. */
function sortedPair(x, y) {
  return x < y ? [x, y] : [y, x];
}

/** Clamp a page size to a sane range. */
function pageSize(limit, fallback = 30, max = 50) {
  return Math.min(Math.max(Math.trunc(Number(limit)) || fallback, 1), max);
}

/** The other participant's id, or throw 404 if `userId` is not in the convo. */
function otherParticipant(convo, userId) {
  if (convo.userAId === userId) return convo.userBId;
  if (convo.userBId === userId) return convo.userAId;
  throw httpError(404, 'CONVERSATION_NOT_FOUND', 'Conversation not found.');
}

/** Find a conversation and assert the caller is a participant. */
async function loadParticipantConversation(conversationId, userId) {
  const convo = await prisma.conversation.findUnique({ where: { id: conversationId } });
  if (!convo) throw httpError(404, 'CONVERSATION_NOT_FOUND', 'Conversation not found.');
  otherParticipant(convo, userId); // throws 404 if not a participant
  return convo;
}

/** Get (or create) the conversation between two users. Refuses if blocked. */
export async function getOrCreateConversation(meId, otherId) {
  if (meId === otherId) {
    throw httpError(400, 'INVALID_CONVERSATION', 'You cannot message yourself.');
  }
  await assertActiveTarget(otherId);
  await assertNotBlocked(meId, otherId);
  const [userAId, userBId] = sortedPair(meId, otherId);
  return prisma.conversation.upsert({
    where: { userAId_userBId: { userAId, userBId } },
    create: { userAId, userBId },
    update: {},
  });
}

/** Public summary of the other participant (age, never DOB; coarse city only). */
function peerSummary(user) {
  return {
    id: user.id,
    displayName: user.displayName,
    age: publicAge(user.dateOfBirth),
    avatarUrl: user.profile?.avatarUrl ?? null,
    verificationStatus: user.profile?.verificationStatus ?? 'UNVERIFIED',
  };
}

/**
 * The caller's inbox: conversations newest-activity first, keyset-paginated by
 * lastMessageAt. Each carries the other participant, the last message preview and
 * the caller's unread count. Counts are done in the DB (groupBy), never in JS.
 */
export async function listConversations(userId, { cursor, limit } = {}) {
  const take = pageSize(limit, 20, 50);
  const rows = await prisma.conversation.findMany({
    where: { OR: [{ userAId: userId }, { userBId: userId }] },
    orderBy: [{ lastMessageAt: 'desc' }, { id: 'desc' }],
    take: take + 1,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    include: {
      userA: { select: { id: true, displayName: true, dateOfBirth: true, profile: { select: { avatarUrl: true, verificationStatus: true } } } },
      userB: { select: { id: true, displayName: true, dateOfBirth: true, profile: { select: { avatarUrl: true, verificationStatus: true } } } },
      messages: { orderBy: { createdAt: 'desc' }, take: 1, select: { body: true, senderId: true, createdAt: true, readAt: true } },
    },
  });

  const hasMore = rows.length > take;
  const page = hasMore ? rows.slice(0, take) : rows;

  // Unread-per-conversation in one grouped query (messages to me, not yet read).
  const ids = page.map((c) => c.id);
  const grouped = ids.length
    ? await prisma.message.groupBy({
        by: ['conversationId'],
        where: { conversationId: { in: ids }, senderId: { not: userId }, readAt: null },
        _count: { _all: true },
      })
    : [];
  const unreadByConvo = new Map(grouped.map((g) => [g.conversationId, g._count._all]));

  const conversations = page.map((c) => {
    const peer = peerSummary(c.userAId === userId ? c.userB : c.userA);
    const last = c.messages[0] ?? null;
    return {
      id: c.id,
      peer,
      lastMessage: last
        ? { body: last.body, senderId: last.senderId, createdAt: last.createdAt, mine: last.senderId === userId }
        : null,
      lastMessageAt: c.lastMessageAt,
      unreadCount: unreadByConvo.get(c.id) ?? 0,
      muted: c.userAId === userId ? c.userAMuted : c.userBMuted, // the caller's own mute state
    };
  });
  return { conversations, nextCursor: hasMore ? page[page.length - 1].id : null };
}

/**
 * Mute or unmute a conversation for the CALLER only (silences their alerts; it
 * never affects delivery or the other participant). IDOR-safe: 404 unless the
 * caller is a participant. Idempotent. Returns the caller's new mute state.
 */
export async function setConversationMuted(conversationId, userId, muted) {
  const convo = await loadParticipantConversation(conversationId, userId);
  const field = convo.userAId === userId ? 'userAMuted' : 'userBMuted';
  await prisma.conversation.update({ where: { id: conversationId }, data: { [field]: muted } });
  return { muted };
}

/**
 * Messages in a conversation, newest first, keyset-paginated by message id.
 * IDOR-safe: 404 unless the caller is a participant.
 */
export async function listMessages(conversationId, userId, { cursor, limit } = {}) {
  await loadParticipantConversation(conversationId, userId);
  const take = pageSize(limit, 30, 50);
  const rows = await prisma.message.findMany({
    where: { conversationId },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: take + 1,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    select: { id: true, senderId: true, body: true, readAt: true, createdAt: true },
  });
  const hasMore = rows.length > take;
  const page = hasMore ? rows.slice(0, take) : rows;
  const messages = page.map((m) => ({
    id: m.id,
    senderId: m.senderId,
    mine: m.senderId === userId,
    body: m.body,
    readAt: m.readAt,
    createdAt: m.createdAt,
  }));
  return { messages, nextCursor: hasMore ? page[page.length - 1].id : null };
}

/**
 * Send a message to another user. Creates the conversation on first contact,
 * writes the message and bumps lastMessageAt in ONE transaction. Refuses a
 * blocked pair, an empty body and an over-long body. Returns the stored message
 * plus the recipient id so the caller can push a realtime event.
 */
export async function sendMessage(meId, toUserId, rawBody) {
  const body = typeof rawBody === 'string' ? rawBody.trim() : '';
  if (!body) throw httpError(400, 'EMPTY_MESSAGE', 'A message cannot be empty.');
  if (body.length > MAX_BODY) {
    throw httpError(400, 'MESSAGE_TOO_LONG', `A message can be at most ${MAX_BODY} characters.`);
  }
  const convo = await getOrCreateConversation(meId, toUserId); // active + not blocked

  const message = await prisma.$transaction(async (tx) => {
    const created = await tx.message.create({
      data: { conversationId: convo.id, senderId: meId, body },
      select: { id: true, senderId: true, body: true, readAt: true, createdAt: true },
    });
    await tx.conversation.update({
      where: { id: convo.id },
      data: { lastMessageAt: created.createdAt },
    });
    return created;
  });

  return {
    conversationId: convo.id,
    recipientId: toUserId,
    message: { ...message, mine: true },
  };
}

/**
 * Mark every message TO the caller in this conversation as read. Returns how many
 * were updated so the UI can clear its unread badge. IDOR-safe.
 */
export async function markRead(conversationId, userId) {
  const convo = await loadParticipantConversation(conversationId, userId);
  const peerId = otherParticipant(convo, userId);
  const { count } = await prisma.message.updateMany({
    where: { conversationId, senderId: { not: userId }, readAt: null },
    data: { readAt: new Date() },
  });
  return { read: count, peerId };
}
