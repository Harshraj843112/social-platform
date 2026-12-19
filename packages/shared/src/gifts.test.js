import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GIFT_CATALOG, giftByCode, isValidGiftCode } from './gifts.js';

test('catalog entries are well-formed and priced in positive integer minor units', () => {
  assert.ok(GIFT_CATALOG.length > 0);
  for (const gift of GIFT_CATALOG) {
    assert.equal(typeof gift.code, 'string');
    assert.ok(gift.code.length > 0);
    assert.equal(typeof gift.name, 'string');
    assert.equal(typeof gift.emoji, 'string');
    assert.ok(Number.isInteger(gift.priceMinor) && gift.priceMinor > 0);
  }
});

test('gift codes are unique', () => {
  const codes = GIFT_CATALOG.map((g) => g.code);
  assert.equal(new Set(codes).size, codes.length);
});

test('giftByCode resolves a known code and is null-safe for anything else', () => {
  assert.equal(giftByCode('rose').priceMinor, 1000);
  assert.equal(giftByCode('nope'), null);
  assert.equal(giftByCode(null), null);
  assert.equal(giftByCode(42), null);
  assert.equal(giftByCode(undefined), null);
});

test('isValidGiftCode mirrors giftByCode', () => {
  assert.equal(isValidGiftCode('crown'), true);
  assert.equal(isValidGiftCode('unknown'), false);
  assert.equal(isValidGiftCode(''), false);
});
