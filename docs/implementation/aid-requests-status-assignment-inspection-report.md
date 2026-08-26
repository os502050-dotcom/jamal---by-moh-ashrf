# Aid Requests Status, Assignment & Field Inspection

## Executive Summary

Implemented the initial operational stage for status progression, assignment, reassignment through the same assignment action, and field inspection start/complete. Financial review, board review, approval, rejection, payment, documents, notifications, and timeline APIs remain out of scope.

## Status and Transition Policy

Dedicated status route: `PATCH /api/v2/aid-requests/:id/status`. Only `DRAFT→PENDING_REVIEW`, `PENDING_REVIEW→FIELD_INSPECTION`, and `FIELD_INSPECTION→FINANCIAL_REVIEW` are executable. Direct paid/approved/rejected/financial jumps are rejected. Updates use the expected current status predicate to reduce concurrent-state races.

## Assignment and Reassignment

`PATCH /api/v2/aid-requests/:id/assignment` validates the target user by organization, active status, and non-deleted state, then creates a tenant-scoped WorkflowTask. Assignment and reassignment are audited; same-user idempotency is not specially collapsed because the current model has no unique active-task contract.

## Field Inspection

`POST /api/v2/aid-requests/:id/inspection/start` moves a pending-review request into field inspection. `POST /api/v2/aid-requests/:id/inspection/complete` validates bounded notes/result and moves an inspection request to `FINANCIAL_REVIEW`. Inspection notes are not persisted because Prisma has no supported inspection field; this limitation is explicit and no schema was changed.

## RBAC, Tenant Isolation, and Audit

Routes use dedicated `update_aid_requests`, `assign_aid_requests`, and `inspect_aid_requests` permissions. Repository status predicates include organization, request ID, and expected state. Assignee lookup includes organization, ID, active status, and non-deleted condition. Audit events redact sensitive data and include actor, request, tenant, state/assignee changes, and timestamp.

## Tests and Validation

Status/assignment/inspection tests: 3 passed. Full focused Aid Requests suite: 25 passed. TypeScript: 0. Lint: 0. Build: 0. No Prisma schema, migration, frontend, or Firebase changes.

## Remaining Workflows

Eligibility, financial review, board review, approval/rejection, payment, documents, notifications, and independent timeline remain out of scope.

## Final Decision

AID REQUESTS STATUS, ASSIGNMENT & FIELD INSPECTION: PASSED
