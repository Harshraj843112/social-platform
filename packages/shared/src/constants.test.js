import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RECHARGE_PLANS, DEFAULT_SETTINGS } from './constants.js';

// Guard rails for the recharge presets: every plan must be a whole number of
// minor units, at least the configured minimum recharge, strictly ascending, and
// exactly one plan is marked popular (the single highlighted card in the UI).

test('RECHARGE_PLANS are valid, ascending, and all meet the minimum recharge', () => {
  const min = DEFAULT_SETTINGS['wallet.minRechargeMinor'].value;
  assert.ok(RECHARGE_PLANS.length > 0, 'there is at least one plan');

  let previous = 0;
  for (const plan of RECHARGE_PLANS) {
    assert.ok(Number.isInteger(plan.amountMinor), 'amountMinor is an integer');
    assert.ok(plan.amountMinor >= min, `plan ${plan.amountMinor} meets the minimum ${min}`);
    assert.ok(plan.amountMinor > previous, 'plans are strictly ascending');
    previous = plan.amountMinor;
  }
});

test('exactly one recharge plan is marked popular', () => {
  const popular = RECHARGE_PLANS.filter((plan) => plan.popular);
  assert.equal(popular.length, 1, 'one plan is highlighted');
});
