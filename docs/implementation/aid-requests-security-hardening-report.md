# Aid Requests Security & Permissions Hardening

## Executive Summary

Stabilized the Aid Requests security foundation without exposing routes or implementing workflows. The module now has explicit permission mapping, a reviewable state-transition policy, restore policy, field mutability rules, tenant rules, sensitive-field classification, and separation-of-duties declarations.

## Permission Catalog and Workflow Matrix

The catalog contains dedicated permissions for view, create, update, assign, inspection, eligibility review, financial review, board review, approve, reject, pay, archive, restore, and sensitive-data access. No Aid Requests route is mounted and no workflow uses `manage_users`. Financial review, approval, board review, payment, archive, and restore retain high/critical sensitivity and dual-approval metadata where applicable.

## Separation of Duties

Policy declarations prohibit creator self-approval, financial reviewer self-payment, field inspector final approval, financial reviewer board approval, and payer modification of the approved amount. Enforcement is deferred to workflow services; no role hierarchy was invented.

## State Transition Policy

The matrix permits only: DRAFT→PENDING_REVIEW; PENDING_REVIEW→FIELD_INSPECTION/REJECTED; FIELD_INSPECTION→FINANCIAL_REVIEW/REJECTED; FINANCIAL_REVIEW→BOARD_APPROVAL/APPROVED/REJECTED; BOARD_APPROVAL→APPROVED/REJECTED; APPROVED→PAID/ARCHIVED; PAID→ARCHIVED. PAID, ARCHIVED, and REJECTED are final. Dangerous transitions such as DRAFT→PAID, REJECTED→PAID, ARCHIVED→APPROVED, and PAID→FINANCIAL_REVIEW are absent. No transition engine was implemented.

## Restore Policy

Because the current model stores no previous status separately, restore has a deterministic safe target of `DRAFT`. It is a policy only; no Restore workflow or schema field was added.

## Field Mutability Matrix

Future general Update may edit only draft-safe business fields. `organizationId`, `beneficiaryId` after workflow start, `status`, `approvedAmount`, payment fields, approval/rejection actors, assignment, board fields, timestamps, and audit fields are immutable through general Update. Financial and governance fields require their dedicated workflows.

## Sensitive Data Policy

Requested/approved amounts, beneficiary references, reasons, internal/board/rejection notes, payment fields, and document metadata are sensitive. List and summary DTOs must exclude them by default; details/review DTOs require the dedicated sensitive permission. Audit must redact national IDs, payment secrets, raw documents, and sensitive notes.

## Relationship and Integrity Policies

Beneficiary existence, same-tenant ownership, active/non-archived status, and all future Budget, Board, and Document relations must be tenant-scoped. Requested and approved amounts must be positive; approved amount cannot exceed requested amount; payment requires approval, is idempotent, and cannot exceed approval. Currency/payment fields absent from Prisma are explicitly deferred rather than invented.

## Route Security Foundation

`server-v2/src/modules/aid-requests/routes.ts` remains an empty route descriptor and is not mounted. No half-implemented handler is reachable.

## Tests Added

Foundation/security tests now cover dedicated permissions, absence of `manage_users` in the policy map, strict schemas and positive monetary values, dangerous-transition rejection, immutable fields, and deterministic restore policy. Seven tests passed.

## Deferred Integrations

Budget and transaction integrity are required before financial review/payment. Board and Governance relations are required before board approval. Documents/Storage are required before inspection attachments. Notifications and frontend Firebase migration remain deferred.

## Validation Results

TypeScript 0; lint 0; Prisma validate 0; security/foundation tests 7/7; build 0. No Prisma schema, migration, frontend, or Firebase changes.

## Final Readiness Assessment

The unit is ready to begin Create implementation without another security redesign, while all workflow logic remains intentionally unimplemented.

`AID REQUESTS SECURITY HARDENING: PASSED`
