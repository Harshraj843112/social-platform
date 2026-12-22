import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { prisma } from './prisma.js';
import { dbAvailable } from '../test-helpers/db.js';
import {
  createTicketSchema,
  createTicket,
  listMyTickets,
  listAllTickets,
  replyToTicket,
} from './support.js';

// Live tests for the support help desk: a ticket is created and visible only to
// its owner (IDOR), an admin reply sets the reply + status, and the create schema
// rejects a too-short subject. SKIP cleanly without a DB.

const PREFIX = 'supporttest_';
const dbUp = await dbAvailable();
const skip = dbUp ? false : 'database unavailable';

let seq = 0;
async function mkUser() {
  seq += 1;
  return prisma.user.create({
    data: {
      email: `${PREFIX}${Date.now()}_${seq}@example.test`,
      dateOfBirth: new Date('1995-01-01'),
      displayName: `Support User ${seq}`,
      role: 'CUSTOMER',
      profile: { create: { languages: [], interests: [] } },
    },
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
    await prisma.supportTicket.deleteMany({ where: { userId: { in: ids } } });
    await prisma.user.deleteMany({ where: { id: { in: ids } } });
  }
  await prisma.$disconnect();
});

test('the create schema rejects a too-short subject', { skip }, () => {
  assert.equal(createTicketSchema.safeParse({ subject: 'hi', message: 'hello there' }).success, false);
  assert.equal(
    createTicketSchema.safeParse({ subject: 'Cannot log in', message: 'It fails every time.' }).success,
    true,
  );
});

test('a ticket is visible to its owner but not to another user', { skip }, async () => {
  const owner = await mkUser();
  const other = await mkUser();
  const created = await createTicket(owner.id, {
    subject: 'Payment not reflecting',
    message: 'I recharged but my balance is unchanged.',
  });
  assert.equal(created.status, 'OPEN');
  assert.equal(created.adminReply, null);

  const mine = await listMyTickets(owner.id, {});
  assert.ok(mine.tickets.some((t) => t.id === created.id));

  const theirs = await listMyTickets(other.id, {});
  assert.ok(!theirs.tickets.some((t) => t.id === created.id)); // IDOR-safe
});

test('an admin reply sets the reply and status, and exposes only public owner info', { skip }, async () => {
  const owner = await mkUser();
  const created = await createTicket(owner.id, {
    subject: 'How do withdrawals work?',
    message: 'When can I withdraw my earnings?',
  });

  const replied = await replyToTicket(created.id, { reply: 'Withdrawals process in 3 days.' });
  assert.equal(replied.status, 'RESOLVED');
  assert.equal(replied.adminReply, 'Withdrawals process in 3 days.');

  const all = await listAllTickets({});
  const row = all.tickets.find((t) => t.id === created.id);
  assert.ok(row);
  assert.deepEqual(Object.keys(row.user).sort(), ['displayName', 'id']); // no email/DOB leaked
});

test('replying to a missing ticket is a 404', { skip }, async () => {
  await assert.rejects(
    () => replyToTicket('nonexistent-id', { reply: 'hello' }),
    (err) => err.code === 'TICKET_NOT_FOUND',
  );
});
