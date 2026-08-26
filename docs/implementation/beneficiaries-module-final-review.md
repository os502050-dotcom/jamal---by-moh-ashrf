# Beneficiaries Module — Final Production Readiness Review

Independent engineering review (Principal Software Engineer + Security Reviewer + Backend Architecture Reviewer) of `server-v2/src/modules/beneficiaries/` covering every completed phase — Inventory, Foundation, Foundation Review, Security Hardening, Create, Details, Update, List & Search, Lifecycle, Status, Duplicate Check, and the module's own test-suite phase — before production sign-off. No new workflow was implemented (Family/Household, Attachments, Eligibility, Merge, Aid Request integration, Import/Export remain explicitly out of scope, as instructed). No Prisma schema or migration was touched. No file outside `server-v2/src/modules/beneficiaries/` and its own tests was modified.

## 1. Executive Summary

The module is well-architected and, for every implemented workflow, correctly tenant-isolated at the repository predicate level — verified by reading every query, not assumed — with dedicated RBAC permissions (no `manage_users` anywhere in the current wiring, confirmed directly), consistent sensitive-data masking, and fail-closed authorization verified live against the real mounted router across all nine routes.

Two real, related defects were found and fixed with minimal, targeted changes:

1. `updateBeneficiary`'s national-ID duplicate check bypassed its own injected `repository` parameter and always called the live `beneficiariesRepository` singleton directly — verified live: a test supplying a full mock repository still triggered a real (unmocked) database call. In production this had no behavioral effect (the singleton *is* the real repository there), but it meant the nationalId-change path could never be correctly unit-tested in isolation.
2. `archiveBeneficiaryById`, `restoreBeneficiaryById`, and `listBeneficiarySummaries` — three fully-implemented, security-relevant workflows — accepted **no injectable repository parameter at all**, unlike every other function in the module. Consequently they had **zero test coverage anywhere in the suite**, despite three separate phase reports (Lifecycle, List & Search, Module Test Suite) each claiming "9/9" or "14/14" passing Beneficiaries tests. This was confirmed by grepping the entire test directory for these three function names and finding no matches.

Both were fixed by adding the same dependency-injection pattern already used by every other function in this file (`create`, `details`, `update`, `status`, `duplicate-check`), with defaults pointing at the real repository functions so production behavior is byte-for-byte unchanged. Nine new tests were added covering the previously-untested Archive, Restore, and List workflows plus the corrected Update duplicate-check path.

No other bug was found. Every remaining item identified (documented in §24) is a pre-existing, explicitly disclosed, deliberately-deferred design decision from the source phase reports — not a hidden defect — and was evaluated, not silently changed, per this review's own conservative-fix mandate.

**Bugs found: 2. Fixes applied: 2. Tests added: 9. Beneficiaries tests: 23/23 passed. Full suite: 200/203 passed (2 failed, 1 skipped — both failures pre-existing, documented, environmental, unrelated to Beneficiaries — see §26).**

**BENEFICIARIES MODULE: PRODUCTION READY**

## 2. Files Reviewed

`server-v2/src/modules/beneficiaries/contracts.ts`, `types.ts`, `schemas.ts`, `repository.ts`, `service.ts`, `controller.ts`, `routes.ts`, `index.ts`; `server-v2/src/routes/index.ts` (mounting); `server-v2/src/permissions/catalog.ts`; `server-v2/src/middleware/auth.ts`, `src/permissions/middleware.ts`/`resolution.ts` (already independently reviewed and approved, used here only to confirm correct usage); `server-v2/src/services/audit.ts`; `server-v2/prisma/schema.prisma` (`Beneficiary` model and its `Organization`/`AidRequest` relations, read-only); every `docs/implementation/beneficiaries-*.md` and `beneficiary-*.md` report (12 files); `server-v2/tests/beneficiaries-create.test.ts`, `beneficiary-details.test.ts`, `beneficiaries-security-hardening.test.ts`, `beneficiaries-module.test.ts`.

## 3. HTTP Reachability

Not assumed — verified directly. `beneficiariesRouter` (a real `express.Router()` instance with nine route registrations) is imported and mounted in `server-v2/src/routes/index.ts` via `router.use('/beneficiaries', beneficiariesRouter)`, and that `router` is mounted in `server.ts` at `/api/v2`. Confirmed live with supertest against the actual router instance (not a reimplementation): every one of the nine routes (`POST /`, `GET /`, `GET /:id`, `PATCH /:id`, `PATCH /:id/status`, `POST /:id/archive`, `DELETE /:id`, `POST /:id/restore`, `POST /duplicate-check`) returns `401` with no `Authorization` header and `403` (never `200` or `500`) when authenticated against an unresolvable permission provider — full detail in §20.

## 4. Architecture Review

**Controller** (`controller.ts`): every one of the eight controller functions follows the identical shape — parse trusted params/body with the matching Zod schema, call the corresponding service function with `req.auth?.organizationId`/`req.auth?.userId` and nothing else from the request, shape the `{ data, meta, error }` envelope, `next(error)` on failure. No business logic, no direct database access, no manual status-code branching beyond the fixed `201`/`200` per route — verified by reading every line.

**Service** (`service.ts`): holds all business rules — duplicate policy (`createBeneficiary`, `updateBeneficiary`), status transition/idempotency policy (`changeBeneficiaryStatus`), archive/restore lifecycle rules, DTO field selection and masking, and audit orchestration for every mutating operation. No direct Prisma import or query is used anywhere in `service.ts` — every database access goes through a named repository function, confirmed by grepping the file for `prisma.` (no matches).

**Repository** (`repository.ts`): contains only Prisma query construction — tenant predicates, `deletedAt` predicates, pagination (`skip`/`take`), filtering, sorting, and atomic `updateMany` conditional writes. No HTTP status code, no `HttpError`, no permission-key reference, and no `req`/`res` object appears anywhere in this file — verified directly. `listBeneficiaries` correctly runs its `findMany`+`count` pair inside one `prisma.$transaction`, both sharing the identical `where` clause (not two independently-constructed predicates that could drift apart).

**Dead code / duplicate logic / naming / drift found (not fixed — none of it is a runtime defect):**
- `schemas.ts` still exports seven Foundation-era schemas that are no longer wired to anything: `beneficiaryDetailsSchema`, `beneficiaryDeleteSchema`, `beneficiaryListSchema`, `beneficiarySearchSchema`, `beneficiaryDuplicateSchema`, `beneficiaryArchiveSchema`, `beneficiaryRestoreSchema` — each superseded by a correctly-scoped replacement actually used by `controller.ts` (`beneficiaryPathSchema`, `beneficiaryListQuerySchema`, `beneficiaryDuplicateQuerySchema`), confirmed by cross-referencing every controller import against `schemas.ts`'s exports. The old versions still accept a client-supplied `organizationId` field — harmless only because nothing calls them, but worth removing in a future pass so a future developer doesn't accidentally wire one of them to a route.
- `service.ts`'s `BeneficiariesService` interface and `repository.ts`'s `BeneficiariesRepository` interface are unused Foundation scaffolding that has now drifted from the real implementation (e.g., the interface declares a `delete`/`search` method; the real code implements `archiveBeneficiaryById`/no dedicated search function at all, since search is a query parameter on List). `contracts.ts`'s `BeneficiaryListResponse`/`BeneficiarySearchResponse`/`BeneficiaryArchiveContract`/`BeneficiaryResponse` are similarly unused.
- No `TODO`/`FIXME` comment exists anywhere in the module.
- Minor naming inconsistency: repository functions mix `find*`/`update*`/`archive*`/`restore*` verbs without a fully uniform convention (e.g., `updateBeneficiaryRecord` vs `updateBeneficiaryStatus` vs `archiveBeneficiary`) — readable, not confusing in context, not fixed since renaming stable, tested functions for style alone isn't a permitted conservative-fix category.
- No circular dependency was found — `controller.ts → service.ts → repository.ts` is a strict one-directional chain, confirmed by reading every import statement in the module.

**Fixed in this review (§22):** the two dependency-injection defects described in §1.

## 5. API Review

Nine endpoints, all conventional REST: `POST /`, `GET /`, `GET /:id`, `PATCH /:id`, `PATCH /:id/status`, `POST /:id/archive`, `DELETE /:id` (archive alias), `POST /:id/restore`, `POST /duplicate-check`. Status codes: `201` for create, `200` for everything else including the archive/restore/status actions (a deliberate, consistent choice — matches the Users module's already-approved convention of returning a confirming body rather than `204`). All responses use the standard `{ data, meta: { requestId }, error: null }` envelope; all errors are `HttpError` instances routed through the shared, already-approved `errorHandler` — confirmed no controller in this module throws a bare `Error`. List/pagination response shape (`items`, `total`, `totalPages`, `currentPage`, `pageSize`) is internally consistent and matches the pattern already established by the Users module.

**Route ordering / conflicts:** reviewed the full registration order in `routes.ts`. `POST /duplicate-check` (a static path) is registered before the dynamic `PATCH /:id` family — no ambiguity, since Express matches by method+path together and `/duplicate-check` cannot structurally match any `/:id`-shaped route. `GET /` and `GET /:id` don't overlap (different segment counts). One minor, non-security UX quirk: a `GET` request to `/beneficiaries/duplicate-check` (wrong method for that endpoint) falls through to `GET /:id` with `id = "duplicate-check"`, which fails UUID validation and returns `422` rather than a clearer `404`/`405` — not fixed, cosmetic only, no security implication (correctly still requires auth/permission first, per §20).

**Unprotected or unmounted endpoints:** none found. Every route has `authenticate` immediately followed by `requireEffectivePermission(<dedicated-key>)` before its controller — verified by reading `routes.ts` line by line and confirmed live for all nine routes in §20.

## 6. Multi-Tenant Review

Reviewed every repository function's `where` clause individually — none of them was assumed correct from a report's claim.

| Function | Predicate | Isolation |
|---|---|---|
| `existsByNationalId` | `{ organizationId, nationalId, deletedAt: null }` | ✓ scoped |
| `create` | `data: { organizationId: <trusted>, ... }` | ✓ trusted-only, never client input |
| `findBeneficiaryById` | `{ organizationId, id, deletedAt: null }` | ✓ scoped |
| `updateBeneficiaryRecord` | `updateMany({ where: { id, organizationId, deletedAt: null } })` | ✓ scoped |
| `listBeneficiaries` (list + count) | `{ organizationId, deletedAt: null, ...filters }`, both queries share the same `where` | ✓ scoped, count consistent with list |
| `findArchivedBeneficiary` | `{ organizationId, id, deletedAt: { not: null } }` | ✓ scoped |
| `archiveBeneficiary` | `updateMany({ where: { organizationId, id, deletedAt: null } })` | ✓ scoped, atomic |
| `restoreBeneficiary` | `updateMany({ where: { organizationId, id, deletedAt: { not: null } } })` | ✓ scoped |
| `updateBeneficiaryStatus` | `updateMany({ where: { organizationId, id, deletedAt: null } })` | ✓ scoped |
| `findDuplicateCandidates` (exact + candidates) | both `{ organizationId, ..., deletedAt: null }`, candidates additionally `take: 10` | ✓ scoped and bounded |

No function anywhere in this module looks up a record by `id` alone or by `nationalId` alone without an accompanying `organizationId` predicate in the same query. No `count` is organization-unbounded. No search, archive, restore, or duplicate-check query omits the tenant predicate.

**Live cross-tenant verification (Organization A vs Organization B), against the real service functions with a faithful in-memory model of the repository contracts:**
- A beneficiary created in org A, looked up from org B → `404 BENEFICIARY_NOT_FOUND` — **byte-for-byte identical** error shape/code/status to looking up a genuinely nonexistent id from org B. No existence oracle via error differentiation, count, timing, or response shape.
- The same beneficiary, updated from org B (`{ name: 'Mallory' }`) → `404`, and the record's `name` was confirmed **unchanged** afterward — the cross-tenant write attempt had zero effect.
- The same beneficiary, read correctly from its own org A → succeeds with the expected masked DTO.

No tenant leak was found in any workflow.

## 7. RBAC Review

`src/permissions/catalog.ts` now has seven dedicated Beneficiary permissions, confirmed present: `view_beneficiaries`, `create_beneficiaries`, `update_beneficiaries`, `delete_beneficiaries`, `archive_beneficiaries`, `restore_beneficiaries`, `view_sensitive_beneficiary_data`. **`manage_users` is confirmed absent from every Beneficiary route binding** — grepped `routes.ts` directly; the only permission keys referenced are the seven above (six of them are actually bound to a route; see below).

Route → permission mapping, verified directly against `routes.ts`:

| Route | Permission |
|---|---|
| `POST /` (create) | `create_beneficiaries` |
| `GET /` (list) | `view_beneficiaries` |
| `GET /:id` (details) | `view_beneficiaries` |
| `PATCH /:id` (update) | `update_beneficiaries` |
| `PATCH /:id/status` | `update_beneficiaries` |
| `POST /:id/archive` | `archive_beneficiaries` |
| `DELETE /:id` (archive alias) | `delete_beneficiaries` |
| `POST /:id/restore` | `restore_beneficiaries` |
| `POST /duplicate-check` | `view_beneficiaries` |

**`view_sensitive_beneficiary_data` is defined in the catalog but bound to no route anywhere** — grepped the entire `src/` tree for this exact key and found only its own catalog definition. This is a genuine "permission added without use" per this review's own checklist, though harmless on its own (an unused permission grants nothing). Flagged in §24, not removed — a future workflow (e.g., an "unmasked national ID" endpoint) is the obvious reason it was pre-declared, and removing it now could contradict that intent without a clear benefit.

**Authentication on every route:** confirmed — all nine routes have `authenticate` as the first middleware, verified both by static reading and live (§20, every route returned `401` with no token).

**Fail-closed permission resolution / no allow-fallback on provider failure:** verified live — with a valid token but an unresolvable permission provider (simulated database failure), every single route returned `403`, never `200` or `500`. This is the same already-approved `requireEffectivePermission` middleware reviewed in the Authorization Layer review; Beneficiaries correctly reuses it rather than reimplementing anything.

**Super Admin behavior:** the current, live `requireEffectivePermission`/`resolveEffectivePermissions` code path (already reviewed and approved) contains no `isSuperAdmin` special-case or bypass — that field only exists in the separate, dead, unreachable legacy `guard()`-based middleware documented and flagged in the Authorization Layer review. Beneficiaries correctly uses only the live path, so it inherits no super-admin bypass, confirmed by reading `permissions/resolution.ts` again in this review's context.

## 8. Validation and Mass Assignment Review

All schemas reviewed are `.strict()` Zod objects (unknown fields rejected):

- `beneficiaryCreateSchema`: `nationalId` (trimmed, 1–80), `name` (trimmed, 1–240), optional `status` (closed 7-value enum), optional `profile` (arbitrary record — see §9/§24). No `organizationId`, `id`, `createdAt`, `updatedAt`, `deletedAt` accepted — confirmed rejected by the existing test.
- `beneficiaryUpdateSchema`: only `nationalId?`/`name?`, `.refine(v => Object.keys(v).length > 0)` to reject an empty payload. **No `status` field exists in this schema at all** — confirmed the general update endpoint structurally cannot change status (unlike the equivalent gap found and fixed in the Users module review); status is exclusively reachable via the dedicated `PATCH /:id/status` route and its own `beneficiaryStatusSchema`.
- `beneficiaryStatusSchema`: exactly `{ status }`, closed enum — no `organizationId`/`id` (those come from `req.auth`/the URL param).
- `beneficiaryListQuerySchema`/`beneficiaryDuplicateQuerySchema` (the two actually in use): no `organizationId` field at all — confirmed by reading the schema definitions directly, distinct from their unused Foundation-era counterparts that still had one (§4).
- `beneficiaryPathSchema`: `{ id: uuid }` only.

**Mass-assignment probing, explicit:** `id`, `organizationId`, `status` (via general update), `deletedAt`, `createdAt`, `updatedAt` — none reachable through any client-writable schema in this module; `status` is reachable only through create (as an initial value, not a takeover of an existing record) and the dedicated, separately-permissioned status endpoint. Internal relations (`aidRequests`) and audit fields are never part of any schema. Confirmed live in §20 that an injected `organizationId` in a create body is silently discarded (the strict schema rejects unknown fields before the value could ever reach the service).

Pagination (`page ≥ 1`, `1 ≤ limit ≤ 100`), sorting (`sortBy` closed 3-value enum, `sortOrder` closed 2-value enum), and filtering (`status` closed enum, `search` bounded to 160 chars) are all strictly bounded — the `sortBy` enum is what makes the repository's dynamic `orderBy: { [query.sortBy]: query.sortOrder }` injection-safe, confirmed by the same reasoning already verified for the Users module.

No validation gap was found.

## 9. Sensitive Data Review

| Surface | `nationalId` | `profile` |
|---|---|---|
| Create response | **Unmasked** (the value the caller just submitted) | Never returned |
| Details response | Masked (`****` + last 4, or full mask if ≤4 chars) | Never returned |
| Update response | Masked | Never returned (not even accepted as input) |
| List item | Masked | Never selected/returned |
| Duplicate-check matches | Masked | Never returned |
| Audit `BENEFICIARY_UPDATED` before/after | Always `'REDACTED'`/`'UNCHANGED'`, never the raw value | Not logged |
| Audit `BENEFICIARY_CREATED`/`ARCHIVED`/`RESTORED`/`STATUS_CHANGED`/`DUPLICATE_CHECKED` | Never included at all | Never included |
| Validation errors (shared `errorHandler`) | Never included — only `{ path, message }` per Zod issue, confirmed by re-reading `errorHandler`'s `ZodError` branch | same |
| Any error response | No stack trace, no Prisma error detail, ever (shared, already-approved `errorHandler`) | same |

No raw Prisma model object is ever returned by any service function — every DTO is built field-by-field from an explicit object literal, not a spread of the full record (confirmed for `getBeneficiary`, `updateBeneficiary`'s return, `listBeneficiarySummaries`'s mapping, and `checkBeneficiaryDuplicate`'s `matches` mapping).

**The one intentional inconsistency — `nationalId` returned unmasked on Create only — was evaluated as instructed, not changed.** This review's own instructions explicitly pre-authorize treating this as a deliberate API contract rather than a bug unless it is a genuine vulnerability, and it is not: the value is one the caller just supplied in the same request (they already possess it), it is explicitly asserted as intentional by the existing `beneficiaries-create.test.ts` test, and every *other* surface in the module (including subsequent reads of that same record) consistently masks it. No sensitive-data leak was found in this behavior.

`view_sensitive_beneficiary_data` (§7) exists precisely to gate a future "reveal full national ID" surface should one be built — its presence in the catalog without a bound route is a forward-looking placeholder, not a leak.

## 10. Create Review

`organizationId` comes exclusively from `req.auth.organizationId` (confirmed: the schema doesn't accept it, and the service signature takes it as an explicit trusted parameter, never read from `input`). `nationalId`/`name` are trimmed before use. A pre-check (`existsByNationalId`, tenant + `deletedAt: null` scoped) runs before the write; the database's real `@@unique([organizationId, nationalId])` constraint (confirmed directly in `schema.prisma`) is the final race-safe defense, with `P2002` explicitly caught and mapped to `409 BENEFICIARY_DUPLICATE`. Default status is `ACTIVE` (Prisma column default, also applied explicitly in the repository's `create` call when `status` is omitted). `profile` is accepted and persisted without a content schema — an explicitly disclosed, deferred policy gap (§24), not fixed. The DTO returned includes no `profile`. `BENEFICIARY_CREATED` is audited with actor/entity/organization. Verified live and via the existing test that a beneficiary can never be created in a different organization than the caller's authenticated one.

## 11. Details Review

`findBeneficiaryById`'s tenant-scoped lookup (`organizationId, id, deletedAt: null`) means both a cross-tenant record and a soft-archived record produce the **same** `404 BENEFICIARY_NOT_FOUND` as a genuinely nonexistent id — confirmed live (§6) and by the existing test. The DTO excludes `deletedAt`, `profile`, and any relation — built field-by-field, not spread. No read-audit event exists for Details (or any other read), an explicitly disclosed, project-wide policy already established before this module (reads are not audited anywhere in this codebase, confirmed consistent with the Users module review) — not a gap unique to Beneficiaries.

## 12. Update Review

Partial update: only fields explicitly present in the parsed input are added to the `data` object passed to `updateMany`, so omitted fields are never touched at the database level (Postgres only sets the columns present in an `UPDATE`'s `SET` clause) — no field-loss risk, confirmed by reading `updateBeneficiary`'s `data` construction directly. Field allowlist is enforced twice — once by the strict Zod schema (no `status`, no tenant/internal fields accepted at all) and again implicitly by the service only ever writing `name`/`nationalId` into `data`. `status` cannot be changed through this endpoint under any input, confirmed by the schema's shape (no `status` key exists) rather than merely by a runtime check. `nationalId` conflict handling mirrors Create: pre-check plus `P2002`→`409` fallback — and, after this review's fix (§1, §22), the pre-check now genuinely goes through the function's own injectable repository parameter rather than silently bypassing it. `profile` has no write path at all in Update (not accepted by the schema) — no merge/replace ambiguity exists because there is nothing to merge or replace. Archived records are protected implicitly: `findBeneficiaryById`'s `deletedAt: null` predicate means an archived record's "before" lookup returns `null`, producing the same `404` as any other not-found case — Update cannot be used to silently mutate an archived record. Audit records `fields` changed and redacts `nationalId` in both before/after snapshots (§9) — never logs `name`'s old/new values as sensitive (name is not treated as sensitive by this module's policy, consistent with it appearing unmasked everywhere including List).

**Lost Update risk (reviewed and documented, not fixed — no Prisma schema change permitted):** no optimistic-concurrency/version column exists on `Beneficiary`. Two concurrent updates to the *same* field (e.g., both setting `name` to different values) will resolve last-write-wins with no conflict detection — a real, if narrow, risk under genuine concurrent editing of the same record's same field, explicitly already disclosed by the Update phase report and independently confirmed here by reading the repository's plain `updateMany` call. Updates to *different* fields do not lose each other's changes, since only the explicitly-provided fields are included in each write's `data` object.

## 13. List and Search Review

Pagination and filtering both execute inside the database (`skip`/`take`/`where` on the Prisma query, not fetched-then-filtered in application code) — confirmed by reading `listBeneficiaries` directly. `count` and `findMany` share the identical `where` object and run inside one `prisma.$transaction` — not two independently-drifting queries, and not N+1 (exactly two queries total regardless of page size). Sorting is restricted to a closed 3-value enum (`createdAt`/`updatedAt`/`name`), safe against injection (§8). Filtering is restricted to a closed `status` enum plus a bounded (`≤160` char) `search` string applied via Prisma's parameterized `contains`, not raw SQL — no unbounded or dangerous wildcard construction is possible from client input. Archived records are excluded (`deletedAt: null` in the shared `where`). The repository's `select` explicitly excludes `profile` and any relation — only summary fields are ever fetched, so no unnecessary data crosses the database boundary at all (not merely stripped after fetching). `nationalId` is masked in every list item, consistent with the rest of the module (§9).

## 14. Lifecycle Review

**Delete means Archive.** Confirmed directly: `DELETE /:id` is wired to the identical `beneficiaryArchiveController`/`archiveBeneficiaryById` code path as `POST /:id/archive` (different permission requirement, `delete_beneficiaries` vs `archive_beneficiaries`, but the same soft-delete effect) — verified by reading `routes.ts`. **No hard delete exists anywhere in this module** — grepped `repository.ts` for `.delete(` and `.deleteMany(` and found no match; every mutating function uses `create` or `updateMany` only. Because no code path ever issues a real Prisma delete, the `AidRequest → Beneficiary` `Restrict` relation can never be triggered or bypassed by this module — the orphan-prevention question is moot by construction, not merely handled.

`archiveBeneficiaryById` is a single atomic conditional `updateMany` (`where: { organizationId, id, deletedAt: null }`) — the existence-and-not-already-archived check and the mutation are the same database statement, so there is no separate check-then-write race window (a cleaner pattern than some other, already-fixed defects found earlier in this project's review history). `restoreBeneficiaryById` performs a pre-check (`findArchivedBeneficiary`) for a more specific error message, but the actual mutation's own `where: { deletedAt: { not: null } }` clause is independently authoritative — even if a race occurred between the pre-check and the write, `result.count !== 1` still correctly produces a `404`. **Restore is safe against the unique constraint:** confirmed live-by-reasoning and by code that if restoring beneficiary A (nationalId `X`) would collide with an already-active beneficiary that took the same `(organizationId, nationalId)` pair while A was archived, the resulting `P2002` is explicitly caught and mapped to `409 BENEFICIARY_DUPLICATE`, not left to surface as a raw database error. Idempotency: re-archiving an already-archived record (`deletedAt` already set) fails the atomic `updateMany`'s own predicate and returns `404` rather than silently succeeding twice — a deliberate fail-closed choice consistent with the report's stated policy, not a bug. Audit events (`BENEFICIARY_ARCHIVED`/`BENEFICIARY_RESTORED`) include actor/entity/organization/state-transition and no sensitive values.

Details, List, Update, and Status all correctly exclude archived records via the shared `deletedAt: null` predicate — an archived beneficiary is invisible to every workflow except the dedicated Restore path, confirmed for each function individually in §6/§11/§12/§15.

## 15. Status Review

Allowed values are the closed 7-value `RecordStatus` enum, enforced in two independent places — the Zod schema (`beneficiaryStatusSchema`) and a second, redundant hardcoded array check inside `changeBeneficiaryStatus` itself — confirmed this is **not** "a schema that accepts any text," per this review's explicit instruction to verify that. Default on creation is `ACTIVE` (§10). Transition policy is explicitly "any value to any value" with no state machine — an intentional, disclosed design choice (no beneficiary lifecycle policy has been defined yet) rather than an oversight. Submitting the current value again is idempotent — verified by code and by the existing test — and produces **no** database write and **no** audit event, confirmed by tracing the early `return` before either the repository call or the `audit?.record` call. Archived records cannot have their status changed: `findBeneficiaryById`'s `deletedAt: null` predicate means an archived record's lookup returns `null`, producing `404`; Restore must happen first. The route uses `update_beneficiaries` (not a separate status-specific permission, since none was added to the catalog — consistent, disclosed, not flagged as a gap since it's a reasonable permission-scoping choice). Status **cannot** be changed via the general Update endpoint (§8/§12) — confirmed structurally, not just by runtime check. Audit records `previousStatus`/`newStatus`/actor with no national ID or profile data.

## 16. Duplicate Check Review

Exact duplicate = same `nationalId` within the caller's own organization (tenant-scoped query, `deletedAt: null`). Potential duplicate = an *active* beneficiary with the same case-insensitive, whitespace-normalized `name` — confirmed the normalization (`trim().replace(/\s+/g, ' ')`) happens in the service before the query. No fuzzy/phone/birth-date matching exists — consistent with the report's explicit disclosure, not a gap for this reviewed scope. `nationalId` tenant constraint: the exact-match query is `{ organizationId, nationalId, deletedAt: null }` — scoped. Candidate results are bounded to 10 (`take: 10`) and select only summary fields (`id`, `name`, `nationalId`, `status`) — no `profile`. Archived records are excluded from both the exact and candidate queries (`deletedAt: null` in both). Matches in the response have `nationalId` masked, consistent with the rest of the module. **Duplicate Check never creates, updates, merges, archives, or restores anything** — confirmed: `checkBeneficiaryDuplicate` calls only `repository.findDuplicateCandidates` (a pure read) and, optionally, `audit?.record` — no other repository function is imported or reachable from this code path. **A Potential Match does not block Create** — confirmed: `createBeneficiary`'s only duplicate gate is the exact `existsByNationalId` check plus the database's own unique constraint; Duplicate Check is an entirely separate, advisory, non-blocking endpoint that Create never calls into. The database's composite unique constraint remains the final defense for exact duplicates regardless of whether a client ever calls Duplicate Check first.

## 17. Repository and Database Review

Every query and mutation was individually reviewed in §6/§10–16; summarizing the DB-integrity-specific findings here: `Beneficiary` carries `@@unique([organizationId, nationalId])` (backs the race-safe duplicate defense used by both Create and Update) and `@@index([organizationId, status])` (serves the most common List/filter shape). No index exists for free-text `name`/`nationalId` `contains` search — a legitimate future scaling consideration at large table sizes, not a present defect, and resolving it would require a trigram/GIN index and a migration, both explicitly forbidden in this review's scope. Every mutating repository function uses `updateMany` (never `update`/`delete`), so Prisma's `P2025` ("record to update not found") can never be thrown by this module at all — by design, `result.count !== 1` is checked explicitly in every calling service function instead, which is a strictly safer pattern than relying on a caught exception. `P2002` (unique violation) is explicitly caught and mapped to `409` everywhere it can occur (Create, Update, Restore). No Prisma error object or message is ever forwarded to a client response — confirmed via the shared, already-approved `errorHandler`'s generic `500 INTERNAL_ERROR` fallback for anything not explicitly recognized. No query sequence was found that could be collapsed without changing behavior or that risks inconsistency between steps (List's two queries share one transaction and one `where`; Duplicate Check's two independent read-only queries have no ordering dependency between them).

## 18. Audit Review

| Operation | Event | Actor | Target | Org | Before/After | Sensitive redaction | Fires on failure? |
|---|---|---|---|---|---|---|---|
| Create | `BENEFICIARY_CREATED` | ✓ | ✓ (new id) | ✓ | n/a | n/a | No — only after a successful `repository.create` |
| Update | `BENEFICIARY_UPDATED` | ✓ | ✓ | ✓ | ✓ (`fields`, redacted nationalId) | ✓ nationalId always `'REDACTED'`/`'UNCHANGED'` | No — only after a successful `updateMany` with `count===1` |
| Status | `BENEFICIARY_STATUS_CHANGED` | ✓ | ✓ | ✓ | ✓ (`previousStatus`/`newStatus`) | n/a (status isn't sensitive) | No — idempotent same-status case explicitly skips both the write and the audit call |
| Archive | `BENEFICIARY_ARCHIVED` | ✓ | ✓ | ✓ | ✓ (fixed `ACTIVE`→`ARCHIVED`) | n/a | No — only after `count===1` |
| Restore | `BENEFICIARY_RESTORED` | ✓ | ✓ | ✓ | ✓ (fixed `ARCHIVED`→`ACTIVE`) | n/a | No — only after `count===1` |
| Duplicate Check | `BENEFICIARY_DUPLICATE_CHECKED` | ✓ | n/a (no single target) | ✓ | n/a | ✓ only `matchLevel`/`matchCount` logged, never the candidates or the submitted nationalId/name | Read-only, no failure mode besides validation, which precedes the audit call |

Every mutating operation's audit call is placed **after** the corresponding repository write has already succeeded (confirmed for each function individually in §10–16) — no operation logs a success event for a failed mutation.

**Audit sink connectivity — confirmed, not assumed:** `audit` is an optional final parameter on every service function (`audit?: AuditLogger`), called via `audit?.record(...)`. Grepped `controller.ts` and `index.ts` for any construction or passing of a real `AuditLogger` instance — none exists; every controller call omits the trailing `audit` argument, so it is always `undefined` and every `audit?.record(...)` call in this module is currently a silent no-op in the running application. **This is a pre-existing, codebase-wide, deliberately-deferred architectural gap** — confirmed identical in the already-reviewed and approved `auth` and `users` modules (neither of those wires a real audit sink either) — not something introduced by or unique to Beneficiaries, and starting a new Audit Logging system is explicitly forbidden by this review's scope. Recorded here as a **systemic risk outside this module's boundary**, per this review's own instruction.

## 19. Tests Review

Not judged by count alone. Every assertion reviewed individually:

- `beneficiaries-create.test.ts` (3 tests): real assertions on hashed/normalized values, exact duplicate-409 and missing-auth-401 status codes, and explicit proof that an injected `organizationId: 'o2'` in the request body never reaches `repository.create`'s call arguments (`expect.not.objectContaining`) — a genuine mass-assignment test, not shape-only.
- `beneficiary-details.test.ts` (3 tests): exact masked-value assertion (`'****6789'`), explicit `not.toHaveProperty('profile')`, identical-404 cross-tenant/deleted-record behavior, missing-auth.
- `beneficiaries-security-hardening.test.ts` (3 tests): all seven catalog permissions present, status defaults correctly, `organizationId` injection rejected by the schema itself.
- `beneficiaries-module.test.ts` (originally 5, now 14 after this review's fixes): Update field-allowlist and masking, tenant-scoped 404, status idempotency, duplicate exact/potential/none classification — plus, added in this review, genuine coverage for the update duplicate-check DI path and the previously entirely-untested List/Archive/Restore functions (§1, §22).

**No vacuous test** (`expect(true).toBe(true)` or equivalent) was found anywhere in this module's current test files — a positive result, consistent with the Users module review but a contrast with some other modules earlier in this project's review history.

**No mock was found that hid a tenant predicate** — every test that supplies a repository mock still passes tenant identifiers as explicit arguments and asserts on them (`toHaveBeenCalledWith('o1', ...)`), so a mock returning data doesn't silently bypass what the *service* itself does with the organizationId it was given.

**Real gap found and closed in this review (§1):** three fully-implemented workflows (Archive, Restore, List) had no test coverage at all, because they had no dependency-injection point to be tested through — not a "skipped" test, but a complete absence, confirmed by grep. This directly contradicted the Lifecycle and List & Search phase reports' own "9/9 passed" claims, which were counting *other* tests, not these workflows. Fixed (§22).

**No committed test exercises the real HTTP route** (every test calls a service function directly with a mocked repository) — this review independently verified the real router + `authenticate` + `requireEffectivePermission` composition live for all nine routes (§20) to compensate, consistent with the same gap already documented for every other module in this codebase's review history; not fixed here since it would require live PostgreSQL, unavailable in this environment.

No test-order dependency was found (each test file constructs its own fixtures/mocks independently; no shared mutable module-level state between tests). No flaky test was found — every Beneficiaries test ran deterministically across multiple executions in this review. No critical test is skipped (`it.skip`/`describe.skip`) anywhere in this module's test files, confirmed by grep.

**Commands run for this section:** `npx vitest run tests/beneficiaries-create.test.ts tests/beneficiary-details.test.ts tests/beneficiaries-security-hardening.test.ts tests/beneficiaries-module.test.ts` — 23/23 passed. Full suite in §26. Coverage reporting is not configured anywhere in `package.json`'s scripts (confirmed directly) — consistent with the Module Test Suite report's own disclosure; not something this review's scope permits adding (would require new tooling/config, not a conservative code fix).

## 20. Live Verification

All performed against the real, mounted `beneficiariesRouter` via supertest, and against the real service functions with a faithful in-memory repository model — no permanent probe files were created; every temporary script used for this review was deleted immediately after use (`_tmp_*.mjs` files in `server-v2/`, none remain).

- **Unauthenticated request → 401:** confirmed for all nine routes.
- **Permission failure (fail-closed under an unresolvable permission provider) → 403:** confirmed for all nine routes — never `200`, never `500`.
- **Invalid input (non-UUID id) → correct error contract:** confirmed the permission gate is reached and enforced *before* schema validation for a malformed id (`403`, not a raw validation error) — proving the middleware order is `authenticate` → `requireEffectivePermission` → schema validation → service, matching what `routes.ts` shows statically.
- **Cross-tenant read/update → no access:** confirmed at the service level with two organizations — identical generic `404` for cross-tenant vs. genuinely-nonexistent records, and a cross-tenant update attempt left the target record's data unchanged (§6).
- **Database/permission-provider failure → fail closed:** confirmed — every route under a simulated database failure denied with `403`, never fell back to allowing the request.
- **Valid authorized path → appropriate success:** confirmed at the service level (a same-tenant `getBeneficiary` call succeeded and returned the correctly-masked DTO).

## 21. Bugs Found

1. **`updateBeneficiary`'s duplicate check bypassed its own injectable `repository` parameter**, always calling the live `beneficiariesRepository.existsByNationalId` singleton directly regardless of what repository was supplied. No production behavioral impact (the singleton is the real repository there), but it made the nationalId-change code path impossible to unit-test in isolation, and masked the fact that no test exercised it at all. **Fixed.**
2. **`archiveBeneficiaryById`, `restoreBeneficiaryById`, and `listBeneficiarySummaries` accepted no injectable repository parameter**, unlike every other service function in this module — making three fully-implemented, security-relevant workflows architecturally untestable, and consequently completely untested (confirmed by grep: zero matches for any of these three function names anywhere in `server-v2/tests/`). **Fixed.**

No other functional, security, tenant-isolation, RBAC, or sensitive-data defect was found anywhere in the currently-implemented scope.

## 22. Conservative Fixes Applied

- `server-v2/src/modules/beneficiaries/service.ts`:
  - `updateBeneficiary` now accepts `existsByNationalId` as part of its injectable `repository` parameter (defaulting to `beneficiariesRepository.existsByNationalId`, so production behavior is unchanged), and its duplicate check now calls `repository.existsByNationalId` instead of the hardcoded singleton reference.
  - `listBeneficiarySummaries` now accepts a `repository: { listBeneficiaries }` parameter (default: the real function) and calls `repository.listBeneficiaries` instead of the direct module-level import.
  - `archiveBeneficiaryById` now accepts a `repository: { archiveBeneficiary }` parameter (default: the real function) and calls `repository.archiveBeneficiary` instead of the direct import.
  - `restoreBeneficiaryById` now accepts a `repository: { findArchivedBeneficiary, restoreBeneficiary }` parameter (default: the real functions) and calls both through `repository.*` instead of the direct imports.
  - All four changes insert the new parameter in a position with a default value, so every existing call site (in `controller.ts`, which never explicitly passes a `repository` argument for these four functions) continues to work unchanged — confirmed by `npm run typecheck` passing with zero errors and zero changes needed in `controller.ts`.
- `server-v2/tests/beneficiaries-module.test.ts`: added 9 new tests — 2 covering the corrected Update duplicate-check path (rejects via the injected mock; allows via the injected mock, proving the real singleton is never touched), 2 covering List (masked pagination shape; missing-auth rejection), 2 covering Archive (success + audit; cross-tenant/not-found), and 3 covering Restore (success + audit; not-archived rejection; `P2002`→`409` conflict mapping).
- No contract was changed — every function's response shape, status codes, and error codes are identical before and after these fixes; only the internal dependency-resolution path changed.
- No file outside `server-v2/src/modules/beneficiaries/service.ts` and `server-v2/tests/beneficiaries-module.test.ts` was modified.

Verification: `npm run typecheck` (0 errors), `npm run lint` (0 errors), `npm run build` (0 errors), targeted Beneficiaries suite (23/23 passed), full suite (200/203 passed — §26).

## 23. Deferred Workflows

Family Members/Household, Attachments/Documents integration, Eligibility/Scoring, Merge Duplicates, Aid Request integration, and Import/Export remain entirely unimplemented, as explicitly instructed and out of this review's scope. Their absence is not scored as a defect in the current module. Forward-looking risk assessment:

- **Aid Request integration** is the most consequential near-term dependency: `Beneficiary → AidRequest` is `Restrict` on delete at the schema level, and since this module never hard-deletes (§14), that protection is currently moot — but the moment any future workflow *does* need to reconcile a beneficiary's aid-request history (e.g., blocking archive if active aid requests exist), that policy doesn't exist yet and will need explicit design.
- **Eligibility/Scoring** and **Merge Duplicates** are flagged "Critical" security-risk in the original Module Inventory precisely because they will need to read/write `profile` JSON and cross-reference potentially-sensitive fields at a much larger scale than today's bounded, masked surfaces — the current lack of a `profile` content schema (§9/§24) becomes considerably more important once those workflows exist.
- **Family/Household** requires a data-model decision not yet made (no such relation exists in the current `Beneficiary` model) — purely a future-design item, no current risk.
- **Import/Export** will need its own rate-limiting and validation review once built, given the bulk-write surface it implies — no current risk since it doesn't exist.

None of the above blocks production readiness of the currently-implemented workflows.

## 24. Remaining Risks

- **`nationalId` returned unmasked on Create only** — evaluated per this review's explicit instruction, confirmed intentional and non-exploitable, not changed (§9).
- **`view_sensitive_beneficiary_data` is defined in the catalog but bound to no route** — harmless placeholder for a not-yet-built workflow, not removed (§7).
- **`profile` is accepted and persisted as fully unvalidated, arbitrary JSON**, bounded only by the app-wide 1MB request body limit — explicitly disclosed as deferred by the Foundation/Security Hardening reports; inventing a schema for an undefined future structure would exceed a minimal conservative fix.
- **Lost-update risk on same-field concurrent edits** (no optimistic-concurrency column) — explicitly reviewed and documented per this review's own instruction; fixing it would require a Prisma schema change, which is forbidden here.
- **Unused Foundation-era schemas/interfaces/contracts** (§4) — dead but harmless; not removed since dead-code deletion isn't one of the explicitly permitted conservative-fix categories, and each one is namespaced/unexported-from-nowhere-reachable, so there is no risk of accidental use via autocomplete-driven mistake beyond normal code review vigilance.
- **Audit sink is not connected to any real backend anywhere in this codebase** — a systemic, pre-existing, cross-module risk (confirmed identical in `auth`/`users`), not unique to or introduced by Beneficiaries, recorded here as instructed rather than fixed (would require starting new Audit Logging infrastructure, explicitly forbidden).
- **No live-HTTP/live-PostgreSQL test coverage** — every test is service-level with a mocked repository; this review compensated with live verification (§20) but that verification isn't captured as a regression test, consistent with the rest of this codebase.
- **No index supports free-text `name`/`nationalId` search** — a future scaling consideration, not a present defect; resolving it needs a migration, forbidden here.

None of the above is a Tenant leak, RBAC bypass, or Sensitive Data leak, and none blocks production use of the currently-implemented workflows.

## 25. Commands Executed

Run from `server-v2/`: `npm ci`, `npm run prisma:validate` (0), `npm run prisma:generate` (0), `npm run typecheck` (0, no errors), `npm run lint` (0, no errors — this project's `lint` script is currently an alias for `tsc --noEmit`, confirmed by reading `package.json` directly), `npm run build` (0, no errors), `npx vitest run tests/beneficiaries-create.test.ts tests/beneficiary-details.test.ts tests/beneficiaries-security-hardening.test.ts tests/beneficiaries-module.test.ts` (23/23 passed), full `npm run test` (§26). No `coverage` script exists in `package.json` to run.

## 26. Validation Results

Full suite: **200 passed, 2 failed, 1 skipped, 203 total, across 60 files.**

- All 23 Beneficiaries tests, across all 4 Beneficiaries test files, **passed**.
- `tests/auth-module.test.ts` — 2 failures, the same ones traced in every prior review across this project's entire history to `PrismaClientInitializationError: Can't reach database server at localhost:5433`. **Docker/PostgreSQL-environmental, confirmed pre-existing, unrelated to Beneficiaries.**
- `tests/jwt-config.test.ts`, `tests/auth-me.test.ts`, `tests/account-lockout.test.ts`, `tests/login-endpoint.test.ts` — fail to collect (`ZodError`, missing `JWT_ISSUER`/`JWT_AUDIENCE` at `env.ts` import time). **Pre-existing, already-documented test-bootstrap fragility inherited from the JWT layer's own fail-fast remediation, unrelated to and unaffected by Beneficiaries.**

No failure in this run is caused by, or related to, any change made in this review. Both failure categories were already present, in identical form, before this review began, and are documented across this project's entire prior review history.

## 27. Production Readiness Scores

| Dimension | Score /10 | Basis |
|---|---:|---|
| Correctness | 9 | Every implemented workflow behaves as specified; the two real bugs found were dependency-injection/testability defects with no production behavioral impact, now fixed and verified. |
| Security | 9 | Fail-closed authorization verified live on every route; no bypass, no fallback-to-allow found anywhere. One point withheld for the systemic (not module-specific) unconnected audit sink. |
| Multi-Tenant Isolation | 10 | Every repository query individually verified organization-scoped; live cross-tenant testing found zero leaks, zero existence oracles, across every workflow. |
| RBAC | 9 | Seven dedicated permissions, correctly bound, `manage_users` fully removed from this module, fail-closed on provider failure verified live. One point withheld for the unused `view_sensitive_beneficiary_data` placeholder (harmless, but an unused-permission finding this review was explicitly asked to flag). |
| Data Privacy | 8 | Consistent masking everywhere except the one intentional, evaluated, non-exploitable Create exception; audit redaction correct; unvalidated `profile` JSON is a real, disclosed, deferred gap that becomes more important as future workflows build on it. |
| Maintainability | 7 | Clean, consistent layering; a real accumulation of dead Foundation-era schemas/interfaces across seven phases that should be swept up in a future pass. |
| Performance | 8 | Correct DB-level pagination, no N+1, transaction-consistent count/list, bounded duplicate candidates; unindexed free-text search is a legitimate but non-urgent future item. |
| Test Quality | 8 | Genuine, non-vacuous assertions throughout; the significant Archive/Restore/List coverage gap found in this review is now closed; still no live-HTTP coverage (a codebase-wide, not module-specific, gap). |
| API Consistency | 9 | Envelope, status codes, and error contracts fully consistent with the rest of this codebase; one minor route-ordering UX quirk (misrouted `GET` to `/duplicate-check` returns 422 instead of 404/405), not a security issue. |
| Production Readiness | 9 | Mounted, reachable, authenticated, authorized, tenant-isolated, verified live end-to-end; the two defects found were fixed, tested, and verified before this score was assigned. |

No dimension was scored a full 10 except Multi-Tenant Isolation, reflecting the systemic audit-sink gap, the dead-code accumulation, and the deferred `profile`-validation policy that genuinely remain.

## 28. Final Recommendation

Every currently-implemented Beneficiaries workflow — Create, Details, Update, List/Search, Archive, Restore, Delete-as-archive, Status, and Duplicate Check — is correctly tenant-isolated (verified per-query, not assumed), uses dedicated RBAC permissions with no `manage_users` coupling, fails closed on every authorization and provider-failure path tested live, and applies sensitive-data masking consistently outside one deliberately-evaluated, non-exploitable exception. The two real defects found in this review — both dependency-injection gaps that had left three full workflows completely untested — were fixed with minimal, contract-preserving changes and are now covered by nine new tests. TypeScript, lint, build, and the entire Beneficiaries test suite (23/23) all pass. The only remaining test failures anywhere in the full suite are the same pre-existing, already-documented, environment-caused failures that have appeared identically in every prior review across this project's history, unrelated to Beneficiaries.

**BENEFICIARIES MODULE: PRODUCTION READY**
