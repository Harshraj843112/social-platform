import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  PRESENCE_STATES,
  DEFAULT_ONLINE_WINDOW_SECONDS,
  DEFAULT_AWAY_WINDOW_SECONDS,
  isOnline,
  presenceStatus,
  lastSeenLabel,
} from './presence.js';

// A fixed reference instant so every case is deterministic (no real clock).
const NOW = 1_700_000_000_000;
const s = (n) => n * 1000;

test('PRESENCE_STATES is a frozen 3-state enum', () => {
  assert.deepEqual(Object.values(PRESENCE_STATES).sort(), ['AWAY', 'OFFLINE', 'ONLINE']);
  assert.ok(Object.isFrozen(PRESENCE_STATES));
  assert.equal(DEFAULT_ONLINE_WINDOW_SECONDS, 120);
  assert.equal(DEFAULT_AWAY_WINDOW_SECONDS, 600);
});

test('isOnline: within / at / past the window', () => {
  assert.equal(isOnline(NOW - s(60), NOW), true); // 60s ago, inside 120s
  assert.equal(isOnline(NOW - s(120), NOW), true); // exactly at the boundary
  assert.equal(isOnline(NOW - s(121), NOW), false); // just past
  assert.equal(isOnline(NOW + s(5), NOW), true); // future (clock skew) counts online
  assert.equal(isOnline(NOW - s(10), NOW, 5), false); // custom tighter window
});

test('isOnline: accepts Date and ISO string, rejects junk without throwing', () => {
  assert.equal(isOnline(new Date(NOW - s(10)), NOW), true);
  assert.equal(isOnline(new Date(NOW - s(10)).toISOString(), NOW), true);
  assert.equal(isOnline(null, NOW), false);
  assert.equal(isOnline(undefined, NOW), false);
  assert.equal(isOnline('not-a-date', NOW), false);
  assert.doesNotThrow(() => isOnline({}, NOW));
  assert.equal(isOnline({}, NOW), false);
});

test('presenceStatus: online / away / offline bands', () => {
  assert.equal(presenceStatus(NOW - s(60), NOW), PRESENCE_STATES.ONLINE);
  assert.equal(presenceStatus(NOW - s(120), NOW), PRESENCE_STATES.ONLINE); // boundary
  assert.equal(presenceStatus(NOW - s(300), NOW), PRESENCE_STATES.AWAY);
  assert.equal(presenceStatus(NOW - s(600), NOW), PRESENCE_STATES.AWAY); // boundary
  assert.equal(presenceStatus(NOW - s(601), NOW), PRESENCE_STATES.OFFLINE);
  assert.equal(presenceStatus(null, NOW), PRESENCE_STATES.OFFLINE);
  assert.equal(presenceStatus('garbage', NOW), PRESENCE_STATES.OFFLINE);
});

test('lastSeenLabel: now / minutes / hours / days / offline', () => {
  assert.equal(lastSeenLabel(NOW - s(30), NOW), 'Active now');
  assert.equal(lastSeenLabel(NOW + s(10), NOW), 'Active now'); // future
  assert.equal(lastSeenLabel(NOW - s(60), NOW), 'Active 1m ago'); // 60s → 1 minute
  assert.equal(lastSeenLabel(NOW - s(5 * 60), NOW), 'Active 5m ago');
  assert.equal(lastSeenLabel(NOW - s(2 * 3600), NOW), 'Active 2h ago');
  assert.equal(lastSeenLabel(NOW - s(3 * 86400), NOW), 'Active 3d ago');
  assert.equal(lastSeenLabel(null, NOW), 'Offline');
  assert.doesNotThrow(() => lastSeenLabel(NaN, NOW));
  assert.equal(lastSeenLabel(NaN, NOW), 'Offline');
});
