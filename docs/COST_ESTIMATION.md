# COST ESTIMATION

> Living document - filled in as the relevant phase lands. See
> [IMPLEMENTATION_PROGRESS.md](IMPLEMENTATION_PROGRESS.md) for status.

_Status: current as of 2026-12-18 (through Phase 1 code)._

## Standing rule

Nothing is purchased, deployed to a paid tier, or connected to a real payment/
payout/KYC provider without the owner's explicit, per-item approval. Every
external integration is built against a free tier, a sandbox, or an explicit
mock, and is clearly labelled "not production-verified" until the owner
authorises otherwise. The figures below are **indicative planning ranges**, not
quotes — provider pricing and free-tier limits change often and must be
re-checked at the moment of decision.

## Today: local development — $0

All current development runs on the developer's own machine at no cost:

| Need | Local choice | Cost |
| --- | --- | --- |
| Database | PostgreSQL 18 (local, :5432) | $0 |
| API runtime | Node.js (local) | $0 |
| Web dev server | Vite (local) | $0 |
| Password hashing | `node:crypto` scrypt (built in) | $0 |
| Access tokens | `node:crypto` HMAC (built in) | $0 |
| Background jobs / presence | in-process (no broker yet) | $0 |
| Real-time | Socket.IO single-node (planned, in-process) | $0 |

No paid dependency is required to build and test Phases 0–1. Media (LiveKit) and
a payment sandbox are wired in later phases and are free at the dev tier.

## Later: indicative hosting ranges (unverified — confirm before relying)

These are rough planning bands for a small early deployment, **not** commitments
to any vendor. Actual choice happens at deploy time, with approval.

- **Managed PostgreSQL** — several providers offer a free/hobby tier (small
  storage, limited connections) suitable for staging; small paid instances
  typically start in the low-single-digit to ~$20/month band. Free hobby DBs are
  often time-limited or auto-paused — verify retention before depending on one.
- **App/API hosting** — free/hobby tiers exist for low traffic (often with cold
  starts/sleep); dedicated small instances commonly fall in the ~$5–$25/month
  band per service.
- **Real-time media (LiveKit)** — self-hosting is free (open source) on a server
  you already pay for; LiveKit Cloud has a free developer tier, then
  usage-based (per-participant-minute) pricing above it. Metered media is the
  largest variable cost at scale and must be modelled against the call-pricing
  defaults before any launch.
- **Object storage (avatars/media)** — free tiers exist (a few GB + limited
  egress); beyond that, pennies-per-GB storage plus egress, which is the part
  that grows.
- **Transactional email / OTP** — free tiers are usually a few hundred to a few
  thousand messages/month; SMS OTP is **not** free and is priced per message by
  destination — treat as a real per-user cost if SMS is adopted.
- **Push notifications** — the common mobile/web push transports are free; the
  cost is the sending service around them, which has a free tier.

## Usage-driven costs to model before launch (not yet decided)

- **RTC minutes** — dominant variable cost; scales with paid-call volume. Must be
  reconciled with `calling.audioPricePerMinuteMinor` / `videoPricePerMinuteMinor`
  and `commission.platformPercent` so media cost never exceeds the platform's cut.
- **Payments & payouts** — processor fees (percentage + fixed per transaction)
  and payout fees. Requires a real provider and legal sign-off; out of scope
  until authorised.
- **KYC / identity & age verification** — per-verification fee with a real
  provider; out of scope until authorised. The app stores only a status, never
  the underlying documents.
- **Moderation** — automated moderation APIs are usage-priced; human review is a
  staffing cost. To be sized when the moderation module is built.

## What is deliberately not estimated yet

Concrete monthly totals, break-even, and per-user economics are **not** asserted
here because they depend on undecided vendors and unmeasured traffic. They will
be filled in with real quotes and load figures when a deployment is actually on
the table.
