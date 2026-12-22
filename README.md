# social-platform

An original, privacy-first **social discovery & paid-conversation platform** (same category as
FRND / Josh DreamCall / Chamet): verified adults discover people, chat, and make paid audio/video
calls; verified hosts earn; the platform takes a configurable commission.

> **Working codename.** `social-platform` is a placeholder — rename the folder and the
> `@social-platform/*` package scope once branding is decided.

## Status

Active development (see [`docs/IMPLEMENTATION_PROGRESS.md`](docs/IMPLEMENTATION_PROGRESS.md) for the
module-by-module status). **Milestone 1 is reached:** auth + adult age-gate, wallet + append-only
ledger, discovery + social graph, 1:1 chat, the server-authoritative **paid-call billing engine**
with call UI, host earnings & withdrawals, admin console + analytics, virtual gifts, notifications,
online presence, PWA + Hindi/English + light/dark theme, and Google sign-in all work and are tested.

Nothing here is production-verified. **Media and payments are mocks:** real audio/video is a mock
LiveKit token (the billing engine is real, the stream is not), recharge is a mock (no real gateway),
and Google sign-in is inert until a real client id is set. See
[`docs/KNOWN_LIMITATIONS.md`](docs/KNOWN_LIMITATIONS.md).

## Stack

JavaScript (ESM) everywhere — no TypeScript.

- **Frontend:** React + Vite + Tailwind + TanStack Query + Zustand + React Hook Form + Zod (PWA).
- **Backend:** Express 5 + Prisma + PostgreSQL + Socket.IO. Media via LiveKit (server-minted
  tokens). Background jobs in-process for now (Redis/BullMQ added when scaling needs it).
- **Monorepo:** pnpm workspaces.

```
apps/api         Express REST + Socket.IO + call/billing engine
apps/web         customer + host PWA            (added in the Phase 0 web turn)
packages/shared  Zod schemas + business constants (money, roles, call state machine)
packages/ui      shared design-system components (added with the web app)
docs/            living product/architecture/security/test docs
```

## Prerequisites

- Node >= 20 (developed on 25), pnpm 11, a local PostgreSQL (dev uses PostgreSQL 18 on :5432).

## Getting started

```bash
pnpm install

# backend env: copy the template and set your local Postgres password
cp apps/api/.env.example apps/api/.env   # then edit DATABASE_URL
# optional: GOOGLE_CLIENT_ID in apps/api/.env to enable Google sign-in

# optional web env for Google sign-in (same client id)
cp apps/web/.env.example apps/web/.env   # then set VITE_GOOGLE_CLIENT_ID

# create the dev database, run migrations, seed admin-editable defaults
pnpm db:migrate
pnpm db:seed

# run BOTH the API and the web app together
npm run dev
#   API  -> http://localhost:4000  (health: /health)
#   Web  -> http://localhost:5173  (or the next free port, e.g. 5174)
```

The web app proxies `/api` and `/socket.io` to the API on :4000, so you only open the web URL.
Google sign-in stays hidden until both client ids above are set (the API returns
`503 GOOGLE_NOT_CONFIGURED` otherwise) — everything else runs without any external key.

## Scripts (root)

| Command | What it does |
| --- | --- |
| `npm run dev` | run the API (:4000) **and** web (:5173) together |
| `pnpm dev:api` / `pnpm dev:web` | run just one side in watch mode |
| `pnpm lint` | ESLint across the workspace |
| `pnpm test` | run every package's tests |
| `pnpm db:migrate` / `pnpm db:seed` | Prisma migrate / seed |

## Safety & ethics (non-negotiable)

Adult (18+) age-gate; consent-based, server-authoritative call billing (never charge for
failed/unconnected/rejected calls); money in integer minor units on an append-only ledger; no fake
profiles, undisclosed bots, or deceptive earnings claims; privacy-first (identity docs, contact
details, exact location and banking info never exposed by the API). See
[`docs/DATA_PRIVACY.md`](docs/DATA_PRIVACY.md) and [`docs/SECURITY_DOCUMENTATION.md`](docs/SECURITY_DOCUMENTATION.md).
