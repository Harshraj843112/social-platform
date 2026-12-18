import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  discoveryFilterSchema,
  ageRangeToDobRange,
  publicAge,
  isMutualMatch,
  assertCanLike,
} from './discovery.js';

describe('discoveryFilterSchema', () => {
  it('accepts a full valid filter', () => {
    const f = discoveryFilterSchema.parse({
      ageMin: 21,
      ageMax: 35,
      gender: 'female',
      languages: ['hindi', 'english'],
      interests: ['music'],
      city: 'Pune',
      onlineOnly: true,
      limit: 10,
      cursor: 'abc',
    });
    assert.equal(f.ageMin, 21);
    assert.equal(f.ageMax, 35);
    assert.equal(f.onlineOnly, true);
    assert.equal(f.limit, 10);
    assert.deepEqual(f.languages, ['hindi', 'english']);
  });

  it('applies adult defaults for an empty filter', () => {
    const f = discoveryFilterSchema.parse({});
    assert.equal(f.ageMin, 18);
    assert.equal(f.ageMax, 99);
    assert.equal(f.onlineOnly, false);
    assert.equal(f.limit, 20);
  });

  it('rejects ageMin greater than ageMax', () => {
    assert.throws(() => discoveryFilterSchema.parse({ ageMin: 40, ageMax: 30 }));
  });

  it('rejects a sub-18 age', () => {
    assert.throws(() => discoveryFilterSchema.parse({ ageMin: 17 }));
    assert.throws(() => discoveryFilterSchema.parse({ ageMax: 10 }));
  });

  it('clamps limit to the maximum page size', () => {
    assert.equal(discoveryFilterSchema.parse({ limit: 100 }).limit, 50);
    assert.equal(discoveryFilterSchema.parse({ limit: 0 }).limit, 1);
  });

  it('coerces string booleans for onlineOnly', () => {
    assert.equal(discoveryFilterSchema.parse({ onlineOnly: 'true' }).onlineOnly, true);
    assert.equal(discoveryFilterSchema.parse({ onlineOnly: 'false' }).onlineOnly, false);
    assert.equal(discoveryFilterSchema.parse({ onlineOnly: true }).onlineOnly, true);
  });

  it('coerces numeric strings (query params) for ages and limit', () => {
    const f = discoveryFilterSchema.parse({ ageMin: '25', ageMax: '30', limit: '5' });
    assert.equal(f.ageMin, 25);
    assert.equal(f.ageMax, 30);
    assert.equal(f.limit, 5);
  });
});

describe('ageRangeToDobRange', () => {
  const now = new Date(2026, 5, 15, 12, 0, 0); // 15 Jun 2026, local time

  it('produces DOB bounds whose ages match the requested range', () => {
    const { dobFrom, dobTo } = ageRangeToDobRange(18, 25, now);
    assert.equal(publicAge(dobTo, now), 18); // latest DOB allowed -> youngest age
    assert.equal(publicAge(dobFrom, now), 25); // earliest DOB allowed -> oldest age
  });

  it('excludes the day just outside each bound', () => {
    const { dobFrom, dobTo } = ageRangeToDobRange(18, 25, now);
    const dayMs = 24 * 60 * 60 * 1000;
    assert.equal(publicAge(new Date(dobTo.getTime() + dayMs), now), 17); // one day younger
    assert.equal(publicAge(new Date(dobFrom.getTime() - dayMs), now), 26); // one day older
  });

  it('handles a single-age range', () => {
    const { dobFrom, dobTo } = ageRangeToDobRange(30, 30, now);
    assert.equal(publicAge(dobFrom, now), 30);
    assert.equal(publicAge(dobTo, now), 30);
  });

  it('throws on non-integer or inverted input', () => {
    assert.throws(() => ageRangeToDobRange(18.5, 25, now));
    assert.throws(() => ageRangeToDobRange(30, 20, now));
  });
});

describe('publicAge', () => {
  const now = new Date(2026, 5, 15, 12, 0, 0);

  it('returns whole years for a valid DOB', () => {
    assert.equal(publicAge(new Date(2000, 5, 15), now), 26);
    assert.equal(publicAge(new Date(2000, 5, 16), now), 25); // birthday is tomorrow
  });

  it('returns NaN for invalid input (never throws)', () => {
    assert.ok(Number.isNaN(publicAge(null, now)));
    assert.ok(Number.isNaN(publicAge('not-a-date', now)));
  });
});

describe('isMutualMatch', () => {
  it('is true only when both sides liked', () => {
    assert.equal(isMutualMatch(true, true), true);
    assert.equal(isMutualMatch(true, false), false);
    assert.equal(isMutualMatch(false, false), false);
    assert.equal(isMutualMatch(null, { id: 1 }), false);
    assert.equal(isMutualMatch({ id: 1 }, { id: 2 }), true);
  });
});

describe('assertCanLike', () => {
  it('allows liking another user', () => {
    assert.equal(assertCanLike('user_a', 'user_b'), true);
  });

  it('rejects a self-like', () => {
    assert.throws(() => assertCanLike('user_a', 'user_a'), /your own profile/);
  });

  it('rejects empty or non-string ids', () => {
    assert.throws(() => assertCanLike('', 'user_b'));
    assert.throws(() => assertCanLike('user_a', ''));
    assert.throws(() => assertCanLike(null, 'user_b'));
  });
});
