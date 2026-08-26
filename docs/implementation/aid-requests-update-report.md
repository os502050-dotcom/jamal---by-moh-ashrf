# Aid Requests Update

## Executive Summary

Implemented the single partial-update workflow at `PATCH /api/v2/aid-requests/:id`, protected by authentication and `update_aid_requests`.

## Partial Update and Field Mutability

Only `requestedAmount` (positive decimal) and `reason` are writable in this phase. The strict schema rejects empty bodies, unknown fields, organization/beneficiary injection, status, approval, payment, assignment, board, timestamp, deletion, and audit fields. The body is passed through an allowlist, never directly to Prisma.

## Repository and Tenant Isolation

The repository updates with `id`, `organizationId`, and `status != ARCHIVED`, then reads back through the same tenant predicate and limited select. Cross-tenant and missing requests are indistinguishable as 404. Archived requests cannot be updated.

## Service, RBAC, and Audit

The service performs existence checks, partial update, safe DTO mapping, and optional existing audit recording with actor, request, tenant, changed fields, and before/after values. No transition or financial workflow is invoked. Route authorization uses only `update_aid_requests`.

## Archived Policy and Sensitive Data

Archived requests are protected and return a conflict only if reached after an active lookup; the current repository policy normally treats them as not found. Responses exclude relations, payment fields, board fields, and raw Prisma data. Audit values are limited to editable fields.

## Tests and Validation

Update tests: 3 passed. Combined Aid Requests foundation/create/details/update tests: 16 passed. TypeScript: 0. Lint: 0. Prisma validate: 0. Build: 0. No schema, migration, frontend, or Firebase changes.

## Remaining Workflows

List/Search, lifecycle, status transitions, assignment, inspection, eligibility, finance, board, approval, rejection, payment, timeline, documents, and notifications remain out of scope.

## Final Decision

AID REQUESTS UPDATE: PASSED
