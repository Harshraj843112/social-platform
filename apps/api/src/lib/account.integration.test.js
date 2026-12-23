import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { prisma } from './prisma.js';
import { dbAvailable } from '../test-helpers/db.js';
import { deleteOwnAccount } from './account.js';
import { findDiscoverableUsers } from './discovery.js';
import { getDiscovery } from '../controllers/discoveryController.js';

// Live tests for self-service account deletion (soft delete) and the privacy
// toggles (discoverable / showOnlineStatus). SKIP cleanly without a DB.

const PREFIX = 'accttest_';
const dbUp = await dbAvailable();
const skip = dbUp ? false : 'database unavailable';

let seq = 0;
async function mkUser(overrides = {}) {
  seq += 1;
  return prisma.user.create({
    data: {
      email: `${PREFIX}${Date.now()}_${seq}@example.test`,
      dateOfBirth: new Date('1995-01-01'),
      displayName: `Acct Test ${seq}`,
      lastSeenAt: new Date(),
      profile: { create: { languages: [], interests: [], ...overrides } },
    },
  });
}

async function addSession(userId, suffix) {
  return prisma.session.create({
    data: {
      userId,
      refreshTokenHash: `${PREFIX}hash_${userId}_${suffix}`,
      expiresAt: new Date(Date.now() + 86_400_000),
    },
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
      await prisma.session.deleteMany({ where: { userId: { in: ids } } });
      await prisma.user.deleteMany({ where: { id: { in: ids } } }); // Profile cascades
    }
  } catch {
    // best-effort cleanup
  }
  await prisma.$disconnect();
});

test('deleteOwnAccount soft-deletes, hides the profile, revokes sessions, and is idempotent', { skip }, async () => {
  const user = await mkUser();
  await addSession(user.id, 'a');
  await addSession(user.id, 'b');

  const first = await deleteOwnAccount(user.id);
  assert.equal(first.alreadyDeleted, false);

  const after1 = await prisma.user.findUnique({
    where: { id: user.id },
    select: { status: true, deletedAt: true, profile: { select: { discoverable: true, isAvailable: true, showOnlineStatus: true } } },
  });
  assert.equal(after1.status, 'DELETED');
  assert.ok(after1.deletedAt, 'deletedAt is set');
  assert.equal(after1.profile.discoverable, false);
  assert.equal(after1.profile.isAvailable, false);
  assert.equal(after1.profile.showOnlineStatus, false);

  const liveSessions = await prisma.session.count({ where: { userId: user.id, revokedAt: null } });
  assert.equal(liveSessions, 0, 'every session is revoked');

  // Idempotent: a second deletion does not throw and reports alreadyDeleted.
  const second = await deleteOwnAccount(user.id);
  assert.equal(second.alreadyDeleted, true);
});

test('a non-discoverable user never appears in discovery', { skip }, async () => {
  const viewer = await mkUser();
  const hidden = await mkUser({ discoverable: false });
  const visible = await mkUser({ discoverable: true });

  const filter = { ageMin: 18, ageMax: 99, limit: 100 };
  const { rows } = await findDiscoverableUsers(viewer.id, filter);
  const ids = rows.map((r) => r.id);
  assert.ok(ids.includes(visible.id), 'a discoverable user is listed');
  assert.ok(!ids.includes(hidden.id), 'a non-discoverable user is hidden');
});

test('discovery hides presence when showOnlineStatus is false', { skip }, async () => {
  const viewer = await mkUser();
  await mkUser({ discoverable: true, showOnlineStatus: false });
  await mkUser({ discoverable: true, showOnlineStatus: true });

  let captured;
  const req = { user: { id: viewer.id }, query: { ageMin: '18', ageMax: '99', limit: '100' } };
  const res = { json: (payload) => { captured = payload; } };
  await getDiscovery(req, res);

  const mine = captured.profiles.filter((p) => p.displayName.startsWith('Acct Test'));
  const hiddenPresence = mine.find((p) => p.lastSeenAt === null);
  const shownPresence = mine.find((p) => p.lastSeenAt !== null);
  assert.ok(hiddenPresence, 'a member with showOnlineStatus=false has lastSeenAt nulled');
  assert.ok(shownPresence, 'a member with showOnlineStatus=true keeps lastSeenAt');
});
