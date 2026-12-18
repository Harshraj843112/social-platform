# DEPLOYMENT GUIDE

> Living document - filled in as the relevant phase lands. See
> [IMPLEMENTATION_PROGRESS.md](IMPLEMENTATION_PROGRESS.md) for status.

_Status: **local only**. The production path below is **not production-verified** —
it has not been run on a real host. Production requires separate, explicit
authorization._

## Current status

The app runs only on the developer's machine today. There is no staging or
production deployment, no CI deploy step, and no real secrets anywhere in the
repo (`.env` is git-ignored; only `.env.example` is committed).

## Local development

```bash
pnpm install                         # workspace install
# apps/api/.env  <- copy from apps/api/.env.example and fill DATABASE_URL + ACCESS_TOKEN_SECRET
pnpm --filter @social-platform/api exec prisma migrate dev   # create/upgrade local schema
pnpm --filter @social-platform/api exec prisma db seed       # idempotent demo data
pnpm --filter @social-platform/api dev   # API on :4000
pnpm --filter @social-platform/web dev   # web on :5173 (proxies /api -> :4000)
```

> Note: `prisma migrate` / `db seed` require a valid local PostgreSQL password in
> `DATABASE_URL`. Until that is set they are the one blocked step; everything
> else (build, lint, unit tests) runs without a database.

## Required environment variables (API)

Validated at boot by `apps/api/src/lib/env.js`; the process exits with a clear
message if any required one is missing or invalid.

| Var | Required | Default | Purpose |
| --- | --- | --- | --- |
| `DATABASE_URL` | yes | — | PostgreSQL connection string |
| `ACCESS_TOKEN_SECRET` | yes | — | HMAC key for access tokens (≥ 16 chars; unique per environment) |
| `ACCESS_TOKEN_TTL_SECONDS` | no | `900` | Access-token lifetime (15 min) |
| `REFRESH_TOKEN_TTL_SECONDS` | no | `2592000` | Refresh-token lifetime (30 days) |
| `PORT` | no | `4000` | API port |
| `LOG_LEVEL` | no | `info` | pino log level |
| `CORS_ORIGIN` | no | `http://localhost:5173` | Allowed browser origin |

Generate a strong secret per environment, e.g. `openssl rand -base64 48`. Never
commit real values.

## Production path (planned — not yet executed, not verified)

1. Provision managed PostgreSQL; set `DATABASE_URL` as a platform secret.
2. Apply schema with **`prisma migrate deploy`** (never `migrate dev` in prod).
3. Build the web app: `pnpm --filter @social-platform/web build` → static assets
   served by a CDN/static host or the reverse proxy.
4. Start the API behind a reverse proxy (TLS termination, gzip, request limits).
   The API already sets secure headers (helmet), CORS, and a base rate limit.
5. Health checks:
   - `GET /health` — liveness (does **not** touch the DB).
   - `GET /health/ready` — readiness (verifies the DB connection).
6. Run migrations as a pre-release step; keep the previous release available for
   rollback.

## Not covered yet (deliberately)

Backups/restore drills, zero-downtime migration strategy, blue-green/rollback
automation, secret rotation, and observability/alerting are **not** specified
here. They will be written when a real deployment is authorised and a host is
chosen — asserting them now would be fiction.
