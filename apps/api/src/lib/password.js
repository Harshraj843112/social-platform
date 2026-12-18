import { randomBytes, scrypt as _scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

// Password hashing with Node's built-in scrypt. We deliberately avoid native
// modules (argon2/bcrypt) because this machine's WDAC policy blocks freshly
// downloaded native .node addons. scrypt is memory-hard and built in, so it is
// both safe and dependency-free here.
const scrypt = promisify(_scrypt);
const KEY_LENGTH = 64;
const SALT_BYTES = 16;

/** Hash a plaintext password. Returns "salt:hash" (both hex). */
export async function hashPassword(plain) {
  if (typeof plain !== 'string' || plain.length === 0) {
    throw new TypeError('password must be a non-empty string');
  }
  const salt = randomBytes(SALT_BYTES).toString('hex');
  const derived = await scrypt(plain, salt, KEY_LENGTH);
  return `${salt}:${derived.toString('hex')}`;
}

/**
 * Verify a plaintext password against a stored "salt:hash".
 * Constant-time comparison; returns false for any malformed input rather than
 * throwing, so a corrupt stored value can never crash a login.
 */
export async function verifyPassword(plain, stored) {
  if (typeof plain !== 'string' || typeof stored !== 'string') return false;
  const [salt, hashHex] = stored.split(':');
  if (!salt || !hashHex) return false;

  let expected;
  try {
    expected = Buffer.from(hashHex, 'hex');
  } catch {
    return false;
  }
  const derived = await scrypt(plain, salt, KEY_LENGTH);
  if (expected.length !== derived.length) return false;
  return timingSafeEqual(expected, derived);
}
