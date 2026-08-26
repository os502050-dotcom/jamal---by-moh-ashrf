# JDL Accessibility Guidelines

## Standard and conformance

JDL targets **WCAG 2.2 Level AA** for every new or migrated interface. EN 301 549-aligned procurement needs and platform accessibility APIs should be considered. Legacy exceptions require an owner, documented impact, mitigation, and retirement date.

## Perceivable

- Text contrast ≥4.5:1; large text and meaningful UI graphics ≥3:1.
- Meaning is never conveyed by color, position, icon, or motion alone.
- Text resizes to 200%; spacing overrides and reflow work without loss.
- Images have purposeful alternatives; decorative images are ignored.
- Charts provide descriptive summary, accessible names, series values or table alternative, and non-color differentiation.

## Operable

- Every action is keyboard operable with logical, visible focus.
- Focus indicator is at least 2px, not obscured, and meets WCAG 2.2 focus appearance expectations.
- Skip links and landmarks expose shell structure.
- Dialogs trap focus, set initial focus deliberately, close with Escape when safe, and restore trigger focus.
- Drag or pointer gestures have single-pointer/keyboard alternatives.
- Targets are at least 44×44px; no functionality requires hover.
- Timeouts warn users and allow extension unless security prohibits it.

## Understandable

- Labels remain visible and programmatically associated; instructions precede input.
- Required/optional, format, unit, and validation are explicit.
- Errors identify the problem and recovery; long forms provide a linked error summary.
- Navigation and component behavior are consistent.
- Destructive/financial/approval confirmations state object, effect, reversibility, and final action.

## Robust

- Prefer native elements; custom widgets implement appropriate ARIA patterns and states.
- Page title, headings, landmarks, lists, tables, and relationships are semantic.
- Async loading, saving, success, error, and notification count changes use restrained live regions.
- Status messages do not unexpectedly move focus.
- Test portals and virtualized content with screen readers.

## Color blindness and forced colors

Status uses label plus icon/shape. Chart palettes are tested for common color-vision deficiencies. Components remain identifiable in forced-colors/high-contrast modes; do not disable system colors without an equivalent boundary/focus treatment.

## Motion and media

Honor reduced motion as defined in [motion-system.md](./motion-system.md). No flashing content above safe thresholds. Auto-updating dashboards allow pause or provide stable reading modes when changes can disrupt comprehension.

## Testing gate

Each primitive and migrated template requires: automated axe-style checks, keyboard-only test, focus order/visibility test, zoom/reflow test, contrast verification, accessible-name/role/state assertions, and manual screen-reader smoke tests in Arabic RTL. Target combinations include NVDA + Chrome/Firefox on Windows and VoiceOver + Safari where platform support applies.
