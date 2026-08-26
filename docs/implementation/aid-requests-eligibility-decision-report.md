# Aid Requests Eligibility, Approval & Rejection

## Executive Summary

Implemented eligibility decision, administrative approval, and rejection endpoints only. Financial review, budget reservation, Board integration, payment, documents, notifications, and timeline remain deferred.

## Eligibility Review and Decision

`POST /api/v2/aid-requests/:id/eligibility` accepts strict `ELIGIBLE`, `NOT_ELIGIBLE`, or `NEEDS_MORE_INFORMATION` plus bounded notes. It requires the request to be in `FINANCIAL_REVIEW` (the state reached after field inspection in the current matrix). `NOT_ELIGIBLE` transitions to `REJECTED`; eligible decisions remain at the financial-review gate for later financial processing; additional information is recorded without transition.

## Approval Policy

`POST /api/v2/aid-requests/:id/approve` uses `approve_aid_requests` and permits only the current `FINANCIAL_REVIEW` state. It transitions to `APPROVED` as an administrative approval only; it does not approve an amount, reserve budget, create a Board decision, or authorize payment.

## Rejection Policy

`POST /api/v2/aid-requests/:id/reject` requires a non-empty bounded reason and uses `reject_aid_requests`. Paid, archived, rejected, or approved requests cannot be rejected. Reasons are redacted in audit payloads.

## Atomicity, Tenant Isolation, and RBAC

Repository status changes use the current-state predicate and organization scope, producing conflict on concurrent mismatch. History records are tenant-scoped. Routes use separate eligibility, approve, and reject permissions; no general update permission is reused.

## Separation of Duties and Board Dependency

No actor-history fields exist to enforce creator/reviewer separation completely; the limitation is documented rather than solved with schema changes. Board review and financial approval remain deferred until their modules are ready.

## Audit and Sensitive Data

Eligibility, approval, and rejection use existing audit infrastructure with actor, request, tenant, transition, and decision metadata. Notes and rejection reasons are not logged in raw form; no payment or beneficiary sensitive data is returned.

## Tests and Validation

Eligibility/approval/rejection tests: 3 passed. Full focused Aid Requests suite: 25 passed. TypeScript: 0. Lint: 0. Prisma validate: 0. Build: 0.

## Remaining Workflows

Financial review, budget reservation, Board review/decision, payment, financial transactions, documents, notifications, and standalone timeline remain out of scope.

## Final Decision

AID REQUESTS ELIGIBILITY, APPROVAL & REJECTION: PASSED
