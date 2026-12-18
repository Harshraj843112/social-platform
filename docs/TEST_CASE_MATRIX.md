# TEST CASE MATRIX

> Living document - filled in as the relevant phase lands. See
> [IMPLEMENTATION_PROGRESS.md](IMPLEMENTATION_PROGRESS.md) for status.

_Status: current as of 2026-12-18 (through Phase 1 code). "Automated" = a test
exists and runs today; "Planned" = the behaviour is implemented (or specified)
but its automated check is pending the local database._

## Legend

- **Unit** — pure function, no I/O (`node --test`).
- **Integration** — hits the API + database (`node --test` + supertest); these
  are **Planned** until the local PostgreSQL password is set and migrations run.
- **E2E** — browser journey (Playwright); Planned.

## Shared domain units (`packages/shared`) — Automated

| Area | Case | Type | Status |
| --- | --- | --- | --- |
| Money | to/from minor units round-trip | Unit | Automated |
| Money | price-for-seconds, commission split | Unit | Automated |
| Age-gate | turns 18 exactly today → adult | Unit | Automated |
| Age-gate | 18th birthday tomorrow → not adult | Unit | Automated |
| Age-gate | invalid/empty DOB → not adult (no throw) | Unit | Automated |
| Signup schema | valid customer / valid host | Unit | Automated |
| Signup schema | bad email / weak password rejected | Unit | Automated |
| Signup schema | under-18 rejected; role `ADMIN` rejected | Unit | Automated |
| RBAC | customer denied admin-only permission | Unit | Automated |
| RBAC | admin wildcard grants; unknown perm false | Unit | Automated |

## Auth API (`/auth/*`) — Planned (integration, pending DB)

| Case | Expected | Type | Status |
| --- | --- | --- | --- |
| Signup happy path | `201` + user + access/refresh tokens; profile + wallet created | Integration | Planned |
| Duplicate email | `409 EMAIL_TAKEN` | Integration | Planned |
| Weak password | `400 VALIDATION_ERROR` | Integration | Planned |
| Under-18 DOB | `400 VALIDATION_ERROR` (age-gate) | Integration | Planned |
| Login wrong password / unknown email | `401 INVALID_CREDENTIALS` (same message) | Integration | Planned |
| Login suspended/deleted account | `403 ACCOUNT_DISABLED` | Integration | Planned |
| Refresh rotation | old token revoked, new pair issued | Integration | Planned |
| Refresh reuse detection | revoked-token replay → whole family revoked, `401` | Integration | Planned |
| Refresh expired | `401 EXPIRED_REFRESH` | Integration | Planned |
| Logout | `204`; session revoked; idempotent | Integration | Planned |
| `GET /me` without/with token | `401` / `200` + user | Integration | Planned |

## Profile API (`/profile/*`) — Planned (integration, pending DB)

| Case | Expected | Type | Status |
| --- | --- | --- | --- |
| Get my profile | `200` + profile | Integration | Planned |
| Update my profile (valid) | `200` + updated profile | Integration | Planned |
| Update with invalid field | `400 VALIDATION_ERROR` | Integration | Planned |
| IDOR scoping | writes/reads scoped to `req.user.id`, never a body id | Integration | Planned |

## Token & password units (`apps/api`) — Automated

| Area | Case | Type | Status |
| --- | --- | --- | --- |
| Password | scrypt hash is salted/unique; verify true/false; malformed → false | Unit | Automated |
| Access token | sign→verify round-trip; tampered/expired/wrong-secret → null | Unit | Automated |
| Refresh token | unique raw; `hashToken(raw)` matches stored hash | Unit | Automated |
| Health | `/health` ok (no DB); unknown route → `404 NOT_FOUND` | Integration (no DB) | Automated |

## Coming in later phases (specified, not yet built)

- **Wallet & ledger (Phase 2):** no negative balance, idempotency-key replay
  applied once, append-only (no mutation), reversal as compensating entry,
  concurrent debits. The `LedgerEntry`/`Wallet` models and money helpers exist;
  the dedicated ledger test suite is written in Phase 2.
- **Call state machine (Phase 4):** only legal transitions allowed; never bill
  unanswered/rejected/failed/disconnected; free-trial boundary; zero-balance
  terminate; duplicate/out-of-order end events; reconnect. The `CALL_STATES` /
  `CALL_TRANSITIONS` / `BILLABLE_STATES` tables exist in `packages/shared`; the
  engine and its test suite are built in Phase 4.
