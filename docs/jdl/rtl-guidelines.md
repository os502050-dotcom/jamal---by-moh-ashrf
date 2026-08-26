# JDL RTL Guidelines

## Default direction

Arabic is the default document language and RTL is applied at the application root. Portals, dialogs, menus, toasts, charts, print documents, and isolated previews inherit or explicitly declare the same direction. English content does not switch the entire page direction.

## Logical layout

- Use inline/block and start/end properties/tokens; physical left/right is allowed only for genuinely physical coordinates.
- Sidebar, leading icons, labels, field adornments, and row actions are positioned by semantic start/end.
- DOM and keyboard order follow reading/task order; CSS reordering must not create a different focus sequence.

## Mixed text and numbers

- Wrap IDs, email, phone, URL, hashes, dates, currency codes, and technical values with bidi isolation.
- Technical values use `dir="ltr"` at the smallest correct scope while labels and surrounding sentences remain RTL.
- Do not insert manual spaces or punctuation to repair bidi display.
- Financial signs, units, and currency use locale-aware formatters; comparative numeric columns remain consistently aligned.

## Icons and navigation

Follow the mirroring matrix in [iconography.md](./iconography.md). Previous/next wording and icons must agree semantically. Breadcrumbs and steppers flow from inline start to end and retain logical DOM order.

## Tables and forms

- Text columns align to inline start; numeric/date/status columns use declared alignment suitable for scanning.
- Column order follows Arabic task priority, not a mechanically reversed English layout.
- Form labels and errors align to start; prefix/suffix adornments follow meaning (currency/unit versus search icon), not hardcoded side.
- Horizontal scrolling begins at the logical start and frozen columns are declared as leading/trailing.

## Charts

Chart title/legend/tooltips are RTL. Time and numeric axes remain mathematically correct and are not blindly mirrored. Axis direction is selected by the data story, documented, and tested. Every chart has a text/table alternative whose order matches the spoken narrative.

## Dialogs and overlays

Close placement, action order, drawer edge, and focus sequence use one JDL convention. Primary action is placed at the logical end of the action group; destructive action is separated and explicitly labelled. Escape behavior is direction-independent.

## Print

Print establishes Arabic font and RTL independently from the screen. Headers, page numbers, tables, signatures, mixed IDs, and continuation rows require visual QA. Use logical print margins, meaningful grayscale contrast, and no mirrored logos/seals.

## QA matrix

Every primitive and template is tested with Arabic-only, English-only, mixed Arabic/English, long Arabic labels, Western digits, Arabic-Indic digits when configured, email/URL, negative currency, and screen reader navigation. RTL and LTR snapshots are required for directional components.
