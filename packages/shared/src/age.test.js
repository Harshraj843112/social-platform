import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { ageFromDob, isAdult } from './age.js';
import { MINIMUM_AGE_YEARS } from './constants.js';

describe('age-gate (ageFromDob / isAdult)', () => {
  // Fixed reference "today" built from local components so it lines up with the
  // local getFullYear/getMonth/getDate math in age.js. 15 June 2026.
  const now = new Date(2026, 5, 15);
  const yearsAgo = (y, monthOffset = 0, dayOffset = 0) =>
    new Date(now.getFullYear() - y, now.getMonth() + monthOffset, now.getDate() + dayOffset);

  it('counts a birthday already passed this year', () => {
    assert.equal(ageFromDob(new Date(2000, 0, 1), now), 26);
  });

  it("subtracts a year when this year's birthday has not happened yet", () => {
    assert.equal(ageFromDob(new Date(2000, 11, 31), now), 25);
  });

  it('treats the 18th birthday falling exactly today as adult', () => {
    const dob = yearsAgo(MINIMUM_AGE_YEARS);
    assert.equal(ageFromDob(dob, now), 18);
    assert.equal(isAdult(dob, now), true);
  });

  it('treats an 18th birthday one day away as NOT adult', () => {
    const dob = yearsAgo(MINIMUM_AGE_YEARS, 0, 1); // birthday is tomorrow
    assert.equal(ageFromDob(dob, now), 17);
    assert.equal(isAdult(dob, now), false);
  });

  it('a 17-year-old is not adult; a 40-year-old is', () => {
    assert.equal(isAdult(yearsAgo(17), now), false);
    assert.equal(isAdult(yearsAgo(40), now), true);
  });

  it('returns NaN and not-adult for invalid or missing input, never throwing', () => {
    assert.ok(Number.isNaN(ageFromDob('not-a-date', now)));
    assert.ok(Number.isNaN(ageFromDob(undefined, now)));
    assert.ok(Number.isNaN(ageFromDob(null, now)));
    assert.equal(isAdult('not-a-date', now), false);
    assert.equal(isAdult(null, now), false);
    assert.equal(isAdult(undefined, now), false);
  });

  it('accepts an ISO date string', () => {
    assert.equal(isAdult('2000-01-01', now), true);
  });
});
