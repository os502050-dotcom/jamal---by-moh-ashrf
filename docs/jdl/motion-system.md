# JDL Motion System

## Principles

Motion explains origin, relationship, progress, or completion. It must never slow routine work, distract from records, or be the only feedback channel.

## Tokens

| Token | Duration | Use |
| --- | --- | --- |
| `motion.duration.instant` | 0ms | reduced-motion replacement/state swap |
| `motion.duration.fast` | 100ms | hover, press, focus color |
| `motion.duration.standard` | 180ms | menu, tooltip, small disclosure |
| `motion.duration.emphasized` | 260ms | dialog, drawer, page-region transition |
| `motion.duration.slow` | 400ms | skeleton/content crossfade or complex chart transition |

| Curve | Value | Use |
| --- | --- | --- |
| `motion.easing.standard` | `cubic-bezier(.2, 0, 0, 1)` | most transitions |
| `motion.easing.enter` | `cubic-bezier(0, 0, 0, 1)` | incoming surface |
| `motion.easing.exit` | `cubic-bezier(.3, 0, 1, 1)` | outgoing surface |
| `motion.easing.linear` | `linear` | determinate progress only |

## State behavior

- Hover changes color/elevation at `fast`; it is supplementary because touch and keyboard have no hover.
- Pressed state is immediate and may use a subtle 1px visual compression without moving layout.
- Focus indication appears immediately and does not animate position.
- Disabled controls do not animate and explain the reason when it is not self-evident.
- Validation appears after blur/submit according to form policy; focus moves only to an error summary after failed submission.
- Success feedback confirms the result without celebratory motion for routine operations.

## Loading and progress

- Under ~300ms: avoid spinner flicker.
- 300ms–2s: local spinner or skeleton matching final geometry.
- Longer operations: descriptive status; use determinate progress when measurable.
- Never replace existing data with a full-page loader during background refresh; show stale/refresh state.
- Skeletons use a low-contrast pulse, maximum 1.5 cycles/second, with an accessible loading announcement.
- Progress labels state task and percentage/count when known.

## Overlays and navigation

Dialogs fade the scrim and scale/fade the surface subtly from its logical origin. Drawers enter from inline start/end according to role and RTL layout. Route changes do not use decorative full-page animation; preserve focus and announce the new page title.

## Reduced motion

Honor `prefers-reduced-motion: reduce`. Remove parallax, scale, auto-scroll, chart tweening, shimmer, and nonessential transforms; reduce transitions to instant or ≤100ms opacity changes. Functionality, focus, progress, and feedback remain intact. No animation flashes more than three times per second.
