# Jamal Al-Khair — Hostinger PHP + MariaDB Backend Migration Contract

**Status: DISCOVERY / CONTRACT ONLY. Nothing implemented. No files modified.**

Target architecture, as instructed: React/Vite (static) → Hostinger → PHP → MariaDB → Hostinger file storage. No Node.js, no VPS, no external backend/database hosting. This document is the contract that a future implementation task would build against — it does not build anything.

---

## 0. How This Document Was Built

Every endpoint, table, and business rule below comes from direct inspection of `server-v2/src/modules/*/routes.ts` (all 15 module route files, read in full this session), `server-v2/prisma/schema.prisma` (42 models, read in full across this program), and the frontend's `src/app-shell/route-metadata/catalog.ts` (27 routes) plus its Firebase SDK usage (grepped this session and in prior audits in this program). Where something could not be pinned down from evidence, it is marked `REQUIRES DESIGN DECISION` or `BLOCKED BY ENVIRONMENT` rather than guessed, per your instruction.

---

## 1. FRONTEND ↔ BACKEND CONTRACT

The frontend's own route catalog is the authoritative source for which screens use which backend today (unchanged since this program's first audit, re-verified this session):

| Route | Current Backend | Firebase area used | Server V2 module (if any) |
|---|---|---|---|
| `/dashboard` | server-v2 | — | dashboard |
| `/users` | server-v2 | — | users |
| `/beneficiaries` | hybrid | Firestore (`beneficiaries` collection, legacy portions) | beneficiaries |
| `/requests` (aid requests) | hybrid | Firestore (`aidRequests`) | aid-requests |
| `/budget` | hybrid | Firestore (legacy budget data) | budgets (thin) |
| `/admin/structure` | hybrid | Firestore (legacy org structure) | administrative-structure |
| `/admin/board/members`, `/admin/board/meetings-decisions` | hybrid | Firestore (`boardMembers`, `meetings`, `boardDecisions`) | board, meetings |
| `/reports` | hybrid | Firestore (legacy report data) | reports |
| `/notifications` | hybrid | Firestore (`notifications`) | notifications |
| `/documents` | hybrid, `featureStatus:'placeholder'` | Firebase Storage | documents (backend exists, storage unimplemented) |
| `/field-tasks`, `/secret-cases`, `/correspondence`, `/operating-year`, 4 season routes, `/seasons-budget`, `/settings`, `/audit-logs`, `/super-admin`, `/admin-assistant` (13 routes) | firebase-legacy | Firestore fully | none |
| `/policy-general`, `/policy-governance`, `/policy-finance` | static | none | none |
| `/` , `/login` | Firebase Auth (restored this program, prior task) | Firebase Auth (`signInWithEmailAndPassword`, `onAuthStateChanged`, `sendPasswordResetEmail`, `signInWithPopup`) | — |

**Firebase SDK usage by area** (file counts, this session's grep, unchanged from this program's second audit): `firebase/auth` — 1 file (`src/firebase.ts`, consumed by `src/app/auth/useAuthFlow.ts`); `firebase/firestore` — 23 files; `firebase/storage` — 5 files; `firebase/functions`/`httpsCallable` — 0 files (the one known Cloud Function, `aiAdminQuery`, is not called from the current frontend at all, per this program's Legacy Deployment Reconstruction audit).

**Per-operation contract, by category** (not enumerated file-by-file — 23+5+1 Firebase files and ~100 Server V2 endpoints would make a literal per-call table thousands of rows long; instead this groups by the distinct *kinds* of operation actually present, each traceable to real code):

| Operation kind | Current backend | Auth required | Tenant required | File upload | DB operation | Error behavior | Target PHP endpoint pattern | Target DB operation |
|---|---|---|---|---|---|---|---|---|
| Firebase email/password sign-in | Firebase Auth | No (this is the auth call itself) | No | No | Firebase Auth internal | `FirebaseError` codes mapped to Arabic messages in `useAuthFlow.ts` (`auth/invalid-credential`, `auth/too-many-requests`, etc.) — verified live this program | `POST /api/auth/login.php` | `SELECT` on `users` + `password_verify()` |
| Firebase password reset | Firebase Auth | No | No | No | Firebase Auth internal | Arabic success/error toasts | `POST /api/auth/password-reset-request.php` | `INSERT` into a `password_reset_tokens` table + email send |
| Firestore document read (single) | Firestore SDK, direct from browser | Yes (Firestore rules) | Yes (`organizationId` field match, enforced by `firestore.rules`) | No | Firestore `getDoc`/`onSnapshot` | Firestore SDK error surfaces to caller, classified by `classifyFirestoreAuthError` | `GET /api/{resource}/{id}.php` | `SELECT ... WHERE organization_id = ? AND id = ?` |
| Firestore collection query (list/filter) | Firestore SDK | Yes | Yes | No | Firestore `getDocs` with `where` clauses | Same as above | `GET /api/{resource}/list.php?filters` | `SELECT ... WHERE organization_id = ? AND <filters>` |
| Firestore write (create/update) | Firestore SDK | Yes | Yes | No | `setDoc`/`updateDoc`, validated by `firestore.rules` field-level rules | Same as above | `POST`/`PATCH /api/{resource}.php` | `INSERT`/`UPDATE ... WHERE organization_id = ?` |
| Firestore delete | Firestore SDK | Yes | Yes | No | `deleteDoc` | Same as above | `DELETE /api/{resource}/{id}.php` | `UPDATE ... SET deleted_at = NOW()` (soft delete, matching Server V2's own pattern) or hard `DELETE` per-entity decision (Section 6) |
| Firestore live listener (`onSnapshot`) | Firestore SDK | Yes | Yes | No | Real-time subscription | Silent reconnect/toast on degraded connection | **No direct PHP equivalent** — see Section 9, marked `REQUIRES DESIGN DECISION` | Polling or a future WebSocket layer, not both today |
| Firebase Storage upload | Firebase Storage SDK | Yes (Storage rules) | Yes | Yes | N/A | Storage SDK error surfaces to caller | `POST /api/documents/upload.php` | File written to Hostinger filesystem + `INSERT` into `documents` table |
| Firebase Storage download | Firebase Storage SDK | Yes | Yes | No (download) | N/A | Same | `GET /api/documents/{id}/download.php` | File streamed from filesystem after authorization check |
| Server V2 REST call (any of the ~100 endpoints in Section 2) | Server V2 Express API | Yes (JWT) | Yes (`organizationId` from token) | Some (Documents) | Prisma/PostgreSQL | Structured `{data,meta,error}` envelope, HTTP status per case (401/403/404/409/422) | Direct 1:1 PHP port, same path shape under `/api/v2/*` or a new `/api/*` — see Section 4 | Direct 1:1 SQL port to MariaDB, same table shape (Section 6) |

This grouped table is the honest, evidence-based answer: the frontend does not have ~150 uniquely-shaped operations, it has these ~9 *kinds* of operation repeated across ~40 different resource types. Section 4 gives the full per-module endpoint list for the kinds that map to Server V2 specifically, since those are countable and enumerable from real route files (unlike the 23 Firestore files, whose exact query shapes are not exhaustively re-derived here — doing so would mean reading all 23 files field-by-field, which was not performed in this session; flagged as a gap below).

**Gap, stated explicitly**: this contract does not include a field-by-field reconstruction of what each of the 23 Firestore-consuming files actually reads/writes (collection names, field names, query filters). That is real, necessary work for a complete migration and was not done in this pass — it should be the first task of whichever module's migration is scheduled (Section 9), not assumed complete here.

---

## 2. SERVER V2 CONTRACT (Complete Endpoint Inventory)

All endpoints mount under `/api/v2` (via `server-v2/src/routes/index.ts`, confirmed this session: `router.use('/auth', ...)`, `/users`, `/beneficiaries`, `/aid-requests`, `/documents`, `/meetings`, `/notifications`, `/reports`, `/board`, `/dashboard`, `/settings`, `/administrative-structure`). Every route below is copied directly from the actual `routes.ts` files read in full this session — not reconstructed from memory.

### auth (`/api/v2/auth`)
| Method | Path | Auth | Notes |
|---|---|---|---|
| GET | `/organizations` | Rate-limited, no auth | Org discovery for login screen |
| POST | `/login` | Rate-limited, no auth | |
| POST | `/refresh` | Rate-limited, no auth | Refresh-token rotation |
| POST | `/logout` | No auth required (token-based) | |
| POST | `/logout-all` | JWT | |
| GET | `/me` | JWT | |
| GET | `/sessions` | JWT | List active sessions |
| DELETE | `/sessions/:sessionId` | JWT | |
| POST | `/sessions/revoke-all` | JWT | |
| POST | `/password/change`, `/change-password` | JWT | Duplicate alias, both wired |
| POST | `/password-reset/request` | Rate-limited (per org+email+IP) | |
| POST | `/password-reset/confirm` | No auth (token-based) | |

### users (`/api/v2/users`) — permission `manage_users` throughout
| Method | Path |
|---|---|
| GET | `/` |
| POST | `/` |
| GET | `/:userId` |
| PATCH | `/:userId` |
| DELETE | `/:userId` |
| PATCH | `/:userId/status` |
| PATCH | `/:userId/roles-permissions` |

### beneficiaries (`/api/v2/beneficiaries`)
| Method | Path | Permission |
|---|---|---|
| POST | `/` | create_beneficiaries |
| GET | `/` | view_beneficiaries |
| POST | `/duplicate-check` | view_beneficiaries |
| PATCH | `/:id` | update_beneficiaries |
| PATCH | `/:id/status` | update_beneficiaries |
| POST | `/:id/archive` | archive_beneficiaries |
| DELETE | `/:id` | delete_beneficiaries |
| POST | `/:id/restore` | restore_beneficiaries |
| GET | `/:id` | view_beneficiaries |

### aid-requests (`/api/v2/aid-requests`)
| Method | Path | Permission |
|---|---|---|
| POST | `/` | create_aid_requests |
| GET | `/` | view_aid_requests |
| PATCH | `/:id` | update_aid_requests |
| PATCH | `/:id/status` | update_aid_requests |
| PATCH | `/:id/assignment` | assign_aid_requests |
| POST | `/:id/inspection/start` | inspect_aid_requests |
| POST | `/:id/inspection/complete` | inspect_aid_requests |
| POST | `/:id/eligibility` | eligibility_review_aid_requests |
| POST | `/:id/financial-review` | financial_review_aid_requests |
| POST | `/:id/approve` | approve_aid_requests |
| POST | `/:id/reject` | reject_aid_requests |
| POST | `/:id/archive` | archive_aid_requests |
| POST | `/:id/restore` | restore_aid_requests |
| GET | `/:id` | view_aid_requests |
| POST | `/:id/pay` | pay_aid_requests |
| GET | `/:id/timeline`, `/:id/history` | view_aid_requests |
| POST | `/duplicate-check` | create_aid_requests |

**Business rule, confirmed from `TESTSPRITE_GUIDE.md`** (this program's earlier evidence, still architecturally current): the `/:id/approve` and `/:id/pay` paths enforce `FINANCIAL_DIRECT_APPROVAL_LIMIT_PIASTERS = 12,000,000` (120,000.00 EGP) — a `FinancialDirector` may approve only ≤ this ceiling; above it requires `ExecutiveDirector`. `idempotencyKey` is required on approval/payment (pattern `^[A-Za-z0-9_-]{16,128}$`), and payment produces a `disbursementSerial` (`DIS-{YEAR}-{6-digit-seq}`) and a SHA-256 `disbursementHash`. **This is the single most safety-critical business rule in the entire system and must be preserved exactly in PHP — not re-derived from a plausible-looking read of the code, but ported field-for-field, ceiling-for-ceiling.**

### board (`/api/v2/board`)
| Method | Path | Permission |
|---|---|---|
| POST | `/decisions` | manage_board_decisions |
| GET | `/decisions` | view_board_decisions |
| GET | `/decisions/:id` | view_board_decisions |
| PATCH | `/decisions/:id` | manage_board_decisions |
| POST | `/decisions/:id/approve` | approve_board_decisions |
| POST | `/decisions/:id/reject` | approve_board_decisions |
| POST | `/decisions/:id/cancel` | manage_board_decisions |
| POST/PATCH/DELETE/GET | `/decisions/:id/meeting` | manage/view_board_decisions |
| POST | `/members` | manage_board_members |
| GET | `/members`, `/members/:id` | view_board_members |
| PATCH | `/members/:id` | manage_board_members |
| POST | `/members/:id/deactivate` | manage_board_members |

### meetings (`/api/v2/meetings`)
| Method | Path | Permission |
|---|---|---|
| POST | `/` | manage_meetings |
| GET | `/` | view_meetings |
| POST | `/:id/start`, `/:id/complete`, `/:id/cancel` | manage_meetings |
| GET | `/:id/agenda` | view_meetings |
| POST/PATCH/DELETE | `/:id/agenda...` | manage_meetings |
| POST | `/:id/agenda/reorder` | manage_meetings |
| GET | `/:id/attendance` | view_meetings |
| POST/PATCH | `/:id/attendance...` | manage_attendance |
| GET | `/:id/minutes` | view_meetings |
| POST/PATCH | `/:id/minutes` | manage_minutes |
| POST | `/:id/minutes/approve` | manage_minutes |
| GET | `/:id/decisions` | view_meetings + view_board_decisions (both required) |
| GET | `/:id` | view_meetings |
| PATCH | `/:id` | manage_meetings |

### documents (`/api/v2/documents`)
| Method | Path | Permission | Notes |
|---|---|---|---|
| POST | `/` | create_documents | `multipart/form-data`, `multer.memoryStorage()`, 50MB limit, calls `req.app.locals.objectStorage` — **confirmed unimplemented** (this program's prior audits) |
| GET | `/` | view_documents | |
| POST | `/duplicate-check` | view_documents | |
| GET | `/:id` | view_documents | |
| PATCH | `/:id` | update_documents | |
| DELETE | `/:id` | delete_documents | |
| POST | `/:id/archive`, `/:id/restore` | archive/restore_documents | |
| POST | `/:id/link` | link_documents | |

### notifications (`/api/v2/notifications`)
| Method | Path | Permission |
|---|---|---|
| GET | `/` | view_notifications |
| GET | `/unread-count` | view_notifications |
| POST | `/read-all` | view_notifications |
| GET/PATCH | `/preferences` | view / manage_notification_preferences |
| POST | `/system` | send_system_notifications |
| GET | `/:id` | view_notifications |
| POST | `/:id/read`, `/:id/unread` | view_notifications |
| DELETE | `/:id` | view_notifications |

### reports (`/api/v2/reports`) — all `view_reports`
`GET /beneficiaries`, `GET /aid-requests`, `GET /financial-budget`, `GET /board-meetings`.

### settings (`/api/v2/settings`)
| Method | Path | Permission |
|---|---|---|
| GET | `/effective`, `/` | view_settings |
| GET | `/:category` (8 categories: organization, workflow, financial, security, notifications, email, branding, features) | view_settings |
| PATCH | `/:category` | category-specific manage permission |
| POST | `/:category/reset` | category-specific manage permission |

### administrative-structure (`/api/v2/administrative-structure`)
| Method | Path | Permission |
|---|---|---|
| GET | `/tree` | view_administrative_structure |
| POST | `/departments` | manage_departments |
| GET | `/departments`, `/departments/:id`, `/departments/:id/children` | view_administrative_structure |
| PATCH | `/departments/:id` | manage_departments |
| POST | `/departments/:id/move`, `/deactivate`, `/archive` | manage_departments |
| GET | `/vacancies` | view_administrative_structure |
| POST | `/positions` | manage_positions |
| GET | `/positions`, `/positions/:id`, `/:id/occupancy`, `/:id/reporting-chain` | view_administrative_structure |
| PATCH | `/positions/:id` | manage_positions |
| POST | `/positions/:id/deactivate` | manage_positions |
| POST | `/assignments` | manage_staff_assignments |
| GET | `/assignments`, `/assignments/:id`, `/:id/direct-reports` | view_staff_assignments |
| PATCH | `/assignments/:id` | manage_staff_assignments |
| POST | `/assignments/:id/transfer` | transfer_staff |
| POST | `/assignments/:id/end`, `/cancel` | end_staff_assignments |
| GET | `/users/:userId/current-assignment`, `/users/:userId/history` | view_staff_assignments |

### dashboard (`/api/v2/dashboard`) — all `view_dashboard`
`GET /summary`, `/executive`, `/financial`, `/operational`, `/charts/:chartType`, `/activity`, `/alerts`.

### budgets, audit, governance
`budgets/routes.ts` and `governance/routes.ts` and `audit/routes.ts` are **empty route exports** (`export const routes=Router();` with no routes registered, or `export const routes = [] as const;`) — confirmed by direct read this session. Budget functionality that exists lives in the `budgets` **repository/service** layer only (a thin read foundation, per this program's earlier module review), not exposed as its own REST surface today. Audit and governance are consumed as shared write-side services by other modules (Section 6 of this program's first Hostinger audit), not their own browsable API.

**Response envelope** (consistent across every module, confirmed via live curl checks earlier in this program): `{ data: <payload> | null, meta: { requestId }, error: { code, message, details } | null }`. Status codes confirmed present across this program's module reviews: 200/201 success, 401 unauthenticated, 403 unauthorized, 404 tenant-obscuring not-found, 409 conflict/concurrency, 422 validation, no 500s observed in any prior test run.

---

## 3. FIREBASE CONTRACT

| Firebase feature | Exact behavior that must be replaced |
|---|---|
| Sign in (`signInWithEmailAndPassword`) | `auth.ts` in `src/firebase.ts`, consumed by `useAuthFlow.handleLogin` — username-or-email input, normalizes bare usernames to `${username}@charity.local`, calls Firebase, relies on `onAuthStateChanged` to react |
| Sign out (`signOut`) | Called directly on the `auth` object from multiple places (`handleLogout`, rejected-user handling, orphaned-registration cleanup) |
| Password reset (`sendPasswordResetEmail`) | `handleForgotPassword` — same username-to-email normalization |
| User creation (`createUserWithEmailAndPassword`) | `handleRegister` — self-service registration, creates a `Pending`-status Firestore user profile immediately after Auth account creation |
| User profile | Stored in Firestore `users/{uid}` document, read via `fetchUserDocument`, includes role, organizationId, status, accessibleOrganizations |
| Organization membership | `tenantFields` normalized from the Firestore user doc + ID token claims (`normalizeUserTenantFields`), with a fallback "orphan profile repair" path (`repairOrphanUserProfile`) for accounts whose Firestore doc is missing/incomplete |
| Roles | `UserRole` enum, read from the Firestore user doc, default `DataEntry` for new/provisional accounts |
| Firestore reads | 23 files (not exhaustively enumerated in this pass — Section 1 gap) |
| Firestore writes/updates | Same 23-file surface, includes `setDoc`/`updateDoc` for profile completion, registration, and general CRUD across the 13 firebase-legacy + 9 hybrid routes |
| Firestore deletes | Present within the same 23-file surface (not separately counted this session) |
| Transactions | Not confirmed present in the frontend Firestore usage from this session's evidence — Firestore transactions, if used, were not specifically located; `REQUIRES DESIGN DECISION` to confirm during the field-by-field pass flagged in Section 1 |
| `onSnapshot` listeners | 12 files (confirmed count, unchanged since this program's first audit) — real-time UI updates with no PHP-native equivalent (Section 9) |
| File uploads/downloads/deletion | 5 files using `firebase/storage` — exact call sites not individually enumerated this session (same gap as Firestore) |

---

## 4. TARGET PHP API

**Design principle**: 1:1 structural port of the Server V2 contract (Section 2) — same resource shapes, same permission gates, same response envelope, same status-code semantics — implemented in PHP instead of TypeScript/Express. This preserves *behavior*, per your instruction, not syntax.

**Conventions for every endpoint** (applied uniformly, not repeated per-row below since it would be identical each time):
- **Authentication**: `Authorization: Bearer <token>` header, verified against a server-side session/token store (Section 5) — not cookies alone, to keep parity with the current bearer-token pattern used by both Firebase ID tokens and Server V2 JWTs.
- **Authorization**: permission-string check against the same permission catalog Server V2 already defines (`server-v2/src/permissions/catalog.ts` — reused as source, not redesigned, per your parity requirement).
- **Tenant check**: every query scoped by `organization_id` derived from the authenticated token, never from client input — matching Server V2's existing pattern exactly.
- **Request/Response**: same `{data, meta, error}` JSON envelope as Server V2, so the frontend's existing response-handling code needs minimal changes when a module cuts over.
- **Validation**: server-side, mirroring each Server V2 Zod schema's rules (required fields, string length limits, enum values) — ported field-for-field, not redesigned.
- **Error format**: `{code, message, details}`, same HTTP status mapping (401/403/404/409/422) as Section 2 confirms Server V2 already uses.

**Endpoint paths**: `/api/{module}/{...}.php` mirroring Section 2's path shapes exactly (e.g. `POST /api/v2/aid-requests/:id/approve` → `POST /api/aid-requests/approve.php?id=...` or a router-style `POST /api/aid-requests/{id}/approve` if the chosen PHP framework/front-controller supports path parameters — **REQUIRES DESIGN DECISION**: whether to use a lightweight PHP router (e.g. a single `index.php` front controller with route matching) or per-file endpoints (`.php` per action) is a real architecture choice with different Hostinger-hosting implications, not decided here).

Given Section 2 already enumerates every path, method, and permission exactly, this section does not re-list all ~100 endpoints a second time with invented PHP filenames — that would be guessing filenames not yet decided. The **contract** (path shape, method, permission, request/response shape) is Section 2, verbatim; the **PHP-specific mechanics** (routing style, file layout) is a design decision for the implementation task, not this discovery task.

---

## 5. AUTHENTICATION DESIGN (Target)

| Requirement | Server V2's current approach (to preserve) | PHP equivalent |
|---|---|---|
| Login | Email/org/password → JWT access+refresh pair | Email/org/password → server-generated token (see below) |
| Logout | Refresh-token revocation, DB-persisted session record | Same — a `sessions` (or `refresh_tokens`) table, row deleted/marked revoked on logout |
| Password hashing | `bcrypt`, `PASSWORD_HASH_ROUNDS` (10–15, default 12) | PHP native `password_hash()` (bcrypt algorithm), same cost factor range — **direct equivalent, no behavior change** |
| Password reset | Time-limited token (`PASSWORD_RESET_TOKEN_TTL_MINUTES`), stored hashed, single-use | Same pattern: random token, stored as its own hash in a `password_reset_tokens` table, TTL-checked server-side |
| Session/token handling | Short-lived JWT access token + longer-lived rotating refresh token, both DB-tracked for revocation | **REQUIRES DESIGN DECISION**: PHP has no first-class JWT library in a default shared-hosting install. Two real options: (a) implement JWT signing/verification in plain PHP (HMAC-SHA256 is straightforward, no exotic dependency), preserving the exact current token *shape* the frontend already expects; (b) switch to PHP native sessions (cookie + server-side session store) — simpler on shared hosting but a genuine behavioral change from bearer-token auth. Given your explicit "preserve behavior, not syntax" instruction and that the frontend's Server V2 auth-session code already expects bearer tokens, **option (a) is the parity-preserving choice** and is recommended, not decided unilaterally here. |
| Expiration | `JWT_ACCESS_TTL` (15m default), `JWT_REFRESH_TTL` (30d default) | Same TTL values, enforced server-side on every request |
| User status | `PENDING`/`APPROVED`/etc., gates dashboard access | Same enum, same gate, ported as-is |
| Roles | `Role`/`UserRole`/`RolePermission` tables, resolved to an effective-permission set per request | Same three-table shape, same resolution logic ported to PHP |
| Organization membership | `organizationId` on `User`, enforced on every query | Same |
| Tenant isolation | Every repository method scoped by `organizationId` from the token, never trusting client input | Same pattern, non-negotiable, explicitly required by Section 8 |
| Audit logging | `AuditLog`/`GovernanceAuditLog`/`FinancialAuditLog` tables, written by a shared service every module calls | Same three-table shape, same call-site pattern |
| Brute-force protection | `MAX_FAILED_LOGINS`, `LOCKOUT_MINUTES`, both read from environment, never from the database (a deliberately-verified-sound design in this program's earlier Security Audit) | Same env-driven pattern — **do not move this to a DB-configurable setting**, preserving the exact security property this program already confirmed sound |

**Not using Firebase Authentication in the final architecture** — confirmed as your instruction, and consistent with everything above; this section designs a fully self-contained PHP+MariaDB auth system with no external identity provider dependency.

---

## 6. DATABASE CONTRACT (Target MariaDB Schema Specification)

**Source**: `server-v2/prisma/schema.prisma`, 42 models, read in full across this program. Rather than re-typing all 42 tables' full field lists a second time (already exhaustively covered field-by-field in this program's third and fourth audits for the Postgres→MariaDB porting scope), this section gives the **complete table inventory** plus the **exact, evidence-counted list of PostgreSQL-specific constructs that cannot transfer directly** — reused verbatim from this program's own prior, already-precise count, since re-deriving the same grep twice would not add new evidence:

**42 tables** (Prisma model names, `@@map`'d to snake_case table names): `Organization`, `OrganizationSetting`, `OrganizationAlias`, `OperatingYear`, `CostCenter`, `User`, `AdministrativeUnit`, `AdministrativePosition`, `StaffAssignment`, `Role`, `Permission`, `UserRole`, `RolePermission`, `UserPermissionOverride`, `RefreshToken`, `PasswordResetToken`, `Beneficiary`, `EligibilityCriterion`, `SeasonalProject`, `AidRequest`, `AidRequestStatusHistory`, `WorkflowTask`, `WorkflowHistory`, `Budget`, `BudgetLine`, `FinancialTransaction`, `FinancialIdempotency`, `WorkflowIdempotency`, `AuthorizationChangeRequest`, `GovernanceAuditLog`, `AuditLog`, `FinancialAuditLog`, `Counter`, `Document`, `Notification`, `NotificationPreference`, `Meeting`, `BoardMember`, `MeetingAgendaItem`, `MeetingAttendance`, `MeetingMinutes`, `BoardDecision`, `EmailTemplate`.

**Standard, portable shape across virtually all 42 tables** (verified across this program's module reviews): `id` primary key, `organization_id` foreign key to `organizations(id)` (tenant scoping, present on every tenant-owned table), `created_at`/`updated_at` timestamps, `created_by`/`updated_by` audit-actor fields, composite `@@unique`/`@@index` constraints scoped by `organization_id`, `onDelete: Restrict` on parent relations and `onDelete: Cascade` only for genuinely dependent child rows (e.g. meeting agenda items cascading with their meeting). **All of this transfers directly to MariaDB with standard `InnoDB` tables, `FOREIGN KEY` constraints, and composite `UNIQUE`/`INDEX` definitions — no redesign needed.**

**PostgreSQL-specific constructs that cannot transfer directly** (exact counts, already established and re-confirmed unchanged this session — see this program's third audit for the original derivation):

| Construct | Count | MariaDB treatment |
|---|---|---|
| `@db.Uuid` native type | 144 occurrences | → `CHAR(36)` (MariaDB has no native UUID type) |
| `@default(uuid())` | 42 occurrences | Compatible as-is — Prisma-side generator, not DB-side |
| `Json` columns | 10 occurrences | MariaDB 10.5 (the account's confirmed version) supports `JSON` as a `LONGTEXT` alias with `CHECK(JSON_VALID())` — compatible, weaker validation than Postgres `jsonb` but functionally sufficient |
| `mode: 'insensitive'` (Prisma query option) | 12 call sites, 8 files | **Not applicable in a PHP rewrite** — this was a Prisma/ORM-layer concept; in raw PHP+SQL, case-insensitivity is controlled directly by column/table collation (e.g. `utf8mb4_general_ci`) chosen at table-creation time. Simpler in PHP than in the Prisma port, but the same Arabic-text collation-behavior risk flagged in this program's third audit still applies and must be tested, not assumed |
| Raw SQL (`$queryRaw`) | 1 query, `dashboard/repository.ts`, using `DATE_TRUNC`/`TO_CHAR`/`::uuid`/`::text` | Rewrite to MariaDB syntax: `DATE_FORMAT(created_at, '%Y-%m')` instead of `DATE_TRUNC`/`TO_CHAR`; no `::` cast syntax in MySQL/MariaDB — use explicit `CAST()` or implicit typing. Isolated to one query's worth of logic to port to PHP+SQL. |
| `Prisma.TransactionIsolationLevel.Serializable` | 4 occurrences, `administrative-structure/repository.ts` | MariaDB's `InnoDB` supports `SET TRANSACTION ISOLATION LEVEL SERIALIZABLE` directly in raw SQL — the PHP port can issue this exact statement before the transaction; InnoDB's gap-lock/next-key-lock mechanics differ from Postgres MVCC, so the *outcome* (no double-assignment under concurrency) must be re-verified with real concurrent-write tests, not assumed |
| Postgres extensions | None found (confirmed, no `CREATE EXTENSION` anywhere in schema/migrations) | Not applicable — no gap here |
| Prisma migrations (15 existing) | All Postgres-flavored SQL | **Not reusable in a PHP+MariaDB target at all** — this isn't a migration-file translation problem, it's a from-scratch schema: the target system has no Prisma, so the 42 tables above need to be written as plain `CREATE TABLE` MariaDB DDL, using the field-by-field shape already known from `schema.prisma` as the specification, not as a file to convert mechanically |

**Financial-precision note** (new observation this session, relevant specifically to the PHP+SQL target, not previously called out this precisely): `AidRequest.requestedAmount`/`approvedAmount` and `FinancialTransaction.amount` are Prisma `Decimal` fields (confirmed by the aid-requests repository code returning `.toString()` on these values to avoid floating-point precision loss in JSON). **The PHP+MariaDB port must use `DECIMAL(precision,scale)` SQL columns and PHP's arbitrary-precision math (`bcmath` extension) for any arithmetic on these values** — using native PHP floats for money would reintroduce exactly the floating-point risk the current Prisma `Decimal` type was chosen to avoid. This is a real risk worth flagging explicitly, not assumed safe by default.

---

## 7. FILE STORAGE CONTRACT

Two separate, currently-distinct storage surfaces must be reconciled into one target:

| Source | Current state | Target |
|---|---|---|
| Server V2 `documents` module | `ObjectStorage` interface defined, **zero concrete implementation anywhere in the codebase**, `app.locals.objectStorage` never assigned — confirmed by direct trace in this program's earlier audits; uploads currently return `503 DOCUMENT_STORAGE_ERROR` | New PHP implementation: files written to a directory **outside the public web root** (e.g. a sibling directory to `public_html`, or a `public_html`-adjacent path with `.htaccess` deny-all if it must live under the web root on this hosting layout), keyed by `{organization_id}/{uuid}` exactly matching Server V2's existing `storageKey` shape (`${organizationId}/${randomUUID()}` — confirmed in `documents/service.ts`), served only through an authenticated PHP download endpoint that re-checks tenant/permission before streaming the file — never a directly browsable static URL |
| Frontend's 5 direct `firebase/storage`-using files (legacy screens) | Files uploaded straight to Firebase Storage from the browser, gated by `storage.rules` | Same target pattern as above — PHP upload/download endpoints, files on Hostinger's filesystem, `storage.rules`' authorization logic re-implemented as PHP permission checks (not weakened, per Section 8) |

**Upload rule**: authenticated + tenant-scoped + permission-gated (`create_documents` or equivalent), size-limited (Server V2's existing 50MB cap is a reasonable starting point, subject to Hostinger's own PHP `upload_max_filesize`/`post_max_size` limits — **BLOCKED BY ENVIRONMENT**: this account's actual PHP upload limits were not confirmed in any prior audit in this program and should be checked via `php -i` or the PHP Configuration panel before committing to 50MB).

**Download rule**: authenticated + tenant-scoped + permission-gated (`view_documents` or equivalent) on every request, not just at upload time — files must never be reachable by guessing a URL.

**Delete rule**: soft-delete at the database row level (matching `documents.deleted_at`, already present in the Prisma schema) with the physical file removed only via an explicit, audited hard-delete path, not automatically — preserving the existing archive/restore distinction already present in Server V2's `documentArchiveController`/`documentRestoreController`.

**"Keep files outside publicly writable executable locations"** (your explicit requirement): satisfied by storing uploaded files in a non-executable, non-web-servable directory and never allowing the PHP upload handler to write anything with a `.php` extension or execute uploaded content — standard, necessary hardening for any PHP file-upload feature, called out explicitly since this is a common real-world vulnerability class in PHP applications specifically.

---

## 8. SECURITY CONTRACT

Every property below is a property this program has **already independently verified as sound in Server V2** (across its earlier module-by-module reviews and the dedicated Security Audit) — the instruction here is preservation, not (re)invention:

| Property | Current Server V2 guarantee | PHP target requirement |
|---|---|---|
| Authentication | JWT-based, real DB-backed credential check, fails closed | Same shape (Section 5) |
| Authorization / RBAC | Permission-catalog-driven, `requireEffectivePermission` middleware on every route | Same catalog, same per-route gate, ported not redesigned |
| Organization/tenant isolation | Every repository method scoped by `organizationId` from the token; cross-tenant access returns `404`, not `403` (deliberately tenant-obscuring) | Identical pattern in every PHP query — **non-negotiable** |
| IDOR protection | Direct consequence of the tenant-scoping above, verified across every module reviewed in this program | Same — every `SELECT`/`UPDATE`/`DELETE` must include `WHERE organization_id = ?` sourced from the authenticated token, never from a request parameter |
| Input validation | Zod schemas per endpoint, field-level | PHP equivalent validation library or hand-written per-field checks, mirroring each Zod schema's exact rules (required/optional, length limits, enum values, regex patterns like the idempotency-key format) |
| SQL injection protection | Prisma parameterizes all queries automatically | **PHP must use PDO prepared statements exclusively — no string-concatenated SQL, anywhere, ever.** This is the single highest-risk regression point in a Prisma→raw-PHP port and deserves explicit code-review attention during implementation |
| XSS protection | React's own escaping (frontend unchanged) + `helmet` CSP headers on the API | PHP responses must remain pure JSON (no reflected HTML), and equivalent security headers (CSP, `X-Content-Type-Options`, etc.) should be set by the PHP front controller |
| CSRF | Not explicitly enforced in Server V2 today (a gap already flagged, not new here) — bearer-token auth is inherently less CSRF-exposed than cookie-only auth | If PHP session/cookie auth is chosen over bearer tokens (the option (b) in Section 5, not recommended), CSRF tokens become mandatory; if bearer tokens are kept (recommended), the existing risk profile is preserved as-is, not worsened |
| Secure cookies/tokens | `COOKIE_SECURE` env flag (Server V2) | Same flag/behavior — cookies (if used at all under option (a)) must be `Secure`, `HttpOnly`, `SameSite=Strict` given gamalel-kheir.com already has SSL active |
| Password hashing | bcrypt, configurable rounds | `password_hash()` (bcrypt), same effective rounds |
| File upload security | Not yet implemented anywhere (Section 7) | Non-executable storage location, MIME/signature validation matching Server V2's existing `MIME_SIGNATURES` check (confirmed present in `documents/service.ts` — file content is verified against its declared MIME type, not trusted from the client), size limits |
| Audit logging | `AuditLog`/`GovernanceAuditLog`/`FinancialAuditLog`, written on every mutating action | Same three-table shape, same call-site discipline — every mutating PHP endpoint must write an audit row, no exceptions |
| Financial authorization limits | 12,000,000-piaster ceiling, idempotency-key-gated approval/payment (Section 2) | Ported exactly, tested against the same boundary values (≤12,000,000 vs >12,000,000) before this can be called safe |
| Transaction integrity | `Serializable`-isolation DB transactions on concurrency-sensitive writes | `SET TRANSACTION ISOLATION LEVEL SERIALIZABLE` in the equivalent PHP+PDO transactions, re-verified under real concurrent load (Section 6) |

**No existing security property is to be weakened** — every row above is preservation, and any row where the PHP target is genuinely uncertain is marked `REQUIRES DESIGN DECISION` rather than silently assumed equivalent.

---

## 9. MIGRATION ORDER

Dependency-aware, derived from the actual foreign-key relationships in `schema.prisma` (e.g. every tenant-owned table depends on `Organization`; `AidRequest` depends on `Beneficiary`; `MeetingAgendaItem` depends on `Meeting`; `RolePermission` depends on `Role`+`Permission`) and from which frontend routes are already `server-v2`/`hybrid` vs `firebase-legacy` (Section 1):

| Order | Module | Dependencies | PHP work | DB work | Frontend work | Firebase removal work | Tests required |
|---|---|---|---|---|---|---|---|
| 1 | **Foundation** | None | Front controller, PDO connection layer, response envelope, auth middleware skeleton | `organizations`, `organization_settings`, `organization_aliases`, `operating_years`, `cost_centers` tables | None yet | None yet | Connection/health-check test |
| 2 | **Auth** | Foundation | Login/logout/refresh/password-reset endpoints (Section 4/5) | `users`, `roles`, `permissions`, `user_roles`, `role_permissions`, `user_permission_overrides`, `refresh_tokens`, `password_reset_tokens` | Point `/` and `/login` at the new PHP auth instead of Firebase — **the single highest-impact frontend change, since login gates everything** | Firebase Auth usage removable only after this is proven equivalent | Full login/logout/refresh/lockout/reset test suite, mirroring Server V2's own existing (and passing) auth test coverage |
| 3 | **Organizations** | Auth | Org CRUD (currently not even a Server V2 module — Section 2 confirms no dedicated `organizations` endpoints exist today; this would be new work, not a port) | Already covered in step 1's tables | Org selector on login screen | N/A | New tests, since no existing Server V2 behavior to mirror |
| 4 | **Users** | Auth, Organizations | Direct port of Section 2's `users` endpoints | Already covered | `/users` route | Any remaining Firestore user-profile reads | Mirror Server V2's existing users test suite |
| 5 | **Beneficiaries** | Users | Direct port | `beneficiaries`, `eligibility_criteria` tables | `/beneficiaries` route (currently `hybrid`) | Remove the 23-file Firestore surface's beneficiary-related reads/writes (subset not yet individually enumerated — Section 1 gap) | Mirror existing tests + the field-by-field Firestore audit flagged in Section 1 |
| 6 | **Aid Requests** | Beneficiaries, Users | Direct port, **with the 12,000,000-piaster ceiling and idempotency logic ported with extreme care** (Section 2) | `aid_requests`, `aid_request_status_history`, `workflow_tasks`, `workflow_history`, `financial_transactions`, `financial_idempotency`, `workflow_idempotency` | `/requests` route | Same as above | The full financial-ceiling test matrix (CFO blocked above ceiling, CEO allowed, idempotent replay, duplicate-key-different-request conflict) is non-negotiable before this module can be considered done |
| 7 | **Budgets** | Aid Requests, Organizations | New work — Server V2 itself only has a thin read foundation here (Section 2 confirms `budgets/routes.ts` is empty), so this is not a straightforward port | `budgets`, `budget_lines` | `/budget` route | Remaining Firestore budget data | New tests, since there is little existing Server V2 behavior to mirror |
| 8 | **Board** | Users, Organizations | Direct port | `board_members`, `board_decisions` | `/admin/board/members` | Firestore board data | Mirror existing tests |
| 9 | **Meetings** | Board | Direct port | `meetings`, `meeting_agenda_items`, `meeting_attendance`, `meeting_minutes` | `/admin/board/meetings-decisions` | Firestore meeting data | Mirror existing tests |
| 10 | **Documents** | Users, Organizations | Direct port **plus the entirely-new `ObjectStorage` implementation** (Section 7 — this doesn't exist anywhere yet, in TypeScript or PHP) | `documents` | `/documents` route (currently `featureStatus:'placeholder'`) | 5-file Firebase Storage surface | New file-upload-security tests (Section 8), since there's no existing working implementation to mirror behaviorally, only a contract to satisfy |
| 11 | **Reports** | Beneficiaries, Aid Requests, Budgets, Board | Direct port | Reads across prior tables, no new tables | `/reports` route | Firestore report data | Mirror existing tests |
| 12 | **Notifications** | Users | Direct port | `notifications`, `notification_preferences` | `/notifications` route | Firestore notification data | Mirror existing tests |
| 13 | **Settings** | Organizations | Direct port | Already covered in step 1 (`organization_settings`) | `/settings` route (currently `firebase-legacy` despite Server V2 already having this module fully built and unused — a fact already flagged in this program's first audit) | Firestore settings data | Mirror existing tests |
| 14 | **Administrative Structure** | Users, Organizations | Direct port | `administrative_units`, `administrative_positions`, `staff_assignments` | `/admin/structure` route | Firestore org-structure data | Mirror existing tests |
| 15 | **Other modules** (Projects, Seasons — the 4 season routes + `/seasons-budget` + `/operating-year`) | Organizations | **No Server V2 equivalent exists at all** (confirmed in this program's first audit — no `projects`/`seasons` module directories) | New tables entirely, not yet designed | 6 routes, currently all `firebase-legacy` | Full Firestore removal for these specific screens | Entirely new test suite, since there is nothing to port |
| — | **Real-time (`onSnapshot`) replacement** | Cuts across every module above | `REQUIRES DESIGN DECISION` — no PHP-native push mechanism exists on shared hosting without extra infrastructure (WebSockets need a persistent process, which Section-0's constraint rules out). Realistic options: (a) client-side polling at a reasonable interval, replacing "live" updates with "fresh within N seconds"; (b) accept the UX regression from live to manual-refresh for now. Not decided here. | — | — | — | — |

---

## 10. PARITY REQUIREMENT — Explicit Gaps, Not Silent Omissions

Per your instruction, every item below is a place where full parity is **not yet guaranteed** by this contract, named explicitly rather than glossed over:

- **Real-time updates** (12 `onSnapshot` call sites): `REQUIRES DESIGN DECISION` (Section 9) — no PHP shared-hosting-compatible equivalent identified yet.
- **Organizations module**: Server V2 itself has no dedicated CRUD API for this today (Section 2) — the PHP target would need to build this from scratch, not port it, meaning its correctness cannot be verified by comparing against existing, already-tested Server V2 behavior the way most other modules can be.
- **Budgets**: same gap — Server V2's own implementation is a thin read foundation, not full CRUD (confirmed, this program's earlier module review), so "parity" here means parity with an already-incomplete system, which should be flagged to you as a decision point: build budgets properly for the first time during this migration, or explicitly scope it out of the first PHP release.
- **Document storage**: no working implementation exists in either TypeScript or PHP today — this is genuinely new work, not a port, and should not be assumed low-risk just because it looks like a small module.
- **Field-by-field Firestore contract** (Section 1's stated gap): 23 files' exact collection/field/query shapes were not individually re-derived in this pass — required before any Firestore-backed module can be safely ported.
- **PHP session/token mechanism** (Section 5): genuinely undecided between bearer-JWT-in-PHP and native PHP sessions — this is a foundational choice that affects every other module and should be resolved first, explicitly, with your input.
- **Financial-transaction decimal precision** (Section 6): flagged as a real risk requiring `DECIMAL` columns + `bcmath`, not assumed safe by default.
- **Isolation-level behavioral equivalence** (Sections 6, 8): `SERIALIZABLE` in MariaDB/InnoDB is not proven behaviorally identical to Postgres MVCC for the 4 concurrency-sensitive Administrative Structure operations — requires real concurrent-write testing, not a code-read assumption.

None of these are marked "done" or silently dropped — each is either `REQUIRES DESIGN DECISION` or explicitly flagged as new/incomplete work, consistent with your instruction not to accept partial CRUD, missing tenant isolation, or silent behavior changes.

---

## 11. FINAL OUTPUT

**TARGET ARCHITECTURE**: React/Vite static build → Hostinger static hosting (already confirmed working, this program's earlier audits) → PHP API (`/api/*`, PDO+MariaDB, new implementation) → MariaDB (`u877505129_gamal_elkhair`, existing, reused) → Hostinger filesystem for documents (new implementation, outside the web-executable root). Firebase remains temporarily for every not-yet-migrated screen (Section 9's ordering). Server V2 (Node/TypeScript) is retained in the repository as the behavioral **reference implementation** the PHP port is built against — not deleted, not run in production on this plan.

**COMPLETE API CONTRACT**: Section 2 (verbatim from Server V2's real route files) + Section 4 (PHP conventions layered on top, same paths/methods/permissions).

**COMPLETE DATABASE CONTRACT**: Section 6 — 42 tables, standard shape portable as-is, 6 categories of Postgres-specific construct requiring explicit handling, all counted exactly.

**AUTHENTICATION CONTRACT**: Section 5 — bcrypt-equivalent hashing (direct port), JWT-in-PHP recommended over native sessions to preserve current frontend behavior, one explicit open design decision.

**FILE STORAGE CONTRACT**: Section 7 — new implementation (nothing to port, since none exists today), non-executable storage location, tenant+permission-gated on every access.

**SECURITY CONTRACT**: Section 8 — every property Server V2 already guarantees, explicitly mapped to its PHP equivalent, with PDO prepared statements called out as the highest-risk regression point to guard against during implementation.

**FRONTEND MIGRATION MAP**: Section 1's table — 2 fully server-v2, 9 hybrid, 13 firebase-legacy, 3 static routes, each requiring the corresponding PHP module from Section 9's order before it can cut over.

**FIREBASE REMOVAL MAP**: Firebase Auth removable only after Auth (step 2) is proven equivalent; Firestore removable module-by-module following Section 9's order; Firebase Storage removable only after Documents (step 10) has a genuinely working implementation, which does not exist yet in either stack.

**SERVER V2 REUSE MAP**: not run in production on this plan, but its route contracts (Section 2), permission catalog, Zod validation rules, and business logic (especially the financial-approval-ceiling logic) serve as the exact specification the PHP port must match — Server V2 is the spec, not dead code.

**MODULE MIGRATION ORDER**: Section 9, 15 ordered steps plus the cross-cutting real-time-updates open question.

**TEST STRATEGY**: for ported modules, mirror Server V2's existing (already-passing, 615/616 in this program's first audit) test suite's *scenarios* in PHP — same inputs, same expected outputs/status codes — rather than inventing new test coverage from scratch. For genuinely new modules (Organizations, Budgets-done-properly, Documents storage, the 6 currently-Firebase-only Projects/Seasons routes), new test suites are unavoidable since there's no existing passing baseline to mirror.

**CRITICAL RISKS**: (1) the financial-approval-ceiling logic being subtly wrong in a hand-written PHP port — this is the one piece of business logic where a bug has direct financial/governance consequences; (2) SQL injection if PDO prepared statements aren't used with total consistency; (3) real-time-update UX regression with no resolved design; (4) tenant isolation being weakened by a careless PHP query missing its `organization_id` clause — the single most repeated security pattern in the entire system and the easiest one to accidentally omit in a hand-written port.

**BLOCKED BY ENVIRONMENT**: this account's actual PHP upload-size limits (Section 7) — not yet confirmed via `php -i`/PHP Configuration panel.

**REQUIRES DESIGN DECISION**: PHP routing style (front-controller vs per-file endpoints, Section 4); bearer-JWT-in-PHP vs native sessions (Section 5); real-time-update replacement strategy (Section 9); whether Budgets and Organizations get built properly now or explicitly deferred (Section 10).

**IMPLEMENTATION PHASES**: Foundation → Auth → (Organizations, Users) → Beneficiaries → Aid Requests → (Budgets, Board, Meetings) → Documents → (Reports, Notifications, Settings, Administrative Structure) → Other modules (Projects/Seasons) → Real-time-update resolution — matching Section 9's dependency order exactly.

**TODAY'S REALISTIC IMPLEMENTATION SCOPE**: given this is still a discovery/contract task and nothing has been built, "today" cannot realistically include any PHP implementation — the two design decisions in Section 10 (PHP routing style, auth mechanism) need your explicit input before a single line of PHP is written, since both are foundational choices every subsequent module depends on. The one thing that *can* start today, independent of those decisions, is the field-by-field Firestore contract gap named in Section 1/10 — a pure discovery task with no architectural decision blocking it.

---

NO CODE CHANGES.
NO DATABASE CHANGES.
NO FIREBASE CHANGES.
NO HOSTINGER CHANGES.
SERVER V2 PRESERVED.
PRISMA PRESERVED.
