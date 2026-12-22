# MASTER — Founder execution assignment

> Persisted verbatim-in-substance from the founder's "Build, deploy and independently verify
> my social app" directive. This is the primary execution specification. Living status is in
> [docs/qa/PROGRESS.md](qa/PROGRESS.md). Prior project rules remain in force.
>
> **Execution reality (honest, per the spec's own anti-fabrication rules):** two parts of this
> assignment are hard-BLOCKED in the current environment and must not be reported as PASS until
> unblocked — (1) **staging deployment** (no isolated staging target is configured or authorized;
> founder runs local-only, no git remote), and (2) **real multi-user browser WebRTC media
> verification** (no Playwright installed; this machine's WDAC blocks downloaded browser binaries).
> Everything else is executed as real, evidenced engineering.

## Authority & guardrails
- Edit the project, add compatible deps/tests, create synthetic fixtures, run local services.
- Deploy ONLY to a designated isolated staging target within approved budget, after confirming
  isolation. **No production, real payments, purchases, public campaigns, real user contact or
  destructive ops** without separate authorization.
- **Never ask the founder to paste secrets in chat** — secrets go into `.env` (gitignored) by the
  founder directly. (Public-ish ids like a Razorpay `rzp_test_` Key Id or a Google Client Id are OK.)
- Keep money/age/privacy decisions conservative and disabled for live use until resolved.
- Use reversible defaults; document assumptions; resume from PROGRESS.md after interruptions.

## Roles (up to 3 independent agents)
1. **Product engineer** — implementation, architecture, migrations, fixes, regression tests.
2. **QA/UAT reviewer** — operates the browser as a new customer/host/admin; records observed
   behaviour & evidence independently; retests fixes.
3. **Release engineer** — reviews diff, privacy controls, financial correctness, deployment,
   monitoring, reliability, cost, rollback.
Reviewers write findings independently; reproduce on the same build to resolve disputes. With one
agent, run separate passes and label self-review honestly. Simulated personas ≠ real satisfaction.

## Scope (build in working end-to-end slices; prioritise the first real conversation)
- **Adult onboarding** — age-gate, consent, signup/recovery, session expiry, editable profile,
  alias, interests, languages, privacy settings, deletion. Age-restricted features locked until eligible.
- **Discovery** — search/filters/favourites, match consent, availability, honest empty states,
  clear member-vs-paid-host distinction, pricing shown before paid interaction.
- **Chat** — realtime 2-way, unread, receipts, typing, history/pagination, retries, reconnect,
  notifications, mute/block/report/unmatch, sensitive-preview suppression.
- **Audio/Video** — ring/accept/decline/cancel/timeout/busy/offline, mute, camera toggle, device
  select, reconnect, end, history, resource cleanup; end/report controls easy to reach; no recording default.
- **Wallet/earnings** — sandbox recharge, receipts, gifts, commission, refunds, pending-vs-available,
  withdrawal request/status/failure/reconciliation; live money OFF until approved.
- **Host dashboard** — application/verification/approval, availability, incoming requests, decline,
  rates, earnings breakdown, safety/support.
- **Admin** — least-privilege roles, approval queue, moderation, reports/suspension/appeals,
  pricing history, commission, reconciliation, withdrawal review, refunds, audit trail, metrics.
- **Safety/privacy** — hide phone/email/address/location/ID/bank/verification from members via
  explicit public-field lists; safe media metadata; redacted logs; reporting/blocking/retention/deletion.

## Billing acceptance (server-authoritative)
- 15s intro default (configurable); start free time on confirmed media connection; pause at expiry
  until explicit paid consent; charge only eligible connected seconds after acceptance; end unpaid
  safely; exact currency arithmetic; immutable ledger; atomic, idempotent settlement.
- Controlled-clock tests at 0/1/14.999/15/15.001/16/20/59/60/61s + long calls; exclude
  ringing/rejected/failed/unapproved. Independent fixture: ₹0.10/paid-sec, 20% commission → 10 paid
  sec debits ₹1.00, host +₹0.80, platform +₹0.20; declined continuation debits ₹0.00.
- Edge: zero/insufficient/exact/surplus balance, concurrent gift+call, duplicate completion,
  simultaneous hang-up, delayed confirms, retry, refund, failed payout → one settlement per event,
  no unexplained negative balance, reconciles across refresh/restart.

## Testing depth
Unit/component/db-integration/API/realtime/browser/a11y/visual/perf as the repo warrants; real test
DB; one local verify command + one staging command; CI wiring. Checks fail on missing target, zero
tests, missing required cases, unexpected skips, failures, or stale evidence. Enumerate finite
decision tables; pairwise elsewhere; property tests for ledger invariants (report seeds/exclusions).
Resilience: refresh, rapid clicks, back-nav, duplicate tabs, delays, disconnect/rejoin, failed
upload, restart, provider timeout → no dup charges, no lost confirmed messages, no stuck calls, no
leaked media tracks. Responsive widths 320–1920; Chromium/Firefox/WebKit where supported.

## Mandatory deployed browser demo (3 isolated sessions A customer / B host / C customer)
Real staging URL, verified release IDs, HTTPS, migrations; sandbox providers for money; mocked tests
labelled separately. Journeys: discovery→unique Hinglish message→realtime receive/reply→receipts/
unread/persistence (C sees nothing private); audio then video with distinguishable synthetic media &
rising in/out media counters, mute/camera/hang-up, track cleanup; free call → declined paid → accepted
paid with real balances/receipts/earnings/ledger; gift + sandbox withdrawal via admin; block/report.
A "connected" label or local preview alone cannot pass media tests. Unavailable provider → BLOCKED.

## Evidence & founder decision
`docs/qa/` holds progress, feature matrix, decisions, defects, research, cost model, release report.
Redacted artifacts under `artifacts/qa/<release>/<run>/` (outside VCS). Machine-readable results from
real runners (test id, req id, release, env, time, role, expected, actual, status, command, exit code,
reviewer, evidence). Status vocab: PASS/FAIL/BLOCKED/NOT RUN/NOT APPLICABLE; each PASS needs evidence;
keep local/mocked/sandbox/deployed/synthetic-media/physical-device results distinct. One-page founder
summary leads with **GO / LIMITED BETA / NO-GO** + reason, staging URL, release IDs, agents used, test
counts, failures, blockers, verified fixes, proof for chat/audio/video/privacy/consent/billing/
earnings/withdrawals, top UX fixes, risks, monthly INR estimate, smallest founder decisions. Never
promise zero defects; never auto-launch publicly.
