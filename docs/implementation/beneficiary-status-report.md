# Beneficiary Status

## Executive Summary

Implemented a dedicated tenant-scoped status workflow. General Beneficiary Update does not accept `status`; status changes use the dedicated route only.

## Existing Status Model and Allowed Values

The Prisma model uses the existing `RecordStatus` enum. The module contract permits `ACTIVE`, `INACTIVE`, `PENDING`, `APPROVED`, `REJECTED`, `CANCELLED`, and `EXPIRED`; no new values or schema changes were introduced. Creation defaults to `ACTIVE`.

## Transition Policy

Any transition between the existing allowed values is accepted, while submitting the current value is idempotent and performs no write or audit event. Invalid values are rejected. Archived records are not returned by the repository’s active lookup and therefore cannot be changed; Restore must occur first.

## Endpoint and Permission

`PATCH /api/v2/beneficiaries/:id/status` uses authentication and the existing dedicated Beneficiaries management permission (`update_beneficiaries`), without `manage_users`.

## Repository Tenant Scope

The status update predicate includes `id`, `organizationId`, and `deletedAt: null`, and writes only `status`. Cross-tenant and archived records are treated as not found.

## Service, Audit, and DTO

The service validates the requested status, preserves all other fields, returns only `{id,status}`, and records `BENEFICIARY_STATUS_CHANGED` with actor, tenant, previous/new status, and timestamp. No profile or national ID is logged.

## Validation Results

TypeScript exit code 0; lint exit code 0; Prisma validate exit code 0; focused Beneficiaries tests 9/9, exit code 0; build exit code 0. No schema, migration, frontend, or Firebase changes were made.

## Remaining Workflows

Duplicate check, attachments, eligibility, and aid-request workflows remain out of scope.

## Final Decision

BENEFICIARY STATUS: PASSED
