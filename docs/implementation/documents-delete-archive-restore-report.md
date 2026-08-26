# Documents Delete, Archive & Restore

## 1. Executive Summary

Implemented tenant-scoped soft delete. Archive and restore fail closed because the current Document model has no archive/status field; no schema or migration was created.

## 2. Files Modified

- `server-v2/src/modules/documents/repository.ts`
- `server-v2/src/modules/documents/service.ts`
- `server-v2/src/modules/documents/controller.ts`
- `server-v2/src/modules/documents/routes.ts`
- `server-v2/tests/documents-delete-archive-restore.test.ts`

## 3. Delete Workflow

`DELETE /api/v2/documents/:id` performs a soft delete by setting deletedAt. It never deletes storage content and rejects missing, cross-tenant, or already-deleted records.

## 4. Archive Workflow

`POST /api/v2/documents/:id/archive` is mounted and protected by `archive_documents`, but returns `DOCUMENT_ARCHIVE_UNSUPPORTED` because the Prisma model has no archive/status field. This is **BLOCKED BY SCHEMA CONSTRAINTS**.

## 5. Restore Workflow

`POST /api/v2/documents/:id/restore` is mounted and protected by `restore_documents`, but returns `DOCUMENT_RESTORE_UNSUPPORTED` for the same schema limitation. This is **BLOCKED BY SCHEMA CONSTRAINTS**.

## 6. Repository

`deleteDocument` uses an organizationId + documentId + deletedAt-null predicate. Archive and restore repository methods are explicit fail-closed stubs and do not mutate data.

## 7. Service

The service enforces authentication, tenant scope, state validation, safe response mapping, and error normalization. Soft delete returns only id and deleted flag.

## 8. RBAC

Delete uses `delete_documents`; archive uses `archive_documents`; restore uses `restore_documents`.

## 9. Multi-Tenant

Every delete predicate includes organizationId from authenticated context. Cross-tenant records are indistinguishable from not found.

## 10. DTO Safety

No storage key, provider path, relation, or Prisma model is returned.

## 11. Audit

`DOCUMENT_DELETED` is recorded only after a successful soft-delete mutation. Unsupported archive/restore operations emit no audit event.

## 12. Tests Added

Added three lifecycle tests covering successful soft delete/audit, missing or cross-tenant rejection, and fail-closed archive/restore. Five Documents test files passed with 20 tests.

## 13. Commands Executed

- `npm.cmd run prisma:validate` — 0
- `npm.cmd run prisma:generate` — 0
- `npm.cmd run lint` — 0
- Documents focused tests — 0 (20 passed)
- `npm.cmd run build` — 0

## 14. Validation Results

All validation, focused tests, Prisma generation, and build passed.

## 15. Conservative Fixes

No hard delete, storage deletion, schema change, migration, metadata update, or provider wiring was added.

## 16. Remaining Workflows

Metadata Update remains **BLOCKED BY SCHEMA CONSTRAINTS**. Archive and Restore are **BLOCKED BY SCHEMA CONSTRAINTS**. Storage Provider Wiring remains **BLOCKED BY ENVIRONMENT / INFRASTRUCTURE**. Download, Versioning, and Duplicate Detection remain deferred.

## Final Decision

`DOCUMENTS DELETE, ARCHIVE & RESTORE: PASSED` — soft delete is implemented and archive/restore are explicitly and safely blocked by the current schema as permitted by this phase.
