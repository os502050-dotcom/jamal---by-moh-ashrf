# Component Inventory

## Categories

| Category | Representative components | Reuse assessment |
| --- | --- | --- |
| Layout | `DashboardShell`, `AppSidebar`, `GlobalHeader`, `NavigationControls`, `AccessDeniedPanel` | Preserve navigation intent; rebuild contracts/responsiveness |
| Forms | two `Input` implementations, `UnifiedGovernmentFormEngine`, profile/signature/upload fields, many modal-local inputs | Consolidate into one accessible form system |
| Data | `SmartDataTable`, `VirtualizedList`, KPI/dashboard cards, Reports charts, lists | Preserve data logic; standardize primitives |
| Feedback | `ConfirmModal`, `AlertModal`, loading screens/fallback, ErrorBoundary, toast libraries | Merge and normalize semantics |
| Navigation | sidebar sections, admin tabs, board panels, dropdown/menu logic | Rebuild on declarative route metadata |
| Dialogs | numerous beneficiary/user/staff/board/meeting/print modals | Shared dialog foundation required |
| Print/export | A4 layouts, print headers/signatures, PDF templates | High-value logic to preserve |
| Domain | RequestsList, BeneficiariesList, budget/season/board/meeting panels | Preserve workflow logic behind adapters |

## Confirmed duplication

- `src/components/ui/DesignSystem.tsx` and `src/modules/ui/DesignSystem.tsx` both define Button/Input/Card with incompatible variants, radii, spacing, focus, and label behavior.
- Multiple status badges, cards, modals, alerts, person/avatar rows, report cards, and table patterns are implemented locally.
- Seasonal projects repeat essentially the same screen with configuration props and modal logic.
- Board has old hub concepts and newer split shells simultaneously.

## Reuse rules

Retain logic only when it is data-source independent, typed, and testable. Do not retain current visual classes as canonical tokens. Merge duplicate primitives before screen redesign; do not delete legacy components until their routes and data parity are proven.
