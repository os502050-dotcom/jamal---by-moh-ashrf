# JDL Spacing System

## Base unit

The base unit is **4px**. Tokens express relationships, not arbitrary screen-specific measurements. A 2px half-step exists only for optical alignment and focus/border composition.

| Token | Value | Typical use |
| --- | --- | --- |
| `space.0` | 0 | reset |
| `space.0_5` | 2px | optical adjustment only |
| `space.1` | 4px | icon/text micro-gap |
| `space.2` | 8px | compact internal gap |
| `space.3` | 12px | control groups |
| `space.4` | 16px | default padding/gap |
| `space.5` | 20px | comfortable card gap |
| `space.6` | 24px | card/section padding |
| `space.8` | 32px | section separation |
| `space.10` | 40px | page bands |
| `space.12` | 48px | major separation |
| `space.16` | 64px | large layout separation |
| `space.20` | 80px | exceptional display spacing |
| `space.24` | 96px | maximum editorial spacing |

## Density

JDL supports **comfortable** and **compact** density. Compact changes row/control padding but never reduces touch target below 44×44px, text below its token, focus visibility, or information required for comprehension. Density is a user/workspace preference, never decided independently by a module.

## Containers

| Token | Maximum inline size | Use |
| --- | --- | --- |
| `container.reading` | 720px | policies, help, long-form text |
| `container.form` | 880px | standard forms |
| `container.content` | 1200px | CRUD/details pages |
| `container.dashboard` | 1440px | dashboards/reports |
| `container.fluid` | 100% | dense data workspace |

Page gutters are 16px mobile, 24px tablet, 32px laptop, and 40px desktop/wide. Content is centered unless a full-width data view is explicitly used.

## Grid

- Mobile: 4 columns, 16px gutter, 16px gap.
- Tablet: 8 columns, 24px gutter, 20px gap.
- Laptop/desktop: 12 columns, 32–40px gutter, 24px gap.
- Cards may span only declared columns; nested grids restart within their container.
- Vertical rhythm uses 8px multiples for major structure and 4px for internal alignment.

## Rules

- Use `gap` and logical padding/margin tokens; do not depend on child margins for component layout.
- Forms group label, hint, control, and error with `space.1–2`; fields with `space.4–6`; sections with `space.8–12`.
- Card padding is 16px compact, 24px default, 32px spacious.
- Dialog padding is 20px mobile and 24–32px desktop; action areas remain structurally separate.
- Tables use 12px block × 16px inline cell padding by default, 8px × 12px compact.
- Ad hoc values require a documented exception and may not become precedent.
