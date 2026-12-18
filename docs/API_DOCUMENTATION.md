# API Documentation

> Living document — filled in as each phase lands. See
> [IMPLEMENTATION_PROGRESS.md](IMPLEMENTATION_PROGRESS.md) for status.

REST reference: routes, auth, request/response schemas, and error codes. The web app proxies
`/api/*` to the API, which strips the prefix — so `POST /api/auth/login` in the browser reaches
`POST /auth/login` here.

## Authentication model

- **Access token**: short-lived JWT, sent as `Authorization: Bearer <token>` on protected routes.
- **Refresh token**: long-lived, opaque, returned by signup/login/refresh. Only its SHA-256 hash is
  stored server-side (see `Session` in [DATABASE_DESIGN.md](DATABASE_DESIGN.md)). Refresh
  **rotates** the token: the old one is revoked and reuse is detectable.
- "Auth: required" below means a valid access token; "Auth: refresh" means a valid refresh token.

## Error model

Every error response is JSON:

```json
{ "error": { "code": "MACHINE_CODE", "message": "Human-readable explanation." } }
```

| Status | When |
| --- | --- |
| `400 VALIDATION_ERROR` | request body failed Zod validation (bad/missing field) |
| `401 UNAUTHENTICATED` | missing/invalid/expired access token, or wrong credentials |
| `403 FORBIDDEN` | authenticated but not allowed (role/ownership), e.g. under the 18+ age-gate |
| `404 NOT_FOUND` | no such resource |
| `409 CONFLICT` | e.g. email already registered |
| `429 RATE_LIMITED` | too many requests |
| `500 INTERNAL` | unexpected server error (no stack trace is ever returned) |

Timestamps are ISO-8601 UTC. Money is never exposed in these Phase 1 endpoints.

---

## Phase 1 — Auth

### POST /auth/signup
Create a customer account. **Auth: none.**

Request:
```json
{
  "email": "someone@example.com",
  "password": "at least 8 chars",
  "displayName": "Shown name",
  "dateOfBirth": "1996-04-12"
}
```
- **Adult age-gate**: `dateOfBirth` must put the user at **18+** today, else `403 FORBIDDEN`
  (`code: "UNDERAGE"`). Enforced on the server; the client only mirrors it.
- `email` is normalised to lowercase; a duplicate returns `409 CONFLICT` (`code: "EMAIL_TAKEN"`).

Response `201`:
```json
{
  "user": { "id": "...", "email": "...", "role": "CUSTOMER", "displayName": "...", "status": "ACTIVE" },
  "accessToken": "jwt...",
  "refreshToken": "opaque..."
}
```

### POST /auth/login
Exchange credentials for tokens. **Auth: none.**

Request: `{ "email": "...", "password": "..." }`
Response `200`: same shape as signup. Wrong email or password → `401 UNAUTHENTICATED`
(`code: "BAD_CREDENTIALS"`) — the message does not reveal which was wrong. A `SUSPENDED`/`DELETED`
account → `403 FORBIDDEN`.

### POST /auth/refresh
Rotate tokens. **Auth: refresh** (refresh token in the request body).

Request: `{ "refreshToken": "opaque..." }`
Response `200`: `{ "accessToken": "jwt...", "refreshToken": "opaque..." }` (a **new** refresh token;
the old one is now revoked). A revoked/expired/unknown token → `401 UNAUTHENTICATED`. Presenting an
**already-rotated** token is treated as reuse and revokes the session lineage.

### POST /auth/logout
Revoke the current refresh session. **Auth: refresh.**

Request: `{ "refreshToken": "opaque..." }`
Response `204` (no body). Idempotent: logging out an already-revoked token still returns `204`.

### GET /auth/me
The signed-in user. **Auth: required.**

Response `200`:
```json
{ "id": "...", "email": "...", "role": "CUSTOMER", "displayName": "...", "status": "ACTIVE", "createdAt": "..." }
```

---

## Phase 1 — Profile

### GET /profile/me
The signed-in user's own profile. **Auth: required.**

Response `200`:
```json
{
  "userId": "...",
  "displayName": "...",
  "bio": null,
  "gender": null,
  "city": null,
  "languages": [],
  "interests": [],
  "avatarUrl": null,
  "verificationStatus": "UNVERIFIED"
}
```
Never includes `dateOfBirth`, `passwordHash`, or any identity/banking field.

### PATCH /profile/me
Update own profile. **Auth: required.** Partial update — only the fields sent are changed.

Request (all optional): `{ "displayName", "bio", "gender", "city", "languages": [], "interests": [], "avatarUrl" }`
- `city` is coarse only; precise coordinates are rejected by validation.
- `verificationStatus` is **not** settable here (server-controlled).

Response `200`: the updated profile, same shape as `GET /profile/me`. Invalid fields → `400`.
