import { prisma } from './prisma.js';

// Deeper admin analytics over a trailing window. Like adminStats.overview(),
// every figure is computed in the database — grouped/aggregated server-side, never
// by loading a table into memory — so it stays cheap as the data grows. The two
// per-day series use $queryRaw with date_trunc (Prisma's groupBy cannot bucket a
// timestamp by day); counts are cast to int and money sums to bigint in SQL, then
// converted to Number at this boundary (safe for realistic paise sums).

/** Clamp the window to a sane 1..90 days (default 30). */
function clampDays(days) {
  return Math.min(Math.max(Math.trunc(Number(days)) || 30, 1), 90);
}

export async function analytics({ days } = {}) {
  const windowDays = clampDays(days);
  const start = new Date(Date.now() - windowDays * 24 * 60 * 60 * 1000);

  const [signupRows, revenueRows, giftAgg, callTotal, callSettled, avgAgg, topRows] =
    await Promise.all([
      // New users per day in the window.
      prisma.$queryRaw`
        SELECT date_trunc('day', "createdAt") AS "day", COUNT(*)::int AS "count"
        FROM "User"
        WHERE "createdAt" >= ${start}
        GROUP BY 1 ORDER BY 1`,
      // Gross settled-call revenue per day in the window.
      prisma.$queryRaw`
        SELECT date_trunc('day', "createdAt") AS "day",
               COALESCE(SUM("chargedMinor"), 0)::bigint AS "grossMinor"
        FROM "Call"
        WHERE "status"::text = 'SETTLED' AND "createdAt" >= ${start}
        GROUP BY 1 ORDER BY 1`,
      // Gifts sent in the window (count + gross spent).
      prisma.giftTransaction.aggregate({
        where: { createdAt: { gte: start } },
        _count: { _all: true },
        _sum: { priceMinor: true },
      }),
      prisma.call.count({ where: { createdAt: { gte: start } } }),
      prisma.call.count({ where: { status: 'SETTLED', createdAt: { gte: start } } }),
      prisma.call.aggregate({
        where: { status: 'SETTLED', createdAt: { gte: start } },
        _avg: { billedSeconds: true },
      }),
      // Top 5 earners in the window: sum of positive EARNINGS credits per user.
      prisma.ledgerEntry.groupBy({
        by: ['userId'],
        where: { bucket: 'EARNINGS', amountMinor: { gt: 0 }, createdAt: { gte: start } },
        _sum: { amountMinor: true },
        orderBy: { _sum: { amountMinor: 'desc' } },
        take: 5,
      }),
    ]);

  // Resolve the top earners' display names in ONE query, preserving rank order.
  const topIds = topRows.map((r) => r.userId);
  const names = topIds.length
    ? await prisma.user.findMany({
        where: { id: { in: topIds } },
        select: { id: true, displayName: true },
      })
    : [];
  const nameById = new Map(names.map((u) => [u.id, u.displayName]));
  const topHosts = topRows.map((r) => ({
    userId: r.userId,
    displayName: nameById.get(r.userId) ?? 'Unknown',
    earnedMinor: Number(r._sum.amountMinor ?? 0n),
  }));

  return {
    days: windowDays,
    signupsByDay: signupRows.map((r) => ({ day: r.day, count: Number(r.count) })),
    revenueByDay: revenueRows.map((r) => ({ day: r.day, grossMinor: Number(r.grossMinor) })),
    giftStats: {
      count: giftAgg._count._all,
      grossMinor: Number(giftAgg._sum.priceMinor ?? 0n),
    },
    callStats: {
      total: callTotal,
      settled: callSettled,
      avgBilledSeconds: Math.round(Number(avgAgg._avg.billedSeconds ?? 0)),
    },
    topHosts,
  };
}
