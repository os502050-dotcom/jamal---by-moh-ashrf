# Accessibility Audit

## Existing positives

Some inputs use `htmlFor`, several components use ARIA/roles, buttons are usually native, ErrorBoundary/loading fallbacks exist, and global CSS raises many touch targets to 40px.

## Deficits

- Many icon-only buttons lack an accessible name.
- One DesignSystem Input renders a label without `htmlFor`; the duplicate implementation does better.
- Modal focus trap, initial focus, Escape behavior, focus restoration, and `aria-modal` are inconsistent.
- Clickable cards/divs and custom tabs/menus need keyboard semantics.
- Focus-visible styling is inconsistent and sometimes replaced by generic focus rings.
- Color/status often carries meaning without a second cue.
- Contrast is uncertain across numerous hardcoded light/dark combinations and opacity variants.
- Live announcements for async save, loading, toast, validation, and notification count are inconsistent.
- Charts need text/table alternatives.
- No evidence of systematic screen-reader, keyboard-only, or automated accessibility tests.

Target WCAG 2.2 AA, with documented exceptions only for legacy screens during migration.
