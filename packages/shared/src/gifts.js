// Virtual-gift catalog — shared by the API (price/commission snapshot at send
// time) and the web app (picker). Prices are integer minor units (paise), like
// all money in this codebase. Kept here, not hardcoded at call sites, the same
// way DEFAULT_SETTINGS lives in constants.js; admin-editable pricing can later
// override these per-code, but the code list itself is a stable catalog.

export const GIFT_CATALOG = Object.freeze([
  Object.freeze({ code: 'rose', name: 'Rose', emoji: '🌹', priceMinor: 1000 }),
  Object.freeze({ code: 'heart', name: 'Heart', emoji: '❤️', priceMinor: 2500 }),
  Object.freeze({ code: 'teddy', name: 'Teddy', emoji: '🧸', priceMinor: 5000 }),
  Object.freeze({ code: 'cake', name: 'Cake', emoji: '🎂', priceMinor: 10000 }),
  Object.freeze({ code: 'crown', name: 'Crown', emoji: '👑', priceMinor: 25000 }),
  Object.freeze({ code: 'rocket', name: 'Rocket', emoji: '🚀', priceMinor: 50000 }),
]);

const BY_CODE = Object.freeze(
  Object.fromEntries(GIFT_CATALOG.map((gift) => [gift.code, gift])),
);

/** The catalog entry for a code, or null — never throws, whatever the input. */
export function giftByCode(code) {
  if (typeof code !== 'string') return null;
  return BY_CODE[code] ?? null;
}

/** True if `code` is a known gift. */
export function isValidGiftCode(code) {
  return giftByCode(code) !== null;
}
