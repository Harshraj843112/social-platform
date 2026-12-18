import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { toMinor, fromMinor, formatMoney, priceForSeconds, splitCommission } from './money.js';

describe('money minor-unit helpers', () => {
  it('converts major to minor without float drift', () => {
    assert.equal(toMinor(5), 500);
    assert.equal(toMinor(5.01), 501);
    assert.equal(toMinor(0.1 + 0.2), 30); // 0.30000000000000004 -> 30
  });

  it('converts minor back to major', () => {
    assert.equal(fromMinor(500), 5);
    assert.equal(fromMinor(501), 5.01);
  });

  it('rejects non-integer minor units', () => {
    assert.throws(() => fromMinor(5.5), TypeError);
    assert.throws(() => formatMoney(5.5), TypeError);
  });

  it('prices connected seconds proportionally, rounded', () => {
    assert.equal(priceForSeconds(60, 500), 500); // one minute
    assert.equal(priceForSeconds(30, 500), 250); // half a minute
    assert.equal(priceForSeconds(1, 500), 8); // 8.33 -> 8
    assert.equal(priceForSeconds(0, 500), 0); // never charge for zero time
  });

  it('rejects negative or non-integer billing inputs', () => {
    assert.throws(() => priceForSeconds(-1, 500));
    assert.throws(() => priceForSeconds(10, -5));
    assert.throws(() => priceForSeconds(1.5, 500));
  });

  it('splits commission without losing a paisa', () => {
    assert.deepEqual(splitCommission(1000, 30), { platformMinor: 300, hostMinor: 700 });
    const { platformMinor, hostMinor } = splitCommission(999, 30);
    assert.equal(platformMinor + hostMinor, 999); // exact, despite rounding
  });

  it('rejects out-of-range commission percent', () => {
    assert.throws(() => splitCommission(1000, 150), RangeError);
    assert.throws(() => splitCommission(1000, -1), RangeError);
  });

  it('formats INR from minor units', () => {
    assert.ok(formatMoney(500).includes('5'));
  });
});
