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

## In progress
- **Real 1:1 WebRTC audio/video** (replace mock LiveKit token): signaling relay over existing
  Socket.IO + `RTCPeerConnection` in CallCenter + free Google STUN. No external credential.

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
