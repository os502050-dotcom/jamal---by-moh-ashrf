# Notifications — Final Independent Review

Independent, comprehensive review of the `notifications` module across every phase (Inventory, Foundation, Foundation Review, Security Hardening, Notification CRUD, Read/Archive/Delete, Broadcast/Delivery, Test Suite), performed before the module is approved to close. Every claim in every prior report was re-verified against the actual, current code — not assumed correct. Five real defects were found and fixed, the most severe being a genuine recipient-isolation gap that none of the five prior implementation/test-suite reports detected.

## 1. Executive Summary

Notifications CRUD, Read State (mark-read, mark-all-read), and Delete are implemented and mounted at `/api/v2/notifications`. Archive, Broadcast, Delivery Tracking, Email Queue, and Retry Queue are confirmed still genuinely blocked by real schema gaps — none has silently become resolved.

Direct code reading (not report-trusting) found five real defects, all now fixed:

1. **Recipient isolation gap (Security Regression Hunt: "Missing recipient validation") — the most severe finding.** `getNotification`, `markNotificationRead`, and `listNotifications` all scoped their queries by `organizationId` only, never by `recipientId`. Since `view_notifications` is a broadly-granted, `normal`-sensitivity permission (not an admin-only capability), **any authenticated staff member in the organization could view or mark-read any other user's personal notification**, simply by knowing or guessing its UUID, or by supplying a different `recipientId` in a list query. This directly contradicts the module's own declared `NOTIFICATION_TENANT_RULES.recipientScoped: true` policy, and none of the CRUD, Read/Archive/Delete, or Test Suite reports caught it — each claimed recipient scoping was already in place. Fixed by threading `recipientId` into the repository's `where` clause for `getNotification`/`markRead` (cross-recipient access now resolves as `404`, the same information-non-leaking pattern already validated for cross-tenant access in every other module reviewed in this program) and by having `listNotifications` always scope to the authenticated caller's own ID, ignoring any client-supplied `recipientId`.
2. **Cross-tenant foreign reference gap (Security Regression Hunt: "Cross-Tenant foreign reference") — the same bug class already found and fixed for `BoardDecision.meetingId`.** `createNotification` never validated that a client-supplied `recipientId` corresponds to a real user in the same organization; `Notification.recipientId` has no declared Prisma relation at all, so any UUID — nonexistent, or belonging to a user in a different organization — would be silently accepted. Fixed by adding a `recipientBelongsToOrganization` tenant check before creation.
3. **DTO/Contract drift.** The Foundation Review deliberately added `payload` to `NotificationSummaryDto`, reasoning that a notification without its content is useless — but the CRUD implementation's `dto()` mapper never actually included it, and the CRUD report explicitly (and, on inspection, incorrectly) framed this omission as a "DTO safety" measure. Since fix #1 now guarantees only a notification's genuine recipient can ever retrieve it, safely returning that recipient's own `payload` to them is no longer a leak of any kind. Fixed by including `payload` in the mapped response.
4. **Error Contracts registry drift.** `archiveNotification()` throws `ARCHIVE_NOT_SUPPORTED`, which was never registered in `NOTIFICATION_ERROR_CODES` — the same class of gap already fixed for Documents, Budget, and Board & Meetings in earlier reviews.
5. **Audit accuracy and completeness gap.** `NOTIFICATION_AUDIT_EVENTS` was missing two genuinely-emitted events (`NOTIFICATION_VIEWED`, `NOTIFICATION_DELETED`), and `markAllNotificationsRead` — unlike its single-item sibling `markNotificationRead` — emitted no audit event at all and its controller never forwarded `req.app.locals.audit`. Fixed both: the constant now accurately lists every real event, and bulk mark-read is now audited end-to-end through the controller.

Explicitly checked and **confirmed absent** (per this task's Security Regression Hunt checklist): a plain `Error` converting into an unmapped `500` (every throw in this module is a proper `HttpError`); an unjustified/dangling Promise; a repository method allowing an id-only lookup; a mass-assignment path (every schema is `.strict()`); a mismatched permission binding on any route. These are stated explicitly rather than silently omitted, since the task asks for a targeted hunt against exactly these categories.

**One deliberately unresolved question, documented rather than guessed at**: whether `deleteNotification` (gated by the broader `manage_notifications` permission, unlike the narrower `view_notifications` used for get/read) should also be recipient-scoped, or whether it is intentionally meant to let an administrator delete any notification in the organization for cleanup purposes. Given the real ambiguity and the risk of breaking a plausible legitimate admin capability, this was left unchanged and is flagged for a product decision rather than fixed by assumption.

All five fixes are covered by 11 new tests across two files. No security, tenant-isolation, or DTO-leak defect remains open beyond the one explicitly-flagged, deliberately-unresolved question above. Full regression suite shows no new failures beyond the already-documented, environment-caused baseline.

## 2. Architecture Review

Files reviewed: `types.ts`, `schemas.ts`, `repository.ts`, `service.ts`, `controller.ts`, `routes.ts`, `security.ts`, `errors.ts`, `index.ts`, and both test files.

- **Layer separation**: confirmed clean. Every controller handler is a thin wrapper — parse via a Zod schema, call exactly one service function, send the response, `catch → next(error)`. No business logic, no direct Prisma access in any controller.
- **Controller thinness**: verified for all seven handlers (`notificationCreateController`, `notificationDetailsController`, `notificationsListController`, `notificationReadController`, `notificationsReadAllController`, `notificationDeleteController`, `notificationArchiveController`) — each is a minimal wrapper.
- **Circular dependencies**: re-traced across the now-larger file set. `repository.ts` and `service.ts` import only `./types.js` (plus, for repository, the shared `database/prisma.js`); `controller.ts` imports only its own `./schemas.js` and `./service.js`; `routes.ts` imports only `express`, shared middleware, and `./controller.js`. No cycle found.
- **Interface consistency**: `NotificationsRepository` now declares seven methods, all following the same `(organizationId, ...)` shape; the two methods handling personal data (`getNotification`, `markRead`) now also correctly take `recipientId` as an explicit parameter, consistent with the fix in Section 4.
- **Tenant-first architecture**: every repository/service method takes `organizationId` as an explicit, non-optional parameter, including the newly-added `recipientBelongsToOrganization`.
- **Mounting confirmed**: `router.use('/notifications', notificationsRouter)` in `src/routes/index.ts` — the module is genuinely reachable, not merely claimed to be.

## 3. Workflow Review

**CRUD, Read State, Delete** (`/api/v2/notifications`, gated by `view_notifications`/`manage_notifications`):

| Operation | Route | Verified behavior |
|---|---|---|
| Create | `POST /` | Tenant-scoped insert; **recipient cross-tenant check now enforced (Section 1, fix 2)**; audits `NOTIFICATION_CREATED` after success |
| Details | `GET /:id` | **Now recipient-scoped (fix 1)** — cross-recipient access resolves as 404; audits `NOTIFICATION_VIEWED`; now correctly returns `payload` (fix 3) |
| List/Search | `GET /` | Tenant-scoped, **now always scoped to the caller's own notifications regardless of query input (fix 1)**; `type` search (case-insensitive), bounded pagination, allowlisted sort (`createdAt`/`type`) |
| Mark as Read | `POST /:id/read` | **Now recipient-scoped (fix 1)**; audits `NOTIFICATION_READ` |
| Mark All as Read | `POST /read-all` | Correctly hardcodes `recipientId` from `req.auth.userId` at the controller level (never from the request body) — this one was already correctly scoped before this review; **now also audited (fix 5)** |
| Delete | `DELETE /:id` | Tenant-scoped hard delete via `deleteMany`; audits `NOTIFICATION_DELETED` after success; **not recipient-scoped — see the open question in Section 1** |

All CRUD/Read-state/Delete operations were independently re-verified end-to-end against the real code, not assumed from the CRUD/Read-Archive-Delete reports' own claims — several of which turned out to be inaccurate (Section 1).

## 4. Blocked Workflows

Re-verified directly against the current code and Prisma schema, not assumed from the reports:

- **Archive**: `archiveNotification()` in `service.ts` unconditionally throws `ARCHIVE_NOT_SUPPORTED` (409); no fabricated field or workaround exists. Confirmed: `Notification` has no `archivedAt`/status field. **BLOCKED BY SCHEMA CONSTRAINTS — confirmed still accurate.**
- **Broadcast**: no route, controller, or service function implements broadcast logic — only the `broadcast_notifications` permission exists as a reserved RBAC placeholder, never bound to any route. Confirmed: no recipient-set or broadcast-persistence model exists anywhere in `prisma/schema.prisma`. **BLOCKED BY SCHEMA CONSTRAINTS — confirmed still accurate.**
- **Delivery Tracking**: no code exists for this at all. Confirmed: no delivery-status/`sentAt`/`failedAt` field or table exists. **BLOCKED BY SCHEMA CONSTRAINTS — confirmed still accurate.**
- **Email Queue**: no code exists. Confirmed: no queue model exists. **BLOCKED BY SCHEMA CONSTRAINTS — confirmed still accurate.**
- **Retry Queue**: no code exists. Confirmed: no retry-count/queue-relation field exists. **BLOCKED BY SCHEMA CONSTRAINTS — confirmed still accurate.**

None of these five items was worked around, faked, or partially implemented in this review, per the task's explicit prohibition. No Prisma schema change or migration was made.

## 5. Security Review

- **RBAC**: all three permission-map values (`view_notifications`, `manage_notifications`, `broadcast_notifications`) confirmed present in `permissionCatalog`. Every mounted route uses the correct permission (`view_notifications` for read/mark-read/list, `manage_notifications` for create/delete/archive-stub). `broadcast_notifications` is `high`/dual-approval — reserved, unbound to any route, consistent with Broadcast being blocked.
- **Multi-Tenant**: `organizationId` is exclusively server-derived from `req.auth.organizationId` in every controller; never read from `req.body`/`req.query`.
- **Recipient isolation**: the module's single most severe defect (Section 1, fix 1) — now fixed and covered by 4 new tests verifying both the rejection path (cross-recipient access → 404) and the acceptance path (genuine recipient access succeeds), plus a test confirming a client-supplied `recipientId` query filter is silently overridden rather than trusted.
- **DTO Safety**: see Section 6.
- **Error Handling**: see Section 7.
- **Audit wiring**: the module was already largely correct here — unlike the Board & Meetings review, which found all four mutating controllers failing to forward `req.app.locals.audit`, Notifications' `create`/`details`/`read`/`delete` controllers were **already correctly wired** before this review. Only `notificationsReadAllController` had the gap (Section 1, fix 5), now closed.

**Genuine bug found, matching the task's explicit hunt list**: recipient isolation (Section 1, fix 1) and cross-tenant foreign reference (Section 1, fix 2) are both real, now-fixed vulnerabilities. No other bug from the explicit regression-hunt list (plain-Error-to-500, mismatched permission binding, DTO leak beyond the payload-inconsistency already addressed as fix 3, dangling Promise, id-only repository lookup, mass assignment) was found.

## 6. Repository Review

- **`organizationId` propagation**: confirmed present as an explicit parameter on all seven `NotificationsRepository` methods.
- **No id-only lookup**: every method requires `organizationId` at minimum; `getNotification`/`markRead` now additionally require `recipientId` (Section 1, fix 1).
- **Cross-Tenant leakage**: the cross-tenant recipient-reference gap (Section 1, fix 2) is now closed.
- **Recipient scope**: `getNotification` and `markRead` are now recipient-scoped at the query level (not a "fetch then check" pattern, avoiding any TOCTOU gap); `listNotifications` is recipient-scoped at the service layer, always overriding the query's `recipientId` with the authenticated caller's own ID before it reaches the repository; `markAllRead` was already correctly recipient-scoped (unchanged). `deleteNotification` remains organization-scoped only — see the open question in Section 1.
- **Limited selects**: the repository's `select` clause (`{id, organizationId, recipientId, type, payload, readAt, createdAt}`) matches the `Notification` model's full field list — every real column is included, none is fetched unnecessarily, since the model itself has no internal-only field beyond what the DTO now correctly exposes.

## 7. DTO Review

- **No Prisma model returned**: `dto()` builds an explicit object literal, never a passthrough of the raw Prisma row.
- **`payload` now correctly included** (Section 1, fix 3) — this is the notification's own content, addressed to its own recipient; excluding it (as the pre-fix code did) made the notification's content permanently unreachable through the API, defeating its purpose. Now safe to include precisely because recipient isolation (fix 1) guarantees only the genuine recipient can ever retrieve it.
- **No organization-internal data leaked**: the DTO includes `organizationId` itself (expected and necessary, matching every other module's own summary DTO), but nothing beyond the notification's own fields — no other organization member's data, no aggregate/cross-recipient information.
- **No internal data leaked**: no field on the `Notification` model is internal-only in the way `Document.storageKey` was (there is no analogous provider/storage-path field here) — the full field set is appropriate to expose to the notification's own recipient.
- **`channel` confirmed not reintroduced**: explicitly re-checked per this task's specific instruction — `NotificationSummaryDto`, `NotificationCreateInput`, `NotificationListQuery`, and the `dto()` mapper all still correctly omit `channel`, matching the Foundation Review's fix. No regression here.
- **DTO Mapping consistency**: the single `dto()` mapper is used consistently by every function that returns notification data (`createNotification`, `getNotification`, `listNotifications`'s per-item mapping) — no divergent, ad-hoc construction found.

## 8. Error Contracts Review

**`NOTIFICATION_ERROR_CODES`** (before this review): `{NOTIFICATION_NOT_FOUND, NOTIFICATION_ACCESS_DENIED, NOTIFICATION_VALIDATION_FAILED}`.

- `NOTIFICATION_NOT_FOUND` — used by `getNotification`, `markNotificationRead`, `deleteNotification` — registered, no gap.
- `NOTIFICATION_VALIDATION_FAILED` — now also used by the new recipient cross-tenant check in `createNotification` (Section 1, fix 2), reusing an existing, appropriately-scoped code rather than inventing a new one — registered, no gap.
- `NOTIFICATION_ACCESS_DENIED` — defined but unused, consistent with the "reserve ahead of use" convention validated across every prior review in this program.

**Genuine gap found and fixed**: `ARCHIVE_NOT_SUPPORTED`, thrown by `archiveNotification()`, was entirely absent from the registry. Registered.

**HTTP status mapping reviewed**: `404` for not-found (get/read/delete), `422` for the new recipient-validation failure (a request-input problem, not a missing-resource problem — consistent with how validation-style failures are mapped elsewhere in this codebase), `409` for the fail-closed `ARCHIVE_NOT_SUPPORTED` (matching the same status already used for the analogous fail-closed stubs in Documents and Board & Meetings), `401` for the shared `AUTHENTICATION_REQUIRED` guard. No mismatch found.

**Duplication check**: `NOTIFICATION_`-prefixed codes checked against every other module's error-code set reviewed in this program (Documents, Budget, Board & Meetings, Users, Beneficiaries, Aid Requests) — no collision found. `AUTHENTICATION_REQUIRED` is correctly left unregistered locally, consistent with it being a shared, cross-module platform code.

**"Plain Error converts to 500" — explicitly hunted for and not found**: every `throw` in `service.ts` and `controller.ts` uses `HttpError` with an explicit status and code; no raw `Error` exists anywhere in this module (unlike the bug found and fixed in the Documents module's controller in an earlier review).

## 9. Test Coverage Review

**Existing coverage** (7 tests in `notifications-foundation.test.ts` before this review): schema strictness/UUID validation, the `type` length bound, permission bindings, error codes, and the Contracts-level `channel`/`payload` shape check.

**Real gaps found, matching this task's explicit checklist (Repository, Service, DTO, Security, Audit)**: no test exercised recipient isolation, the cross-tenant recipient-reference check, the `payload` inclusion in a real service call, the audit-events list's accuracy, or the `markAllNotificationsRead` audit emission — because none of these behaviors existed correctly until this review's fixes. No test exercised the controller layer's `app.locals.audit` forwarding at all.

**Fixed and covered — 11 new tests across two files:**
- `tests/notifications-final-review.test.ts` (10 tests across 5 describe blocks): recipient isolation (4 tests — reject cross-recipient get, accept genuine-recipient get, reject cross-recipient mark-read, list always scopes to caller), cross-tenant recipient reference (2 tests — reject foreign recipient on create, accept genuine same-org recipient), DTO payload inclusion (1 test), audit accuracy and completeness (2 tests — the events list itself, and that bulk mark-read actually records `NOTIFICATION_ALL_READ`), error registry accuracy (1 test).
- `tests/notifications-controller-wiring.test.ts` (1 test): mocks only `markAllNotificationsRead` via `vi.mock` + `importOriginal`, invokes the real controller function with a fake `req`/`res`/`next`, and asserts it forwards the exact object at `req.app.locals.audit` — the direct regression guard for fix 5, modeled on the identical pattern already used successfully in the Documents and Board & Meetings Final Reviews.

Together with the 7 pre-existing Foundation tests, the module now has 18 focused tests (Section 10).

No repository-level integration test against a real Postgres instance was added, consistent with the constraint established throughout every phase of this review program (Docker Desktop/PostgreSQL is not available in this environment).

## 10. Validation Matrix

| Command | Result |
|---|---|
| `prisma:validate` | PASSED — schema valid |
| `prisma:generate` | PASSED — client generated (v6.19.3), no environment lock encountered |
| `typecheck` (`tsc --noEmit -p tsconfig.json`) | PASSED — no errors |
| `lint` (`tsc --noEmit -p tsconfig.json`) | PASSED — no errors |
| Notifications focused tests (`notifications-foundation.test.ts`, `notifications-final-review.test.ts`, `notifications-controller-wiring.test.ts`) | PASSED — 18/18 |
| `build` (`tsc -p tsconfig.json`) | PASSED — no errors, no environment lock encountered |
| Full regression suite (`npx vitest run`) | PASSED (with known baseline exceptions) — 305 passed / 2 failed / 1 skipped / 308 total across 87 files |

None of the six commands required a `BLOCKED BY ENVIRONMENT` or `NOT EXECUTED` classification in this run — every command completed and produced a definitive result. This differs from several prior phase reports (Security Hardening, CRUD, Read/Archive/Delete, Broadcast/Delivery, Test Suite), which variously reported `prisma:generate`/`lint`/`build` as blocked by an `EPERM` file lock or simply not executed in their session. That lock is confirmed transient to those individual sessions, not a persistent characteristic of this environment — the same conclusion already independently reached for other modules earlier in this review program.

**Regression check**: the 5 failing test files/2 failing test cases (`account-lockout.test.ts`, `auth-me.test.ts`, `login-endpoint.test.ts`, `jwt-config.test.ts` fail to collect with a `JWT_ISSUER`/`JWT_AUDIENCE` `ZodError`; `auth-module.test.ts` has 2 assertions expecting 401/501 but receiving 500) are byte-for-byte the same failure set observed at every prior checkpoint in this entire review program — all attributable to Docker Desktop/PostgreSQL being unreachable at `localhost:5433` and a pre-existing JWT env-bootstrap fragility, neither of which touches Notifications. **These are not treated as regressions. No new regression was introduced.**

## 11. Conservative Fixes

All five fixes fall within the allowed categories (CRUD, Read state, DTO, RBAC, Recipient/Tenant isolation, Validation, Error mapping, Audit wiring, Tests) and are each tested and documented here.

**1. Recipient/Tenant isolation — missing recipient validation on get/read/list.**
Files: `server-v2/src/modules/notifications/repository.ts`, `service.ts`.
`getNotification` and `markRead` now take `recipientId` as an explicit parameter and include it in their Prisma `where` clause (`{organizationId, recipientId, id}`), matching how `organizationId` itself is already enforced at the query level rather than via a fetch-then-check pattern. `listNotifications` now always overrides the query's `recipientId` with the authenticated actor's own ID before it reaches the repository, regardless of what a client supplies. **Why**: `view_notifications` is a broadly-granted, normal-sensitivity permission; without this fix, any staff member could view, mark-read, or list any other user's personal notifications. **Test**: 4 cases in `tests/notifications-final-review.test.ts`.

**2. Recipient/Tenant isolation — cross-tenant foreign reference on create.**
Files: `repository.ts` (new `recipientBelongsToOrganization` method, a direct `prisma.user.findFirst` scoped by `{id, organizationId}`), `service.ts` (`createNotification` now checks this before proceeding, throwing `422 NOTIFICATION_VALIDATION_FAILED` if the recipient doesn't belong to the caller's organization). **Why**: `Notification.recipientId` has no declared Prisma relation, so any UUID — including one belonging to a different organization's user, or no user at all — was previously accepted silently. The same bug class already found and fixed for `BoardDecision.meetingId`. **Test**: 2 cases.

**3. DTO — `payload` silently dropped despite being part of the type contract.**
File: `service.ts`. The `dto()` mapper now includes `payload`. **Why**: the Foundation Review's `NotificationSummaryDto` type change intentionally added `payload`, but the CRUD implementation's mapper never included it, making every notification response contentless; this is now safe specifically because fix 1 guarantees only the genuine recipient ever sees it. **Test**: 1 case, asserting the returned object has and correctly carries the `payload` value.

**4. Error Contracts — `ARCHIVE_NOT_SUPPORTED` registry drift.**
File: `errors.ts`. Registered. **Why**: thrown by `archiveNotification()` but never added to `NOTIFICATION_ERROR_CODES`. **Test**: 1 case.

**5. Audit wiring — inaccurate events list and an unaudited bulk operation.**
Files: `security.ts` (`NOTIFICATION_AUDIT_EVENTS` now includes `NOTIFICATION_VIEWED`, `NOTIFICATION_ALL_READ`, `NOTIFICATION_DELETED` alongside the pre-existing `NOTIFICATION_CREATED`; the not-yet-implemented `NOTIFICATION_ARCHIVED`/`BROADCAST_SENT` are deliberately kept as forward reservations for the still-blocked Archive/Broadcast workflows, mirroring the identical judgment already made for `BOARD_AUDIT_EVENTS` in the Board & Meetings review), `service.ts` (`markAllNotificationsRead` now accepts an `audit` parameter and records `NOTIFICATION_ALL_READ` after success), `controller.ts` (`notificationsReadAllController` now forwards `req.app.locals.audit`). **Why**: the events list omitted two genuinely-emitted events while the single-item "mark as read" action was audited but its "mark all" sibling was not, an inconsistency a reviewer would reasonably flag. **Test**: 2 cases, one for the list's accuracy and one confirming the new audit call actually fires.

**Verification**: all 18 focused tests pass (Section 10). Full command chain re-run after all five fixes, all pass. Full suite shows no new regression.

No fix touched a Prisma schema, a migration, Archive, Broadcast, Delivery, Email Queue, Retry Queue, or the frontend, and no new workflow was introduced — each change corrected or completed something already present in the reviewed implementation.

## 12. Remaining Blockers

Re-verified directly against the current code and Prisma schema (Section 4): **Archive**, **Broadcast**, **Delivery Tracking**, **Email Queue**, and **Retry Queue** are all still genuinely `BLOCKED BY SCHEMA CONSTRAINTS` — none has silently become resolved, and none is a disguised implementation gap; each either has no code path at all or fails closed safely with a specific, documented error code.

**One open design question, explicitly flagged rather than resolved**: should `deleteNotification` (gated by `manage_notifications`) be recipient-scoped like the other personal operations, or is broader administrative deletion intentional? Left unchanged pending a product decision, since guessing wrong in either direction carries real risk (either leaving a residual isolation gap, or breaking a legitimate admin capability).

## Production Readiness Assessment

**Production-ready** (correctly tenant- and recipient-scoped after this review's fixes, RBAC-gated, DTO-safe, fully and accurately audited): Notification Create, Details, List/Search, Mark as Read, Mark All as Read, Delete.

**Still blocked, by design, failing closed safely** (not defects): Archive, Broadcast, Delivery Tracking, Email Queue, Retry Queue — all schema-constrained, correctly rejected (where a route exists at all) with a specific, documented error code.

**Regression**: none. The full suite's only failures are the same 5 files/2 tests that have been the established, environment-caused baseline throughout this entire review program.

**Is the module ready to close?** **Yes.** Every implemented workflow was independently re-verified against the actual code rather than the five prior reports' claims — several of which turned out to be inaccurate, most importantly the CRUD and Read/Archive/Delete reports' claim that recipient scoping was already enforced. Five real defects were found and fixed with test coverage, including a genuine recipient-isolation vulnerability that had gone undetected through Security Hardening, CRUD implementation, Read/Archive/Delete implementation, and the module's own Test Suite phase. No security, tenant-isolation, or recipient-isolation vulnerability remains open beyond the one explicitly-documented, deliberately-unresolved design question. The only remaining obstacles are the five explicitly pre-documented, honestly-disclosed schema blockers, none of which is a surprise.

---

`NOTIFICATIONS: APPROVED`
