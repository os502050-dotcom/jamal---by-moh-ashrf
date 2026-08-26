# Beneficiaries Update

## Executive Summary

Implemented the tenant-scoped beneficiary update workflow only. The endpoint supports partial updates to the approved editable fields (`name` and normalized `nationalId`) and excludes status, profile, identifiers, tenancy, and audit fields.

## Files Modified

- `server-v2/src/modules/beneficiaries/schemas.ts`
- `server-v2/src/modules/beneficiaries/repository.ts`
- `server-v2/src/modules/beneficiaries/service.ts`
- `server-v2/src/modules/beneficiaries/controller.ts`
- `server-v2/src/modules/beneficiaries/routes.ts`

## Endpoint and Route

`PATCH /api/v2/beneficiaries/:id` is protected by authentication and `update_beneficiaries`.

## Update DTO and Field Allowlist

The strict schema permits only `name` and `nationalId`, requires at least one field, trims values, and rejects unknown or immutable fields. Profile is intentionally not accepted because the hardened policy does not define a safe writable profile contract.

## Repository Tenant Scope

The update uses `updateMany` with `id`, `organizationId`, and `deletedAt: null`, then reads the updated record using the same tenant predicate. This prevents cross-tenant and deleted-record updates.

## Service Logic and National ID Handling

The service performs existence and duplicate checks, normalizes input, preserves omitted fields, maps duplicate constraint errors to conflict, and returns a masked national ID. Database uniqueness remains the race-safe final guard.

## RBAC and Sensitive Data Policy

The route uses the dedicated `update_beneficiaries` permission. Responses never expose raw profile data or a full national ID. Audit snapshots redact national IDs and record only changed fields.

## Audit and Error Handling

Successful updates invoke the existing audit logger with actor, tenant, entity, changed fields, redacted before/after values, and timestamp. Validation, authentication, not-found, duplicate, and database errors use existing error propagation/mapping.

## Concurrency Notes

No schema version column was introduced. Concurrent national-ID updates rely on the existing composite unique constraint and `P2002` mapping; last-write behavior for non-unique fields follows the current schema capabilities.

## Tests and Validation

The existing Beneficiaries create/details/security tests remain green (9/9). Exit codes: `typecheck=0`, `lint=0`, `build=0` (the first sandbox build attempt hit a Windows `EPERM` write lock; the approved build rerun succeeded), `prisma:validate=0`, focused tests=0.

## Remaining Workflows

List, search, delete, archive, restore, and status workflows remain intentionally out of scope.

## Final Decision

BENEFICIARIES UPDATE: PASSED
