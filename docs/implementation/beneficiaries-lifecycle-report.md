# Beneficiaries Lifecycle

## Executive Summary

Implemented the Beneficiary lifecycle workflow using the existing `deletedAt` soft-delete policy. Archive is the primary lifecycle operation; DELETE is an explicit alias for archive and no hard-delete endpoint exists.

## Lifecycle Policy and Endpoints

- `POST /api/v2/beneficiaries/:id/archive` — archive.
- `DELETE /api/v2/beneficiaries/:id` — archive alias, not physical deletion.
- `POST /api/v2/beneficiaries/:id/restore` — restore an archived record.

All routes use authentication and dedicated `archive_beneficiaries`, `delete_beneficiaries`, or `restore_beneficiaries` permissions.

## Tenant Isolation

Archive and restore repository predicates include both `id` and `organizationId`; active and archived lookups are distinct. Cross-tenant records therefore resolve as not found.

## Archive and Restore Behavior

Archive sets only `deletedAt` and excludes the record from existing Details, List, and Update queries. Restore accepts archived records only and clears `deletedAt`. Restore uniqueness conflicts are mapped to 409. Repeated or invalid transitions return not found under the current fail-closed policy.

## Delete Policy and Relation Protection

No hard delete is implemented. This avoids orphaning `AidRequest` records and preserves the schema’s restrictive relationship policy. Consequently, relation conflict handling is delegated to the existing soft-delete model.

## Audit

The existing audit logger receives `BENEFICIARY_ARCHIVED` and `BENEFICIARY_RESTORED` events with actor, beneficiary, organization, state transition, and timestamp; no sensitive values are recorded.

## Validation Results

TypeScript exit code 0; lint exit code 0; Prisma validate exit code 0; focused Beneficiaries tests 9/9, exit code 0; build exit code 0. No schema, migration, frontend, or Firebase changes were made.

## Remaining Workflows

Status, duplicate check, family members, attachments, eligibility, and aid-request workflows remain out of scope.

## Final Decision

BENEFICIARIES LIFECYCLE: PASSED
