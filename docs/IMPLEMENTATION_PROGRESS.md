# Implementation Progress

Honest, living checklist. A module is **Done** only when its acceptance criteria are met and its
tests pass — never because files exist.

## Phases

| Phase | Scope | Status |
| --- | --- | --- |
| 0 | Foundation: monorepo, shared + ui packages, API, web app, DB baseline, docs, CI | 🟡 Nearly done — only DB migration remains (needs PG password) |
| 1 | Auth & Profile (age-gate, RBAC, sessions) | ⬜ Not started |
| 2 | Wallet & Ledger (append-only, idempotent, minor-unit money) | ⬜ Not started |
| 3 | Discovery & Chat (Socket.IO, mutual match, block/report) | ⬜ Not started |
| 4 | Audio Calling + Billing Engine (state machine, free trial, consent) | ⬜ Not started |
| 5+ | Hosts, Earnings/Withdrawals, Video, Gifts, Notifications, Admin, Analytics, … | ⬜ Not started |

**Milestone 1 = Phases 0 → 4** (a real, correctly-billed paid audio call end to end).

## Modules (spec 1–18)

All ⬜ Not started except as noted. 1 Auth · 2 Profile · 3 Discovery/Matching · 4 Chat ·
5 Audio Calling · 6 Video · 7 Wallet/Coins · 8 Host Mgmt · 9 Earnings/Withdrawals · 10 Gifts ·
11 Social Entertainment · 12 Premium · 13 Notifications · 14 Referral/Marketing · 15 Privacy/Trust ·
16 Support · 17 Administration · 18 Analytics.

## Phase 0 — delivered so far

- ✅ pnpm monorepo (`apps/*`, `packages/*`), ESM, no TypeScript.
- ✅ Root tooling: ESLint 10 flat config, Prettier, EditorConfig, `.gitignore`, CI workflow.
- ✅ `@social-platform/shared`: roles, admin subroles, call state machine + transitions, currency,
  **admin-editable default settings**, and **money/minor-unit helpers** with unit tests.
- ✅ `@social-platform/api`: Express 5 app (helmet, cors, rate limit, pino logging), fail-fast env
  validation, Prisma client singleton, **settings backbone** (DB-over-defaults, never caches a
  failure), `/health` + `/health/ready`, central error handler (no stack traces to clients),
  graceful shutdown, health integration test.
- ✅ Prisma baseline (`AppSetting`) + idempotent seed of default business rules.
- ✅ **Verified on this machine:** `pnpm install` clean, **11 tests green** via Node's built-in
  runner (`node --test`), ESLint clean, API boots and `/health` → 200 (helmet headers + rate limit
  active). Environment-driven tooling choices: **Prisma 6** (classic model; works on Node 25) and
  `node --test` instead of Vitest — see `KNOWN_LIMITATIONS.md` (WDAC blocks native bundler addons).

### Phase 0 — remaining

- ✅ `pnpm install` clean; 11 tests green; ESLint clean; API boots and `/health` → 200.
- ⬜ DB migration + seed on local Postgres — needs the local `postgres` password in
  `apps/api/.env`. Also the first real test of whether WDAC blocks Prisma's runtime query engine.
- ✅ `apps/web` scaffold (Vite 6 + Tailwind 3, mirroring Gudmed) — **Vite dev server verified
  booting under WDAC** (index + JSX transform both HTTP 200) by pinning rollup 4.60.4 /
  esbuild 0.25.12 to the versions Gudmed already runs (WDAC trusts them by content).
- ✅ `packages/ui` — 10 shadcn-style JSX components (Button, Card, Input, Badge, Spinner, Avatar,
  Skeleton, EmptyState, `cn`) built by a parallel agent and integrated into `apps/web`.
- ✅ **Frontend verified end-to-end:** `vite build` (42 modules; rollup 4.60.4 OK under WDAC),
  dev server, and the web↔api `/api` proxy (`/api/health` → 200). ESLint + 11 tests still green.
- ✅ Substantive docs filled (6 by parallel agents): PRODUCT_REQUIREMENTS, COMPETITOR_ANALYSIS,
  DESIGN_SYSTEM, SECURITY_DOCUMENTATION, TEST_PLAN, DATA_PRIVACY (plus SYSTEM_ARCHITECTURE,
  DATABASE_DESIGN, KNOWN_LIMITATIONS, IMPLEMENTATION_PROGRESS). Still stubs (later phases):
  API_DOCUMENTATION, TEST_CASE_MATRIX, TEST_EXECUTION_REPORT, DEPLOYMENT_GUIDE, COST_ESTIMATION,
  SCALABILITY_GUIDE.
- ⬜ `packages/config` (shared Tailwind/ESLint preset) — later, once a second app needs it.
