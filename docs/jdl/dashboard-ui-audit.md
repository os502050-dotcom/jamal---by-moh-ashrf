# Dashboard UI Audit

## Current surfaces

`AppDashboard`, `ExecutiveDashboardPanel`, `FieldTasksPanel`, and `SuperAdminDashboard` coexist with multiple dashboard themes. KPIs include beneficiary/request/financial/operational/governance/notification concepts; charts use Recharts and cards use local utility combinations.

## Findings

- Multiple dashboard variants dilute information hierarchy and token consistency.
- Permission-aware sections exist, but frontend permission semantics are legacy and must map to Server V2 effective permissions.
- Dashboard/Settings now have partial Server V2 embedded views, while surrounding store data remains Firebase-backed.
- Loading exists via Suspense, but empty/error/stale/partial-permission states need one contract.
- Charts require RTL, responsive, accessible alternatives and consistent date/number/currency formatting.
- Super-admin dashboard directly mutates Firebase organizations and is not Server V2-integrated.
- Broad subscriptions and duplicated derived calculations present performance and consistency risk.

## JDL target

One dashboard shell, role/permission-composed sections, a stable KPI card, alert list, chart container, accessible data alternative, date-range control, skeleton/empty/error states, and Server V2-only data adapters. Visual variants should be token themes rather than separate component behavior.
