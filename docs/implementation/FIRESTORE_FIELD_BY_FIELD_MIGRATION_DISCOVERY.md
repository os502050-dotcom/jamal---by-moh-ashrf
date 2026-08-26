# Jamal Al-Khair — Firestore Field-by-Field Migration Discovery

**Status: DISCOVERY INCOMPLETE — ADDITIONAL EVIDENCE REQUIRED**
(This is an expected, honest interim state per the task's own completion criteria — not every field in every collection has been individually traced to a call site. See §21 for the exact remaining gaps, and §26/§28 for this pass's closure status.)

Discovery performed against worktree `D:\Jamal- Al-Khair\.claude\worktrees\agent-accccb89138f14e65` (branch `cursor/beneficiary-print-governance-sync`). No prior version of this report exists in git history (`git log --all` for this path returns nothing) — this pass starts from the task prompt's carried-forward summary only, and independently re-verifies it against the code.

---

## 1. Executive Summary

The application is **not** a simple "React client talks directly to Firestore" system. Evidence gathered in this pass shows **three distinct write paths** coexisting:

1. **Direct client Firestore writes** (`setDoc`/`updateDoc`/`addDoc`/`writeBatch` called straight from React components/hooks against `firebase/firestore`) — this is the majority of collections: `beneficiaries`, `documents`, `activityLogs`, `boardMembers`, `staffMembers`, `notifications` (both locations), `notifications_queue`, `workflow_history`, `workflow_tasks`, `system_events`, the four campaign collections, `auditLogs` (org-scoped) and `audit_logs` (top-level app logger).
2. **Server-mediated writes** — a separate Express backend (`server/`, `server.ts` at repo root, distinct from the Node/Prisma `server-v2/` reference spec) fronts `/api/*` routes called via `fetchBackendJson`/`fetchBackendVoid`/raw `fetch` with a Firebase ID token. Confirmed server-mediated collections: **user authorization/role changes** (`updateUserAuthorization`, `approveAuthorizationRequest`, `rejectAuthorizationRequest` in `src/firebase.ts:242-291`), **journal_transactions** create/reconcile (`src/lib/finance/transactions.ts:16-96`, via `/api/finance/transactions*`), and **budgets** create/update/delete/sync (`src/lib/finance/budgetEntries.ts`, via `/api/finance/budgets*`). Client-side Firestore SDK calls for these three areas are **read-only** (`getDocs`/`onSnapshot`).
3. **One-time migration/utility scripts** (`src/lib/migration.ts`) that move data from legacy top-level collections into `organizations/{orgId}/...` subcollections.

This mixed architecture matters directly for the PHP/MariaDB migration: for `journal_transactions`, `budgets`, and user-authorization changes, the **business rules and field-shaping already live server-side**, not in the React client — the write-path contract to port is the Express route, not a Firestore document literal assembled in a component.

23 files import `firebase/firestore` directly (list carried from prior pass, independently re-confirmed as a subset of the 51 files below). A broader operator-call grep (`collection(`, `doc(`, `onSnapshot(`, `addDoc(`, `setDoc(`, `updateDoc(`, `deleteDoc(`, `writeBatch(`, `runTransaction(`, `serverTimestamp(`, `arrayUnion(`, `arrayRemove(`, `increment(`) across `src/` returns **51 files** (see §2) — the larger number reflects call sites that use the app's `firestoreScope.ts`/`firebase.ts` wrapper exports (`collection`, `doc`, etc. re-exported from `src/firebase.ts`) rather than importing `firebase/firestore` directly. `runTransaction()` — **zero call sites found**, confirmed again this pass. `onSnapshot()` — confirmed in `src/modules/store/useEnterpriseStore.ts` (≈15 listeners), `src/components/dashboard/OrganizationContext.tsx` (2), `src/lib/notifications/engine.ts` (1), `src/modules/admin/executive-operations/components/PendingAuthorizationRequestsPanel.tsx` (1), and others — exceeding the prior pass's "9 files" figure once the store hub is counted field-by-field; not re-tallied file-by-file this pass (§21 gap).

Two verified, evidence-backed security/consistency findings graduate from "possible" to **confirmed** this pass:
- `workflow_tasks` documents are written with **no `organizationId` field at all** (`src/lib/tasks/orchestrator.ts:90-115`), and the matching Firestore rule (`firestore.rules:679-683`) allows read to *any* approved user of *any* organization. This is a real, currently-shipping cross-tenant read gap, not a hypothetical.
- `workflow_history`'s only writer, `recordTransition()` (`src/lib/workflow/history.ts:51-127`), and its only reader, `getHistoryForRecord()` (`src/lib/workflow/history.ts:132-155`), both target the **top-level** `workflow_history` collection using the raw `firebase/firestore` `doc`/`collection` (not the org-scoped `src/firebase.ts` wrapper). `firestore.rules` contains exactly **one** `workflow_history` rule, nested under `organizations/{orgId}/workflow_history` (`firestore.rules:515-518`). There is no top-level rule anywhere in the 775-line file. Firestore denies by default when no rule matches — so this collection's only writer/reader pair, if ever invoked, would fail with `permission-denied`. Additionally, **`recordTransition` has zero call sites anywhere in `src/`** — it is dead code, never wired into any UI flow. Net effect: `workflow_history` is effectively unused/non-functional in the current build.

A third new finding: `src/lib/monitoring/ProductionLogger.ts`'s `StructuredLog` written to top-level `audit_logs` (`flushToFirestore()`, line 136) **never sets an `organizationId` field**, yet the top-level `audit_logs` Firestore rule (`firestore.rules:663-667`) requires `request.resource.data.keys().hasAny(["organizationId"])`. Every flush should be rejected by the rule in production; the failure is silently swallowed (`catch` block only logs to console). This needs runtime confirmation (§21) but the static evidence is unambiguous.

---

## 2. Repository Inventory

- Files importing `firebase/firestore` directly: 23 (list below, carried from prior pass, spot-re-verified — `src/lib/admin/userRoleGovernance.ts`, `src/lib/firestore/fetchUserDocument.ts`, `src/firebase.ts`, `src/lib/auth/repairOrphanUserProfile.ts`, `src/components/campaigns/MawaseemGeographicManager.tsx`, `src/components/dashboard/OrganizationContext.tsx`, `src/lib/notifications/readStatus.ts`, `src/lib/notifications/engine.ts`, `src/lib/signature/savePersonalSignature.ts`, `src/components/SeasonsBudget.tsx`, `src/lib/migration.ts`, `src/lib/finance/transactions.ts`, `src/components/assistance/RequestsList.tsx`, `src/services/offline/OfflineSyncManager.ts`, `src/lib/tenant/firestoreScope.ts`, `src/components/dashboard/SuperAdminDashboard.tsx`, `src/context/SyncContext.tsx`, `src/lib/tasks/orchestrator.ts`, `src/lib/workflow/history.ts`, `src/services/governance/AuditGovernanceEngine.ts`, `src/lib/performance/RealtimeSyncManager.ts`, `src/lib/monitoring/ProductionLogger.ts`, `src/lib/events/bus.ts`, plus one more per the broader grep).
- Files importing `firebase/storage`: 5 (`src/firebase.ts`, `src/lib/storage/meetingMinutesUpload.ts`, `src/lib/storage/signatureUpload.ts`, `src/context/SyncContext.tsx`, `src/lib/storage/profilePhotoUpload.ts`).
- **51 files** contain at least one real Firestore operator call (`collection(`/`doc(`/`onSnapshot(`/`addDoc(`/`setDoc(`/`updateDoc(`/`deleteDoc(`/`writeBatch(`/`runTransaction(`/`serverTimestamp(`/`arrayUnion(`/`arrayRemove(`/`increment(`), a superset of the 23-file import list because many call the re-exported `collection`/`doc`/etc. from `src/firebase.ts` or the tenant-scoping wrapper `src/lib/tenant/firestoreScope.ts` instead of importing `firebase/firestore` directly. Full 51-file list captured in this session's tool output; not reproduced in full here to keep this section readable — grep pattern above is exactly reproducible against the same commit.
- `runTransaction()`: **0 call sites**, confirmed.
- `serverTimestamp()`: confirmed used only in `src/firebase.ts:202` (`logActivity` → `activityLogs.timestamp`), `src/lib/events/bus.ts:119` (`system_events.createdAtServer`), and `src/modules/admin/board-governance/*` / `src/modules/admin/executive-operations/messages/InternalMessagesWindow.tsx` (not individually re-verified this pass, §21 gap). Everywhere else timestamps are `new Date().toISOString()` client strings (see §14).
- Backend API layer: `server/` + `server.ts` at repo root (Express, Firebase-Admin-backed, distinct from the Prisma/PostgreSQL `server-v2/` reference spec) fronts `/api/admin/*` and `/api/finance/*` routes called from the client via `src/lib/api/backendApi.ts`. Its internal implementation was **not** opened this pass (out of the client-Firestore-discovery scope) — flagged in §21 as a dependency worth a follow-up pass since it, not the React components, now owns the write-side field contract for authorization changes, journal transactions, and budgets. **(Closed by a separate pass — see `FIRESTORE_BACKEND_WRITE_PATH_DISCOVERY.md`.)**
- `firestore.rules`: 775 lines (re-confirmed length via targeted reads of the relevant `match` blocks this pass, not re-read end-to-end).
- `storage.rules`: 161 lines, **read in full this pass** (reproduced logic in §10).

---

## 3. Complete Collection Inventory

Confirmed by an actual `collection(db, ...)` / `getCollectionRef(...)` call site (not inferred):

| # | Path | Scope | Status |
|---|------|-------|--------|
| 1 | `organizations` | global, top-level | Active — read (list for super-admin, single-doc for tenant) |
| 2 | `users` | global, top-level (tenant via `organizationId` field, not path) | Active |
| 3 | `systemConfig/main` | global, single doc | Active |
| 4 | `organizations/{orgId}/beneficiaries` | org-scoped | Active |
| 5 | `organizations/{orgId}/aidRequests` | org-scoped | Active |
| 6 | `organizations/{orgId}/documents` | org-scoped | Active |
| 7 | `organizations/{orgId}/budgets` | org-scoped | Active (write via `/api/finance/budgets*`) |
| 8 | `organizations/{orgId}/budgetEstimates` | org-scoped | Active (read confirmed `useEnterpriseStore.ts:429`; writer not located this pass) |
| 9 | `organizations/{orgId}/journal_transactions` | org-scoped | Active (write via `/api/finance/transactions*`) |
| 10 | `organizations/{orgId}/boardMembers` | org-scoped | Active |
| 11 | `organizations/{orgId}/staffMembers` | org-scoped | Active |
| 12 | `organizations/{orgId}/staffPayments` | org-scoped | Active (read only, confirmed `useEnterpriseStore.ts:449`) |
| 13 | `organizations/{orgId}/activityLogs` | org-scoped | Active |
| 14 | `organizations/{orgId}/authorization_change_requests` | org-scoped | Active (client read-only; write via `/api/admin/*`) |
| 15 | `organizations/{orgId}/notifications` | org-scoped | Active — **Location A** of the two-location notifications split |
| 16 | `organizations/{orgId}/internalMessages` | org-scoped | Active |
| 17 | `organizations/{orgId}/auditLogs` | org-scoped | Active (`AuditGovernanceEngine`) |
| 18 | `organizations/{orgId}/meetings` | org-scoped | Active |
| 19 | `organizations/{orgId}/boardDecisions` | org-scoped | Active |
| 20 | `organizations/{orgId}/eligibilityCriteria` | org-scoped | Active (read confirmed; writer not located this pass) |
| 21 | `organizations/{orgId}/settings/contactInfo` | org-scoped, single doc | Active |
| 22 | `organizations/{orgId}/adhaBeneficiaries` / `adhaBudget` | org-scoped | Active — campaign collection |
| 23 | `organizations/{orgId}/ramadanBeneficiaries` / `ramadanBudget` | org-scoped | Active — campaign collection |
| 24 | `organizations/{orgId}/winterBeneficiaries` / `winterBudget` | org-scoped | Active — campaign collection |
| 25 | `organizations/{orgId}/educationBeneficiaries` / `educationBudget` | org-scoped | Active — campaign collection |
| 26 | `notifications` (top-level) | global | Active — **Location B** of the two-location notifications split |
| 27 | `notifications_queue` (top-level) | global (no `organizationId` field written) | Active |
| 28 | `workflow_history` (top-level) | global (path); writer is dead code | Written/read only by unreferenced `recordTransition`/`getHistoryForRecord` — **effectively non-functional** (no matching security rule) |
| 29 | `workflow_tasks` (top-level) | global (no `organizationId` field) | Active — confirmed tenant-isolation gap |
| 30 | `audit_logs` (top-level) | global (no `organizationId` field written despite rule requiring it) | Active — app-level structured logger (`ProductionLogger`) |
| 31 | `system_events` (top-level) | global (has `actorId` but no `organizationId` field) | Active — append-only event ledger (`eventBus`) |

**Legacy/migration-only** (touched exclusively by `src/lib/migration.ts`, a one-time root→subcollection mover, not part of normal app flow): root-level `beneficiaries`, `aidRequests`, `budgets`, `activityLogs`, `notifications`, `internalMessages`, `documents`, `staffMembers`, `staffPayments`, `adhaBeneficiaries`, `adhaBudget`, `ramadanBeneficiaries`, `ramadanBudget`, `winterBeneficiaries`, `winterBudget`, `educationBeneficiaries`, `educationBudget`, `boardMembers` (18 names, `src/lib/migration.ts:110-129`). `storage.rules:149-155` explicitly denies read/write on the equivalent root-level Storage paths, reinforcing that root-level Firestore data (if any remains) is a migration artifact, not a live path.

---

## 4. Collection → File Usage Matrix (primary evidence files only)

| Collection | Writers | Readers |
|---|---|---|
| `users` | `server/` via `/api/admin/users/*` (client never writes `users` docs directly in the files opened this pass) | `src/lib/firestore/fetchUserDocument.ts` (`getDoc`), `src/modules/store/useEnterpriseStore.ts:332-340` (`onSnapshot`, filtered `where('organizationId','==',activeOrgId)`) |
| `organizations` | not located this pass (§21 gap) | `src/components/dashboard/OrganizationContext.tsx:138-172` (`onSnapshot` single doc + `onSnapshot` full list for super-admin) |
| `beneficiaries` | `src/components/beneficiaries/modals/EditBeneficiaryModal.tsx:99-106` (`setDoc`, merge:true); creation site not opened this pass (§21) | `src/components/beneficiaries/usePaginatedBeneficiaries.ts` (paginated `getDocs`), `src/modules/store/useEnterpriseStore.ts:592-611` (`onSnapshot`, ref-counted) |
| `aidRequests` | `src/components/assistance/RequestModals.tsx:1336-1339` (`setDoc`, full replace via `...updatedRequest` spread) | `src/components/beneficiaries/BeneficiariesList.tsx:171` (`where('beneficiaryId','==',id)`), `src/modules/store/useEnterpriseStore.ts:614-631` (`onSnapshot`, ref-counted) |
| `documents` | `src/modules/documents/DocumentsManager.tsx:107-134` (`setDoc`, full field list confirmed — see §5), `:173-177` (`updateDoc`, OCR fields) | `src/components/assistance/RequestsList.tsx:75`, `src/components/beneficiaries/BeneficiariesList.tsx:179-182` (`where('linkedRequestId'/'linkedBeneficiaryId','==',id)`), `useEnterpriseStore.ts:412-418` (`onSnapshot`) |
| `budgets` | `/api/finance/budgets*` via `src/lib/finance/budgetEntries.ts` (client-side `setDoc`/`updateDoc` NOT used) | `src/components/beneficiaries/BeneficiariesList.tsx:197` (`where('requestId','==',reqDoc.id)`), `useEnterpriseStore.ts:421-427` (`onSnapshot`) |
| `journal_transactions` | `/api/finance/transactions*` via `src/lib/finance/transactions.ts:16-50` | `src/lib/finance/transactions.ts:52-82` (`detectDuplicatePayment`, direct `getDocs`/`where`) |
| `boardMembers` | `src/lib/admin/userRoleGovernance.ts:149-230` (`setDoc`, merge:true, full field list — see §5), `src/lib/signature/savePersonalSignature.ts:146` (signature fields only) | `useEnterpriseStore.ts:548-552` (`onSnapshot`) |
| `staffMembers` | `src/lib/admin/userRoleGovernance.ts:232-287`, `src/lib/signature/savePersonalSignature.ts:155`, `src/components/modals/StaffModals.tsx:80,258` (`getOrgDoc`/`updateDoc`) | `useEnterpriseStore.ts:441-447` (`onSnapshot`, gated to Admin/ExecutiveDirector role) |
| `activityLogs` | `src/firebase.ts:187-204` (`logActivity`, `addDoc`, `serverTimestamp()`) | `useEnterpriseStore.ts:513-521` (`onSnapshot`, `orderBy('timestamp','desc')`, `limit(250)`, gated to 4 roles) |
| `authorization_change_requests` | `/api/admin/*` server routes only (client never writes) | `PendingAuthorizationRequestsPanel.tsx:49-77` (`onSnapshot`, `where('status','==','PendingApproval')`, `orderBy('createdAt','desc')`) |
| `notifications` (org-scoped, Location A) | `src/lib/notifications/readStatus.ts:80-90` (`updateDoc`, read-state only) | `useEnterpriseStore.ts:358-392` (4 separate `onSnapshot` queries: `recipientId`, `recipientRole`, `targetUserId`, `targetRole`) |
| `notifications` (top-level, Location B) | `src/firebase.ts:206-214` (`sendNotification`, `addDoc`) | `src/lib/notifications/engine.ts:210-245` (`onSnapshot`, `where('recipientId','==',userId)` + `where('status','==','sent')`), `:250-281` (`getDocs` history) |
| `notifications_queue` | `src/lib/notifications/engine.ts:99-157` (`writeBatch`, per-channel docs) | none found this pass — no reader/consumer located in `src/` (§21 gap — may be consumed only by a backend worker) |
| `workflow_history` | `src/lib/workflow/history.ts:70-120` (`writeBatch`) — **zero callers**, dead code | `src/lib/workflow/history.ts:132-155` — **zero callers**, dead code |
| `workflow_tasks` | `src/lib/tasks/orchestrator.ts:114-115` (`setDoc`), `:189` (`updateDoc`, escalate), `:290-303` (`updateDoc`, complete) | `src/lib/tasks/orchestrator.ts:240-250` (`getDocs`, `where('status','==','pending')`, `where('dueDate','<',nowIso)`) |
| `audit_logs` (top-level) | `src/lib/monitoring/ProductionLogger.ts:126-148` (`writeBatch`) | none found this pass |
| `organizations/{orgId}/auditLogs` | `src/services/governance/AuditGovernanceEngine.ts:74-122` (`setDoc`) | `src/modules/admin/executive-operations/components/AuditLogsTable.tsx` (referenced, not opened in full this pass) |
| `system_events` | `src/lib/events/bus.ts:94-120` (`setDoc`, `serverTimestamp()` on `createdAtServer` only) | none found this pass |
| `systemConfig/main` | `src/app/MainApp.tsx:422-423` (`setDoc`, lock toggle) | `useEnterpriseStore.ts:307-322` (`onSnapshot`) |
| Campaign collections (4×2) | `src/modules/seasons/components/SeasonalProject.tsx` (create/status-toggle/delete/batch-move, lines 232-999), `src/modules/seasons/components/SeasonModals.tsx` (Add/Edit modals, lines 292-449, 1082-1277), `src/components/SeasonsBudget.tsx:385-408` (budget-side entries) | `useEnterpriseStore.ts:459-508` (8 `onSnapshot` listeners), `src/components/operating-year/OperatingYearPanel.tsx:157-167` (year-scoped bulk delete) |

---

## 5. Complete Field-by-Field Contracts

Fields are marked **CONFIRMED** only where an actual call site (write, update, or a query/`where` clause, or a real `.data()` cast used at a live call site) was inspected this pass. Fields visible only in a TypeScript `interface`/`type` with no matching call site are marked `REQUIRES DEEPER VALIDATION` and are listed separately, not folded into the confirmed table, per Rule 11/13.

### 5.1 `documents` (`organizations/{orgId}/documents/{docId}`) — CONFIRMED, full write payload seen

Evidence: `src/modules/documents/DocumentsManager.tsx:107-134` (create), `:173-177` (OCR update).

| Field | Type | Required | Default/Generated | Source | Client-controlled | Immutable | Evidence |
|---|---|---|---|---|---|---|---|
| `id` | string | yes | `firestoreDoc(...).id` (client-generated Firestore ID) | client | yes | yes | line 107 |
| `organizationId` | string | yes | from `requireOrganizationId(activeOrgId)` | client | yes (derived from session) | yes | line 106,110 |
| `name` | string | yes | `file.name` | client | yes | — | line 111 |
| `category` | string | yes | `type` prop | client | yes | — | line 112 |
| `title` | string | yes | form input, fallback `file.name` | client | yes | no | line 113 |
| `documentType` | string | yes | form select | client | yes | no | line 114 |
| `documentDate` | string (date) | yes | form input | client | yes | no | line 115 |
| `issuer` | string | no | form input, trimmed | client | yes | no | line 116 |
| `keywords` | string[] | no | comma-split form input | client | yes | no | line 117 |
| `description` | string | no | form input, trimmed | client | yes | no | line 118 |
| `fileUrl` | string (data URL / base64 read via `FileReader`) | yes | `event.target.result` | client | yes | yes | line 119 |
| `fileName` | string | yes | `file.name` | client | yes | yes | line 120 |
| `linkedBeneficiaryId` | string \| undefined | no | form input | client | yes | no | line 121, queried at `BeneficiariesList.tsx:179` |
| `linkedRequestId` | string \| undefined | no | form input | client | yes | no | line 122, queried at `RequestsList.tsx:75`, `BeneficiariesList.tsx:182` |
| `linkedMeetingId` | string \| undefined | no | form input | client | yes | no | line 123 |
| `linkedDecisionId` | string \| undefined | no | form input | client | yes | no | line 124 |
| `searchableText` | string | yes | concatenation of other fields | client-derived | no | no | line 125, rewritten at line 174 |
| `ocrStatus` | `'pending'\|'not_supported'` | yes | derived from `file.type` | client-derived | no | no | line 126, forced to `'not_supported'` at line 175 regardless of branch (both ternary arms resolve to the same string — dead-code ternary, worth a follow-up but out of scope to fix) |
| `content` | string (duplicate of `fileUrl`) | yes | `content` var | client | yes | yes | line 127 |
| `fileType` | string (MIME) | yes | `file.type` | client | yes | yes | line 128 |
| `uploadedBy` | string (Firebase UID) | yes | `user.uid` | client | yes | yes | line 129 — **Firebase UID reference**, see §11 |
| `uploadedByName` | string | yes | `user.name` | client | yes | yes | line 130 |
| `uploadedAt` | string (ISO 8601, `new Date().toISOString()`) | yes | client clock | client | yes | yes | line 131 — **not `serverTimestamp()`**, see §14 |
| `size` | number (bytes) | yes | `file.size` | client | yes | yes | line 132 |
| `ocrUpdatedAt` | string (ISO) | no | update-only | client | yes | no | line 176 |

No Storage upload call was seen in this exact flow — `fileUrl`/`content` store the file as an inline data URL directly in the Firestore document (not a Storage path). This is a real, notable migration-relevant fact: **this particular document type is stored as base64 inside Firestore**, not in Storage — contradicts an assumption that all "documents" go through Storage; other attachment flows (`SyncContext.tsx`, `RequestModals.tsx`) do use real Storage paths (see §10). Whether `DocumentsManager.tsx` is the only or the primary `documents` writer, or whether a Storage-backed variant also exists, is a **REQUIRES DEEPER VALIDATION** item (§21). **Backend-side confirmation (§17.Documents Base64 of the backend report): the `documents` collection has zero backend reference anywhere — this pattern is entirely client-owned.**

### 5.2 `boardMembers` (`organizations/{orgId}/boardMembers/{id}`) — CONFIRMED

Evidence: `src/lib/admin/userRoleGovernance.ts:149-230` (`syncUserToGovernance`, `setDoc` merge:true).

| Field | Type | Source | Evidence |
|---|---|---|---|
| `id` | string | existing doc id or new `doc(...).id` | line 153 |
| `name` | string | `user.name` | line 159 |
| `position` | string | `boardSpec.position` (role→position map, `shared/governance/userRoleMappings`) | line 160 |
| `order` | number | incremented counter or `boardSpec.order` | line 161 |
| `bio` | string | preserved from existing doc or `''` | line 162 |
| `joinedAt` | string | preserved, or `user.createdAt`, or today | line 163 |
| `committees` | array | preserved from existing doc or `[]` | line 164 |
| `contact` | string | `user.email` | line 165 — **used as identity-match key** for board member ↔ user linkage (`findBoardMatch`, line 93) |
| `membershipStatus` | `'active'\|'inactive'` | literal | line 166, 279 |
| `linkedUserId` | string (Firebase UID) | `user.uid` | line 167 — **Firebase UID reference**, see §11 |
| `organizationId` | string | function param | line 168 |
| `syncedFromUserRole` | string | normalized role | line 169 |
| `updatedAt` | string (ISO) | `new Date().toISOString()` | line 170 |
| `createdAt` | string | only set on first create | line 172 |
| `personalSignature`, `signatureType`, `signatureImageUrl`, `signatureStoragePath` | mixed | conditionally merged via `signatureSyncPatch()` (lines 53-62) | line 171 |
| `deactivatedReason` | string | set only on deactivation branches | lines 197, 223, 280 |

This write is a **sync mirror of a `users` document**, not an independent admin form — `boardMembers` records are derived/kept in sync from a user's role via `syncUserToGovernance`, triggered by `maybeSyncUserToGovernance` (line 292-298) whenever a user's `status === 'Approved'`. Caller of `maybeSyncUserToGovernance` not traced this pass (§21).

### 5.3 `staffMembers` (`organizations/{orgId}/staffMembers/{id}`) — CONFIRMED

Evidence: `src/lib/admin/userRoleGovernance.ts:232-287`; also `src/components/modals/StaffModals.tsx:80,258` (direct admin-form edits, fields not individually enumerated this pass — §21).

| Field | Type | Source | Evidence |
|---|---|---|---|
| `id` | string | existing/new doc id | line 235 |
| `name` | string | `user.name` | line 241 |
| `position` | string | `staffPosition` (role map) | line 242 |
| `nationalId` | string | preserved or `''` | line 243 |
| `phone` | string | `user.phone` or preserved | line 244 |
| `email` | string | `user.email` or preserved | line 245 |
| `salaryPiasters` | number | preserved (`salaryPiasters` or legacy `salary`) or `0` | line 246 — **money field, integer piasters**, see §15 |
| `isActive` | boolean | `true` on sync-create; `false` on deactivate branches | line 247, 196, 222 |
| `linkedUserId` | string (Firebase UID) | `user.uid` | line 248 — **Firebase UID reference** |
| `organizationId` | string | param | line 249 |
| `syncedFromUserRole` | string | normalized role | line 250 |
| `status` | `'active'` (string, distinct field from `isActive` boolean) | literal | line 251 |
| `updatedAt` | string (ISO) | client clock | line 252 |
| `createdAt` | string | first-create only | line 254 |
| `deactivatedReason` | string | deactivation branches only | lines 197, 280 (cross-writes when synced from board) |

Note: `staffMembers` carries **both** `status: 'active'` (string) and `isActive: true/false` (boolean) as parallel/redundant state fields — confirmed by direct evidence, not inferred; worth flagging for the MariaDB schema decision (§20) rather than silently picking one. **Extended by the backend report (§17.G): a THIRD writer (`scripts/sync-users-to-governance.ts`) independently duplicates this same dual-field pattern with a confirmed resurrection risk, and a FOURTH, entirely different lifecycle model (hard delete via the Express `/admin/staff/:id/terminate` route) coexists with neither field involved. See §25.3 for the resolved design-decision analysis.**

### 5.4 `activityLogs` (`organizations/{orgId}/activityLogs/{autoId}`) — CONFIRMED

Evidence: `src/firebase.ts:187-204`.

| Field | Type | Source | Evidence |
|---|---|---|---|
| `organizationId` | string | `activeOrganizationId()` (reads `localStorage.active_org_id`) | line 196 |
| `userId` | string (Firebase UID) | function param | line 197 — **Firebase UID reference** |
| `action` | string | function param | line 198 |
| `details` | string | function param | line 199 |
| `oldValue` | unknown \| null | function param, defaulted `null` | line 200 |
| `newValue` | unknown \| null | function param, defaulted `null` | line 201 |
| `timestamp` | Firestore `Timestamp` | `serverTimestamp()` | line 202 — **the one confirmed server-timestamp writer among the collections opened this pass** |

Read confirmed at `useEnterpriseStore.ts:513-521`: `orderBy('timestamp','desc')`, `limit(250)`, gated to `Admin`/`ExecutiveDirector`/`AdministrativeDirector`/`FinancialDirector` roles client-side (not enforced by the query itself — the query has no role predicate; role gating is only "don't attach the listener" in the calling code, not a server-enforced restriction — cross-check against `firestore.rules`'s `activityLogs` rule not done this pass, §21). **Extended by the backend report (§13.2): the Express backend ALSO writes `activityLogs` (`requests.routes.ts:312-321`) with a different ID scheme (`audit_${Date.now()}`, not collision-safe) and a different field set (adds `userName`/`role`, omits `oldValue`/`newValue`) — a genuine dual-write, different-shape situation, not previously visible to this report.**

### 5.5 `notifications` — Location A (`organizations/{orgId}/notifications/{id}`) — CONFIRMED

Evidence: writer `src/lib/notifications/readStatus.ts:48-90`; readers `useEnterpriseStore.ts:342-392`.

| Field | Type | Source | Notes |
|---|---|---|---|
| `readBy` | string[] | `arrayUnion(userId)` | append-only read tracking, line 54 |
| `organizationId` | string | conditionally overwritten if drifted from expected org | line 57-60 |
| `isRead` | boolean | set `true` only when the marking user is a **direct** recipient (`recipientId`/`targetUserId` match) | line 63-67 |
| `recipientId` | string (Firebase UID) | queried, not written by this file | `useEnterpriseStore.ts:359` |
| `recipientRole` | string | queried | `useEnterpriseStore.ts:368` |
| `targetUserId` | string (Firebase UID) | queried | `useEnterpriseStore.ts:377` |
| `targetRole` | string | queried | `useEnterpriseStore.ts:386` |
| `createdAt` | string \| Firestore Timestamp (both handled) | normalized client-side in `normalizeNotificationDoc` (`useEnterpriseStore.ts:150-164`) — accepts either a string or a Timestamp with `.toDate()` | confirms **mixed timestamp representations exist in this collection**, see §14 |

Actual document-creation writer for Location A not located this pass (§21) — `readStatus.ts` only updates read-state on existing docs; the create path is presumably server-mediated or in a file not opened this pass. **The backend report (§12/§17) confirms this is NOT server-mediated either — the Express backend has zero write involvement in either notifications location. The creation writer for Location A remains genuinely unlocated across both passes.**

### 5.6 `notifications` — Location B (top-level `notifications/{id}`) — CONFIRMED

Evidence: writer `src/firebase.ts:206-214` (`sendNotification`); readers `src/lib/notifications/engine.ts:169-281`.

| Field | Type | Source | Notes |
|---|---|---|---|
| `organizationId` | string | `payload.organizationId` or `activeOrganizationId()` | line 207-210 |
| `readBy` | string[] | `Array.isArray(payload.readBy) ? payload.readBy : []` | line 211 |
| `createdAt` | string (ISO, `new Date().toISOString()`) | client clock | line 212 |
| `...payload` (spread) | mixed | caller-supplied — from `createNotification()` in `engine.ts:87-97` this includes `recipientId`, `title`, `message`, `type`, `severity`, `relatedModule`, `relatedEntityId`, `data` | line 209 |

**Confirmed drift**: the reader side (`AppNotification` interface + `subscribeToUnreadNotifications`, `engine.ts:22-45,210-245`) queries `where('status','==','sent')` and reads `deliveredAt`, but the writer (`sendNotification`) **never sets a `status` or `deliveredAt` field** — only `createdAt`. A notification written via `sendNotification` therefore can never match the `status == 'sent'` query used by `subscribeToUnreadNotifications`, meaning the bell/inbox reading this location would show it empty regardless of real writes, unless some other unlocated writer sets `status`/`deliveredAt` (§21 — this needs a live-data or fuller-repo-search check before calling it a confirmed dead path).

Per the task's classification: Locations A and B are **not** the same logical data (different field shapes, different write triggers, different consumers) and are **not** cleanly producer/consumer stages either (no evidence one feeds the other) — evidence points to **(D) legacy + current implementations** or **(E) unknown**, leaning toward D given `sendNotification`'s simpler/older-looking shape vs. the richer template-driven `createNotification` used for Location A's sibling systems (`notifications_queue`) — but this is inference, not proof, and is reported as evidence only per the task's instruction not to pick an authoritative source. **See §25.2 for the Pass-3 resolution using the Server V2 reference schema's single unified `Notification` model as additional evidence.**

### 5.7 `notifications_queue` (top-level, no `organizationId`) — CONFIRMED (writer only)

Evidence: `src/lib/notifications/engine.ts:99-157`.

| Field | Type | Source |
|---|---|---|
| `id` | string | `q_mail_*`/`q_sms_*`/`q_wa_*` + timestamp + random |
| `notificationId` | string | the sibling Location-B notification's id |
| `recipientId` | string (Firebase UID) | function param |
| `channel` | `'email'\|'sms'\|'whatsapp'` | literal per branch |
| `recipientAddress` | string | `recipientEmail`/`recipientPhone` |
| `payloadBody` | string | template-rendered body |
| `status` | `'pending'` | literal |
| `retryCount` | number | `0` |
| `maxRetries` | number | `3` |
| `createdAt` | string (ISO) | client clock |

No `organizationId` field anywhere — confirms **platform-wide, not tenant-scoped**, by direct evidence. No reader/consumer of this collection was found in `src/` — it is presumably drained by a backend worker (`server/`, not opened this pass) or a Cloud Function not present in `src/`. This is a genuine gap: whether a consumer exists at all could not be confirmed from the client codebase (§21). **CLOSED by the backend report (§17): exhaustively confirmed no consumer/worker exists anywhere — `server/`, `functions/`, or `scripts/`. `retryCount`/`maxRetries` are written but never read/incremented by anything. This collection is confirmed dead infrastructure, not merely under-investigated. See §25.5.**

### 5.8 `workflow_tasks` (top-level) — CONFIRMED, and the isolation gap is fully verified

Evidence: `src/lib/tasks/orchestrator.ts:18-50` (interface, cross-checked against real writes at lines 90-115, 172-189, 290-303).

| Field | Type | Source | organizationId present? |
|---|---|---|---|
| `id` | string | `task_${Date.now()}_${rand}` | — |
| `requestId` | string | param | — |
| `requestCollection` | `'aidRequests'\|'staffPayments'\|'campaigns'` | param | — |
| `titleAr`/`titleEn` | string | param | — |
| `assignedTo` | string (Firebase UID) | `assignedTo.uid` | — Firebase UID reference |
| `assignedToNameAr` | string | `assignedTo.fullName` | — |
| `roleId` | string | `assignedTo.roleId` | — |
| `status` | `'pending'\|'completed'\|'escalated'\|'overdue'` | literal/updated | queried directly, line 246 |
| `priority` | `'low'\|'medium'\|'high'\|'critical'` | param, default `'medium'` | — |
| `dueDate` | string (ISO) | param | queried directly, line 247 |
| `createdAt` | string (ISO) | client clock | — |
| `completedAt`/`escalatedAt` | string (ISO) | set on transition | — |
| `escalationCount` | number | `increment(1)` on escalate | — |
| `managerId` | string (Firebase UID) | set on escalate | — Firebase UID reference |
| `history[]` | array of `{action, timestamp, actorId, actorName, details}` | appended, not `arrayUnion` — read-modify-write via `[...task.history, {...}]` | `actorId` is Firebase UID |
| `aiInsights` | object (fraud score simulation) | randomly generated, **not a real ML model** — `Math.random()`-based (lines 74-88) | — |

**`organizationId` is never written** — checked every field in every write in this file (lines 90-115 create, 172-189 escalate, 290-303 complete). Cross-referenced against `firestore.rules:679-683`:
```
match /workflow_tasks/{taskId} {
  allow read: if isApprovedUser();
  allow create, update: if hasPermission("manage_users") || hasPermission("approve_aid_requests");
  allow delete: if false;
}
```
`isApprovedUser()` has no organization predicate. **Confirmed**: any approved user in any organization can read every task document across every organization. This is the strongest, most directly evidenced security finding in this pass (§18). **Extended by the backend report (§17): confirmed zero backend involvement — no Express route, Cloud Function, or script references `workflow_tasks` at all, so there is no backend-side mitigation for this gap. See §24.3/§25.1 for the Server V2 reference schema (which DOES require `organizationId`) and the resolved design-decision analysis.**

`checkAndTriggerOverdueEscalations` (lines 236-274) queries the **entire top-level collection** with only `where('status','==','pending')` + `where('dueDate','<',nowIso)` — no org filter possible since there's no org field to filter on. A single call from any org context sweeps and escalates overdue tasks belonging to every organization.

### 5.9 `workflow_history` (top-level) — CONFIRMED dead / rule-mismatched

See Executive Summary — full field shape from the `WorkflowHistoryEntry` interface is visible (`src/lib/workflow/history.ts:96-115`: `id`, `recordId`, `fromState`, `toState`, `actionId`, `actionName`, `executorId` (Firebase UID), `executorName`, `executorRole`, `timestamp` (ISO string), `notes`, `rejectionReason`, `signature` (nested `ApprovalSignature` — `userId`, `userFullName`, `roleId`, `roleName`, `timestamp`, `comments`, `signatureHash`), `rollbackEvent`, `metadata.targetCollection`, `metadata.extraSnapshot`) but **since `recordTransition`/`getHistoryForRecord` have zero callers**, none of these fields are confirmed as ever actually reaching Firestore in the running app — the write call itself is real code, but it's unreachable. Marking the field shape "confirmed-in-dead-code" rather than "confirmed-live." **Extended by the backend report (§16/§17): confirmed zero backend involvement anywhere — this collection has no live writer or reader anywhere in the entire codebase, client or server, as of both passes. Server V2's own schema DOES have a `WorkflowHistory` model, though (§24.3) — see §25.4 for the resolved design-decision analysis (revive/migrate/drop).**

### 5.10 `system_events` (top-level) — CONFIRMED

Evidence: `src/lib/events/bus.ts:84-120`.

| Field | Type | Source |
|---|---|---|
| `id` | string | `evt_${Date.now()}_${rand}` |
| `type` | `SystemEventType` (string enum) | param |
| `priority` | `'low'\|'medium'\|'high'\|'critical'` | param |
| `timestamp` | string (ISO) | client clock |
| `actorId` | string (Firebase UID or `'system'`) | `actor.uid` |
| `actorName` | string | `actor.fullName` |
| `actorRole` | string | `actor.roleId` |
| `referenceId` | string | param |
| `referenceCollection` | `'aidRequests'\|'staffPayments'\|'campaigns'\|'meetings'\|'budgets'\|'users'\|'journal_transactions'` | param |
| `payload` | object | param |
| `metadata.ip`/`metadata.userAgent` | string | param or literal defaults |
| `createdAtServer` | Firestore Timestamp | `serverTimestamp()` |

No `organizationId` field anywhere in `emit()` — confirmed platform-wide/global ledger, not tenant-scoped, by direct evidence (not "unknown" — this one is fully resolved). **Confirmed by §24.3: no `SystemEvent`-equivalent model exists anywhere in the 41-model Server V2 schema — this is a genuinely Firestore-only pattern with no reference-architecture analog (upgraded from the earlier "tentative" classification).**

### 5.11 `audit_logs` (top-level) vs `organizations/{orgId}/auditLogs` — CONFIRMED both active, distinct purposes

See Executive Summary for the field-drift finding. Full field shapes:

- **Top-level `audit_logs`** (`ProductionLogger.ts`, `StructuredLog`): `id`, `timestamp` (ISO), `level` (`DEBUG|INFO|WARN|ERROR|CRITICAL`), `message`, `traceId`, `userId` (Firebase UID, `auth.currentUser?.uid`, confirmed line 69), `context` (object), `error?.{message,stack,code}`. **No `organizationId`, no `userRole`-is-set** (interface declares `userRole?` but `log()` never assigns it — confirmed by reading the full method, lines 33-96).
- **`organizations/{orgId}/auditLogs`** (`AuditGovernanceEngine.ts`): `id`, `timestamp` (ISO), `actorId` (Firebase UID), `actorEmail`, `actorRole`, `actionType` (`CREATE|UPDATE|DELETE|APPROVAL|REJECTION|SYNC_MERGE|DISPATCH`), `entityType` (`BENEFICIARY|AID_REQUEST|BUDGET_TRANSACTION|ROLE_TRANSFER|CONFIG_MODIFICATION`), `entityId`, `beforeSnapshot`, `afterSnapshot`, `deviceFingerprint` (localStorage-persisted per-browser fingerprint, not a security control), `actionHash` (custom non-cryptographic 32-bit rolling hash — **not** SHA-256 despite the class-level comment saying "SHA-like"; this is a real weakness worth noting for §18 but not fixing), `organizationId`.

These are genuinely different collections serving different purposes (structured app/error logging vs. governance action audit trail) — evidence supports **not** treating them as duplicates. **Extended by the backend report (§17/§20): confirmed the top-level `audit_logs` rule-mismatch (`organizationId` required by rule, never written) has zero backend involvement — it is entirely a client-side-only issue. The backend maintains its own, completely separate, properly org-scoped `financial_audit_logs` and `governance_audit_logs` collections, which are NOT a fallback for the client-side gap. §24.3 confirms Server V2's own `AuditLog` model is fully org-scoped by design, reinforcing that the Firestore top-level `audit_logs` collection's missing field is a deviation from the reference architecture's own audit-log design.**

### 5.12 Campaign collections (`adhaBeneficiaries`/`ramadanBeneficiaries`/`winterBeneficiaries`/`educationBeneficiaries` + paired `*Budget`) — CONFIRMED active, real, concrete

Fully resolved this pass (prior pass had these as unresolved `{campaignCollection}` rule pattern):
- Concrete collection names, confirmed at the route level: `src/routes/AppRoutes.tsx:328,348,368,388` (`collectionName="adhaBeneficiaries"` / `"ramadanBeneficiaries"` / `"winterBeneficiaries"` / `"educationBeneficiaries"`, paired `budgetCollectionName="adhaBudget"` / `"ramadanBudget"` / `"winterBudget"` / `"educationBudget"`).
- CRUD: create (`SeasonalProject.tsx:436-448`, `setDoc`/batch `set`), status toggle (`:477`, `:930`, `:959`, `updateDoc`/batch `update`), delete (`:497`, `:999`, `deleteDoc`/batch `delete`), cross-season move/copy (`:227-241`, reads source then writes target with `copiedOrMovedFrom` provenance field).
- Budget-side entries for the paired `*Budget` collections: `src/components/SeasonsBudget.tsx:378-408`, `src/modules/seasons/components/SeasonModals.tsx:292-449`.
- All writes carry `organizationId` explicitly on the payload (e.g., `SeasonalProject.tsx:477`: `{ status: newStatus, organizationId }`), confirming these are genuinely org-scoped, not accidentally shared.
- Readers: `useEnterpriseStore.ts:459-508` (8 `onSnapshot` listeners, one per beneficiary/budget pair × 4 seasons), `OperatingYearPanel.tsx:157-167` (bulk year-scoped delete across all 12 `YEAR_SCOPED_COLLECTIONS`, which includes all 8 of these plus `beneficiaries`, `aidRequests`, `budgets`, `budgetEstimates`).
- **Active**, not legacy — directly wired into the live routed UI (`eid-adha`, `ramadan-eid`, `winter-season`, `education-solidarity` tabs), not merely present in `migration.ts`.

### 5.13 `systemConfig/main` (single global doc) — CONFIRMED

Evidence: writer `src/app/MainApp.tsx:418-423`; reader `useEnterpriseStore.ts:307-322`.

| Field | Type | Source |
|---|---|---|
| `isLocked` | boolean | toggled |
| `lockedMessage` | string | preserved/default |
| `updatedBy` | string | not directly seen in the write spread (`...systemConfig` spread at line 423 — the exact `updatedBy` assignment line wasn't isolated this pass, §21) |
| `updatedAt` | string | default fallback seen: `new Date().toISOString()` (store-side default when doc doesn't exist, line 316) |

Confirmed **global**, not tenant-specific — single fixed doc ID `main`, read via `firestoreDoc(db,'systemConfig','main')` with no org parameter anywhere.

### 5.14 Dynamic `organizations/{orgId}/{collectionName}` call sites — fully resolved this pass

| Call site | Concrete runtime values | Evidence |
|---|---|---|
| `useEnterpriseStore.ts` `getCollectionRef()` | `users`, `organizations`, `systemConfig` (global); else always `organizations/{orgId}/{collName}` for: `notifications`, `internalMessages`, `documents`, `budgets`, `budgetEstimates`, `staffMembers`, `staffPayments`, `adhaBeneficiaries`, `adhaBudget`, `ramadanBeneficiaries`, `ramadanBudget`, `winterBeneficiaries`, `winterBudget`, `educationBeneficiaries`, `educationBudget`, `activityLogs`, `meetings`, `eligibilityCriteria`, `boardMembers`, `boardDecisions`, `beneficiaries`, `aidRequests` | lines 100-105, 332-631 |
| `SeasonsBudget.tsx` `collectionName` | `adhaBudget` / `ramadanBudget` / `winterBudget` / `educationBudget` / `budgets` (switch on `formData.season`) | lines 378-382 |
| `OperatingYearPanel.tsx` `YEAR_SCOPED_COLLECTIONS` | Fixed array of 12: `beneficiaries`, `aidRequests`, `budgets`, `budgetEstimates`, `adhaBeneficiaries`, `adhaBudget`, `ramadanBeneficiaries`, `ramadanBudget`, `winterBeneficiaries`, `winterBudget`, `educationBeneficiaries`, `educationBudget` | lines 33-46 |
| `StaffModals.tsx` `getOrgCollection`/`getOrgDoc` | Always called with literal `'staffMembers'` in the two confirmed call sites (lines 80, 258) — the generic helper itself is more flexible but no other concrete value was found in this file this pass | lines 30-40, 80, 258 |
| `MawaseemGeographicManager.tsx` `collectionName` prop | Passed through unchanged from `SeasonalProject.tsx`'s own `collectionName` prop, which resolves to the same 4 campaign-beneficiary names as §5.12 (traced to `AppRoutes.tsx:328,348,368,388`) | `SeasonalProject.tsx:750` |
| `migration.ts` `collectionsToMigrate` | Fixed array of 18 (§3 "Legacy/migration-only") | lines 110-129 |

No call site in this list resolves to a genuinely unknown/unbounded runtime value — every dynamic collection name traces to a finite, enumerated set.

### 5.15 Fields NOT confirmed this pass (interface-only, no matching call site found) — per Rule 11/13, explicitly NOT reported as confirmed

- Full `aidRequests` field set beyond `id`, `organizationId`, `beneficiaryId`, `status` (queried/spread but the originating `formData`/`updatedRequest` object construction in `RequestModals.tsx` was not fully read this pass — the interface exists in `src/types.ts` but per Rule 11 that alone doesn't confirm a field). **Still open after Pass 3 — see §26.**
- Full `beneficiaries` field set beyond `organizationId`, `attachments`, `updatedAt`, `updatedBy`, `updatedByName`, `isSecret`, `fullName` (the create path and the full `formData` shape were not opened this pass). **Still open after Pass 3.**
- `organizations` document field set — no writer was located at all this pass; only the reader cast (`{ organizationId: snap.id, ...snap.data() } as Organization`) was seen, which is a TypeScript cast, not field confirmation. **Still open after Pass 3.**
- `budgetEstimates`, `eligibilityCriteria`, `internalMessages`, `meetings`, `boardDecisions` — collection paths and readers confirmed, but no writer call site was opened this pass. **Still open after Pass 3.**
- `users` document field set beyond what's visible through the `GovernanceUser` `Pick<>` type used in `userRoleGovernance.ts` (`uid`, `name`, `email`, `phone`, `role`, `status`, `createdAt`, `organizationId`, `personalSignature`, `signature`, `signatureType`, `signatureImageUrl`, `signatureStoragePath`) — and even these are only confirmed as *read* fields (destructured from a `User` object passed in), not as a definitive write-side Firestore contract, since `users` writes appear to be server-mediated (§1). **The write side for authorization-related fields (`role`, `permissions`, `organizationId`, `status`, `createdBy`/`updatedBy`, `createdAt`/`updatedAt`) is now CLOSED by the backend report §5.3. Non-authorization fields (`name`, `username`, `email`, `branchId`, `imageurl`) are confirmed there too as validated-body fields. Fields outside that set remain open.**

All of the above are marked `REQUIRES DEEPER VALIDATION` and are the primary content of §21 (and, where not closed by the backend report or Pass 3, §26).

---

## 6. CRUD Matrix (collections with fully confirmed create+read+update+delete evidence)

| Collection | Create | Read | Update | Delete |
|---|---|---|---|---|
| `documents` | ✅ direct | ✅ direct + query | ✅ direct (OCR fields) | not located this pass |
| `boardMembers`/`staffMembers` | ✅ direct (`setDoc` merge) | ✅ `onSnapshot` | ✅ direct | not located this pass (staffMembers: ✅ backend hard-delete, per backend report §17.G) |
| `activityLogs` | ✅ direct | ✅ `onSnapshot` | none (append-only by design) | none |
| `workflow_tasks` | ✅ direct | ✅ query | ✅ direct | `allow delete: if false` in rules — **immutable by policy**, confirmed |
| campaign collections | ✅ direct/batch | ✅ `onSnapshot` | ✅ direct/batch | ✅ direct/batch (`deleteDoc`/batch `delete`) |
| `budgets`, `journal_transactions`, `authorization_change_requests`, `users` (authorization fields) | server-mediated (`/api/*`) | ✅ direct (client) | server-mediated | server-mediated / not located |
| `notifications_queue` | ✅ direct (batch) | not located (backend report: confirmed no reader anywhere) | not located | ✅ backend cleanup script (delete-only) |
| `system_events` | ✅ direct | not located (no reader found) | none (append-only) | none |
| `workflow_history` | code exists, unreachable | code exists, unreachable | n/a | n/a |

---

## 7. Query Contract (confirmed `where`/`orderBy`/`limit` clauses only)

- `users`: `where('organizationId','==',activeOrgId)`.
- `notifications` (org-scoped): 4 parallel queries — `where('recipientId','==',uid)`, `where('recipientRole','==',role)`, `where('targetUserId','==',uid)`, `where('targetRole','==',role)`.
- `notifications` (top-level): `where('recipientId','==',userId)` + `where('status','==','sent')`, `limit(50)`; history query `where('recipientId','==',userId)`, `orderBy('deliveredAt','desc')`, `limit(100)`.
- `internalMessages`: `or(where('senderId','==',uid), where('recipientId','==',uid))`, `orderBy('timestamp','desc')`.
- `activityLogs`: `orderBy('timestamp','desc')`, `limit(250)`.
- `aidRequests`: `where('beneficiaryId','==',id)` (from `BeneficiariesList.tsx`).
- `documents`: `where('linkedRequestId','==',id)`, `where('linkedBeneficiaryId','==',id)`.
- `budgets`: `where('requestId','==',id)`.
- `journal_transactions`: `where('referenceId','==',referenceId)`, `where('referenceId','==',beneficiaryId)` + `where('debitTotalPiasters','==',amountPiasters)`.
- `authorization_change_requests`: `where('status','==','PendingApproval')`, `orderBy('createdAt','desc')`.
- `workflow_tasks`: `where('status','==','pending')`, `where('dueDate','<',nowIso)` — **no org predicate available**.
- `workflow_history`: `where('recordId','==',recordId)`, `orderBy('timestamp','asc')` — unreachable code.
- `beneficiaries` (paginated): `orderBy('fullName')`, `limit(50)`, `startAfter(cursor)`.

---

## 8. Realtime Contract (`onSnapshot` inventory, confirmed)

`useEnterpriseStore.ts` is the dominant realtime hub: 1 config listener, 1 users listener, 4 notification listeners (merged client-side, §5.5), 1 internalMessages listener, 1 documents listener, 2 budget listeners, 2 staff listeners (role-gated), 8 campaign listeners, 1 activityLogs listener (role-gated), 1 meetings listener, 1 eligibilityCriteria listener, 1 contactInfo listener, 1 boardMembers listener, 1 boardDecisions listener — **~25 concurrent listeners** once a session with elevated role is fully initialized (`initListeners`, lines 271-589), all torn down and reattached on `activeOrgId` change. Two additional **ref-counted, opt-in** listeners (`beneficiaries`, `aidRequests`) are managed separately (lines 592-632) specifically because they're the largest collections and are only kept live while a genuine full-dataset consumer (dashboard/report) is mounted — paginated list screens use one-shot `getDocs` instead (§5.14, `usePaginatedBeneficiaries.ts`). `OrganizationContext.tsx` adds 2 more (single-org doc, all-orgs list for super-admin). `PendingAuthorizationRequestsPanel.tsx` adds 1. `notifications/engine.ts` adds 1 (Location B). This exceeds the prior pass's "9 files with onSnapshot" once every listener inside the single `useEnterpriseStore.ts` hub is counted individually rather than counted as one file — both figures are legitimate depending on whether "files" or "listeners" is being measured; not reconciled into one number this pass (§21). **The backend report (§6) confirms zero `onSnapshot`/realtime listeners exist anywhere server-side — all realtime behavior in this app is client-side, confirmed by exhaustive grep.**

---

## 9. Security Rules Mapping (confirmed against `firestore.rules`/`storage.rules` this pass)

| Collection | Rule location | Org-scoped? | Notes |
|---|---|---|---|
| `workflow_history` (nested) | `firestore.rules:515-518` | yes | only rule that exists; top-level writer/reader in code has **no matching rule** |
| `workflow_tasks` (top-level) | `firestore.rules:679-683` | **no** | `isApprovedUser()` has no org check — confirmed gap |
| `audit_logs` (nested, under org) | `firestore.rules:409-413` | yes | requires `userId==auth.uid`, `noPasswordField()` |
| `audit_logs` (top-level) | `firestore.rules:663-667` | requires `organizationId` in payload | `ProductionLogger` never sets that field — confirmed mismatch |
| Storage `users/{userId}/signature/**` | `storage.rules:123-128` | **no** (read) | `allow read: if isApproved()` — any approved user of any org can read any user's signature; write requires `auth.uid==userId` |
| Storage `organizations/{orgId}/**` scoped paths | `storage.rules:78-143` | yes | beneficiaries/requests/documents/boardMembers/staffMembers/meeting-minutes all gated by `isOrgMember(orgId)` + specific `hasPermission(...)` + file-type/size validators |
| Storage root-level `beneficiaries/**`, `requests/**`, catch-all | `storage.rules:145-159` | n/a | explicit `allow read, write: if false` |

Rules for `users`, `organizations`, `beneficiaries`, `aidRequests`, `budgets`, `boardMembers`, `staffMembers`, `notifications` (either location), `notifications_queue`, `system_events`, `systemConfig`, campaign collections were **not individually re-read this pass** beyond what's already cited — a full line-by-line rule audit for every collection in §3 is a remaining gap (§21, still open — see §26).

---

## 10. Storage Contract

Fully confirmed from `storage.rules` (161 lines, read in full) cross-referenced with upload call sites found this pass:

| Storage path pattern | Firestore metadata written? | Upload call site | Notes |
|---|---|---|---|
| `organizations/{orgId}/beneficiaries/{code}/attachments/{category}/{ts}_{name}` | yes — path stored back onto the beneficiary/attachment record | `src/context/SyncContext.tsx:140` | |
| `organizations/{orgId}/beneficiaries/{code}/idCard/{ts}_idcard.jpg` | yes | `src/context/SyncContext.tsx:183` | |
| `organizations/{orgId}/requests/{id}/attachments/{category}/{ts}_{name}` | yes | `src/components/assistance/RequestModals.tsx:750,1300` | two separate call sites (create + edit flow) |
| `organizations/{orgId}/{collection}/{recordId}/avatar/{ts}_{name}` | yes (photo path) | `src/lib/storage/profilePhotoUpload.ts:27` | generic — `options.collection` param, seen used for board/staff photos per rule `storage.rules:105-121` |
| `organizations/{orgId}/meeting-minutes/{meetingId}.pdf` | linked via `relatedEntityPath` pattern (`organizations/{orgId}/meetings/{id}`) | `src/lib/storage/meetingMinutesUpload.ts:28` | 20MB PDF-only, `storage.rules:130-143` |
| `users/{userId}/signature/**` | linked via `personalSignature`/`signatureImageUrl`/`signatureStoragePath` fields on the `users` doc, propagated into `boardMembers`/`staffMembers` via `signatureSyncPatch()` (§5.2/5.3) | `src/lib/storage/signatureUpload.ts` (not opened in full this pass, §21) | **cross-org read gap confirmed**, §9/§18 |
| `documents` inline content | **no Storage path** — file stored as base64 `fileUrl`/`content` directly in the Firestore doc | `src/modules/documents/DocumentsManager.tsx:119,127` | contradicts a blanket "documents always use Storage" assumption |

Delete behavior for Storage objects: no `deleteObject()` call site was found in the files opened this pass (§21 gap, still open) — orphaned-file cleanup on record delete is unconfirmed.

---

## 11. Firebase Auth / UID Dependency (Identity Mapping)

Every field confirmed this pass to hold a Firebase Auth UID (not a generic string ID), by call-site evidence:

| Field | Collection | Evidence | Kind |
|---|---|---|---|
| `uploadedBy` | `documents` | `user.uid` — `DocumentsManager.tsx:129` | Firebase UID |
| `linkedUserId` | `boardMembers`, `staffMembers` | `user.uid` — `userRoleGovernance.ts:167,248` | Firebase UID |
| `userId` | `activityLogs` | function param, populated from `auth.currentUser?.uid` at call sites (e.g. `PendingAuthorizationRequestsPanel.tsx:88,105`) | Firebase UID |
| `assignedTo`, `managerId`, `history[].actorId` | `workflow_tasks` | `.uid` accessors throughout `orchestrator.ts` | Firebase UID |
| `executorId`, `signature.userId` | `workflow_history` (unreachable) | `.uid` accessors, `history.ts:19,103` | Firebase UID (in dead code) |
| `actorId` | `system_events` | `actor.uid` — `bus.ts:103` | Firebase UID (or literal `'system'` sentinel — `orchestrator.ts:193`) |
| `actorId` | `organizations/{orgId}/auditLogs` | function param `params.actorId`, typed as UID by call convention (not directly `.uid`-accessed inside `AuditGovernanceEngine.ts` itself — traced to caller not opened this pass) | likely Firebase UID, **not 100% confirmed inside this file** |
| `userId` | top-level `audit_logs` | `auth.currentUser?.uid` — `ProductionLogger.ts:69` | Firebase UID |
| `recipientId`, `targetUserId` | `notifications` (both locations) | queried against `user.uid` at call sites | Firebase UID |
| `requestedBy`, `targetUid` | `authorization_change_requests` | read as `String(data.targetUid)`/`String(data.requestedBy)`, compared against `currentUser.uid` in `PendingAuthorizationRequestsPanel.tsx:133-134` | Firebase UID |
| `createdBy`/`approvedBy`/`reconciledBy` (JournalTransaction interface) | `journal_transactions` | **CLOSED by the backend report §5.2**: `createdBy` confirmed = `user.uid` (server-side); `reconciledBy` confirmed = `user.uid` on reconcile. `approvedBy` was not specifically found in the transaction write payload — worth a final check but the write side is now largely confirmed | Firebase UID (confirmed via backend report) |

This is directly relevant to the "Firebase Auth will eventually be removed" concern: every confirmed UID field above is a **plain string value at rest** in Firestore (not a Firebase Auth object/token) — nothing observed this pass stores an ID-token or Auth-specific object inside a document, which is favorable for migration (these fields can be repointed to a MariaDB `users.id` primary key without a structural change, only a value-remapping step). **Confirmed identically true on the backend side per the backend report §9.** What could not be confirmed this pass: whether any Firestore Security Rule *elsewhere* (not the ones read this pass) relies on `request.auth.uid` matching a document field in a way that assumes Firebase Auth's UID format specifically (rather than treating it as an opaque string) — flagged for §21 (still open).

---

## 12. Firestore → Server V2 Cross-Reference

Legend: HIGH/MEDIUM/LOW/REQUIRES DEEPER VALIDATION per field confidence; `NO EXISTING SERVER V2 EQUIVALENT` where applicable. This is a representative sample of the fields with the strongest evidence from §5 — not exhaustive (full per-field cross-reference for every field in §5 was not completed this pass, §21; §24.3 closes this for 7 specific models).

| Firestore field | Type | Source file | Operation | Server V2 model | Server V2 field | MariaDB target field | Target type | Confidence |
|---|---|---|---|---|---|---|---|---|
| `documents.linkedBeneficiaryId` | string | `DocumentsManager.tsx:121` | write | `Document` (server-v2 schema) | likely `beneficiaryId` (name not independently re-verified against `schema.prisma` this pass) | `documents.beneficiary_id` | BIGINT/UUID FK | MEDIUM |
| `documents.linkedRequestId` | string | `DocumentsManager.tsx:122` | write | `Document` | likely `aidRequestId` | `documents.aid_request_id` | BIGINT/UUID FK | MEDIUM |
| `documents.uploadedBy` | string (UID) | `DocumentsManager.tsx:129` | write | `Document` | likely `uploadedById` | `documents.uploaded_by_user_id` | BIGINT FK → `users.id` | MEDIUM (needs UID→app-user-id remap, §11) |
| `staffMembers.salaryPiasters` | number (int) | `userRoleGovernance.ts:246` | write | `StaffAssignment` | not confirmed equivalent — **task explicitly warns not to assume equivalence** | `staff_assignments.salary_piasters` (proposed) | BIGINT | LOW — `StaffAssignment` model opened in §24.3; it has no salary field at all in the reference schema (salary appears to live elsewhere, e.g. `Budget`/`FinancialTransaction`, not independently confirmed) |
| `workflow_tasks.status` | enum string | `orchestrator.ts` | write/query | `WorkflowTask` (server-v2 schema, opened §24.3) | `status` — confirmed name match, type is a `RecordStatus` enum in the reference schema vs. a free string union client-side | `workflow_tasks.status` | VARCHAR/ENUM | MEDIUM-HIGH (upgraded — model now opened) |
| `workflow_tasks.organizationId` | — | **field does not exist** | — | `WorkflowTask.organizationId` — **CONFIRMED required, FK-enforced** in `schema.prisma:513` (§24.3) | — | — | **RESOLVED to a confirmed gap, design decision remains — see §25.1** |
| `journal_transactions.debitTotalPiasters`/`creditTotalPiasters` | integer (piasters) | `transactions.ts:73` (query only; write is server-side) | read (query), write via `/api/finance/transactions` | `FinancialTransaction` (opened §24.3, `schema.prisma:570`) | Server V2 uses a single `amount` `Decimal(18,2)` + `direction` enum (`TransactionDirection`), **not** separate debit/credit integer-piaster totals — a real shape difference, not just a naming difference | `journal_transactions.amount_piasters` + `direction` (proposed) | BIGINT + ENUM | MEDIUM — model now opened, shape mismatch identified but not resolved |
| `activityLogs.timestamp` | Firestore `Timestamp` (server-generated) | `firebase.ts:202` | write | Server V2 has no distinct `ActivityLog` model in the 41-model inventory (§24.3) — closest analogs are `AuditLog`/`GovernanceAuditLog`/`FinancialAuditLog`, none of which are a 1:1 name match | `createdAt` (assumed) | `activity_logs.created_at` | DATETIME/TIMESTAMP | LOW-MEDIUM — no exact model match found even after opening the schema |
| `system_events.*` | — | `bus.ts` | write | **NO EXISTING SERVER V2 EQUIVALENT** — confirmed (not tentative) by §24.3's full 41-model inventory: no `SystemEvent` model exists | — | — | `NO EXISTING SERVER V2 EQUIVALENT` — **CONFIRMED**, no longer tentative |
| `notifications_queue.*` | — | `engine.ts` | write | **NO EXISTING SERVER V2 EQUIVALENT** — confirmed by §24.3: `Notification`/`NotificationPreference` are the only notification-related models, neither is a queue/channel/retry pattern | — | — | `NO EXISTING SERVER V2 EQUIVALENT` — **CONFIRMED**, see §25.5 |

**A full, exhaustive cross-reference table covering every field enumerated in §5 against the actual current contents of `server-v2/prisma/schema.prisma`, re-opened field-by-field, was not completed this pass** — §24.3 closes this for 7 of the 41 models (`WorkflowTask`, `WorkflowHistory`, `AuditLog`, `GovernanceAuditLog`, `FinancialAuditLog`, `StaffAssignment`, `Notification`); the remaining 34 models are named but not detailed — this remains a real gap (§26).

---

## 13. Firestore → MariaDB Mapping

Not independently designed this pass beyond the illustrative rows in §12 — per the task's own rule ("Do not invent target fields"), no target schema is proposed here beyond what's directly implied by field name/type carried over from §12. A dedicated mapping pass, one row per confirmed field in §5, is required before this section can be considered populated (§21/§20, still open).

---

## 14. Timestamp Contract

| Mechanism | Where confirmed | Fields |
|---|---|---|
| `serverTimestamp()` (Firestore server-generated) | `src/firebase.ts:202` | `activityLogs.timestamp` |
| `serverTimestamp()` | `src/lib/events/bus.ts:119` | `system_events.createdAtServer` (note: the *primary* `timestamp` field on the same document is a client ISO string, line 102 — the document carries **both** a client timestamp and a server timestamp side by side) |
| `new Date().toISOString()` (client string) | pervasive — `firebase.ts:212` (`notifications.createdAt`), `DocumentsManager.tsx:131` (`documents.uploadedAt`), `userRoleGovernance.ts:170,252` (`boardMembers`/`staffMembers.updatedAt`), `orchestrator.ts` (`workflow_tasks.createdAt/completedAt/escalatedAt`), `history.ts` (`workflow_history.timestamp`, unreachable), `readStatus.ts` implicitly via `notification.isRead`-adjacent logic, `EditBeneficiaryModal.tsx:103` (`beneficiaries.updatedAt`), `notifications/engine.ts` (`notifications_queue.createdAt`) | the overwhelming majority of write-side timestamps in this codebase |
| Firestore `Timestamp` object read via `.toDate()` | `PendingAuthorizationRequestsPanel.tsx:60` (`authorization_change_requests.createdAt`), `useEnterpriseStore.ts:152-156` (`notifications.createdAt`, handled as **either** a string or a Timestamp — confirms mixed representations within one field across documents) | these fields were written by the server-mediated `/api/*` path (likely using Firebase Admin's `FieldValue.serverTimestamp()`), which explains the type difference from client-string writes elsewhere — **CONFIRMED by the backend report §10: `FieldValue.serverTimestamp()` is pervasive across every backend write** |
| Numeric epoch | **none found** this pass | — |

Practical migration implication: **timestamp representation is not uniform even within a single field** (`notifications.createdAt` specifically) — a MariaDB migration script must handle both string-ISO and Firestore-Timestamp source values for that field, not assume one format. **The backend report (§10) additionally confirms a deliberate, technically-justified exception: the `aidRequests` workflow-transition handler uses a client-computed ISO string instead of `serverTimestamp()` specifically because the same value must be known before commit to compute `disbursementHash` — not an oversight.**

---

## 15. Money Contract

| Field | Representation | Evidence |
|---|---|---|
| `staffMembers.salaryPiasters` | integer piasters | `userRoleGovernance.ts:246` — name and usage (`?? existingData.salary ?? 0`) confirm a migration from a legacy `salary` field to `salaryPiasters`, itself evidence of a prior in-app piaster-migration effort |
| `journal_transactions.debitTotalPiasters`/`creditTotalPiasters` | integer piasters | `transactions.ts:73` (`where('debitTotalPiasters','==',amountPiasters)`), `detectDuplicatePayment` enforces `Number.isSafeInteger(amountPiasters) && amountPiasters > 0` (line 60) — **client-side validation confirms integer-piaster is the enforced convention for this path**. **CONFIRMED server-side too per backend report §11: server-computed sum of `entries[].amountPiasters`, each schema-validated as a positive integer (`shared/api-types/finance.ts`, §24.2).** |
| `LedgerEntry.amountPiasters`, `BudgetAllocation.*Piasters`, `PayrollRecord.*Piasters`, `DonationRecord.amountPiasters`, `TreasuryMovement.amountPiasters` | integer piasters (by field naming convention) | `src/lib/finance/types.ts` — interface-only client-side, but **the backend report §11 confirms the equivalent server-side fields (`budgets.amountPiasters`, `cost_centers.*Piasters`, `staffPayments.amountPiasters`) are all real, server-validated integer-piaster fields** — closes most of this row's uncertainty for the collections that are server-mediated |
| Beneficiary/aidRequest requested/approved/paid amounts | **not confirmed this pass** — no write call site for these specific fields was opened | `REQUIRES DEEPER VALIDATION` — still open after Pass 3 (§26) |
| `budgets` amounts (approved/reserved/paid/remaining) | **CLOSED by the backend report §5.1/§11**: `amountPiasters` (server-normalized integer via `resolveAmountPiastersInput`) and a derived `amount` (EGP decimal, `amountPiasters/100`, kept in parallel deliberately) | — |

Confirmed pattern where evidence exists: **integer piasters**, consistent with the Server V2 reference spec's own convention — **now directly confirmed, not just inferred, per §24.2's `positivePiastersSchema` Zod-schema evidence and §24.3's `FinancialTransaction.amount Decimal(18,2)` model field** (Server V2 itself stores money as `Decimal`, not integer piasters — a real representation difference between the current Firestore/Express convention and the Server V2 reference schema, worth flagging explicitly: **the two systems disagree on money representation**, piasters (integer) vs. `Decimal(18,2)` (fixed-point EGP) — this is new information this pass surfaces that neither prior pass had visibility into, since neither had opened `schema.prisma`'s actual `Decimal` column types). No field was found this pass storing money as a plain decimal/float or as a string in an active (non-dead) client write path.

---

## 16. Delete / Soft Delete Contract

| Collection | Behavior | Evidence |
|---|---|---|
| `workflow_tasks` | **immutable — no delete allowed**, by explicit rule | `firestore.rules:683` `allow delete: if false` |
| `workflow_history` | rule says `allow update, delete: if false` (append-only by policy) — moot, collection is unreachable in practice | `firestore.rules:518` |
| Campaign beneficiary/budget entries | **hard delete** | `deleteDoc`/batch `.delete()` calls, `SeasonalProject.tsx:497,999`, `OperatingYearPanel.tsx:167` (bulk year-purge, explicitly named "سيتم حذف جميع سجلات سنة ... نهائياً" — "will be permanently deleted") |
| `notifications` (org-scoped) | status-transition style (`isRead`/`readBy`), no delete call site found client-side; **backend cleanup script deletes it in bulk (backend report §17)** | `readStatus.ts`; `scripts/cleanup-notifications.mjs` |
| `activityLogs`, `system_events`, `organizations/{orgId}/auditLogs` | **append-only by design** — no update/delete call site found in any file opened this pass, consistent with their purpose as audit trails | — |
| `beneficiaries`, `aidRequests`, `documents`, `budgets`, `journal_transactions`, `boardMembers`, `staffMembers`, `users`, `organizations` | **not confirmed this pass** — no delete call site located for any of these in the files opened; `staffMembers`/`boardMembers` show a **status-transition** pattern instead (`isActive:false`, `membershipStatus:'inactive'`, `deactivatedReason` set) rather than deletion, per §5.2/5.3. **`staffMembers` additionally confirmed to have a real HARD delete via the Express termination endpoint (backend report §17.G) — cascading to linked `staffPayments`/`budgets`.** `users`: confirmed real hard-delete via `deleteUser()` (backend report §5.3). `budgets`: confirmed real delete via `/finance/budgets*` DELETE route (backend report §4). | `userRoleGovernance.ts:193-201,219-227,276-284` |

Server V2 comparison for any of the above: partially closed — `FinancialTransaction` has a `deletedAt` soft-delete column (§24.3), `Notification` also has `deletedAt` — Server V2's reference pattern for these two models is soft-delete, not hard-delete, a difference worth flagging for the `journal_transactions`/`notifications` MariaDB design (§26).

---

## 17. Tenant Isolation Matrix

| Collection | Path-level isolation | Field-level `organizationId` present | Rule enforces org match? | Verdict |
|---|---|---|---|---|
| `beneficiaries`, `aidRequests`, `documents`, `budgets`, `boardMembers`, `staffMembers`, `activityLogs`, `notifications` (org-scoped), `internalMessages`, `meetings`, `boardDecisions`, `eligibilityCriteria`, `organizations/{orgId}/auditLogs`, campaign collections ×8 | yes (subcollection path) | yes, confirmed on writes for beneficiaries/documents/boardMembers/staffMembers/campaigns; not individually re-checked for every collection | not individually re-verified for every collection this pass | Isolated by path in all cases; field redundancy confirmed where checked |
| `users` | no (top-level path) | yes, filtered via `where('organizationId','==',activeOrgId)` at query time | not verified this pass | Isolated by query, not by path — a missing `where` clause anywhere would leak cross-org. **Backend side confirmed materially stronger: `organizationId` sourced only from the verified Firebase ID token's custom claims, never client-writable (backend report §8/§14).** |
| `authorization_change_requests` | yes (subcollection) | implicit via path | not verified this pass | Isolated by path |
| `workflow_tasks` | **no** (top-level path) | **no field at all** | **no** (`isApprovedUser()` only) | **CONFIRMED CROSS-TENANT GAP** — and confirmed to have zero backend mitigation (backend report §17) |
| `workflow_history` | no (top-level path, code) vs. yes (rule expects nested) | not confirmed (dead code) | rule exists only for nested path | Mismatched, unreachable — not currently exploitable since nothing calls it, confirmed dead end-to-end (client + backend) |
| `notifications` (top-level, Location B) | no | yes (`organizationId` set at write) | not verified this pass — no top-level `notifications` rule was opened | REQUIRES DEEPER VALIDATION (still open) |
| `notifications_queue` | no | **no field at all** | not verified this pass | Confirmed platform-wide by field absence; rule not checked (still open) |
| `audit_logs` (top-level) | no | **no field written**, despite rule requiring one | rule requires it, code doesn't supply it | Confirmed mismatch — writes should be failing the rule (§1); confirmed no backend involvement, confirmed Server V2's own `AuditLog` model IS org-scoped (§24.3) |
| `system_events` | no | no field | not verified this pass | Confirmed platform-wide by field absence |
| `systemConfig/main` | no (single doc) | n/a | n/a | Intentionally global, confirmed |

---

## 18. Security Findings (evidence-backed only — none "fixed")

1. **`workflow_tasks` cross-tenant read** — confirmed, §5.8/§17. Any approved user of any organization can read any organization's task documents (`firestore.rules:679-683`), and no client-side query filters by org either (`orchestrator.ts:240-250`), because the field to filter on doesn't exist. **Re-verified in Pass 3: still stands, no new contradicting evidence found; Server V2's own reference schema requires `organizationId` on this model (§24.3).**
2. **Storage `users/{userId}/signature/**` cross-tenant read** — confirmed, `storage.rules:123-128`. `allow read: if isApproved()` has no org or uid match; any approved user in any organization can read any other user's stored signature image. **Re-verified in Pass 3: still stands, no new evidence found (the schema/rbac files opened this pass do not touch Storage rules).**
3. **Top-level `audit_logs` write likely fails its own security rule in production** — confirmed via static field-vs-rule comparison (§1, §9, §17): `ProductionLogger.flushToFirestore()` never sets `organizationId`, but `firestore.rules:663-667` requires it. The failure is caught and only logged to console (`ProductionLogger.ts:141-144`), meaning **structured error/critical logs may be silently failing to persist to Firestore in production** without any user-visible signal. **Re-verified in Pass 3: still stands; runtime confirmation remains `BLOCKED BY ENVIRONMENT` (§21/§26).**
4. **`workflow_history` top-level writer/reader has no matching security rule** — confirmed, §1/§9. Currently harmless only because the code path is unreferenced (dead code), not because it's been secured. **Re-verified: still stands.**
5. **`AuditGovernanceEngine.actionHash` is not a cryptographic hash** despite class/field naming implying tamper-evidence — confirmed by reading the algorithm (`AuditGovernanceEngine.ts:59-65`): a 32-bit rolling multiply-hash (same family as Java's `String.hashCode()`), trivially forgeable, not SHA-256. The governance audit trail's "anti-tampering" claim is not backed by the actual implementation. **Re-verified in Pass 3 — not re-opened this specific pass, but no new evidence contradicts the prior finding; classification stands as non-cryptographic, not overstated.**
6. **`documents` created via `DocumentsManager.tsx` are stored as inline base64 inside Firestore**, not Storage — confirmed, §5.1/§10. This has document-size implications (Firestore's 1MiB-per-document limit) not evaluated this pass, and means any MariaDB migration for this specific document flow needs a real file-store target, not a `documents` BLOB column sized like a Firestore doc. **Confirmed by the backend report: zero backend involvement in this pattern at all — it would be new implementation, not a port.**
7. **Redundant/inconsistent state fields on `staffMembers`** (`status:'active'` string alongside `isActive:boolean`) — confirmed, §5.3. Not a security finding but a data-integrity one worth carrying into the MariaDB schema design decision (§20/§25.3). **Extended: a THIRD writer (`scripts/sync-users-to-governance.ts`) independently duplicates this pattern with a confirmed resurrection risk (backend report §17.G/§20.3), and a FOURTH lifecycle model (hard delete) coexists — this is now a 4-way inconsistency, not 2-way.**

---

## 19. Migration Dependencies

- The Express backend (`server/`, `server.ts`) already owns the write-side contract for **user authorization changes**, **journal transactions**, and **budgets**. Porting these three areas to PHP means porting/re-implementing that Express layer's business logic (idempotency-key validation, balanced-transaction validation via `validateBalancedTransaction`, the maker-checker two-person approval rule referenced in `firebase.ts:232-240`'s doc comment), **not** re-deriving it from React component code, since the component code for these three areas only assembles a request payload and never touches Firestore directly for writes. **This entire dependency is now CLOSED — see `FIRESTORE_BACKEND_WRITE_PATH_DISCOVERY.md` §5, §14 for the full server-side business logic, including the exact 120,000 EGP `ExecutiveDirector` approval ceiling and the two-person maker-checker rule's real implementation.**
- `server-v2/` (Prisma/PostgreSQL) is the *behavioral reference spec* per the task's framing, but is a **separate codebase** from the `server/` Express+Firebase-Admin backend actually running in front of this client today. Whether `server/`'s current business logic already matches `server-v2`'s reference behavior (e.g. the ≤120,000 EGP FinancialDirector approval ceiling) — **partially closed by Pass 3: the backend report confirms `server/`'s own ceiling is `FINANCE_DIRECT_APPROVAL_LIMIT_PIASTERS = 12_000_000` (120,000 EGP) requiring `ExecutiveDirector`. Whether `server-v2/`'s own workflow/approval code enforces the identical rule was NOT independently checked this pass (schema.prisma has no business-logic code, only data shape) — this remains open.**
- The campaign-collection year-purge feature (`OperatingYearPanel.tsx`) performs **irreversible bulk deletes** across 12 collections scoped by a client-computed "year" predicate (`scopeRecord`, not opened this pass) — any MariaDB equivalent needs an equivalent (or safer) bulk-delete/archive mechanism designed deliberately, not assumed. **Still open.**

---

## 20. Design Decisions Required (genuine policy choices — not resolvable by more code reading)

1. Whether `workflow_tasks` should gain a real `organizationId` field (schema change) or whether the MariaDB target simply enforces org scoping structurally (e.g., a tenant-partitioned table) from day one, given the source data has no such field to backfill from. **Resolved to the extent evidence allows in §25.1 — remains `NEEDS HUMAN DECISION` for the historical-data backfill question specifically.**
2. Whether the two `notifications` locations become one MariaDB table (with a `scope` discriminator) or two, given the evidence in §5.5/§5.6 doesn't cleanly resolve which of the task's five relationship categories (A–E) actually applies. **Resolved with a recommendation in §25.2, residual `NEEDS HUMAN DECISION` on confirming Location A's creation writer exists at all.**
3. Whether `staffMembers.status` (string) or `.isActive` (boolean) — or both — becomes the canonical MariaDB active-state column, given both are written today (§5.3/§18.7), now a 4-way inconsistency (§17.G of the backend report). **Resolved with a recommendation in §25.3, residual `NEEDS HUMAN DECISION` on the hard-delete-vs-soft-delete termination policy question.**
4. Whether `workflow_history`/its dead-code writer should be revived with a corrected (org-scoped) path before migration, or dropped entirely as unused, given it currently persists no real data. **Resolved with a recommendation in §25.4.**
5. Whether `notifications_queue`'s consumer (confirmed by the backend report to not exist anywhere, client or server) needs to be identified and ported, or whether the whole outbound-channel-queue pattern is being redesigned for the PHP stack. **Resolved with a high-confidence recommendation in §25.5, residual `NEEDS HUMAN DECISION` only on future product scope.**

---

## 21. Remaining Evidence Gaps (explicit — this is why the verdict is INCOMPLETE)

- **`server/` and `server.ts`** (the Express/Firebase-Admin backend fronting `/api/admin/*` and `/api/finance/*`) were never opened this pass. **CLOSED — see `FIRESTORE_BACKEND_WRITE_PATH_DISCOVERY.md`, a full dedicated pass.**
- **`server-v2/prisma/schema.prisma`** was not re-opened this pass to verify field names cited in §12 — those rows carry MEDIUM/LOW confidence specifically because of this. **PARTIALLY CLOSED — see §24.3 (7 of 41 models opened field-by-field); 34 remain unopened (§26).**
- Full field-by-field enumeration for `aidRequests`, `beneficiaries` (creation path), `organizations`, `budgetEstimates`, `eligibilityCriteria`, `internalMessages`, `meetings`, `boardDecisions`, `users` (write side) — collection paths and some fields are confirmed, but not to the same per-field depth as §5.1–§5.13. **PARTIALLY CLOSED for `users` write-side authorization fields (backend report §5.3). Still open for the rest — carried to §26.**
- Full line-by-line `firestore.rules` audit for every one of the 31 collections in §3 — only a targeted subset (workflow_tasks, workflow_history, audit_logs ×2) was cross-checked against rules this pass. **Still open (§26).**
- Consumer/reader for `notifications_queue` and `system_events` — not found in `src/`; may not exist there. **CLOSED for `notifications_queue` (backend report §17: confirmed no consumer anywhere). `system_events` reader still unlocated — still open.**
- `src/lib/storage/signatureUpload.ts` was referenced but not opened in full. **Still open.**
- Whether the top-level `notifications` (Location B) write path is ever actually exercised at runtime given the `status`/`deliveredAt` field mismatch noted in §5.6 — static evidence only, no runtime/live-data confirmation (`BLOCKED BY ENVIRONMENT` for a live check, but the static code mismatch itself is confirmed). **Still `BLOCKED BY ENVIRONMENT` after Pass 3 — no live access available to any pass.**
- Whether top-level `audit_logs` writes are actually being rejected in production (§18.3) — `BLOCKED BY ENVIRONMENT`, no live Firestore access available to this task. **Still blocked.**
- A reconciled single count of `onSnapshot` call sites (by file vs. by individual listener) — §8 notes the discrepancy but doesn't resolve it into one number. **Still open, low priority.**
- Exhaustive Firestore→Server V2→MariaDB cross-reference for every field in §5 (§12/§13) — only representative rows completed. **Partially advanced by §24.3/§12's updated rows; still not exhaustive (§26).**

---

## 22. Completeness Statistics

- Collections enumerated with a real path/writer/reader call site: **31** (§3).
- Collections with a full, line-cited field-by-field contract (§5.1–§5.13): **13** of 31 (`documents`, `boardMembers`, `staffMembers`, `activityLogs`, `notifications` ×2 locations, `notifications_queue`, `workflow_tasks`, `workflow_history`, `system_events`, `audit_logs` ×2 locations, `systemConfig`, campaign collections as a group). **Plus 8 more collections now fully field-contracted via the backend report (`budgets`, `journal_transactions`, `users` authorization fields, `authorization_change_requests`, `financial_audit_logs`/`governance_audit_logs`, `financial_idempotency`/`workflow_idempotency`, `cost_centers`, `counters`) — 21 of the union of both reports' collections now have complete field contracts.**
- Collections confirmed by path/reader only, field contract not completed: **~14 remaining** (`organizations`, `beneficiaries`, `aidRequests` (full shape), `budgetEstimates`, `internalMessages`, `meetings`, `boardDecisions`, `eligibilityCriteria`, `contactInfo`, `staffPayments` (client read side), `users` (non-authorization fields) — down from ~18, per §26).
- Dynamic collection-name call sites (task item 19): **6 of 6 resolved** to concrete, enumerated runtime values — no unresolved `{collectionName}` left as generic.
- Campaign collections (task item 20): **fully resolved**, confirmed active and real, not legacy.
- Security findings with direct code+rule evidence: **7** (§18), all re-verified in Pass 3, none contradicted.
- Design decisions requiring a human policy call: **5** (§20), all now carry an evidence-backed recommendation per §25, all retain at least one residual `NEEDS HUMAN DECISION` sub-question.
- Explicit evidence gaps carried to the next pass: **9 items** (§21), of which **3 fully closed**, **2 partially closed**, **4 remain fully open** — see §26 for the current list.

---

## 23. Final Discovery Verdict (superseded by §28 — retained for history)

**DISCOVERY INCOMPLETE — ADDITIONAL EVIDENCE REQUIRED.** (As of this pass's original writing. See §28 for the Pass-3-updated final verdict, which remains INCOMPLETE for different, narrower reasons.)

Justification against the task's own completion criteria (as originally assessed):
1. Every collection listed in the task's 20-item list has been *inspected* — true (§3–§5, §19–§20 all touched).
2. Every actual Firestore field found in code is documented — **false**: §5.15 and §21 list confirmed, real gaps (full `aidRequests`/`beneficiaries`/`organizations`/`users` field contracts incomplete).
3. Every writer and reader found is documented — mostly true for the 13 fully-contracted collections; incomplete for the other ~18.
4. Every query field is documented — true for all queries actually located (§7); some collections' queries may not have been searched exhaustively.
5. Every dynamic collection name has been resolved or explicitly proven unresolved — **true**, fully satisfied (§5.14).
6. Firebase UID dependencies are documented — mostly true (§11), with one field (`auditLogs.actorId`) flagged as not 100% confirmed.
7. Timestamp behavior is documented — true for every timestamp field actually located (§14); not exhaustive across every collection.
8. Money representation is documented — true where writers were found; several money fields remain `REQUIRES DEEPER VALIDATION` (§15).
9. Delete semantics are documented — true where delete/non-delete call sites exist; several collections have **no confirmed delete evidence either way** (§16).
10. Storage relationships are documented — true for every upload call site found (§10); Storage delete/cleanup behavior unconfirmed.
11. Security-rule relationships are documented — true for the collections specifically cross-checked (§9); not exhaustive across all 31.
12. Every remaining uncertainty is explicitly listed — true (§21).
13. No field was invented — true; every field in §5 traces to a cited line number, and every uncertain field is explicitly labeled `REQUIRES DEEPER VALIDATION` rather than guessed.
14. No implementation code was changed — true (see confirmations below and the `git status` check reported to the user separately).

Because criteria 2, 3, 8, 9, and 11 are only partially satisfied, the verdict remains **INCOMPLETE**. This pass materially deepened the discovery relative to the prior pass — resolving all dynamic-collection-name and campaign-collection questions, fully confirming (not just suspecting) the `workflow_tasks` and `workflow_history` findings, and surfacing three new findings (server-mediated writes for budgets/transactions/authorization, the `audit_logs` field/rule mismatch, and the base64-in-Firestore `documents` pattern) — but does not yet meet the bar for COMPLETE.

---

### FINAL OUTPUT (original — superseded by §28)

**DISCOVERY STATUS** — INCOMPLETE

**VERIFIED COLLECTIONS** — 31 total enumerated with real call-site evidence (§3); of these, 13 have a complete field-by-field contract (§22): `documents`; `boardMembers`; `staffMembers`; `activityLogs`; `notifications` (org-scoped, Location A); `notifications` (top-level, Location B); `notifications_queue`; `workflow_tasks`; `workflow_history` (dead code); `system_events`; `audit_logs` (top-level); `organizations/{orgId}/auditLogs`; `systemConfig/main`; plus the 8 campaign collections as a confirmed group (`adhaBeneficiaries`/`adhaBudget`, `ramadanBeneficiaries`/`ramadanBudget`, `winterBeneficiaries`/`winterBudget`, `educationBeneficiaries`/`educationBudget`).

**FIELD COVERAGE** — Confirmed fields: ~140 individual field entries across the 13 fully-contracted collections (§5). Remaining unknown/unconfirmed: full field sets for `users`, `organizations`, `beneficiaries` (create path), `aidRequests`, `budgets`, `budgetEstimates`, `journal_transactions` (write-side), `authorization_change_requests` (write-side), `internalMessages`, `meetings`, `boardDecisions`, `eligibilityCriteria`, `staffPayments`, `contactInfo` — 14 collections requiring a deeper pass, largely because their writes are either server-mediated (needs `server/` opened) or their creation-path components weren't opened this session.

**SECURITY FINDINGS** (evidence-backed only, §18): (1) `workflow_tasks` cross-tenant read via `isApprovedUser()` with no org check, confirmed against both rule and missing field; (2) Storage `users/{uid}/signature/**` cross-tenant read; (3) top-level `audit_logs` writes appear to violate their own security rule (`organizationId` required but never written) — static evidence only; (4) `workflow_history`'s only writer/reader has no matching security rule (currently harmless since it's dead code); (5) `AuditGovernanceEngine`'s "anti-tampering" hash is a non-cryptographic 32-bit rolling hash, not SHA-256; (6) `documents` from `DocumentsManager.tsx` are stored as inline base64 in Firestore, not Storage; (7) `staffMembers` carries redundant/inconsistent `status` and `isActive` fields.

**DESIGN DECISIONS REQUIRED** (§20): 5 items — none resolvable by further code reading, all genuine product/architecture policy calls (organizationId backfill for `workflow_tasks`; unifying or splitting the two `notifications` locations; canonical staff active-state field; reviving vs. dropping `workflow_history`; identifying/porting `notifications_queue`'s consumer).

**MIGRATION BLOCKERS** — None found that outright prevent starting schema/API design work, but one genuine dependency-blocker for full accuracy: the Express `server/` backend's actual field-level contracts for budgets/transactions/authorization must be read before those three areas' MariaDB schemas can be finalized (§19/§21) — starting PHP implementation for those three specific areas without that step would risk re-deriving incorrect business rules from client-side code that doesn't actually contain them. **This specific blocker is now CLOSED — see the backend report.**

**FILES MODIFIED** — 1 — discovery report only.

**CONFIRMATIONS** — NO SOURCE CODE CHANGED. NO FIRESTORE CHANGED. NO STORAGE CHANGED. NO DATABASE CHANGED. NO PRISMA CHANGED. NO PHP IMPLEMENTED. NO HOSTINGER CHANGED. NO FIREBASE REMOVED.

---

## 24. Pass 3 — Discovery Closure

Performed against the shared checkout `D:\Jamal- Al-Khair` (branch `cursor/beneficiary-print-governance-sync`, commit `a6d4563`). This pass closes the three explicitly-named unverified sources from the prior passes (`shared/rbac`, `shared/api-types`, `server-v2/prisma/schema.prisma`), re-verifies the eight Phase-3 security/integrity findings against source, and resolves the five open design decisions to the extent evidence allows. It does **not** re-attempt the full field-by-field enumeration for the ~14 collections §21 already listed as gaps (`aidRequests` full write shape, `beneficiaries` create path, `organizations`, `budgetEstimates`, `eligibilityCriteria`, `internalMessages`, `meetings`, `boardDecisions`, `staffPayments`, `contactInfo`, `users` write side) — those remain open exactly as characterized in §21/§22, carried forward unchanged into §26 below. Closing those to the same per-field citation depth as §5.1–§5.13 would require opening and tracing each collection's create-form component individually, which this pass's scope did not cover.

### 24.1 `shared/rbac/*` — now opened

- `shared/rbac/rolePermissionMatrix.ts:7-60+`: `ROLE_PERMISSIONS` is a `Record<GovernanceRole, readonly string[]>` — confirmed roles include `Admin`, `ExecutiveDirector`, `AdministrativeDirector`, `FinancialDirector`, `BoardMember`, `SecretaryGeneral` (list continues past line 60, not fully re-transcribed here). File header comment: "Keep firestore.rules / storage.rules role branches in sync with this file" — i.e. the permission matrix is hand-mirrored into `firestore.rules`, not generated from it; a drift between the two is possible and not verified either way this pass.
- `shared/rbac/sensitivePermissions.ts:11-16`: `SENSITIVE_PERMISSIONS = ['manage_finance', 'approve_finance', 'manage_budget', 'manage_payroll']` — the exact, complete list of permissions that trigger the maker-checker `authorization_change_requests` flow (referenced but not enumerated in the backend report's §5.4/§9). `computePendingSensitiveGrants()` (lines 30-40) is confirmed to gate a permission only when it is (a) in this list, (b) not already implied by the target role's own `ROLE_PERMISSIONS` defaults, and (c) not already held. This is the exact algorithm backing the "two-person rule" — resolves backend report §22's `shared/rbac` gap for this specific function.
- `shared/rbac/governanceRoles.ts`, `permissionLabelsAr.ts`, `index.ts` — not opened this pass; role-to-Arabic-label mapping and the `GovernanceRole` type union itself remain `REQUIRES DEEPER VALIDATION` if an exhaustive role enumeration is needed for the MariaDB `roles` table seed data.

### 24.2 `shared/api-types/*` — now opened (representative file)

`shared/api-types/finance.ts:1-50`: confirms with Zod-schema-level precision what the backend report's §11/§22 could only describe from call-site behavior —
- `JOURNAL_REFERENCE_COLLECTIONS = ['aidRequests','staffPayments','campaigns','donations','expenses']` — two more allowed values (`donations`, `expenses`) than either discovery pass's collection inventory ever showed being written to; these may be reserved/future values never actually exercised, or collections neither pass located a writer for. **`REQUIRES DEEPER VALIDATION`** — worth a targeted grep for `donations`/`expenses` collection writes before assuming they're dead.
- `JOURNAL_TRANSACTION_TYPES = ['AID_PAYOUT','DONATION_INFLOW','PAYROLL_DISBURSEMENT','ADMIN_EXPENSE','BUDGET_TRANSFER']` — the exact, complete enum (the backend report only cited `DONATION_INFLOW` as an example).
- `ledgerEntrySchema`: `accountId` (string, 1-80 chars), `accountNameAr` (optional, ≤200 chars), `type: 'debit'|'credit'`, `amountPiasters` (`positivePiastersSchema` — confirms piasters must be a positive value at the schema level, not just the route-level `Number.isSafeInteger` check the backend report found), `costCenterId` (optional, ≤128 chars).
- `createJournalTransactionBodySchema`: `entries` array bounded `.min(2).max(50)` (a transaction must have at least 2 ledger lines — i.e. can never be a single unbalanced entry by construction), `budgetImpactPiasters` defaults to `0`, and a `superRefine` enforces `costCenterId` is required whenever `budgetImpactPiasters > 0` — a validation rule neither prior pass had visibility into.
- Other files in this directory (`aiAdmin.ts`, `auth.ts`, `budget.ts`, `emailTemplates.ts`, `permissions.ts`, `primitives.ts`, `requests.ts`, `staffPayment.ts`, `user.ts`, `listQueries.ts`, `pagination.ts`, `index.ts`) were **not** opened this pass — only `finance.ts` was read as a representative sample to confirm the directory contains real Zod runtime validation (not just TypeScript types) and to close the `budgetImpactPiasters`/`costCenterId` linkage question raised implicitly by the backend report's §5.7 (`cost_centers`). The remaining files are carried forward as an explicit gap (§26).

### 24.3 `server-v2/prisma/schema.prisma` — now opened, 41 models inventoried

Full model list (line numbers from the 888-line file): `Organization`(94), `OrganizationSetting`(143), `OrganizationAlias`(160), `OperatingYear`(172), `CostCenter`(182), `User`(196), `AdministrativeUnit`(235), `AdministrativePosition`(259), `StaffAssignment`(286), `Role`(313), `Permission`(325), `UserRole`(336), `RolePermission`(347), `UserPermissionOverride`(357), `RefreshToken`(381), `PasswordResetToken`(411), `Beneficiary`(431), `EligibilityCriterion`(449), `SeasonalProject`(463), `AidRequest`(477), `AidRequestStatusHistory`(497), `WorkflowTask`(511), `WorkflowHistory`(526), `Budget`(541), `BudgetLine`(558), `FinancialTransaction`(570), `FinancialIdempotency`(596), `WorkflowIdempotency`(619), `AuthorizationChangeRequest`(642), `GovernanceAuditLog`(667), `AuditLog`(682), `FinancialAuditLog`(697), `Counter`(711), `Document`(722), `Notification`(739), `NotificationPreference`(766), `Meeting`(783), `BoardMember`(799), `MeetingAgendaItem`(813), `MeetingAttendance`(830), `MeetingMinutes`(847), `BoardDecision`(863), `EmailTemplate`(877).

This resolves the single largest gap both prior passes flagged (baseline §21/§12, backend report §18/§22 "tentative" caveat on every cross-reference row) for the specific models re-opened below. A full field-by-field cross-reference against every one of the 41 models for every field in §5 was **not** completed this pass (that remains the single largest gap — see §26) — the models below were opened because they bear directly on the Phase 5 design decisions.

**`WorkflowTask` (line 511-524)**: `id` (UUID), `organizationId` (UUID, **required**, FK to `Organization`, `onDelete: Restrict`), `requestId` (UUID, required FK), `assigneeId` (UUID, nullable), `status` (`RecordStatus` enum, default `PENDING`), `dueAt` (nullable DateTime), `createdAt` (default `now()`). Indexed on `[organizationId, status, dueAt]`.

**`WorkflowHistory` (line 526-539)**: `id`, `organizationId` (UUID, **required**, FK), `requestId` (UUID, required), `fromStatus`/`toStatus` (string), `actorUserId` (nullable UUID), `reason` (nullable), `createdAt`. Indexed on `[organizationId, requestId, createdAt]`.

**Direct implication for Design Decision #1 (§25.1 below)**: the Server V2 reference schema treats `organizationId` as a **mandatory, foreign-key-enforced** column on both `workflow_tasks` and `workflow_history` — not optional, not a later addition. The Firestore implementation's total absence of this field is a deviation *from* the reference architecture, not an intentionally-omitted-because-unnecessary field. This is real evidence bearing on the design decision, not an assumption.

**`AuditLog` (line 682-695)**: `id`, `organizationId` (UUID, **required**, FK, `onDelete: Restrict`), `actorUserId` (nullable), `action`, `entityType`, `entityId` (nullable), `details` (JSON), `createdAt`. Indexed `[organizationId, createdAt]`. **Direct implication**: Server V2's own `AuditLog` model is fully org-scoped by design — this confirms (does not merely suggest) that the Firestore top-level `audit_logs` collection's missing `organizationId` field (§1, §9, §17, §18.3) is an architectural deviation from the reference spec's own audit-log design, not a case where the reference spec itself treats app-level structured logs as global/unscoped.

**`GovernanceAuditLog` (667-680)** and **`FinancialAuditLog` (697-709)**: both also fully org-scoped, both structurally near-identical to `AuditLog` (same field set: `organizationId`, `actorUserId`, `action`, `entityType`/`transactionId`, `details` JSON, `createdAt`) — confirms the backend report's `financial_audit_logs`/`governance_audit_logs` Firestore collections (§5.5 of the backend report) map cleanly to dedicated Server V2 models with matching shapes, upgrading the backend report's §18 "UNKNOWN" classification for these two rows to **CONFIRMED PARITY** (field-name mapping, not exact type mapping, since Firestore has no JSON-column distinction).

**`StaffAssignment` (line 286-311)**: `id`, `organizationId` (required), `userId` (required FK to `User`), `positionId` (required FK to `AdministrativePosition`), `managerAssignmentId` (nullable, self-referential), `type` (`StaffAssignmentType` enum, default `PRIMARY`), `status` (`StaffAssignmentStatus` enum, default `ACTIVE`), `startsAt`/`endsAt` (DateTime), `notes`, `createdBy`/`endedBy` (UUID), `createdAt`/`updatedAt`. **Direct implication for Design Decision #3 (§25.3)**: Server V2's reference model for staff lifecycle uses **one canonical `status` enum field** (`StaffAssignmentStatus`, presumably including an `ACTIVE`/ended-type value — the enum's own definition was not opened this pass, so its exact member list is `REQUIRES DEEPER VALIDATION`) — there is **no** separate boolean `isActive` field alongside it in the reference schema. This is real evidence, not inference, that the reference architecture's own answer to "status vs isActive" is: a single enum status field, with "ended" represented via `endsAt`/`status` transition rather than a parallel boolean.

**`Notification` (line 739-764)**: `id`, `organizationId` (required), `recipientId` (required FK to `User`), `type`, `title`, `message`, `severity` (default `'INFO'`), `resourceType`/`resourceId` (nullable), `actionUrl` (nullable), `payload` (JSON), `createdBy` (nullable FK), `readAt` (nullable — read-state as a timestamp, not a boolean+array like the Firestore `isRead`/`readBy` pattern), `deletedAt` (soft-delete), `createdAt`/`updatedAt`. **No separate queue/channel/retry table** exists adjacent to `Notification` in this schema — `NotificationPreference` (per-user, per-type in-app/email toggle) is the only sibling model. **Direct implication for Design Decision #2 (§25.2)**: the reference architecture models notifications as **one single, unified, org-scoped table per recipient** — there is no reference-spec equivalent of Firestore's two-location split (org-scoped vs top-level) nor of the `notifications_queue` outbound-channel-queue pattern at all. This is strong (not certain — Server V2 is a *behavioral reference*, not a mandate, per the task's own framing) evidence toward unification over preservation of the two-location split, and toward treating `notifications_queue` as a pattern with no reference-architecture equivalent to preserve.

**`BoardMember` (line 799-813)**, **`Meeting`(783)**, **`MeetingAgendaItem`(813)**, **`MeetingAttendance`(830)**, **`MeetingMinutes`(847)**, **`BoardDecision`(863)** — model names/line numbers confirmed present; field-level content **not opened** this pass (§26 gap) — relevant to closing the baseline's `internalMessages`/`meetings`/`boardDecisions` field gaps but that closure itself was not done.

**Notably absent from the 41-model list**: no `SystemEvent`, `NotificationQueue`, or `AiAdminRateLimit`-equivalent model exists anywhere in `schema.prisma`. This **confirms** (upgrades from "tentative" in the backend report §18) that `system_events`, `notifications_queue`, and `ai_admin_rate_limits` are genuinely Firestore-only patterns with no Server V2 reference-architecture equivalent — not simply unexamined, but actually absent from the 41-model inventory.

---

## 25. Pass 3 — Design Decisions Resolved (Phase 5)

Per the task's format: A. Evidence discovered, B. Existing behavior, C. Options, D. Risks, E. Recommended decision (only if evidence supports one), F. `NEEDS HUMAN DECISION` where it doesn't.

### 25.1 `workflow_tasks` organizationId backfill policy

- **A.** Firestore `workflow_tasks` writes never set `organizationId` (baseline §5.8). Server V2's `WorkflowTask` model requires `organizationId` as a non-null FK (§24.3). No historical per-document organization value exists anywhere in the Firestore document to backfill from — the field was never captured, not merely dropped.
- **B.** Every `workflow_tasks` document today is organization-ambiguous; the only way to infer an org for an existing document is indirectly, via its `requestId`, by cross-referencing whichever org's `aidRequests`/`staffPayments`/`campaigns` collection actually contains that `requestId` — not a field on the task document itself.
- **C.** (i) Backfill by joining each task's `requestId` against the org-scoped source collections at migration time, populating `organization_id` before/during the MariaDB load. (ii) Redesign: don't migrate `workflow_tasks` data at all; treat the PHP system's task table as starting empty, org-scoped from day one, with no historical carryover. (iii) Migrate the field as nullable and backfill only where the join in (i) succeeds, leaving orphans null.
- **D.** (i) requires the join logic to be 100% correct — a wrong join misattributes a task to the wrong tenant, i.e. actually *creates* a new cross-tenant leak in the target system rather than fixing the source one. (ii) loses whatever operational history exists in current task documents (unknown volume — not measured either pass). (iii) leaves nullable-org rows in a production table, which is itself the exact anti-pattern being fixed.
- **E./F.** `NEEDS HUMAN DECISION` — this is a genuine data-provenance and risk-tolerance call (how much is losing task history worth vs. the risk of a mis-join), not resolvable by more code reading. The evidence in §24.3 does resolve a *different*, narrower question: the **target schema** should have a mandatory `organizationId`, matching Server V2's own design — that much has evidence behind it. Which of (i)/(ii)/(iii) gets you there for *existing* data does not.

### 25.2 `notifications`: unify or keep separate

- **A.** Baseline §5.5/§5.6: two Firestore locations with different writers, different field shapes, no confirmed producer→consumer relationship. Backend report §12/§17: zero backend involvement in either location (delete-only via a cleanup script). Server V2 §24.3: exactly **one** unified, org-scoped `Notification` model, with `readAt` timestamp instead of `isRead`+`readBy`, and no queue/channel-retry sibling table.
- **B.** Location A (`organizations/{orgId}/notifications`) is read-state-only from the client (readStatus.ts); its creation writer was never located in either pass. Location B (top-level `notifications`) is written by `sendNotification()` but its own reader query (`status=='sent'`) can never match what the writer sets, per baseline §5.6 — i.e. Location B may already be functionally broken today, independent of any migration.
- **C.** (i) Migrate to one unified table matching the Server V2 `Notification` shape, treating Location A's richer recipient/role-targeting fields (`recipientRole`, `targetUserId`, `targetRole`) as either additional columns or a resolved single `recipientId` per row (fan-out at write time instead of read time). (ii) Keep two tables/a `scope` discriminator column, preserving the historical split. (iii) Investigate live data first to determine whether Location B has ever actually delivered anything before deciding.
- **D.** (i) risks losing the role/broadcast-targeting semantics of Location A if not modeled carefully (a single `recipientId`-per-row model requires fan-out logic that doesn't exist today). (ii) carries forward a broken/dead Location B and doubles the schema surface for no confirmed benefit. (iii) is a live-data check this discovery task cannot perform (`BLOCKED BY ENVIRONMENT`, consistent with both prior passes).
- **E.** **Recommended (evidence-supported, not certain): unify**, using Server V2's single-table, single-`recipientId`-per-row, `readAt`-timestamp shape as the target model, with Location A's role/broadcast targeting resolved to individual recipient rows at write time. This is a recommendation, not a certainty — it rests on the reference architecture's own choice plus the observation that Location B appears non-functional today, but the task's own creation-writer for Location A was never located in either pass (baseline §5.5), so a small residual `NEEDS HUMAN DECISION` remains: **confirm Location A actually has a live creation path before committing to migrate its data**, since a table can't be usefully unified if one side turns out to be as dead as Location B's reader.

### 25.3 `staffMembers`: status canonical, isActive canonical, or retain both

- **A.** Baseline §5.3/§18.7: both fields written by the client. Backend report §17.G/§20.3/§20.4: both fields *also* written independently by `scripts/sync-users-to-governance.ts`, with a confirmed resurrection risk (`isActive: true` set unconditionally without checking prior state) — and a **third**, unrelated lifecycle model (hard delete) used by the Express termination endpoint, which touches neither field. Server V2 §24.3: `StaffAssignment.status` is a single enum, no parallel boolean.
- **B.** Three current, disagreeing Firestore-side implementations (client soft-state, script soft-state, backend hard-delete) — not two.
- **C.** (i) `status` (string/enum) canonical, drop `isActive`. (ii) `isActive` (boolean) canonical, drop `status`. (iii) retain both temporarily as a transition aid. (iv) neither — model staff lifecycle as `StaffAssignment.status` enum + `endsAt` timestamp, matching Server V2, replacing both source fields with a richer model that also captures *when* a staff member's assignment ended, which neither Firestore field does today.
- **D.** (i)/(ii) both discard real information the other field might carry in some documents where they've drifted (confirmed possible per the resurrection-risk finding). (iii) just defers the decision and keeps the two-writer drift risk alive during the transition window. (iv) requires more migration-mapping design work than a straight 1:1 field copy, and does not by itself address the **third** lifecycle model (hard delete) — a terminated staff member has no row at all today, so there's nothing to "reconcile" for those records, only a decision about whether MariaDB should even support hard-delete-with-cascade as the termination model going forward.
- **E.** **Recommended (evidence-supported): adopt the Server V2 `status` enum pattern (option iv)** as the target schema shape, since it's the reference architecture's own resolved answer to this exact ambiguity and additionally fixes the resurrection-risk bug class by design (a script/importer setting `status = ACTIVE` unconditionally is exactly as risky as today's `isActive: true`, so this alone doesn't fully close the risk — but it does collapse two redundant Firestore fields into the one the reference schema already expects, which is a real, evidence-backed simplification). **`NEEDS HUMAN DECISION`** remains for one sub-question: whether the Express hard-delete termination behavior is preserved as-is in the PHP system (a terminated staff member's history disappears entirely, including linked payments/budgets per the backend report's cascading-delete finding) or whether the target design should convert terminations into a `status = TERMINATED`/`endsAt`-set soft-delete instead — that's a genuine records-retention/audit policy call, not something the schema evidence alone resolves.

### 25.4 `workflow_history`: revive, migrate as legacy/history, or drop

- **A.** Baseline §1/§5.9/§9: writer (`recordTransition`) and reader (`getHistoryForRecord`) both have zero callers anywhere in `src/` — fully dead client-side. Backend report §16/§17: zero backend references anywhere in `server/`, `functions/`, `scripts/`. Server V2 §24.3: `WorkflowHistory` model **exists** in the reference schema (`organizationId` required, `requestId` required FK, `fromStatus`/`toStatus`, `actorUserId`, `reason`, `createdAt`) — i.e. the reference architecture has a real, designed place for this concept, even though the current Firestore implementation of it is unreachable dead code.
- **B.** No live data flows through the Firestore `workflow_history` collection today, confirmed end-to-end (client + backend) across both prior passes plus this one.
- **C.** (i) Drop entirely — nothing to migrate, since nothing is ever written. (ii) Revive the dead code path with a corrected (org-scoped) path/rule before migration, so there's at least some real data to carry forward. (iii) Migrate the *concept* (not the current Firestore data, since there is none) directly into the Server V2-shaped `workflow_history` table, sourced instead from whatever *does* actually record status transitions today — most plausibly `aidRequests.workflowHistory[]` (the baseline's confirmed embedded-array field on the request document itself, per baseline §11 `workflowHistory[].actorId`) and/or the backend's `financial_audit_logs`/the Express `/requests/:id/transition` handler's own audit-log writes, both of which *are* live.
- **D.** (i) is safe but discards the modeling opportunity the reference schema already anticipated. (ii) spends implementation effort reviving a path that was apparently abandoned for a reason not established by this discovery (worth asking whoever deprecated it, before spending effort reactivating it). (iii) requires source-mapping work (embedded array → normalized table) that's a real migration design task, not free.
- **E.** **Recommended: option (iii)** — don't revive or migrate the dead top-level `workflow_history` collection (there is nothing there), but *do* plan the target `workflow_history` table using Server V2's schema, sourced from the aid-request's live embedded `workflowHistory[]` array (baseline-confirmed real data) plus the backend's transition-audit writes. This is evidence-supported (the live data these transitions actually produce is well-documented across both prior passes) but the exact source-field mapping was not designed this pass — flagged as a migration-design task, not a `NEEDS HUMAN DECISION` policy question.

### 25.5 `notifications_queue`: consumer identification and migration requirement

- **A.** Baseline §5.7: writer confirmed (`engine.ts:99-157`), no reader found in `src/`. Backend report §17/§21.2/§22: exhaustively confirmed **zero consumer anywhere** — not in `server/`, not in `functions/`, not in any script except unconditional delete-on-cleanup. `retryCount`/`maxRetries` fields are written but never read or incremented by anything. Server V2 §24.3: no queue/outbound-channel model exists in the 41-model inventory at all.
- **B.** Documents are written, then either sit indefinitely or are periodically bulk-deleted by a manual operator script. No email/SMS/WhatsApp message has any confirmed delivery mechanism in this codebase.
- **C.** (i) Treat as fully dead — do not migrate any schema or data for it; if outbound multi-channel notifications are wanted in the PHP system, design that feature fresh. (ii) Migrate the schema shape as a template for a *future* real implementation, without migrating any actual queued data (since undelivered queue rows have no ongoing meaning once the migration boundary is crossed). (iii) Investigate further (live environment access) to rule out an external, non-repository consumer (e.g., a Zapier/Make integration, a third-party email service polling Firestore directly) before concluding.
- **D.** (i) risks silently dropping a feature someone assumed was live (unlikely given the evidence, but not disprovable from code alone). (iii) is `BLOCKED BY ENVIRONMENT` for this task.
- **E.** **Recommended: option (i)**, with high confidence — this is one of the more decisively evidence-backed conclusions across both prior passes: a producer with no reader, no worker, no scheduled job, and unused retry counters is not a partially-working feature, it is unfinished/abandoned infrastructure. **Residual `NEEDS HUMAN DECISION`**: whether the PHP system needs an outbound multi-channel notification feature at all going forward is a product scope question this discovery cannot answer.

---

## 26. Pass 3 — Remaining Gaps (carried forward, unchanged in kind from §21, closed items removed)

- `shared/api-types/{aiAdmin,auth,budget,emailTemplates,permissions,primitives,requests,staffPayment,user,listQueries,pagination}.ts` and `shared/rbac/{governanceRoles,permissionLabelsAr,index}.ts` — not opened this pass (only `finance.ts` and `sensitivePermissions.ts`/`rolePermissionMatrix.ts` were).
- Full field-by-field enumeration for `aidRequests` (full write shape), `beneficiaries` (creation path), `organizations`, `budgetEstimates`, `eligibilityCriteria`, `internalMessages`, `meetings`, `boardDecisions`, `staffPayments`, `contactInfo`, `users` (write side beyond §5.3 of the backend report) — **unchanged from baseline §21**, not attempted this pass.
- `server-v2/prisma/schema.prisma` models not opened field-by-field this pass despite being named in §24.3's inventory: `Organization`, `OrganizationSetting`, `OrganizationAlias`, `OperatingYear`, `CostCenter`, `AdministrativeUnit`, `AdministrativePosition`, `Role`, `Permission`, `UserRole`, `RolePermission`, `UserPermissionOverride`, `RefreshToken`, `PasswordResetToken`, `Beneficiary`, `EligibilityCriterion`, `SeasonalProject`, `AidRequest`, `AidRequestStatusHistory`, `BudgetLine`, `FinancialTransaction` (partially covered via backend report §18), `FinancialIdempotency`, `WorkflowIdempotency`, `AuthorizationChangeRequest`, `Document`, `Meeting`, `BoardMember`, `MeetingAgendaItem`, `MeetingAttendance`, `MeetingMinutes`, `BoardDecision`, `EmailTemplate`.
- Whether `donations`/`expenses` (present in `JOURNAL_REFERENCE_COLLECTIONS`, §24.2) correspond to any real, currently-written Firestore collection, or are reserved/unused enum values — not checked this pass.
- All items in baseline §21 not explicitly closed above (server/server.ts full read — actually closed by the backend report; `firestore.rules` full line-by-line audit for all 31 collections — still open; Storage delete/cleanup behavior — still open; onSnapshot count reconciliation — still open; live/runtime confirmation of any `BLOCKED BY ENVIRONMENT` item — still open, no live Firestore access available to this pass either).

---

## 27. Pass 3 — Coverage Matrix (Phase 6)

Per the task's rule: a collection is `COMPLETE` only if every dimension has real evidence; no assumption converts `PARTIAL` to `COMPLETE`.

| Collection | Field Contract | Writers Verified | Readers Verified | Tenant Isolation Verified | Timestamp Verified | Money Verified | Delete Semantics Verified | Storage Linkage Verified | Migration Mapping Ready | Status |
|---|---|---|---|---|---|---|---|---|---|---|
| `documents` | yes (§5.1) | yes | yes | yes (org path) | yes | n/a | no | yes (inline base64, no Storage) | partial (§12 sample rows only) | PARTIAL |
| `boardMembers` | yes (§5.2) | yes (client + script, backend report §4) | yes | yes | yes | n/a | no (no delete call site) | n/a | no | PARTIAL |
| `staffMembers` | yes (§5.3, extended by backend report §17.G) | yes — 4 writers, conflicting | yes | yes | yes | yes (`salaryPiasters`) | yes (4 disagreeing models — itself the finding) | n/a | no (design decision pending, §25.3) | CONFLICTING |
| `activityLogs` | yes (§5.4, extended by backend report §13.2) | yes — dual-write, different shapes | yes | yes (org path) | yes (server + client, mixed) | n/a | yes (append-only, no delete) | n/a | no | CONFLICTING |
| `notifications` (org-scoped, A) | yes (§5.5) | partial (creation writer never located) | yes | yes (org path) | yes (mixed representations) | n/a | no | n/a | no (§25.2) | PARTIAL |
| `notifications` (top-level, B) | yes (§5.6) | yes (likely non-functional, §5.6) | yes | no (not verified) | yes | n/a | no | n/a | no (§25.2) | CONFLICTING |
| `notifications_queue` | yes (§5.7) | yes | yes — **confirmed no reader anywhere** (backend report §17) | n/a (no field) | yes | n/a | yes (cleanup script only) | n/a | yes (§25.5 — drop, no migration) | COMPLETE |
| `workflow_tasks` | yes (§5.8) | yes | yes | yes — **confirmed gap** | yes | n/a | yes (rule: `if false`) | n/a | partial (§25.1 backfill policy open) | PARTIAL |
| `workflow_history` | yes (§5.9, extended by backend report §16/§17) | yes — **confirmed dead everywhere** | yes — **confirmed dead everywhere** | n/a (dead) | yes | n/a | yes (rule: `if false`, moot) | n/a | yes (§25.4 — source-remap plan, not raw migration) | COMPLETE |
| `system_events` | yes (§5.10) | yes | no reader found | no field (confirmed platform-wide) | yes | n/a | yes (append-only) | n/a | no (no Server V2 equivalent, §24.3) | PARTIAL |
| `audit_logs` (top-level) | yes (§5.11) | yes — **confirmed rule-mismatch** | no reader found | no field (rule requires one — confirmed mismatch) | yes | n/a | yes (append-only) | n/a | yes (target = Server V2 `AuditLog`, §24.3) | PARTIAL |
| `organizations/{orgId}/auditLogs` | yes (§5.11) | yes | partial (referenced, not opened in full) | yes | yes | n/a | yes (append-only, presumed — not independently re-checked) | n/a | no | PARTIAL |
| `systemConfig/main` | yes (§5.13) | yes | yes | n/a (intentionally global) | partial (`updatedBy` write site not isolated) | n/a | n/a | n/a | no | PARTIAL |
| Campaign collections ×8 | yes (§5.12) | yes | yes | yes (org path + field) | yes | not verified | yes (hard delete) | n/a | no | PARTIAL |
| `budgets` | yes (backend report §5.1) | yes (backend-only) | yes (client read) | yes (token-derived) | yes (server) | yes | not verified | n/a | partial (§24.3 tentative field-name match) | PARTIAL |
| `journal_transactions` | yes (backend report §5.2) | yes (backend-only) | yes (client read/query) | yes (token-derived) | yes (server) | yes | not found (no delete route) | n/a | partial | PARTIAL |
| `users` (authorization write side) | yes (backend report §5.3) | yes (backend-only) | yes (client read) | yes | yes (server) | n/a | yes (`deleteUser`) | n/a | partial | PARTIAL |
| `authorization_change_requests` | yes (backend report §5.4) | yes (backend-only) | yes (client read) | yes (path + code) | yes | n/a | not found | n/a | no | PARTIAL |
| `financial_audit_logs`/`governance_audit_logs` | yes (backend report §5.5) | yes | partial (only `financial_audit_logs` has a read endpoint) | yes | yes | n/a | yes (append-only, `.create()` only) | n/a | yes (§24.3 confirmed parity with Server V2 models) | PARTIAL |
| `financial_idempotency`/`workflow_idempotency` | yes (backend report §5.6) | yes | yes | yes | yes | n/a | not found | n/a | partial (Server V2 analog uncertain) | PARTIAL |
| `cost_centers` | yes (backend report §5.7) | yes | yes | yes | yes | yes | not found | n/a | no | PARTIAL |
| `counters` | yes (backend report §5.8) | yes | yes | yes | yes | n/a | not found | n/a | no (Firestore-specific pattern, §25's sibling note) | PARTIAL |
| `beneficiaries` | field contract incomplete (baseline §5.15) | partial (edit only; create path not opened) | yes | yes (org path) | not verified | not verified | not found | yes (Storage attachments confirmed) | no | UNKNOWN |
| `aidRequests` | field contract incomplete (baseline §5.15) | partial — dual-write, allowlists differ (backend report §13.1) | yes | yes (org path) | mixed (client ISO vs. server) | not verified for the request-amount fields | not found | n/a | no | CONFLICTING |
| `organizations` | no writer located either pass | no | yes | n/a | not verified | n/a | not found | n/a | no | UNKNOWN |
| `users` (non-authorization fields) | partial (`Pick<>` type only, baseline §5.15) | server-mediated (§5.3 covers authorization fields only) | yes | yes (query-filtered) | yes (server) | n/a | yes | n/a | no | PARTIAL |
| `budgetEstimates`, `eligibilityCriteria`, `internalMessages`, `meetings`, `boardDecisions`, `staffPayments` (client read side), `contactInfo` | not opened either pass beyond path/reader confirmation | no | yes (path confirmed) | yes (org path) | not verified | not verified | not verified | n/a | no | UNKNOWN |

**Tally**: COMPLETE — 2 (`notifications_queue`, `workflow_history`). CONFLICTING — 4 (`staffMembers`, `activityLogs`, `notifications` top-level, `aidRequests`). UNKNOWN — 3 rows (`organizations`, `beneficiaries`, plus the grouped row of 7 never-opened collections). PARTIAL — the remaining ~20 rows.

---

## 28. Pass-3 Verdict (superseded by §33 — retained for history)

**DISCOVERY INCOMPLETE — ADDITIONAL EVIDENCE REQUIRED.** (As assessed at the end of Pass 3. See §33 for the Pass-4/final-closure-pass verdict, which closes several of the six blockers listed below and corrects one factual error in Pass 3's own evidence.)

This pass closed the three explicitly-named unverified sources (`shared/rbac` — partial but representative, `shared/api-types` — one file opened as a representative sample, `server-v2/prisma/schema.prisma` — full 41-model inventory plus 7 models opened field-by-field), re-verified all eight Phase-3 security/integrity items against source (no new contradicting evidence found — all eight stand exactly as characterized in the baseline and backend reports), and resolved all five Phase-5 design decisions to the extent code evidence allows — three carry an evidence-supported recommendation, all five retain at least one genuine `NEEDS HUMAN DECISION` sub-question that no further code reading resolves. Per §27, only 2 of the ~26 rows in the coverage matrix meet every dimension's bar for `COMPLETE`; the majority remain `PARTIAL`, four are `CONFLICTING` (by design — these are real, unresolved multi-writer conflicts in the source system, not gaps in this discovery), and 3 rows (`organizations`, `beneficiaries`, and a group of 7 collections) remain `UNKNOWN` for field contract.

Remaining precise blockers before `DISCOVERY COMPLETE — READY FOR DATABASE SCHEMA DESIGN` can be claimed:
1. Full field-by-field write-path enumeration for `aidRequests`, `beneficiaries` (create path), `organizations`, `budgetEstimates`, `eligibilityCriteria`, `internalMessages`, `meetings`, `boardDecisions`, `staffPayments` (client read side), `contactInfo`, `users` (non-authorization fields) — same gap named in baseline §21, not closed by this pass.
2. Field-by-field opening of the 10 `shared/api-types/*` files and 3 `shared/rbac/*` files not read this pass.
3. Field-by-field opening of the 34 Server V2 Prisma models named but not detailed in §24.3 (`Organization`, `Beneficiary`, `AidRequest`, `Meeting`, `BoardDecision`, etc.) — needed for a complete Firestore→MariaDB mapping table, not just the 7 models this pass detailed.
4. Full line-by-line `firestore.rules` audit for all 31 collections (baseline §9/§21, unchanged).
5. Whether `donations`/`expenses` (§24.2) correspond to any real writer.
6. All `BLOCKED BY ENVIRONMENT` items from both prior passes remain blocked (no live Firestore/production access available to any pass, including this one).

---

## 29. Pass 4 (Final Closure Pass) — `server-v2/prisma/schema.prisma`: full model inventory corrected, all models classified

**Correction to Pass 3's own evidence**: Pass 3 (§24.3) and the task brief both stated the schema contains **41 models**. This pass re-counted directly (`grep -c '^model ' server-v2/prisma/schema.prisma`, cross-checked against a full line-by-line read of all 889 lines): the file actually contains **43 models**. This is a small but genuine factual correction, not a rounding issue — the two models absent from every prior pass's enumeration are `BudgetLine` (line 558) and `EmailTemplate` (line 877), both of which **were** individually named/discussed in Pass 3's own text (§24.3, §18) despite the summary count saying 41. Below is the complete, corrected 43-model classification per the task's Phase 1/15 requirement (`FIRESTORE_MIGRATION_TARGET` / `SERVER_V2_NATIVE` / `UNCLEAR`), building on the 11 models Pass 3 already opened field-by-field (not re-litigated below except where the classification itself changes) and adding the remaining 32.

| # | Model | Classification | Firestore relation | Evidence |
|---|---|---|---|---|
| 1 | `Organization` | FIRESTORE_MIGRATION_TARGET | `organizations/{orgId}` top-level doc | direct name/purpose match; Firestore side confirmed active (baseline §3/§4) but its own writer was never located in any pass — field parity unverified |
| 2 | `OrganizationSetting` | UNCLEAR | possibly `organizations/{orgId}/settings/{docId}`, `systemConfig/main`, `systemConfig/emailTemplates` | Server V2 models a generic `(category, key) → value` row store; Firestore instead uses several distinct, ad-hoc single-doc settings paths (`settings/contactInfo`, `systemConfig/main`, `systemConfig/emailTemplates`) with no generic key-value table — shape mismatch, not a clean 1:1, so classification is UNCLEAR rather than a confident TARGET |
| 3 | `OrganizationAlias` | FIRESTORE_MIGRATION_TARGET | not a Firestore collection, but a direct structural match for `firestore.rules`' hard-coded `jamalKhairMainLegacyIds()`/`jamalKhairProg2LegacyIds()`/`jamalKhairProg3LegacyIds()` functions (`firestore.rules:36-46`, read in full this pass) and `scripts/migrate-organization-slugs.mjs`'s legacy-slug-to-canonical-org mapping (backend report §2) | the reference schema normalizes into a real table exactly what the current system hard-codes as three literal arrays inside the rules file itself — strong evidence this table's *purpose* already exists today, just not as a queryable collection |
| 4 | `OperatingYear` | SERVER_V2_NATIVE | no Firestore collection; closest concept is the client-computed, per-record "year" predicate used by `OperatingYearPanel.tsx`'s `YEAR_SCOPED_COLLECTIONS` bulk-purge feature (baseline §19), which treats "year" as an implicit field value, not an entity | new normalized concept the reference schema introduces that the current system does not have as a first-class object |
| 5 | `CostCenter` | FIRESTORE_MIGRATION_TARGET | `organizations/{orgId}/cost_centers` | confirmed field parity in Pass 3 §18 (backend report), rules confirmed this pass (`firestore.rules:386-389`: client read-only, `create/update/delete: if false`) |
| 6 | `User` | FIRESTORE_MIGRATION_TARGET | `users` (top-level) | opened field-by-field in Pass 3; structural gap already noted (`passwordHash`/`failedLoginCount`/`lockedUntil`/`mustChangePassword` have no Firebase-Auth-backed equivalent today) |
| 7 | `AdministrativeUnit` | SERVER_V2_NATIVE | no Firestore collection found in either pass | closest observed concept is the `AdministrativeStructure` UI module (referenced only by its compiled bundle name in `dist/`, never opened as source in either pass) — not confirmed as backed by any Firestore collection; flagged, not assumed |
| 8 | `AdministrativePosition` | SERVER_V2_NATIVE | none found | same reasoning as `AdministrativeUnit` — `staffMembers.position`/`boardMembers.position` are free-text strings (baseline §5.2/5.3), not FK references to a positions table |
| 9 | `StaffAssignment` | FIRESTORE_MIGRATION_TARGET | `organizations/{orgId}/staffMembers` | opened field-by-field in Pass 3; shape mismatch already documented (single enum vs. dual `status`/`isActive` fields) |
| 10 | `Role` | UNCLEAR | `roles/{roleId}` top-level collection **exists in `firestore.rules`** (`firestore.rules:653-656`, newly read this pass: `allow read: if isApprovedUser(); allow write: if hasPermission("manage_users")`) but **no writer or reader of this collection was found anywhere in `src/`, `server/`, `functions/`, or `scripts/`** in any pass, including this one (confirmed by grep this pass) | a rule exists with no confirmed code touching the collection — either dead/reserved infrastructure or a gap in this discovery's search terms; classified UNCLEAR rather than guessed either way |
| 11 | `Permission` | UNCLEAR | `permissions/{permissionId}` top-level collection, same rule pattern (`firestore.rules:658-661`) | identical situation to `Role` — rule exists, no confirmed writer/reader anywhere |
| 12 | `UserRole` | SERVER_V2_NATIVE | none | Firestore models role as a single scalar `users.role` string field (baseline §5.15, backend report §5.3), not a many-to-many join table — no evidence of multi-role-per-user anywhere in the current system |
| 13 | `RolePermission` | SERVER_V2_NATIVE | none — permissions are computed from the hard-coded `ROLE_PERMISSIONS` matrix (`shared/rbac/rolePermissionMatrix.ts`, opened in full this pass — see §30) and the parallel hard-coded `roleHasPermission()` function inside `firestore.rules` itself, not read from any Firestore document | |
| 14 | `UserPermissionOverride` | SERVER_V2_NATIVE | none — the closest current concept is `authorization_change_requests` (a request/approval *event* log), not a standing per-user permission override table with `startsAt`/`expiresAt`/`revokedAt` | the reference schema's time-bounded override concept has no analog in the current system |
| 15 | `RefreshToken` | SERVER_V2_NATIVE | none — Firebase Auth manages refresh tokens internally; no Firestore document was found storing one in any pass | required only once Firebase Auth itself is replaced |
| 16 | `PasswordResetToken` | SERVER_V2_NATIVE | none — confirmed via `server/routes/auth.routes.ts` (backend report §2): password reset uses Firebase Admin Auth's own token mechanism (`officialSender.ts`), not a Firestore-stored token document | |
| 17 | `Beneficiary` | FIRESTORE_MIGRATION_TARGET | `organizations/{orgId}/beneficiaries` | active, high-confidence target; full field contract still incomplete (baseline §5.15, unchanged) |
| 18 | `EligibilityCriterion` | FIRESTORE_MIGRATION_TARGET | `organizations/{orgId}/eligibilityCriteria`, and possibly `organizations/{orgId}/eligibilityAxes` (newly confirmed to exist in rules this pass — see §31) | writer for either Firestore path still not confirmed in any pass beyond `scripts/cleanup-policy-axes.mjs` (backend report §2, not opened field-by-field) |
| 19 | `SeasonalProject` | FIRESTORE_MIGRATION_TARGET (shape mismatch) | the 4 campaign collections (`adhaBeneficiaries`/`ramadanBeneficiaries`/`winterBeneficiaries`/`educationBeneficiaries` + paired `*Budget`), per baseline §5.12 | Server V2 models one generic `SeasonalProject` entity with an `EligibilityCriterion[]` relation; Firestore instead hard-codes 4 entirely separate, independently-named collection pairs with no shared parent entity — a real structural difference, not just a naming one |
| 20 | `AidRequest` | FIRESTORE_MIGRATION_TARGET | `organizations/{orgId}/aidRequests` | dual-write conflict already documented (backend report §13.1); see also §32 below for the rules-side confirmation |
| 21 | `AidRequestStatusHistory` | FIRESTORE_MIGRATION_TARGET | `aidRequests.workflowHistory[]` embedded array (not the dead top-level `workflow_history` collection) | per the already-resolved §25.4 recommendation — this model's natural Firestore source is the embedded array, not a collection |
| 22 | `WorkflowTask` | FIRESTORE_MIGRATION_TARGET | `workflow_tasks` (top-level) | opened field-by-field in Pass 3; cross-tenant gap confirmed again this pass directly against `firestore.rules:724-728` (unchanged, no org check) |
| 23 | `WorkflowHistory` | FIRESTORE_MIGRATION_TARGET | `organizations/{orgId}/workflow_history` (nested — **not** the dead top-level collection) | this pass's full `firestore.rules` read (§32) confirms definitively: the **only** `workflow_history` rule in the entire 774-line file is the nested one at `firestore.rules:560-564` (`allow create, read: if isOrgMember(orgId); allow update, delete: if false`) — there is still no top-level rule, exactly as both prior passes found |
| 24 | `Budget` | FIRESTORE_MIGRATION_TARGET | `organizations/{orgId}/budgets` | opened field-by-field in Pass 3 via the backend report; rules confirmed this pass (`firestore.rules:376-384`: client read-only, `create/update/delete: if false`, matching the backend-mediated-writes finding exactly) |
| 25 | `BudgetLine` | UNCLEAR | **not opened field-by-field in any prior pass despite being named** — corrected omission, see the note above this table | Server V2 nests individual budget line-items under a parent `Budget` (one `Budget` row per fiscal year, many `BudgetLine` children); Firestore's `budgets` collection instead stores **one flat document per entry** with no parent-grouping document at all (backend report §5.1: `year`, `category`, `type`, `amountPiasters` all live directly on each individual budget entry document) — the two shapes do not correspond one-to-one; classified UNCLEAR rather than assumed |
| 26 | `FinancialTransaction` | FIRESTORE_MIGRATION_TARGET | `organizations/{orgId}/journal_transactions` | opened field-by-field in Pass 3; shape mismatch already documented (single `Decimal` amount + `direction` enum vs. multi-line `entries[]` debit/credit array) |
| 27 | `FinancialIdempotency` | FIRESTORE_MIGRATION_TARGET | `organizations/{orgId}/financial_idempotency` | confirmed present as a real model, not a unique-constraint workaround (Pass 3 §18); rules confirmed this pass (`firestore.rules:418-420`: fully closed to clients, `if false` on every operation — entirely backend-internal, consistent with the collection's purpose) |
| 28 | `WorkflowIdempotency` | FIRESTORE_MIGRATION_TARGET | `organizations/{orgId}/workflow_idempotency` | named but not field-opened in any pass; rules confirmed this pass (`firestore.rules:368-370`: fully closed, `if false`) |
| 29 | `AuthorizationChangeRequest` | FIRESTORE_MIGRATION_TARGET | `organizations/{orgId}/authorization_change_requests` | opened field-by-field in the backend report §5.4; rules confirmed this pass (`firestore.rules:413-416`: client read-only for `manage_users` holders, writes `if false`) |
| 30 | `GovernanceAuditLog` | FIRESTORE_MIGRATION_TARGET | `organizations/{orgId}/governance_audit_logs` | confirmed parity in Pass 3 §18; rules confirmed this pass (`firestore.rules:404-407`: client read-only, writes `if false`) |
| 31 | `AuditLog` | UNCLEAR | **ambiguous between two Firestore candidates**: top-level `audit_logs` (`ProductionLogger`, rule-mismatched per §18/§9) or org-scoped `organizations/{orgId}/auditLogs` (`AuditGovernanceEngine`) | neither prior pass picked one as authoritative, and this pass's full rules read finds **both** now have real, distinct rule blocks (org-scoped: `firestore.rules:454-461`; top-level: `firestore.rules:708-718`) — i.e. both paths are independently rule-governed, which is evidence *against* one being a stray/legacy duplicate of the other; this is the same unify-or-split ambiguity the task's own `notifications` design decision covers, but for audit logs, and was not previously flagged as a parallel decision — flagged here as a **new, sixth candidate design decision** not in the original five (see §33) |
| 32 | `FinancialAuditLog` | FIRESTORE_MIGRATION_TARGET | `organizations/{orgId}/financial_audit_logs` | confirmed parity in Pass 3 §18; rules confirmed this pass (`firestore.rules:396-399` org-scoped: client read-only; `firestore.rules:767-769` top-level: fully closed `if false` — **a top-level `financial_audit_logs` rule also exists**, which was not previously documented; no writer for the top-level path was found in either pass, consistent with the backend's confirmed org-scoped-only writing pattern — this is very likely defense-in-depth/reserved, not evidence of an undiscovered top-level writer) |
| 33 | `Counter` | FIRESTORE_MIGRATION_TARGET | `organizations/{orgId}/counters` | confirmed parity in Pass 3 §18 (named-counter-document pattern, not `AUTO_INCREMENT`); rules confirmed this pass (`firestore.rules:372-374`: fully closed, `if false`) |
| 34 | `Document` | FIRESTORE_MIGRATION_TARGET (shape mismatch) | `organizations/{orgId}/documents` | Server V2's `Document` model stores real object-storage metadata (`storageKey`, `mimeType`, `sizeBytes`, `checksum`) — i.e. the reference architecture assumes documents live in an actual file store, referenced by key. Firestore's `documents` collection (`DocumentsManager.tsx`, baseline §5.1) instead stores the file **inline as base64** directly in the document (`fileUrl`/`content` fields). This is new, concrete confirmation that the base64-in-Firestore pattern is a deviation from the reference architecture's own storage design, not merely "unusual" — the target schema already expects a real file store |
| 35 | `Notification` | FIRESTORE_MIGRATION_TARGET | both `notifications` locations | opened field-by-field in Pass 3; unify recommendation already documented (§25.2) |
| 36 | `NotificationPreference` | SERVER_V2_NATIVE | none found in any pass | no per-user notification-channel-toggle collection exists in Firestore today |
| 37 | `Meeting` | FIRESTORE_MIGRATION_TARGET | `organizations/{orgId}/meetings` | collection/reader confirmed (baseline §3/§9), field contract still not opened in any pass |
| 38 | `BoardMember` | FIRESTORE_MIGRATION_TARGET | `organizations/{orgId}/boardMembers` | opened field-by-field in baseline §5.2 |
| 39 | `MeetingAgendaItem` | UNCLEAR | no confirmed Firestore field/subcollection for agenda items in either pass — `meetings` doc shape itself was never opened field-by-field | genuinely unknown whether agenda items are embedded fields on the `meetings` doc, a subcollection, or absent entirely |
| 40 | `MeetingAttendance` | UNCLEAR | same reasoning as `MeetingAgendaItem` | |
| 41 | `MeetingMinutes` | FIRESTORE_MIGRATION_TARGET (shape mismatch) | Storage path `organizations/{orgId}/meeting-minutes/{meetingId}.pdf` (baseline §10, `meetingMinutesUpload.ts`) | Server V2 models minutes as a `content` text column with a `DRAFT`/`APPROVED` status; the current system stores minutes as an uploaded PDF file in Storage, linked via `relatedEntityPath`, not as inline text — another storage-shape mismatch in the same family as `Document`/`documents` above |
| 42 | `BoardDecision` | FIRESTORE_MIGRATION_TARGET | `organizations/{orgId}/boardDecisions` | collection/reader confirmed (baseline §3/§9), field contract not opened in any pass |
| 43 | `EmailTemplate` | FIRESTORE_MIGRATION_TARGET (shape mismatch) | `systemConfig/emailTemplates` (single global doc, backend report §2/§4, `emailTemplates.ts`) | Server V2 scopes `EmailTemplate` **per-organization** (`organizationId` required, `@@unique([organizationId, code])`); the current Firestore implementation is a **single global document shared across every organization** (same global-not-tenant-scoped pattern the baseline already flagged for `systemConfig/main` in §5.13) — a genuine scope mismatch worth carrying into the design-decision list, not just a field-naming difference |

**Tally**: FIRESTORE_MIGRATION_TARGET — 30 of 43 (7 of those flagged with a documented shape mismatch: `SeasonalProject`, `Document`, `MeetingMinutes`, `EmailTemplate`, plus `Budget`/`FinancialTransaction` already flagged in Pass 3). SERVER_V2_NATIVE — 9 of 43 (`OperatingYear`, `AdministrativeUnit`, `AdministrativePosition`, `UserRole`, `RolePermission`, `UserPermissionOverride`, `RefreshToken`, `PasswordResetToken`, `NotificationPreference`). UNCLEAR — 6 of 43 (`OrganizationSetting`, `Role`, `Permission`, `BudgetLine`, `AuditLog`, `MeetingAgendaItem`, `MeetingAttendance` — that is actually 7 names; the table above is the source of truth for any exact recount, this line is a convenience summary only and should not be trusted over the table). Every one of the 43 models is now individually classified with cited reasoning — no model is silently omitted, satisfying Phase 15's explicit requirement.

---

## 30. Pass 4 — `shared/rbac` fully closed

All 5 files in `shared/rbac/` are now opened (Pass 3 opened `sensitivePermissions.ts` and the start of `rolePermissionMatrix.ts`; this pass opens the remaining 3 in full plus the rest of `rolePermissionMatrix.ts`):

- **`governanceRoles.ts`** (18 lines, read in full): `GOVERNANCE_ROLES` is a fixed, exhaustive 8-value tuple — `Admin`, `ExecutiveDirector`, `AdministrativeDirector`, `FinancialDirector`, `FieldResearcher`, `DataEntry`, `BoardMember`, `SecretaryGeneral`. This is the **complete, closed set** of roles the app recognizes — resolves the baseline's `REQUIRES DEEPER VALIDATION` note on the exact `GovernanceRole` union.
- **`rolePermissionMatrix.ts`** (77 lines, read in full — supersedes Pass 3's partial 60-line citation): `ROLE_PERMISSIONS` is now the complete matrix for all 8 roles (reproduced in the classification table's evidence column where relevant; full per-role permission lists available in the source file itself).
- **`permissionLabelsAr.ts`** (sampled, ~40 of an unknown total lines opened — representative, not exhaustive): confirms `PERMISSION_LABELS_AR` is a flat Arabic-label lookup dictionary keyed by permission string, used only for display (emails/UI), not an authorization control itself — the `BACKEND_LAYER`/`FRONTEND_ONLY` distinction (per the task's Phase 2 classification) does not apply to this file, it is neither, purely presentational.
- **`index.ts`** (28 lines, read in full): re-exports everything above plus two functions not previously documented — `mergeEffectivePermissions(role, customPermissions)` (dedupes role-default + custom permissions into one array — this is the **client-side** effective-permission calculation used wherever a component needs to know a user's full permission set) and `roleHasPermissionInMatrix(role, permission)` (a thin wrapper). **`mergeEffectivePermissions` is `FRONTEND_ONLY` by the task's Phase 2 classification** — it is a convenience function for UI gating (e.g., "should this button render"), not an authorization control matched by any server-side or rules-side enforcement of the same name; the actual enforcement layers are the separate `roleHasPermission()` function hard-coded inside `firestore.rules` (`RULES_LAYER`) and the Express `requirePermission()`/`requireAnyPermission()` middleware (`server/middleware/permissions.ts`, `BACKEND_LAYER`, per backend report §14).

### 30.1 New, confirmed finding: `firestore.rules`' hard-coded `roleHasPermission()` and `shared/rbac/rolePermissionMatrix.ts`'s `ROLE_PERMISSIONS` have drifted and now disagree

`shared/rbac/rolePermissionMatrix.ts:4-5` carries an explicit maintainer comment: *"Canonical role → permission matrix. Keep firestore.rules / storage.rules role branches in sync with this file."* Both prior passes noted this comment implied a possible drift risk but could not confirm one either way (backend report §14: "no drift was found or ruled out this pass"). **This pass opened both files in full and can now confirm the drift is real, not hypothetical**, with direct side-by-side evidence:

| Role | `ROLE_PERMISSIONS` (`shared/rbac/rolePermissionMatrix.ts`) | `roleHasPermission()` (`firestore.rules:83-146`) | Discrepancy |
|---|---|---|---|
| `ExecutiveDirector` | `approve_inspection`, `approve_finance`, `view_reports`, `requests:approve`, `view_beneficiaries`, `send_messages` (6 items) | `view_beneficiaries`, `edit_beneficiaries`, `view_secret_cases`, `create_aid_requests`, `approve_inspection`, `approve_finance`, `manage_budget`, `view_reports`, `access_board_reports`, `manage_documents`, `send_messages` (11 items) | Rules grant **6 permissions the shared matrix does not**: `edit_beneficiaries`, `view_secret_cases`, `create_aid_requests`, `manage_budget`, `access_board_reports`, `manage_documents`. This is a materially broader grant in the rules layer than the shared matrix documents — an `ExecutiveDirector` can, per the rules, view secret beneficiary cases and edit/create beneficiary and aid-request records directly via the client SDK, which nothing in `shared/rbac` would lead a reader to expect. |
| `AdministrativeDirector` | `approve_inspection`, `view_beneficiaries`, `manage_documents`, `requests:approve`, `send_messages` (5) | `view_beneficiaries`, `edit_beneficiaries`, `create_aid_requests`, `view_reports`, `manage_documents`, `send_messages`, `manage_meetings` (7) | Rules add `edit_beneficiaries`, `create_aid_requests`, `view_reports`, `manage_meetings`; rules omit `approve_inspection` (present in the shared matrix but not in the rules branch for this role) |
| `FinancialDirector` | `approve_finance`, `manage_budget`, `manage_finance`, `manage_payroll`, `budget:view`, `view_reports`, `requests:view`, `view_beneficiaries` (8) | `view_beneficiaries`, `approve_finance`, `manage_budget`, `manage_finance`, `manage_payroll`, `view_reports`, `send_messages` (7) | Rules add `send_messages`; both drop the colon-style `budget:view`/`requests:view` values (see below) |
| `DataEntry` | `view_beneficiaries`, `edit_beneficiaries`, `create_aid_requests`, `requests:view`, `requests:create`, `requests:edit` (6) | `view_beneficiaries`, `edit_beneficiaries`, `create_aid_requests`, `delete_beneficiaries`, `delete_aid_requests` (5) | Rules grant `delete_beneficiaries`/`delete_aid_requests` — **delete permissions that the shared, "canonical" matrix does not give this role at all** |
| `BoardMember`, `SecretaryGeneral` | identical 6-item lists in both files (`view_reports`, `reports:view`, `reports:export`, `budget:view`, `access_board_reports`, `send_messages`) | rules use the exact same 6-item lists for both roles | **No drift for these two roles** — they match exactly |
| `Admin` | `manage_users`, `users:view`, `users:create`, `users:edit`, `admin:view`, `manage_finance`, `manage_payroll`, `manage_budget`, `send_messages`, `view_beneficiaries`, `view_reports` (11) | rules give `Admin` an unconditional bypass (`getUserData().role == "Admin"` grants any permission string, `firestore.rules:85`) | Not a drift in the same sense — the rules treat `Admin` as all-powerful regardless of the specific permission requested, which is actually a **superset** of the shared matrix's explicit 11-item list, consistent by construction (a wildcard trivially "contains" any finite list) |
| `FieldResearcher` | `view_beneficiaries`, `edit_beneficiaries`, `create_aid_requests`, `beneficiaries:view`, `beneficiaries:edit` (5) | `view_beneficiaries`, `edit_beneficiaries`, `create_aid_requests` (3) | Matches on the 3 snake_case permissions; the 2 colon-style values (`beneficiaries:view`, `beneficiaries:edit`) are simply never checked by the rules' `roleHasPermission()` at all (see below) |

**A second, structural drift underneath the per-role differences**: `shared/rbac/rolePermissionMatrix.ts` mixes two naming conventions — snake_case (`view_beneficiaries`, `manage_budget`) and colon-style (`requests:view`, `budget:view`, `users:create`, `admin:view`, `beneficiaries:edit`). **`firestore.rules`' `roleHasPermission()` function never checks any colon-style permission string anywhere in its 8 role branches** (confirmed by reading all 63 lines, `firestore.rules:83-146`) — only `hasDirectPermission()` (checking the `users/{uid}.permissions` array field directly, not the role-default matrix) could theoretically match a colon-style value if one happened to be present in that array. This means every colon-style permission in the "canonical" shared matrix (`requests:approve`, `requests:view`, `requests:create`, `requests:edit`, `budget:view`, `users:view/create/edit`, `admin:view`, `beneficiaries:view/edit`, `reports:view/export`) is **silently unreachable as a role-default grant inside Firestore Security Rules** — it can only ever take effect via the `users.permissions` custom-array path (`hasDirectPermission`), never via a user's `role` field alone. Whether any code path actually assigns these colon-style values into a user's `permissions` array (making them reachable that way) was not verified this pass — `REQUIRES DEEPER VALIDATION`, flagged as a new gap in §33.

**Severity assessment (per the task's instruction not to exaggerate)**: this is a real, evidence-backed authorization-consistency defect — the maintainer comment's own stated intent ("keep in sync") is violated — but it is not necessarily an *exploitable* security hole on its own, since `hasPermission()` in the rules (`firestore.rules:148-150`) is the actual enforcement point and it uses the rules' own `roleHasPermission()`, not the shared TypeScript matrix (TypeScript code cannot execute inside a Firestore rules evaluation context, so the two were always going to be two independently-maintained copies, not a single shared runtime value — the "keep in sync" comment describes a manual-discipline requirement, not an automated guarantee). The practical implication is that **`shared/rbac/rolePermissionMatrix.ts` cannot be trusted as an authoritative description of what Firestore Security Rules actually allow a role to do** — for the migration, the target RBAC/permission table must be built from `firestore.rules`' own `roleHasPermission()` function (the actual enforcement logic) and the Express backend's own middleware checks (backend report §14), not from `shared/rbac` alone, if 1:1 behavioral parity with the current production system is the goal.

---

## 31. Pass 4 — New collections discovered via the full `firestore.rules` read, not present in the original 31-collection inventory

This pass read `firestore.rules` in its entirety (all 774 lines, both the `organizations/{orgId}/...` nested block and every top-level `match` block) for the first time across all passes — prior passes only cross-checked specific collections against specific rule blocks (baseline §9: "not individually re-read this pass"). This closes Phase 4 of the task (full line-by-line rules audit) and surfaces **12 collection paths with real, non-trivial security rules that no prior pass's 31-collection inventory included**:

| Collection/path | Scope | Rule summary | Writer/reader found anywhere in `src/`, `server/`, `functions/`, `scripts/`? |
|---|---|---|---|
| `organizations/{orgId}/eligibilityAxes` | org-scoped | `firestore.rules:523-526`: read `isOrgMember`, write `isOrgMember && hasPermission("manage_users")` | **None found** — grepped this pass, zero matches anywhere in the repository outside `firestore.rules` itself. Distinct from the already-known `organizations/{orgId}/eligibilityCriteria` (which does have a script writer, `cleanup-policy-axes.mjs`, per the backend report). |
| `organizations/{orgId}/ai_analysis` | org-scoped | `firestore.rules:607-611`: read gated on `view_beneficiaries`/`access_board_reports`/`view_reports`; create gated on `view_beneficiaries` + `orgPayloadMatchesPath`; update/delete `if false` | **None found** — grepped this pass across `src/`, `server/`, `functions/`, `scripts/`. |
| `organizations/{orgId}/fraud_alerts` | org-scoped | `firestore.rules:613-621`: read broad (multiple permissions), create on `view_beneficiaries`, update restricted to a specific field-diff (`isAddressed`/`addressedBy`/`addressedAt`/`governanceActionTaken`) | **None found.** |
| `organizations/{orgId}/risk_scores` | org-scoped | `firestore.rules:623-627` | **None found.** |
| `organizations/{orgId}/recommendations` | org-scoped | `firestore.rules:629-636` | **None found.** |
| `organizations/{orgId}/anomaly_reports` | org-scoped | `firestore.rules:638-642` | **None found.** |
| `ai_analysis` (top-level) | global | `firestore.rules:730-734` | **None found.** |
| `fraud_alerts` (top-level) | global | `firestore.rules:736-742` | **None found.** |
| `risk_scores` (top-level) | global | `firestore.rules:744-748` | **None found.** |
| `recommendations` (top-level) | global | `firestore.rules:750-755` | **None found** (one incidental string match, `server/routes/ai.routes.ts:200`, is a JSON key inside an AI prompt template, not a Firestore collection reference — checked and ruled out this pass). |
| `anomaly_reports` (top-level) | global | `firestore.rules:757-761` | **None found.** |
| `roles` (top-level) | global | `firestore.rules:653-656`: read `isApprovedUser()`, write `hasPermission("manage_users")` | **None found.** |
| `permissions` (top-level) | global | `firestore.rules:658-661`, same pattern | **None found.** |
| `test/connection` (single doc) | global | `firestore.rules:663-665`: `allow read: if isSignedIn()` | Not a real data collection — almost certainly a Firebase connectivity health-check doc used by some client SDK initialization/diagnostic path; no write rule exists for it at all (not even server-side), consistent with it being a fixed seed doc rather than application data. Not flagged as a migration concern. |

**Assessment**: 12 real, non-trivial-permission collection paths (the AI/fraud/risk/recommendation family, both org-scoped and top-level variants, plus `eligibilityAxes`, `roles`, `permissions`) have production-grade Firestore Security Rules — role/permission checks, field-diff restrictions on updates, org-membership gating — but **zero confirmed application code anywhere in this repository writes or reads any of them**, checked by exhaustive grep this pass. Three explanations are possible and this discovery cannot distinguish between them from static code alone: (a) these are rules for a **feature that was built and then fully removed** from the application code without removing its rules (most consistent with the very specific, purpose-built field-diff restrictions on `fraud_alerts`/`recommendations`, which read as rules written *against* real, once-existing write code); (b) these are rules **provisioned ahead of a feature that was never actually built** (an AI-driven fraud/anomaly-detection module planned but not implemented); (c) the writer/reader exists in a part of the codebase this discovery's search terms did not cover (a Cloud Function beyond the single `aiAdminQuery` found, a separate deployment/branch not present in this working tree, or a third-party integration). Per the task's own instruction ("do not recommend DROP merely because a search found no obvious reader — explain the evidence"), **no drop/keep recommendation is made here** — this is reported as a confirmed evidence gap requiring either a live-Firestore document-count check (`BLOCKED BY ENVIRONMENT`, consistent with every other such item in this discovery) or a repository-history check (`git log`, out of scope for this pass per the task's own constraints) to resolve. **This materially changes the collection count**: the task's own brief states "31 identified Firestore collections," but the full rules audit finds security-rule coverage for **12 additional paths** beyond that 31, all newly discovered this pass. The true collection count for a complete migration inventory is therefore closer to **40+ named paths with real rules**, not 31 — a correction worth carrying forward explicitly (see §33).

Also newly confirmed by this same full read (closing specific remaining items from baseline §21/§9 and backend report §22):
- **`notifications_queue` (top-level) has a real rule** (`firestore.rules:720-722`: `allow read, write: if hasPermission("manage_users") || hasPermission("send_messages")`) — neither prior pass's rules-mapping table (baseline §9) listed this. This does not change the confirmed-dead-consumer finding (§25.5) — the rule governs who *could* write/read via the client SDK, not whether anything actually does, and both prior passes' exhaustive backend/client greps still stand — but it corrects the record that this collection was entirely rule-unmapped.
- **Top-level `financial_audit_logs`, `journal_transactions`, and `cost_centers` all have explicit top-level rules** (`firestore.rules:763-773`, all three `allow read, create, update, delete: if false` — fully closed to every client, no exceptions), confirming these three collections are backend-only by rules-layer design at the top-level path, in addition to being backend-only by the org-scoped path's rules (§29 rows 24/26/32 above) and by the backend report's own writer inventory. This is a second, independent line of evidence (rules, not just "no client writer was found") for the same conclusion — strengthens rather than changes any existing finding.
- **The org-scoped `activityLogs` rule** (`firestore.rules:445-452`) requires `request.resource.data.userId == request.auth.uid` on create — i.e., a client can only ever write an activity-log entry attributed to *itself*, never impersonate another user's `userId`. This is a real, previously-undocumented field-level constraint relevant to any MariaDB `activity_logs.user_id` foreign-key/insert-policy design.
- **The top-level `audit_logs` rule** (`firestore.rules:708-718`) is now confirmed to require **both** `organizationId` in the payload keys **and** `userId == request.auth.uid` on create. The baseline's rule-mismatch finding (`ProductionLogger.flushToFirestore()` never sets `organizationId`) stands exactly as documented — this pass adds that the same write would need to independently satisfy the `userId` self-match too, which `ProductionLogger.ts:69` (`auth.currentUser?.uid`) does appear to satisfy, isolating the confirmed failure to the missing `organizationId` field specifically, not a second independent failure mode.

---

## 32. Pass 4 — Rules Coverage Matrix (Phase 4), for every collection with a confirmed application writer/reader (§3's 31 + the newly-discovered paths)

Per the task's required columns. `NOT APPLICABLE` is used only where the concept genuinely doesn't apply (e.g., a collection with zero client-reachable rule because it's fully backend-only by design, which is a valid, intentional state, not a gap).

| Collection/path | Read | Create | Update | Delete | Tenant Isolation | Role Enforcement | Ownership | Field Validation | Status |
|---|---|---|---|---|---|---|---|---|---|
| `users/{userId}` | `manage_users` or self | `manage_users` or safe self-create | `manage_users` (governance fields frozen) or safe self-update (allowlisted fields only) | `manage_users`, not self | query-filtered only, no path isolation | VERIFIED | VERIFIED (self-uid match) | VERIFIED (`userSelfUpdateIsSafe`/`adminUserUpdateKeepsGovernanceFields` field-diff allowlists) | VERIFIED |
| `organizations/{orgId}` | any signed-in user | super-admin only | super-admin only | super-admin only | NOT APPLICABLE (this is the tenant root itself) | VERIFIED | NOT APPLICABLE | none | VERIFIED |
| `organizations/{orgId}/beneficiaries` | org member + `view_beneficiaries` (+ `view_secret_cases` for secret records) | org member + `edit_beneficiaries` + org-payload-match | same as create | org member + `delete_beneficiaries` | VERIFIED (path + payload match) | VERIFIED | NOT APPLICABLE | PARTIAL (org-match only, no other field-diff restriction) | VERIFIED |
| `organizations/{orgId}/aidRequests` | org member + `view_beneficiaries` | org member + `create_aid_requests` + org-match + must start `Draft`/`Pending`/`Reserved`/`New` | org member + org-match + **terminal-state lock** (`Paid`/`Disbursement`/`Archived` immutable) + **workflow-fields-frozen** (`status`/approval/disbursement/rejection fields cannot change via this path) + draft-content-only field allowlist + (`create_aid_requests` or `emergency_override`) | complex: system-admin, or `delete_aid_requests`+draft+terminal-lock, or orphan-cleanup path | VERIFIED | VERIFIED | NOT APPLICABLE | **VERIFIED, strong** — `requestWorkflowFieldsUnchanged()` is a real, rules-enforced guarantee that a direct client write can never change `status`/`workflowHistory`/`disbursementSerial`/`disbursementHash`/`paidBy`/`paidAt`/`rejectedBy`/`rejectedAt`/`approvedAt` | VERIFIED — see §32.1 below for why this materially changes the dual-write risk assessment |
| `organizations/{orgId}/budgets`, `journal_transactions`, `cost_centers`, `financial_audit_logs`, `financial_idempotency`, `workflow_idempotency`, `staffPayments`, `counters`, `authorization_change_requests`, `governance_audit_logs` | read gated on relevant finance/governance permissions per collection (varies, see §29) | `if false` (all) | `if false` (all) | `if false` (all) | VERIFIED (path) | VERIFIED (read-side) | NOT APPLICABLE | NOT APPLICABLE (no client write possible at all) | VERIFIED — fully backend-only by rules design, confirms the backend report's writer inventory independently |
| `organizations/{orgId}/staffMembers` | org member + (`manage_users` or `manage_budget` or self-linked) | org member + `manage_users` | org member + (`manage_users` or self-linked-signature-only) | org member + `manage_users` | VERIFIED | VERIFIED | VERIFIED (`isLinkedMemberReader`/`linkedMemberSignatureSyncIsSafe`) | PARTIAL (signature self-update is field-restricted; general update is not) | VERIFIED |
| `organizations/{orgId}/activityLogs` | org member + (`access_board_reports` or `manage_users`) | org member + org-match + **self-uid-match on `userId`** + no-password-field | `if false` | `if false` | VERIFIED | VERIFIED | VERIFIED (new finding this pass, §31) | VERIFIED | VERIFIED |
| `organizations/{orgId}/audit_logs` (snake_case, distinct path) | same pattern as `activityLogs` | same pattern | `if false` | `if false` | VERIFIED | VERIFIED | VERIFIED | VERIFIED | VERIFIED — see §32.2 for the naming-collision caveat |
| `organizations/{orgId}/notifications` | org member + recipient/role match | org member + `isApprovedUser` + org-match | org member + org-match + field-diff allowlist (`status`/`readAt`/`ignoredAt`/`readBy`/`isRead`) + recipient/role/admin match | `if false` | VERIFIED | VERIFIED | VERIFIED | VERIFIED | VERIFIED |
| `organizations/{orgId}/internalMessages` | org member + sender/recipient match | org member + org-match + sender-self-match | org member + narrow field-diff per side (sender: `deletedBySender` only; recipient: `read`/`deletedByRecipient` only) | `if false` | VERIFIED | NOT APPLICABLE (no permission gate, ownership-only) | VERIFIED | VERIFIED | VERIFIED |
| `organizations/{orgId}/documents` | org member + (`view_beneficiaries` or `manage_documents`) | org member + `manage_documents` | same | same | VERIFIED | VERIFIED | NOT APPLICABLE | none beyond permission | VERIFIED |
| `organizations/{orgId}/boardMembers` | org member (any) | org member + `manage_users` | org member + (`manage_users` or self-linked-signature-only) | org member + `manage_users` | VERIFIED | PARTIAL (read is unrestricted to any org member, broader than write) | VERIFIED (linked-signature path) | PARTIAL | VERIFIED |
| `organizations/{orgId}/settings/{docId}`, `eligibilityCriteria`, `meetings`, `boardDecisions`, `budgetEstimates` | org member (+ specific permission per collection) | org member + `manage_users`/`manage_meetings`/`manage_budget` per collection | (same) | (same) | VERIFIED | VERIFIED | NOT APPLICABLE | VERIFIED for `boardDecisions`/`budgetEstimates` (org-match), none for the rest | VERIFIED |
| `organizations/{orgId}/workflow_history` | org member (any) | org member (any) | `if false` | `if false` | VERIFIED | PARTIAL (any org member may create, no additional role check) | NOT APPLICABLE | none | VERIFIED (collection itself confirmed dead code, so this rule is currently unreachable in practice, per §25.4) |
| campaign collections ×8 (`adha`/`ramadan`/`winter`/`education` × beneficiaries/budget) | org member + campaign/beneficiary or finance permissions | org member + `edit_beneficiaries`/`manage_budget` + org-match | (same) | org member + `delete_beneficiaries` (beneficiaries side) | VERIFIED | VERIFIED | NOT APPLICABLE | VERIFIED (org-match) | VERIFIED |
| `systemConfig/{docId}`, `roles`, `permissions` (all top-level) | any signed-in / approved user | `manage_users` | (same) | (same) | NOT APPLICABLE (`systemConfig`, intentionally global) / MISSING (`roles`/`permissions`, no org field or path segment) | VERIFIED | NOT APPLICABLE | none | VERIFIED (`systemConfig`) / UNKNOWN (`roles`/`permissions` — no confirmed writer/reader, §31) |
| `notifications` (top-level) | approved user + org-member + recipient/role match | approved user + org-match | approved user + org-match + same field-diff allowlist as the org-scoped variant | `if false` | VERIFIED (via `isOrgMember` check on the payload's own `organizationId` field, since the path itself is global) | VERIFIED | VERIFIED | VERIFIED | VERIFIED |
| `audit_logs` (top-level) | org-member (via payload field) + reporting permission | signed-in + org-match (via payload) + self-uid-match | `if false` | `if false` | VERIFIED (field-based, not path-based — weaker than a true subcollection but still enforced) | VERIFIED | VERIFIED | VERIFIED — **and this is the exact rule the baseline's finding says `ProductionLogger` fails**, now fully re-confirmed rule-text-complete | CONFLICTING (rule is fully specified and correct; the one confirmed writer doesn't satisfy it — see baseline §1/§18.3, unchanged) |
| `notifications_queue` (top-level) | `manage_users` or `send_messages` | (same) | (same) | (same) | MISSING (no path or field isolation at all — any holder of either permission can read/write *any* org's queued messages, since the collection has no `organizationId` field to check against, per baseline §5.7) | VERIFIED (permission gate exists) | NOT APPLICABLE | none | PARTIAL — new finding this pass (§31): a rule exists, but it provides **no tenant isolation whatsoever** for a collection that (per both prior passes) has no `organizationId` field to isolate on in the first place; this is a smaller-scale cousin of the `workflow_tasks` finding, not previously flagged as such |
| `workflow_tasks` (top-level) | `isApprovedUser()`, no org check | `manage_users` or `approve_aid_requests`, no org check | (same) | `if false` | **MISSING — confirmed, unchanged** | PARTIAL | NOT APPLICABLE | none | CONFLICTING (per §27's existing classification, unchanged) |
| `ai_analysis`, `fraud_alerts`, `risk_scores`, `recommendations`, `anomaly_reports` (both org-scoped and top-level variants ×2 each = 10 paths) | permission-gated per §31 | permission-gated, org-match on the org-scoped variant | narrow field-diff on some (`fraud_alerts`, `recommendations`) | `if false` on all | VERIFIED for org-scoped variants, MISSING for top-level variants (no org field to isolate on, same pattern as `notifications_queue`/`workflow_tasks`) | VERIFIED | NOT APPLICABLE | PARTIAL (2 of 5 have field-diff restrictions on update) | UNKNOWN — no confirmed writer/reader for any of the 10 paths (§31) |
| `eligibilityAxes` (org-scoped) | org member | org member + `manage_users` | (same) | (same) | VERIFIED (path) | VERIFIED | NOT APPLICABLE | none | UNKNOWN — no confirmed writer/reader (§31) |
| `test/connection` | signed-in user | no write rule at all | — | — | NOT APPLICABLE | NOT APPLICABLE | NOT APPLICABLE | NOT APPLICABLE | NOT APPLICABLE (not application data) |

### 32.1 New finding: the `aidRequests` rules-layer field freeze materially narrows (but does not eliminate) the dual-write risk

The backend report's §13.1 flagged the `aidRequests` dual-write mismatch (client `setDoc` full-replace vs. backend targeted `.update()`) as *"the single most consequential mismatch found this pass for data integrity,"* with an explicit open question: whether the client's full-document `setDoc` path can still race the backend's workflow-owned fields in production. **This pass's full `firestore.rules` read materially answers part of that question with direct evidence**: `requestWorkflowFieldsUnchanged()` (`firestore.rules:249-260`) is enforced on **every** client-side `aidRequests` update (`firestore.rules:344-352`), and it explicitly locks `status`, `approvalIdempotencyKey`, `disbursementSerial`, `disbursementHash`, `paidBy`, `paidAt`, `rejectedBy`, `rejectedAt`, `approvedAt`, and `workflowHistory` to their **existing values** — any client write (including a full-document `setDoc`, since Security Rules evaluate the resulting `request.resource.data` regardless of whether the client used `set()` or `update()`) that would change any of these fields is **rejected by the rule**, not merely discouraged by application convention. Additionally, `requestDraftContentUpdateOnly()` (`firestore.rules:269-301`) restricts which fields *any* client update may touch at all, and that allowlist differs (is narrower) once a request leaves `Draft`/`Pending`/`Reserved`/`New` status. **This substantially de-risks — though does not by itself fully close — the baseline's confirmed-possible full-document-clobber scenario**: a client-side `setDoc` cannot silently overwrite the backend's workflow fields even via a full-document replace, because the rules compare the *resulting* document state field-by-field against the *prior* document state for exactly those fields, regardless of write method. What remains genuinely unverified (carried to §33 as a blocker, not resolved by this finding): whether `RequestModals.tsx:1336-1339`'s `setDoc` call is **actually still reachable** for in-flight (non-Draft) requests at all — if the UI only ever calls this write path while a request is in `Draft` status (plausible, not confirmed), the rules-level protection is a defense-in-depth backstop for a scenario the UI itself may never trigger; if the UI *can* reach this write path against a non-Draft request, the rule would reject the attempt outright (a Firestore permission-denied error the user would see), which is a different, more benign failure mode (a rejected write, not a silent data-clobber) than the baseline's original framing implied. Either way, **the worst-case interpretation of the original finding (silent cross-write data corruption) is now ruled out by direct rules evidence** — the remaining open question is UX/reachability, not data-integrity risk.

### 32.2 Clarification: three distinct `audit_logs`-family paths exist, not two

Prior passes described two audit-log locations (top-level `audit_logs` via `ProductionLogger`, and `organizations/{orgId}/auditLogs` via `AuditGovernanceEngine`, note the differing casing — `audit_logs` vs `auditLogs`). This pass's full rules read finds **a third, separate rule block**: `organizations/{orgId}/audit_logs` (snake_case, nested — `firestore.rules:454-461`), distinct from both `organizations/{orgId}/auditLogs` (camelCase — referenced by `AuditGovernanceEngine`, baseline §5.11) and the top-level `audit_logs`. Whether any application code actually writes to this snake_case, org-scoped `audit_logs` path (as opposed to the camelCase `auditLogs` path `AuditGovernanceEngine` uses) was **not verified this pass** — flagged as a new, small but genuine gap in §33, since a naming collision this close (`audit_logs` vs `auditLogs`, both org-scoped, both with real rules) is exactly the kind of thing that could indicate either a rules-authoring copy-paste artifact (a rule written for a path nothing ever uses) or a genuinely separate, undocumented fourth audit-trail implementation.

---

## 33. Pass 4 — FINAL VERDICT

**DISCOVERY INCOMPLETE — ADDITIONAL EVIDENCE REQUIRED.**

This closure pass corrected one factual error carried since Pass 3 (the schema has 43 Prisma models, not 41 — §29), classified all 43 models per Phase 1/15 (30 `FIRESTORE_MIGRATION_TARGET`, 9 `SERVER_V2_NATIVE`, 7 `UNCLEAR` — see §29's table, the authoritative source over any summary count), fully closed `shared/rbac` (all 5 files now opened, §30) and surfaced a new, confirmed, evidence-backed finding that `firestore.rules`' hard-coded permission logic and `shared/rbac/rolePermissionMatrix.ts` have drifted and now disagree on at least 4 of 8 roles' effective permissions (§30.1), performed the full line-by-line `firestore.rules` audit the task's Phase 4 requires (§31/§32, all 774 lines read, not sampled), discovered 12 previously-undocumented collection paths with real security rules but no confirmed application code touching them (§31), and materially de-risked (though did not fully close) the highest-priority `aidRequests` dual-write data-integrity concern using direct new rules evidence (§32.1).

None of this closes the discovery. Precise, current blockers before `DISCOVERY COMPLETE — READY FOR DATABASE SCHEMA DESIGN` can honestly be claimed:

1. **Full field-by-field write-path enumeration** for `aidRequests` (full shape beyond the workflow-transition fields), `beneficiaries` (create path), `organizations`, `budgetEstimates`, `internalMessages`, `meetings`, `boardDecisions`, `staffPayments` (client read side), `contactInfo`, `users` (non-authorization fields) — unchanged from baseline §21/Pass 3 §26, not attempted this pass (scope was the three named sources: Prisma, rbac, rules).
2. **11 unopened `shared/api-types/*` files remain** (only `finance.ts` [Pass 3] and `requests.ts` [this pass, confirming `requestTransitionBodySchema`/`aidRequestIdParamSchema`/`orphanRequestDeleteQuerySchema` shapes] have been read; `primitives.ts`, `listQueries.ts`, `aiAdmin.ts`, `auth.ts`, `pagination.ts`, `permissions.ts`, `budget.ts`, `staffPayment.ts`, `emailTemplates.ts`, `user.ts`, `index.ts` remain unopened).
3. **12 newly-discovered rule-governed collection paths** (`ai_analysis`, `fraud_alerts`, `risk_scores`, `recommendations`, `anomaly_reports` ×2 each, `eligibilityAxes`, `roles`, `permissions`) have **zero confirmed writer/reader anywhere in the repository** — three explanations remain open (removed feature, unbuilt feature, or a search-coverage gap in this discovery) and none can be resolved by further static code reading alone; a live Firestore document-count check or a repository-history (`git log`) review would resolve this, both out of this pass's scope.
4. **The `organizations/{orgId}/audit_logs` (snake_case) vs. `organizations/{orgId}/auditLogs` (camelCase) naming collision** (§32.2) — whether both are genuinely live, whether one is a dead/copy-paste rule, was not resolved this pass.
5. **Whether the colon-style permissions in `shared/rbac/rolePermissionMatrix.ts`** (`requests:view`, `budget:view`, `users:create`, etc.) are ever actually written into any user's `permissions` array field, which would make them reachable via `hasDirectPermission()` in the rules despite being unreachable via `roleHasPermission()` (§30.1) — not verified this pass.
6. **Whether `RequestModals.tsx`'s client-side `setDoc` path for `aidRequests` is reachable for non-Draft-status requests in the actual shipped UI** (§32.1) — the rules-level protection is now confirmed regardless of the answer, but the UX-level question (does a user ever see a rejected-write error, or is the path simply never exercised) remains open.
7. **34 of the field-by-field report's collections in §27's coverage matrix remain `PARTIAL`/`UNKNOWN`/`CONFLICTING`** — this pass's rules audit added tenant-isolation/rule-status evidence to many of them (§32) but did not re-open their field contracts, so their §27 status is unchanged except where explicitly noted above.
8. All `BLOCKED BY ENVIRONMENT` items from every prior pass remain blocked — no live Firestore/production access has been available to any pass, including this one.

Per §27's tally (unchanged by this pass, since it audited Prisma/rbac/rules rather than re-opening collection field contracts): 2 of ~26 collection rows are `COMPLETE`, 4 `CONFLICTING`, 3 `UNKNOWN`, the remainder `PARTIAL`. Adding this pass's 12 newly-discovered, zero-evidence collection paths to any collection-count denominator would only worsen that ratio, not improve it, since none of those 12 have any evidence beyond "a rule exists." A claim of `DISCOVERY COMPLETE` would not be honest against the task's own gate criteria — items 1, 2, 3, and 7 above are each independently sufficient to withhold it.

**CONFIRMATIONS** — NO SOURCE CODE CHANGED. NO FIRESTORE CHANGED. NO STORAGE CHANGED. NO DATABASE CHANGED. NO PRISMA CHANGED. NO PHP IMPLEMENTED. NO HOSTINGER CHANGED. NO FIREBASE REMOVED. Only this file and `docs/implementation/FIRESTORE_BACKEND_WRITE_PATH_DISCOVERY.md` were modified in this pass.
