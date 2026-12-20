import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { prisma } from './prisma.js';
import { dbAvailable } from '../test-helpers/db.js';
import { markOnline, markOffline, isUserOnline } from './realtime.js';
import { findDiscoverableUsers } from './discovery.js';

// Presence: the in-process online set (markOnline/markOffline/isUserOnline) and
// the discovery onlineOnly filter (lastSeenAt within the freshness window).

const PREFIX = 'presencetest_';
const dbUp = await dbAvailable();
const skip = dbUp ? false : 'database unavailable';

let seq = 0;
async function mkUser(lastSeenAt = null) {
  seq += 1;
  return prisma.user.create({
    data: {
      email: `${PREFIX}${Date.now()}_${seq}@example.test`,
      dateOfBirth: new Date('1995-01-01'),
      displayName: `Presence User ${seq}`,
      role: 'CUSTOMER',
      lastSeenAt,
      profile: { create: { languages: [], interests: [] } },
    },
  });
}

after(async () => {
  if (!dbUp) return;
  await prisma.user.deleteMany({ where: { email: { startsWith: PREFIX } } });
  await prisma.$disconnect();
});

test('online set counts sockets and clears on the last disconnect', () => {
  const id = 'presence-unit-user';
  assert.equal(isUserOnline(id), false);
  markOnline(id);
  markOnline(id); // two tabs
  assert.equal(isUserOnline(id), true);
  markOffline(id);
  assert.equal(isUserOnline(id), true); // one tab still open
  markOffline(id);
  assert.equal(isUserOnline(id), false); // last tab closed
});

test('discovery onlineOnly keeps the recently-seen and drops the stale', { skip }, async () => {
  const viewer = await mkUser();
  const freshUser = await mkUser(new Date()); // seen now
  const staleUser = await mkUser(new Date(Date.now() - 10 * 60 * 1000)); // 10 min ago

  const filter = { ageMin: 18, ageMax: 99, limit: 50, cursor: undefined, onlineOnly: true };
  const { rows } = await findDiscoverableUsers(viewer.id, filter);
  const ids = rows.map((r) => r.id);

  assert.ok(ids.includes(freshUser.id), 'fresh user should appear');
  assert.ok(!ids.includes(staleUser.id), 'stale user should be filtered out');

  // Without onlineOnly, both are visible.
  const all = await findDiscoverableUsers(viewer.id, { ...filter, onlineOnly: false });
  const allIds = all.rows.map((r) => r.id);
  assert.ok(allIds.includes(freshUser.id) && allIds.includes(staleUser.id));
});
