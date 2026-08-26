# Aid Requests Foundation

## Executive Summary

Established the Aid Requests architectural foundation only. No endpoint, CRUD workflow, transition logic, Prisma schema, migration, frontend, or Firebase code was changed.

## Contracts and DTOs

Added shared types for create/update input, summary/detail/status DTOs, assignment, financial and board placeholders, and timeline events aligned with the existing Prisma model. Organization scope is explicit in create input and is intended to be supplied by authenticated context in future services.

## Schemas

Added strict Zod schemas for create, update, request ID, list query, search, status, assignment, approval, and payment. Pagination and sorting are bounded; monetary inputs accept non-negative decimal text with at most two decimal places. Unknown fields are rejected. These schemas are validation foundations, not active endpoints.

## Repository and Service Interfaces

Added typed interfaces for CRUD, listing/search, lifecycle, assignment, financial review, board review, approval, rejection, and payment operations. They contain no implementation or business logic and remain unreachable until later workflow phases.

## Workflow State Foundation

Defined the Prisma-aligned states: `DRAFT`, `PENDING_REVIEW`, `FIELD_INSPECTION`, `FINANCIAL_REVIEW`, `BOARD_APPROVAL`, `APPROVED`, `PAID`, `ARCHIVED`, and `REJECTED`. Initial state is `DRAFT`; transition rules are intentionally deferred.

## Multi-Tenant and Sensitive Data Policy

Future operations must require `organizationId`, verify the Beneficiary belongs to the same tenant and is eligible under the then-current policy, and scope Budget, Board, Meeting, Document, and Project relations by tenant. Financial amounts, internal notes, rejection reasons, board notes, beneficiary references, and payment data are classified as sensitive and require explicit DTO/permission handling in later workflows.

## Permission Foundation

Added catalog entries for view/create/update/assign/review/financial-review/approve/reject/pay/archive and sensitive-data access. No routes are bound yet; high-risk financial and approval permissions retain dual-approval metadata.

## Audit and Error Contracts

The foundation reserves request lifecycle audit events and standard error identifiers (`REQUEST_NOT_FOUND`, `INVALID_REQUEST_STATE`, `BENEFICIARY_NOT_FOUND`, `DUPLICATE_REQUEST`, `INVALID_ASSIGNMENT`, `INVALID_APPROVAL`, `PAYMENT_NOT_ALLOWED`) for later implementation. No audit writes were added.

## Tests Added

Added three Foundation tests covering states, dedicated permission catalog entries, strict schemas, defaults, and unknown-field rejection. No CRUD or workflow tests were added.

## Validation Results

Prisma validate: 0. TypeScript: 0. Lint: 0. Foundation tests: 3/3 passed, exit code 0. Build: 0. No schema or migration changes.

## Remaining Workflows

Foundation review must precede Create, Details, Update, List/Search, lifecycle, status transitions/history, assignment, inspection, eligibility, financial review, board approval, rejection, payment, duplicate check, documents, notifications, and full integration testing.

## Final Decision

AID REQUESTS FOUNDATION: PASSED
