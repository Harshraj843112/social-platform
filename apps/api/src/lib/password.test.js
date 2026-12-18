import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { hashPassword, verifyPassword } from './password.js';

describe('password hashing (scrypt)', () => {
  it('hashes to a salt:hash string and is salted (unique each time)', async () => {
    const a = await hashPassword('correct horse battery');
    const b = await hashPassword('correct horse battery');
    assert.match(a, /^[0-9a-f]+:[0-9a-f]+$/);
    assert.notEqual(a, b); // random salt -> different stored value
  });

  it('verifies a correct password', async () => {
    const stored = await hashPassword('s3cret-pass');
    assert.equal(await verifyPassword('s3cret-pass', stored), true);
  });

  it('rejects a wrong password', async () => {
    const stored = await hashPassword('s3cret-pass');
    assert.equal(await verifyPassword('wrong-pass', stored), false);
  });

  it('returns false (never throws) for malformed stored values', async () => {
    assert.equal(await verifyPassword('x', 'not-a-valid-hash'), false);
    assert.equal(await verifyPassword('x', ''), false);
    assert.equal(await verifyPassword('x', null), false);
  });

  it('rejects an empty password at hash time', async () => {
    await assert.rejects(() => hashPassword(''), TypeError);
  });
});
