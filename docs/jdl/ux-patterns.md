# JDL UX Patterns

## Search

Search names its scope, supports clear/reset, preserves query in route state when useful, and distinguishes no results from no data. Debounce remote requests and cancel stale calls. Advanced search does not hide active filters.

## Filters

Filters use validated, shareable state. Show active-filter count and removable chips/summary. “Clear all” is available. Applying filters updates result count and announces it; organization scope is never a client-editable filter unless explicitly authorized by product policy.

## Tables

Tables expose title, count, search/filter/sort, visible columns, density, selection, pagination, loading/empty/error states, and row actions. Headers describe sort state; bulk actions state selection scope. Responsive behavior follows the comparative/operational/summary classification.

## Forms

Use visible labels, grouped sections, field hints, input purpose/autocomplete, safe defaults, and schema-aligned validation. Validate format locally and business truth on the server. Preserve user input on recoverable failure. Long forms warn before abandoning unsaved changes.

## Wizards

Use only for ordered, multi-stage tasks with meaningful checkpoints. Show current step, total/progress, completed steps, validation boundary, save/resume policy, and final review. Back preserves data; completion summarizes created records and next actions.

## Approval workflow

Show record identity, current state, actor capability, evidence, permitted transitions, consequences, required comment, separation-of-duties constraint, and resulting state. Approval/rejection is never a generic save. Confirmation names the action and cannot imply success before server response.

## Timeline and audit

Present newest-first or chronological order explicitly, with actor display, action, timestamp/time zone, state change, safe metadata, and request ID where useful. Audit is immutable/read-only in UI and distinguishes system from human events.

## Notifications

Notifications identify source, event, time, urgency, read state, and destination. Toasts are for transient confirmation, not durable work queues. Critical notifications remain accessible until resolved or acknowledged according to business policy.

## Dashboard

Start with context, data freshness, time range, and permission scope. KPIs show label, value, comparison basis, format/unit, and drill-down when authorized. Alerts and pending work outrank decorative charts. Every visualization supports empty/error/partial/stale states and an accessible data alternative.

## Reports

Reports display title, scope, filters, generation time, data freshness, units, and permission context. Preview before export. Large generation is asynchronous with progress and durable completion feedback. Export does not expose data beyond the current effective permission/scope.

## Settings

Group settings by consequence and ownership. Explain defaults, inheritance, effective value, validation, and whether change is immediate. Sensitive settings require re-authentication or confirmation when product security demands it. Success confirms exactly what changed.

## Feedback and recovery

- Loading says what is loading when delay is meaningful.
- Empty states differentiate first use, filtered no-result, permission-limited, and archived-only data.
- Errors use a plain-language summary, recovery action, and request ID; never expose stack/Prisma/provider detail.
- Success is announced after confirmed persistence.
- Optimistic updates are allowed only when rollback is clear and business risk is low.
