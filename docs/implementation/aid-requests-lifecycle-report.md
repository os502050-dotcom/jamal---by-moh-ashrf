# Aid Requests Lifecycle

## Executive Summary

Implemented Archive and Restore only for Aid Requests. The lifecycle uses the existing `status` enum because Prisma has no `archivedAt` field. No hard-delete endpoint exists.

## Endpoints and Delete Policy

- `POST /api/v2/aid-requests/:id/archive` protected by `archive_aid_requests`.
- `POST /api/v2/aid-requests/:id/restore` protected by `restore_aid_requests`.

Delete means archive by policy; physical deletion is prohibited to preserve restrictive beneficiary/history/financial relations.

## Archive and Restore Policy

Archive changes only status to `ARCHIVED` and is tenant-scoped. Restore changes only `ARCHIVED` to the safe fixed state `DRAFT`, matching the security foundation decision because previous status is not persisted. Repeated or cross-tenant operations return the same not-found contract. No Status Engine or other workflow transition was added.

## Archived Behavior

Details excludes archived requests, List excludes them by default, and Update cannot modify them. The lifecycle repository uses atomic `updateMany` predicates containing both organization and request ID.

## RBAC, Audit, and Safety

Routes use dedicated archive/restore permissions. Existing optional audit logging records actor, tenant, request, previous state, new state, and timestamp without sensitive data. No hard delete or cascade behavior was introduced.

## Tests and Validation

Lifecycle tests: 3 passed. Full Aid Requests focused suite: 22 passed. TypeScript: 0. Lint: 0. Prisma validate: 0. Build: 0.

## Remaining Workflows

Status transitions, assignment, inspection, eligibility, finance, board, approval/rejection, payment, timeline, documents, and notifications remain out of scope.

## Final Decision

AID REQUESTS LIFECYCLE: PASSED
