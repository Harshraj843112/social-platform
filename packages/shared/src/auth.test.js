import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  signupSchema,
  loginSchema,
  refreshSchema,
  profileUpdateSchema,
  PASSWORD_POLICY,
} from './auth.js';
import { ROLES, MINIMUM_AGE_YEARS } from './constants.js';

function validSignup(overrides = {}) {
  return {
    email: 'User@Example.com',
    password: 'secret123',
    displayName: 'Asha',
    dateOfBirth: '1996-04-10',
    role: ROLES.CUSTOMER,
    acceptedTerms: true,
    ...overrides,
  };
}

describe('signupSchema', () => {
  it('accepts a valid customer and lowercases the email', () => {
    const parsed = signupSchema.parse(validSignup());
    assert.equal(parsed.email, 'user@example.com');
    assert.equal(parsed.role, ROLES.CUSTOMER);
  });

  it('accepts a valid host', () => {
    const parsed = signupSchema.parse(validSignup({ role: ROLES.HOST }));
    assert.equal(parsed.role, ROLES.HOST);
  });

  it('rejects a malformed email', () => {
    assert.equal(signupSchema.safeParse(validSignup({ email: 'nope' })).success, false);
  });

  it('rejects a weak password (too short or missing a digit)', () => {
    assert.equal(signupSchema.safeParse(validSignup({ password: 'ab1' })).success, false);
    assert.equal(signupSchema.safeParse(validSignup({ password: 'password' })).success, false);
  });

  it('rejects an underage signup via the age-gate refine', () => {
    const almost18 = new Date();
    almost18.setFullYear(almost18.getFullYear() - MINIMUM_AGE_YEARS);
    almost18.setDate(almost18.getDate() + 2); // 18th birthday ~2 days away
    const res = signupSchema.safeParse(validSignup({ dateOfBirth: almost18 }));
    assert.equal(res.success, false);
  });

  it('refuses role ADMIN through public signup', () => {
    assert.equal(signupSchema.safeParse(validSignup({ role: ROLES.ADMIN })).success, false);
  });

  it('requires acceptedTerms === true', () => {
    assert.equal(signupSchema.safeParse(validSignup({ acceptedTerms: false })).success, false);
  });

  it('rejects a future date of birth', () => {
    const future = new Date();
    future.setFullYear(future.getFullYear() + 1);
    assert.equal(signupSchema.safeParse(validSignup({ dateOfBirth: future })).success, false);
  });
});

describe('loginSchema / refreshSchema / profileUpdateSchema', () => {
  it('login accepts valid input and rejects an empty password', () => {
    assert.equal(loginSchema.safeParse({ email: 'a@b.com', password: 'x' }).success, true);
    assert.equal(loginSchema.safeParse({ email: 'a@b.com', password: '' }).success, false);
  });

  it('refresh requires a non-empty token', () => {
    assert.equal(refreshSchema.safeParse({ refreshToken: 'tok' }).success, true);
    assert.equal(refreshSchema.safeParse({ refreshToken: '' }).success, false);
  });

  it('profile update allows an empty object and enforces lengths', () => {
    assert.equal(profileUpdateSchema.safeParse({}).success, true);
    assert.equal(
      profileUpdateSchema.safeParse({ bio: 'hi', languages: ['hi', 'en'] }).success,
      true,
    );
    assert.equal(profileUpdateSchema.safeParse({ bio: 'x'.repeat(501) }).success, false);
  });

  it('exposes a readable password policy', () => {
    assert.ok(PASSWORD_POLICY.minLength >= 8);
    assert.ok(typeof PASSWORD_POLICY.message === 'string' && PASSWORD_POLICY.message.length > 0);
  });
});
