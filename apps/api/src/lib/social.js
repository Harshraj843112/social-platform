import { prisma } from './prisma.js';
import { httpError } from '../middleware/error.js';
import {
  assertCanLike,
  isMutualMatch,
  publicAge,
  assertCanBlock,
  assertNotSelf,
} from '@social-platform/shared';

// Phase 3 social graph (likes/mutual match, block, report) — the DB boundary.
// Domain rules (no self-like/block/report, mutual-match derivation, block-both-
// ways) come from @social-platform/shared so the web app mirrors them. Every
// action is scoped to the acting user's id from the session; the target id is
// validated against an ACTIVE user, and a block in EITHER direction stops a like.

/** The target must exist and be ACTIVE, else 404 (never reveal more). */
async function assertActiveTarget(targetId) {
  const target = await prisma.user.findUnique({
    where: { id: targetId },
    select: { status: true },
  });
  if (!target || target.status !== 'ACTIVE') {
    throw httpError(404, 'USER_NOT_FOUND', 'That user is not available.');
  }
}

/** Refuse if either user has blocked the other. */
async function assertNotBlocked(aId, bId) {
  const block = await prisma.block.findFirst({
    where: {
      OR: [
        { blockerId: aId, blockedId: bId },
        { blockerId: bId, blockedId: aId },
      ],
    },
    select: { id: true },
  });
  if (block) throw httpError(403, 'BLOCKED', 'You cannot interact with this user.');
}

/** Translate a shared-rule throw into a 400 (keeping the original as the cause). */
function badRequest(code, error) {
  const err = httpError(400, code, error.message);
  err.cause = error;
  return err;
}

/** Like a user (idempotent). Returns whether this created a mutual match. */
export async function likeUser(likerId, likedId) {
  try {
    assertCanLike(likerId, likedId);
  } catch (error) {
    throw badRequest('INVALID_LIKE', error);
  }
  await assertActiveTarget(likedId);
  await assertNotBlocked(likerId, likedId);

  await prisma.like.upsert({
    where: { likerId_likedId: { likerId, likedId } },
    create: { likerId, likedId },
    update: {}, // re-liking is a no-op, never a duplicate
  });

  const reciprocal = await prisma.like.findUnique({
    where: { likerId_likedId: { likerId: likedId, likedId: likerId } },
    select: { id: true },
  });
  return { liked: true, match: isMutualMatch(true, Boolean(reciprocal)) };
}

/** Remove a like (idempotent — unliking what was never liked is fine). */
export async function unlikeUser(likerId, likedId) {
  await prisma.like.deleteMany({ where: { likerId, likedId } });
  return { liked: false };
}

/**
 * Mutual matches for a user: people the user liked who also liked the user back,
 * excluding anyone blocked either way and non-ACTIVE accounts. Newest-like first,
 * keyset-paginated by the Like id. Public shape only (age, never DOB).
 */
export async function listMatches(userId, { cursor, limit } = {}) {
  const take = Math.min(Math.max(Math.trunc(Number(limit)) || 20, 1), 50);
  const rows = await prisma.like.findMany({
    where: {
      likerId: userId,
      liked: {
        status: 'ACTIVE',
        likesGiven: { some: { likedId: userId } }, // the other side liked me back
        NOT: {
          OR: [
            { blocksReceived: { some: { blockerId: userId } } }, // I blocked them
            { blocksMade: { some: { blockedId: userId } } }, // they blocked me
          ],
        },
      },
    },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: take + 1,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    select: {
      id: true, // Like id — the pagination cursor
      liked: {
        select: {
          id: true,
          displayName: true,
          dateOfBirth: true,
          profile: {
            select: { city: true, gender: true, avatarUrl: true, verificationStatus: true },
          },
        },
      },
    },
  });

  const hasMore = rows.length > take;
  const page = hasMore ? rows.slice(0, take) : rows;
  const matches = page.map((row) => ({
    id: row.liked.id,
    displayName: row.liked.displayName,
    age: publicAge(row.liked.dateOfBirth),
    city: row.liked.profile?.city ?? null,
    gender: row.liked.profile?.gender ?? null,
    avatarUrl: row.liked.profile?.avatarUrl ?? null,
    verificationStatus: row.liked.profile?.verificationStatus ?? 'UNVERIFIED',
  }));
  return { matches, nextCursor: hasMore ? page[page.length - 1].id : null };
}

/** Block a user (idempotent). */
export async function blockUser(blockerId, blockedId) {
  try {
    assertCanBlock(blockerId, blockedId);
  } catch (error) {
    throw badRequest('INVALID_BLOCK', error);
  }
  await assertActiveTarget(blockedId);
  await prisma.block.upsert({
    where: { blockerId_blockedId: { blockerId, blockedId } },
    create: { blockerId, blockedId },
    update: {},
  });
  return { blocked: true };
}

/** Unblock a user (idempotent). */
export async function unblockUser(blockerId, blockedId) {
  await prisma.block.deleteMany({ where: { blockerId, blockedId } });
  return { blocked: false };
}

/** The users this user has blocked (capped list; blocking is rare per user). */
export async function listBlocks(userId) {
  const rows = await prisma.block.findMany({
    where: { blockerId: userId },
    orderBy: { createdAt: 'desc' },
    take: 100,
    select: {
      blocked: { select: { id: true, displayName: true, profile: { select: { avatarUrl: true } } } },
    },
  });
  return {
    blocks: rows.map((row) => ({
      id: row.blocked.id,
      displayName: row.blocked.displayName,
      avatarUrl: row.blocked.profile?.avatarUrl ?? null,
    })),
  };
}

/** File an abuse report (kept as a safety record; never a self-report). */
export async function reportUser(reporterId, { targetUserId, reason, note }) {
  try {
    assertNotSelf(reporterId, targetUserId);
  } catch (error) {
    throw badRequest('INVALID_REPORT', error);
  }
  await assertActiveTarget(targetUserId);
  const report = await prisma.report.create({
    data: { reporterId, reportedId: targetUserId, reason, detail: note ?? null },
    select: { id: true, status: true, createdAt: true },
  });
  return { report };
}
