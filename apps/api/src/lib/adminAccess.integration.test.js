import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_SETTINGS } from '@social-platform/shared';
import { prisma } from './prisma.js';
import { dbAvailable } from '../test-helpers/db.js';
import { getSetting, invalidateSettingsCache } from './settings.js';
import { listSettings, updateSetting } from './adminSettings.js';
import { listReports, resolveReport } from './adminModeration.js';
import { listUsers, setUserStatus } from './adminUsers.js';
import { overview } from './adminStats.js';

// Live admin-backend tests. Run against the real DB when reachable, skip cleanly
// otherwise. Throwaway users use the `admintest_` prefix; reports cascade with
// their users on cleanup. Settings touched by a test are reset to their shared
// defaults in `after` so other suites (and the seed) are left as they were.

const PREFIX = 'admintest_';
const dbUp = await dbAvailable();
const skip = dbUp ? false : 'database unavailable';
// Keys a test may touch. These integration tests share the live AppSetting table
// with the (concurrently-running) money tests, which snapshot pricing/commission
// at call creation — so a mutating test must restore its key immediately (a
// per-test finally), and we reset these here too as a backstop. The persist test
// deliberately uses the VIDEO price, which the AUDIO money tests never snapshot.
const TOUCHED_SETTING_KEYS = ['calling.videoPricePerMinuteMinor', 'commission.platformPercent'];

/** Run `fn`, then restore `key` to its shared default (and clear the cache). */
async function withSettingRestored(key, fn) {
  try {
    await fn();
  } finally {
    await updateSetting(key, DEFAULT_SETTINGS[key].value);
  }
}

let seq = 0;
async function mkUser(role = 'CUSTOMER', status = 'ACTIVE', displayName) {
  seq += 1;
  return prisma.user.create({
    data: {
      email: `${PREFIX}${Date.now()}_${seq}@example.test`,
      dateOfBirth: new Date('1995-01-01'),
      displayName: displayName ?? `Admin Test ${seq}`,
      role,
      status,
      profile: { create: { languages: [], interests: [], verificationStatus: 'VERIFIED' } },
    },
  });
}

async function mkReport(reporterId, reportedId, reason = 'SPAM', status = 'OPEN') {
  return prisma.report.create({ data: { reporterId, reportedId, reason, status } });
}

after(async () => {
  if (!dbUp) return;
  try {
    const users = await prisma.user.findMany({
      where: { email: { startsWith: PREFIX } },
      select: { id: true },
    });
    const ids = users.map((u) => u.id);
    if (ids.length) {
      // Reports cascade from their reporter/reported users; delete users directly.
      await prisma.user.deleteMany({ where: { id: { in: ids } } });
    }
    // Restore any settings a test changed to their shared defaults.
    for (const key of TOUCHED_SETTING_KEYS) {
      await prisma.appSetting.upsert({
        where: { key },
        create: { key, value: DEFAULT_SETTINGS[key].value, category: DEFAULT_SETTINGS[key].category },
        update: { value: DEFAULT_SETTINGS[key].value },
      });
    }
    invalidateSettingsCache();
  } finally {
    await prisma.$disconnect();
  }
});

// --- settings ---------------------------------------------------------------

test('updateSetting rejects an unknown key', { skip }, async () => {
  await assert.rejects(
    () => updateSetting('not.a.real.key', 5),
    (err) => err.status === 400 && err.code === 'UNKNOWN_SETTING',
  );
});

test('updateSetting rejects a negative value', { skip }, async () => {
  await assert.rejects(
    () => updateSetting('calling.freeTrialSeconds', -1),
    (err) => err.status === 400 && err.code === 'INVALID_SETTING_VALUE',
  );
});

test('updateSetting persists a known key and invalidates the cache', { skip }, async () => {
  // Uses the video price: AUDIO money tests never snapshot it, so this write is
  // invisible to them even while running concurrently.
  const key = 'calling.videoPricePerMinuteMinor';
  await withSettingRestored(key, async () => {
    const result = await updateSetting(key, 1234);
    assert.equal(result.value, 1234);
    assert.equal(await getSetting(key), 1234); // cache was cleared

    const list = await listSettings();
    const row = list.settings.find((s) => s.key === key);
    assert.equal(row.value, 1234);
    assert.equal(row.category, DEFAULT_SETTINGS[key].category);
  });
});

test('updateSetting clamps commission.platformPercent to 100', { skip }, async () => {
  await withSettingRestored('commission.platformPercent', async () => {
    const result = await updateSetting('commission.platformPercent', 150);
    assert.equal(result.value, 100);
  });
});

// --- moderation -------------------------------------------------------------

test('listReports filters by status, paginates, and exposes only public user fields', { skip }, async () => {
  const reporter = await mkUser();
  const reported = await mkUser();
  const r1 = await mkReport(reporter.id, reported.id);
  await mkReport(reporter.id, reported.id);
  await mkReport(reporter.id, reported.id, 'HARASSMENT', 'RESOLVED');

  const open = await listReports({ status: 'OPEN', limit: 1 });
  assert.equal(open.reports.length, 1);
  assert.ok(open.nextCursor, 'expected a nextCursor when more OPEN reports remain');

  // Our two OPEN reports should both be reachable by paging.
  const openIds = new Set(open.reports.map((r) => r.id));
  const next = await listReports({ status: 'OPEN', cursor: open.nextCursor, limit: 10 });
  next.reports.forEach((r) => openIds.add(r.id));
  assert.ok(openIds.has(r1.id));

  // Public-only user summaries — never email/DOB/passwordHash.
  const sample = open.reports[0];
  assert.deepEqual(Object.keys(sample.reporter).sort(), ['avatarUrl', 'displayName', 'id']);
  assert.deepEqual(Object.keys(sample.reported).sort(), ['avatarUrl', 'displayName', 'id']);

  const resolvedOnly = await listReports({ status: 'RESOLVED', limit: 50 });
  assert.ok(resolvedOnly.reports.every((r) => r.status === 'RESOLVED'));
});

test('resolveReport sets status and can suspend the reported user', { skip }, async () => {
  const reporter = await mkUser();
  const reported = await mkUser();
  const report = await mkReport(reporter.id, reported.id);

  const result = await resolveReport(report.id, reporter.id, {
    status: 'RESOLVED',
    suspendReported: true,
  });
  assert.equal(result.status, 'RESOLVED');

  const after = await prisma.report.findUnique({ where: { id: report.id } });
  assert.equal(after.status, 'RESOLVED');
  const suspended = await prisma.user.findUnique({ where: { id: reported.id } });
  assert.equal(suspended.status, 'SUSPENDED');
});

test('resolveReport 404s for a missing report', { skip }, async () => {
  await assert.rejects(
    () => resolveReport('does-not-exist', 'admin', { status: 'DISMISSED' }),
    (err) => err.status === 404 && err.code === 'REPORT_NOT_FOUND',
  );
});

// --- users ------------------------------------------------------------------

test('listUsers never returns passwordHash and supports search + role filter', { skip }, async () => {
  const name = `ZZQuery${Date.now()}`;
  const host = await mkUser('HOST', 'ACTIVE', name);

  const found = await listUsers({ query: name, limit: 10 });
  assert.ok(found.users.some((u) => u.id === host.id));
  found.users.forEach((u) => {
    assert.ok(!('passwordHash' in u), 'passwordHash must never be returned');
    assert.ok('email' in u); // admins may see email
  });

  const hosts = await listUsers({ role: 'HOST', query: name, limit: 10 });
  assert.ok(hosts.users.every((u) => u.role === 'HOST'));
  assert.ok(hosts.users.some((u) => u.id === host.id));
});

test('setUserStatus toggles ACTIVE/SUSPENDED, 404s unknown, rejects DELETED', { skip }, async () => {
  const user = await mkUser();

  const suspended = await setUserStatus(user.id, 'SUSPENDED');
  assert.equal(suspended.user.status, 'SUSPENDED');
  assert.ok(!('passwordHash' in suspended.user));

  const active = await setUserStatus(user.id, 'ACTIVE');
  assert.equal(active.user.status, 'ACTIVE');

  await assert.rejects(
    () => setUserStatus('nope', 'ACTIVE'),
    (err) => err.status === 404 && err.code === 'USER_NOT_FOUND',
  );
  await assert.rejects(
    () => setUserStatus(user.id, 'DELETED'),
    (err) => err.status === 400 && err.code === 'INVALID_STATUS',
  );
});

// --- overview ---------------------------------------------------------------

test('overview returns aggregate shapes without loading tables', { skip }, async () => {
  await mkUser(); // ensure at least one user exists
  const o = await overview();

  assert.equal(typeof o.users.total, 'number');
  assert.equal(typeof o.users.byRole, 'object');
  assert.equal(typeof o.users.byStatus, 'object');
  assert.equal(typeof o.calls.total, 'number');
  assert.equal(typeof o.calls.settled, 'number');
  assert.equal(typeof o.calls.grossRevenueMinor, 'number');
  assert.equal(typeof o.calls.platformCommissionMinor, 'number');
  assert.equal(typeof o.messages.total, 'number');
  assert.equal(typeof o.reports.open, 'number');
  assert.ok(o.users.total >= 1);
});
