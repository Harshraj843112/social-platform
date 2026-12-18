# SCALABILITY GUIDE

> Living document - filled in as the relevant phase lands. See
> [IMPLEMENTATION_PROGRESS.md](IMPLEMENTATION_PROGRESS.md) for status.

_Status: current as of 2026-12-18 (through Phase 1). No load test has been run
yet — the scale targets below are design intent, not measured results._

## Approach: modular monolith first

One deployable API (`apps/api`) with clear internal bounded contexts (auth,
profile, wallet/ledger, discovery, calling, …). This keeps one database,
one transaction boundary, and simple local development, while leaving clean
seams to extract a context into its own service **later, only when a measured
need appears** — never pre-emptively.

## What already scales well

- **Database-side work, not in-process scans.** Lists are designed to filter,
  page, and sort in PostgreSQL. Cursor pagination is the intended pattern for
  feeds (discovery, history) so page N is as cheap as page 1.
- **Indexes are added with the model, not after.** e.g. `User.createdAt`,
  `Session.userId`, `LedgerEntry[userId, createdAt]` and `[refType, refId]`.
- **Money is integer minor units + an append-only ledger.** Correctness does not
  depend on load, and reads of a balance come from a cached `Wallet` row written
  in the same transaction as the ledger entry.
- **Stateless access tokens.** `requireAuth` verifies a signed token and never
  hits the DB, so authenticated reads do not add a per-request auth query.

## Current single-node pieces (intentionally simple now)

- **Real-time (Socket.IO):** planned as single-node with the in-memory adapter.
- **Presence:** an in-process map.
- **Background jobs / schedulers:** in-process timers.

These are correct and free for current scale, but they are **single-process** —
they do not share state across multiple API instances.

## The move to horizontal scale (when justified)

Trigger: when one API process can no longer hold the concurrent socket /
presence / job load, or when a rolling deploy must not drop real-time state.
Then, in order of need:

1. **Redis** as the shared backplane: Socket.IO Redis adapter (fan-out across
   nodes), presence in Redis, and a cache for hot settings/lookups.
2. **BullMQ (on Redis)** for durable, retryable background jobs (payouts,
   reconciliation, notifications) instead of in-process timers.
3. **Multiple stateless API instances** behind the reverse proxy/load balancer;
   sticky sessions only if a transport needs them.
4. **Media scales separately** via LiveKit (self-hosted SFU or LiveKit Cloud);
   media never flows through the API process.
5. **Extract a context to its own service** only when its scaling profile truly
   diverges (e.g. the calling/billing engine) — carried by the existing module
   seams, not a rewrite.

## Scale target vs reality

The product aspiration is to serve a meaningful concurrent user base (the brief
mentions a 10k-user order of magnitude). **This has not been benchmarked.** A
repeatable load-test procedure (k6 scripts for the auth, discovery, chat, and
paid-call journeys, run at safe local scale with documented limits) is planned
for later phases; its results — not these notes — will set real capacity
numbers. Until then, no throughput or concurrency figure here should be quoted
as fact.
