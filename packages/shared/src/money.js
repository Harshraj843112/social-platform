import { CURRENCY } from './constants.js';

// Money is stored and computed in integer minor units (paise) to avoid
// floating-point error. These helpers convert for display/input only; the
// ledger (Phase 2) and billing engine (Phase 4) operate on integers throughout.

/** Convert a major-unit amount (rupees, possibly fractional) to integer minor units. */
export function toMinor(major) {
  if (typeof major !== 'number' || !Number.isFinite(major)) {
    throw new TypeError('toMinor expects a finite number');
  }
  return Math.round(major * CURRENCY.MINOR_UNITS_PER_MAJOR);
}

/** Convert integer minor units to a major-unit number (for display math only). */
export function fromMinor(minor) {
  if (!Number.isInteger(minor)) {
    throw new TypeError('fromMinor expects an integer number of minor units');
  }
  return minor / CURRENCY.MINOR_UNITS_PER_MAJOR;
}

/** Format integer minor units as a localized currency string (e.g. "₹5.00"). */
export function formatMoney(minor, { locale = 'en-IN' } = {}) {
  if (!Number.isInteger(minor)) {
    throw new TypeError('formatMoney expects an integer number of minor units');
  }
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency: CURRENCY.CODE,
  }).format(fromMinor(minor));
}

/**
 * Billable minor units for `seconds` of paid connection at a per-minute price.
 * Per-second granularity, charged proportionally and rounded to the nearest
 * minor unit. Inputs must be non-negative integers.
 */
export function priceForSeconds(seconds, pricePerMinuteMinor) {
  if (!Number.isInteger(seconds) || seconds < 0) {
    throw new TypeError('priceForSeconds expects a non-negative integer of seconds');
  }
  if (!Number.isInteger(pricePerMinuteMinor) || pricePerMinuteMinor < 0) {
    throw new TypeError('priceForSeconds expects a non-negative integer price');
  }
  return Math.round((pricePerMinuteMinor * seconds) / 60);
}

/**
 * Split a gross amount into platform commission and host earning (both minor
 * units). The platform share is rounded and the host receives the remainder, so
 * the two always sum back to the gross — not a single paisa is lost or created.
 */
export function splitCommission(grossMinor, platformPercent) {
  if (!Number.isInteger(grossMinor) || grossMinor < 0) {
    throw new TypeError('splitCommission expects a non-negative integer gross');
  }
  if (typeof platformPercent !== 'number' || platformPercent < 0 || platformPercent > 100) {
    throw new RangeError('platformPercent must be between 0 and 100');
  }
  const platformMinor = Math.round((grossMinor * platformPercent) / 100);
  const hostMinor = grossMinor - platformMinor;
  return { platformMinor, hostMinor };
}
