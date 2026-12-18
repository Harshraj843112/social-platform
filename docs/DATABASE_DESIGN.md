# Database Design

PostgreSQL via Prisma. Migrations are the source of truth. Every table that will hold user or money
data carries explicit keys, constraints and indexes; large lists are paginated in the DB.

## Financial correctness rules (apply from Phase 2)

- Money stored as **integer minor units** (paise) — never floats.
- **Append-only ledger**: historical entries are never mutated; reversals/refunds are compensating
  entries.
- Every money mutation runs in an **atomic transaction** with **row-level locking** and an
  **idempotency key** → no duplicate credits, duplicate call charges, or duplicate withdrawals.
- Balances derive from the ledger; **no negative balances**; customer purchased-coins, promo-coins
  and host earnings are tracked separately.

## Baseline (Phase 0)

| Model | Purpose |
| --- | --- |
| `AppSetting` | Admin-editable business rules (`key` unique, `value` Json, `category`). Seeded from `DEFAULT_SETTINGS`; read with a safe fallback. |

## Planned per phase (not yet created)

- **Phase 1:** `User` (email unique, passwordHash, role, status, dateOfBirth, ageVerifiedAt),
  `Profile`, `Session`/`RefreshToken`, `Device`.
- **Phase 2:** `Wallet`, `LedgerEntry` (append-only), `RechargeOrder`, `IdempotencyKey`.
- **Phase 3:** `Like`, `Match`, `Block`, `Report`, `Conversation`, `Message`.
- **Phase 4:** `Call` (state, snapshots of price/commission, billable seconds), `CallEvent`
  (audit of transitions), call-linked `LedgerEntry` rows.
- **Phase 5+:** `HostApplication`/KYC refs, `Payout`, `Gift`/`GiftTransaction`, `Subscription`,
  `Notification`, `Referral`, `SupportTicket`, admin `AuditLog`.

## Conventions

- Primary keys are cuids. Timestamps `createdAt`/`updatedAt` on every table.
- Foreign keys and unique constraints are declared in the schema; indexes on every column used in a
  filter, sort or join. Soft-delete only where an audit/legal trail requires it.
