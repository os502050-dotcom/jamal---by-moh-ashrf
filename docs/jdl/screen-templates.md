# JDL Screen Templates

Templates define structure and behavior contracts, not pages or React implementations.

## Dashboard template

Context/header → freshness and range controls → critical alerts → KPI grid → primary trends → pending work queues → secondary insights → accessible data alternatives. Permission-limited sections remain coherent rather than leaving blank holes.

## CRUD list template

Page header/primary create action → search and filter bar → active-filter summary → result count/view controls → table or responsive record list → pagination → loading/empty/error states. Bulk actions appear only after selection and state their scope.

## Create/edit form template

Page header and context → validation summary → grouped fields → supporting guidance → sticky/non-sticky action bar according to viewport → save state and unsaved-change protection. Create and edit use distinct titles/outcomes.

## Details template

Identity/title/status/action header → summary facts → domain sections → relationships/documents → workflow history/audit → safe secondary/destructive actions. Sensitive fields follow permission and redaction policy.

## Wizard template

Purpose/context → progress/steps → one focused task region → validation and save/resume → review → explicit completion with identifiers and next actions.

## Report template

Report identity/scope/freshness → filter/range controls → summary KPIs → visualizations plus accessible tables → detailed aggregation → export/print actions → generation metadata and limitations.

## Approval template

Record/evidence summary → current state and history → policy checks → comment/reason → permitted decision actions → consequence confirmation → server result and audit reference. Separation-of-duties conflicts are explicit.

## Settings template

Category navigation → section title/ownership → effective settings → field groups and explanations → save/revert state → change confirmation. Dangerous settings are separated.

## Admin template

Organization/context → admin navigation → permission-aware management area → list/details split or focused page → audit and safety controls. Super-admin context is visually unmistakable and never inferred solely from color.

## Analytics template

Question/title → scope/range/freshness → KPI summary → comparative/trend visualizations → breakdown table → methodology/definition → export. It distinguishes zero, unavailable, delayed, and permission-hidden data.

## Responsive and state contract

Every template defines loading, empty, error, stale, partial-permission, forbidden, and offline behavior; keyboard focus on navigation; RTL order; mobile reflow; print behavior where relevant; and 200% zoom. Templates receive safe view models and actions from adapters, not Firebase or raw Server V2 DTOs.
