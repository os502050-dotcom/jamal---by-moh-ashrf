# Documents Details & Metadata Update

## 1. Executive Summary

Implemented tenant-scoped Document Details and the guarded metadata-update boundary. Details is operational. Metadata update correctly fails closed because the current Prisma Document model has no mutable metadata fields such as title, description, or tags; no schema change was allowed.

## 2. Files Modified

- `server-v2/src/modules/documents/repository.ts`
- `server-v2/src/modules/documents/service.ts`
- `server-v2/src/modules/documents/schemas.ts`
- `server-v2/src/modules/documents/controller.ts`
- `server-v2/src/modules/documents/routes.ts`
- `server-v2/tests/documents-details-metadata.test.ts`

## 3. Details Workflow

`GET /api/v2/documents/:id` is mounted, authenticated, permission-protected by `view_documents`, and uses organizationId plus documentId. It returns a safe DTO only.

## 4. Metadata Update Workflow

`PATCH /api/v2/documents/:id` is mounted and protected by `update_documents`. The strict update schema accepts no fields because the existing model has no supported mutable metadata columns. Requests therefore return `DOCUMENT_METADATA_UNSUPPORTED`; immutable file/storage/tenant fields cannot be changed.

## 5. Validation

Details validates tenant-scoped existence. Metadata input is strict and rejects unknown fields. Cross-tenant details resolve as not found and failed updates do not emit audit events.

## 6. Repository

Added `getDocumentDetails` and tenant-scoped `updateMetadata`. The update predicate includes organizationId, documentId, and `deletedAt: null`; no id-only update is used.

## 7. Service

The service performs authentication, tenant-scoped lookup, safe DTO mapping, immutable-field fail-closed behavior, and audit only after a future supported update succeeds.

## 8. RBAC

Details uses `view_documents`; metadata update uses `update_documents`. No generic permission is used.

## 9. Multi-Tenant

All details and update repository operations require organizationId from authenticated context. Client organization fields are not accepted.

## 10. DTO Safety

Details excludes storageKey, deletedAt, provider paths, and Prisma relations.

## 11. Audit

`DOCUMENT_METADATA_UPDATED` is emitted only after a supported update. Current requests cannot reach that branch because no mutable metadata fields exist.

## 12. Tests Added

Added three focused tests for safe details, cross-tenant not-found behavior, and fail-closed metadata updates without audit. Foundation/upload regressions also passed; total focused Documents tests: 14 passed.

## 13. Commands Executed

- `npm.cmd run prisma:validate` — 0
- `npm.cmd run prisma:generate` — 0
- `npm.cmd run typecheck` — 0
- `npm.cmd run lint` — 0
- Documents focused tests — 0 (14 passed)
- `npm.cmd run build` — 0

## 14. Validation Results

All static checks, Prisma generation, focused tests, and build passed.

## 15. Conservative Fixes

No Prisma schema, migration, storage provider wiring, or unrelated workflow was changed. Metadata was not invented in code.

## 16. Remaining Workflows

Download, Delete, Archive, Restore, Versioning, Search, and supported metadata mutation remain deferred. Storage Provider Wiring remains **BLOCKED BY ENVIRONMENT / INFRASTRUCTURE** and was not changed.

## Final Decision

`DOCUMENTS DETAILS & METADATA UPDATE: BLOCKED BY SCHEMA CONSTRAINTS`

Details Workflow مكتمل. Metadata Update مؤجل بسبب قيود نموذج البيانات الحالي؛ لا يمكن استكماله دون تعديل Prisma Schema أو إضافة حقول Metadata. لم يتم تعديل الـSchema لأن ذلك كان خارج نطاق المهمة، ولا توجد أخطاء تنفيذية في الكود الحالي.
