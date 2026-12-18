import { createHmac, createHash, randomBytes, timingSafeEqual } from 'node:crypto';

// Stateless access tokens and opaque refresh tokens built on node:crypto only.
// We avoid jsonwebtoken and similar dependencies: this machine's WDAC policy
// blocks freshly downloaded native addons, and a signed JSON payload with an
// HMAC is all a stateless access token needs. The secret is always passed in as
// an argument (never read from the environment here), so these functions stay
// pure and trivially testable.

/** base64url-encode a Buffer or string (no padding). */
function b64url(input) {
  return Buffer.from(input).toString('base64url');
}

/**
 * Sign a stateless access token.
 * Format: base64url(JSON payload) + '.' + base64url(HMAC-SHA256 of that part).
 * `iat` and `exp` (seconds since epoch) are added to the payload.
 */
export function signAccessToken(payload, secret, ttlSeconds) {
  const now = Math.floor(Date.now() / 1000);
  const body = { ...payload, iat: now, exp: now + ttlSeconds };
  const payloadPart = b64url(JSON.stringify(body));
  const sig = createHmac('sha256', secret).update(payloadPart).digest('base64url');
  return `${payloadPart}.${sig}`;
}

/**
 * Verify an access token. Returns the decoded payload (including iat/exp) when
 * the signature matches (constant-time) and the token has not expired;
 * otherwise returns null. Never throws, whatever the input — so a malformed
 * Authorization header can only ever mean "unauthenticated", never a crash.
 */
export function verifyAccessToken(token, secret) {
  if (typeof token !== 'string' || typeof secret !== 'string' || secret.length === 0) {
    return null;
  }
  const dot = token.indexOf('.');
  if (dot <= 0 || dot !== token.lastIndexOf('.')) return null; // exactly one '.'
  const payloadPart = token.slice(0, dot);
  const sig = token.slice(dot + 1);
  if (!sig) return null;

  const expected = createHmac('sha256', secret).update(payloadPart).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !timingSafeEqual(sigBuf, expBuf)) return null;

  let body;
  try {
    body = JSON.parse(Buffer.from(payloadPart, 'base64url').toString('utf8'));
  } catch {
    return null;
  }
  if (!body || typeof body !== 'object') return null;
  if (typeof body.exp !== 'number' || body.exp <= Math.floor(Date.now() / 1000)) return null;
  return body;
}

/**
 * Create a new opaque refresh token. Returns the raw token (given to the client)
 * and its sha256 hash (the only form stored server-side). A presented refresh
 * token is looked up by hashing it with hashToken and matching the stored hash,
 * so a database leak never exposes a usable token.
 */
export function newRefreshToken() {
  const raw = randomBytes(32).toString('base64url');
  return { raw, hash: hashToken(raw) };
}

/** sha256 hex of a raw refresh token, for storage and lookup. */
export function hashToken(raw) {
  return createHash('sha256').update(String(raw)).digest('hex');
}
