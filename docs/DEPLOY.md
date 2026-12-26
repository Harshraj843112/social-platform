# Deploying to Render (free) with a Neon database

The whole app runs as **one** free Render web service: the Express API serves
both the REST/Socket.IO backend and the built React app on a single URL. The
database is **Neon Postgres** (already created — it never expires).

> Free-tier note: a Render free web service **sleeps after ~15 min idle**; the
> first request after that takes ~30–60 s to wake. Neon's compute also sleeps
> and wakes in ~1–2 s (data is never lost). Fine for an MVP/demo.

## What you need before starting

Three secret values. Copy the two Neon URLs from `apps/api/.env` on your
machine (the lines `DATABASE_URL="..."` and `DIRECT_URL="..."`):

| Env var | Value |
| --- | --- |
| `DATABASE_URL` | the **pooled** Neon string (has `-pooler` in the host) — from `apps/api/.env` |
| `DIRECT_URL` | the **direct** Neon string (no `-pooler`) — from `apps/api/.env` |
| `ACCESS_TOKEN_SECRET` | any random 32+ character string, e.g. run `openssl rand -base64 48` |

Optional (only if you want "Continue with Google"): `GOOGLE_CLIENT_ID` and
`VITE_GOOGLE_CLIENT_ID` (both the same OAuth web client id).

## Steps

1. Go to <https://dashboard.render.com> and sign up / sign in (free; GitHub
   login is easiest).
2. **New → Blueprint**.
3. Connect your GitHub and pick the **`Harshraj843112/social-platform`** repo.
   Render reads `render.yaml` and proposes one web service called
   `social-platform`.
4. It will prompt for the env vars marked *sync: false*. Paste the three secrets
   above (and the two Google ones if you use Google sign-in).
5. **Apply / Create**. Render installs, builds the web app, generates the Prisma
   client, applies migrations to Neon, and starts the server.
6. When the deploy is green, open the service URL (like
   `https://social-platform.onrender.com`). `CORS_ORIGIN` is set automatically
   from Render's own URL — no manual step.

## Verify it is live

- `https://<your-url>/api/health/ready` → `{"status":"ready","db":"up"}` (the
  server reached Neon).
- Open the site, sign in with a demo account (`demo.host@example.test` /
  `DemoPass123!`), and confirm discovery loads.

## After it works

- **Revoke the old GitHub tokens** and create a fine-grained one (the classic
  tokens used to push are very broad and were exposed in a chat log).
- Tighten the Content-Security-Policy (see `apps/api/src/app.js`) before a real
  public launch — it currently allows inline scripts as an MVP trade-off.
- Legal/compliance (18+, privacy policy, terms, grievance officer, host KYC,
  payment-provider approval) is still required before taking real users/payments.
