import { prisma } from '../lib/prisma.js';

let cached;

/**
 * Resolve true when the database is reachable, false otherwise. Runs one trivial
 * query and caches the outcome. NEVER throws — an unreachable or unauthenticated
 * database resolves to false, so integration tests can skip cleanly instead of
 * erroring when there is no DB.
 */
export async function dbAvailable() {
  if (cached !== undefined) return cached;
  try {
    await prisma.$queryRawUnsafe('SELECT 1');
    cached = true;
  } catch {
    cached = false;
  }
  return cached;
}

/**
 * Delete every test user whose email starts with `prefix`, so integration runs
 * are idempotent on repeat. Profile, Session and Wallet cascade with the user;
 * LedgerEntry has no cascade, so those rows are removed first. Best-effort: it
 * swallows errors (e.g. when the DB is unreachable).
 */
export async function cleanupTestUsers(prefix) {
  try {
    const users = await prisma.user.findMany({
      where: { email: { startsWith: prefix } },
      select: { id: true },
    });
    if (users.length === 0) return;
    const ids = users.map((user) => user.id);
    await prisma.ledgerEntry.deleteMany({ where: { userId: { in: ids } } });
    await prisma.user.deleteMany({ where: { id: { in: ids } } });
  } catch {
    // best-effort cleanup — ignore when the DB is unreachable
  }
}
