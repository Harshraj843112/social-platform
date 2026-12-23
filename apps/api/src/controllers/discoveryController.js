import { discoveryFilterSchema, publicAge } from '@social-platform/shared';
import { parseBody } from '../lib/validate.js';
import { findDiscoverableUsers } from '../lib/discovery.js';

// GET /discovery — browse other members (Phase 3). Scoped to req.user.id (set by
// requireAuth); the viewer is always excluded server-side. Response is a PUBLIC
// shape: AGE only (never dateOfBirth), and no email or other identity/contact
// field ever leaves this endpoint.

/** A filter value may arrive as a CSV string or repeated query params → normalize to an array. */
function toArray(value) {
  if (Array.isArray(value)) return value;
  if (typeof value === 'string') {
    return value
      .split(',')
      .map((part) => part.trim())
      .filter(Boolean);
  }
  return undefined;
}

export async function getDiscovery(req, res) {
  const raw = { ...req.query };
  const languages = toArray(req.query.languages);
  const interests = toArray(req.query.interests);
  if (languages) raw.languages = languages;
  else delete raw.languages;
  if (interests) raw.interests = interests;
  else delete raw.interests;

  const filter = parseBody(discoveryFilterSchema, raw);
  const { rows, nextCursor } = await findDiscoverableUsers(req.user.id, filter);

  const profiles = rows.map((user) => ({
    id: user.id,
    displayName: user.displayName,
    age: publicAge(user.dateOfBirth),
    gender: user.profile?.gender ?? null,
    city: user.profile?.city ?? null,
    languages: user.profile?.languages ?? [],
    interests: user.profile?.interests ?? [],
    avatarUrl: user.profile?.avatarUrl ?? null,
    verificationStatus: user.profile?.verificationStatus ?? 'UNVERIFIED',
    isAvailable: user.profile?.isAvailable ?? false, // verified host open to calls
    audioRateMinor: user.profile?.audioRatePerMinuteMinor ?? null, // host's own rate, if set
    videoRateMinor: user.profile?.videoRatePerMinuteMinor ?? null,
    // Presence only when the member allows it; a privacy opt-out hides online/last-seen.
    lastSeenAt: (user.profile?.showOnlineStatus ?? true) ? user.lastSeenAt : null,
    isPremium: Boolean(user.premiumUntil) && new Date(user.premiumUntil).getTime() > Date.now(),
  }));

  res.json({ profiles, nextCursor });
}
