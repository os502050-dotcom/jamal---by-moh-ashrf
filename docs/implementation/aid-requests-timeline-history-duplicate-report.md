# Aid Requests Timeline, History & Duplicate Detection

## Executive Summary

Added tenant-scoped Timeline/History read services and a duplicate-check endpoint using only existing Aid Request and WorkflowHistory data. Payment remains outside this phase and is still BLOCKED BY ENVIRONMENT.

## Files Modified

- `server-v2/src/modules/aid-requests/repository.ts`
- `server-v2/src/modules/aid-requests/service.ts`
- `server-v2/src/modules/aid-requests/controller.ts`
- `server-v2/src/modules/aid-requests/routes.ts`
- `server-v2/src/modules/aid-requests/schemas.ts`

## Timeline Design

Timeline events are sourced from tenant-scoped `workflow_history`, ordered ascending by `createdAt`, and mapped to a safe event DTO. No events are invented; only recorded status transitions are exposed.

## History Design

`GET /api/v2/aid-requests/:id/history` uses the same safe timeline DTO: event, occurredAt, actorUserId when present, previousStatus, newStatus, and reason. Full audit payloads and Prisma relations are never returned.

## Duplicate Policy

A request is duplicate when the same beneficiary has an existing request in any active workflow state. `REJECTED`, `PAID`, and `ARCHIVED` requests do not block a new request. No unsupported request type, category, or time-window matching was invented because those fields do not exist in the current AidRequest model.

## Repository

Timeline and duplicate queries include `organizationId` and use limited selects. Duplicate detection uses a single tenant-scoped query; no id-only lookup or N+1 query was introduced.

## Service

Services enforce authentication, verify request existence within the tenant, map safe DTOs, and normalize not-found behavior. Duplicate checks return only `isDuplicate` and a minimal id/status/date summary.

## RBAC

Timeline and History use the existing `view_aid_requests` permission. Duplicate Check uses the existing `create_aid_requests` permission; no new permission catalog entries were created.

## Multi-Tenant

All repository predicates include the authenticated organization. Cross-tenant requests resolve as not found and cannot be inferred through Timeline, History, or Duplicate Check.

## Sensitive Data

No beneficiary profile, payment data, financial notes, hidden audit metadata, or raw Prisma models are returned.

## Audit

Reads do not create audit events or duplicate existing events; Timeline reflects the existing WorkflowHistory records only.

## Error Handling

Authentication, not-found, validation, and repository errors use existing middleware handling without database details or stack traces.

## Tests

The existing Aid Requests suite passed: 9 test files and 31 tests. No PostgreSQL live probe was possible because the local payment/test database environment remains unavailable.

## Live Verification

Focused unit validation passed. PostgreSQL integration was not run; Payment remains BLOCKED BY ENVIRONMENT and was not changed by this phase.

## Conservative Fixes

No Prisma schema, migration, payment, budget, notification, document, board, frontend, or Firebase changes were made.

## Commands Executed

- `npm.cmd run typecheck` — 0
- `npm.cmd run lint` — 0
- `npm.cmd run prisma:validate` — 0
- Aid Requests focused tests — 31 passed

## Validation Results

TypeScript, lint, Prisma validation, and all existing Aid Requests focused tests passed.

## Remaining Blockers

Payment remains **BLOCKED BY ENVIRONMENT**. Dedicated Timeline/History HTTP integration tests and live PostgreSQL tests remain dependent on the unavailable test database.

## Final Decision

`AID REQUESTS TIMELINE, HISTORY & DUPLICATE DETECTION: BLOCKED BY ENVIRONMENT` — implementation completed; TypeScript, lint, Prisma validation, and existing Aid Requests tests passed. PASSED cannot be declared solely because the required dedicated Repository/Service/HTTP tests and PostgreSQL integration environment are unavailable. No known execution errors exist in the current code.
