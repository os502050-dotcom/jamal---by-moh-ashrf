# JDL Frontend & UI Inventory — Executive Report

## 1. Executive Summary

The current frontend is a large Arabic-first React application with substantial operational behavior but no unified design language. It is visually and architecturally fragmented, Firebase remains its dominant runtime backend, and Server V2 integration is only partial. The correct next step is not a visual reskin: JDL must first establish tokens, accessible primitives, route metadata, and a Server V2 adapter boundary, then migrate workflows incrementally.

This inventory made no change to any screen, component, route, style, theme, Firebase configuration, or backend file.

## 2. Frontend Architecture

React 18/TypeScript runs through Vite 6 with Tailwind CSS 4, PWA support, an Express production wrapper, and optional Electron/Tauri packaging. Navigation is React Router-based but hybrid: the pathname becomes an `activeTab`, then one large `AppRoutes` component conditionally renders the screen. Authenticated layout flows through `MainApp → AuthenticatedWorkspace → DashboardShell → AppSidebar/GlobalHeader + AppRoutes`.

State is split between a large Zustand enterprise store, SyncContext, screen-local state, and Firebase realtime listeners. Data-source concerns are embedded in components and hooks. See [frontend-ui-inventory.md](./frontend-ui-inventory.md).

## 3. Screen Inventory

Twenty-five principal workspace surfaces were identified, including Auth, Dashboard, beneficiaries/secret cases, Aid Requests, field tasks, operating year, four seasonal programs, budgets, correspondence, Board/Meetings, Administrative Structure, policies, audit, notifications, settings, super-admin, AI assistant, reports, and embedded documents.

Most are visually active but **legacy-active** because they read/write Firebase. Dashboard and Settings are only partially bridged to Server V2. Full classifications are in [screen-catalog.md](./screen-catalog.md).

## 4. Route Inventory

Routes are not a conventional declarative route tree. Canonical paths coexist with admin query-state and legacy redirects. Workspace authorization is mostly applied after deriving `activeTab`; policy-prefixed routes are broadly allowed, and unknown paths do not have a dedicated declarative page definition.

The redesign should introduce centralized route metadata containing path, screen, permission, layout, breadcrumb, lazy loader, and data-source migration status. See [route-inventory.md](./route-inventory.md).

## 5. Component Inventory

The source contains 124 TSX files and roughly 123 exported component files, with 21 lazy imports. High-value domain and print logic exists, but visual primitives are duplicated. Two incompatible `DesignSystem.tsx` files independently define Button/Input/Card. Modals, badges, tables, alerts, cards, tabs, filters, and async feedback are repeatedly implemented inside feature modules.

Preserve domain behavior; consolidate primitives and rebuild their accessibility/responsive contracts. See [component-inventory.md](./component-inventory.md).

## 6. Design Consistency

The application combines root brand variables, hundreds of hardcoded Tailwind colors, arbitrary radii and sizes, local module theme maps, dashboard variants, auth themes, board themes, and global dark overrides using `!important`. Fonts are Noto Sans Arabic/Inter and Amiri, but typography hierarchy is not tokenized. Icon usage is primarily Lucide, yet size, stroke, direction, and button treatment vary.

There is no reliable shared scale for spacing, elevation, radius, motion, control height, focus, state colors, or density. JDL must define these before redesigning screens.

## 7. UX Audit

Key risks are fragmented navigation state, oversized prop/data surfaces, inconsistent search/filter/pagination, modal-heavy workflows, multiple feedback ecosystems, and incomplete empty/error/stale-state conventions. Valuable behaviors to retain include Arabic workflow language, explicit statuses, orphan-request warnings, permission-aware visibility, operating-year context, and approved print workflows.

Detailed findings are in [ux-audit.md](./ux-audit.md).

## 8. Responsive Audit

Responsive utilities and a mobile sidebar exist, but there is no governed behavior matrix. Tables generally fall back to horizontal scrolling; dense budgets, calendars, charts, board panels, admin grids, print previews, and long dialogs are high-risk on tablet/mobile. Testing must cover 360, 390, 768, 1024, 1440 and 1920 widths plus 200% zoom. See [responsive-audit.md](./responsive-audit.md).

## 9. RTL Audit

RTL intent is strong but physical left/right utilities, mixed-direction identifiers, chart layouts, icons, tables, portals, and print output lack one policy. JDL needs logical start/end tokens, bidi isolation, icon-mirroring metadata, number/date rules, and RTL visual regression. See [rtl-audit.md](./rtl-audit.md).

## 10. Accessibility Audit

Native controls and some labels/ARIA exist, but accessibility is inconsistent. Icon-only names, label association, modal focus management, keyboard semantics, focus-visible, contrast, live announcements, chart alternatives, and automated testing need systematic treatment. The target should be WCAG 2.2 AA. See [accessibility-audit.md](./accessibility-audit.md).

## 11. Server Integration Audit

Only four source files reference `backendApi` or `/api/v2`, compared with 101 files containing Firebase/Firestore-related references. Server V2 is feature complete, but the frontend is not integrated end to end. Dashboard and Settings have partial bridges; Auth and the primary business workflows remain Firebase-shaped.

The migration requires a single authenticated API client and module adapters between UI view models and Server V2 DTOs. See [server-integration-audit.md](./server-integration-audit.md).

## 12. Firebase Audit

Firebase is active, not removable dead code. It supplies Auth, profiles, realtime store data, users, beneficiaries, requests, documents, budgets, seasons, board/meetings, notifications, audit, settings, correspondence, signatures, offline sync, and super-admin operations. Vite deliberately emits a Firebase vendor chunk.

Nothing should be deleted until Server V2 parity, data migration, and route-by-route cutover are verified. See [firebase-removal-audit.md](./firebase-removal-audit.md).

## 13. Dashboard Audit

Several dashboard components and theme variants coexist. KPI concepts align broadly with Server V2, but permission, aggregation, empty/error states, formatting, RTL charts, accessibility, and data sources are inconsistent. Super-admin remains directly Firebase-backed. The target is one composable, permission-aware dashboard framework. See [dashboard-ui-audit.md](./dashboard-ui-audit.md).

## 14. Design Debt

P0 debts are Firebase/Server V2 contract mismatch, missing centralized route metadata, duplicate design primitives, and absence of an accessibility gate. P1 debts include monolithic realtime state, hardcoded styles, `!important` dark mode, desktop-biased tables/dialogs, physical RTL utilities, and fragmented feedback. The prioritized register is [design-debt.md](./design-debt.md).

## 15. Recommended Design System Scope

JDL Foundation should include:

1. Brand, semantic color, typography, spacing, sizing, radius, elevation, motion, opacity, z-index and breakpoint tokens.
2. RTL/bidi, Arabic content, number/currency/date, icon direction and density rules.
3. Accessibility contract: WCAG 2.2 AA, focus, keyboard, screen-reader, contrast and reduced motion.
4. Primitives: Button, IconButton, Link, Input, Textarea, Select, Checkbox, Radio, Switch, date/money fields, file field.
5. Feedback: Alert, Toast, InlineError, Skeleton, Spinner, EmptyState, ErrorState, ConfirmDialog.
6. Containers: Card, Panel, Modal/Drawer, Tabs, Menu, Tooltip, Popover.
7. Data: Table, responsive record list, pagination, filters, KPI card, chart shell and accessible fallback.
8. Application patterns: shell, sidebar, header, breadcrumb, page header, action bar, form layout, detail view, workflow stepper, audit timeline.
9. Typed route metadata and permission-aware navigation.
10. Server V2 adapter/query conventions independent of visual components.
11. Screen and component visual/accessibility regression strategy.

## 16. Risks

- A visual rewrite before data-adapter separation would preserve Firebase coupling inside new components.
- Replacing shell, auth, state and visuals simultaneously creates an untestable big-bang migration.
- Deleting legacy aliases/components too early could break operational routes.
- Server V2 DTO/status/permission semantics differ from legacy frontend types.
- Offline/realtime behavior may be assumed by users but not formally specified.
- Print/PDF and Arabic layout can regress independently from screen UI.
- Super-admin, seasons, correspondence and AI contain product behavior beyond the core Server V2 modules and require explicit disposition.

## 17. Final Recommendation

Proceed in five controlled stages:

1. JDL Foundation and governance rules.
2. Accessible React primitives and application shell in isolation.
3. Unified Server V2 API/auth/permission adapters with compatibility view models.
4. Vertical migration of core workflows: Auth → Dashboard → Users → Beneficiaries → Aid Requests → Documents → Board/Meetings → Notifications/Reports/Settings → Administrative Structure.
5. Secondary seasons/budgets/correspondence/super-admin, then verified Firebase retirement.

Do not redesign all screens at once. Each migrated route should prove visual, accessibility, RTL, responsive, permission, API and data parity before the legacy route is retired.

**JDL FRONTEND & UI INVENTORY: COMPLETED**
