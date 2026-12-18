import { CALL_STATES, CALL_TRANSITIONS, BILLABLE_STATES } from './constants.js';
import { priceForSeconds } from './money.js';

// Server-authoritative call state machine + billing math — PURE functions only
// (no DB, no I/O, no clock). The server owns call state and billable duration;
// client timers are never trusted for settlement. LiveKit/Prisma wiring lives in
// the API layer (Phase 4) and is deliberately NOT in here, so every rule below
// is unit-testable in isolation. The transition table itself is the single
// source of truth (constants.CALL_TRANSITIONS); nothing here hardcodes a second
// copy of it.

const STATES = new Set(Object.values(CALL_STATES));

/** Is `state` a known call state? */
export function isCallState(state) {
  return STATES.has(state);
}

function assertKnown(state, label) {
  if (!isCallState(state)) {
    throw new Error(`Unknown call state (${label}): ${JSON.stringify(state)}`);
  }
}

/** The states reachable in one step from `state` (a fresh copy, safe to mutate). */
export function nextStates(state) {
  assertKnown(state, 'state');
  return [...CALL_TRANSITIONS[state]];
}

/** True if `from -> to` is an allowed transition. False for unknown states. */
export function canTransition(from, to) {
  if (!isCallState(from) || !isCallState(to)) return false;
  return CALL_TRANSITIONS[from].includes(to);
}

/** Like canTransition but throws a clear error naming both states. Returns `to`. */
export function assertTransition(from, to) {
  assertKnown(from, 'from');
  assertKnown(to, 'to');
  if (!CALL_TRANSITIONS[from].includes(to)) {
    throw new Error(`Illegal call transition: ${from} -> ${to}`);
  }
  return to;
}

/** States in which paid billing accrues (PAID_ACTIVE only). */
export function isBillable(state) {
  return BILLABLE_STATES.includes(state);
}

/** True only for a fully final state with no onward transition (SETTLED). */
export function isTerminal(state) {
  assertKnown(state, 'state');
  return CALL_TRANSITIONS[state].length === 0;
}

/**
 * True for a call whose outcome is decided — the only move left (if any) is
 * SETTLED. Covers ENDED / FAILED / REJECTED / CANCELLED / TIMEOUT / SETTLED.
 * Derived from the transition table so it can never drift from it.
 */
export function isFinalOutcome(state) {
  assertKnown(state, 'state');
  return CALL_TRANSITIONS[state].every((s) => s === CALL_STATES.SETTLED);
}

/**
 * Apply a target state to the current one, idempotently and order-safely:
 *   - the same state again (incl. a duplicated terminal event) is a no-op
 *     → { state: from, changed: false };
 *   - a legal transition advances → { state: to, changed: true };
 *   - anything else — an out-of-order event, or any event on an already-terminal
 *     call other than re-affirming it — throws (rejected, never silently applied).
 * The caller persists the returned state only when `changed` is true.
 */
export function applyTransition(from, to) {
  assertKnown(from, 'from');
  assertKnown(to, 'to');
  if (from === to) return { state: from, changed: false };
  assertTransition(from, to);
  return { state: to, changed: true };
}

/**
 * Billable seconds from a call's recorded segments. Counts ONLY PAID_ACTIVE
 * time: RINGING / CONNECTING / CONNECTED / FREE_TRIAL and every failed, rejected,
 * cancelled, timed-out or disconnected segment contribute nothing — so the free
 * trial and any unconnected time are never billed. Each segment is
 * { state, startedAt, endedAt } in epoch ms; a segment with a missing, non-finite
 * or non-positive duration is ignored (an in-progress paid segment must be closed
 * by the caller with a snapshot `endedAt`). Rounds to the nearest whole second.
 */
export function billableSecondsFromSegments(segments) {
  if (!Array.isArray(segments)) {
    throw new TypeError('billableSecondsFromSegments expects an array of segments');
  }
  let ms = 0;
  for (const seg of segments) {
    if (!seg || !isBillable(seg.state)) continue;
    const { startedAt, endedAt } = seg;
    if (!Number.isFinite(startedAt) || !Number.isFinite(endedAt)) continue;
    const duration = endedAt - startedAt;
    if (duration > 0) ms += duration;
  }
  return Math.round(ms / 1000);
}

/** Gross billable minor units for a call, at the given per-minute price. */
export function priceForCall({ billableSeconds, pricePerMinuteMinor }) {
  return priceForSeconds(billableSeconds, pricePerMinuteMinor);
}

/**
 * Paid-call runway from the customer's remaining balance — pure arithmetic in
 * integer minor units. Returns how many seconds of paid media the balance covers
 * (`secondsUntilZero`, floored: you only get whole seconds you can fully pay for)
 * and when to raise the low-balance warning (`secondsUntilWarning`). A
 * non-positive price means no charge, so the runway is Infinite. Pass Number
 * minor units — per-call amounts are far below Number.MAX_SAFE_INTEGER, and a
 * BigInt balance is coerced for you.
 */
export function runway({ balanceMinor, pricePerMinuteMinor, lowBalanceWarningSeconds = 0 }) {
  const balance = Number(balanceMinor);
  const perMinute = Number(pricePerMinuteMinor);
  const warn = Number(lowBalanceWarningSeconds) || 0;
  if (!Number.isFinite(balance) || balance < 0) {
    throw new TypeError('runway expects a non-negative balanceMinor');
  }
  if (!Number.isFinite(perMinute) || perMinute < 0) {
    throw new TypeError('runway expects a non-negative pricePerMinuteMinor');
  }
  if (perMinute === 0) {
    return { secondsUntilWarning: Infinity, secondsUntilZero: Infinity };
  }
  const secondsUntilZero = Math.floor((balance * 60) / perMinute);
  const secondsUntilWarning = Math.max(0, secondsUntilZero - warn);
  return { secondsUntilWarning, secondsUntilZero };
}
