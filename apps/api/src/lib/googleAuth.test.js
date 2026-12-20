import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createSign, generateKeyPairSync } from 'node:crypto';
import { verifyGoogleIdToken } from './googleAuth.js';

// A pure unit test: it signs tokens with a LOCAL RSA keypair and feeds the
// matching public key in through the injectable `fetchKeys`, so it needs no
// network and no real Google key. It proves a well-formed token passes and that
// each kind of tampering (wrong aud, wrong iss, expired, bad signature) throws.

const CLIENT_ID = 'test-client-id.apps.googleusercontent.com';
const KID = 'test-key-1';

const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const jwk = { ...publicKey.export({ format: 'jwk' }), kid: KID, alg: 'RS256', use: 'sig' };

// JWKS stub shared by every test; returns our one local public key.
const fetchKeys = async () => [jwk];

function b64url(obj) {
  return Buffer.from(JSON.stringify(obj)).toString('base64url');
}

/** Build a signed (or deliberately broken) token. */
function makeToken({
  iss = 'https://accounts.google.com',
  aud = CLIENT_ID,
  exp = Math.floor(Date.now() / 1000) + 3600,
  alg = 'RS256',
  kid = KID,
  sub = 'google-user-123',
  email = 'person@example.com',
  tamper = false,
} = {}) {
  const header = b64url({ alg, kid, typ: 'JWT' });
  const payload = b64url({ iss, aud, exp, sub, email, email_verified: true, name: 'Test Person' });
  const signer = createSign('RSA-SHA256');
  signer.update(`${header}.${payload}`);
  signer.end();
  let signature = signer.sign(privateKey).toString('base64url');
  if (tamper) signature = `${signature.slice(0, -4)}AAAA`;
  return `${header}.${payload}.${signature}`;
}

test('accepts a valid token and returns the trimmed payload', async () => {
  const result = await verifyGoogleIdToken(makeToken(), CLIENT_ID, { fetchKeys });
  assert.equal(result.sub, 'google-user-123');
  assert.equal(result.email, 'person@example.com');
  assert.equal(result.email_verified, true);
  assert.equal(result.name, 'Test Person');
});

test('rejects a token for a different audience', async () => {
  const token = makeToken({ aud: 'some-other-client.apps.googleusercontent.com' });
  await assert.rejects(() => verifyGoogleIdToken(token, CLIENT_ID, { fetchKeys }), /audience/);
});

test('rejects a token from an untrusted issuer', async () => {
  const token = makeToken({ iss: 'https://evil.example.com' });
  await assert.rejects(() => verifyGoogleIdToken(token, CLIENT_ID, { fetchKeys }), /issuer/);
});

test('rejects an expired token', async () => {
  const token = makeToken({ exp: Math.floor(Date.now() / 1000) - 60 });
  await assert.rejects(() => verifyGoogleIdToken(token, CLIENT_ID, { fetchKeys }), /expired/);
});

test('rejects a token with a bad signature', async () => {
  const token = makeToken({ tamper: true });
  await assert.rejects(() => verifyGoogleIdToken(token, CLIENT_ID, { fetchKeys }), /signature/);
});

test('rejects a token signed with an unexpected algorithm', async () => {
  const token = makeToken({ alg: 'HS256' });
  await assert.rejects(() => verifyGoogleIdToken(token, CLIENT_ID, { fetchKeys }), /algorithm/);
});

test('rejects when no signing key matches the token kid', async () => {
  const token = makeToken({ kid: 'unknown-kid' });
  await assert.rejects(() => verifyGoogleIdToken(token, CLIENT_ID, { fetchKeys }), /signing key/);
});
