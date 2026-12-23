import { prisma } from './prisma.js';

// Self-service account deletion. This is a SOFT delete: the User row is kept
// (status = DELETED, deletedAt set) so the append-only ledger, call history and
// withdrawal audit trail stay intact and referentially valid. A DELETED user is
// filtered out of discovery (status = 'ACTIVE' only) and cannot sign in again
// (all refresh sessions are revoked here, and login checks the status).
//
// The row is retained for audit, but the account is made non-discoverable and
// its presence hidden so nothing of it surfaces to other members.

/**
 * Delete the signed-in user's own account. Scoped to userId from the session
 * (never a body id), so one user can never delete another (IDOR-safe).
 * Idempotent: deleting an already-deleted account is a no-op, not an error.
 * Returns { alreadyDeleted } so the caller can tailor the response.
 */
export async function deleteOwnAccount(userId) {
  return prisma.$transaction(async (tx) => {
    const user = await tx.user.findUnique({ where: { id: userId }, select: { status: true } });
    if (!user) return { alreadyDeleted: false, notFound: true };
    if (user.status === 'DELETED') return { alreadyDeleted: true };

    await tx.user.update({
      where: { id: userId },
      data: { status: 'DELETED', deletedAt: new Date() },
    });
    // Stop surfacing the person anywhere, even where a query ignores status.
    await tx.profile.updateMany({
      where: { userId },
      data: { discoverable: false, isAvailable: false, showOnlineStatus: false },
    });
    // Revoke every live refresh session so the account cannot be used again.
    await tx.session.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    return { alreadyDeleted: false };
  });
}
