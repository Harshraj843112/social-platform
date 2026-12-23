import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { io as ioClient } from 'socket.io-client';
import { createApp } from './app.js';
import { setupSocket } from './socket.js';
import { signAccessToken } from './lib/tokens.js';
import { prisma } from './lib/prisma.js';
import { dbAvailable } from './test-helpers/db.js';

// End-to-end Socket.IO signalling test: two real client sockets (caller + callee)
// connect with their access tokens, the caller drives the call over REST, and we
// assert the OTHER participant receives the matching socket event. Proves the
// handshake auth, per-user rooms, and the controller's emits all line up. Runs
// against the live DB when reachable; SKIPs cleanly otherwise.

const PREFIX = 'socktest_';
const dbUp = await dbAvailable();
const skip = dbUp ? false : 'database unavailable';
const SECRET = process.env.ACCESS_TOKEN_SECRET;

let seq = 0;
async function mkUser(balanceMinor) {
  seq += 1;
  return prisma.user.create({
    data: {
      email: `${PREFIX}${Date.now()}_${seq}@example.test`,
      dateOfBirth: new Date('1995-01-01'),
      displayName: `Sock Test ${seq}`,
      role: 'CUSTOMER',
      profile: { create: { languages: [], interests: [] } },
      wallet: { create: { purchasedMinor: BigInt(balanceMinor) } },
    },
  });
}

/** Resolve with the next event of `name`, or reject after `ms`. */
function waitFor(socket, name, ms = 4000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`timed out waiting for ${name}`)), ms);
    socket.once(name, (payload) => {
      clearTimeout(timer);
      resolve(payload);
    });
  });
}

after(async () => {
  if (!dbUp) return;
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
  await prisma.$disconnect();
});

test('socket signalling: incoming → accepted → ended reach the right participant', { skip }, async () => {
  const caller = await mkUser(100000); // well funded
  const callee = await mkUser(0);

  // Start a real listening HTTP server + Socket.IO on an ephemeral port.
  const app = createApp();
  const server = app.listen(0);
  await once(server, 'listening');
  setupSocket(server);
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;

  const callerToken = signAccessToken({ id: caller.id, role: caller.role }, SECRET, 300);
  const calleeToken = signAccessToken({ id: callee.id, role: callee.role }, SECRET, 300);

  const callerSock = ioClient(base, { auth: { token: callerToken }, transports: ['websocket'] });
  const calleeSock = ioClient(base, { auth: { token: calleeToken }, transports: ['websocket'] });

  const post = (path, token, body) =>
    fetch(`${base}${path}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
      body: body ? JSON.stringify(body) : undefined,
    });

  try {
    await Promise.all([once(callerSock, 'connect'), once(calleeSock, 'connect')]);

    // Caller initiates → callee must receive call:incoming.
    const incomingP = waitFor(calleeSock, 'call:incoming');
    const res = await post('/calls', callerToken, { calleeId: callee.id, type: 'AUDIO' });
    assert.equal(res.status, 201);
    const { call } = await res.json();
    const incoming = await incomingP;
    assert.equal(incoming.call.id, call.id);
    assert.equal(incoming.from.id, caller.id);
    assert.equal(typeof incoming.call.pricePerMinuteMinor, 'number'); // BigInt serialised

    // Callee accepts → caller must receive call:accepted.
    const acceptedP = waitFor(callerSock, 'call:accepted');
    await post(`/calls/${call.id}/ring`, callerToken);
    const acceptRes = await post(`/calls/${call.id}/accept`, calleeToken);
    assert.equal(acceptRes.status, 200);
    assert.equal((await acceptedP).callId, call.id);

    // Connect media (→ FREE_TRIAL): from there ENDED is a valid transition.
    const connectedP = waitFor(calleeSock, 'call:connected');
    const connRes = await post(`/calls/${call.id}/connect`, callerToken);
    assert.equal(connRes.status, 200);
    assert.equal((await connectedP).callId, call.id);

    // Either party ends → both must receive call:ended.
    const callerEndedP = waitFor(callerSock, 'call:ended');
    const calleeEndedP = waitFor(calleeSock, 'call:ended');
    const endRes = await post(`/calls/${call.id}/end`, calleeToken);
    assert.equal(endRes.status, 200);
    const [e1, e2] = await Promise.all([callerEndedP, calleeEndedP]);
    assert.equal(e1.callId, call.id);
    assert.equal(e2.callId, call.id);
  } finally {
    callerSock.close();
    calleeSock.close();
    await new Promise((r) => server.close(r));
  }
});

test('webrtc signalling relay: offer reaches the peer and carries the authenticated sender', { skip }, async () => {
  const caller = await mkUser(0);
  const callee = await mkUser(0);

  const app = createApp();
  const server = app.listen(0);
  await once(server, 'listening');
  setupSocket(server);
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;

  const callerToken = signAccessToken({ id: caller.id, role: caller.role }, SECRET, 300);
  const calleeToken = signAccessToken({ id: callee.id, role: callee.role }, SECRET, 300);
  const callerSock = ioClient(base, { auth: { token: callerToken }, transports: ['websocket'] });
  const calleeSock = ioClient(base, { auth: { token: calleeToken }, transports: ['websocket'] });

  try {
    await Promise.all([once(callerSock, 'connect'), once(calleeSock, 'connect')]);

    // Caller sends an offer to the callee — and tries to spoof `from`.
    const offerP = waitFor(calleeSock, 'rtc:offer');
    callerSock.emit('rtc:offer', {
      toUserId: callee.id,
      callId: 'call_demo',
      sdp: { type: 'offer', sdp: 'v=0...' },
      from: 'spoofed-id', // must be ignored
    });
    const offer = await offerP;
    assert.equal(offer.callId, 'call_demo');
    assert.equal(offer.sdp.type, 'offer');
    assert.equal(offer.from, caller.id); // the server stamps the REAL sender, not the payload
    assert.notEqual(offer.from, 'spoofed-id');

    // An ICE candidate relays back the other way with the authenticated `from`.
    const iceP = waitFor(callerSock, 'rtc:ice');
    calleeSock.emit('rtc:ice', {
      toUserId: caller.id,
      callId: 'call_demo',
      candidate: { candidate: 'candidate:1 ...' },
    });
    const ice = await iceP;
    assert.equal(ice.from, callee.id);
    assert.ok(ice.candidate);

    // A relay with no/blank target is dropped (no crash, nothing delivered).
    let leaked = false;
    callerSock.once('rtc:answer', () => {
      leaked = true;
    });
    calleeSock.emit('rtc:answer', { toUserId: '', sdp: { type: 'answer' } });
    await new Promise((r) => setTimeout(r, 150));
    assert.equal(leaked, false);
  } finally {
    callerSock.close();
    calleeSock.close();
    await new Promise((r) => server.close(r));
  }
});

test('socket handshake rejects a missing/invalid token', { skip }, async () => {
  const app = createApp();
  const server = app.listen(0);
  await once(server, 'listening');
  setupSocket(server);
  const { port } = server.address();
  const sock = ioClient(`http://127.0.0.1:${port}`, {
    auth: { token: 'not-a-real-token' },
    transports: ['websocket'],
  });
  try {
    const [err] = await once(sock, 'connect_error');
    assert.match(err.message, /UNAUTHENTICATED/);
  } finally {
    sock.close();
    await new Promise((r) => server.close(r));
  }
});
