import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { signAccessToken, verifyAccessToken, newRefreshToken, hashToken } from './tokens.js';

const SECRET = 'test-secret-value';

describe('access tokens (HMAC)', () => {
  it('round-trips the payload and adds iat/exp', () => {
    const token = signAccessToken({ id: 'u1', role: 'customer' }, SECRET, 60);
    const payload = verifyAccessToken(token, SECRET);
    assert.ok(payload);
    assert.equal(payload.id, 'u1');
    assert.equal(payload.role, 'customer');
    assert.equal(typeof payload.iat, 'number');
    assert.equal(typeof payload.exp, 'number');
    assert.ok(payload.exp > payload.iat);
  });

  it('returns null for a tampered payload or signature', () => {
    const token = signAccessToken({ id: 'u1', role: 'customer' }, SECRET, 60);
    const [payloadPart, sig] = token.split('.');
    // Swap the payload to 'admin' but keep the original signature.
    const forged = Buffer.from(
      JSON.stringify({ id: 'u1', role: 'admin', iat: 1, exp: 9999999999 }),
    ).toString('base64url');
    assert.equal(verifyAccessToken(`${forged}.${sig}`, SECRET), null);
    // A one-character change in the signature also fails.
    const brokenSig = sig.slice(0, -1) + (sig.endsWith('A') ? 'B' : 'A');
    assert.equal(verifyAccessToken(`${payloadPart}.${brokenSig}`, SECRET), null);
  });

  it('returns null for an expired token', () => {
    const token = signAccessToken({ id: 'u1', role: 'customer' }, SECRET, -10);
    assert.equal(verifyAccessToken(token, SECRET), null);
  });

  it('returns null for the wrong secret', () => {
    const token = signAccessToken({ id: 'u1', role: 'customer' }, SECRET, 60);
    assert.equal(verifyAccessToken(token, 'other-secret'), null);
  });

  it('returns null (never throws) for malformed or empty input', () => {
    assert.equal(verifyAccessToken('', SECRET), null);
    assert.equal(verifyAccessToken('no-dot-here', SECRET), null);
    assert.equal(verifyAccessToken('a.b.c', SECRET), null);
    assert.equal(verifyAccessToken('!!!.###', SECRET), null);
    assert.equal(verifyAccessToken(null, SECRET), null);
    assert.equal(verifyAccessToken(undefined, SECRET), null);
    assert.equal(verifyAccessToken('x.y', ''), null);
  });
});

describe('refresh tokens (opaque)', () => {
  it('generates unique raw values whose hash matches hashToken', () => {
    const a = newRefreshToken();
    const b = newRefreshToken();
    assert.notEqual(a.raw, b.raw);
    assert.equal(a.hash, hashToken(a.raw));
    assert.equal(b.hash, hashToken(b.raw));
    assert.match(a.hash, /^[0-9a-f]{64}$/); // sha256 hex
  });

  it('hashToken is stable and input-sensitive', () => {
    assert.equal(hashToken('abc'), hashToken('abc'));
    assert.notEqual(hashToken('abc'), hashToken('abd'));
  });
});
