# JDL Responsive Guidelines

## Breakpoints

Breakpoints represent layout pressure, not device brands.

| Token | Width | Primary behavior |
| --- | --- | --- |
| `breakpoint.xs` | 0 | single-column mobile |
| `breakpoint.sm` | 480px | wider mobile controls/cards |
| `breakpoint.md` | 768px | tablet, 8-column grid |
| `breakpoint.lg` | 1024px | laptop, persistent compact navigation |
| `breakpoint.xl` | 1440px | desktop, expanded navigation |
| `breakpoint.2xl` | 1920px | bounded wide workspace |

The required verification widths are 360, 390, 768, 1024, 1440, and 1920px, plus portrait/landscape and 200% zoom.

## Adaptation rules

- Content priority determines reflow; do not merely shrink or hide data.
- Typography follows the bounded scale in [typography.md](./typography.md); body/control sizes remain stable.
- Sidebar becomes off-canvas below 1024px and retains focus trap, close action, and route announcement.
- Page actions wrap into a stable action region; the primary action remains discoverable without covering content.
- Forms change from two columns to one at 768px or earlier when label/content pressure requires it.
- Cards use 1/2/3/4-column arrangements at mobile/tablet/laptop/desktop as content permits.
- Charts resize within a minimum readable height and expose a data-table alternative; legends wrap without overlay.

## Tables

Classify each table:

1. **Comparative:** preserve columns and controlled horizontal scroll with sticky identifier/action columns.
2. **Operational:** transform each row to a record card on small screens, retaining identifier, status, priority facts, and actions.
3. **Summary:** collapse secondary columns into expandable details.

Never remove data silently. Result count, filters, sorting, selection, and pagination remain operable by touch and keyboard.

## Dialogs and drawers

Standard dialogs have bounded width on desktop and become near/full-screen sheets on mobile when content is more than a short confirmation. Long forms are not forced into modals. Sticky footers must not cover fields or keyboard focus.

## Touch, zoom, and safe areas

Interactive targets are at least 44×44px with 8px separation where possible. Respect viewport safe-area insets. No essential interaction depends on hover. At 200% zoom, content reflows without two-dimensional scrolling except essential data tables/maps.
