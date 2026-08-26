# Aid Requests Module Inventory

## Executive Summary

The new `server-v2` Aid Requests module is a scaffold only. Its router exports an empty routes array, its controller/service/repository are empty interfaces, and it is not mounted by `src/routes/index.ts`. The production data model and most behavior currently live in the legacy Firebase/Firestore frontend path. No Aid Requests CRUD or workflow is reachable through the new backend.

## Files Reviewed

- `server-v2/src/modules/aid-requests/{routes,controller,service,repository,schemas,types,index}.ts`
- `server-v2/src/routes/index.ts`
- `server-v2/prisma/schema.prisma`
- `server-v2/tests/database.test.ts`
- `src/types.ts`, `src/services/workflow/WorkflowEngine.ts`, `src/lib/workflow/*`
- `src/components/assistance/*`, `src/context/SyncContext.tsx`, `firestore.rules`

## HTTP Reachability and Current Architecture

`routes.ts` is `routes = [] as const`; no controller is wired to a service or repository. `src/routes/index.ts` mounts auth, users, and beneficiaries only; there is no Aid Requests mount or base path. Therefore no new-backend endpoint is reachable and no Prisma query is executed by this module. The active user-facing implementation is Firebase/Firestore under organization-scoped `aidRequests` collections.

## Data Model Inventory

Prisma `AidRequest` contains: `id` (UUID), required `organizationId`, required `beneficiaryId`, `status` (`AidRequestStatus`, default `DRAFT`), required `requestedAmount` Decimal(18,2), optional `approvedAmount` Decimal(18,2), optional `reason`, `createdAt`, and `updatedAt`. Relations are Organization, Beneficiary (`Restrict` delete), status history, workflow tasks, and financial transactions. Index: `(organizationId,status,createdAt)`.

`AidRequestStatusHistory` stores request ID, optional from status, to status, actor, reason, timestamp, and restrict relation. There are no Prisma fields for branch, category, priority, assignment reviewer, rejection actor/reason, approval timestamps, paid timestamp, archive timestamp, currency, attachments, or comments. Those concepts exist in legacy UI types or are absent.

## Workflow Matrix

| Workflow | Status | Files / Evidence | Dependencies | Security risk | Financial risk | Recommended next action |
|---|---|---|---|---|---|---|
| Create request | Legacy Only | `RequestModals.tsx`, Firestore rules | Beneficiary, Users | High | High | Foundation then tenant-scoped Create |
| Details | Legacy Only | Requests components | Beneficiary | High | Medium | Foundation Details |
| Update | Legacy Only | `RequestModals.tsx` Firestore writes | Auth, Beneficiary | High | High | Define immutable/state fields first |
| List/Search | Legacy Only | `useAidRequestsData`, dashboard | Organization | High | Medium | Tenant-scoped query design |
| Delete/Archive/Restore | Legacy Only / incomplete | `RequestsList.tsx` delete | Governance, relations | Critical | High | Lifecycle policy; prefer archive |
| Status management | Partially Implemented (legacy engine) | `WorkflowEngine.ts`, `serverTransition.ts` | Users, governance | Critical | Critical | Foundation state machine and history |
| Assignment | Legacy Only | workflow/UI references | Users, Tasks | High | Medium | Assignment workflow after Foundation |
| Field inspection | Legacy Only | `inspectionApproval` and UI | Documents, Users | High | Medium | Define inspection model |
| Eligibility review | Legacy Only | compliance/workflow helpers | Beneficiary, Projects | High | High | Requires Eligibility design |
| Financial review | Legacy Only | `financeApproval`, dashboards | Budget, Transactions | Critical | Critical | Budget/transaction contracts first |
| Board review/approval | Legacy Only | committee fields, governance UI | Board, Meetings, Governance | Critical | Critical | Board module readiness first |
| Rejection | Legacy Only | workflow engine/UI | Audit, history | High | Medium | Status foundation |
| Payment | Legacy Only | payment fields and finance helpers | Budget, FinancialTransaction | Critical | Critical | Financial layer and idempotency |
| Archiving | Missing in new backend | no Prisma archivedAt; legacy delete exists | Documents, finance | Critical | High | Lifecycle decision; no hard delete |
| Timeline/history | Partially represented | Prisma history model; legacy timeline | Audit, workflow | High | Medium | Implement append-only history |
| Comments/notes | Legacy Only | reason/committeeNotes legacy | Audit | Medium | Low | Contract decision |
| Attachments/documents | Legacy Only | Firebase Storage and pending attachments | Documents, Storage | High | Medium | Documents module first |
| Notifications | Legacy Only | notification helpers/UI | Notifications | Medium | Low | Defer until events defined |
| Audit | Missing new module integration | generic Audit exists, no request hooks | Audit | High | Medium | Audit integration with transitions |
| Duplicate check | Missing | no request repository/service | Beneficiary policy | High | High | Foundation policy and unique strategy |
| Beneficiary relation | Schema only | required FK with Restrict | Beneficiaries | High | High | Validate tenant and active beneficiary |
| Budget relation | Missing direct relation | financial transaction models only | Budgets | Critical | Critical | Budget design before finance |
| Seasonal project | Missing | no AidRequest FK | Projects | Medium | High | Decide schema requirement |
| Board decision | Missing direct relation | no FK | Board/Governance | Critical | Critical | Board model first |
| Import/Export | Missing | no backend implementation | all modules | High | High | Defer |

## Status and Transition Review

Prisma uses an enum: `DRAFT`, `PENDING_REVIEW`, `FIELD_INSPECTION`, `FINANCIAL_REVIEW`, `BOARD_APPROVAL`, `APPROVED`, `PAID`, `ARCHIVED`, `REJECTED`. The legacy `AidStatus` has additional aliases/states such as New, UnderReview, Finance, Disbursement, and Closed. `WorkflowEngine.ts` contains transition rules and role/amount checks, but it is frontend/legacy logic and is not connected to Prisma. The new backend has no transition enforcement, terminal-state enforcement, or history writes.

## Beneficiary Relation

`beneficiaryId` is required and has a restrictive FK. The schema prevents orphan deletion but there is no new-backend service that verifies the beneficiary belongs to the request organization or is active. Existing Beneficiary archive behavior therefore requires an explicit Foundation policy for existing requests. No duplicate request constraint exists.

## Multi-Tenant Isolation

The Prisma model has `organizationId` and an index, but no implemented Aid Requests queries. New-backend workflows are therefore not implemented/safe. Legacy Firestore is nested under `organizations/{organizationId}/aidRequests` and rules check organization membership, but frontend sync and legacy paths require separate security review. Budget/project/board cross-tenant checks have no Aid Requests implementation.

## RBAC and Permissions

Legacy permissions include `create_aid_requests`, `delete_aid_requests`, and `approve_aid_requests` in `firestore.rules` and frontend types. The server catalog has no implemented Aid Requests bindings or route guards. Permissions for view, update, assignment, review, finance, pay, archive, and sensitive data require Foundation decisions; none should be added during inventory.

## Validation Review

New backend schemas are an empty object. There is no validation for beneficiary, amount, reason, status, priority, dates, currency, assignment, rejection, pagination, sorting, or unknown fields. Legacy UI validation is distributed across components and does not constitute a server contract.

## Financial Integrity

Prisma has `requestedAmount`, optional `approvedAmount`, and relations to `FinancialTransaction`; no currency, reservation, commitment, payment idempotency, or double-payment guard is present on AidRequest. Approval/payment integrity is not implementable safely before Budget, transaction, and idempotency foundations.

## Board, Governance, Documents, and Notifications

There is no direct Prisma BoardDecision or Meeting relation. Board/committee values are legacy fields or UI concepts. Attachments use Firebase Storage/pending attachment flows; Documents is a separate scaffold and must precede migration. Notifications are legacy/event helpers only; no request event integration exists.

## Audit and Timeline

Prisma status history is distinct from the generic Audit Log and from the legacy in-document timeline. No new-backend request hooks write any of them. A future implementation must keep business timeline, append-only status history, and security audit as separate concerns.

## Delete and Archive Policy

There is no `deletedAt` or `archivedAt` on `AidRequest`. The Beneficiary relation is `Restrict`; hard delete could orphan workflow/financial history and must not be introduced. Archive policy is unresolved and should be defined in Foundation before CRUD.

## Duplicate Request Policy

No exact or potential duplicate policy exists in Prisma or the new module. Legacy behavior does not provide a server-enforced unique key for beneficiary/type/period or paid requests. This requires a business decision and likely schema/idempotency design.

## Test Inventory

No Aid Requests unit, repository, HTTP, transition, tenant, RBAC, payment, or approval tests exist in `server-v2`. `tests/database.test.ts` only asserts that the Prisma model is present. Legacy testing/diagnostics operate on in-memory frontend types and do not validate the new backend.

## Legacy Firebase Dependencies

Legacy implementation is distributed across `src/components/assistance/RequestsList.tsx`, `RequestModals.tsx`, dashboard/reporting components, `SyncContext.tsx`, workflow/governance helpers, and `firestore.rules`. It reads/writes `organizations/{orgId}/aidRequests/{requestId}`, uses Firebase Storage for attachments, queues sync operations, writes timelines, and performs status/payment-related UI actions. Firebase must remain until frontend migration and parity validation are complete.

## Dependencies and Blockers

| Dependency | CRUD | Workflow transitions | Assessment |
|---|---|---|---|
| Beneficiaries | Required | Required | Foundation is available; active/tenant verification still needed |
| Users/Auth | Required | Required | Available |
| Organizations | Required | Required | Available |
| Budgets/Transactions | Optional for draft CRUD | Blocking for finance/payment | Not ready for financial workflows |
| Documents/Storage | Optional for draft CRUD | Required for inspection | Not ready |
| Board/Meetings/Governance | Optional for draft CRUD | Blocking for board approval | Not ready |
| Notifications | Deferrable | Deferrable | Non-blocking initially |
| Audit | Required for production mutations | Required | Generic interface exists, no request integration |
| Seasonal Projects | Business-dependent | Required if seasonal workflow | No direct relation |

## Recommended Workflow Order

1. Aid Requests Foundation and contract review.
2. Independent architecture/security review.
3. Permission and tenant-isolation hardening.
4. Create, Details, Update, List/Search.
5. Lifecycle/archive policy.
6. Status enum/transition engine and append-only history.
7. Assignment and field inspection.
8. Eligibility review.
9. Budget reservation and financial review.
10. Board review/approval.
11. Approval/rejection.
12. Payment with transaction/idempotency controls.
13. Timeline/history and audit integration.
14. Duplicate request check.
15. Documents/attachments and notifications.
16. Full integration test suite and independent final review.

## Complexity and Risk Matrix

| Workflow group | Complexity | Security risk | Financial risk | Dependencies | Schema change | Tool |
|---|---|---|---|---|---|---|
| Foundation/CRUD | Medium | High | Medium | Auth, Beneficiary | Likely no initially | Codex |
| Status/history | High | Critical | High | Audit, Users | Possible | Claude review + Codex |
| Inspection/eligibility | High | High | High | Documents, Projects | Likely | Claude |
| Finance/payment | Critical | Critical | Critical | Budget, Transactions | Likely | Claude + database review |
| Board approval | Critical | Critical | High | Board, Governance | Likely | Claude |
| Duplicate check | High | High | High | Business policy | Possible | Claude review |
| Migration/integration tests | Critical | High | Critical | Firebase, frontend | N/A | Codex + QA |

## Validation Results

Read-only checks: Prisma validate 0, TypeScript 0, lint 0. Initial sandbox build encountered Windows `EPERM` output locks; the approved build rerun completed successfully with exit code 0. No source files, schema, migrations, frontend, or Firebase rules were modified.

## Final Readiness Assessment

Aid Requests is **NOT READY for production implementation**. It is a new-backend placeholder with a substantial legacy Firebase implementation. Foundation is the required next step; financial, board, document, and migration workflows are blocked until their dependencies and contracts are established.

`AID REQUESTS MODULE INVENTORY: PASSED`
