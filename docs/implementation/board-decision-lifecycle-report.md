# Board Decision Lifecycle Report

## 1. Scope

Implemented Board decision approval, rejection, and cancellation with centralized transition guards, final-state immutability, actor/tenant context, specialized RBAC, concurrency-safe mutations, and lifecycle audit events. No Aid Requests, payment, voting, quorum, attendance, minutes, notifications, frontend, or migration work was performed.

## 2. Files Reviewed

Reviewed the Board inventory, Foundation, and Board Members independent-review reports; every Board module layer; Prisma `BoardDecision`; permission catalog and effective-permission middleware; audit and actor foundations; route mounting; error mapping; and existing Board tests.

## 3. Files Modified

- `server-v2/src/modules/board/decision-state.ts`
- `server-v2/src/modules/board/types.ts`
- `server-v2/src/modules/board/schemas.ts`
- `server-v2/src/modules/board/errors.ts`
- `server-v2/src/modules/board/audit.ts`
- `server-v2/src/modules/board/repository.ts`
- `server-v2/src/modules/board/service.ts`
- `server-v2/src/modules/board/controller.ts`
- `server-v2/src/modules/board/routes.ts`
- `server-v2/tests/board-decision-lifecycle.test.ts`
- `server-v2/tests/board-decision-lifecycle-repository.test.ts`
- `server-v2/tests/board-decision-lifecycle-http.test.ts`
- `docs/implementation/board-decision-lifecycle-report.md`

No Prisma schema or migration was changed.

## 4. Lifecycle Transitions

The existing transition matrix remains the sole policy source. It was corrected to support the approved phase contract directly from `PENDING`:

- `PENDING → APPROVED`
- `PENDING → REJECTED`
- `PENDING → CANCELLED`

Existing explicit Foundation transitions remain supported, including `ACTIVE → APPROVED|REJECTED|CANCELLED` and `INACTIVE → ACTIVE|CANCELLED`. `APPROVED`, `REJECTED`, `CANCELLED`, and `EXPIRED` remain terminal with no outbound transitions.

## 5. Endpoints

| Method | Endpoint | Permission |
| --- | --- | --- |
| POST | `/api/v2/board/decisions/:id/approve` | `approve_board_decisions` |
| POST | `/api/v2/board/decisions/:id/reject` | `approve_board_decisions` |
| POST | `/api/v2/board/decisions/:id/cancel` | `manage_board_decisions` |

All routes use authentication first, validate the UUID and strict body, obtain actor/tenant only from auth context, and return the established response envelope with `requestId`.

## 6. Schemas

Approve accepts an empty strict object only. Reject requires a trimmed non-empty `reason` of at most 1000 characters. Cancel follows the same required-reason policy for an accountable cancellation. All schemas reject `organizationId`, `actorId`, client-selected `status`, `decidedAt`, and unknown fields. Invalid IDs and invalid reasons return the project validation contract (422).

## 7. Repository Concurrency Policy

The typed `transitionDecision` mutation uses `updateMany` with an exact predicate containing:

- `organizationId`
- decision `id`
- the expected current `status`

It writes only the target status and `decidedAt`, then fetches the result with `id + organizationId`. Zero affected rows return `null`; the service maps that to 409 `DECISION_CONCURRENTLY_MODIFIED`. Repository tests assert all predicates and prove no fetch occurs after a lost race. There are no id-only mutations or `any` casts.

## 8. Service Rules

Service resolves actor/tenant context, loads the current tenant-scoped decision, calls `assertDecisionTransition`, sets one transition timestamp, invokes the expected-state repository mutation, maps concurrency conflicts, emits audit only after success, and returns the existing safe decision DTO. Not-found and cross-tenant decisions share the same 404 response.

## 9. Separation of Duties

Approval and rejection require the distinct `approve_board_decisions` permission. General create/update/cancel operations require `manage_board_decisions`. HTTP tests prove that manage-only cannot approve and approve-only cannot use generic PATCH.

The Prisma model has no `createdBy`, so creator-versus-approver identity cannot be proven or enforced without a migration. No role-name check or false self-approval guard was invented. Actor identity is nevertheless captured for each lifecycle action through the Board actor/audit foundation.

## 10. Immutability

Every terminal state rejects further lifecycle transitions. Generic `PATCH /decisions/:id` continues to have two protections: the service calls `assertDecisionModifiable`, and the repository mutation predicate permits only `PENDING`, `ACTIVE`, or `INACTIVE`. Tests cover a final decision at service level and the repository's race-safe predicate.

## 11. Tenant Isolation

Lifecycle reads, mutations, and post-transition fetches are all constrained by `organizationId`. Cross-tenant IDs are hidden as 404. No client organization field is accepted and no filtering occurs after retrieval.

## 12. Audit

Added:

- `BOARD_DECISION_APPROVED`
- `BOARD_DECISION_REJECTED`
- `BOARD_DECISION_CANCELLED`

Events contain actor, organization, entity, previous/new status, changed field names, and transition timestamp. Rejection/cancellation details record only `reasonProvided: true`; full reason text and decision text are never logged. Invalid, missing, concurrent, or failed transitions emit no success audit.

## 13. History Limitation

There is no Board decision history model and audit persistence is not guaranteed by the Board module. The typed lifecycle audit payload serves as the current hook for future history persistence (`previousStatus`, `newStatus`, actor, timestamp, and reason-presence reference). Rejection/cancellation reason is validated for the operation but cannot be stored durably without an approved history/schema design; this report does not claim permanent history.

## 14. Tests

- State/schema: transition matrix, final states, strict bodies, tenant/actor/status injection, empty/oversized reason, invalid UUID.
- Repository: exact tenant/current-state predicates for approve/reject/cancel, exact status/timestamp writes, tenant-scoped fetch, and zero-row race behavior.
- Service: successful transitions, invalid terminal transitions, not-found/cross-tenant semantics, audit ordering/redaction, no audit on failure, safe DTO, concurrency conflict, and generic-update immutability.
- HTTP: mounted routes, 200 envelope, 401, 403, permission separation, 404, 422, strict input, and auth context forwarding through the real Board router.
- Regression: existing Board decision/member suites ran together unchanged.

Focused lifecycle result: 3 files, 26/26 tests passed. Board-focused result: 12 files, 72/72 tests passed.

## 15. Verification Results

| Command | Result |
| --- | --- |
| Lifecycle focused tests | PASSED — 26/26 |
| Board focused suite | PASSED — 72/72 |
| `npm run typecheck` | PASSED |
| `npm run lint` | PASSED |
| `npm run prisma:validate` | PASSED |
| `npm run prisma:generate` | PASSED — Prisma Client 6.19.3 |
| `npm run build` | PASSED |
| `npm test` | Existing external/Auth baseline failures only — 385 passed, 2 failed, 1 skipped; four Auth suites remain unable to collect because required environment variables are absent |

## 16. Baseline Comparison

Latest actual baseline after Board Members: 359 passed, 2 failed, 1 skipped (362 counted tests), with four Auth suite collection failures caused by missing database/JWT environment variables. Current: 385 passed, 2 failed, 1 skipped (388 counted tests), with the same two Auth test failures and the same four environment-dependent Auth suite failures. Passed count increased by exactly 26 lifecycle tests; failures did not increase. No Board regression was detected.

## 17. Deferred Work

Deferred: creator identity/schema support and enforceable self-approval prevention, persistent decision history and full reason storage, Aid Requests approval integration, payment preconditions, voting, quorum, attendance, minutes, committees, attachments, notifications, frontend, dashboards, Firebase, and migrations.

## 18. Final Decision

Approve, reject, and cancel are implemented with centralized guards, final-state immutability, exact expected-state concurrency predicates, specialized RBAC separation, tenant isolation, actor-aware redacted audit, real HTTP wiring, and full focused verification. All required code-quality and build commands passed, and no new regression appeared.

BOARD DECISION LIFECYCLE: PASSED
