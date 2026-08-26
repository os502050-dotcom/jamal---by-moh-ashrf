# Documents Attachment Linking & Duplicate Detection

## 1. Executive Summary

Implemented tenant-scoped checksum duplicate detection and a fail-closed attachment-linking boundary. Duplicate detection is operational; linking is unavailable because the current Prisma model has no attachment relation or linked-entity fields.

## 2. Files Modified

- `server-v2/src/modules/documents/security.ts`
- `server-v2/src/permissions/catalog.ts`
- `server-v2/src/modules/documents/schemas.ts`
- `server-v2/src/modules/documents/repository.ts`
- `server-v2/src/modules/documents/service.ts`
- `server-v2/src/modules/documents/controller.ts`
- `server-v2/src/modules/documents/routes.ts`
- `server-v2/tests/documents-linking-duplicate.test.ts`

## 3. Attachment Linking

`POST /api/v2/documents/:id/link` is permission-protected by `link_documents` but fails closed with `DOCUMENT_LINKING_UNSUPPORTED`. The current Document model has no Beneficiary, AidRequest, Board, or Meeting relation, so no unsafe or fictitious link was created.

## 4. Duplicate Detection

`POST /api/v2/documents/duplicate-check` checks checksum matches within the authenticated organization and excludes soft-deleted records. Results are mapped to a minimal id, organization, MIME, size, and creation date summary.

## 5. Repository

`findDuplicates(organizationId, checksum)` is tenant-scoped and uses limited selects. No id-only lookup or cross-tenant query is used.

## 6. Service

The duplicate service validates authentication, delegates the checksum query, and maps a safe DTO. The link service intentionally fails closed because schema support is absent.

## 7. RBAC

Added and used `link_documents`; duplicate checking uses existing `view_documents`. No generic permission is used.

## 8. Multi-Tenant

Duplicate queries include organizationId. Linking cannot cross tenants because linking is not enabled without a supported relation.

## 9. DTO Safety

No storageKey, provider path, Prisma relation, beneficiary profile, or raw entity data is returned.

## 10. Audit

No audit is emitted for failed linking. Duplicate reads do not create audit events; no duplicate event is recorded without a mutation policy.

## 11. Tests Added

Added three tests covering tenant-scoped checksum duplicate detection, empty results, safe DTOs, and fail-closed linking. Six Documents test files passed with 23 tests.

## 12. Commands Executed

- `npm.cmd run prisma:validate` — 0
- `npm.cmd run prisma:generate` — 0
- `npm.cmd run lint` — 0
- Documents focused tests — 0 (23 passed)
- `npm.cmd run build` — 0

## 13. Validation Results

All static checks, Prisma generation, focused tests, and build passed.

## 14. Conservative Fixes

No Prisma schema, migration, metadata update, storage provider, or unrelated workflow was changed.

## 15. Remaining Workflows

Metadata Update remains **BLOCKED BY SCHEMA CONSTRAINTS**. Attachment Linking is **BLOCKED BY SCHEMA CONSTRAINTS**. Storage Provider Wiring remains **BLOCKED BY ENVIRONMENT / INFRASTRUCTURE**. Download and Versioning remain deferred.

## Final Decision

`DOCUMENTS ATTACHMENT LINKING & DUPLICATE DETECTION: BLOCKED BY SCHEMA CONSTRAINTS` — duplicate detection passed, while attachment linking cannot be safely enabled without schema relations prohibited by this phase.
