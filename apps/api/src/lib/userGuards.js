import { prisma } from './prisma.js';
import { httpError } from '../middleware/error.js';

// Shared server-side guards for any user-to-user action (like, block, chat,
// call). Kept in one place so discovery, social and chat enforce exactly the
// same rules and can never drift apart.

/** The target must exist and be ACTIVE, else 404 (never reveal more). */
export async function assertActiveTarget(targetId) {
  const target = await prisma.user.findUnique({
    where: { id: targetId },
    select: { status: true },
  });
  if (!target || target.status !== 'ACTIVE') {
    throw httpError(404, 'USER_NOT_FOUND', 'That user is not available.');
  }
}

/** Refuse if either user has blocked the other. */
export async function assertNotBlocked(aId, bId) {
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
