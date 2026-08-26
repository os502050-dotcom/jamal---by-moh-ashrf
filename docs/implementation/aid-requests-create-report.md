# Aid Requests Create

## Executive Summary

Implemented the single Create Aid Request workflow. The endpoint is mounted at `POST /api/v2/aid-requests`, protected by authentication and `create_aid_requests`, and does not expose any other Aid Requests workflow.

## Request Contract and Validation

The strict create schema accepts only `beneficiaryId`, positive `requestedAmount`, and optional trimmed `reason`. It rejects status, organization, approval, payment, assignment, audit, and unknown fields. The service always sets initial status to `DRAFT`.

## Beneficiary Validation and Tenant Isolation

The repository looks up the Beneficiary with both `organizationId` and `id`, excludes deleted records, and selects only `id` and `status`. Non-active, missing, or cross-tenant beneficiaries return the same not-found contract. Organization scope comes exclusively from authenticated context.

## Duplicate Active Request Policy

An active duplicate is any request for the same beneficiary in the same organization whose status is not `REJECTED`, `PAID`, or `ARCHIVED`. Final states do not block a new request. The pre-check is tenant-scoped; the existing schema has no active-request unique constraint, so a concurrent race remains a documented limitation and is mapped if a database uniqueness error occurs.

## Repository and Service

Only create, beneficiary ownership lookup, and bounded active-duplicate lookup were implemented. The create select is limited to safe request fields; no relations, profile, payment, or internal metadata are returned. No Details, Update, List, Search, Status, Assignment, Approval, or Payment logic was added.

## RBAC and Audit

The route uses only `create_aid_requests`. Audit uses the existing optional logger with actor, request, beneficiary, organization, initial status, and timestamp; no national ID, profile, payment, or sensitive notes are recorded. The sink is optional according to the existing architecture.

## Tests and Validation

Create tests: 3 passed. Foundation tests: 7 passed. TypeScript: 0. Lint: 0. Prisma validate: 0. Build: 0. Tests cover successful Draft creation, tenant beneficiary rejection, duplicate conflict, strict mass-assignment rejection, positive amount validation, and audit invocation.

## Live Verification

No live PostgreSQL HTTP probe was run because the environment does not expose a configured production/test database in this task. The route and service are compiled and unit-tested; no probe files were created.

## Remaining Workflows

Details, Update, List/Search, lifecycle, status transitions, assignment, inspection, eligibility, financial review, board review, approval, rejection, payment, timeline, documents, and notifications remain out of scope.

## Final Decision

AID REQUESTS CREATE: PASSED
