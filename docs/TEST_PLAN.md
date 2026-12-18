# Test Plan

Testing strategy for a platform whose correctness, money, and real-time billing must be trustworthy.
Tests are based on **actual execution** — results are never fabricated.

## Runner choice (environment-driven)

- **Unit + integration: Node's built-in runner — `node --test` + `node:assert`.** This machine's WDAC
  blocks the native bundler addons that Vitest/Vite rely on (rolldown/rollup/esbuild `.node`), so a
  bundler-based runner will not start here. `node --test` is pure Node, runs plain ESM directly, and is
  a first-class runner. See `KNOWN_LIMITATIONS.md`.
- **HTTP integration:** `supertest` against the Express app (pure JS).
- **E2E (planned):** Playwright (drives real browsers out-of-process) for the critical user journeys.
- **Load (planned):** k6 scripts for discovery/search/chat/call-setup/wallet; LiveKit's own tooling for
  media load. Run at safe local scale; document limits; never fabricate numbers.

## The pyramid

1. **Unit** — business logic in isolation: money/minor-unit math, commission split, call state-machine
   transitions, validation schemas, permission checks.
2. **Integration** — API + DB + transactions + cache + webhooks + auth, with a real/throwaway Postgres.
3. **E2E** — full journeys across UI + API + DB (Playwright), plus responsive/visual checks.

## Techniques applied

Equivalence partitioning · boundary-value analysis · decision-table · **state-transition** (the call
machine) · property-based (money invariants) · pairwise for large input combos · **concurrency** (double
calls, concurrent deductions/withdrawals) · **fault injection** (DB failure mid-settlement, delayed/
duplicate/out-of-order webhooks) · regression on every change. For large input spaces we use risk-based
and pairwise coverage and **document the untested combinations** rather than claiming exhaustiveness.

## Critical invariants that MUST have passing tests

**Financial (Phase 2 / 4):**
- Money is integer **minor units**; no floating-point arithmetic.
- Ledger is **append-only**; reversals/refunds are compensating entries.
- **Idempotency keys** make every money op exactly-once → no duplicate credit, duplicate call charge,
  or duplicate withdrawal.
- **No negative balance** ever; customer coins, promo coins, and host earnings tracked separately.
- Commission split is **exact** (platform + host sum back to gross, no lost paisa).

**Call state-machine (Phase 4):**
- Only transitions allowed by `CALL_TRANSITIONS` are accepted; invalid ones rejected.
- Duplicate / out-of-order / delayed events are handled idempotently.
- **Never charge** for unanswered, rejected, failed, or disconnected intervals; free trial (default 15s)
  is funded by the platform; paid billing starts only after media connect **and** explicit consent.

**Authorization (Phase 1+):**
- Each role sees/does only what it may; object-level (IDOR) checks on every resource.
- Data a role may not see is absent from the response, not just hidden in the UI.

## Quality gates

- `pnpm lint` exits 0 (errors fail; warnings allowed).
- `pnpm -r test` green across packages.
- The critical financial / state-machine / authorization invariants above have explicit passing tests
  before their phase is marked done.
- Tests are never skipped, weakened, or deleted to go green; when a rule changes on purpose, the test is
  updated to the new behaviour with a note saying why.

## Mandatory edge cases (tracked in TEST_CASE_MATRIX.md)

Auth (expired/invalid tokens, concurrent login, underage, suspended), wallet/billing (zero/exact/
insufficient balance, concurrent deductions, duplicate/delayed payment callback, forged signature,
partial/full/duplicate refund, DB failure during settlement), calling (no/slow/switching network, denied
mic/cam, caller/receiver disconnect, no-answer, host busy/offline, two callers to one host, balance hits
zero, trial expiry, consent rejected, reconnect in trial/paid, duplicate end event, expired/cross-account
RTC token, refresh during call), privacy (accessing another user's data, IDOR on identity docs).

## Current status (Phase 0) — actual

- **11 tests passing** via `node --test`:
  - `packages/shared` — **8** money/minor-unit tests (conversion without float drift, per-second
    pricing, exact commission split, input validation).
  - `apps/api` — **3** health-route integration tests (supertest): `/health` 200 without DB,
    root banner, 404 JSON shape.
- `pnpm lint` exits 0. No E2E/load tests yet (planned with their phases).
