import { describe, it, before } from 'node:test';
import assert from 'node:assert/strict';

// Provide the minimum env before importing the app (importing it pulls env.js,
// which validates and would exit on a missing DATABASE_URL).
process.env.NODE_ENV = 'test';
process.env.LOG_LEVEL = 'silent';
process.env.DATABASE_URL ||= 'postgresql://test:test@localhost:5432/test?schema=public';
process.env.ACCESS_TOKEN_SECRET ||= 'test-access-token-secret-0123456789';

const { default: request } = await import('supertest');
const { createApp } = await import('../app.js');

describe('health routes', () => {
  let app;
  before(() => {
    app = createApp();
  });

  it('GET /health returns ok without touching the DB', async () => {
    const res = await request(app).get('/health');
    assert.equal(res.status, 200);
    assert.equal(res.body.status, 'ok');
  });

  it('GET / returns the api banner', async () => {
    const res = await request(app).get('/');
    assert.equal(res.status, 200);
    assert.ok(res.body.name.includes('social-platform'));
  });

  it('unknown route returns a 404 json body', async () => {
    const res = await request(app).get('/nope');
    assert.equal(res.status, 404);
    assert.equal(res.body.error.code, 'NOT_FOUND');
  });
});
