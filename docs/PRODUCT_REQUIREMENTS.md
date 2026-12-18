# Product Requirements

> Status: living document. Scope is built in phases — see
> [IMPLEMENTATION_PROGRESS.md](IMPLEMENTATION_PROGRESS.md). Anything below marked _planned_ is not
> built yet.

## 1. Vision

An original, privacy-first **social discovery & paid-conversation platform**: verified adults
discover people, chat, and make audio/video calls, send virtual gifts, and join social
entertainment. Ordinary social/dating profiles are clearly distinguished from **paid host
profiles**. Customers can buy conversation services; verified hosts voluntarily provide paid
conversation and receive eligible earnings; the company earns a **configurable commission** on
eligible paid interactions.

The product competes on **trust and transparency**, not dark patterns: honest pricing, explicit
consent before any charge, clear labelling of paid interactions, and strong privacy.

## 2. Roles

| Role | Summary |
| --- | --- |
| **Customer** | Discovers profiles, chats on mutual consent, buys coins, makes paid calls, sends gifts. |
| **Verified Host** | Applies + passes adult/identity verification, sets availability, takes paid calls, earns. |
| **Administrator** | Operates the platform; split into subroles below. |

**Admin subroles** (least-privilege; each sees only its tabs/actions/data, enforced on the server):

- **Super Admin** — full access, settings, role management.
- **Moderator** — moderation queue, reports, appeals, content review.
- **Finance Manager** — transactions, commissions, payouts, refunds, reconciliation.
- **Customer Support** — tickets, disputes, limited account actions.
- **Host Manager** — host applications, verification review, host support.
- **Marketing Manager** — campaigns, referrals, promo codes, marketing analytics.

## 3. Business model

- **Free:** registration, profile discovery, and mutually-accepted basic messaging.
- **Paid:** audio calls, video calls, optional paid-messaging features, virtual gifts, coin
  recharge, premium membership, profile boosts, live-entertainment monetization.
- **Hosts** earn a share of eligible paid interactions; the platform keeps a **configurable
  commission**. Hosts withdraw eligible balances via a payout flow.

### Billing rules (non-negotiable)

- A configurable **first free introductory call**, default **15 seconds**, funded by the platform.
- Billing starts **only** after a successful media connection **and** explicit user consent to paid
  continuation.
- **Never** deduct for unanswered, rejected, failed, or unconnected calls.
- Server-authoritative: the backend owns billable duration, price/commission snapshots, and final
  settlement — never the client's timer.
- Warn the customer before balance exhaustion; terminate paid media when balance hits zero.
- **All** pricing, recharge plans, commissions, payout rules, promos, call-duration limits and
  eligibility rules are **admin-configurable** (`AppSetting`); nothing is hardcoded.

### Ethics & safety (hard guardrails)

- Adult **18+** age-gate; adult identity verification for hosts.
- **No** fake profiles, undisclosed bots, manufactured romantic interest, deceptive engagement,
  paid sexual services, or misleading earnings claims.
- Privacy-first: identity documents, mobile, email, exact location and banking details are never
  exposed by the API.
- No dark patterns, fake online indicators, artificial urgency, or hidden charges.

## 4. Modules (1–18) & acceptance criteria

> AC = acceptance criteria. All money in integer minor units; all reads/writes authorized
> server-side and scoped to the requesting user.

**1. Authentication** — registration, Google/email login, OTP adapter, sessions, refresh-token
rotation, password recovery, device management, account deletion.
- AC: underage registration is rejected at the age-gate; expired/invalid refresh tokens cannot mint
  access tokens; a disabled/suspended account cannot authenticate; roles gate every route.

**2. User Profile** — nickname/public username, optional photo/avatar, bio, interests, languages,
voice intro, verification status, privacy & visibility controls, completion meter.
- AC: private/hidden fields never appear in another user's API response; blocked/suspended profiles
  are not discoverable; edits validate length/type/Unicode.

**3. Discovery & Matching** — recommendations, interest/language filters, online + verified-host
filters, likes, mutual matches, favorites, cursor pagination, coarse regional discovery.
- AC: exact location is never exposed; pagination is cursor-based and stable; blocked users never
  surface to each other.

**4. Real-time Chat** — 1:1 text/voice/moderated-image messages, emojis/stickers/reactions, typing
indicators, delivery/read receipts, unread counts, retry, history, search, block/report.
- AC: messaging requires mutual acceptance; empty/oversized messages rejected; unauthorized
  conversation access is denied; out-of-order/duplicate messages handled.

**5. Audio Calling** _(core)_ — ring/accept/reject/busy/missed/timeout, secure RTC token, mute,
reconnection, network-quality, free trial, per-second billing, low-balance alerts, explicit
paid-consent, history, refunds.
- AC: no charge for unconnected/rejected/failed calls; free trial honored once per rule; paid
  billing only after consent; zero-balance terminates paid media; settlement is idempotent.

**6. Video Calling** — 1:1 video, camera controls, front/back switch, adaptive bitrate,
low-bandwidth/audio-only fallback, PiP, camera off until consent.
- AC: camera disabled by default; same billing guarantees as audio; graceful degradation on poor
  networks.

**7. Wallet & Coins** _(core)_ — recharge plans, purchased vs promotional balance, transaction
history, receipts, promo/bonus, refunds, reconciliation, duplicate-payment prevention,
server-side validation, spending/budget alerts.
- AC: balances derive from an append-only ledger; duplicate payment callbacks credit once
  (idempotency); no negative balances; client balances are never trusted.

**8. Host Management** — apply, secure identity + adult verification, approval workflow, training,
agreement, availability/online toggle, incoming-call management, block/report caller, restrictions.
- AC: only approved+verified hosts receive paid calls; verification docs are access-controlled;
  suspended hosts cannot take calls or withdraw.

**9. Earnings & Withdrawals** — indicative/confirmed/pending earnings, available balance, call &
gift earnings, commission calc, payout requests, bank/UPI adapter, verification, failure handling,
history, reconciliation, fraud review, tax config.
- AC: earnings reconcile with the ledger; withdrawals below minimum or above available balance are
  rejected; duplicate/concurrent withdrawals are prevented; refunds after settlement use
  compensating entries.

**10. Virtual Gifts** — catalog, pricing, original animations, send/receive, transaction records,
host revenue allocation, purchase confirmation, anti-fraud.
- AC: a gift debits the sender once and credits the host's eligible earnings with the configured
  split; insufficient balance blocks the gift.

**11. Social Entertainment** _(planned)_ — live audio/video rooms, group chats, following,
moderated events, scheduling, non-wagering games, room moderation & permissions.
- AC: room access respects permissions and blocks; moderators can mute/remove; no wagering.

**12. Premium Membership** _(planned)_ — configurable plans, advanced filters, boosts, premium
stickers, optional call discounts, expiry/renewal/cancellation, history.
- AC: benefits apply only while active; expiry revokes benefits; renewals/cancellations are
  auditable.

**13. Notifications** — messages, calls, missed calls, favorite-host availability, payment/refund,
earnings, withdrawals, opt-in promos, preferences, device tokens, dedupe.
- AC: notifications respect per-type preferences; duplicates are suppressed; promos require opt-in.

**14. Referral & Marketing** — codes/links, eligibility validation, campaigns, first-recharge
offers, UTM attribution, funnel analytics (install→register→first-call→paid), CAC, repeat-purchase,
host recruitment analytics.
- AC: self/abusive referrals are rejected; attribution is recorded once; no targeting of minors; no
  guaranteed-earnings claims.

**15. Privacy & Trust** — public nickname (not real name), hidden mobile/email/docs/location/bank,
personal-data access controls, contact-sharing detection (where disclosed), security settings,
report/block, data export, account deletion, retention, abuse/impersonation detection, appeals.
- AC: sensitive fields never leave the server for unauthorized roles; export/delete covers all
  modules; no false promise that screenshots/recording can be prevented.

**16. Customer Support** — tickets, categories, attachments, history, assignment, escalation,
status, payment/call-quality disputes, refund requests, help center/FAQ.
- AC: a user sees only their own tickets; agents see assigned queues; refund requests route to
  Finance.

**17. Administration** — dashboard, user/host/admin management, verification review, call metrics,
transactions, recharge-plan/commission/gift/subscription management, payouts, refunds, fraud,
moderation queue, support, campaigns, feature flags, settings, reports, **immutable financial audit
trail**, admin audit logs.
- AC: every admin action is authorized by subrole and audit-logged; financial audit entries are
  append-only; settings changes take effect without code changes.

**18. Analytics** — DAU/MAU, concurrent users, active/available hosts, call connection/failure
rate, avg duration, paid-conversion, retention, revenue, commission, costs, margin, payment success,
refund rate, host earnings, payout success.
- AC: figures are role-gated; large aggregates are computed in the database, not the client.
