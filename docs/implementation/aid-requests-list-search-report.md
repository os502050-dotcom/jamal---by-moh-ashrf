# Aid Requests List & Search

## Executive Summary

Implemented one mounted, tenant-scoped `GET /api/v2/aid-requests` endpoint supporting listing and bounded search through query parameters.

## Pagination, Filters, and Sorting

Strict query validation supports page/limit (defaults 1/20, maximum 100), optional normalized search text, status, archived flag, `createdAt`/`updatedAt`/`requestedAmount` sorting, and asc/desc order. Pagination, filtering, ordering, and count execute in the database transaction; no in-memory slicing is used.

## Repository and Tenant Isolation

All predicates include `organizationId`. Archived requests are excluded by default (`archived=false`); explicit archived inclusion is supported by the foundation query contract. Count uses the same tenant/filter predicate. Results select only summary fields and do not load relations or profiles.

## Summary DTO and RBAC

The service returns only id, organizationId, beneficiaryId, status, requestedAmount, and timestamps. It excludes reasons, approved amounts, payment, board, audit, metadata, and beneficiary relations. The route requires authentication and `view_aid_requests`; no `manage_users` fallback exists.

## Tests and Validation

List tests: 3 passed. Combined Aid Requests tests: 19 passed. TypeScript: 0. Lint: 0. Prisma validate: 0. Build: 0. Tests cover safe summary mapping, tenant forwarding, defaults, maximum limit, invalid sort, unknown filters, and unauthenticated access.

## Remaining Workflows

Lifecycle, status, assignment, inspection, eligibility, finance, board, approval, payment, timeline, documents, and notifications remain out of scope.

## Final Decision

AID REQUESTS LIST & SEARCH: PASSED
