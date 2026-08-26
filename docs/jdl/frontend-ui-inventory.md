# Frontend & UI Inventory

## Architecture map

| Area | Current implementation | Assessment |
| --- | --- | --- |
| Framework | React 18 + TypeScript | Active |
| Routing | React Router 7 location/navigation; pathname becomes `activeTab`; `AppRoutes` conditionally renders screens | Hybrid, non-declarative |
| Shell | `AuthenticatedWorkspace` + `DashboardShell` + `AppSidebar` + `GlobalHeader` | Active, tightly prop-coupled |
| State | Large Zustand `useEnterpriseStore`, screen-local state, SyncContext | Active; monolithic |
| Data | Firestore listeners/writes dominate; small `backendApi` bridge exists | Migration required |
| Authentication | Firebase Auth + Firestore user profile/claims repair | Legacy-active |
| Styling | Tailwind CSS 4 utilities, global CSS overrides, inline styles, local theme maps | Fragmented |
| Theme | Root CSS brand variables plus multiple dashboard/auth/board/admin theme files and global `.dark` overrides | Competing systems |
| Components | 124 TSX files; approximately 123 exported component files | Broad but inconsistent |
| Build | Vite 6, React plugin, Tailwind plugin, PWA, Express bundle; optional Electron/Tauri | Active |
| Assets | `public/branding`, root/public assets, print/PDF assets, generated `dist` | Mixed source/generated boundaries |

## Dependency graph

`main.tsx → App/AppProviders → MainApp/Auth flow → AuthenticatedWorkspace → DashboardShell → AppSidebar/GlobalHeader + AppRoutes → feature screens → Zustand/Firestore helpers`.

Server V2 is not the primary data dependency. The design phase must preserve domain behavior while replacing data/auth adapters separately from visual primitives.

## Quantitative findings

- 124 `.tsx` files.
- 21 `React.lazy` usages.
- 18 TSX files with direct inline style objects.
- 101 source files contain Firebase/Firestore-related references.
- 4 source files reference `backendApi` or `/api/v2`.
- Two competing `DesignSystem.tsx` implementations exist.

## Keep vs rebuild

Keep domain calculations, validation, status mappings, printing/PDF logic, permission intent, and workflow state semantics after tests. Rebuild the application shell contracts, data adapters, form primitives, modal primitives, table primitives, tokens, and responsive patterns.
