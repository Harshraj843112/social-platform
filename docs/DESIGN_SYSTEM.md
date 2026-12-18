# Design System

> Status: living document. Mobile-first, accessible, light/dark. Implemented as hand-authored
> **JSX** components in `packages/ui` (shadcn-style: Radix primitives where needed + Tailwind +
> `class-variance-authority`) — **not** the shadcn CLI, and no TypeScript.

## 1. Design tokens

Tokens are CSS variables (so themes swap by changing variables, not class names) and are exposed to
Tailwind as semantic color names in `apps/web/tailwind.config.js`.

| Token | Light value | Tailwind class |
| --- | --- | --- |
| Primary | `#5B43D6` | `bg-primary` / `text-primary` |
| Secondary | `#0F766E` | `bg-secondary` / `text-secondary` |
| Background | `#F6F4FC` | `bg-background` |
| Surface | `#FFFFFF` | `bg-surface` |
| Ink (primary text) | `#19172B` | `text-ink` |
| Success | `#15803D` | `text-success` / `bg-success` |
| Warning | `#D97706` | `text-warning` / `bg-warning` |
| Error | `#DC2626` | `text-error` / `bg-error` |

**Dark theme** (toggled by a `.dark` class on `<html>`): background `#0F0E17`, surface `#1A1826`,
ink `#F6F4FC`; brand/semantic hues remain, with contrast verified.

## 2. Typography

- **Inter** for Latin UI text (`font-sans`).
- **Noto Sans Devanagari** for Hindi (`font-deva`), so Hindi copy renders cleanly alongside Latin.
- Scale (suggested): display 30/36, h1 24/32, h2 20/28, body 16/24, small 14/20, caption 12/16.

## 3. Spacing & radius

- Spacing uses Tailwind's 4px base scale (`1`=4px … `6`=24px, `8`=32px). Cards pad `6`–`8`.
- Radius: controls `rounded-lg`, cards `rounded-2xl`, pills/badges `rounded-full`.
- Elevation: subtle shadows (`shadow`, `shadow-lg`) — avoid heavy/neon effects.

## 4. Theming (how it works)

```
:root { --color-primary: #5b43d6; /* …tokens… */ }
.dark { --color-background:#0f0e17; --color-surface:#1a1826; --color-ink:#f6f4fc; }
```

Tailwind maps `primary → var(--color-primary)` etc. A theme switch toggles `.dark` on the root; a
future preference store persists the choice and honors `prefers-color-scheme` on first load.

## 5. Accessibility (required)

- **Contrast** ≥ WCAG AA for text and essential UI in both themes.
- **Visible focus**: every interactive element shows a `focus-visible` ring.
- **Keyboard**: full operability; logical tab order; Escape closes overlays; dialogs trap focus.
- **Screen readers**: semantic elements, `aria-*` on custom controls, labels on all inputs.
- **Reduced motion**: respect `prefers-reduced-motion`; animations are subtle and optional.
- No color-only signaling (pair color with icon/text, e.g. status dots + label).

## 6. Responsive & navigation

Breakpoints follow Tailwind (`sm` 640, `md` 768, `lg` 1024, `xl` 1280). Layouts use CSS
Grid/Flex and fluid sizing; safe-area insets respected (`viewport-fit=cover`).

| Surface | Navigation | Layout |
| --- | --- | --- |
| Mobile | Bottom navigation; full-screen chat/call | Single column, compact cards |
| Tablet | Navigation rail | Expanded discovery grid |
| Desktop | Sidebar | Multi-column grid; split-pane messaging; adaptive call UI |

## 7. Component inventory (`packages/ui`)

> Built as reusable JSX. Props listed are the intended public API; see the components for specifics.

| Component | Purpose | Key props / notes |
| --- | --- | --- |
| `Button` | Primary action control | `variant` (primary/secondary/outline/ghost/destructive), `size` (sm/md/lg), `disabled`, `loading` |
| `Card` (+ `CardHeader`/`CardTitle`/`CardContent`/`CardFooter`) | Grouped surface | Rounded-2xl surface with subtle shadow |
| `Input` | Labeled text field | `label`, `error`, standard input props; shows `FieldError` |
| `Badge` | Status/label pill | `tone` (neutral/success/warning/error/primary) |
| `Spinner` | Loading indicator | Accessible (`role="status"`), size variants |
| `Avatar` | User image/initials | Image with initials fallback |
| `Skeleton` | Loading placeholder | Block/line shapes for skeleton screens |
| `EmptyState` | Empty/zero-data view | Icon + title + message + optional action |

## 8. States every screen provides

Loading (skeletons), empty (EmptyState), error (clear message + retry; never a raw stack trace),
and success. Defaults and already-known values are pre-filled to save taps/typing.

## 9. Iconography & assets

[Lucide](https://lucide.dev) icons (`lucide-react`). Illustrations/assets must be original or
appropriately licensed; demo profiles are clearly labelled as synthetic. No competitor assets.
