# TEST EXECUTION REPORT

> Living document - filled in as the relevant phase lands. See
> [IMPLEMENTATION_PROGRESS.md](IMPLEMENTATION_PROGRESS.md) for status.

_Results are recorded from actual runs only — never fabricated._

## Snapshot — 2026-12-18 (through Phase 1 code)

| Suite | Command | Result |
| --- | --- | --- |
| Shared units | `pnpm --filter @social-platform/shared test` | **Pass** — 34 tests (money, age-gate, signup/login/profile schemas, RBAC) |
| API units + health | `node --test` in `apps/api` | **Pass** — 15 tests (password scrypt ×5, tokens HMAC/opaque ×7, health routes ×3) |
| Web build | `pnpm --filter @social-platform/web build` | **Pass** — Vite production build (exit 0) |
| Lint | `pnpm lint` (ESLint, whole repo) | **Clean** — exit 0 |
| Prisma schema | `prisma validate` / `prisma generate` | **Valid** — client generated (v6.19.3) |

### Notes on the shared count

The 34 shared unit tests cover money, age-gate, auth schemas and RBAC. The
**ledger** and **call-state-machine** suites are added in Phases 2 and 4
respectively, so the shared total will grow — no final number is claimed for
those two suites yet, because they have not been run.

### Prisma runtime under WDAC — verified

A throwaway probe confirmed Prisma's query engine **loads and runs under this
machine's WDAC policy**: a query against the local server failed only with
`Authentication failed … credentials … not valid` (the placeholder password),
which proves the native engine loaded and reached PostgreSQL. This retired the
main toolchain risk.

## Not yet run — pending the local PostgreSQL password

These require `prisma migrate` against the local database, which is blocked only
by the `DATABASE_URL` password:

- **DB-integration tests** (auth + profile via supertest) — written as Planned in
  [TEST_CASE_MATRIX.md](TEST_CASE_MATRIX.md); **not executed**.
- **Playwright E2E** (signup → age-gate → profile; login) — **not executed**.
- **Seed / destructive re-seed** verification — **not executed**.

No pass/fail is asserted for the above until they actually run. There are no
recorded defects or regressions yet because the integration/E2E layers have not
been exercised.
