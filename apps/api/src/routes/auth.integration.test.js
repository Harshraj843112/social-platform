import { test, before, after, describe } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

// Set env BEFORE importing anything that loads env.js (it validates on import and
// would exit). `||=` lets a real DATABASE_URL / secret injected via --env-file at
// run time win over these test defaults.
process.env.NODE_ENV = 'test';
process.env.LOG_LEVEL = 'silent';
process.env.DATABASE_URL ||= 'postgresql://test:test@localhost:5432/test?schema=public';
process.env.ACCESS_TOKEN_SECRET ||= 'test-access-token-secret-0123456789';

const { default: request } = await import('supertest');
const { createApp } = await import('../app.js');
const { dbAvailable, cleanupTestUsers } = await import('../test-helpers/db.js');
const { prisma } = await import('../lib/prisma.js');

const app = createApp();
// A string reason marks the test skipped (and the run green) when there is no DB.
const hasDb = await dbAvailable();
const skip = hasDb ? false : 'no reachable database — runs once the DB is up';
const PREFIX = 'itest-auth+';

function newEmail() {
  return `${PREFIX}${randomUUID()}@example.test`;
}

function validSignup(overrides = {}) {
  return {
    email: newEmail(),
    password: 'pass1234',
    displayName: 'Integration Tester',
    dateOfBirth: '1995-01-01',
    role: 'CUSTOMER',
    acceptedTerms: true,
    ...overrides,
  };
}

describe('auth endpoints (integration)', () => {
  before(async () => {
    if (hasDb) await cleanupTestUsers(PREFIX);
  });
  after(async () => {
    if (hasDb) await cleanupTestUsers(PREFIX);
    await prisma.$disconnect();
  });

  test('signup returns 201 with tokens and never the password hash', { skip }, async () => {
    const body = validSignup();
    const res = await request(app).post('/auth/signup').send(body);
    assert.equal(res.status, 201);
    assert.ok(res.body.accessToken, 'accessToken present');
    assert.ok(res.body.refreshToken, 'refreshToken present');
    assert.equal(res.body.user.email, body.email.toLowerCase());
    assert.equal(res.body.user.role, 'CUSTOMER');
    assert.ok(!('passwordHash' in res.body.user), 'passwordHash must not be returned');
  });

  test('duplicate email returns 409 EMAIL_TAKEN', { skip }, async () => {
    const body = validSignup();
    const first = await request(app).post('/auth/signup').send(body);
    assert.equal(first.status, 201);
    const second = await request(app).post('/auth/signup').send(body);
    assert.equal(second.status, 409);
    assert.equal(second.body.error.code, 'EMAIL_TAKEN');
  });

  test('a weak password is rejected with 400 VALIDATION_ERROR', { skip }, async () => {
    const res = await request(app).post('/auth/signup').send(validSignup({ password: 'short' }));
    assert.equal(res.status, 400);
    assert.equal(res.body.error.code, 'VALIDATION_ERROR');
  });

  test('an under-18 signup is rejected by the age-gate (400)', { skip }, async () => {
    const dob = new Date();
    dob.setFullYear(dob.getFullYear() - 10);
    const res = await request(app)
      .post('/auth/signup')
      .send(validSignup({ dateOfBirth: dob.toISOString().slice(0, 10) }));
    assert.equal(res.status, 400);
    assert.equal(res.body.error.code, 'VALIDATION_ERROR');
  });

  test('login succeeds with correct credentials and fails (401) with a wrong password', { skip }, async () => {
    const body = validSignup();
    await request(app).post('/auth/signup').send(body);
    const ok = await request(app).post('/auth/login').send({ email: body.email, password: body.password });
    assert.equal(ok.status, 200);
    assert.ok(ok.body.accessToken);
    const bad = await request(app).post('/auth/login').send({ email: body.email, password: 'wrongpass9' });
    assert.equal(bad.status, 401);
    assert.equal(bad.body.error.code, 'INVALID_CREDENTIALS');
  });

  test('refresh rotates tokens and rejects reuse of the old token (401)', { skip }, async () => {
    const reg = await request(app).post('/auth/signup').send(validSignup());
    const oldRefresh = reg.body.refreshToken;
    const rotated = await request(app).post('/auth/refresh').send({ refreshToken: oldRefresh });
    assert.equal(rotated.status, 200);
    assert.ok(rotated.body.accessToken);
    assert.ok(rotated.body.refreshToken);
    assert.notEqual(rotated.body.refreshToken, oldRefresh);
    const reuse = await request(app).post('/auth/refresh').send({ refreshToken: oldRefresh });
    assert.equal(reuse.status, 401);
    assert.equal(reuse.body.error.code, 'INVALID_REFRESH');
  });

  test('logout returns 204', { skip }, async () => {
    const reg = await request(app).post('/auth/signup').send(validSignup());
    const res = await request(app).post('/auth/logout').send({ refreshToken: reg.body.refreshToken });
    assert.equal(res.status, 204);
  });

  test('GET /auth/me returns the user with a valid token and 401 without one', { skip }, async () => {
    const body = validSignup();
    const reg = await request(app).post('/auth/signup').send(body);
    const authed = await request(app)
      .get('/auth/me')
      .set('Authorization', `Bearer ${reg.body.accessToken}`);
    assert.equal(authed.status, 200);
    assert.equal(authed.body.user.email, body.email.toLowerCase());
    const anon = await request(app).get('/auth/me');
    assert.equal(anon.status, 401);
    assert.equal(anon.body.error.code, 'UNAUTHENTICATED');
  });
});
