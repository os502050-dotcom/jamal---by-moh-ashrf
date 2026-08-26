# Server Integration Audit

## Verdict

Server V2 is feature complete, but the current frontend is not integrated end to end. Only four source files reference `backendApi` or `/api/v2`; 101 source files show Firebase/Firestore-related coupling.

## Current bridge

`src/lib/api/backendApi.ts` provides a typed fetch boundary. Dashboard and Settings have partial embedded Server V2 views. `src/lib/finance/transactions.ts` and selected user/email helpers reference backend APIs, but core store/screens still consume Firestore-shaped records.

## Screen classification

- **Partial Server V2:** Dashboard, Settings, limited finance/user/email helper paths.
- **Firebase active:** Auth, Users, Beneficiaries, Aid Requests, Documents, Board, Meetings, Notifications, Administrative Structure, policies, budgets, seasons, audit, correspondence.
- **Mixed/local:** Reports, AI assistant, printing/export, offline/recovery.
- **Mock/hardcoded:** theme variants, some dashboard/demo/config content and policy constants; must be verified per screen during implementation.

## Required integration architecture

Create one API client with token refresh, error envelope, request ID, cancellation, pagination and DTO mapping. Add per-module query/mutation adapters; do not let components import Firebase or raw API DTOs. Map Server V2 effective permissions to centralized route/action metadata. Replace realtime listeners only where a product requirement exists; polling/invalidation is sufficient elsewhere.
