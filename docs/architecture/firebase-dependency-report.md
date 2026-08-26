# Firebase Dependency Report

Firebase is pervasive and must not be removed in A2. The client initializes Firebase in `src/firebase.ts` (around lines 1–110): `initializeApp`, `getAuth`, `getFirestore`, `getStorage`. Admin initialization exists in `server/services/firebaseAdmin.ts`, `server/config/env.ts`, `functions/src/index.ts`, and most admin scripts.

## High-signal operations

| Operation | Main locations | Complexity | PostgreSQL replacement |
|---|---|---:|---|
| Auth initialization/claims | `src/firebase.ts`, `src/app/auth/useAuthFlow.ts`, `server/middleware/auth.ts`, `scripts/sync-auth-claims.ts` | High | JWT issuer + refresh tokens + users/roles tables |
| Firestore reads/writes | `src/firebase.ts`, `src/modules/store/useEnterpriseStore.ts`, domain modules, `server/routes/**`, `server/services/**` | Very high | Prisma repositories and transactions |
| Realtime `onSnapshot` | `useAuthFlow.ts`, `useEnterpriseStore.ts` | High | WebSocket/SSE event service backed by Redis/Postgres LISTEN/NOTIFY |
| Storage `uploadBytes/getDownloadURL/deleteObject` | `SyncContext.tsx`, `src/lib/storage/**` | Medium | S3-compatible object storage + signed URLs |
| Admin SDK | `server/**`, `functions/src/index.ts`, `scripts/**` | Very high | Prisma service, JWT admin service, job runner |
| Rules/claims | `firestore.rules`, `storage.rules`, `shared/rbac/**` | Very high | API policy middleware + DB constraints/row-level tenant predicates |

Collections/paths observed include `organizations/{orgId}/beneficiaries`, `aidRequests`, `budgets`, `budgetEstimates`, `staffMembers`, `staffPayments`, `meetings`, `boardMembers`, `boardDecisions`, `documents`, notifications, settings, audit/workflow/financial collections, plus root `users` and `systemConfig/main`. Storage paths are generated in upload helpers for profiles, signatures, meeting minutes, and attachments.

Callable Functions: `functions/src/index.ts` exposes `aiAdminQuery`; generated `functions/lib` is build output. `collectionGroup` is used by client/server query helpers; `runTransaction` protects finance, requests, and admin mutations; `writeBatch` is used for synchronized multi-document updates. Custom Claims exactly match `scripts/sync-auth-claims.ts`: `role`, `organizationId`, `permissions`, `isSuperAdmin`, and `status`. `roleId` is only a source-document fallback when calculating `role`, not a claim. The target design must make the server/JWT the single authority and retain per-user overrides. Offline cache consists of IndexedDB (`OfflineStorage`) plus localStorage coordination, not Firebase persistence configuration. No Firebase Emulator configuration was found. Alternatives: PostgreSQL/Prisma repositories, JWT/RBAC, Redis-backed events or SSE/WebSocket, S3-compatible storage, and a queue-backed job runner. No Firebase deletion or migration was performed.
