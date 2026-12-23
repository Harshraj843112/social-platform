# Execution Progress — social-platform

> Living tracker for the founder "build, deploy & independently verify" assignment
> (persisted as [docs/MASTER.md](../MASTER.md)). Resume from here after interruptions.
> Rule: no PASS without matching evidence; missing infrastructure stays BLOCKED, never faked.

## Current revision
- Branch: `main` (local only — no git remote configured by the founder's choice).
- Last commit at start of this run: `61c5bb4` (i18n sweep).
- Baseline (re-verified this run): api **103/103** pass, shared **156/156**, `pnpm lint` **0 errors**,
  `pnpm --filter @social-platform/web build` **green**. Dev server runs via `npm run dev`
  (api :4000, web :5173, local Postgres `social_platform_dev`).

## Capability check (observed this run)
| Capability | State | Note |
| --- | --- | --- |
| Terminal / Node / pnpm | ✅ | Node 25, pnpm 11 |
| Local Postgres | ✅ | `social_platform_dev`, isolated from Gudmed |
| Automated tests (node --test) | ✅ | 103 api + 156 shared run live against the DB |
| Lint / build | ✅ | green |
| Parallel agents (fork) | ✅ | used for review + i18n + test-hardening this session |
| Google OAuth | ✅ WIRED | real Client ID set in `.env` (gitignored) |
| Real audio/video media | 🔨 IN PROGRESS | native WebRTC (P2P + free STUN); replacing mock token |
| Payment sandbox (Razorpay) | ⏳ PENDING KEYS | separate TEST account; secret goes in `.env`, not chat |
| **Staging deploy target** | 🔴 BLOCKED | none configured/authorized; needs founder to pick a host + hosted PG |
| **Browser automation (Playwright, real WebRTC media, multi-engine)** | 🔴 BLOCKED on this machine | not installed; WDAC blocks downloaded browser binaries. Specs can be authored; running needs CI/real device |
| Email / OTP provider | 🔴 none | not integrated |

## Completed (verified, committed)
- Auth/profile, wallet+ledger, discovery, social graph, 1:1 chat, paid-call billing engine
  (server-authoritative, cumulative-seconds charge, no-negative, idempotent), host earnings/payouts,
  admin console, gifts, notifications, presence, deeper admin analytics, Google OAuth (code+key),
  PWA + i18n (en/hi across main screens), referral, premium (coin-spend + badge), support help-desk,
  deeper report moderation. Tests: referral/premium/support/moderation invariants locked (103 green).

## Done this session (committed) — but WebRTC NOT yet verified with two real users
- **Google OAuth wired** — real Client ID in gitignored `.env`.
- **Real 1:1 WebRTC audio/video** committed (`dc6a4f0`): `webrtc.js` media manager + `rtc:*`
  signalling relay in `socket.js` + CallCenter media (audio/video elements, mute/camera, cleanup)
  + video-call button on ProfileCard. **Compiles (lint 0, web build green, api 103/103).**
  🟡 **UNVERIFIED**: not yet exercised between two real users. Next: two browser profiles on
  `http://localhost:5173` → call → accept → confirm two-way audio/video, then video, mute/camera,
  hang-up releases camera. (Full multi-engine/synthetic-media run stays BLOCKED here.)
- Founder spec persisted at [docs/MASTER.md](../MASTER.md); this tracker created.

## Verified since (committed) — automated, runnable here
- **MASTER §7 billing acceptance** (`74c2879`): clock-boundary table 0/1/14.999/15/15.001/16/20/59/
  60/61s (engine rounds to nearest second — documented), exact ₹0.10/s + 20% fixture (10s → ₹1.00
  debit / host ₹0.80 / platform ₹0.20), declined-continuation → ₹0.00. Expectations hand-computed,
  independent of engine functions. `calls.integration.test.js` now 10 tests.
- **WebRTC signalling relay** (`045db5c`): offer/ICE reach the right peer, `from` is the
  authenticated sender (spoof-proof), blank target dropped. Verifies the SERVER half of the media
  path headlessly. `socket.integration.test.js` now 3 tests. Full api suite **107/107**, lint 0.

## Still BLOCKED / pending (unchanged)
- **WebRTC media half** (getUserMedia / RTCPeerConnection two-way audio/video) — needs two real
  browsers; BLOCKED here (no Playwright + WDAC). Founder-runnable two-tab smoke on :5173.
- **Razorpay** TEST recharge adapter — pending keys (secret → `.env`, not chat). Live money OFF.
- **Playwright E2E** specs — authorable; running BLOCKED here.
- **Staging deploy + deployed verification** — needs founder to authorize a host + hosted Postgres.
- Market-research doc (needs browsing); host verification dashboard gaps.

## Remaining / not yet done
- Razorpay real recharge adapter (pending TEST keys from founder; secret via `.env`).
- Host application/verification dashboard (parts exist; full flow TBD).
- Market research doc with dated citations (needs web browsing; secondary to a working product).
- Playwright E2E specs (authorable now; execution BLOCKED here — see capability table).
- Load tests 2/10/25/50 users (local; WebRTC-media concurrency BLOCKED here).
- Staging deploy + deployed-URL verification (BLOCKED — no target).

## Hard blockers (smallest action needed from founder)
1. **Staging host** — pick Render/Railway/Fly (free tier) + hosted Postgres, authorize deploy.
2. **Real browser media verification** — needs a machine/CI without WDAC browser-binary block,
   or physical devices. Specs will be written so they run there unchanged.

## Next command
- Finish WebRTC media slice, then `node --env-file=.env --test` (api) + web build; commit; update this file.

## A-group (7 no-key features) — ALL DONE (Dec 23, local-committed)
All verified: api **121/121**, shared **158/158**, `pnpm lint` 0 errors, web build green. No push.
1. Host verification flow (apply → admin approve/reject → HOST role) — `d67fd9b`
2. Host availability toggle + discovery "Available" badge — `d67fd9b`
3. Call history screen + `GET /calls/history` (role-aware money, IDOR-safe) — `2b79af2`
4. Account deletion (soft delete, sessions revoked) + privacy toggles (discoverable,
   showOnlineStatus) — `be371d7`
5. Recharge plans (shared `RECHARGE_PLANS` coin packs) + fully i18n'd top-up dialog — `6bcbba2`
6. Chat unmatch (removes both likes) + per-participant conversation mute — `3929402`
7. Per-host call rates (audio/video), snapshotted onto each call with bounds guard + fallback —
   `c82b431`

Still BLOCKED (unchanged, never faked): Razorpay real recharge (separate TEST account; secret →
`.env`), staging deploy (no authorized host), two-browser WebRTC media verification + Playwright run
(WDAC), market-research doc (needs browsing).
