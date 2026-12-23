import { z } from 'zod';
import { prisma } from './prisma.js';
import { httpError } from '../middleware/error.js';

// Host verification + availability.
//
// A CUSTOMER applies to become a verified host; the profile moves UNVERIFIED →
// PENDING. An admin then VERIFIES (which also promotes the account to the HOST
// role) or REJECTS the application. Only a verified HOST can mark themselves
// available to receive calls. Everything is scoped to the authenticated user id
// (never a body id), and the admin views expose only public applicant fields.

export const availabilitySchema = z.object({ isAvailable: z.boolean() });
export const decisionSchema = z.object({ decision: z.enum(['VERIFIED', 'REJECTED']) });

const applicantSelect = {
  id: true,
  displayName: true,
  createdAt: true,
  profile: {
    select: { avatarUrl: true, city: true, languages: true, verificationRequestedAt: true },
  },
};

function clampLimit(limit, fallback = 20, max = 50) {
  return Math.min(Math.max(Math.trunc(Number(limit)) || fallback, 1), max);
}

function toApplicant(user) {
  return {
    userId: user.id,
    displayName: user.displayName,
    joinedAt: user.createdAt,
    avatarUrl: user.profile?.avatarUrl ?? null,
    city: user.profile?.city ?? null,
    languages: user.profile?.languages ?? [],
    requestedAt: user.profile?.verificationRequestedAt ?? null,
  };
}

/** The signed-in user's host state, for the "become a host" screen. */
export async function getHostStatus(userId) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { role: true, profile: { select: { verificationStatus: true, isAvailable: true } } },
  });
  if (!user) throw httpError(404, 'USER_NOT_FOUND', 'User not found.');
  return {
    role: user.role,
    isHost: user.role === 'HOST',
    verificationStatus: user.profile?.verificationStatus ?? 'UNVERIFIED',
    isAvailable: user.profile?.isAvailable ?? false,
  };
}

/**
 * Apply to become a verified host: UNVERIFIED/REJECTED → PENDING. Idempotent while
 * already PENDING. Refused for an existing HOST or ADMIN.
 */
export async function applyForHost(userId) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { role: true, profile: { select: { verificationStatus: true } } },
  });
  if (!user) throw httpError(404, 'USER_NOT_FOUND', 'User not found.');
  if (user.role !== 'CUSTOMER') {
    throw httpError(409, 'ALREADY_HOST', 'This account is already a host.');
  }
  const status = user.profile?.verificationStatus ?? 'UNVERIFIED';
  if (status === 'PENDING') return { verificationStatus: 'PENDING' }; // idempotent
  if (status === 'VERIFIED') throw httpError(409, 'ALREADY_VERIFIED', 'Already verified.');

  await prisma.profile.update({
    where: { userId },
    data: { verificationStatus: 'PENDING', verificationRequestedAt: new Date() },
  });
  return { verificationStatus: 'PENDING' };
}

/** A verified host opens/closes their availability to receive calls. HOST only. */
export async function setAvailability(userId, isAvailable) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { role: true, profile: { select: { verificationStatus: true } } },
  });
  if (!user) throw httpError(404, 'USER_NOT_FOUND', 'User not found.');
  if (user.role !== 'HOST' || user.profile?.verificationStatus !== 'VERIFIED') {
    throw httpError(403, 'NOT_A_HOST', 'Only a verified host can set availability.');
  }
  await prisma.profile.update({ where: { userId }, data: { isAvailable } });
  return { isAvailable };
}

/** Admin: pending host applications, oldest-request first, keyset-paginated. */
export async function listHostApplications({ cursor, limit } = {}) {
  const take = clampLimit(limit);
  const rows = await prisma.user.findMany({
    where: { profile: { verificationStatus: 'PENDING' } },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    take: take + 1,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    select: applicantSelect,
  });
  const hasMore = rows.length > take;
  const page = hasMore ? rows.slice(0, take) : rows;
  return {
    applications: page.map(toApplicant),
    nextCursor: hasMore ? page[page.length - 1].id : null,
  };
}

/**
 * Admin: decide a pending application. VERIFIED promotes the account to HOST and
 * marks the profile verified (one transaction); REJECTED marks it rejected. Only a
 * PENDING application can be decided (409 otherwise). 404 if the user is gone.
 */
export async function decideHostApplication(userId, decision) {
  if (decision !== 'VERIFIED' && decision !== 'REJECTED') {
    throw httpError(400, 'INVALID_DECISION', 'decision must be VERIFIED or REJECTED.');
  }
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { role: true, profile: { select: { verificationStatus: true } } },
  });
  if (!user || !user.profile) throw httpError(404, 'USER_NOT_FOUND', 'Applicant not found.');
  if (user.profile.verificationStatus !== 'PENDING') {
    throw httpError(409, 'NOT_PENDING', 'This application is not awaiting a decision.');
  }

  await prisma.$transaction(async (tx) => {
    await tx.profile.update({ where: { userId }, data: { verificationStatus: decision } });
    if (decision === 'VERIFIED') {
      await tx.user.update({ where: { id: userId }, data: { role: 'HOST' } });
    }
  });
  return { userId, verificationStatus: decision, role: decision === 'VERIFIED' ? 'HOST' : user.role };
}
