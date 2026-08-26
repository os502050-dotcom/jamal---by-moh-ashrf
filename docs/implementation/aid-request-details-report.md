# Aid Request Details

## Executive Summary

Implemented the single tenant-scoped details workflow at `GET /api/v2/aid-requests/:id`. It is mounted, authenticated, protected by `view_aid_requests`, validated, and returns a safe DTO only.

## Repository Query and Tenant Isolation

The repository uses one `findFirst` predicate containing both `id` and `organizationId`, and excludes `ARCHIVED` requests under the current policy. The select is limited to request fields; no full Prisma relations or beneficiary model are loaded. Cross-tenant and unknown IDs produce the same not-found result.

## Response and Sensitive Data Policy

Details returns request identity, tenant/beneficiary IDs, status, requested/approved amounts, reason, and timestamps. It does not return Prisma relations, profile, national ID, payment fields, board data, document metadata, or internal audit fields. Sensitive read permission is reserved for future expanded DTOs; the current details contract is the safe baseline.

## Archived Request Behavior

Archived requests are treated as not found and cannot bypass lifecycle policy through the details route.

## Audit Decision

Read-only details are not audited because the existing project audit pattern does not require ordinary reads; no new audit dependency was introduced.

## Tests and Validation

Details tests: 3 passed, covering safe DTO mapping, same not-found behavior for cross-tenant/unknown records, and authentication. Create/Foundation regression tests: 10 passed. TypeScript: 0. Lint: 0. Prisma validate: 0. Build: 0.

## Remaining Workflows

Update, List/Search, Lifecycle, Status, Assignment, Inspection, Eligibility, Financial Review, Board Review, Approval, Rejection, Payment, Timeline, Documents, and Notifications remain out of scope.

## Final Decision

AID REQUEST DETAILS: PASSED
