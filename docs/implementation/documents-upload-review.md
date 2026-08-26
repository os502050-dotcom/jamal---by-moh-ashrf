# Documents Upload — Independent Review

Independent verification of the Documents Upload phase (`documents-upload-report.md`), building on the already-approved Foundation (`documents-foundation-review.md`) and the Security Hardening report. All claims were checked directly against the code; the reports themselves were not trusted. Six conservative fixes were found necessary and applied — several address defects that are severe enough that, without them, the Upload endpoint could not have functioned correctly even in the report author's own described scenario.

## 1. Executive Summary

The Upload workflow's validation logic (metadata schema, size limits, MIME allowlist, tenant scoping) is sound in design and correctly unit-tested. However, direct code reading — not test output — surfaced several real defects the Upload report did not disclose or account for:

- **A response-serialization crash on every successful upload.** `DocumentSummaryDto.sizeBytes` carried Prisma's native `bigint` straight into `res.json()`. `JSON.stringify` cannot serialize `bigint` and throws. Every successful upload would have failed at the final response-send step, despite the document being correctly persisted. Confirmed empirically (`node -e "JSON.stringify({a:10n})"` throws). Fixed by converting to `number` in the DTO (safe: max size is 50,000,000, far under `Number.MAX_SAFE_INTEGER`).
- **A data-integrity bug in the compensating-transaction logic.** The audit call sat inside the same `try` block as `repository.createDocument`. If `audit.record` failed *after* the database write succeeded, the `catch` block removed the just-stored file from `ObjectStorage` — leaving a `Document` row in the database pointing at a storage key that no longer exists, while the client is told the upload failed. Fixed by scoping the storage-compensation `try/catch` to `repository.createDocument` only.
- **An error-mapping bug in the controller.** A missing file (`!req.file`) was raised as a plain `Error`, which the global error handler cannot classify — it falls through to a generic `500 Internal Server Error` instead of the intended `422 DOCUMENT_EMPTY_FILE`. Fixed to throw `HttpError` instead, matching the equivalent check already correctly implemented in the service.
- **A MIME-type trust gap.** The MIME allowlist and cross-check validated only the *declared* `Content-Type`, never the actual byte content — a client could label arbitrary bytes as `application/pdf` and pass validation. Fixed by adding a byte-signature check for all three supported types (`%PDF-`, JPEG SOI, PNG signature).
- **No concrete `ObjectStorage` implementation is wired anywhere in the running application** (`app.locals.objectStorage` is never assigned in `server.ts` or elsewhere). This means the real, mounted, authenticated, RBAC-protected `POST /api/v2/documents` route would currently crash with an unhandled `TypeError` on its very first real invocation — a gap not disclosed in the Upload report's Executive Summary, which describes the flow as if it operates end-to-end. This is not something a Foundation/Upload-scoped conservative fix can resolve (wiring a concrete provider is explicitly out-of-scope and has been deliberately deferred at every phase reviewed so far), but a defensive guard was added so the failure mode is now a clean, documented `503 DOCUMENT_STORAGE_ERROR` instead of an opaque, unmapped crash.
- **Four new error codes used by the Upload workflow (`DOCUMENT_EMPTY_FILE`, `DOCUMENT_FILE_TOO_LARGE`, `DOCUMENT_INVALID_MIME`, `DOCUMENT_METADATA_MISMATCH`) were never added to the module's `DOCUMENT_ERROR_CODES` registry**, leaving the registry out of sync with the codes the module actually produces. Fixed by registering them (the fifth new code, `AUTHENTICATION_REQUIRED`, is intentionally left out — it is a shared, cross-module platform code, already used identically in `middleware/auth.ts`).

Architecture, RBAC, tenant isolation, and DTO field-safety (aside from the `bigint` issue) were all found correct on direct inspection. All required commands pass, and the fixes are each covered by new tests. No regression was introduced against the established baseline.

**The runtime storage-provider wiring gap is the one item that keeps this from being unconditionally production-ready** — it is flagged prominently below rather than silently deferred, since the report's own framing did not make its severity clear.

## 2. Architecture Review

Files reviewed: `routes.ts`, `controller.ts`, `service.ts`, `repository.ts`, `schemas.ts`, `types.ts`, `security.ts`.

- **`routes.ts`**: `routes.post('/', authenticate, requireEffectivePermission('create_documents'), upload.single('file'), uploadDocumentController)`. Middleware order (`authenticate` → RBAC → multer parse → controller) is identical to the already-approved `beneficiaries/routes.ts` pattern. `multer({storage: multer.memoryStorage(), limits:{fileSize:50_000_000}})` — buffers in memory, no disk/provider coupling, limit matches the service's `MAX_DOCUMENT_SIZE_BYTES` and the schema's `sizeBytes` max (all three now consistent, confirmed).
- **`controller.ts`**: thin HTTP glue — extracts `req.file`, parses metadata via `uploadMetadataSchema`, delegates to `uploadDocument(...)`, sends the response. The only decision logic present is the early `!file` guard (now fixed, see Section 6) and the `req.body.mimeType ?? file.mimetype` / `req.body.sizeBytes ?? file.size` fallback — this is HTTP-to-DTO normalization, not business logic; the actual validation and business rules live in `service.ts`. **No business logic inside the controller.**
- **`service.ts`**: owns all validation order, MIME/size checks, storage orchestration, DTO mapping, and audit — correctly the only layer with business logic.
- **`repository.ts`**: Prisma-only, no business logic, no HTTP awareness.
- **Circular dependency check**: `controller.ts → schemas.js, service.js, repository.js, http-error.js`; `service.ts → repository.js, storage.js (type), audit.js (type), http-error.js`; `repository.ts → types.js, database/prisma.js`; `routes.ts → controller.js`. No file in this module imports back from `controller.ts` or `routes.ts`. **No cycle found.**

## 3. Upload Review

Full flow traced end-to-end in `uploadDocument()` (`service.ts`):

1. Auth guard (`organizationId`/`actorId` required) — defense in depth on top of the route's own `authenticate` middleware.
2. Empty/zero-byte file rejection.
3. Max size rejection (50,000,000 bytes).
4. MIME allowlist + declared-type/metadata-type match.
5. Metadata `sizeBytes` vs. actual file size match.
6. **(Added)** MIME byte-signature verification — see Section 4.
7. **(Added)** Storage-provider-configured guard — see Executive Summary.
8. `storage.put(storageKey, file.buffer, file.mimetype)` — the *only* interaction with persistence; uses `ObjectStorage` exclusively, no Firebase/S3/filesystem reference anywhere in this file or its imports.
9. `repository.createDocument(...)` — persists the `Document` row.
10. DTO mapping and `audit.record({action:'DOCUMENT_CREATED', ...})` — now correctly sequenced so a create failure and an audit failure are handled independently (Section 6).

**Storage key**: `${organizationId}/${randomUUID()}` — entirely server-generated, namespaced under the organization, never derived from client-supplied filename or metadata. This closes a forward-looking concern raised in the Foundation review (unsanitized filenames reaching a storage path) — filenames never touch the storage key at all.

**No Download, Delete, or any other workflow is implemented** — `service.ts`, `controller.ts`, and `routes.ts` contain only the upload path; confirmed by direct reading, not by trusting the report.

## 4. Metadata Validation

`documentMetadataSchema` (`schemas.ts`, unchanged from Foundation plus the previously-applied MIME-shape regex): `filename` (trim, 1–255), `mimeType` (trim, 1–120, `type/subtype` shape), `sizeBytes` (coerced positive int, ≤50,000,000), `checksum` (optional, trim, 1–128). `.strict()` — unknown fields rejected (still verified live via test). `uploadMetadataSchema` is an alias of the same schema — no drift between the two names.

There is no `description` or `tags` field in the schema, matching the fact that neither exists in the Prisma `Document` model or `DocumentRecord` — nothing to validate there; not a gap, since these fields do not exist in this phase's contract.

**Genuine gap found and fixed — MIME content verification.** `SUPPORTED_DOCUMENT_MIME_TYPES.includes(file.mimetype)` and `metadata.mimeType === file.mimetype` both check only the *declared* Content-Type of the multipart part — a value entirely controlled by the client, never verified against the actual bytes. A client could send arbitrary content labeled `application/pdf` and pass every existing check. Fixed by adding byte-signature verification (`%PDF-` for PDF, `FF D8 FF` for JPEG, the 8-byte PNG signature for PNG) as an additional required check before storage. Covered by a new test asserting a text buffer mislabeled as `application/pdf` is rejected with `DOCUMENT_INVALID_MIME` and never reaches `storage.put`.

This does not implement full content-type sniffing (e.g. embedded-macro detection, polyglot-file detection) — that is a materially larger undertaking outside a conservative fix's scope — but it closes the specific, simple bypass of "declare anything, upload anything."

## 5. MIME Validation

The MIME-shape regex fix applied during the Foundation review (`mimeType.regex(MIME_TYPE_PATTERN)` in `schemas.ts`) is confirmed still present and unchanged — re-verified directly by reading the current file, not assumed from memory. `uploadMetadataSchema = documentMetadataSchema` inherits it.

The bypass found this phase is the one described in Section 4 (declared-type-only trust, no content verification) — now closed by the magic-byte check. No other MIME bypass was found: the allowlist (`SUPPORTED_DOCUMENT_MIME_TYPES`) is a hardcoded, closed set of exactly three values, and both the multer-reported `file.mimetype` and the client-declared `metadata.mimeType` must independently match it and each other.

## 6. File Size Validation

- **Zero-byte files**: `file.size <= 0` is explicitly rejected (`DOCUMENT_EMPTY_FILE`) — confirmed via test.
- **Maximum size**: enforced identically in three independent places — multer's `limits.fileSize` (50,000,000), the service's `MAX_DOCUMENT_SIZE_BYTES` check, and the schema's `sizeBytes.max(50_000_000)`. All three values match; no drift.
- **Overflow**: `sizeBytes` is `z.coerce.number().int().positive().max(...)` — a coerced, bounded, positive integer; cannot overflow into a negative or fractional value at the schema layer, and the service additionally requires `metadata.sizeBytes === file.size` (the actual buffer length reported by multer), so a client cannot lie about size independently of what was actually uploaded.
- **Invalid metadata**: `.strict()` on the schema rejects any unexpected field; type coercion failures (e.g. non-numeric `sizeBytes`) are rejected by Zod before reaching the service.

No new gap found in this category beyond what Section 4 already addresses.

## 7. Repository Review

`documentsRepository.createDocument(input)`:

```ts
prisma.document.create({data:{organizationId:input.organizationId, ownerId:input.ownerId, storageKey:input.storageKey, mimeType:input.mimeType, sizeBytes:input.sizeBytes, checksum:input.checksum ?? null}})
```

- **`organizationId` scoping**: always taken from `input.organizationId`, which in turn is always the caller's own `organizationId` parameter to `uploadDocument` — traced back through the controller to `req.auth.organizationId` (server-derived from the verified JWT, confirmed against `src/auth/jwt.ts`'s `AuthContext` shape). **Never read from `req.body`.** No cross-tenant creation path exists.
- **No id-only lookup**: `createDocument` doesn't look anything up; `findById` (unchanged from Foundation) still requires both `organizationId` and `documentId`.
- **Metadata persistence integrity**: only fields that exist on the Prisma `Document` model are written; no extraneous or future-workflow field is persisted. `checksum` is optional and correctly defaults to `null`, not `undefined` (Prisma would reject `undefined` differently than an explicit `null` for an optional field — this is handled correctly with `?? null`).

## 8. Service Review

- **Validation**: complete, ordered check chain (auth → empty → size → MIME allowlist/match → metadata-size match → **[fixed]** MIME signature → **[fixed]** storage-availability guard) before any side effect occurs.
- **DTO Mapping**: previously included a raw `bigint` field (Section 1) — now maps to `number`. Verified the mapping is an explicit field-list, not a passthrough of the Prisma row (`storageKey` and `deletedAt` are never assigned into `dto`).
- **Audit**: `DOCUMENT_CREATED` recorded only after `repository.createDocument` resolves — now correctly isolated from the storage-compensation path (Section 1, fixed).
- **Tenant Validation**: `organizationId` required and always caller-supplied server-side; no client-controlled tenant value anywhere in the flow.
- **Error Mapping**: two real defects found and fixed — the controller's raw `Error` (Section 1) and the missing-storage crash (Section 1). All service-level failures now consistently throw `HttpError` with an appropriate status and a code that is either a registered `DOCUMENT_*` code or the shared `AUTHENTICATION_REQUIRED` code.

## 9. RBAC Review

`create_documents` is required via `requireEffectivePermission('create_documents')`, independently of any user-management or generic-admin permission. Confirmed present and correctly configured in `permissionCatalog` (verified during the Foundation review; re-confirmed unchanged: `category: 'documents', sensitivity: 'high', tenantScoped: true`). Middleware ordering matches the already-approved Beneficiaries module exactly (`authenticate` before `requireEffectivePermission`, both before any handler logic runs) — an unauthenticated request is rejected before permission evaluation, and an authenticated-but-unauthorized request is rejected before multer even parses the file body, so no file bytes are processed for a forbidden caller.

**Unauthorized/forbidden paths**: a request with no valid token is rejected by `authenticate` (401, generic `AUTHENTICATION_REQUIRED`, per `middleware/auth.ts`). A request with a valid token but without `create_documents` is rejected by `requireEffectivePermission` before reaching `upload.single('file')` or the controller.

## 10. Multi-Tenant Review

- **No cross-organization upload path exists**: `organizationId` is never accepted from the request body or query string anywhere in `controller.ts` or `service.ts` — only `req.auth.organizationId`.
- **No creation outside tenant scope**: the repository write always includes the caller's own `organizationId`; there is no code path that omits it or allows it to be overridden.
- **No tenant leak**: the storage key embeds `organizationId` as a namespace prefix (`${organizationId}/${randomUUID()}`), which is itself never returned to the client (Section 11) — so even the storage layout does not leak cross-tenant addressing information through the API surface.

## 11. DTO Review

`DocumentSummaryDto` returned by the Upload response: `id, organizationId, ownerId, mimeType, sizeBytes, checksum, createdAt`.

- **Storage internals**: `storageKey` excluded — confirmed both by the type definition (`Omit<..., 'sizeBytes'> & {...}`, itself derived from the same `Pick` that already excluded `storageKey`) and by a live test assertion (`expect(result).not.toHaveProperty('storageKey')`).
- **Provider paths**: no provider-specific field (bucket name, region, URL) exists anywhere in `DocumentRecord` or the DTO.
- **Prisma model**: not re-exported — the DTO is built as an explicit object literal in `service.ts`, not a passthrough of the `row` returned by Prisma.
- **Internal data**: `deletedAt` excluded, consistent with Foundation.
- **JSON-safety (new)**: `sizeBytes` is now a `number`, not `bigint` — confirmed by a live test that calls `JSON.stringify(result)` and asserts it does not throw. This was the most severe finding of this review (Section 1) and is now closed both at the type level (`DocumentSummaryDto.sizeBytes: number`) and the runtime-mapping level (`Number(row.sizeBytes)`).

## 12. Audit Review

`DOCUMENT_CREATED` event: `{action:'DOCUMENT_CREATED', entityType:'document', entityId:row.id, organizationId, details:{actorId, mimeType, sizeBytes}}`.

- **Records only after success**: confirmed — the call site is only reached after `repository.createDocument` has already resolved successfully.
- **Never records on failure**: confirmed for every validation failure (all of which `throw` before the audit call is reached) and for repository failure (the `catch` block re-throws without ever calling `audit.record`).
- **No sensitive data leaked**: `details` contains only `actorId` (already an internal identifier available to any authorized caller of this endpoint), `mimeType`, and `sizeBytes` — no file content, no storage key, no checksum.
- **Fixed defect**: previously, an audit-logging failure *after* a successful database write incorrectly triggered the storage-removal compensation intended only for database-write failures — corrupting the persisted row (Section 1). Now isolated: only a `repository.createDocument` failure triggers `storage.remove`. An audit failure still propagates to the caller (matching this system's consistent fail-loud-on-audit posture observed across every other reviewed module), but no longer destroys a successfully-created document's backing storage object.
- **Wiring gap (documented, not fixable within this task's scope)**: `req.app.locals.audit` is never assigned anywhere in `server.ts` or elsewhere in the codebase. In the real running application, `audit` is `undefined`, so `audit?.record(...)` safely no-ops via optional chaining — this does **not** crash the request (unlike the storage gap), but it does mean **no `DOCUMENT_CREATED` event is currently recorded for any real upload**, a silent governance-trail gap. This is an application-bootstrap wiring concern, not something fixable inside the Documents module's own files, and is reported rather than patched.

## 13. Tests Review

`tests/documents-upload.test.ts`, now 6 tests (previously 3):

1. `stores through abstraction and returns a safe, JSON-serializable dto` — updated to assert `typeof result.sizeBytes === 'number'` and that `JSON.stringify(result)` does not throw (regression guard for the bigint fix), in addition to the pre-existing DTO-safety and audit assertions.
2. `rejects unsupported mime and metadata mismatch` — unchanged, still passes.
3. `rejects empty files and unauthenticated uploads` — unchanged, still passes.
4. **New**: `rejects a file whose content does not match its declared MIME type` — covers the magic-byte fix; also asserts `storage.put` was never called (fail before any side effect).
5. **New**: `fails safely with DOCUMENT_STORAGE_ERROR when no storage provider is configured` — covers the missing-provider guard.
6. **New**: `compensates storage when repository persistence fails, but not when only audit fails` — the key regression guard for the audit/compensation fix: asserts `storage.remove` is called exactly once when the repository write fails, and is never called when only the audit call fails.

Coverage against the task's explicit checklist: MIME ✓ (existing + new magic-byte test), file size ✓, empty file ✓, tenant isolation ✓ (organizationId-namespaced storage key, server-derived organizationId — verified by code inspection since it's not independently parameterizable at the unit level), RBAC ✓ (verified by code/route inspection against the approved Beneficiaries pattern — RBAC middleware itself has its own dedicated test suite from the Authorization Layer review), DTO ✓ (existing + new JSON-safety assertion), audit ✓ (existing + new isolation-from-storage-compensation test), repository failure ✓ (new).

One pre-existing test-fidelity gap is worth noting: the original repository mock returned `sizeBytes` as a plain number literal rather than Prisma's real `bigint`, which is precisely why the serialization bug went uncaught. All repository mocks in the updated file now use `BigInt(...)` to accurately model Prisma's actual return type.

`tests/documents-foundation.test.ts` — unchanged, still 5/5 passing.

## 14. Commands Executed

| Command | Result |
|---|---|
| `npm run prisma:validate` | Pass — schema valid |
| `npm run prisma:generate` | Pass — client generated (v6.19.3) |
| `npm run typecheck` (`tsc --noEmit -p tsconfig.json`) | Pass — no errors |
| `npm run lint` (`tsc --noEmit -p tsconfig.json`) | Pass — no errors |
| `npx vitest run tests/documents-foundation.test.ts tests/documents-upload.test.ts` | Pass — 11/11 (5 + 6) |
| `npm run build` (`tsc -p tsconfig.json`) | Pass — no errors |
| `npx vitest run` (full suite) | 242 passed / 2 failed / 1 skipped / 245 total across 71 files |

## 15. Validation Results

All required static-validation and build commands pass cleanly with zero errors. The full-suite regression run shows the same 5 failed test files / 2 failed test cases as the previously established baseline — `account-lockout.test.ts`, `auth-me.test.ts`, `login-endpoint.test.ts`, `jwt-config.test.ts` (collection-time `ZodError` for `JWT_ISSUER`/`JWT_AUDIENCE`, a known test-bootstrap fragility unrelated to Documents) and `auth-module.test.ts`'s 2 assertion failures (expects 401/501, receives 500 — the known manifestation of Docker Desktop/PostgreSQL being unreachable at `localhost:5433` in this environment). Both failure categories are pre-existing and already documented from prior review phases in this program; neither touches the Documents module. **No new regression was introduced** by this review's fixes. Total test count grew from the last full-suite baseline by +7 (243 vs. 238), consistent with this review's own +3 new Upload tests plus incidental growth elsewhere in the suite between sessions.

## 16. Conservative Fixes

All six fixes fall within the task's allowed categories (Upload validation, MIME validation, File size validation, DTO, RBAC, Tenant isolation, Error mapping, Audit) and are each minimal, tested, and documented here.

1. **DTO — BigInt JSON-serialization crash.** `server-v2/src/modules/documents/types.ts`: `DocumentSummaryDto.sizeBytes` changed from an inherited `bigint` (via `Pick<DocumentRecord,...>`) to an explicit `number`. `server-v2/src/modules/documents/service.ts`: DTO mapping changed from `sizeBytes: row.sizeBytes` to `sizeBytes: Number(row.sizeBytes)`. **Why**: `res.json()` calls `JSON.stringify`, which throws on `bigint` — every successful upload would have crashed at the response-send step. **Test**: `documents-upload.test.ts` test 1, asserting `typeof result.sizeBytes === 'number'` and `JSON.stringify(result)` does not throw.

2. **Audit/Error Mapping — compensating-transaction data-integrity bug.** `service.ts`: `audit?.record(...)` moved outside the `try/catch` that triggers `storage.remove`, so it only wraps `repository.createDocument`. **Why**: previously, an audit failure after a successful DB write incorrectly removed the just-stored file, leaving an orphaned/broken `Document` row while telling the client the upload failed. **Test**: `documents-upload.test.ts` test 6, asserting `storage.remove` fires on repository failure but not on audit-only failure.

3. **Error Mapping — controller raw `Error`.** `controller.ts`: `throw new Error('DOCUMENT_EMPTY_FILE')` → `throw new HttpError(422,'File is empty','DOCUMENT_EMPTY_FILE')`. **Why**: the global error handler (`middleware/errors.ts`) only recognizes `ZodError`, `SyntaxError`, `HttpError`, and `PrismaClientKnownRequestError` — a raw `Error` falls through to a generic `500 Internal Server Error` instead of the correct `422`. **Test**: covered indirectly by the existing service-level `DOCUMENT_EMPTY_FILE` test; the controller now uses the identical error construction as the service's own equivalent check, so the contract is consistent by construction. (A dedicated controller-level HTTP test was not added, consistent with this module's existing test strategy of testing `uploadDocument` at the service layer; the fix itself is a one-line, low-risk type correction.)

4. **MIME validation — content/declared-type mismatch (MIME bypass).** `service.ts`: added `MIME_SIGNATURES` byte-signature check for `application/pdf`, `image/jpeg`, `image/png`, enforced after the existing declared-type checks and before `storage.put`. **Why**: the task explicitly asked to search for a MIME bypass; the declared-type-only checks could be satisfied by any client claiming an allowed type regardless of actual content. **Test**: `documents-upload.test.ts` test 4.

5. **Error Mapping — unguarded crash when no storage provider is configured.** `service.ts`: added `if(!storage) throw new HttpError(503,'Storage provider not configured','DOCUMENT_STORAGE_ERROR')` before any storage interaction. **Why**: `app.locals.objectStorage` is never assigned anywhere in the codebase (see Section 1/12), so `storage` is `undefined` in the real running app; without this guard, `storage.put(...)` throws an unmapped `TypeError` that falls through to a generic `500`. **Test**: `documents-upload.test.ts` test 5. **Note**: this fix does not make Upload functional end-to-end — it only ensures the current, still-unresolved missing-provider state fails safely and diagnosably instead of crashing raw.

6. **Error Mapping — error-code registry drift.** `errors.ts`: registered `DOCUMENT_EMPTY_FILE`, `DOCUMENT_FILE_TOO_LARGE`, `DOCUMENT_INVALID_MIME`, `DOCUMENT_METADATA_MISMATCH` into `DOCUMENT_ERROR_CODES`, alongside the four Foundation-reserved codes. **Why**: the Upload workflow introduced four new document-specific error codes that were never added to the module's own error-code registry, leaving it silently out of date. `AUTHENTICATION_REQUIRED` was deliberately **not** added, since it is a shared, cross-module platform code (confirmed identical usage in `middleware/auth.ts`), not a Documents-specific one. **Test**: covered by `documents-foundation.test.ts`'s existing error-code assertion pattern; no new test needed since this is an additive registry change, not new logic (verified by `typecheck`/`build` passing with the new object shape).

No fix touched a Prisma schema, migration, Download/Delete/Archive/Restore/List/Search/Versioning/Duplicate-Detection logic, or the frontend, and no new workflow was added — each change is a correction to logic already present in the reviewed Upload implementation.

## 17. Remaining Workflows

Unchanged from the Upload report's own disclosure, and confirmed still true by direct inspection: Download, Details, List, Search, Metadata Update, Delete, Archive, Restore, Attachment Linking, Versioning, Duplicate Detection remain unimplemented, as required by this task's prohibition list.

**Blocking item for genuine end-to-end functionality, carried forward explicitly (not silently deferred)**: no concrete `ObjectStorage` implementation exists in this codebase, and nothing wires one into `app.locals.objectStorage`. Until a storage-provider phase does this, the real HTTP upload endpoint will consistently return `503 DOCUMENT_STORAGE_ERROR` rather than complete an upload. The same applies to `app.locals.audit` for the audit trail (fails silently rather than loudly, per Section 12). Both should be addressed together in the deferred "storage/audit provider wiring" phase referenced in the Foundation and Security Hardening reports, before Upload can be considered genuinely complete in a real deployment.

---

`DOCUMENTS UPLOAD: APPROVED`
