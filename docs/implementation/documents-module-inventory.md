# Documents Module Inventory

## 1. Executive Summary

The Documents module is a scaffold only. Its files exist, but no document workflow, endpoint, repository implementation, service logic, validation, permissions, or tests are currently implemented. This inventory makes no code or schema changes.

## 2. Architecture Inventory

Present files:

- `src/modules/documents/index.ts` — module name only.
- `src/modules/documents/controller.ts` — empty interface.
- `src/modules/documents/service.ts` — empty interface.
- `src/modules/documents/repository.ts` — empty interface.
- `src/modules/documents/routes.ts` — empty route tuple.
- `src/modules/documents/schemas.ts` — empty schema object.
- `src/modules/documents/types.ts` — placeholder type.

The module is not imported or mounted by `src/routes/index.ts`. There is no dependency graph beyond the module placeholder files. `src/storage/storage.ts` provides an `ObjectStorage` interface but is not wired to Documents.

## 3. API Inventory

No Documents endpoints exist. There are no Working, Partial, or Stub HTTP routes; all expected endpoints are Missing and the router is not mounted.

## 4. Workflow Inventory

The requested/documented workflow concepts (Upload, Download, Details, List, Search, Metadata Update, Delete, Archive, Restore, Attachment Linking, Versioning, Duplicate Detection) are not implemented in this module. No workflow is inferred beyond these inventory candidates.

## 5. Security Inventory

No Documents RBAC bindings or access policy are implemented. No tenant predicate, ownership check, sensitive-document policy, download authorization, or audit integration exists in the module. The existing global `authenticate`/permission infrastructure is not connected to Documents.

## 6. Storage Analysis

The only storage capability is the unimplemented `ObjectStorage` interface (`put`, `signedUrl`, `remove`). No local filesystem, Firebase Storage, or concrete object-storage adapter is referenced by the Documents module. The Prisma model stores a `storageKey`, but no upload/download implementation maps it to an object.

## 7. Data Model

Prisma contains `Document`:

- `id` UUID primary key.
- `organizationId` UUID.
- nullable `ownerId` UUID scalar.
- `storageKey` varchar(500).
- `mimeType` varchar(120).
- `sizeBytes` BigInt.
- nullable `checksum` varchar(128).
- nullable `deletedAt`.
- `createdAt` timestamp.

Constraints and indexes: unique `(organizationId, storageKey)` and index `(organizationId, createdAt)`. The model has no explicit Prisma relation fields to User, Beneficiary, AidRequest, Board, or Meeting and no version/metadata/status columns.

## 8. Relations

Organization ownership is represented by the scalar organizationId in the schema. `ownerId` is a scalar without a declared User relation. There are no declared relations to Beneficiaries, Aid Requests, Board, Meetings, or Users.

## 9. DTO Inventory

No Document DTOs or contracts exist. There are no used, unused, or partially implemented DTOs to map.

## 10. Validation Inventory

`schemas.ts` exports an empty object. There is no metadata validation, MIME allowlist, size validation, checksum validation, filename/key validation, upload validation, or unknown-field policy.

## 11. Permissions Inventory

No document-specific permissions were found in the module or permission catalog. No route bindings exist. Existing general authentication/authorization primitives are not evidence of Documents authorization.

## 12. Missing Pieces

- Mounted router and all HTTP endpoints.
- Contracts, types, DTOs, schemas, and validators.
- Tenant/ownership access policy and document permissions.
- Repository and service implementations.
- Storage adapter and lifecycle handling.
- Upload/download security and signed URL policy.
- Audit integration.
- Entity attachment relationships.
- Versioning, archive/delete, duplicate detection, and metadata workflows.
- Unit, integration, HTTP, and security tests.

## 13. Recommended Execution Order

1. Foundation: contracts, data policy, storage boundary, and validation.
2. Security hardening: tenant/ownership rules, permissions, sensitive/download policy.
3. Upload and checksum persistence.
4. Details and safe download authorization.
5. List/Search with tenant-scoped pagination.
6. Metadata update.
7. Delete/Archive/Restore.
8. Attachment linking after target-module relation contracts are confirmed.
9. Versioning if schema support is approved.
10. Duplicate detection using checksum/storage policy.
11. Module test suite and HTTP/integration verification.
12. Final independent review.

## 14. Risks

- `ownerId` has no declared referential integrity.
- Storage provider and retention policy are undecided.
- No schema support for versions, attachments, metadata, or document classification.
- Signed URL and download authorization are unspecified.
- No document permissions exist.
- Introducing workflows may require schema/migration decisions outside this inventory.

## 15. Next Phase

`DOCUMENTS FOUNDATION`: define contracts, safe DTO policy, validation boundary, storage adapter contract, and tenant/security rules without implementing business workflows prematurely.

## Inventory Decision

`DOCUMENTS MODULE INVENTORY: COMPLETED`
