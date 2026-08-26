# JDL Layout Principles

## Structural model

Every authenticated screen uses: application shell → page context → task content → feedback/overlays. Layout conveys hierarchy and authority; it must not depend on decorative cards around every region.

## Viewport behavior

| Context | Layout behavior |
| --- | --- |
| Mobile 360–767 | single column; off-canvas navigation; sticky page actions only when they do not obscure content |
| Tablet 768–1023 | 8-column grid; collapsible navigation; master/detail may become stacked |
| Laptop 1024–1439 | 12-column grid; persistent compact sidebar; dense forms/tables with controlled overflow |
| Desktop 1440–1919 | expanded sidebar; centered content widths; dashboard up to 4 KPI columns |
| Wide ≥1920 | content remains bounded; additional whitespace or useful secondary context, never stretched text |

## Application shell

- **Sidebar:** appears on the inline start; expanded width 272px, compact width 72px. It collapses before content becomes unusable. Current route, section hierarchy, labels, and accessible names are always available.
- **Header:** 64px desktop, 56px mobile; contains organization/context, global actions, and user menu. It is not a second unrelated navigation system.
- **Content:** page header includes title, breadcrumb where useful, contextual description, status, and primary actions. Primary content begins at a consistent block offset.
- **Navigation state:** route metadata is the future source for label, permission, breadcrumb, icon, and layout. Legacy `activeTab` behavior is not a JDL pattern.

## Page structures

- Forms use one column by default; related short fields may use two columns on ≥768px. Reading order remains logical in RTL and mobile.
- Tables sit in a data-view container with title, result count, search/filter controls, view settings, table/list alternative, pagination, and state feedback.
- Cards represent one coherent object or decision; they are not default wrappers for arbitrary spacing.
- Dashboards use priority bands: context/alerts → KPIs → trends → work queues → secondary insights.
- Details use summary header, key facts, related sections, timeline/audit, and safe action region.
- Dialogs are for short, interruptive decisions. Long creation/editing workflows use pages, drawers, or wizards.

## Radius

| Token | Value | Use |
| --- | --- | --- |
| `radius.none` | 0 | tables/print boundaries where required |
| `radius.sm` | 4px | tags, compact internal elements |
| `radius.md` | 8px | inputs, buttons, menus |
| `radius.lg` | 12px | cards, panels |
| `radius.xl` | 16px | dialogs/drawers |
| `radius.pill` | 999px | badges, segmented controls only |
| `radius.circle` | 50% | avatar/icon geometry |

Nested elements should not have a larger radius than their container. Pill shapes do not imply friendliness for every control.

## Elevation and surfaces

| Level | Shadow | Usage |
| --- | --- | --- |
| 0 | none | canvas, inset regions, tables |
| 1 | `0 1px 2px rgb(15 23 42 / 0.08)` | cards, sticky table header |
| 2 | `0 4px 12px rgb(15 23 42 / 0.12)` | dropdowns, popovers |
| 3 | `0 12px 28px rgb(15 23 42 / 0.16)` | drawers, dialogs |
| 4 | `0 20px 48px rgb(15 23 42 / 0.22)` | exceptional modal/floating surface |

Elevation denotes stacking and interaction, not importance. Borders define static grouping; shadows define raised surfaces. Do not stack elevation merely for visual richness.

## Forms, tables, dialogs, and cards

- Labels remain visible; placeholders are examples, not labels.
- Required state is textual and programmatic; errors appear beside fields and in a summary for long forms.
- Numeric columns align by decimal/end edge; action columns remain visually stable.
- On narrow screens, preserve the primary identifier/status/actions and transform eligible rows into record cards; use horizontal scroll only when column comparison is essential.
- Dialogs have labelled title, optional description, scrollable body, and stable action footer; focus is trapped/restored.
- Destructive actions visually separate from routine actions and state the record affected.

## Print

Print is a governed layout: A4/Letter templates declare margins, Arabic font, header/footer, page number, generation time, organization, sensitivity classification, and table continuation behavior. Navigation, interactive controls, shadows, and nonessential color are removed. Meaning remains legible in grayscale. Screen layout must not be blindly printed.
