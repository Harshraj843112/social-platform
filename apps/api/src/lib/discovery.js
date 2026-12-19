import { prisma } from './prisma.js';
import { ageRangeToDobRange } from '@social-platform/shared';

// Discovery query layer (Phase 3, read-only). Builds a Prisma WHERE from a
// validated filter and returns ACTIVE users other than the viewer, newest first,
// keyset-paginated by id — the same cursor pattern as the wallet ledger list, so
// a wide result set never loads the whole table. Privacy: dateOfBirth is used
// ONLY to build the age bound here; the controller never returns it (it maps to
// publicAge). No new models and no schema change — this reads existing
// User/Profile rows.

/**
 * Users matching a validated discovery filter, excluding the viewer.
 * `filter` is the parsed discoveryFilterSchema shape (ages, optional gender/city/
 * languages/interests, limit, cursor). Returns { rows, nextCursor }; each row
 * carries its joined profile. `onlineOnly` is intentionally ignored for now —
 * there is no lastSeen/presence column in the schema yet, so honouring it would
 * require faking online status. TODO: apply it once a lastSeenAt column exists.
 */
export async function findDiscoverableUsers(viewerId, filter) {
  const { ageMin, ageMax, gender, languages, interests, city, limit, cursor } = filter;
  const { dobFrom, dobTo } = ageRangeToDobRange(ageMin, ageMax);

  const profileWhere = {
    ...(gender ? { gender } : {}),
    ...(city ? { city } : {}),
    ...(languages?.length ? { languages: { hasSome: languages } } : {}),
    ...(interests?.length ? { interests: { hasSome: interests } } : {}),
  };

  const where = {
    status: 'ACTIVE',
    id: { not: viewerId },
    dateOfBirth: { gte: dobFrom, lte: dobTo },
    // Hide anyone blocked in EITHER direction — a block cuts visibility both ways.
    NOT: {
      OR: [
        { blocksReceived: { some: { blockerId: viewerId } } }, // viewer blocked them
        { blocksMade: { some: { blockedId: viewerId } } }, // they blocked viewer
      ],
    },
    ...(Object.keys(profileWhere).length ? { profile: { is: profileWhere } } : {}),
  };

  const rows = await prisma.user.findMany({
    where,
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: limit + 1, // one extra row tells us whether a next page exists
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    select: {
      id: true,
      displayName: true,
      dateOfBirth: true, // used only for publicAge in the controller; never returned
      createdAt: true,
      profile: {
        select: {
          gender: true,
          city: true,
          languages: true,
          interests: true,
          avatarUrl: true,
          verificationStatus: true,
        },
      },
    },
  });

  const hasMore = rows.length > limit;
  const page = hasMore ? rows.slice(0, limit) : rows;
  return { rows: page, nextCursor: hasMore ? page[page.length - 1].id : null };
}
