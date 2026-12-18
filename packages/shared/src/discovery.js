import { z } from 'zod';
import { MINIMUM_AGE_YEARS } from './constants.js';
import { ageFromDob } from './age.js';

// Discovery is privacy-first: callers filter by AGE RANGE and coarse attributes,
// never by date of birth, and results expose AGE, never the underlying DOB.

const MAX_FILTER_AGE = 99; // sane adult upper bound for an age filter
const MAX_DISCOVERY_LIMIT = 50; // largest page the server will return

/** A value that may arrive as a real boolean or the strings 'true'/'false' (query params). */
const booleanish = z
  .union([z.boolean(), z.literal('true'), z.literal('false')])
  .transform((v) => v === true || v === 'true');

/**
 * Validated, defaulted discovery filter, shared by the API (query validation) and
 * the web app (filter UI). Ages are constrained to adults (>= MINIMUM_AGE_YEARS);
 * `limit` is clamped to a safe page size.
 */
export const discoveryFilterSchema = z
  .object({
    ageMin: z.coerce
      .number()
      .int()
      .min(MINIMUM_AGE_YEARS)
      .max(MAX_FILTER_AGE)
      .default(MINIMUM_AGE_YEARS),
    ageMax: z.coerce
      .number()
      .int()
      .min(MINIMUM_AGE_YEARS)
      .max(MAX_FILTER_AGE)
      .default(MAX_FILTER_AGE),
    gender: z.string().trim().min(1).max(40).optional(),
    languages: z.array(z.string().trim().min(1).max(40)).max(20).optional(),
    interests: z.array(z.string().trim().min(1).max(40)).max(30).optional(),
    city: z.string().trim().min(1).max(80).optional(),
    onlineOnly: booleanish.default(false),
    limit: z.coerce
      .number()
      .int()
      .default(20)
      .transform((n) => Math.min(MAX_DISCOVERY_LIMIT, Math.max(1, n))),
    cursor: z.string().min(1).optional(),
  })
  .refine((f) => f.ageMin <= f.ageMax, {
    message: 'ageMin must be less than or equal to ageMax.',
    path: ['ageMin'],
  });

/** Subtract whole years using local calendar fields, matching ageFromDob's rule. */
function subtractYears(date, years) {
  const d = new Date(date.getTime());
  d.setFullYear(d.getFullYear() - years);
  return d;
}

/** Shift a date by whole days on the local calendar. */
function addDays(date, days) {
  const d = new Date(date.getTime());
  d.setDate(d.getDate() + days);
  return d;
}

/**
 * Translate an inclusive age range [ageMin, ageMax] into an inclusive date-of-birth
 * range { dobFrom, dobTo } for a `dateOfBirth >= dobFrom AND dateOfBirth <= dobTo`
 * query, using the same calendar rule as ageFromDob. The DOB is only ever used
 * server-side to build this bound — it is never returned to clients.
 */
export function ageRangeToDobRange(ageMin, ageMax, now = new Date()) {
  if (!Number.isInteger(ageMin) || !Number.isInteger(ageMax)) {
    throw new TypeError('ageMin and ageMax must be integers');
  }
  if (ageMin > ageMax) {
    throw new RangeError('ageMin must be <= ageMax');
  }
  // Oldest requested age is ageMin → born on or before (now - ageMin years).
  const dobTo = subtractYears(now, ageMin);
  // Youngest requested age is ageMax → born on or after the day AFTER
  // (now - (ageMax + 1) years), i.e. just too young to have completed ageMax + 1.
  const dobFrom = addDays(subtractYears(now, ageMax + 1), 1);
  return { dobFrom, dobTo };
}

/** Age to show in discovery results — AGE only, never the date of birth (privacy). */
export function publicAge(dob, now = new Date()) {
  return ageFromDob(dob, now);
}

/** A match exists only when both sides have liked each other. */
export function isMutualMatch(likeAtoB, likeBtoA) {
  return Boolean(likeAtoB) && Boolean(likeBtoA);
}

/** Guard a like: non-empty ids and never a self-like. Returns true, or throws. */
export function assertCanLike(likerId, targetId) {
  if (typeof likerId !== 'string' || likerId.length === 0) {
    throw new TypeError('likerId is required');
  }
  if (typeof targetId !== 'string' || targetId.length === 0) {
    throw new TypeError('targetId is required');
  }
  if (likerId === targetId) {
    throw new Error('You cannot like your own profile.');
  }
  return true;
}
