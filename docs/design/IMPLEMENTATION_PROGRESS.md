# UI/UX redesign — implementation progress

Redesign runs in **waves**, each built, linted and auto-deployed to the live
Render URL so it can be reviewed on a real device. Statuses use the directive's
vocabulary: NOT STARTED / IMPLEMENTED / VISUALLY REVIEWED / FUNCTIONALLY VERIFIED
/ DEPLOYED AND VERIFIED / BLOCKED.

## ⚠️ Standing limitation — browser visual QA is BLOCKED on this machine

This workstation's **WDAC policy blocks downloaded browser binaries**, so
Playwright/Chromium cannot run here. Therefore the directive's browser-driven
steps — §21 screenshot capture + pixel inspection, §25 scored visual review from
screenshots, Agent-3 browser visual QA — **cannot be performed by me locally**.
This is a real constraint, not a skipped step. Mitigation (one of):
- **Founder review** of the live deploy on a phone/desktop (human eyes = the
  visual reviewer). Fastest; in use now.
- **CI screenshots**: a GitHub Action running Playwright against the live URL,
  uploading screenshots as artifacts that Claude then reads and inspects.
  Not yet set up (the repo's existing CI workflow is separately broken at its
  `pnpm/action-setup` step).

Everything non-visual (design system, component implementation, responsive
structure, a11y semantics, functional regression via API) is done normally.

## Design system foundation

| Item | Status |
| --- | --- |
| Colour tokens (light+dark, semantic) | IMPLEMENTED |
| Radius / shadow / spacing tokens | IMPLEMENTED |
| Lucide icon family added | IMPLEMENTED |
| Reduced-motion global rule | IMPLEMENTED |
| Typography scale documented | IMPLEMENTED (applied per-screen as waves land) |

## Wave 1 — discovery core

| Screen / component | Status | Notes |
| --- | --- | --- |
| ProfileCard (discovery) | IMPLEMENTED, DEPLOYED | Photo-led: portrait fills the card, readable overlay (name·age, verified, online, city, interests), price pill; 3 primary actions (like/message/call) + overflow menu (video/gift/report/block). Replaces the old tiny-avatar, 7-button card. Pending founder visual review. |
| DiscoveryPage grid | IMPLEMENTED, DEPLOYED | 2-col mobile / 3 tablet / 4 desktop; wider container; skeletons match card aspect. |
| AppHome (signed-in home) | IMPLEMENTED, DEPLOYED | Gradient hero + Quick-access grid; now lives inside AppShell (Wave 2). |

## Wave 2 — navigation

| Component | Status | Notes |
| --- | --- | --- |
| AppShell (layout route) | IMPLEMENTED, DEPLOYED | Desktop left sidebar (primary + secondary nav, theme, sign-out) + mobile bottom nav; wraps every authed page via one pathless layout route in `App.jsx`. Bottom nav auto-hides inside an open chat thread so it never covers the composer. |
| MobileBottomNav | IMPLEMENTED, DEPLOYED | 5 tabs — Home / Discover / Messages / Matches / Profile — Lucide icons, active state, safe-area padding. |
| DesktopSidebar | IMPLEMENTED, DEPLOYED | Same primary tabs + secondary (wallet/earnings/premium/invite/support/settings/admin), PrefsBar + sign-out pinned to the bottom. |
| AppHome in shell | IMPLEMENTED, DEPLOYED | Dropped its own header/bell (shell + global bell handle chrome); Quick-access grid surfaces secondary destinations for mobile. |

## Wave 3 — messaging

| Screen | Status | Notes |
| --- | --- | --- |
| Chat list + conversation | IMPLEMENTED, DEPLOYED | Token colours (dark-mode safe; removed hardcoded grays), Lucide icons, read ticks (Check/CheckCheck), date separators, consecutive-message grouping, tail-corner bubbles. **Audio + video call buttons added to the conversation header** (per spec). Composer = icon send button, token-styled. All socket/live behaviour (new message, read receipt, typing, pagination) preserved unchanged. |

## Wave 4 — calling

| Screen | Status | Notes |
| --- | --- | --- |
| CallCenter overlay (audio + video) | IMPLEMENTED, DEPLOYED | Premium dark call screen: large avatar with ring-pulse while ringing, full-bleed remote video + floating local preview for video calls, round Lucide controls (mic/camera/end as colored circles, green accept / red end), clear free-trial timer, paid-consent CTA + decline, live billing runway + low-balance warning. **All WebRTC media + call-store + billing logic unchanged.** |
| CallHistoryPage | IMPLEMENTED, DEPLOYED | Token divider (dark-mode safe). |

## Planned waves
- **Wave 3 — messaging**: chat list + conversation (bubbles, grouping, states).
- **Wave 4 — calling**: audio/video call screens + free-trial/consent UI.
- **Wave 5 — wallet/earnings/premium/recharge**.
- **Wave 6 — auth/onboarding/profile/settings/landing**.
- **Wave 7 — admin**.
- Each wave: build + lint + deploy + founder (or CI-screenshot) review +
  functional regression via the API harness.

## Functional regression

Backend unchanged this wave; API/E2E suites remain the regression guard. No
feature removed — every action on the old card (like, message, audio call, video
call, gift, report, block) is preserved, relocated into the card's primary row
or overflow menu.
