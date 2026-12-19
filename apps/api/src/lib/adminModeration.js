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
 * Abuse reports, newest first, keyset-paginated by (createdAt, id). Filters by
 * status (default OPEN). Admins see every report regardless of who filed it.
 */
export async function listReports({ status = 'OPEN', cursor, limit } = {}) {
  if (status && !REPORT_STATUSES.includes(status)) {
    throw httpError(400, 'INVALID_STATUS', `status must be one of ${REPORT_STATUSES.join(', ')}.`);
  }
  const take = clampLimit(limit);
  const rows = await prisma.report.findMany({
    where: status ? { status } : undefined,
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
