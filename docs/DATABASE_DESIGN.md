# Database Design

PostgreSQL via Prisma. Migrations are the source of truth. Every table that holds user or money
data carries explicit keys, constraints and indexes; large lists are paginated in the DB.

## Financial correctness rules (apply from Phase 2)

- Money stored as **integer minor units** (paise) in `BigInt` columns — never floats. Lifetime sums
  in paise exceed a 32-bit integer, so `Int` would silently overflow; `BigInt` does not.
- **Append-only ledger**: historical entries are never mutated or deleted; reversals/refunds are new
  compensating entries of the opposite sign.
- Every money mutation runs in an **atomic transaction** with **row-level locking** and an
  **idempotency key** → no duplicate credits, duplicate call charges, or duplicate withdrawals.
- Balances are auditable from the ledger; **no negative balances**; customer purchased-coins,
  promo-coins and host earnings are tracked in **separate buckets** and never silently combined.

## Entities

### Phase 0 — Settings

| Model | Purpose |
| --- | --- |
| `AppSetting` | Admin-editable business rules. `key` unique, `value` Json, `category`, indexed by `category`. Seeded from `DEFAULT_SETTINGS`; read with a safe fallback to those defaults when a row is missing. |

### Phase 1 — Identity & profile

**`User`** — a person who can sign in.

| Field | Type | Notes |
| --- | --- | --- |
| `id` | `String` cuid, PK | |
| `email` | `String` unique | stored lowercased by the app → effectively case-insensitive |
| `passwordHash` | `String?` | `scrypt` `salt:hash`; `null` for OAuth-only accounts |
| `role` | `Role` | default `CUSTOMER` |
| `status` | `UserStatus` | default `ACTIVE` |
| `dateOfBirth` | `DateTime` | drives the 18+ adult age-gate at signup |
| `displayName` | `String` | |
| `createdAt` / `updatedAt` | `DateTime` | indexed on `createdAt` |
| `deletedAt` | `DateTime?` | set when `status` becomes `DELETED`; row kept for audit |

Relations: `profile` (1:1), `sessions` (1:n), `wallet` (1:1), `ledgerEntries` (1:n).

**`Profile`** — public-facing profile, 1:1 with `User` (`userId` unique, `onDelete: Cascade`).
Fields: `bio?`, `gender?`, `city?` (**coarse location only**), `languages String[]`,
`interests String[]`, `avatarUrl?`, `verificationStatus` (default `UNVERIFIED`), timestamps.
No identity-document, precise-geo or banking data is stored here or anywhere in the schema.

**`Session`** — one refresh-token session, `onDelete: Cascade` from `User`, indexed by `userId`.
Stores **only a SHA-256 hash** of the refresh token (`refreshTokenHash` unique), never the raw
token, so a DB leak cannot be replayed as a login. `expiresAt`, `revokedAt?`, and `replacedByHash?`
(the hash of the token that superseded this one) give refresh-token **rotation** with a
reuse-detection lineage.

### Phase 2 — Wallet & ledger

**`Wallet`** — a user's balances, 1:1 with `User` (`userId` unique, `onDelete: Cascade`).
`purchasedMinor`, `promoMinor`, `earningsMinor` are all `BigInt` minor units (default `0`);
`currency` default `"INR"`. The wallet is a **cached convenience total**; the ledger is the source
of truth, and both are written together in one transaction.

**`LedgerEntry`** — the **append-only** money ledger. No `updatedAt`; rows are never mutated.

| Field | Type | Notes |
| --- | --- | --- |
| `id` | `String` cuid, PK | |
| `userId` | `String` FK → `User` | **no cascade**: a user with ledger history cannot be hard-deleted (soft-delete instead), preserving the trail |
| `bucket` | `LedgerBucket` | which balance moved |
| `type` | `LedgerType` | business reason |
| `amountMinor` | `BigInt` | **signed**: credit `> 0`, debit `< 0` |
| `balanceAfterMinor` | `BigInt` | running balance of `bucket` right after this entry |
| `currency` | `String` | default `"INR"` |
| `idempotencyKey` | `String?` unique | a retried money op reuses the same key → applied **at most once** |
| `refType` / `refId` | `String?` | the domain object the entry refers to (e.g. `call`, `recharge`, `payout`) |
| `note` | `String?` | human-readable reason |
| `createdAt` | `DateTime` | |

Indexes: `@@index([userId, createdAt])` (a user's history, newest-first paging) and
`@@index([refType, refId])` (find every entry for a call/recharge — e.g. to detect a prior refund).

**How a reversal works:** to refund a `CALL_CHARGE` of `-5000` on the `PURCHASED` bucket, insert a
new `CALL_REFUND` entry of `+5000` on the same bucket, with `refType/refId` pointing at the same
call and a fresh `balanceAfterMinor`. The original entry is left exactly as it was. Because
`idempotencyKey` is unique, a retried refund request carrying the same key cannot double-credit.

## Enums

- `Role` — `CUSTOMER | HOST | ADMIN` (mirrors `ROLES` in `@social-platform/shared`).
- `UserStatus` — `ACTIVE | SUSPENDED | DELETED`.
- `VerificationStatus` — `UNVERIFIED | PENDING | VERIFIED | REJECTED`.
- `LedgerBucket` — `PURCHASED | PROMO | EARNINGS`.
- `LedgerType` — `RECHARGE | CALL_CHARGE | CALL_REFUND | GIFT_SENT | GIFT_RECEIVED | PAYOUT | PROMO_CREDIT | ADJUSTMENT`.

## Privacy stance

The schema is privacy-first by construction. It stores only **coarse** location (a city string),
never precise coordinates. It never stores identity documents, government IDs, or banking/payout
account details — verification is represented only as a `VerificationStatus`, and real KYC/payout
data lives with the external provider, out of this database. Refresh tokens are stored hashed.

## Planned per phase (not yet created)

- **Phase 3:** `Like`, `Match`, `Block`, `Report`, `Conversation`, `Message`.
- **Phase 4:** `Call` (state, price/commission snapshots, billable seconds), `CallEvent` (transition
  audit), and call-linked `LedgerEntry` rows via `refType = "call"`.
- **Phase 5+:** `HostApplication`/KYC refs, `Payout`, `Gift`/`GiftTransaction`, `Subscription`,
  `Notification`, `Referral`, `SupportTicket`, admin `AuditLog`.

## Conventions

- Primary keys are cuids. `createdAt`/`updatedAt` on every mutable table; the append-only ledger
  has `createdAt` only.
- Foreign keys and unique constraints are declared in the schema; indexes on every column used in a
  filter, sort or join. Soft-delete only where an audit/legal trail requires it.
- Seed data is clearly fictional (`@example.test` emails); re-seeding is idempotent.
