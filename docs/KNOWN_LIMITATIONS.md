# Known Limitations

Honest list of what is **not** done or not production-verified. Kept current every phase.

## Environment / infrastructure

- **No Docker / Redis / LiveKit running locally.** Dev uses the local PostgreSQL only; background
  jobs and Socket.IO presence run **in-process** (single node). Horizontal scaling (Redis adapter,
  BullMQ, LiveKit cluster) is designed for but not yet provisioned — see `SCALABILITY_GUIDE.md`.
- Single-node only: presence and in-process jobs do not yet survive multi-instance deployment.
- **WDAC (Windows Defender Application Control) blocks freshly-downloaded native `.node` addons**
  under the project's `node_modules` on this machine. Consequences: (1) bundler-based test runners
  (Vitest/Vite → rolldown/rollup native) do not run here, so tests use Node's built-in runner
  (`node --test`); (2) the **React + Vite front-end toolchain** (its build uses native rollup/
  esbuild) is affected, so the web scaffold is on hold pending a decision (allow the binaries under
  WDAC, or use a WDAC-safe toolchain); (3) any future native dependency (e.g. `argon2`) must be
  swapped for a pure-JS/WASM equivalent (e.g. `node:crypto` scrypt for password hashing).
- **Node 25.8 is non-LTS and newer than Prisma's supported matrix** (20.19+ / 22.12+ / 24.0+).
  Prisma 6 generate + client import work here; an LTS Node (24) would remove the warning.
- **Open question:** whether WDAC also blocks Prisma 6's runtime query-engine library. `prisma
  generate` works; the first DB query (migration/seed) will confirm. If blocked, use the binary
  engine (`engineType = "binary"`) or add a WDAC allowance for the project path.

## External integrations (built as adapters; not production-verified)

- **Payments** will run in sandbox/mock until real credentials and legal sign-off exist. No real
  money is processed.
- **LiveKit** media requires a (free) dev project key, wired in at Phase 4; a mock token path lets
  earlier work and tests run without it.
- **KYC / identity verification, OTP, payouts** are adapter + mock only.

## Not yet implemented

- Everything beyond Phase 0 (auth, wallet, discovery, chat, calling, …) — see
  `IMPLEMENTATION_PROGRESS.md`.

## Explicitly out of scope until authorized

Production deployment, entering production credentials, purchasing services, processing real
payments/payouts, and legal/compliance sign-off (Indian IT/intermediary rules, adult-content and
payment-provider/advertising policies). No claim of production readiness, security certification, or
10,000-user scalability is made without evidence.
