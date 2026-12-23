import { prisma } from './prisma.js';
import { ageRangeToDobRange, DEFAULT_ONLINE_WINDOW_SECONDS } from '@social-platform/shared';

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
 * carries its joined profile. `onlineOnly` filters to users seen within the
 * shared online window (lastSeenAt recent), so a wide result set still pages in
 * the database.
 */
export async function findDiscoverableUsers(viewerId, filter) {
  const { ageMin, ageMax, gender, languages, interests, city, limit, cursor, onlineOnly } = filter;
  const { dobFrom, dobTo } = ageRangeToDobRange(ageMin, ageMax);
  const onlineSince = new Date(Date.now() - DEFAULT_ONLINE_WINDOW_SECONDS * 1000);

  const profileWhere = {
    discoverable: true, // respect the privacy opt-out; always applied
    ...(gender ? { gender } : {}),
    ...(city ? { city } : {}),
    ...(languages?.length ? { languages: { hasSome: languages } } : {}),
    ...(interests?.length ? { interests: { hasSome: interests } } : {}),
  };

  const where = {
    status: 'ACTIVE',
    id: { not: viewerId },
    dateOfBirth: { gte: dobFrom, lte: dobTo },
    ...(onlineOnly ? { lastSeenAt: { gte: onlineSince } } : {}),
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
      lastSeenAt: true, // presence only (online/last-seen); not sensitive
      premiumUntil: true, // drives the public "Premium" badge (derived, not the date)
      createdAt: true,
      profile: {
        select: {
          gender: true,
          city: true,
          languages: true,
          interests: true,
          avatarUrl: true,
          verificationStatus: true,
          isAvailable: true,
          showOnlineStatus: true, // when false, the controller hides presence
          audioRatePerMinuteMinor: true, // a host's own rate (null = platform default)
          videoRatePerMinuteMinor: true,
        },
      },
    },
  });

  const hasMore = rows.length > limit;
  const page = hasMore ? rows.slice(0, limit) : rows;
  return { rows: page, nextCursor: hasMore ? page[page.length - 1].id : null };
}
