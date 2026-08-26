# JDL Iconography

## Style

JDL uses one coherent outlined icon family for product UI, with rounded line joins and a default 2px stroke on a 24px grid. Filled icons are reserved for selected state, status emphasis, or compact visualization when an outlined equivalent is ambiguous. Mixing icon families in one workflow is prohibited without review.

## Sizes

| Token | Canvas | Use |
| --- | --- | --- |
| `icon.xs` | 12px | inline metadata with text ≥12px |
| `icon.sm` | 16px | inputs, table cells, badges |
| `icon.md` | 20px | buttons, navigation, standard actions |
| `icon.lg` | 24px | section headers, empty states |
| `icon.xl` | 32px | large empty/status illustration only |

Icons maintain their view box and optical centering. Icon-only interactive targets remain at least 44×44px.

## Meaning and states

- Pair unfamiliar, financial, destructive, legal, and workflow icons with text.
- Icon-only buttons require a localized accessible name and tooltip where helpful.
- Status icons accompany, never replace, text.
- Disabled icons use semantic disabled color; danger icons use danger only for destructive/error meaning.
- Do not use a logo or decorative icon as a functional control.

## RTL mirroring

Mirror directional icons that express spatial progression: arrows, chevrons, reply/forward, undo/redo where the action follows reading direction, panel collapse, pagination previous/next, and step flow. Do not mirror intrinsic or universal symbols: check, close, search, download/upload, calendar, clock, lock, user, document, currency, play/pause, brand marks. Icons with Arabic glyphs, numbers, or asymmetric real-world objects require explicit metadata and review.

## Accessibility

Decorative icons are hidden from assistive technology. Meaningful standalone icons expose name/description through their control. SVGs use current semantic color, never embed ungoverned fills, and remain visible in Windows high-contrast/forced-colors modes.
