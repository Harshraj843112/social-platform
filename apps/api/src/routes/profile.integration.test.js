import { test, before, after, describe } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

// See auth.integration.test.js: env first, then dynamic imports; `||=` so a real
// DATABASE_URL injected via --env-file wins at run time.
process.env.NODE_ENV = 'test';
process.env.LOG_LEVEL = 'silent';
process.env.DATABASE_URL ||= 'postgresql://test:test@localhost:5432/test?schema=public';
process.env.ACCESS_TOKEN_SECRET ||= 'test-access-token-secret-0123456789';

const { default: request } = await import('supertest');
const { createApp } = await import('../app.js');
const { dbAvailable, cleanupTestUsers } = await import('../test-helpers/db.js');
const { prisma } = await import('../lib/prisma.js');

const app = createApp();
const hasDb = await dbAvailable();
const skip = hasDb ? false : 'no reachable database — runs once the DB is up';
const PREFIX = 'itest-profile+';

function newEmail() {
  return `${PREFIX}${randomUUID()}@example.test`;
}

async function registerUser() {
  const body = {
    email: newEmail(),
    password: 'pass1234',
    displayName: 'Profile Tester',
    dateOfBirth: '1990-06-15',
    role: 'CUSTOMER',
    acceptedTerms: true,
  };
  const res = await request(app).post('/auth/signup').send(body);
  return { token: res.body.accessToken, userId: res.body.user?.id, email: body.email.toLowerCase() };
}

describe('profile endpoints (integration)', () => {
  before(async () => {
    if (hasDb) await cleanupTestUsers(PREFIX);
  });
  after(async () => {
    if (hasDb) await cleanupTestUsers(PREFIX);
    await prisma.$disconnect();
  });

  test('GET /profile/me returns the caller profile', { skip }, async () => {
    const { token } = await registerUser();
    const res = await request(app).get('/profile/me').set('Authorization', `Bearer ${token}`);
    assert.equal(res.status, 200);
    assert.ok(res.body.profile, 'profile present');
  });

  test('PATCH /profile/me persists valid changes and rejects invalid input (400)', { skip }, async () => {
    const { token } = await registerUser();
    const updated = await request(app)
      .patch('/profile/me')
      .set('Authorization', `Bearer ${token}`)
      .send({ bio: 'Hello from Panaji', city: 'Panaji', languages: ['en', 'hi'] });
    assert.equal(updated.status, 200);
    assert.equal(updated.body.profile.bio, 'Hello from Panaji');
    assert.equal(updated.body.profile.city, 'Panaji');
    const invalid = await request(app)
      .patch('/profile/me')
      .set('Authorization', `Bearer ${token}`)
      .send({ bio: 'x'.repeat(501) });
    assert.equal(invalid.status, 400);
    assert.equal(invalid.body.error.code, 'VALIDATION_ERROR');
  });

  test('a profile is scoped to the token owner (no cross-user read)', { skip }, async () => {
    const a = await registerUser();
    const b = await registerUser();
    await request(app)
      .patch('/profile/me')
      .set('Authorization', `Bearer ${a.token}`)
      .send({ bio: 'A-only bio' });
    const bView = await request(app).get('/profile/me').set('Authorization', `Bearer ${b.token}`);
    assert.equal(bView.status, 200);
    assert.notEqual(bView.body.profile.bio, 'A-only bio');
    assert.equal(bView.body.profile.userId, b.userId);
  });
});
