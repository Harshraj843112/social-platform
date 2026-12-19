import { prisma } from './prisma.js';
import { httpError } from '../middleware/error.js';

// Admin user management. An admin may see a user's email (for support), but the
// password hash is NEVER selected or returned. Search and filters run in the
// database (keyset-paginated), never by loading the whole users table.

const ROLES = ['CUSTOMER', 'HOST', 'ADMIN'];
const FILTER_STATUSES = ['ACTIVE', 'SUSPENDED', 'DELETED'];
const SETTABLE_STATUSES = ['ACTIVE', 'SUSPENDED']; // DELETED is a soft-delete path, not set here

// The admin-facing user shape. Note: no passwordHash field is ever selected.
const adminUserSelect = {
  id: true,
  email: true,
  displayName: true,
  role: true,
  status: true,
  createdAt: true,
  profile: { select: { verificationStatus: true } },
};

function clampLimit(limit, fallback = 20, max = 50) {
  return Math.min(Math.max(Math.trunc(Number(limit)) || fallback, 1), max);
}

function toAdminShape(user) {
  return {
    id: user.id,
    email: user.email,
    displayName: user.displayName,
    role: user.role,
    status: user.status,
    verificationStatus: user.profile?.verificationStatus ?? 'UNVERIFIED',
    createdAt: user.createdAt,
  };
}

/**
 * Users for the admin console, newest first, keyset-paginated by (createdAt, id).
 * Optional case-insensitive search on displayName/email and role/status filters.
 */
export async function listUsers({ query, role, status, cursor, limit } = {}) {
  if (role && !ROLES.includes(role)) {
    throw httpError(400, 'INVALID_ROLE', `role must be one of ${ROLES.join(', ')}.`);
  }
  if (status && !FILTER_STATUSES.includes(status)) {
    throw httpError(400, 'INVALID_STATUS', `status must be one of ${FILTER_STATUSES.join(', ')}.`);
  }
  const take = clampLimit(limit);
  const q = typeof query === 'string' ? query.trim() : '';

  const where = {
    ...(role ? { role } : {}),
    ...(status ? { status } : {}),
    ...(q
      ? {
          OR: [
            { displayName: { contains: q, mode: 'insensitive' } },
            { email: { contains: q, mode: 'insensitive' } },
          ],
        }
      : {}),
  };

  const rows = await prisma.user.findMany({
    where,
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: take + 1,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    select: adminUserSelect,
  });

  const hasMore = rows.length > take;
  const page = hasMore ? rows.slice(0, take) : rows;
  return {
    users: page.map(toAdminShape),
    nextCursor: hasMore ? page[page.length - 1].id : null,
  };
}

/** Set a user ACTIVE or SUSPENDED. 404 if the user does not exist. */
export async function setUserStatus(userId, status) {
  if (!SETTABLE_STATUSES.includes(status)) {
    throw httpError(400, 'INVALID_STATUS', `status must be one of ${SETTABLE_STATUSES.join(', ')}.`);
  }
  const existing = await prisma.user.findUnique({ where: { id: userId }, select: { id: true } });
  if (!existing) throw httpError(404, 'USER_NOT_FOUND', 'User not found.');

  const user = await prisma.user.update({
    where: { id: userId },
    data: { status },
    select: adminUserSelect,
  });
  return { user: toAdminShape(user) };
}
