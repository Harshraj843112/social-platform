import { splitCommission } from './money.js';
import { DEFAULT_SETTINGS } from './constants.js';

// Pure, DB-free math for the wallet + append-only ledger (Phase 2). Everything
// is in integer minor units (paise) as JS Numbers, consistent with money.js; the
// Prisma columns are BigInt, but that conversion happens at the API boundary,
// not here. Invariants enforced: no value is ever lost or created by rounding,
// and a balance can never go negative.

/** Ledger buckets — mirrors the Prisma `LedgerBucket` enum. */
export const LEDGER_BUCKETS = Object.freeze({
  PURCHASED: 'PURCHASED',
  PROMO: 'PROMO',
  EARNINGS: 'EARNINGS',
});

/** Ledger entry types — mirrors the Prisma `LedgerType` enum. */
export const LEDGER_TYPES = Object.freeze({
  RECHARGE: 'RECHARGE',
  CALL_CHARGE: 'CALL_CHARGE',
  CALL_REFUND: 'CALL_REFUND',
  CALL_EARNING: 'CALL_EARNING',
  GIFT_SENT: 'GIFT_SENT',
  GIFT_RECEIVED: 'GIFT_RECEIVED',
  PAYOUT: 'PAYOUT',
  PROMO_CREDIT: 'PROMO_CREDIT',
  PREMIUM_PURCHASE: 'PREMIUM_PURCHASE',
  ADJUSTMENT: 'ADJUSTMENT',
});

/**
 * Which balance each type moves, and its direction:
 *   sign +1 = credit (balance up), -1 = debit (balance down).
 * ADJUSTMENT is a manual correction whose direction and bucket are not fixed — it
 * carries sign 0 and bucket null, and the caller must supply an explicit signed
 * amount and target bucket (see signedAmountFor / resolveBucket).
 */
export const LEDGER_TYPE_META = Object.freeze({
  [LEDGER_TYPES.RECHARGE]: { bucket: LEDGER_BUCKETS.PURCHASED, sign: 1 },
  [LEDGER_TYPES.CALL_CHARGE]: { bucket: LEDGER_BUCKETS.PURCHASED, sign: -1 },
  [LEDGER_TYPES.CALL_REFUND]: { bucket: LEDGER_BUCKETS.PURCHASED, sign: 1 },
  [LEDGER_TYPES.CALL_EARNING]: { bucket: LEDGER_BUCKETS.EARNINGS, sign: 1 },
  [LEDGER_TYPES.GIFT_SENT]: { bucket: LEDGER_BUCKETS.PURCHASED, sign: -1 },
  [LEDGER_TYPES.GIFT_RECEIVED]: { bucket: LEDGER_BUCKETS.EARNINGS, sign: 1 },
  [LEDGER_TYPES.PAYOUT]: { bucket: LEDGER_BUCKETS.EARNINGS, sign: -1 },
  [LEDGER_TYPES.PROMO_CREDIT]: { bucket: LEDGER_BUCKETS.PROMO, sign: 1 },
  [LEDGER_TYPES.PREMIUM_PURCHASE]: { bucket: LEDGER_BUCKETS.PURCHASED, sign: -1 },
  [LEDGER_TYPES.ADJUSTMENT]: { bucket: null, sign: 0 },
});

function assertIntegerMinor(value, label) {
  if (!Number.isInteger(value)) {
    throw new TypeError(`${label} must be an integer number of minor units`);
  }
}

/**
 * The signed minor-unit delta for a fixed-direction type, from a non-negative
 * magnitude. Throws for ADJUSTMENT, whose direction is not fixed — build those
 * entries with an explicit signed amount instead.
 */
export function signedAmountFor(type, magnitudeMinor) {
  const meta = LEDGER_TYPE_META[type];
  if (!meta) throw new RangeError(`unknown ledger type: ${type}`);
  assertIntegerMinor(magnitudeMinor, 'magnitudeMinor');
  if (magnitudeMinor < 0) {
    throw new RangeError('magnitudeMinor must be non-negative; the type sets the direction');
  }
  if (meta.sign === 0) {
    throw new Error(`${type} has no fixed direction; provide an explicit signed amount`);
  }
  return meta.sign * magnitudeMinor;
}

/**
 * The bucket a type moves. For ADJUSTMENT the caller must pass an explicit bucket,
 * which must be one of LEDGER_BUCKETS.
 */
export function resolveBucket(type, explicitBucket) {
  const meta = LEDGER_TYPE_META[type];
  if (!meta) throw new RangeError(`unknown ledger type: ${type}`);
  if (meta.bucket) return meta.bucket;
  if (!Object.values(LEDGER_BUCKETS).includes(explicitBucket)) {
    throw new Error(`${type} requires an explicit bucket (one of PURCHASED/PROMO/EARNINGS)`);
  }
  return explicitBucket;
}

/**
 * Apply a signed delta to a bucket balance. A balance may reach exactly zero but
 * NEVER go negative: a debit larger than the balance throws. Both inputs are
 * integer minor units; the current balance must already be non-negative.
 */
export function applyDelta(currentBalanceMinor, deltaMinor) {
  assertIntegerMinor(currentBalanceMinor, 'currentBalanceMinor');
  assertIntegerMinor(deltaMinor, 'deltaMinor');
  if (currentBalanceMinor < 0) {
    throw new RangeError('currentBalanceMinor must be non-negative');
  }
  const next = currentBalanceMinor + deltaMinor;
  if (next < 0) {
    throw new Error(
      `insufficient balance: cannot apply ${deltaMinor} to ${currentBalanceMinor} (would be ${next})`,
    );
  }
  return next;
}

/**
 * Replay an ordered list of one bucket's entries from zero, verifying that each
 * recorded balanceAfterMinor matches the recomputed running balance and that the
 * balance never goes negative. Returns the final balance and the entry count.
 * Each entry: { amountMinor (signed), balanceAfterMinor }.
 */
export function reconcileBucket(entries) {
  if (!Array.isArray(entries)) {
    throw new TypeError('reconcileBucket expects an array of entries');
  }
  let running = 0;
  entries.forEach((entry, index) => {
    if (!entry || typeof entry !== 'object') {
      throw new TypeError(`entry at index ${index} is not an object`);
    }
    assertIntegerMinor(entry.amountMinor, `entry[${index}].amountMinor`);
    assertIntegerMinor(entry.balanceAfterMinor, `entry[${index}].balanceAfterMinor`);
    try {
      running = applyDelta(running, entry.amountMinor);
    } catch (cause) {
      throw new Error(`ledger goes negative at index ${index}: ${cause.message}`, { cause });
    }
    if (running !== entry.balanceAfterMinor) {
      throw new Error(
        `ledger inconsistency at index ${index}: recomputed ${running} but entry records ${entry.balanceAfterMinor}`,
      );
    }
  });
  return { finalBalanceMinor: running, entryCount: entries.length };
}

/** Default minimum recharge (minor units) from the admin-editable settings. */
export const DEFAULT_MIN_RECHARGE_MINOR = DEFAULT_SETTINGS['wallet.minRechargeMinor'].value;
/** Default platform commission percent from the admin-editable settings. */
export const DEFAULT_PLATFORM_PERCENT = DEFAULT_SETTINGS['commission.platformPercent'].value;

/**
 * Validate a recharge amount: a positive integer of minor units, at least the
 * minimum. Returns true, or throws a clear Error.
 */
export function validateRecharge(amountMinor, minRechargeMinor = DEFAULT_MIN_RECHARGE_MINOR) {
  assertIntegerMinor(amountMinor, 'amountMinor');
  assertIntegerMinor(minRechargeMinor, 'minRechargeMinor');
  if (amountMinor <= 0) {
    throw new Error('recharge amount must be positive');
  }
  if (amountMinor < minRechargeMinor) {
    throw new Error(`recharge amount ${amountMinor} is below the minimum ${minRechargeMinor}`);
  }
  return true;
}

/**
 * Split a gross earning into the platform's commission and the host's share.
 * Reuses money.js splitCommission, so platformMinor + hostMinor === grossMinor
 * exactly — no paisa is ever lost or created by rounding.
 */
export function splitEarning(grossMinor, platformPercent = DEFAULT_PLATFORM_PERCENT) {
  return splitCommission(grossMinor, platformPercent);
}

/**
 * A stable idempotency key for a money operation. Reusing the same key for a
 * retried operation lets the write layer apply it at most once (the ledger's
 * unique idempotencyKey column). `step` distinguishes multiple entries born of
 * one event (e.g. a call charge that debits a customer and credits a host).
 */
export function buildIdempotencyKey(refType, refId, step) {
  if (typeof refType !== 'string' || refType.length === 0) {
    throw new TypeError('refType must be a non-empty string');
  }
  if (typeof refId !== 'string' || refId.length === 0) {
    throw new TypeError('refId must be a non-empty string');
  }
  const base = `${refType}:${refId}`;
  if (step === undefined || step === null) return base;
  if (typeof step !== 'string' || step.length === 0) {
    throw new TypeError('step, when given, must be a non-empty string');
  }
  return `${base}:${step}`;
}

/** True if `key` has already been seen (pure dedupe check against a Set). */
export function isDuplicateKey(seenKeys, key) {
  if (!(seenKeys instanceof Set)) {
    throw new TypeError('seenKeys must be a Set');
  }
  return seenKeys.has(key);
}
