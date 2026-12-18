# System Architecture

## Shape

A **modular monolith** with clear bounded contexts, built to be split into services later without a
rewrite. One backend process to start (REST + Socket.IO + call/billing engine + in-process jobs).

```
apps/api         Express 5 REST + Socket.IO + call/billing engine
apps/web         React/Vite PWA (customer + host; admin as a protected route-area at first)
packages/shared  Zod schemas + business constants (money, roles, call state machine, settings)
packages/ui      shared design-system components (JSX)        [added with the web app]
packages/config  shared ESLint/Prettier/Tailwind presets      [added with the web app]
```

## Stack & why

- **JavaScript (ESM), no TypeScript** — the team's proven stack; correctness is enforced by Zod
  validation, integer-minor-unit money, and tests rather than the type system.
- **Express 5** — async errors forwarded to the central handler automatically.
- **Prisma + PostgreSQL** — one DB; every money operation in a transaction with row locking.
- **Socket.IO** — signaling, chat, presence (single-node in-memory adapter now; Redis adapter when
  we run multiple nodes).
- **LiveKit** — audio/video media; tokens minted server-side; **mockable** so pre-call work and
  tests need no keys.

## Infrastructure (current stage)

Local Postgres (already running); background jobs and presence **in-process**; no Docker/Redis yet.
The spec's Redis/BullMQ/Docker/LiveKit-compose arrive only when measured load justifies them
(see `SCALABILITY_GUIDE.md`, `KNOWN_LIMITATIONS.md`).

## Server-authoritative core

The frontend is untrusted. The server owns: authorization and object-level (IDOR) checks on every
request; the **call state machine** and all **billing** (billable duration, price/commission
snapshots, settlement); and the **money ledger**. Frontend timers never drive settlement.

## Request flow (typical)

`web → REST (validate → authorize → service → Prisma in a transaction) → response`, with
cross-cutting concerns (logging, rate limit, error handling) as middleware. Real-time events
(chat, call signaling, presence, low-balance warnings) flow over Socket.IO alongside REST.

## Configuration backbone

All business rules (pricing, commission, free-trial seconds, limits) live in the `AppSetting`
table, read through `apps/api/src/lib/settings.js`, which falls back to `DEFAULT_SETTINGS` in
`@social-platform/shared`. Nothing business-variable is hardcoded at a call site.
