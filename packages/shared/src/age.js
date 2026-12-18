import { MINIMUM_AGE_YEARS } from './constants.js';

// Adult age-gate math. Kept here (not inline at a call site) so the API and the
// web app apply the exact same rule. Calendar-correct: a birthday that has not
// yet occurred this year counts as one year younger. Never throws — a missing or
// malformed date of birth yields a safe "not adult" result rather than an error.

/**
 * Whole years between `dob` and `now`. Accepts a Date, an ISO string or a
 * timestamp. Returns NaN for null/undefined/empty/invalid input.
 */
export function ageFromDob(dob, now = new Date()) {
  if (dob === null || dob === undefined || dob === '') return NaN;
  const birth = dob instanceof Date ? dob : new Date(dob);
  if (Number.isNaN(birth.getTime())) return NaN;
  const ref = now instanceof Date ? now : new Date(now);
  if (Number.isNaN(ref.getTime())) return NaN;

  let age = ref.getFullYear() - birth.getFullYear();
  const monthDiff = ref.getMonth() - birth.getMonth();
  if (monthDiff < 0 || (monthDiff === 0 && ref.getDate() < birth.getDate())) {
    age -= 1;
  }
  return age;
}

/** True only when `dob` is a valid date and the person is at least MINIMUM_AGE_YEARS. */
export function isAdult(dob, now = new Date()) {
  const age = ageFromDob(dob, now);
  return Number.isFinite(age) && age >= MINIMUM_AGE_YEARS;
}
