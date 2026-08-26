# Jamal Design Language Foundation

## Status and scope

This document is the canonical entry point for **Jamal Design Language (JDL) Foundation 1.0**. It establishes the institutional design contract for Jamal Al-Khair Platform. It creates no React component, theme provider, CSS, Tailwind configuration, Storybook, page redesign, backend integration, or Firebase change.

## Foundation charter

JDL is enterprise, human, trustworthy, calm, Arabic-first, accessible, data-intensive, and workflow-driven. It exists to make charitable operations clear, dignified, safe, and accountable. WCAG 2.2 AA, RTL, responsive reflow, safe content, and server-authoritative workflow semantics are baseline constraints.

## Reference map

| Foundation | Canonical document |
| --- | --- |
| Philosophy and principles | [design-philosophy.md](./design-philosophy.md) |
| Brand personality, voice, visual direction | [brand-identity.md](./brand-identity.md) |
| Palette, semantic colors, charts, status and domain accents | [color-system.md](./color-system.md) |
| Arabic/Latin type, hierarchy and numerals | [typography.md](./typography.md) |
| Spacing, containers, density and grid | [spacing-system.md](./spacing-system.md) |
| Layout, radius, elevation, shell, forms, tables, print | [layout-principles.md](./layout-principles.md) |
| Duration, easing, loading, states and reduced motion | [motion-system.md](./motion-system.md) |
| Icon style, size, state and mirroring | [iconography.md](./iconography.md) |
| Logical direction, bidi, charts, tables and print | [rtl-guidelines.md](./rtl-guidelines.md) |
| Breakpoints and component adaptation | [responsive-guidelines.md](./responsive-guidelines.md) |
| WCAG, keyboard, ARIA, screen readers and testing | [accessibility-guidelines.md](./accessibility-guidelines.md) |
| Token architecture and complete token categories | [design-tokens.md](./design-tokens.md) |
| Future component boundaries | [component-taxonomy.md](./component-taxonomy.md) |
| Operational interaction patterns | [ux-patterns.md](./ux-patterns.md) |
| Page-level structural contracts | [screen-templates.md](./screen-templates.md) |
| Versioning, contribution, review and migration | [design-governance.md](./design-governance.md) |

## Data visualization foundation

1. Begin with the user question and comparison, not a chart type.
2. KPIs always include label, value, unit/format, time/scope, freshness, and comparison basis.
3. Use lines for ordered trends, bars for comparison, and parts-to-whole only when few stable categories exist. Avoid 3D and decorative gauges.
4. Financial views distinguish incoming, outgoing, committed, and available with semantic labels and sign conventions.
5. Progress states declare numerator, denominator, and meaning; never imply certainty from incomplete data.
6. Heatmaps require labelled scales and a non-color alternative.
7. Trend indicators name direction and comparison period; green/red arrows alone are insufficient.
8. Tables remain the authoritative detailed representation when exact values matter.
9. Every chart handles loading, empty, partial, stale, error, permission-limited, and zero as different states.
10. RTL controls narrative placement, legend, and tooltip, while mathematical axis direction remains intentional.

## Content foundation

- **Buttons:** use a verb plus outcome (`حفظ التغييرات`, `اعتماد الطلب`), not vague `نعم` or `إرسال` when the result matters.
- **Messages:** state what happened, to which object, and the next available action.
- **Validation:** identify the field/problem and how to correct it; do not blame the user.
- **Errors:** plain-language summary, recovery path, and request ID when available; no stack/provider detail.
- **Success:** announce only after confirmed persistence and avoid unnecessary celebration.
- **Notifications:** concise event, source, time, urgency, and destination.
- **Confirmations:** name the action, object, consequence, reversibility, and final action label.
- **Arabic wording:** Modern Standard Arabic, respectful and direct; preserve approved domain/legal terminology in a glossary.
- **Financial wording:** always show currency, scale, sign, period, approval/payment distinction, and whether values are estimated or actual.
- **Legal wording:** never paraphrase binding text without legal approval; distinguish guidance from legal/policy statements.

## Foundational invariants

- Components consume semantic tokens, never raw palette values.
- Product screens consume safe view models, never persistence models.
- Visual permission hiding never replaces backend authorization.
- Status color never carries meaning alone.
- Organization branding cannot override semantic/accessibility contracts.
- Firebase and Server V2 are data concerns outside JDL primitives.
- Direction uses logical properties and explicit bidi isolation.
- Loading, empty, error, stale, forbidden, offline, and partial states are designed, not improvised.
- Print is a governed output mode with independent RTL/accessibility QA.

## Next implementation boundary

The next phase may create the React Design System from these contracts. It should begin with token tooling and accessibility infrastructure, then primitives and feedback/overlay foundations in isolation. Application Shell, Dashboard Redesign, and Workflow Screens remain later phases.

**JDL FOUNDATION: COMPLETED**
