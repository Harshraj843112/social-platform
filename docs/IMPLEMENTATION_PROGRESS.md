# Implementation Progress

Honest, living checklist. A module is **Done** only when its acceptance criteria are met and its
tests pass — never because files exist. Anything standing on a mock or awaiting real credentials is
marked so explicitly and is **not** production-verified.

## Phases

| Phase | Scope | Status |
| --- | --- | --- |
| 0 | Foundation: monorepo, shared + ui packages, API, web app, DB baseline, docs | ✅ Done |
| 1 | Auth & Profile (age-gate, RBAC, sessions) | ✅ Done — live against local Postgres |
| 2 | Wallet & Ledger (append-only, idempotent, minor-unit money) | ✅ Done |
| 3 | Discovery, Social graph & Chat (Socket.IO, mutual match, block/report) | ✅ Done |
| 4 | Audio Calling + Billing Engine (state machine, free trial, consent) | ✅ Done (media is a **mock** LiveKit token) |
| 5+ | Hosts/Earnings, Gifts, Notifications, Admin, Analytics, Presence, Google OAuth, PWA/i18n/theme | ✅ Done (see below) |

**Milestone 1 = Phases 0 → 4** (a real, correctly-billed paid audio call end to end) — **reached**,
with media on a mock LiveKit token (no real audio yet).

The dev database is live: a separate local PostgreSQL database **`social_platform_dev`** on :5432,
created by Prisma migrations and seeded with admin-editable defaults + clearly-fictional demo users.
Prisma's query engine loads and runs under WDAC on this machine.

## Modules (spec 1–18)

| # | Module | Status |
| --- | --- | --- |
| 1 | Auth | ✅ Done (+ Google OAuth sign-in, **code-complete, needs a real client id**) |
| 2 | Profile | ✅ API done (`GET|PATCH /profile/me`); web edit screen in progress |
| 3 | Discovery / Matching | ✅ Done (keyset browse, like / mutual-match / block / report) |
| 4 | Chat | ✅ Done (1:1, Socket.IO, unread counts, read receipts, typing) |
| 5 | Audio Calling | ✅ Done — billing engine real; **media = mock LiveKit token** |
| 6 | Video | ⬜ Not started (same engine path; needs real media) |
| 7 | Wallet / Coins | ✅ Done (recharge is **mock** — no real gateway) |
| 8 | Host Management | 🟡 Partial (earnings/withdrawals done; richer host tools later) |
| 9 | Earnings / Withdrawals | ✅ Done (reserve-at-request, approve/reject, no-negative) |
| 10 | Gifts | ✅ Done (catalogue, send, commission split) |
| 11 | Social Entertainment (live) | ⬜ Not started |
| 12 | Premium / Subscription | ⬜ Not started |
| 13 | Notifications | ✅ Done (incl. missed-call; in-app bell + unread) |
| 14 | Referral / Marketing | ⬜ Not started |
| 15 | Privacy / Trust & Safety | 🟡 Partial (block/report + admin moderation; deeper review later) |
| 16 | Support | ⬜ Not started |
| 17 | Administration | ✅ Done (Overview / Settings / Moderation / Users / Withdrawals) |
| 18 | Analytics | ✅ Done (admin analytics: signups/revenue by day, gifts, calls, top earners) |

Additional cross-cutting work delivered: **presence / online status**, **PWA** (installable +
offline shell), **Hindi/English i18n**, and a **light/dark theme** toggle.

## What is built and working

**Foundation & tooling**
- ✅ pnpm monorepo (`apps/*`, `packages/*`), ESM, no TypeScript; ESLint 10 flat config + Prettier.
- ✅ `@social-platform/shared`: roles + admin subroles, call state machine, currency/minor-unit
  money helpers, gift catalogue, notification types, presence helpers, admin-editable default
  settings — all unit-tested.
- ✅ `@social-platform/ui`: shadcn-style JSX components (Button, Card, Input/FieldError, Badge,
  Spinner, Avatar, Skeleton, EmptyState) wired to design-token CSS variables (light/dark).
- ✅ `@social-platform/api`: Express 5 (helmet, CORS, rate limit, pino), fail-fast env validation,
  Prisma singleton, settings backbone (DB-over-defaults, never caches a failure), `/health` +
  `/health/ready`, central error handler (no stack traces to clients), graceful shutdown.

**Auth & profile** — scrypt password hashing (`node:crypto`, WDAC-safe), HMAC access tokens +
hashed opaque refresh tokens with rotation/reuse detection, 18+ age-gate, RBAC, IDOR-safe profile
scoping, and **Google OAuth** (server-side ID-token verification on `node:crypto` — RS256, issuer/
audience/expiry checked — no native deps). Google sign-in is code-complete and **off until a real
`GOOGLE_CLIENT_ID` / `VITE_GOOGLE_CLIENT_ID` is set** (API returns `503`, the web button hides).

**Money core (the crown jewel)** — integer minor units, an **append-only ledger**, idempotency
keys, `FOR UPDATE` wallet locks, and a no-negative-balance guard. Recharge, call charges, gift
transfers, and withdrawal reserve/refund all move money through this one audited path. Recharge
uses a **mock** payment path (no real gateway).

**Calling & billing engine** — server-authoritative call state machine; billing starts only after
media connect + explicit paid consent; configurable free trial is unbilled; charging is on
**cumulative** billable seconds (no rounding drift); the host is credited a commission split once at
settlement; no charge for unanswered / rejected / failed calls. Billing is driven by a **server**
interval, never a client timer. Media tokens are currently a **mock** LiveKit token.

**Realtime & chat** — Socket.IO with JWT-handshake auth; call signalling + a live billing feed to
the participants; 1:1 chat with DB-grouped unread counts, read receipts, and ephemeral typing.

**Host earnings & withdrawals** — earnings summary from ledger aggregates; withdrawal requests
reserve funds immediately (FOR-UPDATE debit), admin approve (pay) / reject (idempotent refund).

**Gifts** — shared gift catalogue; sending locks both wallets in a sorted order (no deadlock),
debits the sender and credits the host a commission split, idempotency-keyed.

**Notifications** — persisted + emitted over Socket.IO; in-app bell with unread badge; wired for
gift-received, withdrawal-decided, new-match, and missed-call.

**Admin console** — Overview, Settings (edit admin-editable business rules), Moderation (reports →
resolve/suspend), Users (search/filter, status), Withdrawals (approve/reject), and **Analytics**
(signups & revenue per day, gift/call stats, top earners) — all behind `requireRole('ADMIN')`.

**Discovery & social graph** — keyset-paginated browse with filters (never exposes DOB/email),
online-status dot, like / mutual-match, block & report (a blocked or suspended user drops out of
discovery and matches).

**Client experience** — **PWA** (web manifest, SVG icon, conservative service worker: same-origin
only, never caches the API) that installs with an offline shell; **Hindi/English i18n** with a
language toggle (Noto Sans Devanagari); **light/dark/system theme** toggle with no flash of the
wrong theme on load.

## Verification

- Backend integration + unit tests run live against `social_platform_dev` via Node's built-in
  runner (`node --env-file=.env --test`); at the last run the API suite was green (82 tests) and
  the shared suite green (156 tests). Tests that need the DB skip cleanly when it is unreachable.
- `pnpm lint` clean repo-wide; `pnpm --filter @social-platform/web build` succeeds (one Vite
  chunk-size warning — see `KNOWN_LIMITATIONS.md`).
- `npm run dev` at the root starts the API (:4000) and the web app (:5174) together.

## Not yet done / next

- **Real media** (audio then video) — replace the mock LiveKit token with real cloud keys.
- **Real payments** — replace the mock recharge with a gateway (e.g. Razorpay) + KYC; needs
  authorization and legal sign-off.
- **i18n coverage** — only the signed-in home hub is translated so far; the dictionary in
  `apps/web/src/lib/i18n.js` is extensible to the rest.
- **Profile edit UI**, **Referral**, **Premium/Subscription**, **Support**, **Social
  entertainment/live**, deeper **Trust & Safety** review tools.
- **Playwright E2E** for the critical journeys (register → age-gate; recharge(mock) → balance;
  discovery → chat; free call → paid consent → settle → ledger).
- Production deployment (DB host, domain, deploy) — only on explicit authorization.
