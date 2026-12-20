import { createPublicKey, createVerify } from 'node:crypto';

// Google ID-token (OIDC) verification, hand-rolled on node:crypto so it pulls no
// native addons (this machine's WDAC blocks fresh .node builds). We fetch
// Google's public JWKS, verify the RS256 signature ourselves, and check the
// standard claims (iss / aud / exp). The key fetcher is injectable so the whole
// thing is unit-testable with a locally-signed token and a stubbed JWKS.

const GOOGLE_CERTS_URL = 'https://www.googleapis.com/oauth2/v3/certs';
const VALID_ISSUERS = new Set(['accounts.google.com', 'https://accounts.google.com']);

let cache = { keys: null, expiresAt: 0 };

function decodeSegment(segment) {
  return JSON.parse(Buffer.from(segment, 'base64url').toString('utf8'));
}

/** Default JWKS fetcher: Google's certs, cached until the HTTP response's max-age. */
async function defaultFetchKeys(now = Date.now()) {
  if (cache.keys && now < cache.expiresAt) return cache.keys;
  const res = await fetch(GOOGLE_CERTS_URL);
  if (!res.ok) throw new Error(`failed to fetch Google signing keys (${res.status})`);
  const body = await res.json();
  const maxAge = /max-age=(\d+)/.exec(res.headers.get('cache-control') || '');
  const ttlMs = maxAge ? Number(maxAge[1]) * 1000 : 3_600_000;
  cache = { keys: Array.isArray(body.keys) ? body.keys : [], expiresAt: now + ttlMs };
  return cache.keys;
}

/**
 * Verify a Google ID token. Returns a trimmed payload
 * { sub, email, email_verified, name, picture } or throws.
 * @param {object} [opts]
 * @param {number} [opts.now] current time in ms (for tests)
 * @param {(now:number)=>Promise<Array>} [opts.fetchKeys] JWKS fetcher (for tests)
 */
export async function verifyGoogleIdToken(idToken, clientId, { now = Date.now(), fetchKeys = defaultFetchKeys } = {}) {
  if (typeof idToken !== 'string' || idToken.length === 0) {
    throw new Error('missing Google ID token');
  }
  if (typeof clientId !== 'string' || clientId.length === 0) {
    throw new Error('Google client id is not configured');
  }

  const parts = idToken.split('.');
  if (parts.length !== 3) throw new Error('malformed Google ID token');
  const [headerB64, payloadB64, signatureB64] = parts;

  let header;
  let payload;
  try {
    header = decodeSegment(headerB64);
    payload = decodeSegment(payloadB64);
  } catch {
    throw new Error('malformed Google ID token');
  }

  if (header.alg !== 'RS256') throw new Error(`unexpected token algorithm: ${header.alg}`);
  if (!header.kid) throw new Error('Google ID token has no key id');

  const keys = await fetchKeys(now);
  const jwk = keys.find((k) => k.kid === header.kid);
  if (!jwk) throw new Error('no matching Google signing key');

  const publicKey = createPublicKey({ key: jwk, format: 'jwk' });
  const verifier = createVerify('RSA-SHA256');
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();
  if (!verifier.verify(publicKey, Buffer.from(signatureB64, 'base64url'))) {
    throw new Error('invalid Google token signature');
  }

  if (!VALID_ISSUERS.has(payload.iss)) throw new Error('invalid Google token issuer');
  if (payload.aud !== clientId) throw new Error('Google token audience mismatch');
  const nowSeconds = Math.floor(now / 1000);
  if (typeof payload.exp !== 'number' || payload.exp <= nowSeconds) {
    throw new Error('Google token has expired');
  }

  return {
    sub: payload.sub,
    email: typeof payload.email === 'string' ? payload.email : null,
    email_verified: payload.email_verified === true || payload.email_verified === 'true',
    name: typeof payload.name === 'string' ? payload.name : null,
    picture: typeof payload.picture === 'string' ? payload.picture : null,
  };
}
