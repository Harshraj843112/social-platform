import { prisma } from './prisma.js';

// Platform overview for the admin dashboard. Every figure is a DB count / groupBy
// / aggregate — the whole tables are never loaded into memory. BigInt money sums
// are converted to Number only at this boundary (safe for realistic paise sums).

/** Turn a groupBy result into a plain { key: count } map. */
function countMap(rows, key) {
  return Object.fromEntries(rows.map((r) => [r[key], r._count._all]));
}

export async function overview() {
  const [
    userTotal,
    byRole,
    byStatus,
    callTotal,
    settledTotal,
    grossAgg,
    hostEarningsAgg,
    messageTotal,
    openReports,
  ] = await Promise.all([
    prisma.user.count(),
    prisma.user.groupBy({ by: ['role'], _count: { _all: true } }),
    prisma.user.groupBy({ by: ['status'], _count: { _all: true } }),
    prisma.call.count(),
    prisma.call.count({ where: { status: 'SETTLED' } }),
    prisma.call.aggregate({ where: { status: 'SETTLED' }, _sum: { chargedMinor: true } }),
    // Host earnings are the exact complement of the platform commission: at settle
    // splitEarning guarantees platformMinor + hostMinor === chargedMinor, so
    // platform commission = gross charged − total host earnings. Summing the
    // CALL_EARNING credits avoids recomputing a split per call and stays exact.
    prisma.ledgerEntry.aggregate({ where: { type: 'CALL_EARNING' }, _sum: { amountMinor: true } }),
    prisma.message.count(),
    prisma.report.count({ where: { status: 'OPEN' } }),
  ]);

  const grossRevenueMinor = Number(grossAgg._sum.chargedMinor ?? 0n);
  const hostEarningsMinor = Number(hostEarningsAgg._sum.amountMinor ?? 0n);

  return {
    users: {
      total: userTotal,
      byRole: countMap(byRole, 'role'),
      byStatus: countMap(byStatus, 'status'),
    },
    calls: {
      total: callTotal,
      settled: settledTotal,
      grossRevenueMinor,
      platformCommissionMinor: grossRevenueMinor - hostEarningsMinor,
    },
    messages: { total: messageTotal },
    reports: { open: openReports },
  };
}
