import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { can, canAll, canAny, PERMISSIONS } from './rbac.js';
import { ROLES } from './constants.js';

describe('rbac (can / canAll / canAny)', () => {
  it('grants a customer its own permissions', () => {
    assert.equal(can(ROLES.CUSTOMER, 'wallet:recharge'), true);
    assert.equal(can(ROLES.CUSTOMER, 'call:start'), true);
  });

  it('denies a customer a permission it does not hold', () => {
    assert.equal(can(ROLES.CUSTOMER, 'payout:request'), false); // that's a host permission
    assert.equal(can(ROLES.CUSTOMER, 'host:go-online'), false);
  });

  it("grants admin everything via '*', including unknown permissions", () => {
    assert.equal(can(ROLES.ADMIN, 'payout:request'), true);
    assert.equal(can(ROLES.ADMIN, 'some:future:permission'), true);
  });

  it('returns false for an unknown role or unknown permission', () => {
    assert.equal(can('GHOST', 'call:start'), false);
    assert.equal(can(ROLES.CUSTOMER, 'nonexistent:perm'), false);
  });

  it('canAll requires every permission; canAny requires at least one', () => {
    assert.equal(canAll(ROLES.CUSTOMER, ['call:start', 'wallet:recharge']), true);
    assert.equal(canAll(ROLES.CUSTOMER, ['call:start', 'payout:request']), false);
    assert.equal(canAny(ROLES.CUSTOMER, ['payout:request', 'wallet:recharge']), true);
    assert.equal(canAny(ROLES.CUSTOMER, ['payout:request', 'host:go-online']), false);
  });

  it('handles non-array input safely', () => {
    assert.equal(canAll(ROLES.CUSTOMER, 'call:start'), false);
    assert.equal(canAny(ROLES.CUSTOMER, null), false);
  });

  it('exposes a frozen permission map for every role', () => {
    assert.ok(Array.isArray(PERMISSIONS[ROLES.CUSTOMER]));
    assert.ok(Array.isArray(PERMISSIONS[ROLES.HOST]));
    assert.deepEqual(PERMISSIONS[ROLES.ADMIN], ['*']);
  });
});
