# social-platform

An original, privacy-first **social discovery & paid-conversation platform** (same category as
FRND / Josh DreamCall / Chamet): verified adults discover people, chat, and make paid audio/video
calls; verified hosts earn; the platform takes a configurable commission.

> **Working codename.** `social-platform` is a placeholder — rename the folder and the
> `@social-platform/*` package scope once branding is decided.

## Status

Early development. Built in **phases** (see [`docs/IMPLEMENTATION_PROGRESS.md`](docs/IMPLEMENTATION_PROGRESS.md)).
Current: **Phase 0 — foundation.** Nothing here is production-verified; external integrations
(payments, LiveKit, KYC) run against sandbox/mock until real credentials and legal sign-off exist.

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

# create the dev database, run migrations, seed admin-editable defaults
pnpm db:migrate
pnpm db:seed

# run the API (http://localhost:4000/health)
pnpm dev:api
```

## Scripts (root)

| Command | What it does |
| --- | --- |
| `pnpm lint` | ESLint across the workspace |
| `pnpm test` | run every package's tests |
| `pnpm dev:api` | run the backend in watch mode |
| `pnpm db:migrate` / `pnpm db:seed` | Prisma migrate / seed |

## Safety & ethics (non-negotiable)

Adult (18+) age-gate; consent-based, server-authoritative call billing (never charge for
failed/unconnected/rejected calls); money in integer minor units on an append-only ledger; no fake
profiles, undisclosed bots, or deceptive earnings claims; privacy-first (identity docs, contact
details, exact location and banking info never exposed by the API). See
[`docs/DATA_PRIVACY.md`](docs/DATA_PRIVACY.md) and [`docs/SECURITY_DOCUMENTATION.md`](docs/SECURITY_DOCUMENTATION.md).
