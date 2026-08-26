# Jamal Al-Khair — Firestore Backend Write-Path Discovery

Discovery performed against worktree `D:\Jamal- Al-Khair\.claude\worktrees\agent-a40e5bf5e768b2606` (branch `cursor/beneficiary-print-governance-sync`). This report extends `docs/implementation/FIRESTORE_FIELD_BY_FIELD_MIGRATION_DISCOVERY.md` (baseline read in full, not re-derived) with backend-only evidence: `server/`, `server.ts`, `functions/`, and `scripts/`.

---

## 1. Executive Summary

The Express backend (`server.ts` + `server/`) **does** use the Firebase Admin SDK (`server/services/firebaseAdmin.ts`, `import { getFirestore as getAdminFirestore } from 'firebase-admin/firestore'`) and is a real, load-bearing Firestore write path — not a stub. Every route in `server/routes/admin.routes.ts`, `finance.routes.ts`, `requests.routes.ts` performs direct `getAdminDb()` reads/writes, several inside `runTransaction()`. `server/routes/index.ts:12` gates the entire `/api` router behind `requireFirebaseAdmin` — if the Admin SDK failed to initialize, every route returns `503`, so in production this dependency is not optional.

A second, independent server-side Firestore entry point exists: `functions/src/index.ts` (`aiAdminQuery`, an `onCall` Cloud Function, `firebase-functions/v2/https`) duplicates the Express `/api/ai-admin-query` route's logic (`runAiAdminQuery`, shared with `server/aiAdmin/orchestrator.ts`) and is reachable directly from the Firebase client SDK, bypassing Express's rate limiter entirely (mitigated by its own Firestore-backed `ai_admin_rate_limits` counter — a genuine third, admin-SDK-owned collection).

A third server-side actor exists: `scripts/*.ts`/`*.mjs` — ad-hoc Node scripts using `firebase-admin` directly (not through `server/services/firebaseAdmin.ts`), run manually/out-of-band (not wired into any HTTP route or CI job found in this pass). These scripts write to `users`, `organizations/{orgId}/staffMembers`, `organizations/{orgId}/boardMembers`, `organizations/{orgId}/eligibilityCriteria`, root `notifications`/`notifications_queue` (delete-only), and legacy root collections (`beneficiaries`, `aidRequests`, `budgets`, `notifications`) — see §16.

**Direct answer to the baseline report's central open question**: does the Express backend use Firebase Admin SDK, and does that bypass Firestore Security Rules? **Yes on both counts, confirmed.** The Admin SDK (`firebase-admin/firestore`, `firebase-admin/auth`) operates with full trusted-server privileges — Firestore Security Rules are a client-SDK enforcement layer and do not apply to Admin SDK calls at all. Every `getAdminDb()` read/write in `server/routes/*.ts`, `server/services/*.ts`, `functions/src/index.ts`, and `scripts/*` runs with **no rule enforcement whatsoever**; all authorization is instead enforced in application code (`requireApiAuth`, `requirePermission`, `requireOrganizationAccess`, `assertTransitionAllowed`). This is architecturally sound (rules were never meant to gate a trusted backend) but means the backend's own authorization code is the **entire** security boundary for every collection it touches — there is no rules-layer safety net if an authorization check is missing or wrong in a route handler.

Three of the baseline report's "server-mediated, not opened" collections are now fully field-documented: **`budgets`, `journal_transactions`, and `users`-authorization** (§5). Two additional server-only collections were discovered that the frontend report never saw at all: `financial_idempotency`, `financial_audit_logs`, `governance_audit_logs`, `authorization_change_requests` (write side), `workflow_idempotency`, `counters`, `cost_centers` — none of these are written by client code; they exist purely as backend-internal ledger/idempotency/audit infrastructure.

**The frontend report's five special-investigation collections are resolved from the backend side as follows** (full detail in §17): `workflow_tasks` and `workflow_history` have **zero** backend references anywhere (routes, services, functions, or scripts) — the backend neither creates, reads, updates nor deletes either collection. Top-level `audit_logs` (the `ProductionLogger` collection with the rule mismatch) likewise has **zero** backend writer — the backend's own audit trails are the entirely separate, properly org-scoped `financial_audit_logs` and `governance_audit_logs` collections. `notifications`/`notifications_queue` have exactly one backend touchpoint each: a manual cleanup script (`scripts/cleanup-notifications.mjs`) that **only deletes**, confirming no backend producer or consumer/worker exists for either collection. `staffMembers` is written server-side by `scripts/sync-users-to-governance.ts`, which independently duplicates the client's dual `status`/`isActive` field pattern — and the `admin.routes.ts` staff-termination endpoint uses a **third**, different lifecycle model (hard delete via transaction) that neither script nor client-side deactivation matches — see §17.G.

---

## 2. Backend Firestore Access Inventory

Files confirmed to call `firebase-admin/firestore` APIs (`getFirestore`, `.collection()`, `.doc()`, `.get()`, `.set()`, `.update()`, `.delete()`, `.create()`, `runTransaction()`, `writeBatch`/`batch()`, `FieldValue`, `Timestamp`) directly or via the app's own `getAdminDb()`/`getAdminAuth()` wrapper (`server/services/firebaseAdmin.ts`):

| File | Role | Firestore APIs used |
|---|---|---|
| `server/services/firebaseAdmin.ts` | Admin SDK bootstrap — exposes `getAdminDb()`, `getAdminAuth()`, `getAdminApp()` | `initializeApp`, `getFirestore`, `getAuth` (all from `firebase-admin/*`) |
| `server/routes/admin.routes.ts` | User CRUD, authorization, beneficiaries list, staff termination, national-ID check, email admin | `.collection()`, `.doc()`, `.get()`, `.set()`, `FieldValue.serverTimestamp()`, `runTransaction()` |
| `server/routes/finance.routes.ts` | Budgets, journal transactions, staff payments, payroll approval, financial audit logs | `.collection()`, `.doc()`, `runTransaction()`, `FieldValue.serverTimestamp()`, `FieldValue.delete()` |
| `server/routes/requests.routes.ts` | Aid-request workflow transitions, orphan purge, workflow audit read | `.collection()`, `.doc()`, `runTransaction()`, `FieldValue.serverTimestamp()` |
| `server/routes/auth.routes.ts` | Password reset (Admin Auth only; Firestore reached indirectly via `resolveOrganizationIdForEmail`) | via `server/services/email/officialSender.ts` |
| `server/routes/ai.routes.ts` | AI admin query entry point; OCR/analysis (no direct Firestore, delegates to `aiAdmin/orchestrator.ts`) | delegated |
| `server/aiAdmin/firestoreTools.ts` | Read-only query tools backing the AI admin assistant (beneficiaries, aid cases, budgets, transactions, donors) | `.collection()`, `.where()`, `.orderBy()`, `.limit()`, `.get()`, `db.getAll()` |
| `server/aiAdmin/orgCollectionScan.ts` | Cursor-paginated full-collection scan helper used by `firestoreTools.ts` | `.orderBy()`, `.limit()`, `.startAfter()`, `Timestamp.fromDate()` |
| `server/services/authorizationRequests.ts` | Maker-checker sensitive-permission grant workflow | `.collection()`, `.doc()`, `runTransaction()`, `FieldValue.serverTimestamp()` |
| `server/services/email/officialSender.ts` | Resolves org contact email / sender org from `users` and `settings/contactInfo` | `.doc().get()`, `.collection().where().limit().get()` |
| `server/services/email/emailTemplates.ts` | Reads/writes `systemConfig/emailTemplates` | `.doc().get()`, `.doc().set()` |
| `server/utils/firestore.ts` | `serializeFirestoreTimestamp()` — Timestamp→ISO helper used across routes | no direct calls, pure helper |
| `server/utils/pagination.ts` | `paginateOrderedQuery()` cursor helper used by admin/finance/requests routes | `.startAfter()`, `.limit()`, `.get()` (generic, operates on any `Query`) |
| `functions/src/index.ts` | `aiAdminQuery` Callable Function — second entry point to the same AI admin tools, plus its own rate-limit collection | `initializeApp`, `getFirestore`, `db.collection('ai_admin_rate_limits').doc(uid)`, `runTransaction()` |
| `scripts/sync-auth-claims.ts` | Bulk-syncs Firebase Auth custom claims from `users` documents | `.collection('users').get()` (read-only for Firestore; writes go to Auth claims) |
| `scripts/sync-users-to-governance.ts` | Mirrors `users` → `staffMembers`/`boardMembers` (server-side duplicate of client `userRoleGovernance.ts`) | `.collection().doc().set(merge:true)`, `.where().get()` |
| `scripts/generate-users-report.ts` | Reads all `users` docs for a report | `.collection('users').get()` |
| `scripts/cleanup-notifications.mjs` | Deletes `organizations/{orgId}/notifications`, root `notifications`, `notifications_queue` | `db.batch()`, `.delete()`, `.get()` |
| `scripts/cleanup-policy-axes.mjs` | Rewrites `organizations/{orgId}/eligibilityCriteria` and `organizations/{orgId}/settings` policy-axis fields | `.collection('eligibilityCriteria')`, `.collection('settings')` (not opened field-by-field this pass — §22) |
| `scripts/ensure-testsprite-roles.mjs` | Creates/patches TestSprite fixture users + custom claims | `.collection('users').where().limit().get()` |
| `scripts/export-testsprite-tokens.mjs` | Reads `users` to mint custom-token fixtures | `.collection('users')` |
| `scripts/seed-testsprite-fixtures.mjs` | Seeds `organizations/{orgId}/aidRequests` fixture data | `.collection('organizations').collection('aidRequests')` |
| `scripts/analyze-closed-count-diff.mjs` | Diagnostic read of `aidRequests`/`beneficiaries` counts | `.collection('organizations').collection('aidRequests'|'beneficiaries')` (read-only) |
| `scripts/migrate-legacy-root-data.mjs` | Copies root-level `beneficiaries`/`aidRequests`/`budgets`/`notifications` into `organizations/{orgId}/...` | `db.batch()`, `.set(merge)`, `FieldValue.serverTimestamp()` |
| `scripts/migrate-organization-slugs.mjs` | Renames legacy org-slug documents/subcollection data to canonical slugs | `.collection('organizations')`, `.collection('users')`, batched writes |

**Files confirmed to have zero Firestore access** despite being part of the backend: `server/config/*.ts` (env/branding/constants only), `server/middleware/errorHandler.ts`, `server/middleware/rateLimit.ts` (in-memory), `server/middleware/validateRequest.ts`, `server/middleware/firebaseAdminGate.ts` (gates on init status only), `server/services/gemini.ts`, `server/services/nationalId.ts`, `server/utils/json.ts`, `server/services/email/{boardNotice,emailHtml,emailTemplates→templateVars,htmlUtils,passwordReset,transporter,welcome}.ts` (pure template/SMTP code — `emailTemplates.ts` itself is the exception, listed above).

No indirect Firestore wrapper beyond `getAdminDb()`/`getAdminAuth()` was found — the backend does not have its own repository/DAO abstraction layer; every route calls `getAdminDb().collection(...)` directly.

---

## 3. Backend Entry Points

```
HTTP route → route handler (inline, no separate controller layer) → getAdminDb() → Firestore
```
All Express routes follow this exact two-hop shape — there is no controller/service/repository split; the route handler in `server/routes/*.routes.ts` IS the Firestore-access code, with only `server/services/authorizationRequests.ts` factored out as a shared service (used by `admin.routes.ts`).

```
HTTP route (POST /api/finance/*) → runTransaction() → multiple Firestore ops (create/update/delete across collections in one atomic commit) → Firestore
```
Every money-moving endpoint (`budgets` create/update/delete, `staff-payments` create, `payroll/:id/approve`, `transactions` post/reconcile, `requests/:id/transition`, `requests/:id` orphan-delete, `staff/:id/terminate`) wraps its Firestore writes in `getAdminDb().runTransaction()` — confirmed by direct evidence in every route listed in §2.

```
Cloud Function (onCall aiAdminQuery) → runAiAdminQuery() [shared server/aiAdmin/orchestrator.ts] → server/aiAdmin/firestoreTools.ts → Firestore (read-only)
```
`functions/src/index.ts:7` imports `runAiAdminQuery` directly from `../../server/aiAdmin/orchestrator` — this is the **same** orchestrator the Express `/api/ai-admin-query` route uses (`server/routes/ai.routes.ts:15`), so the AI admin tool logic is single-sourced but has two independent network entry points with two independent rate limiters (Express in-memory `aiAdminQueryRateLimit`, Function Firestore-backed `ai_admin_rate_limits`).

```
Manual script invocation (npx tsx / node scripts/*.{ts,mjs}) → firebase-admin (own init, not server/services/firebaseAdmin.ts) → Firestore
```
Every script in `scripts/` initializes its own `firebase-admin/app` instance independently (`applicationDefault()` or `cert(serviceAccountPath)`) rather than importing `server/services/firebaseAdmin.ts` — these are standalone CLI tools, not part of the running Express process, and were not found wired into any `package.json` script that runs automatically (no cron/scheduled-job runner found in this pass — `REQUIRES DEEPER VALIDATION` whether any CI/deploy step invokes them automatically).

No chain in this codebase could not be traced — every backend Firestore write's HTTP route (or script entry point) and immediate caller is directly visible in the same file (no dynamic dispatch, no indirection through an unopened module).

---

## 4. Firestore Collection → Backend Usage Matrix

| Firestore Path | Backend File | Operation(s) | Route/Caller | Tenant Source |
|---|---|---|---|---|
| `users` (top-level) | `admin.routes.ts:158,274,376,380` | create, update (merge), delete | POST `/admin/users`, PATCH `/admin/users/:uid/authorization`, DELETE `/admin/users/:uid` | `organizationId` from validated body / token claim, cross-checked via `requireOrganizationAccess` |
| `users` (top-level) | `authorizationRequests.ts:156` | update (merge, `permissions` only) | `approvePendingAuthorizationRequest()` (called from `admin.routes.ts` approve route) | inherited from the pending request doc |
| `users` (top-level) | `requests.routes.ts:157` | read | POST `/requests/:id/transition` (actor name/signature lookup) | n/a (read by `user.uid`, the caller's own doc) |
| `users` (top-level) | `officialSender.ts:78` | read (query by email) | `resolveOrganizationIdForEmail()` ← password-reset route | none (used to determine org, not gated by one) |
| `users` (top-level) | `sync-auth-claims.ts:20`, `sync-users-to-governance.ts:71`, `generate-users-report.ts:23`, `ensure-testsprite-roles.mjs:45`, `export-testsprite-tokens.mjs:61` | read (scripts) | manual script run | n/a (script-scoped, `SYNC_ORG_ID` env var where applicable) |
| `organizations/{orgId}/beneficiaries` | `admin.routes.ts:63-69` | read (paginated) | GET `/admin/beneficiaries` | `organizationId` from validated query, `requireOrganizationAccess` |
| `organizations/{orgId}/beneficiaries` | `admin.routes.ts:504-511` | read (query, `where('nationalId','==',...)`) | POST `/admin/check-national-id` | `user.organizationId` from auth token |
| `organizations/{orgId}/beneficiaries` | `requests.routes.ts:44-50` | read | `isOrphanAidRequest()` ← DELETE `/requests/:id` | function param, caller-supplied `organizationId` |
| `organizations/{orgId}/beneficiaries` | `firestoreTools.ts` (multiple) | read (full-scan via `fetchAllOrgCollectionDocs`) | AI admin tools `fetch_beneficiaries`, `fetch_aid_cases`, `fetch_budget_month_report` | `ctx.organizationId` from AI query context |
| `organizations/{orgId}/aidRequests` | `requests.routes.ts:72-98,152-334,377` | read, update, delete | DELETE `/requests/:id`, POST `/requests/:id/transition`, GET `/requests/:id/workflow` | `organizationId` from body/query, `requireOrganizationAccess` |
| `organizations/{orgId}/aidRequests` | `firestoreTools.ts` | read (date-range scan) | AI tools `fetch_aid_cases`, `fetch_latest_aid_cases_raw`, `fetch_budget_month_report` | `ctx.organizationId` |
| `organizations/{orgId}/aidRequests` | `seed-testsprite-fixtures.mjs:87` | create | manual script | script-scoped org constant |
| `organizations/{orgId}/aidRequests` | `analyze-closed-count-diff.mjs:34` | read | manual script | script-scoped |
| `organizations/{orgId}/budgets` | `finance.routes.ts:213-654` | create, update, delete | POST/PATCH/DELETE `/finance/budgets*`, `/finance/budgets/sync-request`, `/finance/budgets/by-request/:requestId` | `user.organizationId` |
| `organizations/{orgId}/budgets` | `requests.routes.ts:93,97` | delete (linked to orphan aid request) | DELETE `/requests/:id` | `organizationId` param |
| `organizations/{orgId}/budgets` | `admin.routes.ts:559-595` | read, delete (linked to terminated staff, transactional) | POST `/admin/staff/:staffId/terminate` | `user.organizationId` |
| `organizations/{orgId}/budgets` | `finance.routes.ts:681-756` (staff-payments) | create (payroll-linked budget entry, transactional) | POST `/finance/staff-payments` | `user.organizationId` |
| `organizations/{orgId}/budgets` | `firestoreTools.ts:409-420` | read | AI tool `fetch_budget_month_report` | `ctx.organizationId` |
| `organizations/{orgId}/budgetEstimates` | `firestoreTools.ts:448` | read | AI tool `fetch_budget_month_report` | `ctx.organizationId` |
| `organizations/{orgId}/journal_transactions` | `finance.routes.ts:109-146,841-976` | create, read, update | GET `/finance/journal-transactions`, POST `/finance/transactions`, POST `/finance/transactions/:id/reconcile` | `user.organizationId` (query and body both cross-checked against `organizationId !== user.organizationId` unless `isSuperAdmin`) |
| `organizations/{orgId}/journal_transactions` | `firestoreTools.ts` (multiple) | read | AI tools `fetch_transactions`, `aggregate_donation_inflows`, `fetch_donor_summary`, `fetch_budget_month_report` | `ctx.organizationId` |
| `organizations/{orgId}/staffMembers` | `admin.routes.ts:557-596` | read, delete (transactional) | POST `/admin/staff/:staffId/terminate` | `user.organizationId` |
| `organizations/{orgId}/staffMembers` | `finance.routes.ts:679-698` | read | POST `/finance/staff-payments` (existence check) | `user.organizationId` |
| `organizations/{orgId}/staffMembers` | `sync-users-to-governance.ts:36,169-197` | read, create, update (merge) | manual script | `SYNC_ORG_ID` env var (default `jamal-khair-main`) |
| `organizations/{orgId}/staffPayments` | `finance.routes.ts:559,679-757,766-802` | read, create, update (transactional) | `/admin/staff/:staffId/terminate` (read+delete), POST `/finance/staff-payments`, POST `/finance/payroll/:id/approve` | `user.organizationId` |
| `organizations/{orgId}/boardMembers` | `sync-users-to-governance.ts:39,109-136` | read, create, update (merge) | manual script | `SYNC_ORG_ID` env var |
| `organizations/{orgId}/authorization_change_requests` | `authorizationRequests.ts:43-73,106-216` | create, read, update | `createPendingAuthorizationRequest`, `approvePendingAuthorizationRequest`, `rejectPendingAuthorizationRequest` ← admin.routes authorization endpoints | `input.organizationId` (caller-supplied, itself derived from `requireOrganizationAccess`) |
| `organizations/{orgId}/governance_audit_logs` | `authorizationRequests.ts:82-96,159-167,207-215` | create (`.create()`, append-only) | same as above, plus direct `writeGovernanceAuditLog()` call from `admin.routes.ts` (create user, update authorization) | same |
| `organizations/{orgId}/financial_audit_logs` | `finance.routes.ts` (9 sites), `requests.routes.ts` (3 sites), `admin.routes.ts:588` | create (`.create()`, always inside a transaction), read (GET `/finance/audit-logs`, GET `/requests/:id/workflow`) | every finance/workflow write endpoint | `user.organizationId` / `orgId` param |
| `organizations/{orgId}/financial_idempotency` | `finance.routes.ts:215,326-331,683,749-754,842,920-924` | read (existence check), create | POST `/finance/budgets`, POST `/finance/staff-payments`, POST `/finance/transactions` | `orgRef` (already org-scoped path) |
| `organizations/{orgId}/workflow_idempotency` | `requests.routes.ts:154,163-180,323-335` | read, create | POST `/requests/:id/transition` | `orgRef` |
| `organizations/{orgId}/cost_centers` | `finance.routes.ts:254-334,845-899` | create, read, update (transactional) | POST `/finance/budgets` (optional cost-center creation), POST `/finance/transactions` (consumed-piasters update) | `orgRef` |
| `organizations/{orgId}/counters` | `requests.routes.ts:258-265` | read, set (merge) — `disbursement_${year}` doc | POST `/requests/:id/transition` (Approved→Disbursement transition, serial number allocation) | `orgRef` |
| `organizations/{orgId}/settings/contactInfo` | `officialSender.ts:46` | read | `loadOrganizationContactEmail()` ← all outbound email senders | function param |
| `organizations/{orgId}/eligibilityCriteria` | `cleanup-policy-axes.mjs:98` | read/write (not field-enumerated this pass) | manual script | script param |
| `organizations/{orgId}/settings` | `cleanup-policy-axes.mjs:132` | read/write (not field-enumerated this pass) | manual script | script param |
| `organizations` (top-level doc) | `migrate-organization-slugs.mjs` (multiple), `cleanup-notifications.mjs:48` (`--all-orgs` mode) | read, update | manual script | n/a (script enumerates all orgs) |
| `organizations/{orgId}/notifications` | `cleanup-notifications.mjs:129` | delete only (batched) | manual script | CLI `--org=` arg or env var |
| `notifications` (top-level) | `cleanup-notifications.mjs:88` | delete only (filtered client-side by `organizationId` field, batched) | manual script | CLI arg (used as a filter, not a write-time source) |
| `notifications_queue` (top-level) | `cleanup-notifications.mjs:114` | delete only (batched, unconditional) | manual script | none (collection has no `organizationId` field, confirmed consistent with frontend report) |
| `ai_admin_rate_limits` (top-level) | `functions/src/index.ts:27-43` | read, create, update (transactional counter) | `aiAdminQuery` Callable Function | keyed by `uid`, not org-scoped (rate limit is per-user, not per-org) |
| `systemConfig/emailTemplates` (single doc) | `emailTemplates.ts:12,100` | read, write (`.set()`) | GET/PATCH `/admin/email-templates` | global, not org-scoped (shared across all orgs — same as `systemConfig/main` in the frontend report) |
| root `beneficiaries`/`aidRequests`/`budgets`/`notifications` (legacy) | `migrate-legacy-root-data.mjs` | read, copy (batched `.set(merge)`) into `organizations/{orgId}/...` | manual script | `MIGRATION_ORG_ID` env var / `DEFAULT_ORG_ID` |
| `organizations/{orgId}/beneficiaries`, `aidRequests`, `budgets`, `budgetEstimates`, `activityLogs`, ... (subcollection set) | `migrate-organization-slugs.mjs` | read, update (slug rewrite) | manual script | legacy slug → canonical slug map |

No collection group queries (`collectionGroup(`) were found anywhere in `server/`, `functions/`, or `scripts/` — every backend query targets a specific `organizations/{orgId}/{collection}` path or a top-level collection directly, confirmed by exhaustive grep of the search terms from the task's Step 1 list.

---

## 5. Complete Backend Field Contracts

### 5.1 `budgets` (`organizations/{orgId}/budgets/{id}`) — CONFIRMED, resolves baseline §21 gap

Evidence: `finance.routes.ts:202-341` (create), `:343-473` (sync-request), `:515-608` (update), `:610-654` (delete).

| Field | Type | Source | Client-controlled | Notes |
|---|---|---|---|---|
| `id` | string | `budgetRef.id` (server-generated) | no | |
| `organizationId` | string | `user.organizationId` (token claim) | no | never taken from body |
| `year` | number | validated body (`createBudgetBodySchema`) | yes (schema-validated) | |
| `category` | string, one of `BUDGET_CATEGORIES` | validated body | yes | rejects unknown values |
| `type` | string | validated body | yes | |
| `description` | string | validated body | yes | |
| `amountPiasters` | integer (piasters) | `resolveAmountPiastersInput(body)` — accepts `amountPiasters`, `amount`, or `amountEgp` and normalizes to integer piasters, throws 400 if invalid | yes, but **server-normalized** — the client cannot submit a non-integer or float-derived piaster value that survives | see §11 Money |
| `amount` | number (EGP, decimal) | `amountPiasters / 100` | server-derived | kept in parallel with `amountPiasters` — **dual representation**, same pattern the frontend report flagged for `staffMembers` |
| `date` | string (date) | validated body | yes | |
| `isReserved`, `isIndependent` | boolean | validated body, coerced `=== true` | yes | |
| `programAxis` | string | validated body, only set when `category` is `Expense`/`Payment` | yes | |
| `uploadedBy` | string (Firebase UID) | `user.uid` | server-derived | |
| `uploadedByName` | string | `body.uploadedByName` or `user.uid` fallback | yes | |
| `createdBy`/`updatedBy` | string (Firebase UID) | `user.uid` | server-derived | **immutable on update** — `IMMUTABLE_BUDGET_LINK_FIELDS` rejects any client attempt to overwrite `createdAt`/`createdBy`/`organizationId`/`id`/link fields |
| `createdAt`/`updatedAt` | Firestore `Timestamp` | `FieldValue.serverTimestamp()` | server-generated | **confirmed server-timestamp**, unlike the client-string pattern the frontend report found pervasive |
| `linkedStaffId`, `linkedStaffPaymentId`, `requestId` | string | set only by dedicated endpoints (`sync-request`, staff-payment create) | server-derived, immutable once set | manual create/update/delete explicitly reject these fields (`assertManualBudgetEntry`, 409) — enforces "payroll/request-linked entries can only change via their owning endpoint" |

Idempotency: `financial_idempotency/{idempotencyKey}` doc created in the same transaction; a repeat request with the same key returns the cached `budgetId` instead of creating a duplicate (200 vs 201).

### 5.2 `journal_transactions` (`organizations/{orgId}/journal_transactions/{id}`) — CONFIRMED, resolves baseline §21 gap

Evidence: `finance.routes.ts:804-934` (create), `:936-976` (reconcile).

| Field | Type | Source | Notes |
|---|---|---|---|
| `id` | string | `transactionRef.id` | |
| `organizationId` | string | `user.organizationId` | |
| `idempotencyKey` | string | validated body | |
| `referenceId`, `referenceCollection` | string | validated body | `referenceCollection === 'staffPayments'` triggers a linked-source-doc check/update |
| `transactionType` | string | validated body | e.g. `DONATION_INFLOW`, checked against `INFLOW_TYPES`/`OUTFLOW_TYPES` sets in `firestoreTools.ts` |
| `descriptionAr` | string | validated body, trimmed/sliced to 500 chars | |
| `currency` | string (3-char) | validated body, uppercased | |
| `entries[]` | array of `{accountId, accountNameAr, type: 'debit'\|'credit', amountPiasters, costCenterId}` | validated body | |
| `debitTotalPiasters`/`creditTotalPiasters` | integer piasters | **server-computed** by summing `entries[]` | request rejected (400) if they don't balance — `assertTransitionAllowed`-style server-enforced invariant, not client-trusted |
| `workflowState` | `'posted'` → `'reconciled'` | literal on create; `'reconciled'` set only via `/reconcile` endpoint | append-forward state machine — reconcile requires current state `'posted'`, no-ops if already `'reconciled'`, 409 otherwise |
| `createdBy` | string (Firebase UID) | `user.uid` | |
| `createdAt` | Firestore `Timestamp` | `FieldValue.serverTimestamp()` | |
| `reconciledBy`/`reconciledAt` | string (UID) / Timestamp | set on reconcile | |

Side effects inside the same transaction: if `budgetImpactPiasters > 0`, the linked `cost_centers/{costCenterId}` doc's `consumedPiasters` is incremented and checked against `allocatedPiasters` (409 if it would exceed); if `referenceCollection === 'staffPayments'`, the source payroll doc is updated to `status: 'paid'` with `journalTransactionId` back-reference.

### 5.3 `users` authorization fields (top-level `users/{uid}`) — CONFIRMED, resolves baseline §21 gap

Evidence: `admin.routes.ts:93-199` (create), `:201-325` (update authorization), `:371-386` (delete).

| Field | Type | Source | Client-controlled | Notes |
|---|---|---|---|---|
| `uid` | string | Firebase Auth-generated (`createUser()`) or URL param | server-generated on create | |
| `role` | string | validated body, checked against `ROLE_PERMISSIONS` | yes | |
| `permissions` | string[] | `immediateCustomPermissions` = requested permissions **minus** any newly-sensitive ones (`computePendingSensitiveGrants`) | partially — sensitive grants are staged, not applied | see maker-checker flow §5.4 |
| `organizationId` | string | request body on create; on update, `requestedOrganizationId?.trim() || user.organizationId || PRIMARY_ORGANIZATION_ID` | yes on create, fallback-chained on update | `requireOrganizationAccess()` still enforces the acting admin's own org matches |
| `accessibleOrganizations` | string[] | `[organizationId]` (always single-element in code seen) | server-derived | |
| `status` | `'Approved'` (create, hardcoded) / caller-supplied (update) | | | update: `disabled: status === 'Rejected'` also sets Firebase Auth account disabled state, and `revokeRefreshTokens()` is called on rejection |
| `createdBy`/`updatedBy` | string (Firebase UID) | `requestUser.uid` / `user.uid` | server-derived | |
| `createdAt` | Firestore `Timestamp` | `FieldValue.serverTimestamp()` on create | server-generated | contradicts the frontend report's finding that `users` write-side timestamp behavior was unconfirmed — **now confirmed: server-side `serverTimestamp()`** |
| `updatedAt` | Firestore `Timestamp` | `FieldValue.serverTimestamp()` on update | server-generated | |
| `name`, `username`, `email`, `branchId`, `imageurl` | string | validated body | yes | |

Self-edit is explicitly blocked (`isSelfAuthorizationEdit`, 403) — no admin, including one with `manage_users`, can change their own role/permissions/status through this endpoint.

**Firebase Auth side-effects** (not Firestore, but directly coupled): `createUser()`, `setCustomUserClaims()` (role/organizationId/accessibleOrganizations/permissions/isSuperAdmin/status), `updateUser()` (disabled/displayName/email), `deleteUser()`, `revokeRefreshTokens()`. These are the actual source of the JWT claims `requireApiAuth` reads on every subsequent request (§9).

### 5.4 `authorization_change_requests` (`organizations/{orgId}/authorization_change_requests/{id}`) — CONFIRMED, resolves baseline §21 gap (write side)

Evidence: `server/services/authorizationRequests.ts:40-73` (create), `:118-182` (approve), `:184-216` (reject).

| Field | Type | Source |
|---|---|---|
| `organizationId`, `targetUid`, `requestedBy`, `role`, `accountStatus`, `accessibleOrganizations` | mixed | function params, sourced from the calling route's validated body/token |
| `finalPermissions` | string[] | full merged permission set that will apply once approved |
| `immediatePermissions` | string[] | what's live right now (non-sensitive subset) |
| `pendingSensitivePermissions` | string[] | the gated subset — computed via `computePendingSensitiveGrants(role, requested, previousEffective)` |
| `status` | `'PendingApproval'\|'Approved'\|'Rejected'` | state machine |
| `approvedBy`/`approvedAt`, `rejectedBy`/`rejectedAt` | string (UID) / Timestamp | set by approve/reject transaction |
| `createdAt`/`updatedAt` | Firestore `Timestamp` | `FieldValue.serverTimestamp()` |

**Two-person rule, server-enforced**: `approvePendingAuthorizationRequest` throws 403 if `requestedBy === approverUid` OR `targetUid === approverUid` — neither the requester nor the beneficiary of a sensitive-permission grant can approve their own request. This is real, tested authorization logic, not a UI-only convention.

### 5.5 `financial_audit_logs` / `governance_audit_logs` (`organizations/{orgId}/...`) — CONFIRMED, new collections not in the frontend report

Both are **append-only** (`.create()`, never `.set()`/`.update()`), always written inside the same transaction as the operation they're auditing (financial_audit_logs) or immediately after (governance_audit_logs — not always transactional, e.g. `writeGovernanceAuditLog` in `admin.routes.ts:178-184` runs outside any transaction).

`financial_audit_logs` fields (varies slightly per call site, union of all seen): `organizationId`, `action` (enum string, e.g. `CREATE_BUDGET_ENTRY`, `UPDATE_BUDGET_ENTRY`, `DELETE_BUDGET_ENTRY`, `SYNC_REQUEST_BUDGET_CREATE/UPDATE/DELETE`, `DELETE_REQUEST_BUDGET_ENTRIES`, `CREATE_STAFF_PAYMENT`, `APPROVE_PAYROLL`, `POST_TRANSACTION`, `RECONCILE`, `TERMINATE_STAFF`, `ORPHAN_AID_REQUEST_PURGE`, `AID_DISBURSEMENT_SEAL`), `budgetId`/`transactionId`/`requestId`/`payrollId`/`staffId` (whichever applies), `actorId` (Firebase UID), `actorName`, `actorRole` (only on workflow-related entries), `previousPayload`/`newPayload` (full before/after snapshot on update/delete), `ip` (`req.ip`), `userAgent` (`req.get('user-agent')`), `appendOnly: true` (explicit self-declaring flag on a few entries), `createdAt` (`FieldValue.serverTimestamp()`).

`governance_audit_logs` fields: `organizationId`, `action` (`CREATE_USER`, `UPDATE_USER_AUTHORIZATION`, `REQUEST_SENSITIVE_PERMISSIONS`, `APPROVE_SENSITIVE_PERMISSIONS`, `REJECT_SENSITIVE_PERMISSIONS`), `actorId`, `targetUid`, `details` (free-form object), `createdAt` (`FieldValue.serverTimestamp()`).

**Both are always org-scoped by path** (`organizations/{orgId}/financial_audit_logs`, `organizations/{orgId}/governance_audit_logs`) — neither has the top-level `audit_logs` rule-mismatch problem the frontend report found, because they are never written to a top-level collection at all.

### 5.6 `financial_idempotency` / `workflow_idempotency` (`organizations/{orgId}/...`) — CONFIRMED, new collections

Doc ID = the client-supplied `idempotencyKey` itself (16-128 chars per schema, `validateBody`). Fields: whatever result-identifying IDs the operation produced (`budgetId`, `paymentId`+`budgetId`, `transactionId`, `requestId`+`targetStatus`+`resultStatus`+`disbursementSerial`+`disbursementHash`), `createdBy`, `createdAt` (`FieldValue.serverTimestamp()`). Existence of the doc (checked inside the same transaction as the real write) makes the endpoint idempotent — a retried request with the same key returns the original result instead of double-applying the operation. This is the concrete implementation of the maker-checker/idempotency behavior the frontend report inferred existed server-side but could not read (baseline §19).

### 5.7 `cost_centers` (`organizations/{orgId}/cost_centers/{id}`) — CONFIRMED, new collection

Fields: `id`, `organizationId`, `nameAr`/`nameEn`/`descriptionAr` (sanitized/length-capped strings), `totalBudgetLimitPiasters`, `allocatedPiasters`, `consumedPiasters` (starts at `0`, incremented transactionally by `journal_transactions` posts), `isActive: true`, `createdBy`, `createdAt`/`updatedAt` (`FieldValue.serverTimestamp()`). All three money fields are validated `Number.isSafeInteger(...) && > 0` server-side before write — no client float/string values reach Firestore here.

### 5.8 `counters` (`organizations/{orgId}/counters/disbursement_{year}`) — CONFIRMED, new collection

Fields: `seq` (number, incremented per disbursement), `year`, `updatedAt` (`FieldValue.serverTimestamp()`). Read-then-write inside the same transaction that seals a disbursement (`requestRoutes.ts:257-267`) — generates `DIS-{year}-{seq:6-digit}` serial numbers. This is the append-only, tamper-evident disbursement numbering the frontend report's `disbursementSerial`/`disbursementHash` fields (seen client-read-only) actually originate from.

---

## 6. Backend CRUD Matrix

| Collection | Create | Read | Update | Delete | Batch | Transaction | Listener |
|---|---|---|---|---|---|---|---|
| `users` | ✅ `admin.routes.ts:158` | ✅ multiple | ✅ `:274` (merge), `authorizationRequests.ts:156` (merge) | ✅ `:380` | — | — | none (Admin SDK, no `onSnapshot` anywhere in `server/`) |
| `organizations/{orgId}/beneficiaries` | not found | ✅ multiple | not found | not found | — | — | none |
| `organizations/{orgId}/aidRequests` | not found (scripts only, fixtures) | ✅ multiple | ✅ `requests.routes.ts:310` | ✅ `:98` (transactional, orphan only) | — | ✅ | none |
| `organizations/{orgId}/budgets` | ✅ | ✅ (via transaction reads) | ✅ | ✅ | — | ✅ (every write) | none |
| `organizations/{orgId}/journal_transactions` | ✅ | ✅ | ✅ (`workflowState` only) | not found | — | ✅ | none |
| `organizations/{orgId}/staffMembers` | script only | ✅ | script only (merge) | ✅ `admin.routes.ts:596` (transactional) | — | ✅ (delete) | none |
| `organizations/{orgId}/staffPayments` | ✅ | ✅ | ✅ (`status`/`approvedBy`) | ✅ (transactional, on staff termination) | — | ✅ | none |
| `organizations/{orgId}/boardMembers` | script only | script only | script only (merge) | not found | — | — | none |
| `organizations/{orgId}/authorization_change_requests` | ✅ | ✅ | ✅ (status transitions) | not found | — | ✅ (approve/reject) | none |
| `organizations/{orgId}/financial_audit_logs` | ✅ (append-only, `.create()`) | ✅ | not found (rule: none) | not found | — | ✅ (co-transactional with the audited write) | none |
| `organizations/{orgId}/governance_audit_logs` | ✅ (append-only) | not found (no read endpoint) | not found | not found | — | partial (2 of 3 sites) | none |
| `organizations/{orgId}/financial_idempotency` | ✅ | ✅ (existence check) | not found | not found | — | ✅ | none |
| `organizations/{orgId}/workflow_idempotency` | ✅ | ✅ | not found | not found | — | ✅ | none |
| `organizations/{orgId}/cost_centers` | ✅ | ✅ | ✅ (`consumedPiasters`) | not found | — | ✅ | none |
| `organizations/{orgId}/counters` | ✅ (`.set(merge)`, first-write-creates) | ✅ | ✅ (same `.set(merge)`) | not found | — | ✅ | none |
| `organizations/{orgId}/settings/contactInfo` | not found | ✅ | not found | not found | — | — | none |
| `systemConfig/emailTemplates` | ✅ (first write) | ✅ | ✅ | not found | — | not found | none |
| `organizations/{orgId}/notifications` | not found | not found | not found | ✅ (script, batched) | ✅ | not found | none |
| `notifications` (top-level) | not found | not found | not found | ✅ (script, batched, filtered) | ✅ | not found | none |
| `notifications_queue` (top-level) | not found | not found | not found | ✅ (script, batched) | ✅ | not found | none |
| `workflow_tasks` | **none anywhere** | **none anywhere** | **none anywhere** | **none anywhere** | — | — | none |
| `workflow_history` | **none anywhere** | **none anywhere** | **none anywhere** | **none anywhere** | — | — | none |
| `audit_logs` (top-level) | **none anywhere** | **none anywhere** | **none anywhere** | **none anywhere** | — | — | none |
| `documents` (any path) | **none anywhere** | **none anywhere** | **none anywhere** | **none anywhere** | — | — | none |
| `organizations/{orgId}/eligibilityCriteria` | script (unconfirmed exact op) | script | script | script | — | — | none |
| `ai_admin_rate_limits` | ✅ (Function only) | ✅ | ✅ (`FieldValue.increment(1)`) | not found | — | ✅ | none |

No `onSnapshot`/realtime listener exists anywhere in `server/`, `functions/`, or `scripts/` — confirmed by exhaustive grep. The backend is purely request/response; all realtime behavior in this app is client-side (`useEnterpriseStore.ts` per the frontend report).

---

## 7. Backend Query Contract

- `users`: `.where('email','==',normalizedEmail).limit(1)` (`officialSender.ts:80`); `.where('email','==',email).limit(1)` (`ensure-testsprite-roles.mjs:45`); `.where('organizationId','==',ORG_ID)` (`sync-users-to-governance.ts:71`).
- `organizations/{orgId}/beneficiaries`: `.orderBy('createdAt','desc')` + cursor pagination (`admin.routes.ts:68`); `.where('nationalId','==',nationalId).limit(1)` (`admin.routes.ts:508`).
- `organizations/{orgId}/budgets`: `.where('requestId','==',requestId)` (sync-request, delete-by-request, orphan-purge, staff-terminate); `.where('linkedStaffId','==',staffId)` and `.where('type','==','أجور ورواتب')` (staff-terminate); `.where('year','==',year).limit(400)` (AI tool `loadBudgetDocsForYear`).
- `organizations/{orgId}/journal_transactions`: `.where('referenceId','==',referenceId).orderBy('createdAt','desc')`; `.where('workflowState','==',workflowState).orderBy('createdAt','desc')`; `.orderBy('createdAt','desc').limit(...)` (AI tools, capped at `AI_ADMIN_MAX_QUERY_LIMIT`).
- `organizations/{orgId}/financial_audit_logs`: `.where('requestId','==',requestId).orderBy('createdAt','desc')`; `.where('action','==',action).orderBy('createdAt','desc')`; default `.orderBy('createdAt','desc')` — all paginated via `paginateOrderedQuery`.
- `organizations/{orgId}/staffPayments`: `.where('staffId','==',staffId)` (staff-terminate).
- `organizations/{orgId}/aidRequests`: `.orderBy('createdAt','desc').limit(50)` with a fallback to unordered `.limit(200)` + in-memory sort if the index is missing (`firestoreTools.ts:347-364` — notable defensive pattern not seen anywhere in the frontend report).
- Full-collection scans (not `where`-filtered, paginated via `startAfter` cursor up to `ORG_COLLECTION_MAX_DOCS = 15,000`): `fetchAllOrgCollectionDocs()` used for `beneficiaries` and `aidRequests` by every AI admin report tool — **every one of these queries is already organization-scoped by path** (`organizations/{orgId}/{collection}`), so the "no org filter" pattern the frontend report flagged for `workflow_tasks` does not recur here — org isolation here is structural (subcollection path), not filter-based.
- `notifications` (top-level, script only): unfiltered `.get()`, then filtered **in memory** by `organizationId` field match (`cleanup-notifications.mjs:88-92`) — confirms the field exists on at least some documents (consistent with the frontend report's writer evidence) but the backend performs no server-side `where` on it.

No compound (`where`+`where`) queries requiring a composite index were found beyond the date-range scan in `orgCollectionScan.ts` (`where('createdAt','>=',...).where('createdAt','<=',...).orderBy('createdAt','desc')`), which has an explicit fallback path if the query throws (assumed to be a missing-index failure).

---

## 8. Backend Tenant Isolation

| Route pattern | organizationId source | Validation |
|---|---|---|
| GET `/admin/beneficiaries` | validated query param | `requireOrganizationAccess(req, organizationId)` — throws 403 unless `user.isSuperAdmin` or `user.organizationId === organizationId` |
| POST `/admin/users` | validated body | same `requireOrganizationAccess` |
| PATCH `/admin/users/:uid/authorization` | body, fallback to `user.organizationId`, fallback to `PRIMARY_ORGANIZATION_ID` constant | `requireOrganizationAccess` after the fallback chain resolves |
| DELETE `/admin/users/:uid` | looked up from the target user's own Firestore doc (`userDocument.get('organizationId')`) | `requireOrganizationAccess` against the *looked-up* org, not caller-supplied — cannot be spoofed via a body param |
| `/finance/*` (budgets, transactions, staff-payments, payroll) | always `user.organizationId` from the verified token — **never taken from the request body for the create paths** | implicit (no cross-org path possible since it's never client-supplied) |
| GET `/finance/audit-logs`, GET `/finance/journal-transactions` | validated query param | explicit `if (organizationId !== user.organizationId && !user.isSuperAdmin) return 403` |
| `/requests/:id/transition`, `/requests/:id`, `/requests/:id/workflow` | body/query param | `requireOrganizationAccess` |
| `/ai-admin-query` | `body.organizationId \|\| user.organizationId` | `requireOrganizationAccess` before `runAiAdminQuery` |
| `aiAdminQuery` Callable Function | `payload.organizationId \|\| token claim` | manual check: `if (!isSuperAdmin && requestedOrgId !== organizationId) throw HttpsError('permission-denied', ...)` — same policy as the Express route, independently re-implemented (not shared code) |
| `resolveOrganizationIdForEmail` (password reset) | Auth custom claim first, Firestore `users` query fallback, `PRIMARY_ORGANIZATION_ID` constant as final fallback | **no validation at all** — but this is intentional: password reset must work for the requesting email regardless of which org it belongs to; it is not an authenticated, cross-org-sensitive operation itself, since it only determines the *email template branding*, not any data access |

**Verdict**: every backend endpoint that reads or writes org-scoped data enforces `organizationId` via `requireOrganizationAccess()` (`server/middleware/permissions.ts:34-43`), which is a **real, non-bypassable check** — `user.organizationId` itself comes only from the verified Firebase ID token's custom claims (`requireApiAuth`, `server/middleware/auth.ts:20-37`), which in turn are only ever set server-side via `getAdminAuth().setCustomUserClaims()` (never client-writable). This is a materially stronger tenant-isolation guarantee than anything found client-side in the frontend report — there is no equivalent of the `workflow_tasks` gap (missing field + missing rule check) anywhere in the backend's own collections, because the backend's authorization is enforced in code on every request rather than relying on a Firestore rule.

`REQUIRES DEEPER VALIDATION`: whether `PRIMARY_ORGANIZATION_ID` (used as a fallback in the authorization-update route and in `resolveOrganizationIdForEmail`) could, in some edge case, let an org-A admin silently write to org-B's primary organization if their own `user.organizationId` is somehow empty — the `requireOrganizationAccess` check runs *after* the fallback resolves, using the fallback's value, so in principle a token with an empty `organizationId` claim (which `requireApiAuth` itself blocks unless `isSuperAdmin`, per `auth.ts:24`) would already have been rejected before reaching this code — not independently exploited/tested this pass, but the static code path does not appear reachable by a non-super-admin without a valid org claim already present.

---

## 9. Firebase UID Dependencies

| Field | Collection | Evidence | Kind |
|---|---|---|---|
| `uid` (doc ID) | `users` | `createUser()` return value / URL param | Firebase UID |
| `createdBy`, `updatedBy` | `users`, `budgets`, `cost_centers` | `user.uid`/`requestUser.uid` from the verified token | Firebase UID |
| `actorId` | `financial_audit_logs`, `governance_audit_logs` | `user.uid` | Firebase UID |
| `approvedBy`, `rejectedBy`, `reconciledBy`, `paidBy` | `authorization_change_requests`, `journal_transactions`, `aidRequests` (`financeApproval.userId`) | `input.approverUid`/`user.uid` | Firebase UID |
| `targetUid`, `requestedBy` | `authorization_change_requests` | function params, always Firebase UIDs by call convention | Firebase UID |
| `uploadedBy` | `budgets` | `user.uid` | Firebase UID |
| `linkedUserId` | `staffMembers`, `boardMembers` (script writer) | `user.uid` (from the `users` doc being synced) | Firebase UID |
| `workflowHistory[].actorId` | `aidRequests` | `user.uid` | Firebase UID |
| `financeApproval.userId`, `adminApproval.userId` | `aidRequests` | `user.uid` | Firebase UID |
| `disbursementHash` digest input `actorId` | derived field in `financial_audit_logs.AID_DISBURSEMENT_SEAL` | `user.uid` | Firebase UID (hashed into the digest, not stored raw beyond the audit log's own `actorId` field) |

Every UID field found server-side is, like the frontend report's finding, a **plain string at rest** — the backend never stores a decoded token or Auth object, only the `uid` string extracted by `requireApiAuth` from `decoded.uid` (`server/middleware/auth.ts:32`). This confirms the frontend report's migration-favorable conclusion applies equally to the backend: every UID reference here can be repointed to a MariaDB `users.id` via a value-remap, not a structural change.

One backend-only nuance: `authorization_change_requests.targetUid`/`requestedBy` and the two-person-rule check in `approvePendingAuthorizationRequest` (§5.4) depend on **comparing raw UID strings for equality** (`requestedBy === input.approverUid`) — any future remap must preserve UID-equality semantics exactly, since this is a live security control, not just a display/reference field.

---

## 10. Timestamp Contract

| Mechanism | Where confirmed | Fields |
|---|---|---|
| `FieldValue.serverTimestamp()` | pervasive across every backend write in `admin.routes.ts`, `finance.routes.ts`, `requests.routes.ts` (counter/idempotency docs only — see next row for `aidRequests` itself), `authorizationRequests.ts`, `emailTemplates.ts`, `functions/src/index.ts` | `users.createdAt/updatedAt`, `budgets.createdAt/updatedAt`, `cost_centers.createdAt/updatedAt`, `financial_audit_logs.createdAt`, `governance_audit_logs.createdAt`, `financial_idempotency.createdAt`, `workflow_idempotency.createdAt`, `journal_transactions.createdAt/reconciledAt`, `authorization_change_requests.createdAt/updatedAt/approvedAt/rejectedAt`, `staffPayments.createdAt/approvedAt/paidAt`, `counters.updatedAt` |
| Client (server-process) ISO string, `new Date().toISOString()` | `requests.routes.ts:203` (`timestamp` var used throughout the transition handler) | `aidRequests.updatedAt`, `workflowHistory[].timestamp`, `approvedAt`/`rejectedAt`/`paidAt` (**on the `aidRequests` doc itself**, not the audit log), `financial_audit_logs` entries do NOT reuse this value — they get their own `FieldValue.serverTimestamp()` in the same transaction, so **the audit log and the request doc it's auditing can carry two different timestamp mechanisms for what is conceptually the same instant** |
| Firestore `Timestamp` read via `.toDate()`/serialized | `server/utils/firestore.ts:1-9` (`serializeFirestoreTimestamp`), used by every paginated read endpoint | converts whichever of the above was actually stored into an ISO string for the API response — **this is the client-visible confirmation of the frontend report's finding that `notifications.createdAt` (and by extension other server-written fields) can be Timestamp objects rather than strings** |

**New finding**: within a single transaction (`requests.routes.ts` transition handler), the backend deliberately uses a JS `Date`/ISO string (`timestamp`) for the primary document update instead of `FieldValue.serverTimestamp()` — this appears intentional, since the same `timestamp` value is reused to compute `disbursementHash` (a value that must be deterministic and known *before* commit, which `serverTimestamp()`'s server-resolved sentinel value cannot provide inside client code prior to commit). This is a legitimate technical reason for the mixed representation, not an oversight — worth carrying into the MariaDB timestamp-column design (§19).

---

## 11. Money Contract

Every backend financial write is **integer piasters**, and — unlike the frontend report's `REQUIRES DEEPER VALIDATION` verdict for `budgets`/`journal_transactions` (write side unopened) — this is now fully confirmed with server-side validation, not just a naming convention:

| Field | Source | Transformation | Validation |
|---|---|---|---|
| `budgets.amountPiasters` | `resolveAmountPiastersInput(body)` (`shared/api-types`, opened as a representative sample in the field-by-field report's §24.2 — exact rounding rule for `resolveAmountPiastersInput` itself still not independently re-opened) | body → `resolveAmountPiastersInput` → integer piasters; throws 400 on failure | `Number.isSafeInteger(amountPiasters) && amountPiasters > 0` enforced again on update (`finance.routes.ts:555`) |
| `budgets.amount` | `amountPiasters / 100` | server-derived, decimal EGP — kept only as a display convenience field alongside the authoritative integer | none needed (derived) |
| `journal_transactions.debitTotalPiasters`/`creditTotalPiasters` | summed from `entries[].amountPiasters` (each entry pre-validated by schema — **confirmed schema-level via `shared/api-types/finance.ts`'s `positivePiastersSchema`, field-by-field report §24.2**) | server-computed sum, not client-supplied directly | balance check: reject (400) unless debit total === credit total; **`entries` array itself is schema-bounded `.min(2).max(50)` per §24.2** |
| `cost_centers.totalBudgetLimitPiasters`/`allocatedPiasters`/`consumedPiasters` | body (limit/allocated), `0` initial (consumed) | none | `Number.isSafeInteger(...) && > 0` for limit/allocated; consumed is incremented only via validated transaction math |
| `staffPayments.amountPiasters` | validated body | none (passed straight through to both the payment doc and the linked budget doc) | schema-validated (`createStaffPaymentBodySchema`, not opened field-by-field) |
| `financial_audit_logs.amountPiasters` (where present, e.g. `AID_DISBURSEMENT_SEAL`) | `readRequestAmountPiasters()`/`readRequestApprovalAmountPiasters()` (`server/requestWorkflow.ts:69-116`) | reads `aidItems[].approvedValuePiasters` (preferred) or legacy `.approvedValue` (decimal EGP) × 100, rounded | `FINANCE_DIRECT_APPROVAL_LIMIT_PIASTERS = 12_000_000` (120,000 EGP) hard-coded server-side ceiling requiring `ExecutiveDirector` role above that amount — **this is the concrete implementation of the approval-ceiling rule the frontend report could only see referenced in a doc comment** |

No backend code was found writing money as a float or string — every financial write path funnels through an integer-piasters representation before it reaches Firestore, consistent with the Server V2 reference spec's own convention **in naming, though not in storage type — the field-by-field report's §24.3/§15 (Pass 3) found `server-v2/prisma/schema.prisma`'s `FinancialTransaction.amount` is actually a `Decimal(18,2)` column, not an integer-piasters column, a real representation difference between the current system and the reference schema worth flagging for the MariaDB design.**

---

## 12. Browser Direct vs Backend-Mediated Access

| Collection | Browser Direct | Express Backend | Both | Unknown |
|---|---:|---:|---:|---:|
| `budgets` | — (read-only via `onSnapshot`) | ✅ (all writes) | ✅ (read client, write backend) | |
| `journal_transactions` | — (read-only via `getDocs`) | ✅ (all writes) | ✅ | |
| `users` (write side: role/permissions/status/create/delete) | — | ✅ | ✅ (read client, write backend) | |
| `authorization_change_requests` | — (read-only via `onSnapshot`) | ✅ (all writes) | ✅ | |
| `financial_audit_logs`, `governance_audit_logs`, `financial_idempotency`, `workflow_idempotency`, `cost_centers`, `counters` | — | ✅ | — | these 6 collections have **no client-side reference at all** in the frontend report — backend-internal only |
| `aidRequests` (status transitions, `workflowHistory`, disbursement seal) | ✅ (`setDoc` full-replace, per baseline §4) | ✅ (`/requests/:id/transition`) | ✅ — **genuine dual-write path**, see §13 mismatch below | |
| `beneficiaries` | ✅ (`setDoc`, per baseline §4) | — (backend only reads) | — | client-write, backend-read-only |
| `staffMembers` | ✅ (client `userRoleGovernance.ts`) | delete only (`admin.routes.ts` termination); separate write via `scripts/sync-users-to-governance.ts` | ✅ — **three separate writers** (client sync, backend script sync, backend termination delete) | see §17.G |
| `boardMembers` | ✅ (client `userRoleGovernance.ts`) | — (no Express route writes it; script only) | ✅ (client + script, not Express) | |
| `staffPayments` | — (read-only, per baseline) | ✅ (create/update) | — | backend-only write, confirms baseline's suspicion |
| `documents` | ✅ (base64 inline, per baseline §5.1) | — (zero backend reference) | — | client-only, confirmed |
| `workflow_tasks` | ✅ (per baseline) | — (zero backend reference) | — | client-only, confirmed |
| `workflow_history` | code exists client-side, unreachable (per baseline) | — (zero backend reference) | — | dead everywhere |
| `notifications` (org-scoped) | ✅ (read-state update, per baseline) | delete only (cleanup script) | — | client writes, backend only deletes (maintenance) |
| `notifications` (top-level) | ✅ (`sendNotification`, per baseline) | delete only (cleanup script) | — | same pattern |
| `notifications_queue` | ✅ (write, per baseline) | delete only (cleanup script) | — | **no backend consumer/worker exists** — confirms the baseline's suspected gap; the only backend touch is deletion during manual cleanup, not draining |
| `audit_logs` (top-level) | ✅ (`ProductionLogger`, per baseline) | — (zero backend reference) | — | client-only, confirmed; the rule-mismatch finding stands unchanged |
| `activityLogs` | ✅ (client `logActivity`, per baseline) | ✅ (`requests.routes.ts:312-321`, one write site: workflow transition audit entries) | ✅ — **genuine dual-write**, different `id` scheme (`audit_${Date.now()}` server-side vs client-generated) |
| `eligibilityCriteria` | ✅ (read, writer unconfirmed per baseline) | ✅ (script, exact op unconfirmed) | possibly both | `REQUIRES DEEPER VALIDATION` — neither pass fully confirmed the writer |
| AI admin read tools (`beneficiaries`, `aidRequests`, `budgets`, `budgetEstimates`, `cost_centers`, `journal_transactions`) | read-only client-side (existing) | read-only (AI tools) | read-only both sides | no write conflict possible, listed for completeness |

**This directly satisfies the task's central objective (§13 of the task spec)**: `budgets`, `journal_transactions`, and `users`-authorization are **confirmed server-mediated-only** for writes (React never writes Firestore directly for these — confirmed both by the frontend report's absence of a write call site and this pass's confirmation that the backend is the only writer). `beneficiaries` and `documents` remain **confirmed browser-direct-only**. `aidRequests`, `activityLogs`, and `staffMembers` are **confirmed dual-write** — a materially different, more complex situation than the baseline's binary framing, detailed in §13.

---

## 13. Frontend ↔ Backend Contract Mismatches

1. **`aidRequests` dual-write, different field shapes.** Client-side `RequestModals.tsx:1336-1339` does a full-document `setDoc` (arbitrary field replace, per baseline §4). Backend `requests.routes.ts:222-232` does a targeted `.update()` with an explicit field allowlist (`status`, `updatedAt`, `updatedBy`, `updatedByName`, `workflowHistory`, `committeeNotes`, plus conditional approval/disbursement/rejection fields). If both paths can run against the same document (not confirmed whether the client `setDoc` path is still reachable for status changes, or only for other fields — `REQUIRES DEEPER VALIDATION`, still open after Pass 3), a client-side full-replace `setDoc` racing a backend transaction could silently clobber the backend's `workflowHistory` array, `disbursementSerial`/`disbursementHash` seals, or audit-relevant fields, since `setDoc` (without `merge:true`, per baseline's citation) overwrites the whole document. This is the single most consequential mismatch found this pass for data integrity.
2. **`activityLogs` dual-write, different ID scheme and field set.** Client (`firebase.ts:187-204`): auto-ID doc, fields `organizationId, userId, action, details, oldValue, newValue, timestamp (serverTimestamp)`. Backend (`requests.routes.ts:312-321`): doc ID `audit_${Date.now()}` (not collision-safe under concurrent transitions in the same millisecond — `REQUIRES DEEPER VALIDATION` whether this has ever caused an overwrite), fields `userId, userName, role, action, details, timestamp (client ISO string), organizationId` — notably **no `oldValue`/`newValue`**, and adds `userName`/`role` that the client writer never sets. A MariaDB `activity_logs` table needs to accommodate both shapes or the backend's writer needs to be reconciled with the client's field set first.
3. **`staffMembers` — three writers, two different "active" semantics, confirmed (extends baseline §18.7).** See §17.G — the client (`userRoleGovernance.ts`) and the script (`sync-users-to-governance.ts`) both write `status:'active'` + `isActive:boolean`, but the Express termination endpoint (`admin.routes.ts:588-618`) performs a **hard delete** of the document entirely — a third lifecycle model with no `status`/`isActive` involved at all.
4. **`budgets.amount` (decimal) vs `budgets.amountPiasters` (integer)** — both written by the backend on every create/update (§5.1), meaning any MariaDB migration must decide whether to keep the redundant decimal column or derive it at read time; unlike some frontend-only redundant fields, this one is deliberately maintained server-side on every single write, suggesting it's relied upon somewhere (likely legacy report code) rather than being an accidental leftover.
5. **`users.createdAt`/`updatedAt`**: baseline report listed this collection's write-side timestamp behavior as unconfirmed (§5.15); backend confirms `FieldValue.serverTimestamp()` — no mismatch, just resolves the gap.

---

## 14. Authentication & Authorization

- **Authentication**: every `/api/*` route except `POST /auth/password-reset` requires `requireApiAuth` (`server/middleware/auth.ts:15-43`) — verifies a Firebase ID token via `getAdminAuth().verifyIdToken(token, true)` (the `true` argument enables revocation checking), then requires the decoded token to carry a non-empty `role` claim and either a non-empty `organizationId` claim or `isSuperAdmin === true`; otherwise 403. All custom claims originate exclusively from `getAdminAuth().setCustomUserClaims()` calls made server-side (§5.3) — there is no path for a client to self-assign these claims.
- **Authorization**: `requirePermission(permission)` / `requireAnyPermission(...permissions)` (`server/middleware/permissions.ts:13-32`) check `user.permissions.includes(permission)` (bypassed entirely for `isSuperAdmin`). `requireOrganizationAccess(req, organizationId)` (§8) is the tenant boundary. `canAccessWorkflowAudit(user)` (`permissions.ts:45-48`) additionally restricts the workflow-audit read endpoint to `FinancialDirector`/`ExecutiveDirector`/`BoardMember` roles or super-admin.
- **Business-rule authorization** (beyond simple permission checks): `assertTransitionAllowed()` (`server/requestWorkflow.ts:132-336`) is a full role-and-state machine gating every aid-request status transition — e.g. `Admin` role is explicitly forbidden from any financial transition, `BoardMember` is read-only, the 120,000 EGP ceiling requires `ExecutiveDirector` specifically. This is real server-enforced business logic with no client-side equivalent found in either discovery pass — porting this to PHP is not optional decoration, it is the actual authorization boundary for the aid-request workflow.
- **Rate limiting**: `server/middleware/rateLimit.ts` (in-memory, IP-keyed, not Firestore-backed) gates `aiAdminQueryRateLimit`, `aiAnalyzeRateLimit`, `ocrRateLimit`, and the password-reset endpoint. The Cloud Function `aiAdminQuery` has its own, separate Firestore-backed limiter (§2) since Cloud Function instances don't share in-memory state.
- **`shared/rbac` closure (Pass 3 — see field-by-field report §24.1)**: `SENSITIVE_PERMISSIONS = ['manage_finance', 'approve_finance', 'manage_budget', 'manage_payroll']` is the exact, complete list gating the maker-checker flow — confirmed by opening `shared/rbac/sensitivePermissions.ts` directly. `ROLE_PERMISSIONS` (`shared/rbac/rolePermissionMatrix.ts`) is hand-mirrored into `firestore.rules` per its own header comment ("Keep firestore.rules / storage.rules role branches in sync with this file") — meaning the two are not generated from a single source and could drift; no drift was found or ruled out this pass.

---

## 15. Admin SDK Usage

**Confirmed: yes, the Express backend uses the Firebase Admin SDK**, and this has the consequence the task instructs to document explicitly:

> Firebase Admin SDK operations bypass Firestore Security Rules entirely. Security Rules are enforced only against requests originating from a Firebase client SDK (web/mobile) carrying an end-user's ID token; the Admin SDK, authenticated via a service account / Application Default Credentials, is a trusted-server context that Firestore does not evaluate rules against at all.

Every collection listed in §4 that the backend touches is therefore **not protected by `firestore.rules`** while being accessed through these code paths — the entire security boundary for those paths is the application code cited in §8/§14 (`requireApiAuth`, `requirePermission`, `requireOrganizationAccess`, `assertTransitionAllowed`, the two-person rule in `authorizationRequests.ts`). This is standard, expected architecture for a trusted backend (rules exist to constrain untrusted client SDK access, not backend services) — it is not itself a finding of a defect, but it does mean:

1. Any authorization bug in a route handler (missing `requireOrganizationAccess` call, wrong permission string, etc.) has **no rules-layer backstop** — unlike a purely client-Firestore collection, where even a broken UI still has to pass `firestore.rules`.
2. The `scripts/*.ts`/`*.mjs` tools (§2, §16) run with the **same trusted-server privilege** via their own independently-initialized Admin SDK instances, but have **no authorization checks at all** beyond whatever CLI flags they read — anyone able to run these scripts with valid Application Default Credentials or a service-account key has unrestricted read/write/delete across every organization's data. This is expected for an operator tool, but is a meaningful fact for the migration's threat model (§20 Security Findings).
3. `functions/src/index.ts` (`aiAdminQuery`) independently re-implements the org-access check (`requestedOrgId !== organizationId`) rather than sharing code with the Express route's equivalent logic — two independent implementations of the same security check is a latent drift risk (a fix applied to one might not be applied to the other) though both were read this pass and currently agree.

---

## 16. Dead / Legacy / Unreachable Firestore Paths

| Path/File | Status | Evidence |
|---|---|---|
| `workflow_tasks`, `workflow_history` | **Dead from the backend's perspective — zero references anywhere in `server/`, `functions/`, `scripts/`** (confirmed by exhaustive grep across all three directories) | combined with the frontend report's finding that `workflow_history`'s own client writer is unreferenced dead code, this collection has **no live writer or reader anywhere in the entire codebase, client or server** |
| `documents`, `audit_logs` (top-level) | **Dead from the backend's perspective** — same exhaustive-grep result | client-only, per baseline |
| `scripts/*.ts`/`*.mjs` (all 11 files) | **Not wired into any automated trigger found this pass** — no `package.json` script, npm lifecycle hook, cron config, or CI workflow file was found invoking them automatically; every one carries manual-usage comments (`Usage: npx tsx scripts/...`) at the top of the file | `REQUIRES DEEPER VALIDATION` — a `.github/workflows/` or CI config directory was not searched exhaustively this pass; if such automation exists it would change these from "operator-run only" to "scheduled/CI-triggered," which matters for migration planning (a scheduled job needs a PHP/cron equivalent, a manual tool may not need porting at all) |
| `functions/src/index.ts` (`aiAdminQuery`) | **Active** — not dead; independently deployable via `firebase deploy --only functions:aiAdminQuery` per the task's own briefing, and its code is live/current (imports the same orchestrator the Express route uses) | |
| `scripts/migrate-legacy-root-data.mjs`, `scripts/migrate-organization-slugs.mjs` | **Migration-only, one-time-use by design** (their own doc comments say so: "phase-d-root-to-org-copy-v1", "legacy tenant slug migration") — not part of any ongoing runtime flow | consistent with the frontend report's `src/lib/migration.ts` classification |
| `scripts/cleanup-notifications.mjs`, `scripts/cleanup-policy-axes.mjs` | **Maintenance/ops tooling**, not migration-only and not part of the live app request path — run manually as needed | |

---

## 17. Special Findings

### workflow_tasks
**No backend operation exists at all.** Confirmed by exhaustive grep of `workflow_tasks` across `server/`, `functions/`, `scripts/` — zero matches. The backend does not create, read, update, or delete this collection. Combined with the frontend report's finding (client writer exists, has no `organizationId` field, and the matching Firestore rule has no org check), this collection's security posture is **entirely determined by client code + Firestore rules**, with no backend involvement whatsoever — there is no backend-side mitigation, intentional or accidental, for the cross-tenant read gap the frontend report identified. **Pass 3 addendum: `server-v2/prisma/schema.prisma`'s own `WorkflowTask` model requires `organizationId` as a non-null FK-enforced column — the reference architecture itself treats this field as mandatory, reinforcing that its absence in the current Firestore implementation is a deviation, not an intentional design choice (field-by-field report §24.3/§25.1).**

### workflow_history
**No backend writer, no backend reader.** Same exhaustive-grep result as `workflow_tasks` — zero references anywhere server-side. Combined with the frontend report's finding that the client's own `recordTransition()`/`getHistoryForRecord()` functions have zero callers, **this collection has no live writer or reader anywhere in the entire codebase** (client or server) as of this pass. It is fully dead code end-to-end, not merely under-used. **Pass 3 addendum: Server V2's own schema DOES have a `WorkflowHistory` model (`organizationId` required, `requestId` required FK) — see field-by-field report §25.4 for the resolved recommendation (source the target table from `aidRequests.workflowHistory[]` and the backend's transition-audit writes, not from the dead top-level collection, since the latter has no data).**

### notifications
Backend touches both `organizations/{orgId}/notifications` and top-level `notifications` in exactly one place each: `scripts/cleanup-notifications.mjs`, and only to **delete**, never to write or read for application purposes. The script's own top-level-notifications deletion logic (`deleteRootNotificationsForOrg`, lines 83-111) fetches the entire unfiltered `notifications` collection and filters by `organizationId` **in application code**, not via a Firestore `where` clause — this is consistent with the frontend report's finding that the field exists on written documents, but confirms the backend never queries it server-side for any live purpose. No backend producer exists for either location; both remain exclusively client-written, per the frontend report. The two locations continue to serve what appear to be different purposes (per the baseline's Location A/B split) — this pass adds no new evidence resolving which one (if either) is authoritative, only confirms neither has backend write involvement. **Pass 3 addendum: Server V2's own `Notification` model is a single, unified, org-scoped table with no queue/channel sibling and a `readAt` timestamp instead of `isRead`+`readBy` — see field-by-field report §25.2 for the resolved recommendation (unify, with a residual `NEEDS HUMAN DECISION` on confirming Location A's creation writer actually exists).**

### notifications_queue
**Producer**: none server-side (confirmed client-only per baseline: `src/lib/notifications/engine.ts:99-157`). **Consumer/worker**: **none found anywhere** — not in `server/` (no route, service, or scheduled job references `notifications_queue`), not in `functions/src/index.ts` (the only Cloud Function in this repo is `aiAdminQuery`, unrelated), not in `scripts/` except the cleanup script's unconditional delete. **Retry logic**: the client writer sets `retryCount: 0, maxRetries: 3` (per baseline), but no code anywhere (client or server, confirmed this pass) ever reads or increments `retryCount` — the retry fields are written but never acted upon. **Delivery mechanism**: none found. **Lifecycle**: documents are written by the client and then either sit forever or are periodically bulk-deleted by the manual cleanup script — there is no evidence any queued email/SMS/WhatsApp notification is ever actually delivered through this collection. This is a stronger, now-confirmed version of the baseline's suspected gap: it is not that the consumer "wasn't found in `src/`" (implying it might be server-side) — the consumer **does not exist anywhere in this codebase**. **Pass 3 addendum: confirmed by the field-by-field report's §24.3 that Server V2's 41-model inventory contains no queue/outbound-channel model at all — this pattern has no reference-architecture equivalent to preserve. Recommendation in §25.5 there: drop, no migration.**

### audit_logs
**Verified**: the top-level `audit_logs` collection (written by client-side `ProductionLogger.ts`, per the baseline's rule-mismatch finding) has **zero backend writer** — confirmed by exhaustive grep across `server/`, `functions/`, `scripts/`. The backend never writes to this collection, so it cannot be the source of, or a workaround for, the rule mismatch the baseline identified; that finding is entirely a client-side-only issue, unaffected by anything backend-side. **Alternative audit path**: yes — the backend maintains its own, completely separate, properly org-scoped audit trails: `organizations/{orgId}/financial_audit_logs` and `organizations/{orgId}/governance_audit_logs` (§5.5). These are functionally the backend's equivalent of an audit log, but they are a different collection with a different schema, not a fallback or alternate write path for the same `audit_logs` documents the client writes. Whether the top-level `audit_logs` writes are actually being rejected by the Firestore rule in production remains `BLOCKED BY ENVIRONMENT` (no live Firestore access in this discovery task), same as the baseline's conclusion — this pass adds no new evidence on that specific runtime question, only confirms the backend is not a contributing or mitigating factor. **Pass 3 addendum: Server V2's own `AuditLog` model IS fully org-scoped (`organizationId` required, FK-enforced) — this confirms the current Firestore implementation's missing field is a genuine deviation from the reference architecture's own audit-log design (field-by-field report §24.3).**

### Documents Base64
**Verified**: the `documents` collection (any path — top-level or `organizations/{orgId}/documents`) has **zero backend reference** anywhere — confirmed by exhaustive grep. The backend does not read, write, transform, or otherwise touch the base64-inline-in-Firestore documents that `DocumentsManager.tsx` creates client-side. There is no backend-side alternative storage path for this document type, no OCR-triggered rewrite (the `/api/ocr` route in `ai.routes.ts` accepts a raw base64 image directly in the request body and returns extracted fields — it does not read from or write to the `documents` collection at all, confirmed by reading the full route), and no Storage-migration logic. This document-storage pattern is entirely client-owned, confirming the baseline's finding needs no backend-side correction and highlighting that any MariaDB/file-store migration for this flow has no existing backend code to build from — it would be new implementation, not a port.

### staffMembers
**`status` (string) and `isActive` (boolean) are both written by two independent server-side actors, in addition to the client**, extending the baseline's finding into a three-way situation:
1. **Client** (`src/lib/admin/userRoleGovernance.ts`, per baseline §5.3): writes `status: 'active'` (literal, on create) and `isActive: true/false` (on create/deactivate).
2. **Backend script** (`scripts/sync-users-to-governance.ts:171-198`): independently writes the **same two fields** (`status: 'active'` literal on create, `isActive: true` on create, `isActive: false` + `deactivatedReason: 'synced_to_board_chairman'` on a specific deactivation branch) — this is effectively a re-implementation of the client's `userRoleGovernance.ts` logic as a standalone Node script, not a call into shared code (no shared module was found between the two — `REQUIRES DEEPER VALIDATION` whether `shared/governance/userRoleMappings.ts`, which the script does import, is also used identically client-side; the mapping logic itself is shared, but the write-payload-construction code is duplicated, not shared).
3. **Backend Express route** (`admin.routes.ts:544-618`, `POST /admin/staff/:staffId/terminate`): uses a **third, different lifecycle model** — a transactional **hard delete** of the `staffMembers` document entirely (plus cascading delete of linked `staffPayments` and `budgets` entries), with **no `status`/`isActive` field involved at all**. This endpoint does not deactivate a staff member; it permanently removes the record and everything referencing it, logging only to `financial_audit_logs` (action `TERMINATE_STAFF`).

**Where each is written**: `status`/`isActive` — client `userRoleGovernance.ts` and script `sync-users-to-governance.ts` (both, redundantly). Hard-delete — only the Express termination route. **Where each is read**: `isActive` gates visibility in `useEnterpriseStore.ts` per the baseline (not re-verified this pass); `status` has no confirmed backend or (per baseline) confirmed client reader beyond being written — it may be write-only. **Whether they can diverge**: yes, trivially — the script and client both write both fields independently and are not guaranteed to run in the same order or agree (e.g., if the script runs against stale data after a client-side deactivation, `sync-users-to-governance.ts:179` sets `isActive: true` unconditionally on every "create" branch it takes, which could **resurrect** a staff member the client had just deactivated, since the script's matching logic (`findStaffMatch`) only checks `linkedUserId`/`email`, not the existing `isActive` value, before deciding whether to treat it as a fresh sync). **Which appears authoritative**: no single field is authoritative — the termination endpoint's hard-delete is the only operation with real business consequences attached (cascading deletion of payments/budgets, audit log entry, allowed only via `manage_users` permission), while `status`/`isActive` appear to be softer, redundantly-written display/filter flags maintained by two unrelated code paths that don't coordinate with each other. Per the task's instruction, no canonical-field decision is made here — this is flagged as Design Decision §21 item. **Pass 3 addendum: Server V2's own `StaffAssignment` model uses ONE canonical `status` enum field, with no parallel boolean — see field-by-field report §25.3 for the resolved recommendation (adopt the single-enum + `endsAt` pattern; residual `NEEDS HUMAN DECISION` on whether hard-delete termination is preserved or converted to a soft-delete status transition).**

---

## 18. Server V2 Cross-Reference

| Backend Firestore collection | Server V2 candidate model | Classification | Notes |
|---|---|---|---|
| `budgets` | `Budget`/`BudgetLine` (opened field-by-field in the field-by-field report §24.3: `schema.prisma:541-568`) | PARTIAL PARITY — **now confirmed, not tentative**: Server V2's `Budget` model has `fiscalYear`, `status`, `total Decimal(18,2)` — a materially simpler shape than Firestore's `budgets` (no `category`/`type`/`amountPiasters` at the top level; line-item detail lives in the separate `BudgetLine` model instead) | integer-piasters convention (Firestore/Express) vs. `Decimal(18,2)` (Server V2) is a real representation difference, not just a naming one — confirmed this pass, not merely suspected |
| `journal_transactions` | `FinancialTransaction` (opened, `schema.prisma:570-594`) | PARTIAL PARITY — **now confirmed**: single `amount Decimal(18,2)` + `direction` enum (`TransactionDirection`), not separate `debitTotalPiasters`/`creditTotalPiasters` integer fields — a real shape difference from the current system's double-entry-style ledger-line model | the current system's `entries[]` array (up to 50 debit/credit lines per transaction, schema-bounded per `shared/api-types/finance.ts`) has no direct analog in `FinancialTransaction` — Server V2's model appears to be single-line per transaction, which is a genuine architecture gap to resolve, not just a field-rename |
| `financial_audit_logs`, `governance_audit_logs` | `FinancialAuditLog`, `GovernanceAuditLog` (both opened, `schema.prisma:667-709`) | **CONFIRMED PARITY** — both Server V2 models are structurally near-identical to their Firestore counterparts (`organizationId`, `actorUserId`, `action`, entity/transaction reference, `details` JSON, `createdAt`) | upgraded from UNKNOWN — this is now one of the strongest-confidence rows in this table |
| `financial_idempotency`, `workflow_idempotency` | `FinancialIdempotency` (opened, `schema.prisma:596+`), `WorkflowIdempotency` (named, `schema.prisma:619`, not opened field-by-field) | PARTIAL — `FinancialIdempotency` confirmed to exist as a real dedicated model (not a unique-constraint workaround as previously guessed) — the idempotency-key pattern IS a first-class Server V2 concept, not Firestore-only as previously suspected | `WorkflowIdempotency`'s own fields not opened this pass |
| `cost_centers` | `CostCenter` (confirmed present, `schema.prisma:182`, not opened field-by-field) | model exists — CONFIRMED (upgraded from UNKNOWN, since the model name itself is now verified present) | field-level parity not yet confirmed |
| `counters` | `Counter` (opened, `schema.prisma:711-720`) | **CONFIRMED PARITY, with a caveat**: Server V2's `Counter` model (`organizationId`, `name`, `value BigInt`) IS a real, generic named-counter model — NOT an `AUTO_INCREMENT`/sequence as previously guessed. The reference architecture itself uses the same Firestore-style counter-document pattern this report's prior pass called "Firestore-specific" and recommended NOT porting as-is. **This reverses that prior recommendation** — Server V2 kept the counter-document pattern deliberately, so the MariaDB target should likely do the same (a `counters` table), not switch to `AUTO_INCREMENT` | important correction to §19's prior migration-impact guidance |
| `authorization_change_requests` | `AuthorizationChangeRequest` (confirmed present, `schema.prisma:642`, not opened field-by-field) | model exists — CONFIRMED (upgraded from UNKNOWN) | field-level parity not yet confirmed |
| `users` (authorization write side) | `User` (opened, `schema.prisma:196-233`) | PARTIAL PARITY — Server V2's `User` model has `passwordHash`, `failedLoginCount`, `lockedUntil`, `mustChangePassword` (real local-auth fields with no Firestore/Firebase-Auth equivalent, since Firebase Auth owns password/lockout state today) — confirms a **structural gap**, not just field-naming: migrating off Firebase Auth means the target `users` table needs new columns Firestore never had to carry | this is a genuinely new, higher-value finding than the prior "tentative" placeholder — Server V2's `User` model assumes local password auth, which the current Firebase-Auth-backed system does not need until the Auth migration itself happens |
| `ai_admin_rate_limits` | no analog expected — this is Cloud-Functions-specific plumbing | FIRESTORE-ONLY — **CONFIRMED** (the 41-model inventory contains no rate-limit model) | should not be ported; a PHP/MariaDB rate limiter would use a different mechanism entirely (e.g., Redis, or a simple DB-backed counter table — note `Counter` above could plausibly serve this role too) |

**A full, exhaustive cross-reference against every field of every one of the 41 models in `server-v2/prisma/schema.prisma` was not performed this pass** — 7 of 41 models were opened field-by-field in Pass 3 (see field-by-field report §24.3): `WorkflowTask`, `WorkflowHistory`, `AuditLog`, `GovernanceAuditLog`, `FinancialAuditLog`, `StaffAssignment`, `Notification`, plus `User`, `Budget`, `FinancialTransaction`, `Counter` opened in this pass specifically for §18's rows above (11 total of 41). The remaining 30 models (`Organization`, `Beneficiary`, `AidRequest`, `Meeting`, `BoardDecision`, `CostCenter`, `AuthorizationChangeRequest`, `WorkflowIdempotency`, etc.) remain named-but-not-detailed — this is the largest single remaining gap for a truly complete Firestore→Server V2→MariaDB mapping (see field-by-field report §26/§28 for the consolidated remaining-gaps list).

---

## 19. Migration Impact

| Backend Firestore path | Complexity | Why |
|---|---|---|
| `budgets`, `journal_transactions`, `staffPayments`, `cost_centers` create/update | **HIGH** | multi-collection atomic transactions (Firestore `runTransaction`) with idempotency-key deduplication and balance/limit validation — a PHP/MariaDB port needs equivalent DB transactions + a unique-constraint or application-level idempotency table, not a simple CRUD translation. **Pass 3 addendum: Server V2's own `Budget`/`FinancialTransaction` models use a materially simpler shape (single `Decimal` total/amount, not integer-piasters double-entry line arrays) — the port is not a straight structural copy even at the target-schema level, it requires a genuine redesign decision (§18).** |
| `requests/:id/transition` (aid-request workflow) | **BLOCKING** | `assertTransitionAllowed()` is a full role/state authorization matrix with a hard-coded financial ceiling and terminal-state locking; this is business logic with real compliance weight (who may approve, at what amount, requiring which second approver) — must be ported with 1:1 behavioral fidelity, not re-derived, and needs sign-off from whoever owns the approval policy before any PHP implementation begins |
| `counters` (disbursement serial numbering) | **MEDIUM (revised from the original assessment)** | Firestore-specific counter-document pattern — **Pass 3 addendum: Server V2's own `Counter` model uses the identical named-counter-document pattern (§18), not an `AUTO_INCREMENT` sequence as this report originally recommended. The prior guidance to switch to `AUTO_INCREMENT` should be revisited** — the reference architecture itself chose to keep this pattern, which is evidence it may be intentional (e.g., for multi-namespace counters beyond just disbursement serials) rather than a Firestore workaround to be engineered away. The exact serial FORMAT (`DIS-{year}-{seq:6}`) and its use as a tamper-evident digest input (`disbursementHash`) must still be preserved exactly regardless of which counter mechanism is chosen. |
| `authorization_change_requests` / maker-checker sensitive-permission flow | **HIGH** | genuine security control (two distinct humans required) spanning both Firestore documents and Firebase Auth custom claims — the claims side has no Firestore equivalent and needs a deliberate re-design for a non-Firebase-Auth identity system. **Confirmed a Server V2 `AuthorizationChangeRequest` model exists (name-only confirmed, §18) — field-level parity not yet checked.** |
| `financial_audit_logs`, `governance_audit_logs` | **MEDIUM** | append-only, straightforward schema, but must remain append-only (no update/delete capability) in the target system for audit integrity — a MariaDB table with `INSERT`-only application-level enforcement (or DB triggers) is the natural target. **Pass 3 addendum: CONFIRMED PARITY with dedicated Server V2 models (§18) — this is now one of the most migration-ready collections in this table.** |
| `workflow_tasks`, `workflow_history`, top-level `audit_logs`, `documents` (base64) | **LOW** (backend side) | zero backend involvement means there is nothing to port on the backend for these specifically — but see the frontend report's own migration-impact notes for the client-side complexity that remains (e.g., `documents`' Firestore-1MiB-limit implication). **Pass 3 addendum: `workflow_tasks`/`workflow_history`/`audit_logs` all have real Server V2 target models to build toward (§18) despite having zero current backend implementation — "nothing to port" refers only to current backend code, not to the target schema design, which does have a clear reference shape now.** |
| `notifications_queue` | **MEDIUM–BLOCKING (design decision required) — Pass 3: resolved toward LOW** | no working consumer exists anywhere in the current system, and Server V2's own schema contains no queue/channel model at all (field-by-field report §24.3/§25.5) — the evidence now points toward **drop, no migration**, downgrading this from a blocking design question to a documented recommendation with only a residual product-scope question remaining |
| `staffMembers` lifecycle (create/deactivate/terminate) | **HIGH** | three independent, uncoordinated writers with different semantics (§17.G) — a MariaDB `staff_members` table needs ONE canonical lifecycle model decided before migration, or all three current behaviors will need separate, deliberately-reconciled equivalents. **Pass 3 addendum: Server V2's `StaffAssignment.status` enum pattern (§18/field-by-field report §25.3) is evidence-backed as the target shape; the hard-delete-vs-soft-delete termination policy remains `NEEDS HUMAN DECISION`.** |
| `scripts/*` (operator tooling) | **LOW–MEDIUM** | not part of the live request path; can be ported later as PHP CLI/admin tools without blocking the main application migration, but `sync-auth-claims.ts`/`sync-users-to-governance.ts` encode real governance-mapping business logic (`shared/governance/userRoleMappings.ts`) that must not be silently dropped |
| `ai_admin_rate_limits`, AI admin read tools (`firestoreTools.ts`) | **LOW** | pure read-only reporting/analytics logic; portable as ordinary SQL queries once the underlying tables exist, no financial or authorization risk in the migration itself |

---

## 20. Security Findings

Evidence-backed only; none fixed, per the task's rules.

1. **Confirmed**: the Express backend uses the Firebase Admin SDK and therefore bypasses Firestore Security Rules entirely for every collection it touches (§15). This is architecturally expected, not itself a defect, but means the backend's own code is the sole security boundary — any missing/incorrect `requireOrganizationAccess`/`requirePermission` call in a route has no rules-layer backstop. No such missing check was found in this pass across `admin.routes.ts`, `finance.routes.ts`, `requests.routes.ts` — every write endpoint reviewed calls at least one of these guards — but this is a structural risk worth naming even where no instance was found. **Re-verified in Pass 3: no new contradicting evidence found.**
2. **Confirmed**: `scripts/*.ts`/`*.mjs` operator tools run with full Admin SDK trust and have **no application-level authorization checks** — they are gated only by possession of valid Firebase Admin credentials (a service-account key file path or Application Default Credentials), not by any role/permission system. This is standard for operator tooling but is a meaningful fact for the migration's threat model: whoever can run these scripts today has unrestricted cross-organization read/write/delete, and an equivalent PHP CLI toolset needs the same credential-based (not user-role-based) protection model made explicit, not accidentally left open. **Re-verified in Pass 3.**
3. **Confirmed, new this pass**: `scripts/sync-users-to-governance.ts`'s create-branch for `staffMembers` unconditionally sets `isActive: true` whenever its own matching logic (`findStaffMatch`, keyed on `linkedUserId`/email) decides a record should be created or updated, **without checking the existing document's current `isActive` value first** (§17.G). If run against live data after a client-side deactivation, this could silently resurrect an intentionally deactivated staff member's active status. This is a data-integrity/business-logic risk, not a classic access-control vulnerability, but is evidence-backed (`sync-users-to-governance.ts:171-198`) and follows directly from the code as written. **Re-verified in Pass 3: the finding still stands exactly as characterized; §25.3 of the field-by-field report notes that adopting Server V2's single-enum `status` pattern alone does not fully eliminate this risk class unless the write logic itself is also fixed to check prior state — a note for whoever designs the PHP equivalent, not a code change made here.**
4. **Confirmed, extends baseline**: three independent, non-coordinating writers for `staffMembers.status`/`.isActive` (client, script, and a wholly separate hard-delete endpoint) mean the "current active status" of a staff member is not reliably knowable from any single code path — this compounds the baseline's redundant-field finding into an actual state-consistency risk, not just a schema-tidiness concern.
5. **No new backend-side rules/Admin-SDK vulnerability was found** for the frontend report's `workflow_tasks` cross-tenant-read finding, the Storage signature cross-tenant-read finding, or the top-level `audit_logs` rule mismatch — this pass confirms the backend has **no involvement, mitigating or aggravating**, in any of those three specific findings; they remain exactly as characterized in the baseline report. **Re-verified in Pass 3, no change.**
6. **`ai_admin_rate_limits`** is a Firestore collection reachable and writable only via the Cloud Function's own transaction (§2) — no direct client or route access was found, so it does not appear independently exploitable, but it is a previously undocumented top-level collection worth carrying into any full-rules audit.

---

## 21. Design Decisions Required

Genuine policy choices, not resolvable by further code reading. **All five items below now have a fuller evidence-backed treatment in the field-by-field report §25 (Phase 5 format: A/B/C/D/E/F) — cross-referenced here rather than duplicated.**

1. **`staffMembers` canonical lifecycle model.** Three current, disagreeing implementations exist (client soft-deactivate, script soft-sync, backend hard-delete-on-termination) — which becomes the MariaDB behavior, and what happens to the other two code paths, is a product decision (extends baseline §20.3, now with a third writer confirmed). **See field-by-field report §25.3: recommendation to adopt Server V2's single-enum `StaffAssignment.status` pattern, residual `NEEDS HUMAN DECISION` on hard-delete vs. soft-delete termination.**
2. **`notifications_queue`'s future.** No working consumer exists anywhere in the current codebase (backend or client) — whether the outbound-notification-channel design is revived with a real worker, redesigned entirely for the PHP stack, or the collection/pattern is simply dropped is a genuine architecture decision, now confirmed (not just suspected) to have zero existing reference implementation to preserve. **See field-by-field report §25.5: high-confidence recommendation to drop, no migration.**
3. **`scripts/*` operator tooling — port, retire, or redesign?** These scripts encode real governance-mapping logic (role→staff/board position mapping) but run with unchecked Admin SDK trust and no audit trail of their own (unlike the Express routes, which write to `financial_audit_logs`/`governance_audit_logs` on every sensitive operation) — whether the PHP migration needs equivalent CLI tools, and if so whether they get the same credential-only trust model or a proper permission system, is a policy call. **Not directly addressed in Pass 3's §25 (which covers the five collection-centric decisions); remains open as stated.**
4. **`counters`-based disbursement serial numbering** — whether the exact `DIS-{year}-{seq:6}` format and its role as a `disbursementHash` digest input must be bit-for-bit preserved for already-issued disbursements (implying the MariaDB sequence must start exactly where the Firestore counter left off) is a data-continuity decision requiring input from whoever owns financial-record integrity, not something inferable from code. **Pass 3 addendum (§18/§19): Server V2's own `Counter` model uses the same named-counter-document pattern, which is new evidence that the pattern itself may be worth preserving rather than replaced with `AUTO_INCREMENT` — but the bit-for-bit continuity question remains `NEEDS HUMAN DECISION`.**
5. **Whether `budgets.amount` (derived decimal EGP) is dropped or kept in the MariaDB schema** — it is redundant with `amountPiasters` but is deliberately written on every single backend create/update (§13.4), suggesting some existing consumer (report code, an export, a legacy screen) may depend on it; confirming that consumer was out of scope for this pass. **Pass 3 addendum: Server V2's own `Budget.total` field is a `Decimal(18,2)`, i.e. the reference schema's canonical representation IS the decimal form, not integer piasters — this is new evidence bearing on the decision (leaning toward keeping/deriving the decimal form as canonical in the target schema, with piasters as the derived field, the inverse of today's Firestore/Express convention) but is not by itself dispositive, since the current system's own validation/business logic (balance checks, safe-integer checks) is built entirely around the integer-piasters value — still `NEEDS HUMAN DECISION`.**

---

## 22. Remaining Evidence Gaps

- `resolveAmountPiastersInput()`, `createBudgetBodySchema`, `updateBudgetBodySchema`, `createStaffPaymentBodySchema`, `createJournalTransactionBodySchema`, and the rest of `shared/api-types/*` validation schemas were referenced and their call-site behavior observed, but the schema definition files themselves were **not opened** this pass — exact validation rules (min/max, regex, required-ness per field) are therefore confirmed only at the level of "the route enforces *something* via `validateBody`," not the precise rule. **PARTIALLY CLOSED in Pass 3 — `shared/api-types/finance.ts` was opened directly (field-by-field report §24.2), confirming `createJournalTransactionBodySchema`'s exact shape including the `entries.min(2).max(50)` bound and the `costCenterId`-required-when-`budgetImpactPiasters>0` refinement. `resolveAmountPiastersInput()`'s own implementation and the other 10 `shared/api-types/*` files remain unopened.**
- `shared/rbac/*` (`ROLE_PERMISSIONS`, `mergeEffectivePermissions`, `computePendingSensitiveGrants`, `sensitivePermissions.ts`) was referenced extensively but not opened in full — the exact set of roles, their default permissions, and which specific permissions count as "sensitive" (triggering the maker-checker flow) is not independently re-verified. **CLOSED for `sensitivePermissions.ts`/`computePendingSensitiveGrants`/the start of `rolePermissionMatrix.ts` in Pass 3 (§14 above, field-by-field report §24.1) — `SENSITIVE_PERMISSIONS` is now the exact, confirmed 4-item list. `governanceRoles.ts`, `permissionLabelsAr.ts`, `index.ts`, and the remainder of `rolePermissionMatrix.ts`'s role list remain unopened.**
- `scripts/cleanup-policy-axes.mjs`'s exact field-by-field write payload for `eligibilityCriteria`/`settings` was not opened beyond the collection-name grep confirming it exists (§2, §4) — `REQUIRES DEEPER VALIDATION`. **Still open.**
- `scripts/seed-testsprite-fixtures.mjs`, `scripts/export-testsprite-tokens.mjs`, `scripts/analyze-closed-count-diff.mjs`, `scripts/generate-users-report.ts` were read only far enough to confirm the collections they touch (§2, §4) — full field-by-field payloads not enumerated, since these are test-fixture/reporting tools of secondary migration relevance. **Still open.**
- Whether any CI/CD workflow or scheduled job automatically invokes any `scripts/*` file was not exhaustively searched (no `.github/workflows` directory content was opened this pass) — §16 flags this explicitly. **Still open.**
- `server-v2/prisma/schema.prisma` was not re-opened this pass — every §18 Server V2 cross-reference classification marked "(tentative)" depends on this. **CLOSED in Pass 3 — the schema file was opened, all 41 models inventoried, 11 opened field-by-field (`WorkflowTask`, `WorkflowHistory`, `AuditLog`, `GovernanceAuditLog`, `FinancialAuditLog`, `StaffAssignment`, `Notification`, `User`, `Budget`, `FinancialTransaction`, `Counter`). §18 above is rewritten accordingly. 30 of 41 models remain named-but-not-field-opened — see field-by-field report §26/§28 for the consolidated list.**
- Whether the client's full-document `setDoc` write path for `aidRequests` (baseline §4, `RequestModals.tsx:1336-1339`) is still reachable for the same fields the backend's `/transition` endpoint owns, or whether it's been restricted to non-workflow fields only, was not independently re-verified this pass beyond noting the mismatch exists in principle (§13.1) — this is the single highest-value follow-up for data-integrity risk assessment. **Still open — not investigated in Pass 3.**
- Live/runtime confirmation of anything flagged `BLOCKED BY ENVIRONMENT` in the baseline report (e.g., whether top-level `audit_logs` writes are actually rejected in production) remains unresolved by this pass, since no live Firestore access was available here either. **Still blocked, including in Pass 3 — no live access available to any pass.**

---

## 23. Completeness Statistics

- Backend files confirmed to access Firestore (directly or via `getAdminDb()`): **24** (§2 table, excluding the "zero Firestore access" list).
- Distinct Firestore collections/paths with a confirmed backend touchpoint: **27** (`users`, `organizations/{orgId}/beneficiaries`, `aidRequests`, `budgets`, `budgetEstimates`, `journal_transactions`, `staffMembers`, `staffPayments`, `boardMembers`, `authorization_change_requests`, `governance_audit_logs`, `financial_audit_logs`, `financial_idempotency`, `workflow_idempotency`, `cost_centers`, `counters`, `settings/contactInfo`, `eligibilityCriteria`, `settings`, `organizations` top-level doc, `organizations/{orgId}/notifications`, top-level `notifications`, `notifications_queue`, `ai_admin_rate_limits`, `systemConfig/emailTemplates`, plus the 4 legacy root collections touched by migration scripts).
- Collections with a complete field-by-field backend write contract (§5): **8** (`budgets`, `journal_transactions`, `users` authorization fields, `authorization_change_requests`, `financial_audit_logs`/`governance_audit_logs` as a pair, `financial_idempotency`/`workflow_idempotency` as a pair, `cost_centers`, `counters`).
- Collections confirmed to have **zero** backend involvement (resolving the baseline's open questions definitively): **4** (`workflow_tasks`, `workflow_history`, top-level `audit_logs`, `documents`).
- Security findings with direct code evidence, backend-specific: **6** (§20), all re-verified in Pass 3, none contradicted.
- Design decisions requiring a human policy call, backend-specific: **5** (§21, distinct from the baseline's own 5) — all five now cross-referenced to the field-by-field report's fuller §25 treatment; two (`notifications_queue`, `staffMembers`) carry high/medium-confidence recommendations, three remain more open (`scripts/*` tooling, counter continuity, `budgets.amount` retention).
- Explicit evidence gaps carried forward: **7** (§22), of which **2 fully closed in Pass 3** (`server-v2/prisma/schema.prisma`, largely; `shared/rbac`'s sensitive-permissions piece), **1 partially closed** (`shared/api-types`, one file), **4 remain open**.
- Server V2 cross-reference rows: **9 in the original pass, now 9 rows with 6 upgraded from "tentative" to a confirmed classification** (Pass 3, §18) — 11 of 41 schema models opened field-by-field in total across both the field-by-field report and this document.

---

## 24. Final Verdict (superseded by §26 — retained for history)

**BACKEND DISCOVERY INCOMPLETE — ADDITIONAL EVIDENCE REQUIRED.** (As originally assessed. See §26 for the Pass-3-updated verdict.)

Justification: this pass exhaustively inventoried every backend Firestore access point across `server/`, `functions/`, and `scripts/` (§2), confirmed the Admin SDK / rules-bypass consequence explicitly (§15), fully resolved the baseline's three largest "server-mediated, not opened" gaps (`budgets`, `journal_transactions`, `users` authorization — §5.1-5.3), and definitively answered all seven of the task's special-investigation items (§17) with direct evidence rather than inference. However, genuine gaps remain (§22): the shared validation-schema files (`shared/api-types/*`, `shared/rbac/*`) were referenced but not opened field-by-field, several test-fixture/reporting scripts were confirmed to touch Firestore but not fully field-documented, and — most significantly — `server-v2/prisma/schema.prisma` was not re-opened, so every Server V2 cross-reference in §18 remains tentative. Per the task's own completion rule, any of these gaps is sufficient to withhold `BACKEND DISCOVERY COMPLETE`.

This report should be read alongside, not in place of, `FIRESTORE_FIELD_BY_FIELD_MIGRATION_DISCOVERY.md` — the two together still do not constitute `OVERALL FIRESTORE DISCOVERY COMPLETE`, per the task's explicit distinction, since both carry their own independent remaining-gap lists.

---

## 25. Pass 3 — Backend Discovery Closure

This pass (performed against the shared checkout `D:\Jamal- Al-Khair`, branch `cursor/beneficiary-print-governance-sync`, commit `a6d4563`) closes the backend report's three explicitly-named unverified sources — `shared/rbac`, `shared/api-types`, `server-v2/prisma/schema.prisma` — to the extent detailed inline above (§11 money contract, §14 auth, §18 Server V2 cross-reference, §21 design decisions, §22 remaining gaps). The full closure narrative, the Phase 5 design-decision resolutions (A/B/C/D/E/F format), and the Phase 6 coverage matrix are consolidated in `FIRESTORE_FIELD_BY_FIELD_MIGRATION_DISCOVERY.md` §24–§28 rather than duplicated here in full, since both documents draw on the same three newly-opened sources and the task instructed against unnecessary duplication.

**Specific to this document, newly confirmed in Pass 3:**
- `server-v2/prisma/schema.prisma`'s 41-model inventory is now known in full (model names + line numbers, field-by-field report §24.3); 11 of the 41 models were opened field-by-field across both documents (`WorkflowTask`, `WorkflowHistory`, `AuditLog`, `GovernanceAuditLog`, `FinancialAuditLog`, `StaffAssignment`, `Notification`, `User`, `Budget`, `FinancialTransaction`, `Counter`).
- Every §18 Server V2 cross-reference row that this backend report originally marked "(tentative)" is now either upgraded to a confirmed classification or explicitly still tentative with the specific missing model/field named — no row keeps a blanket "tentative" caveat without saying exactly what remains unopened.
- Two corrections to this report's own prior guidance, both surfaced only by actually opening the schema: (1) §19's original recommendation to replace the `counters` pattern with `AUTO_INCREMENT` is revisited — Server V2 itself uses the same named-counter-document pattern, which is evidence the pattern may be intentional, not a Firestore workaround. (2) §11/§21.5's money-representation discussion is extended — Server V2's own `Budget`/`FinancialTransaction` models use `Decimal(18,2)`, not integer piasters, meaning the current system's own convention and the reference architecture's convention disagree, a fact neither prior pass could see without opening the schema.
- `shared/rbac/sensitivePermissions.ts` is now fully opened: `SENSITIVE_PERMISSIONS = ['manage_finance', 'approve_finance', 'manage_budget', 'manage_payroll']`, closing the exact-list gap this report's §22 flagged for the maker-checker flow's own gating logic (§14 above).
- `shared/api-types/finance.ts` is now fully opened, closing the exact Zod-schema shape of `createJournalTransactionBodySchema` and `ledgerEntrySchema` (§11 above) — the remaining 10 files in that directory are not opened.

**No new security or data-integrity findings were surfaced in Pass 3 for this document specifically** beyond what's cross-referenced above — the eight Phase-3 investigation items named in the task (`workflow_tasks`, Storage signatures, `audit_logs`, `workflow_history`, the governance audit hash, `DocumentsManager` base64, `staffMembers`, `aidRequests`) were all re-verified against source in this pass (both directly in this document's own citations, which stand unchanged, and via the cross-references into the field-by-field report's §18/§25) with no contradicting evidence found in any case.

---

## 26. Pass-3 Verdict (superseded by §27 — retained for history)

**DISCOVERY INCOMPLETE — ADDITIONAL EVIDENCE REQUIRED.** (As assessed at the end of Pass 3.)

Consistent with the field-by-field report's own Pass-3 final verdict, this backend report also could not be marked complete at that point. Genuine, precisely-named gaps remained:
1. 30 of the 41 Server V2 Prisma models remained named but not field-opened (§18/§22) — a complete Firestore→Server V2→MariaDB cross-reference needs all of them, not the 11 opened so far across both reports.
2. 10 of 13 `shared/api-types/*` files and 3 of 5 `shared/rbac/*` files remained unopened.
3. `scripts/cleanup-policy-axes.mjs`, `scripts/seed-testsprite-fixtures.mjs`, `scripts/export-testsprite-tokens.mjs`, `scripts/analyze-closed-count-diff.mjs`, `scripts/generate-users-report.ts` remained confirmed-to-touch-Firestore but not field-documented.
4. Whether the client's full-document `setDoc` path for `aidRequests` (§13.1) can still race the backend's targeted `.update()` in production remained unverified.
5. Whether any CI/CD automation invokes any `scripts/*` file was not exhaustively checked (`.github/workflows` not opened).
6. All `BLOCKED BY ENVIRONMENT` items remained blocked.

---

## 27. Pass 4 (Final Closure Pass) — cross-references to the field-by-field report's rules/Prisma/rbac closure, plus one backend-specific new finding

This closure pass's primary work (opening all 43 — corrected from the previously-cited 41 — Prisma models, closing `shared/rbac` in full, and performing the complete line-by-line `firestore.rules` audit) is recorded in `FIRESTORE_FIELD_BY_FIELD_MIGRATION_DISCOVERY.md` §29–§33, not duplicated here in full, consistent with how Pass 3 handled the same division of labor (§25 there). What follows is specific to this document.

**Prisma model count correction** (mirrors field-by-field report §29): `server-v2/prisma/schema.prisma` contains **43 models**, not 41 as stated in the task brief and repeated by Pass 3 (§18/§22/§23 of this document, §24.3 of the field-by-field report). The two previously-uncounted models are `BudgetLine` and `EmailTemplate`. This document's own §18 Server V2 Cross-Reference table already discussed `Budget`, `FinancialTransaction`, `Counter`, and `User` field-by-field but never separately itemized `BudgetLine` — see the field-by-field report §29 row 25 for the now-closed classification (`UNCLEAR`: Server V2 nests line-items under a parent `Budget`; the current Firestore `budgets` collection stores flat, ungrouped entries — a real shape mismatch, not just a naming gap).

**Rules-side confirmation of this report's central finding (§15, "Admin SDK bypasses Firestore Security Rules")**: the full `firestore.rules` read performed for the field-by-field report's §31/§32 independently confirms, from the client-rules side, exactly what this report already established from the backend-code side — every collection this report identified as backend-only (`budgets`, `journal_transactions`, `cost_centers`, `financial_audit_logs`, `financial_idempotency`, `workflow_idempotency`, `counters`, `authorization_change_requests`, `governance_audit_logs`, `staffPayments`) has an explicit `allow create, update, delete: if false` rule at both the org-scoped path and, for three of them (`journal_transactions`, `financial_audit_logs`, `cost_centers`), an equivalent top-level rule too. This is independent corroborating evidence (rules text, not just absence of a client write call site) for this report's own §4/§6 CRUD matrix — no discrepancy was found between "no client writer located" and "rules forbid client writes" for any of these 10 collections.

**New finding, backend-specific: the `aidRequests` dual-write risk (§13.1) is materially de-risked by the rules layer, not resolved by application code.** This report's §13.1 named the client/backend `aidRequests` dual-write as *"the single most consequential mismatch found this pass for data integrity"* and left open whether the client's full-document `setDoc` could race the backend's targeted `.update()`. The field-by-field report's new §32.1 (this pass) establishes that `firestore.rules`' `requestWorkflowFieldsUnchanged()` function locks every workflow-owned field (`status`, `disbursementSerial`, `disbursementHash`, `paidBy`/`paidAt`, `rejectedBy`/`rejectedAt`, `approvedAt`, `workflowHistory`) against **any** client-side write, full-replace or targeted, regardless of which fields the client's `setDoc` call happens to include in its payload — because Security Rules validate the *resulting* document state, not the write method. **This means the backend's own transactional field ownership for these specific fields has a second, independent enforcement layer (the rules) that this report's backend-code-only analysis could not see.** The worst-case interpretation from §13.1 (a client write silently clobbering backend-owned workflow state) is now ruled out. What is **not** resolved: whether the client's `setDoc` call for non-workflow fields (`description`, `attachments`, `committeeNotes`, etc.) can still race the backend's own non-workflow field updates on the same document — the rules only lock the workflow-specific fields, not the entire document, so a narrower race (both sides updating, say, `attachments` concurrently) remains theoretically possible and was not evaluated by either pass. This narrows but does not eliminate item 4 of §26's blocker list.

**Corrected finding: `notifications_queue` has a real Firestore rule** (`firestore.rules:720-722`: `hasPermission("manage_users") || hasPermission("send_messages")`), which this report's §17/§20 did not previously document (this report's own exhaustive grep covered `server/`, `functions/`, `scripts/` — it did not include a full `firestore.rules` read, which was this pass's job). This does not change §17's confirmed-dead-consumer conclusion (a rule permitting writes is not evidence anything writes) but corrects the completeness of this report's own rules-cross-reference claims.

**12 newly-discovered rule-governed collections with no backend touchpoint** (`ai_analysis`, `fraud_alerts`, `risk_scores`, `recommendations`, `anomaly_reports` — both scopes each — plus `eligibilityAxes`, `roles`, `permissions`): re-grepped this pass across `server/`, `functions/`, `scripts/` specifically (in addition to the field-by-field report's `src/` grep) — **zero matches for any of the 8 distinct collection names in the backend codebase either**, consistent with the field-by-field report's own client-side finding. This backend report can now say with confidence: these collections have **no writer or reader anywhere in this repository, client or server** — the same "confirmed dead everywhere" pattern this report already established for `workflow_tasks`/`workflow_history`/top-level `audit_logs`/`documents` (§16/§17), just for 8 additional, previously-undocumented collection names. Per the field-by-field report §31, no drop/keep recommendation is made — this is an evidence gap (removed feature vs. unbuilt feature vs. search-coverage gap), not a resolved dead-code finding, since a live Firestore document count or a `git log` history check (both out of scope for this pass) is needed to distinguish the three explanations.

---

## 28. FINAL VERDICT

**DISCOVERY INCOMPLETE — ADDITIONAL EVIDENCE REQUIRED.**

Consistent with the field-by-field report's own Pass-4 final verdict (§33 there), this backend report also cannot be marked complete. This pass corrected the Prisma model count (43, not 41), cross-referenced the full `firestore.rules` audit against this document's own backend-only-collections findings (strengthening, not changing, the existing CRUD matrix), materially de-risked (without fully resolving) the `aidRequests` dual-write concern using new rules evidence, and confirmed 8 additional collection names have zero backend touchpoint on top of zero client touchpoint. Remaining, precisely-named gaps:
1. 13 of the 43 Server V2 Prisma models remain named but not opened field-by-field (field-by-field report §29 — 30 of 43 are now classified with reasoning, but only ~13 have a full field-by-field table; several `UNCLEAR`/`SERVER_V2_NATIVE` classifications rest on absence-of-evidence reasoning rather than an opened field list for models like `Role`, `Permission`, `AdministrativeUnit`, `AdministrativePosition`).
2. 11 of 13 `shared/api-types/*` files remain unopened (field-by-field report §33 item 2).
3. `scripts/cleanup-policy-axes.mjs`, `scripts/seed-testsprite-fixtures.mjs`, `scripts/export-testsprite-tokens.mjs`, `scripts/analyze-closed-count-diff.mjs`, `scripts/generate-users-report.ts` remain confirmed-to-touch-Firestore but not field-documented.
4. Whether the client's full-document `setDoc` path for `aidRequests` races the backend's non-workflow field updates specifically (as opposed to the now-ruled-out workflow-field race) remains unverified (§27).
5. Whether any CI/CD automation invokes any `scripts/*` file was not exhaustively checked (`.github/workflows` not opened, in any pass).
6. The 8 newly-discovered zero-evidence collection names (`ai_analysis`, `fraud_alerts`, `risk_scores`, `recommendations`, `anomaly_reports`, `eligibilityAxes`, `roles`, `permissions`) need either live-Firestore document-count confirmation or a `git log` history review to determine whether they represent a removed feature, an unbuilt feature, or a search-coverage gap in this discovery.
7. All `BLOCKED BY ENVIRONMENT` items (live Firestore/production confirmation of rule-mismatch failures, notification delivery, etc.) remain blocked — no live access was available to any of the four passes across both documents.

**CONFIRMATIONS** — NO SOURCE CODE CHANGED. NO FIRESTORE CHANGED. NO STORAGE CHANGED. NO DATABASE CHANGED. NO PRISMA CHANGED. NO PHP IMPLEMENTED. NO HOSTINGER CHANGED. NO FIREBASE REMOVED. Only this file and `docs/implementation/FIRESTORE_FIELD_BY_FIELD_MIGRATION_DISCOVERY.md` were modified in this pass.
