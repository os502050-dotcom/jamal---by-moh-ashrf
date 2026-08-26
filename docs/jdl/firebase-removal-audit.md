# Firebase Removal Audit

## Current status

Firebase is an active frontend runtime dependency, not dead code. Root dependencies include `firebase` and `firebase-admin`; Vite creates a dedicated `vendor-firebase` chunk. `src/firebase.ts` initializes Auth/Firestore and is referenced broadly.

## Active areas

- Authentication, user profile repair, claims and organization context.
- Zustand enterprise store with realtime listeners for users, notifications, messages, documents, budgets, staff, seasons, meetings, policies, board and logs.
- Beneficiary/Aid Request CRUD and linked-resource queries.
- Documents, budgets, seasons, settings/contact, audit, board/meetings, correspondence, signatures, offline sync, tasks/events, and notifications.
- Super-admin organization/user administration.

## Classification

| Class | Examples | Action |
| --- | --- | --- |
| Active runtime | `src/firebase.ts`, store listeners, auth flow, CRUD modals | Replace with Server V2 adapters |
| Legacy backend support | root `server.ts`, functions, firebase-admin/config/rules | Retain until cutover plan |
| Migration tooling | scripts and migration helpers | Archive after verified cutover |
| Documentation/config | firebase JSON/rules/indexes | Retain as migration evidence |
| Generated asset | `vendor-firebase` build chunk | Disappears after dependency removal |

Do not delete Firebase files now. Replacement order: auth/session → organization/user → beneficiaries/aid requests → documents/financial → board/meetings → notifications/settings/reports/dashboard → offline/realtime substitutes → remove packages/config after parity and data migration.
