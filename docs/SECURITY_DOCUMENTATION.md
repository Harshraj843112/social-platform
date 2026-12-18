# Security Documentation

Defense-in-depth for a privacy-first, money-handling social platform. The frontend is **untrusted**;
every rule is enforced on the server. This document tracks the threat model and the controls, marking
what is **implemented today (Phase 0)** vs **planned** for later phases.

## Threat model (assets → threats)

| Asset | Primary threats |
| --- | --- |
| User accounts & sessions | Credential stuffing, brute force, token theft/replay, session fixation |
| Money (coins, earnings, payouts) | Double-spend, duplicate credit/charge, negative balance, forged payment webhooks, payout fraud |
| Private PII (identity/KYC docs, phone, email, location, bank) | Cross-account access (IDOR), over-exposed API responses, log leakage |
| Real-time calls | Unauthorized RTC token use, cross-account token reuse, billing for unconnected media |
| Platform integrity | XSS, injection, CSRF, SSRF, dependency vulnerabilities, abuse/harassment |

Trust boundary: **client ⇄ server**. The browser, mobile app, and any RTC/payment callback are
untrusted inputs; the server validates and authorizes every operation.

## Authentication — *planned (Phase 1)*

- **Password hashing: `node:crypto` scrypt** (salted, tuned cost), **not** native `argon2`/`bcrypt` —
  this machine's WDAC blocks native `.node` addons (see `KNOWN_LIMITATIONS.md`). scrypt is a memory-hard
  KDF in the Node standard library, so it needs no native dependency.
- **Access + refresh tokens** with **refresh-token rotation** and reuse detection (a replayed refresh
  token revokes the family). Short-lived access tokens.
- **Session & device management**: list/revoke sessions; logout invalidates the refresh family.
- Adult **age-gate (18+)** at registration; unverified/suspended accounts are denied protected actions.
- Login throttling + lockout after repeated failures.

## Authorization

- **RBAC**: `CUSTOMER`, `HOST`, `ADMIN` + admin subroles (`SUPER_ADMIN`, `MODERATOR`, `FINANCE_MANAGER`,
  `CUSTOMER_SUPPORT`, `HOST_MANAGER`, `MARKETING_MANAGER`). Role constants live once in
  `@social-platform/shared`.
- **Object-level / IDOR checks on every request**: a user may only read/modify their own resources;
  ids from the request body/params are re-checked server-side against the caller — never trusted.
- Data a role may not see is **omitted from the response on the server**, not merely hidden in the UI.
- *Planned (Phase 1+).* Phase 0 ships the role/authorization constants and the server-authoritative
  architecture they plug into.

## Input / output handling

- **Input validation with Zod** on every request body, query, and param; reject on failure with a
  safe message. *(Implemented for environment config in Phase 0; per-route schemas land with each route.)*
- **Output sanitization / XSS**: React escapes by default; never use `dangerouslySetInnerHTML` with
  user content; user-supplied HTML is sanitized server-side if ever rendered.
- **Injection**: Prisma parameterizes all queries; no string-built SQL.
- **CSRF**: token auth via `Authorization` header (not ambient cookies) avoids classic CSRF; if cookies
  are introduced, add SameSite + CSRF tokens.

## Transport, headers, and rate limiting

- **helmet** security headers — *implemented (Phase 0)*: CSP, HSTS, `X-Content-Type-Options`,
  `Referrer-Policy`, frame protection, etc. (verified live on `/health`).
- **CORS** restricted to the configured origin with credentials — *implemented (Phase 0)*.
- **Baseline rate limiter** (`express-rate-limit`) — *implemented (Phase 0)*; stricter per-route limits
  for auth, OTP, payments, and withdrawals are *planned*.
- **HTTPS** terminated at the reverse proxy in staging/production — *planned (DevOps phase)*.

## Secrets management

- Secrets live in `.env` (**git-ignored**); only `.env.example` with placeholders is committed —
  *implemented (Phase 0)*.
- Environment is validated at startup and the process **fails fast** on misconfiguration —
  *implemented (Phase 0)*.
- No secret, token, or PII is logged: the pino logger **redacts** `authorization`/`cookie` headers and
  `password`/`passwordHash`/`token` fields — *implemented (Phase 0)*.

## File uploads — *planned (Host KYC / media phases)*

- Validate **MIME type** and enforce **size limits**; store outside the web root.
- Serve private files via **short-lived signed URLs**, never public paths.
- Identity/KYC documents are private by default and never returned in list/detail responses.

## Financial & webhook integrity — *planned (Phases 2 & 4)*

- **Webhook signature verification** on every payment/payout callback; reject unsigned/invalid.
- **Replay protection**: event ids are idempotency keys; a re-delivered event is a no-op.
- Money in **integer minor units**, **append-only ledger**, atomic transactions with row locks (details
  in `DATABASE_DESIGN.md`). The server owns billing; client timers never drive settlement.

## Auditing & monitoring — *planned*

- Immutable **financial audit trail** and **admin action logs** (who did what, when).
- Structured logs (pino) with request ids — *base implemented (Phase 0)*.
- Health/readiness endpoints — *implemented (Phase 0)*; metrics/alerting *planned*.

## Dependencies & supply chain

- Prefer pure-JS / standard-library solutions (also required by WDAC) to shrink the native-code attack
  surface. Pin toolchain versions (see `pnpm-workspace.yaml` overrides).
- *Planned*: scheduled `pnpm audit` / dependency scanning in CI.

## Current status (Phase 0)

Implemented: helmet headers, CORS lockdown, baseline rate limiting, Zod env validation with fail-fast,
central error handler that **never leaks stack traces** to clients, and pino log redaction. Everything
under "planned" arrives with its phase; this file is updated each time.

## Not security-verified

No penetration test or formal security review has been performed. No production credentials, real
payments, or public deployment exist. Indian IT/intermediary and payment-provider security
requirements must be reviewed before production (see `DATA_PRIVACY.md`, `KNOWN_LIMITATIONS.md`).
