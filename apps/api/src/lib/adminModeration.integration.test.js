import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { prisma } from './prisma.js';
import { dbAvailable } from '../test-helpers/db.js';
import { listReports, resolveReport, reportStats } from './adminModeration.js';

// Live tests for admin moderation. They seed a couple of users + reports, then
// assert the stats breakdown, the status/reason filters, that each row carries
// public-only summaries (never email/DOB), and that resolve+suspend works.
// SKIP cleanly without a DB.

const PREFIX = 'modtest_';
const REASON = `${PREFIX}spam`;
const dbUp = await dbAvailable();
const skip = dbUp ? false : 'database unavailable';

let seq = 0;
async function mkUser() {
  seq += 1;
  return prisma.user.create({
    data: {
      email: `${PREFIX}${Date.now()}_${seq}@example.test`,
      dateOfBirth: new Date('1995-01-01'),
      displayName: `Mod User ${seq}`,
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
    await prisma.report.deleteMany({
      where: { OR: [{ reporterId: { in: ids } }, { reportedId: { in: ids } }] },
    });
    await prisma.user.deleteMany({ where: { id: { in: ids } } });
  }
  await prisma.$disconnect();
});

test('reportStats returns a zero-filled status breakdown + top reasons', { skip }, async () => {
  const reporter = await mkUser();
  const reported = await mkUser();
  await prisma.report.create({
    data: { reporterId: reporter.id, reportedId: reported.id, reason: REASON, status: 'OPEN' },
  });

  const stats = await reportStats();
  for (const s of ['OPEN', 'RESOLVED', 'DISMISSED']) {
    assert.equal(typeof stats.statusCounts[s], 'number'); // always present, even at 0
  }
  assert.ok(stats.open >= 1);
  assert.equal(typeof stats.total, 'number');
  assert.ok(Array.isArray(stats.topReasons));
  assert.ok(stats.topReasons.some((r) => r.reason === REASON && r.count >= 1));
});

test('listReports filters by status + reason and exposes public-only summaries', { skip }, async () => {
  const reporter = await mkUser();
  const reported = await mkUser();
  await prisma.report.create({
    data: {
      reporterId: reporter.id,
      reportedId: reported.id,
      reason: REASON,
      detail: 'sent spam links',
      status: 'OPEN',
    },
  });

  const { reports } = await listReports({ status: 'OPEN', reason: REASON, limit: 50 });
  const mine = reports.find((r) => r.reporter.id === reporter.id);
  assert.ok(mine, 'seeded report is returned by the reason filter');
  assert.equal(mine.reason, REASON);
  // Public-only summary: display info yes, private fields never.
  assert.equal(mine.reported.displayName, reported.displayName);
  assert.equal('email' in mine.reported, false);
  assert.equal('dateOfBirth' in mine.reported, false);
  assert.equal('passwordHash' in mine.reporter, false);

  // A non-matching reason filter excludes it.
  const other = await listReports({ status: 'OPEN', reason: `${PREFIX}nope`, limit: 50 });
  assert.equal(
    other.reports.some((r) => r.reporter.id === reporter.id),
    false,
  );
});

test('resolveReport sets the status and can suspend the reported user', { skip }, async () => {
  const reporter = await mkUser();
  const reported = await mkUser();
  const report = await prisma.report.create({
    data: { reporterId: reporter.id, reportedId: reported.id, reason: REASON, status: 'OPEN' },
  });

  const out = await resolveReport(report.id, reporter.id, {
    status: 'RESOLVED',
    suspendReported: true,
  });
  assert.equal(out.status, 'RESOLVED');
  assert.equal(out.suspendedUser, reported.id);

  const after = await prisma.report.findUnique({ where: { id: report.id }, select: { status: true } });
  assert.equal(after.status, 'RESOLVED');
  const victim = await prisma.user.findUnique({ where: { id: reported.id }, select: { status: true } });
  assert.equal(victim.status, 'SUSPENDED');
});
