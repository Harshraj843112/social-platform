# Design direction — social-platform

Status: **adopted** (reversible). Chosen from the founder's own supplied palette +
the product type (mobile-first social discovery / paid calling, Indian audience).

## Direction: Premium, photography-led social (violet + coral)

The experience should feel premium, human, trustworthy and fast. Content
(people's photos) leads; chrome recedes. One dominant action per screen.

Rejected spending time rendering three throwaway concept previews: the founder
supplied a complete light+dark palette, which already fixes the direction, and
this machine cannot run a browser to compare rendered previews anyway (see the
QA limitation below). The choice is reversible via the design tokens.

## Colour tokens (semantic → CSS variables in `apps/web/src/index.css`)

Light / Dark are swapped by the `.dark` class; no class names change.

| Token | Light | Dark |
| --- | --- | --- |
| background | #F8F9FC | #101116 |
| surface | #FFFFFF | #191B23 |
| surface2 | #F1F3F8 | #222530 |
| surface3 (elevated) | #FFFFFF | #2A2D39 |
| ink (text) | #171A26 | #F7F8FC |
| muted (2nd text) | #596174 | #B4BACB |
| primary | #6546E8 | #A995FF |
| primary-hover | #5236C9 | #BCA9FF |
| secondary (warm) | #E95D72 | #FF8298 |
| soft | #EEEAFE | #332A50 |
| border | #E5E8F0 | #343744 |
| success | #087B59 | #46D6A4 |
| warning | #9A5800 | #F5BA69 |
| error | #C52D43 | #FF8291 |

Rules: semantic tokens only (no hardcoded hex in components); no purple border on
every element; restrained gradients/shadows; colour never the sole signal;
Light/Dark/System with no theme flash (inline no-FOUC script in `index.html`).

## Typography

Inter (UI) + Noto Sans Devanagari (Hindi fallback, applied via `html.lang-hi`).
Both already loaded. Scale: display 32–44 / page 26–32 / section 20–24 / name
18–24 / body 15–17 / caption 12–14. Limited weights (400/500/600/700).

## Shape & spacing

Radius: controls 14px (`rounded-xl`), cards 20px (`rounded-2xl`), panels/sheets
28px (`rounded-3xl`). Shadows: `shadow-card`, `shadow-float` tokens. Spacing on
the Tailwind 4px scale. Reduced-motion respected globally.

## Icons

**Lucide** (`lucide-react`) — one consistent stroke family. Emoji are being
removed as primary interface icons.

## Patterns referenced (not cloned)

Discovery/dating card patterns (large portrait + light overlay), messaging
bubble grouping, bottom-tab navigation, premium wallet clarity. Original visual
identity; no proprietary assets copied.
