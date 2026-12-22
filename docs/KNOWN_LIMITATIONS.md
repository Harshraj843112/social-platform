# Known Limitations

Honest list of what is **not** done or not production-verified. Kept current every phase.

## Environment / infrastructure

- **No Docker / Redis / LiveKit running locally.** Dev uses the local PostgreSQL only; background
  jobs and Socket.IO presence run **in-process** (single node). Horizontal scaling (Redis adapter,
  BullMQ, LiveKit cluster) is designed for but not yet provisioned — see `SCALABILITY_GUIDE.md`.
- Single-node only: presence and in-process jobs do not yet survive multi-instance deployment.
- **WDAC (Windows Defender Application Control) blocks freshly-downloaded native `.node` addons**
  under the project's `node_modules` on this machine. Consequences: (1) bundler-based test runners
  (Vitest) are avoided, so tests use Node's built-in runner (`node --test`); (2) any native
  dependency (e.g. `argon2`, `bcrypt`, `jsonwebtoken`'s native paths) is swapped for a pure-JS /
  `node:crypto` equivalent (password hashing + our auth/Google-token verification use `node:crypto`,
  no native addon). The **React + Vite 6.4.2 front-end toolchain runs fine** here, and **Prisma 6's
  runtime query engine loads and serves real DB queries under WDAC** — both earlier open questions
  are now resolved.
- **Node 25.8 is non-LTS and newer than Prisma's supported matrix** (20.19+ / 22.12+ / 24.0+).
  Prisma 6 generate + client + live queries work here; an LTS Node (24) would remove the warning.

## External integrations (built as adapters; not production-verified)

- **Payments / recharge** run in **mock** only — the wallet recharge path credits coins without a
  real gateway. No real money is processed; a real provider (e.g. Razorpay) + legal sign-off is
  required before going live.
- **LiveKit media** is a **mock token** — the call billing engine, state machine and UI are real and
  tested, but there is **no real audio/video stream yet**. A (free) LiveKit Cloud dev key wires in
  real media later.
- **Google sign-in** is code-complete and server-verified, but **inert until a real
  `GOOGLE_CLIENT_ID` (api) + `VITE_GOOGLE_CLIENT_ID` (web) are set** — until then the endpoint
  returns `503 GOOGLE_NOT_CONFIGURED` and the button does not render (both by design).
- **KYC / identity verification, OTP, payouts** are adapter + mock only.

## Partially done / open items

- **i18n** currently translates the signed-in home hub only; other screens render English. The
  dictionary in `apps/web/src/lib/i18n.js` is extensible — strings are added over time (English
  fallback means nothing ever shows blank).
- **No end-to-end (Playwright) tests yet.** Coverage today is Node unit tests + live DB integration
  tests (money, auth, calls, chat, gifts, notifications, admin, analytics, presence).
- **Single-node only:** Socket.IO uses the in-memory adapter and presence is an in-process map, so
  realtime/presence do not yet survive a multi-instance deployment (needs a shared adapter/store).
- **Web bundle** emits a Vite "chunk larger than 500 kB" warning — functional, but code-splitting is
  a future optimization.
- See `IMPLEMENTATION_PROGRESS.md` for the full module-by-module status.

## Explicitly out of scope until authorized

Production deployment, entering production credentials, purchasing services, processing real
payments/payouts, and legal/compliance sign-off (Indian IT/intermediary rules, adult-content and
payment-provider/advertising policies). No claim of production readiness, security certification, or
10,000-user scalability is made without evidence.
