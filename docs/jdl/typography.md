# JDL Typography

## Font families

- **Arabic UI and content:** `Noto Sans Arabic`, with system Arabic sans-serif fallback. It is the canonical operational font.
- **Latin UI and content:** `Inter`, then system sans-serif.
- **Ceremonial Arabic:** `Amiri` may be used only for approved brand/print headings, never controls, tables, or dense dashboards.
- **Monospace:** `IBM Plex Mono`, `Consolas`, monospace for request IDs, code, checksums, and technical logs.

Font loading must use local/subset assets or a governed delivery method with `font-display: swap`. The UI must remain usable with fallback fonts.

## Type scale

| Token | Mobile | Desktop | Weight | Line height | Use |
| --- | --- | --- | --- | --- | --- |
| `display.lg` | 36px | 48px | 700 | 1.20 | rare landing/ceremonial title |
| `display.sm` | 30px | 36px | 700 | 1.25 | major dashboard context |
| `heading.1` | 28px | 32px | 700 | 1.30 | page title |
| `heading.2` | 24px | 28px | 700 | 1.35 | section title |
| `heading.3` | 20px | 22px | 600 | 1.40 | card/panel title |
| `title` | 18px | 18px | 600 | 1.45 | dialog/list title |
| `subtitle` | 16px | 16px | 500 | 1.55 | supporting hierarchy |
| `body.lg` | 17px | 17px | 400 | 1.75 | long Arabic reading |
| `body.md` | 16px | 16px | 400 | 1.65 | default content/control |
| `body.sm` | 14px | 14px | 400 | 1.60 | dense supporting content |
| `label` | 14px | 14px | 600 | 1.50 | form/table label |
| `caption` | 12px | 12px | 500 | 1.50 | metadata only |
| `button` | 14px | 14px | 600 | 1.40 | button text |
| `table` | 14px | 14px | 400 | 1.55 | table cells |
| `kpi` | 28px | 32px | 700 | 1.20 | dashboard measure |
| `financial` | 16px | 16px | 600 | 1.40 | monetary values |

## Numerals and direction

Arabic UI copy uses Arabic language conventions. Data numerals default to Western Arabic digits `0–9` for financial, identifiers, tables, dates, and cross-system consistency unless an organization policy explicitly requires Arabic-Indic digits. Use locale-aware formatting and tabular numerals for comparable columns/KPIs. Currency code or symbol and scale must always be visible. Identifiers, emails, URLs, codes, and Latin numbers use bidi isolation and `dir="ltr"` at the smallest correct span.

## Spacing and casing

Arabic letter spacing remains normal (`0`); never simulate emphasis by tracking. Latin all-caps is not used for user-facing labels. Headings use sentence-style capitalization. Limit weights to 400, 500, 600, and 700. Bold is hierarchy, not a replacement for color or structure.

## Responsive and accessibility rules

- Body/control text never falls below 14px; primary form input text remains at least 16px on mobile.
- Text supports browser zoom to 200% and text spacing overrides without clipping.
- Lines of long-form text target 45–75 characters; dense Arabic panels target a readable 55–80 character equivalent.
- Truncation is never the sole access to critical data; provide wrap, expansion, or accessible full text.
- KPI numbers may scale fluidly between their mobile/desktop endpoints; labels do not shrink to compensate.
- Error, success, warning, and legal copy use the same readable scale as surrounding content.
