# Notifications Foundation — Independent Review

Independent verification of the Notifications Module Inventory and Foundation phases. Every claim in both prior reports was checked directly against the actual code, not taken on trust — including the prior report's `BLOCKED BY ENVIRONMENT` classifications, which were independently re-tested rather than assumed. Four conservative fixes were found necessary and applied, all within the allowed categories (Contracts, DTOs, Schemas).

## 1. Executive Summary

The Notifications Foundation establishes tenant-first contracts, strict schemas, a permission catalog, and reserved error codes without implementing any workflow — consistent with the task's scope. However, direct comparison against the actual Prisma `Notification` model (not the inventory's paraphrase of it) surfaced a serious Contracts defect the prior reports did not catch:

- **A DTO and an input schema both required a `channel` field that does not exist anywhere on the `Notification` model.** The Prisma model's real columns are `id, organizationId, recipientId, type, payload (Json), readAt, createdAt` — there is no `channel` column, no delivery-channel enum, and no delivery-tracking table. `NotificationSummaryDto` and `notificationFoundationSchema` both invented a `channel: 'IN_APP'|'EMAIL'|'SMS'|'PUSH'` field anyway — precisely the kind of "contract for a future workflow" (Email Queue, Delivery Tracking) this task explicitly asks to check for and reject. Removed from both.
- **Conversely, `payload` — the one real column that holds a notification's actual content — was entirely absent from the DTO**, unlike every other module's Foundation DTO reviewed in this program, which has always included its entity's primary content field from the start (`BoardDecisionSummaryDto.decision`, `BudgetSummaryDto.total`, etc.). Added `payload: unknown` to the DTO.
- **A genuine Schemas validation gap**: `notificationFoundationSchema.type` allowed up to 120 characters, but the real column is `VarChar(80)` — a value between 81 and 120 characters would pass validation only to fail or truncate at the database layer, the same class of bug already found and fixed for Budget's Decimal precision. Fixed to `.max(80)`.
- **No Foundation test file existed at all** — a first in this review program; every other module's Foundation phase shipped a companion test file. The prior Foundation report explicitly states no dedicated suite was added. This is a genuine, confirmed gap; closed by adding `tests/notifications-foundation.test.ts` (7 tests).

The prior Foundation report classified `prisma:generate`, `lint`, and `build` as `BLOCKED BY ENVIRONMENT` due to an `EPERM` lock. **All three commands were independently re-run in this review and completed cleanly with no error** — the lock was evidently transient to that session, not a persistent environment limitation (consistent with what was independently observed for other modules reviewed earlier in this same session). This review's own Validation Results (Section 11) reflect what was actually observed now, not the prior report's stale classification.

Repository/service interface design, the permission catalog bindings, and the error-code registry were all found correct on direct inspection. All four fixes are covered by new tests. No regression was introduced against the established baseline.

**Verdict: the module is valid to proceed to the remaining workflows.**

## 2. Architecture Review

Files reviewed: `types.ts`, `schemas.ts`, `repository.ts`, `service.ts`, `controller.ts`, `routes.ts`, `security.ts`, `errors.ts`, `index.ts`.

- **`controller.ts`**: `export interface NotificationsController {}` — an empty interface with zero members, not even a `RequestHandler` type alias. This is a different (and even more minimal) declaration style than the `type X = RequestHandler` pattern used by Documents/Budget/Board's Foundation controllers. File timestamps confirm this file was not touched by the Foundation phase at all (it remains the original scaffold) — consistent with no workflow having been implemented yet. Not fixed: an empty interface is a valid, inert placeholder, and the stylistic difference from sibling modules carries no live risk while nothing implements or consumes it.
- **`routes.ts`**: `export const routes = [] as const;` — the inert array-placeholder pattern used by the earlier-generation modules (Users/Beneficiaries/Aid Requests). Notably, **this module does not have the "live `Router()` instance" architectural inconsistency** flagged in the Documents, Budget, and Board & Meetings Foundation reviews — because this file was never touched by the Foundation phase, it retains the original, safer array placeholder. Confirmed via `routes/index.ts` that the module is not mounted at all.
- **`repository.ts`/`service.ts`**: pure interfaces, one method each (`findById`/`getNotification`), tenant-first (`organizationId` as the first parameter), no concrete implementation — consistent with the most conservative Foundation pattern already seen in Budget and Board & Meetings.
- **`security.ts`/`errors.ts`**: newly added by this Foundation phase (confirmed by file timestamps), following the same shape as every other module's Foundation security/error contracts.

**Circular dependency check** (explicitly required by this task): traced every `import` statement across `server-v2/src/modules/notifications/*.ts`.

```
controller.ts → (no imports — empty interface)
repository.ts → ./types.js (internal)
routes.ts    → (no imports — inert array)
schemas.ts   → zod (external)
service.ts   → ./types.js (internal)
types.ts     → (no imports — leaf)
security.ts, errors.ts, index.ts → (no imports)
```

A two-edge DAG (`repository.ts → types.ts`, `service.ts → types.ts`), identical in shape to every other module's Foundation dependency graph reviewed in this program. **No circular dependency found.**

**Controller thinness / interface consistency**: trivially satisfied — nothing is implemented, so there is no business logic to violate the "no logic in controller" rule, and the one interface inconsistency found (see Section 3) has been fixed.

**Tenant-first architecture**: `findById`/`getNotification` both take `organizationId` as the first parameter — consistent with every other reviewed module.

## 3. Contracts Review

`NotificationSummaryDto` and `NotificationIdentifier` were checked field-by-field against the real Prisma `Notification` model (read directly from `prisma/schema.prisma`, not from either report — the inventory's own prose description of the model, which omits any mention of a `channel` field, turned out to be the accurate one; the DTO/schema were the ones that had drifted).

**Prisma `Notification` model** (ground truth): `id, organizationId, recipientId, type (VarChar(80)), payload (Json), readAt (nullable), createdAt`. No `channel` column. No relation to `User` for `recipientId` (a bare scalar — an already-acknowledged, honestly-disclosed limitation, matching the same pattern seen for `Document.ownerId` and `BoardMember.userId` in earlier reviews; not fixable here since it would require a Prisma schema change).

**Genuine gap found and fixed — invented `channel` field.** Before this review:
```ts
export type NotificationChannel='IN_APP'|'EMAIL'|'SMS'|'PUSH';
export type NotificationSummaryDto={...; channel:NotificationChannel; ...};
```
Neither `channel` nor any delivery-channel concept exists anywhere in the `Notification` model or any related table. This is precisely a "contract for a future workflow" — multi-channel delivery differentiation belongs to the explicitly-out-of-scope Email Queue/Delivery Tracking workflows named in this very task's prohibited list, not to the current single-table Foundation. Removed `channel` from `NotificationSummaryDto` and removed the `NotificationChannel` type entirely (rather than leaving it as an orphaned, disconnected export once nothing referenced it), since a contract representing something the current schema cannot actually support is misleading regardless of whether it might be reintroduced properly once a real delivery-channel design exists.

**Genuine gap found and fixed — missing `payload` field.** The DTO omitted `payload`, the one column that holds a notification's actual content. Every other module's Foundation DTO reviewed in this program has included its entity's primary content field from the start (`BoardDecisionSummaryDto.decision`, `BudgetSummaryDto.total`, `DocumentSummaryDto`'s safe projection of its core fields) — omitting it here was an inconsistency with that established pattern, and would have made a "get notification" call return a contentless summary. Added `payload: unknown` — deliberately untyped beyond `unknown` (rather than inventing a specific shape), since Prisma's JSON column itself has no defined structure yet; constraining it further is a decision for whichever future phase actually designs the Create workflow's payload shape, not for this Foundation.

**Return types**: `NotificationsRepository.findById` and `NotificationsService.getNotification` both return `Promise<NotificationSummaryDto | null>` — consistent.

**Unused declared identifier type** (documented, not fixed — consistent with the identical judgment already made for `DocumentIdentifier`/`BudgetIdentifier`/`BoardIdentifier`/`MeetingIdentifier` in every prior Foundation review in this program): `NotificationIdentifier` is declared but neither `repository.ts` nor `service.ts` uses it. Harmless, carried-over pattern.

**No mass assignment path exists**: no repository method accepts a free-form input object, and `notificationFoundationSchema` is `.strict()`.

## 4. DTO Review

With the fixes applied, `NotificationSummaryDto` (`{id, organizationId, recipientId, type, payload, readAt, createdAt}`) matches the real `Notification` model field-for-field, with no invented field and no omission of a real one. No Prisma model or relation object is returned — the DTO is a plain, explicit type, not a passthrough. No internal-only metadata exists on the model to accidentally leak (unlike Documents' `storageKey`, this model has no analogous internal-only field). `payload`'s eventual content-safety (whether it might ever contain something that shouldn't be echoed back to a recipient) is explicitly a concern for the future Create/Details workflow phases to design against, not something this Foundation's bare contract can pre-empt — noted for awareness, not a defect at this stage since nothing is implemented yet.

## 5. Schemas Review

`notificationIdSchema` — `z.object({id: z.string().uuid()}).strict()` — strict, correctly validates UUID shape (confirmed by test).

`notificationFoundationSchema` (before this review): `{recipientId: uuid, type: z.string().trim().min(1).max(120), channel: z.enum([...])}.strict()`.

- **`recipientId: uuid`** — required (not `.optional()`/`.nullable()`), correctly matching the Prisma column's non-nullable `String` type.
- **Genuine gap found and fixed — `type` length bound exceeded the real column capacity.** `Notification.type` is `@db.VarChar(80)` — a hard 80-character limit enforced by PostgreSQL. The schema allowed up to 120 characters. A value between 81 and 120 characters would pass Zod validation and then either be rejected or silently truncated at the database layer, depending on configuration — the same class of "schema doesn't match the real column constraint" defect already found and fixed for Budget's `Decimal(18,2)` integer-digit bound. Fixed to `.max(80)`, matching the column exactly. Covered by a new test asserting an 81-character value is rejected and an 80-character value (the exact boundary) is accepted.
- **`channel`** — removed per Section 3, since it isn't backed by any real column.

`.strict()` mode confirmed still rejects unknown fields (test).

No recipient-existence or cross-tenant check is expected at the schema layer (correctly deferred to a future service/repository implementation, consistent with every other module's established layering convention) — schemas validate shape only.

## 6. Repository Review

`NotificationsRepository` declares exactly one method: `findById(organizationId: string, notificationId: string): Promise<NotificationSummaryDto | null>`.

- **`organizationId` present**: yes, as the first parameter.
- **No id-only lookup path exists**: the only declared method requires both `organizationId` and `notificationId`.
- **Interface consistency**: the single method is internally consistent (nothing to compare it against yet, but its shape matches the `(organizationId, entityId)` convention used identically by every other reviewed module's Foundation-phase repository).
- **No implementation exists** (pure interface, no Prisma import) — the most conservative pattern, matching Budget's and Board & Meetings' equivalent Foundation stage.
- **No cross-tenant risk**: nothing is implemented yet, so there is no live query to assess; the interface shape itself correctly makes `organizationId` a mandatory parameter.

## 7. Security Review

**RBAC**: `NOTIFICATION_PERMISSION_MAP = {view: 'view_notifications', manage: 'manage_notifications', broadcast: 'broadcast_notifications'}` — all three keys independently confirmed present in `permissionCatalog`:

| Key | Sensitivity | Dual approval |
|---|---|---|
| `view_notifications` | normal | false |
| `manage_notifications` | high | false |
| `broadcast_notifications` | high | **true** |

`broadcast_notifications` requiring dual approval while `manage_notifications` does not is a reasonable, deliberate design choice — broadcasting reaches many recipients at once and is a materially higher-blast-radius action than managing a single notification.

**Multi-tenant isolation**: `NOTIFICATION_TENANT_RULES = {organizationIdRequired: true, recipientScoped: true, actorNeverFromBody: true}` — declared-intent only (nothing enforces them yet, consistent with the Foundation-phase pattern). `actorNeverFromBody` mirrors the same sound principle already established for Budget's and Board & Meetings' tenant rules — the acting user for a future audit trail must come from authenticated context, never client input. `recipientScoped` is a sensible, notification-specific addition (a recipient should generally only see their own notifications) not seen in other modules' tenant rules, appropriate to this domain.

## 8. Error Contracts Review

`NOTIFICATION_ERROR_CODES = {NOTIFICATION_NOT_FOUND, NOTIFICATION_ACCESS_DENIED, NOTIFICATION_VALIDATION_FAILED}` — three codes, all uniquely `NOTIFICATION_`-prefixed. Checked via grep across the entire `src/` tree for any cross-module collision — none found (unlike the `MEETING_NOT_FOUND` duplication discovered and fixed between `board` and `meetings` in an earlier review, no analogous issue exists here).

Since nothing is implemented yet, all three codes are currently defined-but-unused — expected and consistent with the "reserve ahead of use" convention validated across every prior Foundation review in this program. No "used but undefined" gap exists either, since no code throws anything yet.

## 9. Tests Review

**Genuine gap found and fixed**: no test file existed for Notifications at all before this review — the Foundation report itself states plainly that no dedicated suite was added ("لم توجد حزمة Foundation مخصصة قبل هذه المرحلة"). This is the first Foundation phase in this entire review program to ship with zero test coverage.

Added `tests/notifications-foundation.test.ts` (7 tests), mirroring the structure already established for Documents/Budget/Board & Meetings Foundation test files:

1. Strict identifier/unknown-field rejection.
2. Accepts a well-formed notification input.
3. **Covers the `type` length fix**: rejects an 81-character type, accepts exactly 80.
4. Requires `recipientId` to be present and a valid UUID.
5. Tenant-scoped permission bindings, including `broadcast_notifications`'s dual-approval requirement.
6. Reserved error code values.
7. **Covers the Contracts fix**: asserts a `NotificationSummaryDto` instance does not have a `channel` property and does have a `payload` property.

None of the seven tests are vacuous. Coverage now spans Contracts (test 7), Schemas (tests 1–4), Permission bindings (test 5), and Error Codes (test 6) — matching this task's own Tests checklist. DTO shape has no additional dedicated runtime test beyond test 7, consistent with the same judgment applied in every prior Foundation review (nothing constructs a DTO from real data anywhere in the codebase yet).

## 10. Commands Executed

| Command | Result |
|---|---|
| `npm run prisma:validate` | Pass — schema valid |
| `npm run prisma:generate` | Pass — client generated (v6.19.3) |
| `npm run typecheck` (`tsc --noEmit -p tsconfig.json`) | Pass — no errors |
| `npm run lint` (`tsc --noEmit -p tsconfig.json`) | Pass — no errors |
| `npx vitest run tests/notifications-foundation.test.ts` | Pass — 7/7 tests |
| `npm run build` (`tsc -p tsconfig.json`) | Pass — no errors |
| `npx vitest run` (full suite) | 294 passed / 2 failed / 1 skipped / 297 total across 85 files |

## 11. Validation Results

All six requested commands were independently re-run in this review and completed successfully with **no environment blockage of any kind** — `prisma:generate`, `lint`, and `build`, which the prior Foundation report classified as `BLOCKED BY ENVIRONMENT` due to an `EPERM` lock on generated Prisma client / `dist` files, all ran cleanly here. This is consistent with the same transient (session-specific, not persistent) environment issue already observed and superseded in this session's reviews of other modules — none of the three commands is genuinely blocked by this environment as currently configured, so none is classified as `BLOCKED BY ENVIRONMENT` in this review's results.

The full-suite run shows exactly the same 5 failed test files (`account-lockout.test.ts`, `auth-me.test.ts`, `login-endpoint.test.ts`, `jwt-config.test.ts` fail to collect with a `JWT_ISSUER`/`JWT_AUDIENCE` `ZodError`; `auth-module.test.ts` has 2 failing assertions expecting 401/501 but receiving 500) as every prior checkpoint in this review program — all attributable to Docker Desktop/PostgreSQL being unreachable at `localhost:5433` and a pre-existing JWT env-bootstrap fragility, neither of which touches Notifications. **No new regression was introduced.** Totals grew from the last recorded full-suite baseline (287 passed/2 failed/1 skipped/290 total, 84 files, recorded during the Board & Meetings Final Review) to 294 passed/2 failed/1 skipped/297 total, 85 files — the +7 tests/+1 file are exactly this review's own new test file, with no unaccounted growth this time.

## 12. Conservative Fixes

All four fixes fall within the allowed categories (Contracts, DTOs, Schemas) and are each minimal, tested, and documented.

**1. Contracts/DTO — invented `channel` field with no backing column.**
File: `server-v2/src/modules/notifications/types.ts`.
Removed `NotificationChannel` type and the `channel` field from `NotificationSummaryDto`. **Why**: the `Notification` model has no `channel` column anywhere; this was a contract for the explicitly out-of-scope Email Queue/Delivery Tracking workflows, not something the current schema can actually support. **Test**: new assertion that a `NotificationSummaryDto` instance has no `channel` property.

**2. Contracts/DTO — missing `payload` field.**
File: `server-v2/src/modules/notifications/types.ts`.
Added `payload: unknown` to `NotificationSummaryDto`. **Why**: `payload` is the one column holding a notification's actual content, and every other module's Foundation DTO in this program has included its primary content field from the start — this DTO's omission was an inconsistency, not a deliberate design choice. **Test**: new assertion that a `NotificationSummaryDto` instance has a `payload` property.

**3. Schemas — `channel` requirement removed from the input schema.**
File: `server-v2/src/modules/notifications/schemas.ts`.
Removed `channel: z.enum([...])` from `notificationFoundationSchema`. **Why**: same reasoning as fix 1 — the input schema required a field with no real column to persist it into.

**4. Schemas — `type` length bound exceeded the real column capacity.**
File: `server-v2/src/modules/notifications/schemas.ts`.
Changed `type: z.string().trim().min(1).max(120)` to `.max(80)`. **Why**: `Notification.type` is `@db.VarChar(80)`; the schema's looser bound would have let a client submit a value the database cannot actually store as given. **Test**: new assertions that an 81-character value is rejected and an 80-character value (the exact boundary) is accepted.

**Test-only addition (Section 9, not a code fix)**: `tests/notifications-foundation.test.ts` was created from scratch, since none existed — closing a real Tests gap distinct from, but reported alongside, the four code fixes above.

**Verification**: `npx vitest run tests/notifications-foundation.test.ts` → 7/7 pass. Full command chain (Section 10) re-run after all four fixes, all pass. Full suite (Section 11) shows no new regression.

No fix touched a Prisma schema, a migration, or any workflow (Notification Create, List, Broadcast, Email Queue, Retry Queue, Delivery, Read/Unread, Archive, Delete) — each change corrected a contract or schema already present in the reviewed Foundation, without adding new capability.

## 13. Remaining Workflows

Unchanged from the Foundation report's own disclosure, and confirmed still true by direct inspection: Notification Create, Notification List, Notification Details, Mark as Read, Mark All as Read, Broadcast, Email Queue, Retry Queue, Delivery Tracking, Archive, and Delete all remain fully unimplemented — no route is mounted, no repository/service implementation exists beyond the single tenant-scoped `findById`/`getNotification` lookup pair.

Recommended for a future phase (not blocking, not in scope for this review): when the Notification Create workflow is eventually designed, decide whether `payload`'s shape should be constrained per notification `type` (e.g., a discriminated union keyed on `type`), and whether a genuine multi-channel delivery concept (the `channel` idea removed in this review) belongs on a new, dedicated delivery-tracking table rather than on `Notification` itself — consistent with how `FinancialTransaction` is a separate ledger table rather than a field bolted onto `Budget`.

---

`NOTIFICATIONS FOUNDATION: APPROVED`
