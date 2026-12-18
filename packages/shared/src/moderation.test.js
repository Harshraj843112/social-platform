import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  REPORT_REASONS,
  reportSchema,
  assertNotSelf,
  assertCanBlock,
  isBlockedEitherWay,
  canInteract,
  filterBlocked,
} from './moderation.js';

describe('reportSchema', () => {
  it('accepts a valid report and trims the note', () => {
    const parsed = reportSchema.parse({
      targetUserId: 'user-2',
      reason: REPORT_REASONS.HARASSMENT,
      note: '  rude messages  ',
    });
    assert.equal(parsed.targetUserId, 'user-2');
    assert.equal(parsed.reason, 'HARASSMENT');
    assert.equal(parsed.note, 'rude messages');
  });

  it('allows an omitted note', () => {
    const parsed = reportSchema.parse({ targetUserId: 'user-2', reason: REPORT_REASONS.SPAM });
    assert.equal(parsed.note, undefined);
  });

  it('rejects an unknown reason', () => {
    assert.equal(reportSchema.safeParse({ targetUserId: 'u', reason: 'NONSENSE' }).success, false);
  });

  it('requires a non-empty targetUserId', () => {
    assert.equal(
      reportSchema.safeParse({ targetUserId: '', reason: REPORT_REASONS.SPAM }).success,
      false,
    );
  });

  it('rejects a note longer than 1000 characters', () => {
    const long = 'x'.repeat(1001);
    assert.equal(
      reportSchema.safeParse({ targetUserId: 'u', reason: REPORT_REASONS.OTHER, note: long })
        .success,
      false,
    );
  });
});

describe('assertNotSelf / assertCanBlock', () => {
  it('throws when reporting or blocking yourself', () => {
    assert.throws(() => assertNotSelf('u1', 'u1'), /yourself/);
    assert.throws(() => assertCanBlock('u1', 'u1'), /yourself/);
  });

  it('does nothing for two different users', () => {
    assert.doesNotThrow(() => assertNotSelf('u1', 'u2'));
    assert.doesNotThrow(() => assertCanBlock('u1', 'u2'));
  });
});

describe('block symmetry', () => {
  const blocks = [{ blockerId: 'A', blockedId: 'B' }];

  it('blocks both directions once A blocks B', () => {
    assert.equal(isBlockedEitherWay('A', 'B', blocks), true);
    assert.equal(isBlockedEitherWay('B', 'A', blocks), true);
    assert.equal(canInteract('A', 'B', blocks), false);
    assert.equal(canInteract('B', 'A', blocks), false);
  });

  it('leaves unrelated users able to interact', () => {
    assert.equal(isBlockedEitherWay('A', 'C', blocks), false);
    assert.equal(canInteract('A', 'C', blocks), true);
    assert.equal(canInteract('C', 'D', blocks), true);
  });
});

describe('filterBlocked', () => {
  const blocks = [
    { blockerId: 'me', blockedId: 'b1' }, // I blocked b1
    { blockerId: 'b2', blockedId: 'me' }, // b2 blocked me
  ];

  it('removes exactly the users blocked either way, keeping the rest', () => {
    const candidates = [{ id: 'b1' }, { id: 'b2' }, { id: 'ok1' }, { id: 'ok2' }];
    const result = filterBlocked('me', candidates, blocks);
    assert.deepEqual(
      result.map((c) => c.id),
      ['ok1', 'ok2'],
    );
  });

  it('returns everyone when there are no blocks', () => {
    const candidates = [{ id: 'x' }, { id: 'y' }];
    assert.equal(filterBlocked('me', candidates, []).length, 2);
  });
});

describe('malformed input is handled safely', () => {
  it('treats non-array blocks as no blocks', () => {
    assert.equal(isBlockedEitherWay('A', 'B', undefined), false);
    assert.equal(isBlockedEitherWay('A', 'B', null), false);
    assert.equal(canInteract('A', 'B', 'nope'), true);
  });

  it('ignores null entries inside the blocks list without throwing', () => {
    const blocks = [null, { blockerId: 'A', blockedId: 'B' }, undefined];
    assert.equal(isBlockedEitherWay('A', 'B', blocks), true);
    assert.equal(isBlockedEitherWay('X', 'Y', blocks), false);
  });

  it('treats non-array candidates as empty', () => {
    assert.deepEqual(filterBlocked('me', null, []), []);
    assert.deepEqual(filterBlocked('me', undefined, []), []);
  });
});
