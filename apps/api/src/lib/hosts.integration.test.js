import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { prisma } from './prisma.js';
import { dbAvailable } from '../test-helpers/db.js';
import {
  getHostStatus,
  applyForHost,
  setAvailability,
  listHostApplications,
  decideHostApplication,
} from './hosts.js';

// Live tests for host verification + availability. They run against the real DB
// when reachable and SKIP cleanly otherwise. Each test makes its own throwaway
// users (email prefix `hosttest_`); the after-hook removes them.

const PREFIX = 'hosttest_';
const dbUp = await dbAvailable();
const skip = dbUp ? false : 'database unavailable';

let seq = 0;
async function mkUser(role = 'CUSTOMER') {
  seq += 1;
  return prisma.user.create({
    data: {
      email: `${PREFIX}${Date.now()}_${seq}@example.test`,
      dateOfBirth: new Date('1995-01-01'),
      displayName: `Host Test ${seq}`,
      role,
      profile: { create: { languages: ['Hindi'], interests: [] } },
    },
  });
}

const profileOf = (userId) => prisma.profile.findUnique({ where: { userId } });
const roleOf = async (userId) =>
  (await prisma.user.findUnique({ where: { id: userId }, select: { role: true } })).role;

after(async () => {
  if (!dbUp) return;
  const users = await prisma.user.findMany({
    where: { email: { startsWith: PREFIX } },
    select: { id: true },
  });
  const ids = users.map((u) => u.id);
  if (ids.length) await prisma.user.deleteMany({ where: { id: { in: ids } } }); // Profile cascades
  await prisma.$disconnect();
});

test('apply → PENDING, idempotent, and refused once already a host', { skip }, async () => {
  const user = await mkUser();
  const first = await applyForHost(user.id);
  assert.equal(first.verificationStatus, 'PENDING');
  const p = await profileOf(user.id);
  assert.equal(p.verificationStatus, 'PENDING');
  assert.ok(p.verificationRequestedAt, 'request time recorded');

  const again = await applyForHost(user.id); // idempotent
  assert.equal(again.verificationStatus, 'PENDING');

  await prisma.user.update({ where: { id: user.id }, data: { role: 'HOST' } });
  await assert.rejects(() => applyForHost(user.id), (e) => e.code === 'ALREADY_HOST');
});

test('admin VERIFIED promotes to HOST; REJECTED does not', { skip }, async () => {
  const approve = await mkUser();
  await applyForHost(approve.id);
  const decided = await decideHostApplication(approve.id, 'VERIFIED');
  assert.equal(decided.verificationStatus, 'VERIFIED');
  assert.equal(decided.role, 'HOST');
  assert.equal((await profileOf(approve.id)).verificationStatus, 'VERIFIED');
  assert.equal(await roleOf(approve.id), 'HOST');

  const reject = await mkUser();
  await applyForHost(reject.id);
  const r = await decideHostApplication(reject.id, 'REJECTED');
  assert.equal(r.verificationStatus, 'REJECTED');
  assert.equal((await profileOf(reject.id)).verificationStatus, 'REJECTED');
  assert.equal(await roleOf(reject.id), 'CUSTOMER'); // not promoted
});

test('deciding a non-pending application is refused', { skip }, async () => {
  const user = await mkUser(); // still UNVERIFIED, never applied
  await assert.rejects(() => decideHostApplication(user.id, 'VERIFIED'), (e) => e.code === 'NOT_PENDING');
});

test('availability: only a verified host can toggle it', { skip }, async () => {
  const customer = await mkUser();
  await assert.rejects(() => setAvailability(customer.id, true), (e) => e.code === 'NOT_A_HOST');

  const host = await mkUser();
  await applyForHost(host.id);
  await decideHostApplication(host.id, 'VERIFIED'); // now HOST + VERIFIED
  const res = await setAvailability(host.id, true);
  assert.equal(res.isAvailable, true);
  assert.equal((await profileOf(host.id)).isAvailable, true);

  const status = await getHostStatus(host.id);
  assert.deepEqual(
    { isHost: status.isHost, verificationStatus: status.verificationStatus, isAvailable: status.isAvailable },
    { isHost: true, verificationStatus: 'VERIFIED', isAvailable: true },
  );
});

test('admin application list shows only public applicant fields (no email)', { skip }, async () => {
  const applicant = await mkUser();
  await applyForHost(applicant.id);
  const { applications } = await listHostApplications({ limit: 50 });
  const row = applications.find((a) => a.userId === applicant.id);
  assert.ok(row, 'pending applicant is listed');
  assert.equal(row.email, undefined); // never leaks email
  assert.equal(row.displayName, applicant.displayName);
  assert.ok(Array.isArray(row.languages));
});
