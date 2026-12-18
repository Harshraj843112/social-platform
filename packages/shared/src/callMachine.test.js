import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { CALL_STATES, CALL_TRANSITIONS } from './constants.js';
import {
  isCallState,
  nextStates,
  canTransition,
  assertTransition,
  isBillable,
  isTerminal,
  isFinalOutcome,
  applyTransition,
  billableSecondsFromSegments,
  priceForCall,
  runway,
} from './callMachine.js';

const S = CALL_STATES;
const ALL = Object.values(CALL_STATES);

describe('state predicates', () => {
  it('isCallState recognises every known state and rejects others', () => {
    for (const s of ALL) assert.equal(isCallState(s), true);
    assert.equal(isCallState('NONSENSE'), false);
    assert.equal(isCallState(undefined), false);
    assert.equal(isCallState(null), false);
  });

  it('isBillable is true only for PAID_ACTIVE', () => {
    for (const s of ALL) assert.equal(isBillable(s), s === S.PAID_ACTIVE);
    assert.equal(isBillable(undefined), false);
  });

  it('isTerminal is true only for SETTLED (no onward transition)', () => {
    for (const s of ALL) assert.equal(isTerminal(s), s === S.SETTLED);
  });

  it('isFinalOutcome covers ENDED/FAILED/REJECTED/CANCELLED/TIMEOUT/SETTLED only', () => {
    const finals = new Set([S.ENDED, S.FAILED, S.REJECTED, S.CANCELLED, S.TIMEOUT, S.SETTLED]);
    for (const s of ALL) assert.equal(isFinalOutcome(s), finals.has(s));
  });

  it('isTerminal / isFinalOutcome throw on an unknown state', () => {
    assert.throws(() => isTerminal('NOPE'), /Unknown call state/);
    assert.throws(() => isFinalOutcome('NOPE'), /Unknown call state/);
  });
});

describe('transitions', () => {
  it('allows every transition listed in the table', () => {
    for (const [from, tos] of Object.entries(CALL_TRANSITIONS)) {
      for (const to of tos) {
        assert.equal(canTransition(from, to), true, `${from} -> ${to} should be allowed`);
        assert.equal(assertTransition(from, to), to);
      }
    }
  });

  it('rejects every transition NOT in the table', () => {
    for (const from of ALL) {
      for (const to of ALL) {
        if (from === to) continue;
        const allowed = CALL_TRANSITIONS[from].includes(to);
        if (allowed) continue;
        assert.equal(canTransition(from, to), false, `${from} -> ${to} should be rejected`);
        assert.throws(() => assertTransition(from, to), /Illegal call transition/);
      }
    }
  });

  it('canTransition is false for unknown states; assertTransition throws', () => {
    assert.equal(canTransition('X', S.RINGING), false);
    assert.equal(canTransition(S.CREATED, 'X'), false);
    assert.throws(() => assertTransition('X', S.RINGING), /Unknown call state/);
  });

  it('assertTransition names both states in its message', () => {
    assert.throws(() => assertTransition(S.CREATED, S.PAID_ACTIVE), /CREATED -> PAID_ACTIVE/);
  });

  it('nextStates returns a mutable copy that does not affect the source', () => {
    const copy = nextStates(S.CREATED);
    copy.push('HACKED');
    assert.ok(!CALL_TRANSITIONS[S.CREATED].includes('HACKED'));
  });
});

describe('applyTransition — idempotent and order-safe', () => {
  it('advances on a legal transition', () => {
    assert.deepEqual(applyTransition(S.CREATED, S.RINGING), { state: S.RINGING, changed: true });
  });

  it('is a no-op when the state is unchanged (duplicate event)', () => {
    assert.deepEqual(applyTransition(S.PAID_ACTIVE, S.PAID_ACTIVE), {
      state: S.PAID_ACTIVE,
      changed: false,
    });
  });

  it('treats a duplicated TERMINAL event as a no-op (END twice)', () => {
    // First END already moved the call to ENDED; a second END must not error.
    assert.deepEqual(applyTransition(S.ENDED, S.ENDED), { state: S.ENDED, changed: false });
    assert.deepEqual(applyTransition(S.SETTLED, S.SETTLED), { state: S.SETTLED, changed: false });
  });

  it('rejects an out-of-order event', () => {
    assert.throws(() => applyTransition(S.CREATED, S.PAID_ACTIVE), /Illegal call transition/);
    assert.throws(() => applyTransition(S.RINGING, S.CONNECTED), /Illegal call transition/);
  });

  it('rejects any event on an already-terminal call (except re-affirming / settling)', () => {
    assert.throws(() => applyTransition(S.SETTLED, S.ENDED), /Illegal call transition/);
    assert.throws(() => applyTransition(S.ENDED, S.PAID_ACTIVE), /Illegal call transition/);
    // Settlement is the one legal move out of a final outcome.
    assert.deepEqual(applyTransition(S.ENDED, S.SETTLED), { state: S.SETTLED, changed: true });
  });

  it('walks a full happy-path paid call', () => {
    const path = [
      S.CREATED,
      S.RINGING,
      S.ACCEPTED,
      S.CONNECTING,
      S.CONNECTED,
      S.FREE_TRIAL,
      S.AWAITING_PAID_CONSENT,
      S.PAID_ACTIVE,
      S.ENDED,
      S.SETTLED,
    ];
    let state = path[0];
    for (let i = 1; i < path.length; i += 1) {
      const res = applyTransition(state, path[i]);
      assert.equal(res.changed, true);
      state = res.state;
    }
    assert.equal(state, S.SETTLED);
    assert.equal(isTerminal(state), true);
  });

  it('supports a reconnect (PAID_ACTIVE -> RECONNECTING -> PAID_ACTIVE)', () => {
    let { state } = applyTransition(S.PAID_ACTIVE, S.RECONNECTING);
    assert.equal(state, S.RECONNECTING);
    ({ state } = applyTransition(state, S.PAID_ACTIVE));
    assert.equal(state, S.PAID_ACTIVE);
  });
});

describe('billableSecondsFromSegments — only PAID_ACTIVE counts', () => {
  const seg = (state, startedAt, endedAt) => ({ state, startedAt, endedAt });

  it('counts only PAID_ACTIVE time and ignores trial / connecting / ringing', () => {
    const segments = [
      seg(S.RINGING, 0, 5_000),
      seg(S.CONNECTING, 5_000, 7_000),
      seg(S.CONNECTED, 7_000, 8_000),
      seg(S.FREE_TRIAL, 8_000, 23_000), // 15s free trial — never billed
      seg(S.PAID_ACTIVE, 23_000, 83_000), // 60s paid
    ];
    assert.equal(billableSecondsFromSegments(segments), 60);
  });

  it('sums multiple paid segments across a reconnect', () => {
    const segments = [
      seg(S.PAID_ACTIVE, 0, 30_000), // 30s
      seg(S.RECONNECTING, 30_000, 34_000), // not billed
      seg(S.PAID_ACTIVE, 34_000, 54_000), // 20s
    ];
    assert.equal(billableSecondsFromSegments(segments), 50);
  });

  it('bills zero when paid time is zero (zero balance at paid start)', () => {
    assert.equal(billableSecondsFromSegments([seg(S.PAID_ACTIVE, 1000, 1000)]), 0);
    assert.equal(billableSecondsFromSegments([]), 0);
  });

  it('bills zero for consent rejected (ended straight from AWAITING_PAID_CONSENT)', () => {
    const segments = [
      seg(S.FREE_TRIAL, 0, 15_000),
      seg(S.AWAITING_PAID_CONSENT, 15_000, 20_000), // customer declined — no paid segment
    ];
    assert.equal(billableSecondsFromSegments(segments), 0);
  });

  it('bills zero for unconnected outcomes (ringing/failed/rejected/cancelled/timeout)', () => {
    for (const bad of [S.RINGING, S.FAILED, S.REJECTED, S.CANCELLED, S.TIMEOUT, S.CONNECTING]) {
      assert.equal(billableSecondsFromSegments([seg(bad, 0, 60_000)]), 0, `${bad} must not bill`);
    }
  });

  it('ignores open/invalid segments (missing, non-finite, or non-positive duration)', () => {
    const segments = [
      seg(S.PAID_ACTIVE, 0, 10_000), // 10s
      seg(S.PAID_ACTIVE, 50_000, null), // open — ignored
      seg(S.PAID_ACTIVE, 90_000, 80_000), // negative — ignored
      { state: S.PAID_ACTIVE }, // no timestamps — ignored
    ];
    assert.equal(billableSecondsFromSegments(segments), 10);
  });

  it('rounds to the nearest whole second', () => {
    assert.equal(billableSecondsFromSegments([seg(S.PAID_ACTIVE, 0, 2_400)]), 2);
    assert.equal(billableSecondsFromSegments([seg(S.PAID_ACTIVE, 0, 2_500)]), 3);
  });

  it('throws on a non-array', () => {
    assert.throws(() => billableSecondsFromSegments('nope'), TypeError);
  });
});

describe('priceForCall', () => {
  it('prices whole and partial minutes at the per-minute rate', () => {
    assert.equal(priceForCall({ billableSeconds: 60, pricePerMinuteMinor: 500 }), 500);
    assert.equal(priceForCall({ billableSeconds: 30, pricePerMinuteMinor: 500 }), 250);
    assert.equal(priceForCall({ billableSeconds: 90, pricePerMinuteMinor: 900 }), 1350);
  });

  it('charges nothing for a zero-second (never-connected / consent-rejected) call', () => {
    assert.equal(priceForCall({ billableSeconds: 0, pricePerMinuteMinor: 500 }), 0);
  });

  it('rejects a negative or non-integer duration (via priceForSeconds)', () => {
    assert.throws(() => priceForCall({ billableSeconds: -1, pricePerMinuteMinor: 500 }), TypeError);
    assert.throws(() => priceForCall({ billableSeconds: 1.5, pricePerMinuteMinor: 500 }), TypeError);
  });
});

describe('runway', () => {
  it('computes seconds until zero and until the low-balance warning', () => {
    // ₹50.00 = 5000 paise at ₹5.00/min (500 paise/min) -> 600s of paid media.
    assert.deepEqual(runway({ balanceMinor: 5000, pricePerMinuteMinor: 500, lowBalanceWarningSeconds: 20 }), {
      secondsUntilWarning: 580,
      secondsUntilZero: 600,
    });
  });

  it('floors to whole payable seconds', () => {
    // 100 paise at 900/min -> 100*60/900 = 6.66s -> 6s.
    assert.equal(runway({ balanceMinor: 100, pricePerMinuteMinor: 900 }).secondsUntilZero, 6);
  });

  it('clamps the warning to zero when the balance is below the warning window', () => {
    assert.deepEqual(runway({ balanceMinor: 1000, pricePerMinuteMinor: 500, lowBalanceWarningSeconds: 300 }), {
      secondsUntilWarning: 0,
      secondsUntilZero: 120,
    });
  });

  it('returns zero runway for a zero balance', () => {
    assert.deepEqual(runway({ balanceMinor: 0, pricePerMinuteMinor: 500, lowBalanceWarningSeconds: 20 }), {
      secondsUntilWarning: 0,
      secondsUntilZero: 0,
    });
  });

  it('treats a non-positive price as infinite runway (free)', () => {
    assert.deepEqual(runway({ balanceMinor: 5000, pricePerMinuteMinor: 0 }), {
      secondsUntilWarning: Infinity,
      secondsUntilZero: Infinity,
    });
  });

  it('accepts a BigInt balance (coerced; per-call amounts are small)', () => {
    assert.equal(runway({ balanceMinor: 5000n, pricePerMinuteMinor: 500 }).secondsUntilZero, 600);
  });

  it('throws on a negative balance or price', () => {
    assert.throws(() => runway({ balanceMinor: -1, pricePerMinuteMinor: 500 }), TypeError);
    assert.throws(() => runway({ balanceMinor: 100, pricePerMinuteMinor: -5 }), TypeError);
  });
});
