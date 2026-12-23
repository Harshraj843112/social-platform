import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { splitEarning } from '@social-platform/shared';
import { prisma } from './prisma.js';
import { dbAvailable } from '../test-helpers/db.js';
import * as calls from './calls.js';

// Live tests for listCallHistory: the signed-in user's own calls only (IDOR-safe),
// each row carrying the counterpart's PUBLIC fields and the money figure that
// belongs to the viewer (caller sees paid, host sees earned). SKIP without a DB.

const PREFIX = 'histtest_';
const dbUp = await dbAvailable();
const skip = dbUp ? false : 'database unavailable';

let seq = 0;
async function mkUser(balanceMinor, role = 'CUSTOMER') {
  seq += 1;
  return prisma.user.create({
    data: {
      email: `${PREFIX}${Date.now()}_${seq}@example.test`,
      dateOfBirth: new Date('1995-01-01'),
      displayName: `Hist Test ${seq}`,
      role,
      profile: { create: { languages: [], interests: [] } },
      wallet: { create: { purchasedMinor: BigInt(balanceMinor) } },
    },
  });
}

async function runPaidCall(callerId, calleeId) {
  let call = await calls.initiateCall({ callerId, calleeId, type: 'AUDIO' });
  call = await calls.ringCall(call.id);
  call = await calls.acceptCall(call.id);
  call = await calls.connectCall(call.id);
  call = await calls.expireTrial(call.id);
  call = await calls.consentPaid(call.id);
  await calls.chargeTick(call.id, new Date(Date.now() + 10_000)); // ~10 paid seconds
  await calls.endCall(call.id, 'DONE');
  return call.id;
}

after(async () => {
  try {
    const users = await prisma.user.findMany({
      where: { email: { startsWith: PREFIX } },
      select: { id: true },
    });
    const ids = users.map((u) => u.id);
    if (ids.length) {
      await prisma.call.deleteMany({
        where: { OR: [{ callerId: { in: ids } }, { calleeId: { in: ids } }] },
      });
      await prisma.ledgerEntry.deleteMany({ where: { userId: { in: ids } } });
      await prisma.user.deleteMany({ where: { id: { in: ids } } });
    }
  } catch {
    // best-effort cleanup
  }
  await prisma.$disconnect();
});

test('history shows the viewer their own role and figure; no email leaked', { skip }, async () => {
  const caller = await mkUser(100000);
  const host = await mkUser(0, 'HOST');
  const callId = await runPaidCall(caller.id, host.id);

  const settled = await prisma.call.findUnique({
    where: { id: callId },
    select: { chargedMinor: true, commissionPercent: true },
  });
  const charged = Number(settled.chargedMinor);
  const hostMinor = splitEarning(charged, Number(settled.commissionPercent)).hostMinor;
  assert.ok(charged > 0, 'the call should have been charged');

  // Caller's view: direction 'paid', amount = what they paid, peer = host.
  const callerView = await calls.listCallHistory(caller.id, {});
  const callerRow = callerView.calls.find((c) => c.id === callId);
  assert.ok(callerRow, 'caller sees the call in their history');
  assert.equal(callerRow.direction, 'paid');
  assert.equal(callerRow.amountMinor, charged);
  assert.equal(callerRow.peer.id, host.id);
  assert.deepEqual(Object.keys(callerRow.peer).sort(), ['avatarUrl', 'displayName', 'id']);

  // Host's view: direction 'earned', amount = host split.
  const hostView = await calls.listCallHistory(host.id, {});
  const hostRow = hostView.calls.find((c) => c.id === callId);
  assert.ok(hostRow, 'host sees the call in their history');
  assert.equal(hostRow.direction, 'earned');
  assert.equal(hostRow.amountMinor, hostMinor);
  assert.equal(hostRow.peer.id, caller.id);
});

test('history is IDOR-safe: an unrelated user never sees the call', { skip }, async () => {
  const caller = await mkUser(100000);
  const host = await mkUser(0, 'HOST');
  const stranger = await mkUser(0);
  const callId = await runPaidCall(caller.id, host.id);

  const strangerView = await calls.listCallHistory(stranger.id, {});
  assert.equal(
    strangerView.calls.find((c) => c.id === callId),
    undefined,
    'a user who was neither party sees nothing of the call',
  );
});
