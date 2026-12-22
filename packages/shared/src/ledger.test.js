import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  LEDGER_BUCKETS,
  LEDGER_TYPES,
  LEDGER_TYPE_META,
  signedAmountFor,
  resolveBucket,
  applyDelta,
  reconcileBucket,
  validateRecharge,
  splitEarning,
  buildIdempotencyKey,
  isDuplicateKey,
  DEFAULT_MIN_RECHARGE_MINOR,
  DEFAULT_PLATFORM_PERCENT,
} from './ledger.js';

describe('ledger type metadata', () => {
  it('maps every type to the expected bucket and sign', () => {
    assert.deepEqual(LEDGER_TYPE_META[LEDGER_TYPES.RECHARGE], {
      bucket: LEDGER_BUCKETS.PURCHASED,
      sign: 1,
    });
    assert.deepEqual(LEDGER_TYPE_META[LEDGER_TYPES.CALL_CHARGE], {
      bucket: LEDGER_BUCKETS.PURCHASED,
      sign: -1,
    });
    assert.deepEqual(LEDGER_TYPE_META[LEDGER_TYPES.CALL_REFUND], {
      bucket: LEDGER_BUCKETS.PURCHASED,
      sign: 1,
    });
    assert.deepEqual(LEDGER_TYPE_META[LEDGER_TYPES.CALL_EARNING], {
      bucket: LEDGER_BUCKETS.EARNINGS,
      sign: 1,
    });
    assert.deepEqual(LEDGER_TYPE_META[LEDGER_TYPES.GIFT_SENT], {
      bucket: LEDGER_BUCKETS.PURCHASED,
      sign: -1,
    });
    assert.deepEqual(LEDGER_TYPE_META[LEDGER_TYPES.GIFT_RECEIVED], {
      bucket: LEDGER_BUCKETS.EARNINGS,
      sign: 1,
    });
    assert.deepEqual(LEDGER_TYPE_META[LEDGER_TYPES.PAYOUT], {
      bucket: LEDGER_BUCKETS.EARNINGS,
      sign: -1,
    });
    assert.deepEqual(LEDGER_TYPE_META[LEDGER_TYPES.PROMO_CREDIT], {
      bucket: LEDGER_BUCKETS.PROMO,
      sign: 1,
    });
    assert.deepEqual(LEDGER_TYPE_META[LEDGER_TYPES.PREMIUM_PURCHASE], {
      bucket: LEDGER_BUCKETS.PURCHASED,
      sign: -1,
    });
    assert.deepEqual(LEDGER_TYPE_META[LEDGER_TYPES.ADJUSTMENT], { bucket: null, sign: 0 });
  });

  it('covers all ten schema types', () => {
    // Ten: Phase 4 added CALL_EARNING; the premium feature added PREMIUM_PURCHASE
    // (a PURCHASED-bucket debit for a mock subscription).
    assert.equal(Object.keys(LEDGER_TYPE_META).length, 10);
    assert.equal(Object.keys(LEDGER_TYPES).length, 10);
  });
});

describe('signedAmountFor', () => {
  it('credits are positive, debits are negative', () => {
    assert.equal(signedAmountFor(LEDGER_TYPES.RECHARGE, 1000), 1000);
    assert.equal(signedAmountFor(LEDGER_TYPES.PROMO_CREDIT, 250), 250);
    assert.equal(signedAmountFor(LEDGER_TYPES.CALL_CHARGE, 300), -300);
    assert.equal(signedAmountFor(LEDGER_TYPES.PAYOUT, 50000), -50000);
  });

  it('a zero magnitude yields zero', () => {
    assert.equal(signedAmountFor(LEDGER_TYPES.RECHARGE, 0), 0);
  });

  it('throws for ADJUSTMENT (no fixed direction)', () => {
    assert.throws(() => signedAmountFor(LEDGER_TYPES.ADJUSTMENT, 100), /no fixed direction/);
  });

  it('throws for a negative magnitude or unknown type or non-integer', () => {
    assert.throws(() => signedAmountFor(LEDGER_TYPES.RECHARGE, -1), RangeError);
    assert.throws(() => signedAmountFor('NOPE', 100), RangeError);
    assert.throws(() => signedAmountFor(LEDGER_TYPES.RECHARGE, 1.5), TypeError);
  });
});

describe('resolveBucket', () => {
  it('returns the fixed bucket for fixed-direction types', () => {
    assert.equal(resolveBucket(LEDGER_TYPES.RECHARGE), LEDGER_BUCKETS.PURCHASED);
    assert.equal(resolveBucket(LEDGER_TYPES.PAYOUT), LEDGER_BUCKETS.EARNINGS);
    assert.equal(resolveBucket(LEDGER_TYPES.PROMO_CREDIT), LEDGER_BUCKETS.PROMO);
  });

  it('requires a valid explicit bucket for ADJUSTMENT', () => {
    assert.equal(
      resolveBucket(LEDGER_TYPES.ADJUSTMENT, LEDGER_BUCKETS.EARNINGS),
      LEDGER_BUCKETS.EARNINGS,
    );
    assert.throws(() => resolveBucket(LEDGER_TYPES.ADJUSTMENT), /explicit bucket/);
    assert.throws(() => resolveBucket(LEDGER_TYPES.ADJUSTMENT, 'NONSENSE'), /explicit bucket/);
  });

  it('throws for an unknown type', () => {
    assert.throws(() => resolveBucket('NOPE'), RangeError);
  });
});

describe('applyDelta — balances never go negative', () => {
  it('credits raise and debits lower the balance', () => {
    assert.equal(applyDelta(1000, 500), 1500);
    assert.equal(applyDelta(1000, -400), 600);
  });

  it('a debit down to exactly zero is allowed', () => {
    assert.equal(applyDelta(1000, -1000), 0);
    assert.equal(applyDelta(0, 0), 0);
  });

  it('a debit larger than the balance throws', () => {
    assert.throws(() => applyDelta(1000, -1001), /insufficient balance/);
    assert.throws(() => applyDelta(0, -1), /insufficient balance/);
  });

  it('handles very large sums within safe-integer range', () => {
    const big = 1_000_000_000_000; // ₹10 billion in paise
    assert.equal(applyDelta(big, big), 2 * big);
    assert.equal(applyDelta(big, -big), 0);
  });

  it('rejects non-integer or negative starting balances', () => {
    assert.throws(() => applyDelta(10.5, 1), TypeError);
    assert.throws(() => applyDelta(10, 1.5), TypeError);
    assert.throws(() => applyDelta(-5, 10), RangeError);
  });
});

describe('reconcileBucket', () => {
  it('replays a valid sequence and returns the final balance', () => {
    const entries = [
      { amountMinor: 1000, balanceAfterMinor: 1000 }, // recharge
      { amountMinor: -300, balanceAfterMinor: 700 }, // call charge
      { amountMinor: -700, balanceAfterMinor: 0 }, // call charge to zero
      { amountMinor: 500, balanceAfterMinor: 500 }, // refund
    ];
    assert.deepEqual(reconcileBucket(entries), { finalBalanceMinor: 500, entryCount: 4 });
  });

  it('an empty ledger reconciles to zero', () => {
    assert.deepEqual(reconcileBucket([]), { finalBalanceMinor: 0, entryCount: 0 });
  });

  it('detects a tampered balanceAfterMinor', () => {
    const entries = [
      { amountMinor: 1000, balanceAfterMinor: 1000 },
      { amountMinor: -300, balanceAfterMinor: 650 }, // wrong: should be 700
    ];
    assert.throws(() => reconcileBucket(entries), /inconsistency at index 1/);
  });

  it('detects a sequence that would go negative', () => {
    const entries = [
      { amountMinor: 100, balanceAfterMinor: 100 },
      { amountMinor: -200, balanceAfterMinor: -100 },
    ];
    assert.throws(() => reconcileBucket(entries), /negative at index 1/);
  });

  it('rejects malformed input', () => {
    assert.throws(() => reconcileBucket('nope'), TypeError);
    assert.throws(() => reconcileBucket([null]), TypeError);
    assert.throws(() => reconcileBucket([{ amountMinor: 1.5, balanceAfterMinor: 1 }]), TypeError);
  });
});

describe('validateRecharge', () => {
  it('accepts an amount at or above the minimum', () => {
    assert.equal(validateRecharge(DEFAULT_MIN_RECHARGE_MINOR), true);
    assert.equal(validateRecharge(DEFAULT_MIN_RECHARGE_MINOR + 1), true);
    assert.equal(validateRecharge(5000), true);
  });

  it('rejects an amount below the minimum', () => {
    assert.throws(() => validateRecharge(DEFAULT_MIN_RECHARGE_MINOR - 1), /below the minimum/);
  });

  it('rejects zero or negative amounts', () => {
    assert.throws(() => validateRecharge(0), /must be positive/);
    assert.throws(() => validateRecharge(-100), /must be positive/);
  });

  it('respects a custom minimum', () => {
    assert.equal(validateRecharge(200, 200), true);
    assert.throws(() => validateRecharge(199, 200), /below the minimum/);
  });

  it('rejects non-integer input', () => {
    assert.throws(() => validateRecharge(100.5), TypeError);
  });
});

describe('splitEarning — no money lost or created', () => {
  it('uses the default platform percent (30)', () => {
    assert.equal(DEFAULT_PLATFORM_PERCENT, 30);
    const { platformMinor, hostMinor } = splitEarning(1000);
    assert.equal(platformMinor, 300);
    assert.equal(hostMinor, 700);
    assert.equal(platformMinor + hostMinor, 1000);
  });

  it('platform + host always sums back to gross, both non-negative, across many values', () => {
    for (let gross = 0; gross <= 2000; gross += 1) {
      for (const pct of [0, 1, 15, 30, 33, 50, 66, 70, 99, 100]) {
        const { platformMinor, hostMinor } = splitEarning(gross, pct);
        assert.equal(platformMinor + hostMinor, gross, `gross=${gross} pct=${pct}`);
        assert.ok(platformMinor >= 0 && hostMinor >= 0, `gross=${gross} pct=${pct}`);
      }
    }
  });

  it('a very large gross still balances exactly', () => {
    const gross = 999_999_999;
    const { platformMinor, hostMinor } = splitEarning(gross, 33);
    assert.equal(platformMinor + hostMinor, gross);
  });
});

describe('idempotency keys', () => {
  it('builds a stable key, with and without a step', () => {
    assert.equal(buildIdempotencyKey('call', 'c123'), 'call:c123');
    assert.equal(buildIdempotencyKey('call', 'c123', 'host-credit'), 'call:c123:host-credit');
    // Stable: same inputs -> same key.
    assert.equal(buildIdempotencyKey('recharge', 'r9'), buildIdempotencyKey('recharge', 'r9'));
  });

  it('rejects empty parts', () => {
    assert.throws(() => buildIdempotencyKey('', 'x'), TypeError);
    assert.throws(() => buildIdempotencyKey('call', ''), TypeError);
    assert.throws(() => buildIdempotencyKey('call', 'x', ''), TypeError);
  });

  it('dedupes against a set of seen keys', () => {
    const seen = new Set();
    const key = buildIdempotencyKey('call', 'c1', 'charge');
    assert.equal(isDuplicateKey(seen, key), false);
    seen.add(key);
    assert.equal(isDuplicateKey(seen, key), true);
    // A different step is a different operation.
    assert.equal(isDuplicateKey(seen, buildIdempotencyKey('call', 'c1', 'refund')), false);
  });

  it('requires a Set', () => {
    assert.throws(() => isDuplicateKey(['a'], 'a'), TypeError);
  });
});
