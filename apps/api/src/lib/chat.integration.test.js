import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { prisma } from './prisma.js';
import { dbAvailable } from '../test-helpers/db.js';
import * as chat from './chat.js';
import { unmatchUser } from './social.js';

// Live integration tests for the 1:1 chat DB layer. They run against the real
// database when it is reachable, and SKIP cleanly when it is not, so the suite
// never errors for lack of a database.
//
// Each test creates its own throwaway users (email prefix `chattest_`) and the
// `after` hook removes them (messages + conversations + blocks + users) so
// repeated runs stay idempotent.

const PREFIX = 'chattest_';
const dbUp = await dbAvailable();
const skip = dbUp ? false : 'database unavailable';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

let seq = 0;
async function mkUser(role = 'CUSTOMER') {
  seq += 1;
  return prisma.user.create({
    data: {
      email: `${PREFIX}${Date.now()}_${seq}@example.test`,
      dateOfBirth: new Date('1995-01-01'),
      displayName: `Chat Test ${seq}`,
      role,
      profile: { create: { languages: [], interests: [] } },
    },
  });
}

/** Assert an async call throws an httpError with the given status + code. */
async function assertHttp(fn, status, code) {
  await assert.rejects(fn, (err) => {
    assert.equal(err.status, status, `expected status ${status}, got ${err.status}`);
    assert.equal(err.code, code, `expected code ${code}, got ${err.code}`);
    return true;
  });
}

after(async () => {
  try {
    const users = await prisma.user.findMany({
      where: { email: { startsWith: PREFIX } },
      select: { id: true },
    });
    const ids = users.map((u) => u.id);
    if (ids.length) {
      // Message cascades from Conversation; delete conversations (both roles),
      // then the social-graph rows and users.
      await prisma.conversation.deleteMany({
        where: { OR: [{ userAId: { in: ids } }, { userBId: { in: ids } }] },
      });
      await prisma.block.deleteMany({
        where: { OR: [{ blockerId: { in: ids } }, { blockedId: { in: ids } }] },
      });
      await prisma.user.deleteMany({ where: { id: { in: ids } } });
    }
  } catch {
    // best-effort cleanup
  }
  await prisma.$disconnect();
});

test('first message creates the conversation, stores it, and bumps lastMessageAt', { skip }, async () => {
  const a = await mkUser();
  const b = await mkUser();

  const result = await chat.sendMessage(a.id, b.id, '  hello there  ');
  assert.ok(result.conversationId);
  assert.equal(result.recipientId, b.id);
  assert.equal(result.message.body, 'hello there'); // trimmed
  assert.equal(result.message.senderId, a.id);
  assert.equal(result.message.mine, true);

  const convo = await prisma.conversation.findUnique({ where: { id: result.conversationId } });
  assert.ok(convo, 'conversation row exists');
  // lastMessageAt is set to the stored message's createdAt inside the same txn.
  assert.equal(convo.lastMessageAt.getTime(), result.message.createdAt.getTime());
});

test('getOrCreateConversation is idempotent and pair-order-independent', { skip }, async () => {
  const a = await mkUser();
  const b = await mkUser();

  const one = await chat.getOrCreateConversation(a.id, b.id);
  const two = await chat.getOrCreateConversation(b.id, a.id); // opposite order
  const three = await chat.getOrCreateConversation(a.id, b.id); // again

  assert.equal(one.id, two.id);
  assert.equal(one.id, three.id);
  const count = await prisma.conversation.count({
    where: { OR: [{ userAId: a.id }, { userBId: a.id }] },
  });
  assert.equal(count, 1);
});

test('a block in either direction stops sendMessage (403 BLOCKED)', { skip }, async () => {
  const a = await mkUser();
  const b = await mkUser();

  // a blocked b
  await prisma.block.create({ data: { blockerId: a.id, blockedId: b.id } });
  await assertHttp(() => chat.sendMessage(a.id, b.id, 'hi'), 403, 'BLOCKED');
  await assertHttp(() => chat.sendMessage(b.id, a.id, 'hi'), 403, 'BLOCKED');

  // reverse the block: b blocked a (clear the first so only the reverse exists)
  await prisma.block.deleteMany({ where: { blockerId: a.id, blockedId: b.id } });
  await prisma.block.create({ data: { blockerId: b.id, blockedId: a.id } });
  await assertHttp(() => chat.sendMessage(a.id, b.id, 'hi'), 403, 'BLOCKED');
  await assertHttp(() => chat.sendMessage(b.id, a.id, 'hi'), 403, 'BLOCKED');
});

test('messaging yourself is rejected (400 INVALID_CONVERSATION)', { skip }, async () => {
  const a = await mkUser();
  await assertHttp(() => chat.sendMessage(a.id, a.id, 'note to self'), 400, 'INVALID_CONVERSATION');
});

test('empty body (400 EMPTY_MESSAGE) and over-long body (400 MESSAGE_TOO_LONG)', { skip }, async () => {
  const a = await mkUser();
  const b = await mkUser();
  await assertHttp(() => chat.sendMessage(a.id, b.id, '   '), 400, 'EMPTY_MESSAGE');
  await assertHttp(() => chat.sendMessage(a.id, b.id, ''), 400, 'EMPTY_MESSAGE');
  await assertHttp(() => chat.sendMessage(a.id, b.id, 'x'.repeat(2001)), 400, 'MESSAGE_TOO_LONG');
  // exactly 2000 is allowed
  const ok = await chat.sendMessage(a.id, b.id, 'y'.repeat(2000));
  assert.equal(ok.message.body.length, 2000);
});

test('listConversations: unread count, last-message preview, and desc ordering', { skip }, async () => {
  const a = await mkUser();
  const b = await mkUser();
  const d = await mkUser();

  // Conversation A<->B: B sends 2, then A replies 1 (A's reply is newest).
  await chat.sendMessage(b.id, a.id, 'b-1');
  await chat.sendMessage(b.id, a.id, 'b-2');
  await sleep(5);
  const aReply = await chat.sendMessage(a.id, b.id, 'a-reply');

  // A second conversation A<->D, made active LAST so it sorts first for A.
  await sleep(5);
  await chat.sendMessage(d.id, a.id, 'd-1');

  const { conversations } = await chat.listConversations(a.id, { limit: 50 });
  const byPeer = new Map(conversations.map((c) => [c.peer.id, c]));

  const ab = byPeer.get(b.id);
  assert.ok(ab, 'A<->B conversation present');
  assert.equal(ab.unreadCount, 2, 'only the two B->A messages are unread');
  assert.equal(ab.lastMessage.body, 'a-reply');
  assert.equal(ab.lastMessage.mine, true); // newest was sent by A
  assert.equal(ab.id, aReply.conversationId);
  assert.equal(ab.peer.id, b.id);
  assert.equal(typeof ab.peer.age, 'number'); // public shape (age, not DOB)
  assert.equal(ab.peer.dateOfBirth, undefined);

  // Ordering: the A<->D conversation had the most recent activity → first.
  assert.equal(conversations[0].peer.id, d.id, 'newest-activity conversation sorts first');
});

test('listMessages is IDOR-safe: a non-participant gets 404', { skip }, async () => {
  const a = await mkUser();
  const b = await mkUser();
  const c = await mkUser(); // not a participant

  const sent = await chat.sendMessage(a.id, b.id, 'private');
  // participants can read
  const { messages } = await chat.listMessages(sent.conversationId, b.id, {});
  assert.equal(messages.length, 1);
  assert.equal(messages[0].mine, false); // from B's view, A's message is not mine
  // an outsider cannot
  await assertHttp(() => chat.listMessages(sent.conversationId, c.id, {}), 404, 'CONVERSATION_NOT_FOUND');
});

test('markRead marks only messages to the caller, returns peerId, second call is a no-op', { skip }, async () => {
  const a = await mkUser();
  const b = await mkUser();

  await chat.sendMessage(b.id, a.id, 'm1');
  await chat.sendMessage(b.id, a.id, 'm2');
  const aMsg = await chat.sendMessage(a.id, b.id, 'reply'); // A's own message must stay "read"=null, unaffected
  const conversationId = aMsg.conversationId;

  const first = await chat.markRead(conversationId, a.id);
  assert.equal(first.read, 2, 'both B->A messages marked read');
  assert.equal(first.peerId, b.id);

  const second = await chat.markRead(conversationId, a.id);
  assert.equal(second.read, 0, 'nothing left to mark');

  // A's own outbound message was never touched by A's markRead.
  const aOwn = await prisma.message.findFirst({
    where: { conversationId, senderId: a.id },
  });
  assert.equal(aOwn.readAt, null);
});

test('mute is per-participant: only the muter sees the conversation muted', { skip }, async () => {
  const a = await mkUser();
  const b = await mkUser();
  const { conversationId } = await chat.sendMessage(a.id, b.id, 'hi');

  // Default: not muted for either side.
  let aInbox = await chat.listConversations(a.id, {});
  assert.equal(aInbox.conversations.find((c) => c.id === conversationId).muted, false);

  // A mutes; only A sees it muted, B still unmuted.
  const muted = await chat.setConversationMuted(conversationId, a.id, true);
  assert.equal(muted.muted, true);
  aInbox = await chat.listConversations(a.id, {});
  const bInbox = await chat.listConversations(b.id, {});
  assert.equal(aInbox.conversations.find((c) => c.id === conversationId).muted, true);
  assert.equal(bInbox.conversations.find((c) => c.id === conversationId).muted, false);

  // A unmutes.
  await chat.setConversationMuted(conversationId, a.id, false);
  aInbox = await chat.listConversations(a.id, {});
  assert.equal(aInbox.conversations.find((c) => c.id === conversationId).muted, false);
});

test('muting a conversation you are not part of is a 404 (IDOR-safe)', { skip }, async () => {
  const a = await mkUser();
  const b = await mkUser();
  const stranger = await mkUser();
  const { conversationId } = await chat.sendMessage(a.id, b.id, 'hi');
  await assertHttp(
    () => chat.setConversationMuted(conversationId, stranger.id, true),
    404,
    'CONVERSATION_NOT_FOUND',
  );
});

test('unmatch removes both likes so neither side remains a match; idempotent', { skip }, async () => {
  const a = await mkUser();
  const b = await mkUser();
  await prisma.like.create({ data: { likerId: a.id, likedId: b.id } });
  await prisma.like.create({ data: { likerId: b.id, likedId: a.id } });

  const result = await unmatchUser(a.id, b.id);
  assert.equal(result.unmatched, true);

  const remaining = await prisma.like.count({
    where: {
      OR: [
        { likerId: a.id, likedId: b.id },
        { likerId: b.id, likedId: a.id },
      ],
    },
  });
  assert.equal(remaining, 0, 'both likes are gone');

  // Idempotent: unmatching again does not throw.
  const again = await unmatchUser(a.id, b.id);
  assert.equal(again.unmatched, true);
});
