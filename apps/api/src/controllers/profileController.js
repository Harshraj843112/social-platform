import { prisma } from '../lib/prisma.js';
import { profileUpdateSchema } from '@social-platform/shared';
import { httpError } from '../middleware/error.js';
import { parseBody } from '../lib/validate.js';
import { deleteOwnAccount } from '../lib/account.js';

// Profile of the authenticated user. Every query is scoped to req.user.id (set
// by requireAuth), never an id from the request body, so one user can never read
// or edit another's profile (IDOR-safe).

export async function getMyProfile(req, res) {
  const profile = await prisma.profile.findUnique({ where: { userId: req.user.id } });
  if (!profile) throw httpError(404, 'PROFILE_NOT_FOUND', 'Profile not found.');
  res.json({ profile });
}

export async function updateMyProfile(req, res) {
  const data = parseBody(profileUpdateSchema, req.body);
  const profile = await prisma.profile.update({
    where: { userId: req.user.id },
    data,
  });
  res.json({ profile });
}

// Self-service account deletion (soft delete; see lib/account.js). Scoped to the
// authed user, so one user can never delete another. The client clears its
// session afterwards; the server has already revoked every refresh session.
export async function deleteMyAccount(req, res) {
  await deleteOwnAccount(req.user.id);
  res.status(204).end();
}
