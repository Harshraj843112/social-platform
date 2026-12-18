# Implementation Progress

Honest, living checklist. A module is **Done** only when its acceptance criteria are met and its
tests pass — never because files exist.

## Phases

| Phase | Scope | Status |
| --- | --- | --- |
| 0 | Foundation: monorepo, shared + ui packages, API, web app, DB baseline, docs, CI | 🟡 Nearly done — only DB migration remains (needs PG password) |
| 1 | Auth & Profile (age-gate, RBAC, sessions) | 🟡 Code complete + unit/lint green — live DB integration pending PG password |
| 2 | Wallet & Ledger (append-only, idempotent, minor-unit money) | 🟡 Ledger core done + tested (31); wallet API + UI in progress; DB wiring on migration |
| 3 | Discovery & Chat (Socket.IO, mutual match, block/report) | ⬜ Not started |
| 4 | Audio Calling + Billing Engine (state machine, free trial, consent) | 🟡 State-machine + billing-math core done + tested (35); engine wiring in Phase 4 proper |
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
- 🟡 DB migration + seed on local Postgres — still needs the local `postgres` password in
  `apps/api/.env`. **Prisma's runtime query engine is confirmed to load under WDAC** (a probe
  reached the local server and failed only on the placeholder credentials), so the credentials are
  the one remaining blocker, not the engine.
- ✅ `apps/web` scaffold (Vite 6 + Tailwind 3, mirroring Gudmed) — **Vite dev server verified
  booting under WDAC** (index + JSX transform both HTTP 200) by pinning rollup 4.60.4 /
  esbuild 0.25.12 to the versions Gudmed already runs (WDAC trusts them by content).
- ✅ `packages/ui` — 10 shadcn-style JSX components (Button, Card, Input, Badge, Spinner, Avatar,
  Skeleton, EmptyState, `cn`) built by a parallel agent and integrated into `apps/web`.
- ✅ **Frontend verified end-to-end:** `vite build` (42 modules; rollup 4.60.4 OK under WDAC),
  dev server, and the web↔api `/api` proxy (`/api/health` → 200). ESLint + 11 tests still green.
- ✅ Substantive docs filled: PRODUCT_REQUIREMENTS, COMPETITOR_ANALYSIS, DESIGN_SYSTEM,
  SECURITY_DOCUMENTATION, TEST_PLAN, DATA_PRIVACY, SYSTEM_ARCHITECTURE, DATABASE_DESIGN,
  API_DOCUMENTATION, KNOWN_LIMITATIONS, IMPLEMENTATION_PROGRESS. In progress (an agent is filling
  them now): TEST_CASE_MATRIX, TEST_EXECUTION_REPORT, DEPLOYMENT_GUIDE, COST_ESTIMATION,
  SCALABILITY_GUIDE.
- ⬜ `packages/config` (shared Tailwind/ESLint preset) — later, once a second app needs it.

## Phase 1 — Auth & Profile (code complete; live DB verification pending)

Built against the agreed contracts and verified by `prisma validate`, `prisma generate`, ESLint and
Node's test runner (all green), plus the web build:

- ✅ **Password hashing** — `node:crypto` scrypt (salted, constant-time verify; no native deps,
  WDAC-safe), unit-tested.
- ✅ **Tokens** — stateless HMAC access tokens + opaque refresh tokens (stored only as SHA-256
  hashes), unit-tested; `requireAuth` / `requireRole` / `optionalAuth` middleware.
- ✅ **Shared validation** (used identically by API and web): adult age-gate (18+), signup/login/
  profile Zod schemas, RBAC permission map — unit-tested.
- ✅ **Data model** — `User`, `Profile`, `Session`, `Wallet`, append-only `LedgerEntry` (+ enums);
  schema validates and the Prisma client generates.
- ✅ **API endpoints** — `POST /auth/{signup,login,refresh,logout}`, `GET /auth/me`,
  `GET|PATCH /profile/me`: Zod-validated, age-gated signup, email-enumeration-safe login, refresh
  rotation with reuse detection, IDOR-safe profile scoping, a stricter auth rate-limit, and a
  uniform `{ error: { code, message } }` model.
- ✅ **Web** — Signup (with age-gate) + Login screens on the shared design system, an auth store,
  an API client with one-shot refresh-on-401, and a route guard; `vite build` passes.
- ⬜ **Live verification** — `prisma migrate` + seed, then API integration + Playwright E2E:
  blocked only on the local Postgres password.

Current tally: **115 unit tests green** (shared 100 + api 15), ESLint clean repo-wide, web build
clean. In progress now (parallel agents): Phase 2 wallet API + wallet UI, and staged auth/profile
integration tests (they skip until the DB password is set, then run for real).
