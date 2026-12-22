import { prisma } from './prisma.js';
import { httpError } from '../middleware/error.js';

// Admin moderation of abuse reports. Reports are a safety record and are never
// deleted — triage only changes their status, and may suspend the reported user.
// User summaries here are deliberately public-only (id, displayName, avatarUrl):
// an admin triaging a report has no need for the reporter's or reported user's
// email, date of birth or password hash.

const REPORT_STATUSES = ['OPEN', 'RESOLVED', 'DISMISSED'];

const userSummarySelect = {
  select: { id: true, displayName: true, profile: { select: { avatarUrl: true } } },
};

function clampLimit(limit, fallback = 20, max = 50) {
  return Math.min(Math.max(Math.trunc(Number(limit)) || fallback, 1), max);
}

function toSummary(user) {
  return { id: user.id, displayName: user.displayName, avatarUrl: user.profile?.avatarUrl ?? null };
}

/**
 * Report counts for the triage dashboard — computed in the database (groupBy),
 * never by loading rows. Returns a count per status (every known status present,
 * zero-filled) and the most common reasons among OPEN reports, so an admin sees
 * the shape of the queue at a glance.
 */
export async function reportStats() {
  const [byStatus, byReason] = await Promise.all([
    prisma.report.groupBy({ by: ['status'], _count: { _all: true } }),
    prisma.report.groupBy({
      by: ['reason'],
      where: { status: 'OPEN' },
      _count: { _all: true },
      orderBy: { _count: { reason: 'desc' } },
      take: 10,
    }),
  ]);

  const statusCounts = Object.fromEntries(REPORT_STATUSES.map((s) => [s, 0]));
  let total = 0;
  for (const row of byStatus) {
    statusCounts[row.status] = row._count._all; // tolerates any unexpected status value too
    total += row._count._all;
  }
  const topReasons = byReason.map((r) => ({ reason: r.reason, count: r._count._all }));
  return { total, statusCounts, open: statusCounts.OPEN ?? 0, topReasons };
}

/**
 * Abuse reports, newest first, keyset-paginated by (createdAt, id). Filters by
 * status (default OPEN) and optionally by reason. Admins see every report
 * regardless of who filed it.
 */
export async function listReports({ status = 'OPEN', reason, cursor, limit } = {}) {
  if (status && !REPORT_STATUSES.includes(status)) {
    throw httpError(400, 'INVALID_STATUS', `status must be one of ${REPORT_STATUSES.join(', ')}.`);
  }
  const where = {
    ...(status ? { status } : {}),
    ...(reason ? { reason } : {}),
  };
  const take = clampLimit(limit);
  const rows = await prisma.report.findMany({
    where: Object.keys(where).length ? where : undefined,
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: take + 1,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    select: {
      id: true,
      reason: true,
      detail: true,
      status: true,
      createdAt: true,
      reporter: userSummarySelect,
      reported: userSummarySelect,
    },
  });

  const hasMore = rows.length > take;
  const page = hasMore ? rows.slice(0, take) : rows;
  const reports = page.map((r) => ({
    id: r.id,
    reason: r.reason,
    detail: r.detail,
    status: r.status,
    createdAt: r.createdAt,
    reporter: toSummary(r.reporter),
    reported: toSummary(r.reported),
  }));
  return { reports, nextCursor: hasMore ? page[page.length - 1].id : null };
}

/**
 * Resolve a report: set its status (RESOLVED or DISMISSED) and, optionally,
 * suspend the reported user — both in one transaction. 404 if the report is gone.
 */
export async function resolveReport(reportId, adminId, { status, suspendReported = false } = {}) {
  if (!['RESOLVED', 'DISMISSED'].includes(status)) {
    throw httpError(400, 'INVALID_STATUS', 'status must be RESOLVED or DISMISSED.');
  }
  const report = await prisma.report.findUnique({
    where: { id: reportId },
    select: { id: true, reportedId: true },
  });
  if (!report) throw httpError(404, 'REPORT_NOT_FOUND', 'Report not found.');

  await prisma.$transaction(async (tx) => {
    await tx.report.update({ where: { id: reportId }, data: { status } });
    if (suspendReported) {
      await tx.user.update({ where: { id: report.reportedId }, data: { status: 'SUSPENDED' } });
    }
  });
  return { id: reportId, status, suspendedUser: suspendReported ? report.reportedId : null };
}
