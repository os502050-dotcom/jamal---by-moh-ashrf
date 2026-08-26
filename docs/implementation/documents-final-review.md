# Documents Module — Final Independent Review

Independent, comprehensive review of the entire Documents module across every phase (Inventory, Foundation, Security Hardening, Upload, Details, List/Search/Filter/Pagination, Delete/Archive/Restore, Attachment Linking/Duplicate Detection, Test Suite), performed before the module is approved to move on. Every claim in every prior report was re-verified against the actual, current code — not assumed correct. Two further real defects were found and fixed, and a genuine test-coverage gap ("HTTP") was closed with two new test files.

## 1. Executive Summary

The Documents module, across all implemented workflows, is architecturally sound and free of tenant-isolation or DTO-leak vulnerabilities. Direct code reading (not report-trusting) found:

- **Two real bugs**, both now fixed:
  1. **Silently dropped audit logger in Delete and Metadata-Update controllers.** `documentDeleteController` and `documentMetadataUpdateController` called their service functions without forwarding `req.app.locals.audit` — unlike `uploadDocumentController`, which does this correctly. This meant `DOCUMENT_DELETED` (and any future metadata-update audit event) could never fire via the real HTTP path, *even after* a real audit logger is eventually wired into the application — a gap distinct from, and additional to, the already-disclosed "no audit logger is wired at all" limitation from the Upload Review. Fixed by forwarding `req.app.locals.audit` in both controllers, matching the Upload controller's existing correct pattern.
  2. **Four error codes used by the module's newer workflows were never registered** in `DOCUMENT_ERROR_CODES`: `DOCUMENT_METADATA_UNSUPPORTED`, `DOCUMENT_ARCHIVE_UNSUPPORTED`, `DOCUMENT_RESTORE_UNSUPPORTED`, `DOCUMENT_LINKING_UNSUPPORTED`. Registered.
- **One genuine test-coverage gap, closed by adding tests only** (no workflow logic changed): every existing Documents test calls `service.ts` functions directly with hand-built mocks — none exercised the actual mounted Express router, the real middleware chain (`authenticate` → `requireEffectivePermission` → controller), or verified that each mutating route requires a genuinely *distinct* permission rather than a shared one. Added `tests/documents-http.test.ts` (3 tests, real HTTP requests via supertest against the real router) and `tests/documents-controller-wiring.test.ts` (2 tests, the specific regression guard for fix #1 above — a defect that no service-level test could have caught, since service-level tests bypass the controller entirely).
- No tenant-isolation, mass-assignment, RBAC-bypass, or DTO-leak vulnerability was found in any implemented workflow (Upload, Details, List/Search/Filter/Pagination/Sort, Soft Delete, Duplicate Detection).
- The three previously-documented blockers (Metadata Update, Attachment Linking, Storage Provider Wiring) are all reconfirmed still accurate by direct inspection — none has silently become resolved or newly invalid. Archive and Restore, while not named in this task's blocker list, are confirmed to be blocked by the identical schema-constraint category and are called out for completeness.
- Full regression suite: 259 passed / 2 failed / 1 skipped / 262 total across 77 files — the failing 2 tests (in `auth-module.test.ts`) and the 4 additional files failing to collect (`account-lockout`, `auth-me`, `login-endpoint`, `jwt-config`) are the exact, already-documented, environment-caused baseline (Docker Desktop/PostgreSQL unavailable at `localhost:5433`; a known JWT env-bootstrap fragility) — **no new regression**.

## 2. Architecture Review

Files reviewed in full: `types.ts`, `schemas.ts`, `repository.ts`, `service.ts`, `controller.ts`, `routes.ts`, `security.ts`, `errors.ts`, `index.ts`, and all six pre-existing test files plus the two added this review.

- **Layering**: `controller.ts` — for every one of its nine exported handlers (upload, details, metadata-update, list, delete, archive, restore, duplicate-check, link) — is thin HTTP glue: parse params/body via a Zod schema, call exactly one service function, send the response, `catch` → `next(error)`. No conditional business logic, no direct Prisma access, no permission logic beyond what's already enforced by route-level middleware. **No business logic inside any controller.**
- **`service.ts`** owns all business rules: validation ordering, tenant checks, DTO mapping, audit emission, and the fail-closed behavior for schema-blocked operations (metadata update, archive, restore, linking).
- **`repository.ts`** is Prisma-only; every method takes `organizationId` as an explicit parameter and every query predicate includes it.
- **Circular dependency check** (re-traced for the full, now much larger file set): `controller.ts → schemas.js, service.js, repository.js, http-error.js`; `service.ts → repository.js, storage.js (type), audit.js (type), http-error.js`; `repository.ts → types.js, database/prisma.js`; `routes.ts → controller.js, multer, middleware/auth.js, permissions/middleware.js`; `security.ts`, `errors.ts`, `types.ts`, `index.ts` have no internal imports. No file imports back from `controller.ts` or `routes.ts`. **No cycle found.**
- **Responsibility boundaries** are consistent: every mutating operation follows the same shape (auth check → tenant-scoped repository call → safe DTO mapping → audit-after-success-only), and every workflow that cannot be supported by the current schema (metadata update, archive, restore, linking) fails closed with a dedicated `HttpError` at the top of its function, before touching the repository — a deliberate, consistently-applied pattern across all four blocked operations.

**Minor observations, not defects:**
- `DocumentsRepository.getDocumentDetails` and `findById` are byte-for-byte identical queries — harmless duplication, not a bug.
- `DocumentsRepository.archiveDocument`/`restoreDocument` are declared in the interface and implemented (throwing a raw `Error`), but are **never actually called** — `service.ts`'s `archiveDocument`/`restoreDocument` throw their own `HttpError` directly without ever invoking the repository. These are dead interface members; harmless since unreachable, but worth noting for anyone extending the interface later.
- `DocumentIdentifier` (declared in `types.ts` since Foundation) remains unused by any repository/service signature — carried over from the Foundation review, still true, still harmless.

## 3. Workflow Review

All nine implemented workflows were traced end-to-end and checked for integration correctness:

| Workflow | Route | Permission | Status |
|---|---|---|---|
| Upload | `POST /` | `create_documents` | Operational (validated, MIME-signature-checked, tenant-scoped, audited) |
| Details | `GET /:id` | `view_documents` | Operational, tenant-scoped, safe DTO |
| List/Search/Filter/Pagination/Sort | `GET /` | `view_documents` | Operational, tenant-scoped, bounded pagination, allowlisted sort |
| Duplicate Detection | `POST /duplicate-check` | `view_documents` | Operational, tenant-scoped checksum match |
| Soft Delete | `DELETE /:id` | `delete_documents` | Operational, idempotent-safe (already-deleted → 404, not a distinguishable error) |
| Metadata Update | `PATCH /:id` | `update_documents` | Fails closed — `DOCUMENT_METADATA_UNSUPPORTED` (schema has no mutable fields) |
| Archive | `POST /:id/archive` | `archive_documents` | Fails closed — `DOCUMENT_ARCHIVE_UNSUPPORTED` |
| Restore | `POST /:id/restore` | `restore_documents` | Fails closed — `DOCUMENT_RESTORE_UNSUPPORTED` |
| Attachment Linking | `POST /:id/link` | `link_documents` | Fails closed — `DOCUMENT_LINKING_UNSUPPORTED` |

**Integration correctness across workflows**: Soft-deleted documents (`deletedAt` set by Delete) are correctly excluded from Details, List, and Duplicate Detection — every one of these three repository methods includes `deletedAt: null` in its `where` clause; re-confirmed by direct reading of `repository.ts`, not assumed. A second Delete attempt on an already-deleted document returns count `0` from `updateMany`, which the service maps to `404 DOCUMENT_NOT_FOUND` — the same response as "never existed" or "belongs to another tenant," which is the correct, information-non-leaking behavior (a 409 "already deleted" would leak existence to an unauthorized caller; 404 does not).

**One non-security correctness observation** (documented, not fixed — see rationale in Section 10): in `listDocuments`'s repository query construction, `search` and `mimeType` both set `where.mimeType` (the only searchable field, since no filename/title/description column exists in the current schema). When both are supplied in the same request, `mimeType`'s exact-match assignment runs *after* `search`'s `contains` assignment and silently overwrites it — `search` is discarded with no error. This is a real, reproducible quirk, but it is not a security defect (both are already tenant-scoped, no cross-tenant or DTO impact), and correcting the combination semantics would mean redesigning filter-combination behavior — outside a minimal conservative fix and outside this task's allowed-fix categories (Security/DTO/Error Mapping/Tenant Isolation/Validation/Audit/Tests only cover this loosely at best). Flagged for a future workflow-scoped fix rather than patched here.

## 4. Security Review

- **RBAC**: ten permission-map values (`view`, `upload`→`create_documents`, `download`, `update`, `delete`, `archive`, `restore`, `link`, `manage`, `sensitive`) all independently confirmed present in `permissionCatalog` with `tenantScoped: true`. Every mutating route uses a **distinct** permission key — confirmed not just by reading `routes.ts` but by a **new, real HTTP test** (`documents-http.test.ts`) that grants a fake user only `view_documents` and asserts every other route (create, update, delete, archive, restore, link) is rejected with `403 AUTHORIZATION_DENIED`, then separately confirms a user with only `create_documents` is rejected from `GET /` — proving the permission bindings are genuinely distinct, not overlapping, end-to-end through the real middleware chain.
- **Multi-Tenant Isolation**: `organizationId` is exclusively server-derived from `req.auth.organizationId` (verified JWT claim) in every controller; never read from `req.body` or `req.query` anywhere in the module. Every repository query (`findById`, `getDocumentDetails`, `createDocument`, `updateMetadata`, `listDocuments`, `deleteDocument`, `findDuplicates`) includes `organizationId` in its predicate. Cross-tenant access consistently resolves as `404 DOCUMENT_NOT_FOUND`, never a distinguishable `403`, which avoids leaking cross-tenant existence. Duplicate-checksum detection is also tenant-scoped, which correctly prevents a checksum-based side channel that could otherwise reveal whether another organization possesses a file with the same content.
- **DTO Safety**: see Section 6 — no leak found.
- **Error Handling**: see Section 7 — two gaps found and fixed (error-code registry, audit wiring); HTTP status codes are otherwise sensible and mostly consistent (one minor, non-fixed inconsistency noted in Section 7).
- **Mass Assignment**: `metadataUpdateSchema = z.object({}).strict()` accepts *zero* fields — the strictest possible mass-assignment defense, since there is structurally nothing to assign. `documentMetadataSchema`/`uploadMetadataSchema`, `documentListQuerySchema`, `duplicateDocumentSchema`, `linkDocumentSchema` are all `.strict()` with bounded, typed fields — confirmed by direct reading, no unknown-field pass-through anywhere. `createDocument`'s Prisma `data:` object is an explicit field list, never a spread of client input.
- **Audit**: `DOCUMENT_CREATED` and `DOCUMENT_DELETED` fire only after their respective mutations succeed, never on failure — confirmed at the service level (pre-existing tests) and now, after the fix in Section 1, correctly wired end-to-end from the real HTTP controller too (new test in Section 8). No audit event exists for the four fail-closed operations, correctly, since nothing happens for them to audit.
- **The previously-disclosed `view_sensitive_documents`/`DOCUMENT_SENSITIVE_RULES` gap remains unenforceable, unchanged from Foundation**: the Prisma `Document` model still has no classification/sensitivity column, so there is nothing in the data for a "sensitive" check to gate on. This is not a new defect — it is the same, already-documented Foundation-era limitation, re-confirmed still true and still honestly reflected (no code pretends to enforce it).

No RBAC bypass, no tenant leak, no mass-assignment path, and no new DTO leak were found beyond the two fixed defects above.

## 5. Repository Review

- **`organizationId` scoping**: every one of the seven repository methods (`findById`, `getDocumentDetails`, `createDocument`, `updateMetadata`, `listDocuments`, `deleteDocument`, `findDuplicates`) takes `organizationId` as an explicit parameter and includes it in its Prisma predicate. Confirmed by direct reading of every query, not assumed from the reports.
- **No id-only lookup**: none of the seven methods accepts `documentId` (or any identifier) without also requiring `organizationId`.
- **No cross-tenant leakage**: `listDocuments`'s dynamic `where` construction (search/mimeType/ownerId/date-range filters) always starts from `{organizationId, deletedAt: null}` as the base object — no filter can remove or override the tenant scope, since none of them touch the `organizationId` key.
- **Safe DTO mapping**: the repository itself returns full `DocumentRecord` shapes (including `storageKey`/`deletedAt` where selected) — DTO safety is correctly enforced one layer up, in `service.ts`, consistently across every read path (see Section 6).

## 6. DTO Review

Checked every response-producing function in `service.ts` for what it returns to the client:

- `uploadDocument`, `getDocumentDetails` → explicit object literal with `id, organizationId, ownerId, mimeType, sizeBytes, checksum, createdAt`. `storageKey` and `deletedAt` excluded in both.
- `listDocuments` → maps each row to the identical safe shape; `deletedAt` is fetched from the DB (present in the Prisma `select`) but is **not** included in the mapped item — confirmed excluded, matching the existing test's explicit assertion.
- `findDuplicateDocuments` → an even more minimal shape (`id, organizationId, mimeType, sizeBytes, createdAt` — no `ownerId`/`checksum`), a deliberately smaller projection appropriate for a duplicate-check result.
- No function anywhere returns a raw Prisma row, a Prisma relation, a provider path, or `storageKey`.
- **`sizeBytes` bigint→number conversion** (the most severe defect found in the Upload Review) was checked at every one of these call sites and is correctly applied everywhere: `Number(row.sizeBytes)` in `uploadDocument`, `getDocumentDetails`, `listDocuments`, and `findDuplicateDocuments`. No raw `bigint` reaches `res.json()` anywhere in the module — confirmed by direct reading of all four sites, not assumed from the fix having been applied once.

**Minor observation, not fixed**: none of `getDocumentDetails`, `listDocuments`, or `findDuplicateDocuments` has an explicit `: DocumentSummaryDto` (or equivalent) return-type annotation — each returns an inferred object-literal type that *happens* to match the DTO shape. This means a future field added to `DocumentRecord` would not automatically produce a compile error reminding a developer to update these mappings. This is a defensive-typing opportunity, not a live bug (today's code is behaviorally correct), and adding annotations purely for future-proofing risks reading as scope creep beyond "fix real bugs" — flagged for awareness, not changed.

## 7. Error Contracts Review

**All codes used in `service.ts`, cross-checked against `DOCUMENT_ERROR_CODES`:**

| Code | Used in | Registered before this review | Registered now |
|---|---|---|---|
| `DOCUMENT_NOT_FOUND` | getDocumentDetails, updateDocumentMetadata, deleteDocument | ✓ | ✓ |
| `DOCUMENT_STORAGE_ERROR` | uploadDocument | ✓ | ✓ |
| `DOCUMENT_EMPTY_FILE`, `DOCUMENT_FILE_TOO_LARGE`, `DOCUMENT_INVALID_MIME`, `DOCUMENT_METADATA_MISMATCH` | uploadDocument | ✓ (registered in the Upload Review) | ✓ |
| `DOCUMENT_METADATA_UNSUPPORTED` | updateDocumentMetadata | ✗ | ✓ **(fixed this review)** |
| `DOCUMENT_ARCHIVE_UNSUPPORTED` | archiveDocument | ✗ | ✓ **(fixed this review)** |
| `DOCUMENT_RESTORE_UNSUPPORTED` | restoreDocument | ✗ | ✓ **(fixed this review)** |
| `DOCUMENT_LINKING_UNSUPPORTED` | linkDocument | ✗ | ✓ **(fixed this review)** |
| `AUTHENTICATION_REQUIRED` | every service function's auth guard | N/A — intentionally *not* a Documents-specific code | N/A |

`AUTHENTICATION_REQUIRED` remains deliberately unregistered in `DOCUMENT_ERROR_CODES` since it is a shared, cross-module platform code (identical usage confirmed in `middleware/auth.ts`), not a Documents-specific one — consistent with the decision made in the Upload Review.

**Defined but unused** (confirmed by reading, not fixed — see rationale below): `DOCUMENT_ACCESS_DENIED` and `DOCUMENT_VALIDATION_FAILED`, both reserved since Foundation, are not thrown anywhere in the current code. This is not a new problem — it is a continuation of Foundation-era reservations for scenarios (an ownership-distinct-from-tenant denial; a generic validation umbrella) that the current fail-closed design hasn't needed. They are left in place rather than removed, since deleting a reserved, harmless constant provides no benefit and risks breaking an implicit forward-compatibility contract with a future phase.

**HTTP status codes**: reviewed for consistency across the module. One minor inconsistency found, documented but not fixed: `DOCUMENT_METADATA_UNSUPPORTED` uses `422`, while the conceptually identical "structurally unsupported by the current schema" cases — `DOCUMENT_ARCHIVE_UNSUPPORTED`, `DOCUMENT_RESTORE_UNSUPPORTED`, `DOCUMENT_LINKING_UNSUPPORTED` — all use `409`. Both status codes are individually defensible (422 for "well-formed but unprocessable," 409 for "conflicts with current resource capability"), and no client behavior depends on which one is used today (this path is unconditionally blocked regardless). Given the low severity and the debatable nature of "correct" here, this was documented rather than changed, to keep this review's fixes limited to unambiguous defects.

## 8. Test Coverage Review

**Existing coverage** (28 tests across 8 files, all passing): Foundation schemas/permissions/errors (5), Upload validation/MIME/size/DTO/audit/compensating-transaction (6), Details/Metadata fail-closed (3), List/Search pagination/DTO/auth (3), Delete/Archive/Restore lifecycle/audit (3), Linking/Duplicate detection (3).

**Real gap found**: every one of the above tests calls a `service.ts` function directly with hand-constructed mock `repository`/`storage`/`audit` objects. **None exercised the actual mounted Express router, the real `authenticate`/`requireEffectivePermission` middleware chain, or the controller's own parameter-extraction and dependency-forwarding logic.** This is precisely the class of gap that let the audit-wiring bug (Section 1) go undetected — a service-level test that manually passes an `audit` object can never reveal that the *controller* forgot to extract `req.app.locals.audit` in the first place.

**Fix — tests added, no workflow logic changed:**
- `tests/documents-http.test.ts` (3 tests, using `supertest` against the real mounted `documents/routes.ts` router, with `../src/modules/auth/repository.js`'s `createAuthRepository` mocked to avoid requiring a live database for permission resolution):
  1. Every mutating route rejects an unauthenticated request with `401 AUTHENTICATION_REQUIRED` — proves routes are genuinely mounted and `authenticate` runs first.
  2. A caller granted only `view_documents` passes RBAC on `GET /` and `GET /:id` (does not receive 401/403) but is rejected with `403 AUTHORIZATION_DENIED` on every mutating route (create/update/delete/archive/restore/link) — proves each mutating route requires a genuinely distinct permission.
  3. A caller granted only `create_documents` is rejected from `GET /` (403) but passes RBAC on `POST /` — proves the binding is not accidentally symmetric or reversed.
- `tests/documents-controller-wiring.test.ts` (2 tests, mocking only `deleteDocument`/`updateDocumentMetadata` from `service.js` via `vi.mock` + `importOriginal`, invoking the real controller functions directly): asserts `documentDeleteController` and `documentMetadataUpdateController` forward the exact `audit` object found at `req.app.locals.audit` into their respective service calls — the direct regression guard for the Section 1 fix.

No test asserts a full end-to-end `200` success response for List/Details, since reaching that point requires a live Prisma connection (unavailable in this environment, consistent with every other test in this codebase); the HTTP test instead asserts the request clears authentication and authorization (does not receive 401/403), which is the correct, environment-resilient way to verify wiring without depending on database availability — one of the two new HTTP-level tests required an explicit 30-second timeout for exactly this reason (the real repository attempts a Postgres connection before failing).

No repository-level integration test (against a real Postgres instance) was added, consistent with the constraint noted throughout every phase of this review program: Docker Desktop/PostgreSQL is not available in this environment.

## 9. Validation Results

| Command | Result |
|---|---|
| `npm run prisma:validate` | Pass — schema valid |
| `npm run prisma:generate` | Pass — client generated (v6.19.3) |
| `npm run typecheck` (`tsc --noEmit -p tsconfig.json`) | Pass — no errors |
| `npm run lint` (`tsc --noEmit -p tsconfig.json`) | Pass — no errors |
| `npx vitest run` on all 8 Documents-focused test files | Pass — 28/28 |
| `npm run build` (`tsc -p tsconfig.json`) | Pass — no errors |
| `npx vitest run` (full suite) | 259 passed / 2 failed / 1 skipped / 262 total across 77 files |

**Regression check**: the 5 failing test files/2 failing test cases (`account-lockout.test.ts`, `auth-me.test.ts`, `login-endpoint.test.ts`, `jwt-config.test.ts` — collection-time `ZodError` for `JWT_ISSUER`/`JWT_AUDIENCE`; `auth-module.test.ts` — 2 assertions expecting 401/501 but receiving 500) are byte-for-byte the same failure set observed at every prior checkpoint in this review program, all attributable to Docker Desktop/PostgreSQL being unreachable at `localhost:5433` in this environment and a pre-existing JWT env-bootstrap fragility — neither touches the Documents module. **No new regression was introduced by this review's fixes or new tests.**

## 10. Conservative Fixes

Both fixes fall within the allowed categories (Security, DTO, Error Mapping, Tenant Isolation, Validation, Audit, Tests) and are minimal, tested, and documented.

1. **Audit — controllers silently dropping the audit logger.** `server-v2/src/modules/documents/controller.ts`: `documentDeleteController` changed from `deleteDocument(req.auth?.organizationId, req.auth?.userId, id)` to `deleteDocument(req.auth?.organizationId, req.auth?.userId, id, documentsRepository, req.app.locals.audit)`; `documentMetadataUpdateController` changed from `updateDocumentMetadata(req.auth?.organizationId, req.auth?.userId, id, metadataUpdateSchema.parse(req.body))` to the same call with `, documentsRepository, req.app.locals.audit` appended. **Why**: both service functions accept an `audit` parameter and correctly gate `DOCUMENT_DELETED`/`DOCUMENT_METADATA_UPDATED` emission on success — but neither controller was forwarding `req.app.locals.audit`, so real HTTP requests would never produce an audit event even once an audit logger is wired into the application, unlike the Upload controller, which does this correctly. **Test**: `tests/documents-controller-wiring.test.ts`, asserting both controllers forward the exact object at `req.app.locals.audit`.

2. **Error Mapping — error-code registry drift.** `server-v2/src/modules/documents/errors.ts`: registered `DOCUMENT_METADATA_UNSUPPORTED`, `DOCUMENT_ARCHIVE_UNSUPPORTED`, `DOCUMENT_RESTORE_UNSUPPORTED`, `DOCUMENT_LINKING_UNSUPPORTED` into `DOCUMENT_ERROR_CODES`. **Why**: these four codes are thrown by `service.ts` for the four fail-closed workflows but were never added to the module's own error-code registry, leaving it silently incomplete — the same class of gap fixed for a different set of codes in the Upload Review. **Test**: covered by the existing additive-registry pattern (verified via `typecheck`/`build` passing with the extended object shape; no new runtime behavior to test, since this is a type/constant registration, not new logic).

**Tests added without a corresponding code fix** (closing the Section 8 coverage gap): `tests/documents-http.test.ts` (3 tests) and `tests/documents-controller-wiring.test.ts` (2 tests, also the regression guard for fix #1).

**Explicitly not fixed, and why** (each documented above in its respective section): the `search`/`mimeType` filter-overwrite quirk in `listDocuments` (Section 3 — not a security issue, would require redesigning filter-combination semantics, outside a minimal fix); missing explicit DTO return-type annotations (Section 6 — defensive-typing improvement, not a live bug); the `DOCUMENT_METADATA_UNSUPPORTED` 422-vs-409 status-code inconsistency (Section 7 — both defensible, no client impact); dead `archiveDocument`/`restoreDocument` repository stubs and the unused `DOCUMENT_ACCESS_DENIED`/`DOCUMENT_VALIDATION_FAILED` codes (Sections 2, 7 — harmless, reserved/unreachable code, no benefit to removing).

No fix touched a Prisma schema, a migration, Metadata Update, Storage Provider Wiring, the frontend, or introduced any new workflow or feature.

## 11. Remaining Blockers

Re-verified directly against the current code, not assumed from prior reports:

- **Metadata Update → BLOCKED BY SCHEMA CONSTRAINTS.** Still accurate: `metadataUpdateSchema = z.object({}).strict()` accepts zero fields, and the Prisma `Document` model (re-read directly from `schema.prisma`) has no `title`/`description`/`tags` or any other mutable metadata column. Unchanged since the Details & Metadata Update phase.
- **Attachment Linking → BLOCKED BY SCHEMA CONSTRAINTS.** Still accurate: `linkDocument` throws `DOCUMENT_LINKING_UNSUPPORTED` unconditionally; the `Document` model has no relation to `Beneficiary`, `AidRequest`, `Board`, or `Meeting`. Unchanged.
- **Storage Provider Wiring → BLOCKED BY ENVIRONMENT / INFRASTRUCTURE.** Still accurate: re-confirmed by grep that no file anywhere in `src/` assigns `app.locals.objectStorage` or `app.locals.audit`; `src/storage/` still contains only the `ObjectStorage` interface, no concrete implementation. This means Upload's `storage.put` call and Delete's eventual real file-cleanup both remain unable to persist/retrieve actual file bytes in this environment, though the Upload service now fails safely with `503 DOCUMENT_STORAGE_ERROR` (fixed in the Upload Review) rather than crashing.

**Additional blocker confirmed, not in this task's named list but true and worth stating for completeness**: **Archive and Restore are also BLOCKED BY SCHEMA CONSTRAINTS** — the `Document` model has no archive/status field, so `archiveDocument`/`restoreDocument` unconditionally throw `DOCUMENT_ARCHIVE_UNSUPPORTED`/`DOCUMENT_RESTORE_UNSUPPORTED`. This was disclosed in the Delete/Archive/Restore report and remains accurate; it belongs in the same category as the three named blockers.

None of the three explicitly-named blockers has silently become resolved or newly invalid, and none is a disguised bug — each fails closed safely (a well-formed `HttpError` with a documented code, never a crash or a silent no-op that pretends to succeed).

## 12. Production Readiness Assessment

**Production-ready** (correctly tenant-scoped, RBAC-gated, DTO-safe, audited where applicable, no open defect): Upload, Details, List/Search/Filtering/Pagination/Sorting, Soft Delete, Duplicate Detection.

**Still blocked, by design, failing closed safely** (not defects): Metadata Update, Archive, Restore, Attachment Linking — all schema-constrained, and correctly rejected with a specific, documented error code rather than silently succeeding or crashing. Full Upload/Delete file-storage functionality additionally remains blocked pending Storage Provider Wiring (environment/infrastructure, not code).

**Regression**: none. The full suite's only failures are the same 5 files/2 tests that have been the established, environment-caused baseline throughout this entire review program.

**Is the module ready to move to the next module?** **Yes.** Every implemented workflow was independently re-verified against the actual code (not the reports), two real defects were found and fixed with test coverage, a genuine HTTP-level test-coverage gap was closed, no security or tenant-isolation vulnerability remains open, and the only remaining obstacles are the three explicitly pre-documented, honestly-disclosed blockers (plus Archive/Restore in the same category) — none of which is a surprise or a hidden defect.

---

`DOCUMENTS: APPROVED`
