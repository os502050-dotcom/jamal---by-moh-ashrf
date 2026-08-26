# Users Module — Final Production Readiness Review

Independent engineering review (Principal Software Engineer + Security Reviewer) of `server-v2/src/modules/users/` prior to production sign-off. This is a review with authorization to apply conservative, narrowly-scoped fixes for real bugs found (per the review's own explicit allow-list), not a feature-development task. No architecture was redesigned, no Prisma schema/migration was touched, and no module outside `users/` was modified.

## 1. Executive Summary

The Users module (Create, Details, Update, Delete, List, Status, Roles & Permissions) is well-structured, correctly tenant-isolated at both the repository and service layers, protected against mass assignment, and fails closed on authorization. It is genuinely mounted and reachable (`/api/v2/users`, registered in `src/routes/index.ts`, gated by `authenticate` + `requireEffectivePermission('manage_users')` on every route) — verified live.

Three real, production-relevant gaps were found and fixed with minimal, targeted changes:
1. **RBAC self-protection bypass:** the general `PATCH /users/:userId` endpoint could disable the caller's own account (`status: 'INACTIVE'`), bypassing the exact protection the dedicated `PATCH /users/:userId/status` endpoint already enforces.
2. **No last-administrator protection anywhere:** disabling, deleting, or role-changing the last user in an organization who holds `manage_users` had no guard — an organization could permanently lock itself out of user and permission management with no recovery path short of direct database access.
3. **Inconsistent audit coverage:** `createUser` and `updateUser` never recorded an audit event, unlike the other three mutating operations in the same module.

All three were fixed conservatively (new `AUTH_USER_SELF_STATUS_FORBIDDEN`/`AUTH_LAST_ADMIN_PROTECTED` guards, two new narrowly-scoped repository queries, audit calls matching the existing pattern), with new tests added, and verified with the full command chain plus live HTTP probes. No P0 was found. No remaining issue blocks production use.

**USERS MODULE: PRODUCTION READY**

## 2. Files Reviewed

`server-v2/src/modules/users/controller.ts`, `service.ts`, `repository.ts`, `routes.ts`, `schemas.ts`, `types.ts`, `index.ts`; `server-v2/src/routes/index.ts` (mounting); `server-v2/src/middleware/auth.ts`, `src/permissions/middleware.ts`/`resolution.ts`/`catalog.ts` (guards used by the module, already independently reviewed and approved); `server-v2/src/services/audit.ts`; `server-v2/prisma/schema.prisma` (`User`, `Role`, `RolePermission`, `Permission` models, read-only — not modified); all of `server-v2/tests/users-create.test.ts`, `users-update.test.ts`, `users-delete.test.ts`, `user-status.test.ts`, `user-roles-permissions.test.ts`, `users-listing.test.ts`, `user-details.test.ts`, `users-module-test-suite.test.ts`.

## 3. Architecture Review

Layering is clean and correctly separated: `controller.ts` is exclusively thin request/response glue (parse with Zod, call the service, shape the envelope, `next(error)` on failure) — no business logic found in any controller function. `service.ts` holds all business rules (self-protection, last-admin protection, role/permission consistency checks, audit recording). `repository.ts` is exclusively Prisma query construction — the one borderline case, `updateUserRole`, performs two reads (target user, candidate role) and returns them for the service to validate; this is data assembly, not business logic, and the actual policy decisions (role/permission consistency, last-admin protection) remain in the service layer.

No duplicate business logic was found across functions. No `TODO`/`FIXME` comments exist anywhere in the module. Naming is mostly consistent (`createOrganizationUser`, `findOrganizationUserById`, `updateOrganizationUser`, `disableOrganizationUser`, `updateOrganizationUserStatus` all share the `*OrganizationUser*` convention); `updateUserRole`/`setUserRole` (and the two new helpers added in this review, `userHasManageUsersRole`/`countOtherActiveManageUsersHolders`) break that convention slightly — cosmetic only, not fixed, since renaming working, tested functions for style alone isn't in the allowed conservative-fix categories.

Two items found, neither fixed (out of the allowed fix categories — dead-code removal and import-style cleanup are not listed among Bug/Security/Validation/RBAC/Multi-Tenant/Repository/API/Test/Audit fixes this review is authorized to make):
- **`types.ts` is a dead placeholder:** `export type UsersModulePlaceholder = never;` — not imported or referenced anywhere in the module or its tests. A genuine leftover placeholder the task explicitly asked to check for.
- **Repetitive import statements:** `controller.ts` and `service.ts` both import multiple named exports from the same module across several separate `import { x } from './service.js'` lines rather than one combined line. Not a bug, purely a style/consistency nit.

No unused functions or unused imports were found in the reviewed files after this review's own changes (verified via `npm run typecheck`, which would surface unused-import-driven type errors under this project's `tsconfig`, and via manual cross-reference of every export against its call sites).

## 4. API Review

Routes: `GET /users`, `POST /users`, `GET /users/:userId`, `PATCH /users/:userId`, `DELETE /users/:userId`, `PATCH /users/:userId/status`, `PATCH /users/:userId/roles-permissions` — conventional, consistent REST naming, verified mounted at `/api/v2/users` via `src/routes/index.ts`.

HTTP status codes: `201` for creation, `200` for read/update/status/role-change/disable — all correct and consistent with the rest of this codebase's convention (a soft-disable returning `200` with a body rather than `204` is a deliberate, reasonable choice given `DELETE` here means "disable," not a true removal, and the caller benefits from a body confirming the outcome).

Response envelope is uniformly `{ data, meta: { requestId }, error: null }` on success, matching every other module already reviewed in this codebase; errors are `HttpError` instances with a status/code pair, routed through the shared `errorHandler` (already independently reviewed and approved) — verified no controller in this module bypasses that shared handler. Pagination response shape (`items`/`users` aliases, `pagination: { page, limit, total, totalPages }`, plus flattened `total`/`totalPages`/`currentPage` for convenience) is internally consistent, if slightly redundant (both a nested `pagination` object and flattened top-level fields carry the same information) — a minor API-surface redundancy, not a defect, not touched (removing either representation could break an existing consumer and isn't a "bug").

## 5. Security Review

- **Mass Assignment:** `createUserSchema` (`name`, `email`, `password`, `.strict()`) and `updateUserSchema` (`name?`, `email?`, `status?`, `mustChangePassword?`, `.strict()`) accept no `organizationId`, `id`, `role`, `passwordHash`, or `isSuperAdmin` field from the client — verified both by reading the schemas and by the existing tests asserting `organizationId`/`passwordHash` overrides are rejected. New users are always created `status: 'PENDING'`, `mustChangePassword: true`, with no role — no way to self-provision a pre-approved or pre-privileged account.
- **Horizontal Privilege Escalation / Cross-Tenant Access:** every repository query that reads or writes a specific user is scoped by `organizationId` together with the target `id` in the same `where` clause (`findOrganizationUserById`, `updateOrganizationUser`, `disableOrganizationUser`, `updateOrganizationUserStatus`, `updateUserRole`'s target lookup, `setUserRole`, and the two new last-admin-protection queries) — a user in another organization is indistinguishable from a nonexistent user, confirmed by the existing tests (`getUser`/`updateUser` both return the identical generic `404 AUTH_USER_NOT_FOUND` for a cross-tenant id).
- **Vertical Privilege Escalation:** `updateUserRolePermissions` rejects self-modification (`actorUserId === userId` → 403 `AUTH_SELF_ROLE_CHANGE_FORBIDDEN`) before any mutation. The request's `permissions` array can only ever be validated as a *subset* of what the target role actually grants (`input.permissions.some(key => !rolePermissions.includes(key))` → reject) — it cannot smuggle in a permission the role doesn't already carry, and the actual database write (`setUserRole`) only ever assigns `roleId`, never a per-user override, so the caller's `permissions` array has no path to grant anything beyond the role's real, catalog-validated permission set. Verified this is not exploitable; flagged as a minor API-clarity concern in §13 since the field's real effect (validation-only) isn't obvious from its name.
- **RBAC self-protection bypass (found and fixed):** the general update endpoint allowed `actorUserId === userId` combined with `status: 'INACTIVE'` to succeed without the check the dedicated status endpoint already enforced. Fixed by adding the identical guard (`AUTH_USER_SELF_STATUS_FORBIDDEN`) to `updateUser()`, which now also receives `actorUserId` (threaded from `req.auth.userId` in the controller).
- **Last-administrator lockout (found and fixed):** no code path anywhere in the module protected against removing the only user in an organization who holds `manage_users`. This is a genuine availability/security issue — the moment the last such user is disabled, deleted, or role-changed away from `manage_users`, the organization has no user who can undo it through the API, and Permission/Role Administration (a self-service recovery path) does not exist yet. Fixed by adding two repository queries (`userHasManageUsersRole`, `countOtherActiveManageUsersHolders`) and a shared service-level guard (`assertLastAdminSafe`) applied to `deleteUser`, `updateUserStatus` (on the `INACTIVE` transition), `updateUser` (on a `status: 'INACTIVE'` transition via the general endpoint), and `updateUserRolePermissions` (on a role change that would remove `manage_users` from the target's effective role while they currently hold it). All four now reject with `403 AUTH_LAST_ADMIN_PROTECTED` when the target is the organization's only holder of `manage_users`. Scope note in §13: this considers role-derived `manage_users` only, since per-user override write functionality doesn't exist yet in this module (Permission Administration is explicitly out of scope for this review).
- **Input Validation / Sensitive Fields:** covered in depth in §7. No `passwordHash` is ever selected outside `createOrganizationUser`'s own internal write, and never included in any repository `select` used for a read/list response — verified by the existing tests asserting `result` never has a `passwordHash` property.
- **Error Leakage:** every thrown error in this module is a proper `HttpError` (status + code + safe message) routed through the shared, already-approved `errorHandler`, which never leaks a stack trace, Prisma error detail, or password material to the client. Verified live: an unresolvable-permission-resolution scenario returned a clean `403 AUTHORIZATION_DENIED`, not an internal error.
- **ID Enumeration:** user ids are UUIDs (`userIdSchema: z.string().uuid()`), not sequential/guessable, and combined with the tenant-scoped-404-for-both-cases behavior above, there is no practical enumeration oracle.
- **Race Conditions:** each mutating repository call is a single, appropriately-scoped `updateMany`/`create` statement; a concurrent double-disable or double-role-change would simply have the second call match zero rows (or, for the last-admin check, be independently re-evaluated) rather than corrupt state. No TOCTOU pattern of the severity found elsewhere in this review chain (e.g., the Password Reset concurrency issue) exists here, since none of these operations chain a read-then-write across a mutation the way that one did.
- **Audit Integrity (found and fixed):** `deleteUser`, `updateUserStatus`, and `updateUserRolePermissions` already recorded audit events with actor/before/after detail; `createUser` and `updateUser` did not. Fixed by adding matching `audit?.record(...)` calls (`USER_CREATED`, `USER_UPDATED`) to both, using the exact same optional-dependency pattern already established throughout this codebase (the audit sink itself is not wired to any real backend anywhere in the app yet — a pre-existing, deliberately-deferred architectural decision predating this module, not something this review's scope permits changing; see §13).

No P0 found. The two P1-equivalent findings (self-protection bypass, missing last-admin protection) were fixed in place.

## 6. Multi-Tenant Review

Verified for every operation, at both the service and repository level (not merely assumed from the frontend):

| Operation | Repository predicate | Verified |
|---|---|---|
| Create | `data: { organizationId: <trusted>, ... }` | organizationId only ever comes from `req.auth.organizationId` |
| Read (details) | `where: { organizationId, id, deletedAt: null }` | cross-tenant id → identical 404 |
| Read (list) | `where: { organizationId, deletedAt: null, ...filters }` | filters never widen beyond the caller's own tenant |
| Update | `where: { organizationId, id, deletedAt: null }` | cross-tenant id → identical 404 (existing-user check before mutation) |
| Delete/disable | `where: { organizationId, id, deletedAt: null }` | cross-tenant id → identical 404 |
| Status | `where: { organizationId, id, deletedAt: null }` | cross-tenant id → identical 404 |
| Roles/Permissions (target) | `where: { organizationId, id, deletedAt: null }` | cross-tenant id → identical 404 |
| Roles/Permissions (role lookup) | Global `Role`/`RolePermission` tables, no `organizationId` column | intentional and correct — role *definitions* are shared reference data across tenants (already verified in the separately-approved Authorization Layer review); role *assignment* remains tenant-bound via the `User` row |
| Last-admin protection (new) | `where: { organizationId, id: { not: excludeUserId }, ... }` | scoped to the same organization only |

No operation depends on client-supplied tenant identity anywhere — every function's only trusted `organizationId` source is `req.auth.organizationId`, populated exclusively by the already-approved `authenticate` middleware from a verified access token.

## 7. Validation Review

- `createUserSchema`: `name` (1–240, trimmed), `email` (valid email, ≤320, lowercased), `password` (12–128) — all required, `.strict()` (no unknown fields).
- `updateUserSchema`: all four fields optional, `.strict()`, plus `.refine(v => Object.keys(v).length > 0)` to reject an empty/no-op payload — a good, deliberate validation touch.
- `usersListSchema`: `page`/`limit` coerced and bounded (`page ≥ 1`, `1 ≤ limit ≤ 100`, defaults `1`/`20`), `search` optional bounded string, `status` a closed enum matching the actual `RecordStatus` values, `roleId` a UUID, `sortBy` a closed 3-value enum (`createdAt`/`updatedAt`/`name`), `sortOrder` a closed 2-value enum — `.strict()`, verified rejecting `branchId`/`username`/unsupported `sortBy` values via the existing tests. The `sortBy` enum is what makes the repository's dynamic `orderBy: { [sortField]: ... }` safe from injection — the key can only ever be one of three literal, pre-validated strings.
- `userIdSchema`/`userStatusSchema`/`userRolesPermissionsSchema`: UUID-validated id, closed 2-value status enum, and a bounded/deduplicated (`transform(v => [...new Set(v)])`) permissions array — all `.strict()`.
- Email handling is consistent across create/update (validated, lowercased before storage/lookup).
- Sanitization: `search` is passed through Prisma's parameterized `contains`/`insensitive` filter, never raw SQL — no injection risk.

No validation gap was found in this module's own schemas.

## 8. Repository Review

`listOrganizationUsers` uses `prisma.$transaction([count, findMany])` — exactly two queries for a paginated list, not N+1. Filtering (`status`, `roleId`, `search`) and sorting (`sortBy`/`sortOrder`, mapped through the closed enum) are all applied inside the single `findMany` call, not post-fetched and filtered in application code. The `User` model carries `@@index([organizationId, status])`, which directly serves the most common listing shape (tenant + status filter); there is no dedicated index for `roleId` alone or for the `search` `contains` filter — `contains`/ILIKE-style search cannot use a standard B-tree index efficiently regardless, and would need a trigram/GIN index to scale well. This is a legitimate future performance consideration at large user-table sizes, not a present defect, and adding an index would require a Prisma schema change and migration — both explicitly out of this review's permitted scope. Flagged in §13, not fixed.

No unnecessary queries were found beyond the two new last-admin-protection lookups added in this review, each of which is a single, narrowly-scoped, indexed-by-primary-key-and-relation query, invoked only on the specific mutation paths that need it (not on every request).

## 9. RBAC Review

Every route requires `authenticate` then `requireEffectivePermission('manage_users')` — verified live (no route in this module is reachable without both). Role changes go through `updateUserRolePermissions`, which validates the candidate role exists, validates every requested permission exists in the approved catalog, and validates the requested permissions are a subset of what the candidate role actually grants — the effective permissions a user ends up with are still determined solely by the already-approved `resolveEffectivePermissions` resolver reading real role relations, not by anything this endpoint writes beyond `roleId`.

**Self Protection:** now consistently enforced across every path that can disable the caller's own account — the dedicated status endpoint (pre-existing), the general update endpoint (fixed in this review), and outright self-delete (pre-existing, `AUTH_USER_SELF_DELETE_FORBIDDEN`) and self-role-change (pre-existing, `AUTH_SELF_ROLE_CHANGE_FORBIDDEN`).

**Last Admin Protection:** was entirely absent; now enforced on disable, delete, status→`INACTIVE` (both the dedicated and general endpoints), and role-change-away-from-`manage_users` — see §5 for detail and §13 for the stated scope boundary (role-derived only, not override-aware, since override write functionality doesn't exist yet).

## 10. Test Review

Pre-existing coverage was already solid: every one of the seven workflows had success-path, failure-path, permission/ownership-path (self-protection, cross-tenant), and validation-path tests, all genuinely exercising the real service functions (not shape-only assertions) with concrete mock repositories and precise `toMatchObject`/`toHaveBeenCalledWith` assertions. No vacuous test (`expect(true).toBe(true)` or equivalent) was found anywhere in this module's test files — a positive contrast with several other modules already reviewed in this codebase's review chain.

Gap found, and closed in this review: no test covered the self-protection bypass via the general update endpoint, nor last-admin protection anywhere, nor the missing `createUser`/`updateUser` audit calls — because none of those behaviors existed until this review's fixes. Ten new tests were added across four files (`users-create.test.ts`, `users-update.test.ts`, `users-delete.test.ts`, `user-status.test.ts`, `user-roles-permissions.test.ts`) covering: audit recording for create/update, the general-update self-disable rejection, and both the "blocked" and "allowed" sides of last-admin protection for delete, status, general update, and role demotion.

Remaining gap, not closed (consistent with every other module already reviewed in this codebase's review chain, and with Docker/PostgreSQL being unreachable in this environment throughout): no test exercises the real HTTP route end-to-end against a live or fully-simulated database with an actually-granted permission — every test calls the service layer directly with a mocked repository. This review independently verified the real router + `authenticate` + `requireEffectivePermission` composition live (unauthenticated → 401 on every route; authenticated-but-unresolvable-permission → 403, proving fail-closed behavior even under a database/resolution error) to compensate, but that verification is not captured as a regression test.

## 11. Bugs Found

1. **RBAC self-protection bypass** — `PATCH /users/:userId` (general update) could set `status: 'INACTIVE'` on the caller's own account without the protection `PATCH /users/:userId/status` already enforced. **Fixed.**
2. **No last-administrator protection** — disabling, deleting, or role-changing the only `manage_users` holder in an organization had no guard, risking permanent lockout from user/permission management. **Fixed** (delete, status, general update, and role-change paths).
3. **Inconsistent audit coverage** — `createUser`/`updateUser` recorded no audit event, unlike the module's other three mutating operations. **Fixed.**

No other functional bug was found in this module's own code.

## 12. Conservative Fixes Applied

- `src/modules/users/repository.ts`: added `userHasManageUsersRole` and `countOtherActiveManageUsersHolders` — two narrowly-scoped, tenant-scoped read queries, no schema change.
- `src/modules/users/service.ts`: added a shared `assertLastAdminSafe` helper; wired it into `deleteUser`, `updateUserStatus`, `updateUser`, and `updateUserRolePermissions`; added the `actorUserId`/self-status-protection check and an audit call to `updateUser`; added `actorUserId`/an audit call to `createUser`. All existing function behavior for non-triggering inputs is unchanged (verified by the full pre-existing test suite still passing unmodified in its assertions).
- `src/modules/users/controller.ts`: `createUserController`/`updateUserController` now pass `req.auth?.userId` through to the service (previously only `updateUserController` needed a signature update for the fix; `createUserController` was updated for audit-actor consistency).
- Tests: updated `users-create.test.ts` and `users-update.test.ts` for the new function signatures (and fixed a stray `require()` call in the same ESM test file to a proper `import` while touching that line); added 10 new tests across five files covering the three fixes above, including both the "blocked" and "allowed" sides of last-admin protection.
- No file outside `server-v2/src/modules/users/` and its own tests was modified. No Prisma schema, migration, or table was touched. No feature was added beyond closing the three gaps above.

Verification: `npm run typecheck` (0 errors), `npm run lint` (0 errors), `npm run build` (0 errors), full `npm run test` (177 passed / 2 failed / 1 skipped of 180 — the 2 failures are the same pre-existing `tests/auth-module.test.ts` Docker/PostgreSQL-environmental failures documented throughout this project's entire review history, unrelated to Users; all 8 Users-module test files pass, 30/30 tests including the 10 new ones). Live HTTP verification via supertest against the real mounted router confirmed every route requires authentication and fails closed on unresolvable authorization.

## 13. Remaining Risks

- **`types.ts` is dead placeholder code**, unused anywhere. Not removed — dead-code cleanup isn't among this review's permitted fix categories (Bug/Security/Validation/RBAC/Multi-Tenant/Repository/API/Test/Audit). Low risk, purely cosmetic.
- **`updateUserRolePermissions`'s `permissions` request field is validation-only** — it constrains what can be requested but never independently grants anything beyond the target role's own catalog-defined permissions. Not a vulnerability (verified), but a confusing field name/contract for future API consumers, since it looks like it grants specific permissions when it does not.
- **Audit events are not persisted to any real backend anywhere in this codebase** — `audit` is an optional dependency nobody currently wires with a live instance, in this module or in the already-approved `auth` module. This is a pre-existing, deliberately-deferred architectural gap (a future "Audit Logging" phase, explicitly out of scope for this review to start), not something introduced by or unique to Users.
- **Last-admin protection is role-derived only**, not aware of per-user permission overrides, since override write functionality doesn't exist yet in this module (Permission Administration, explicitly out of scope).
- **Search filtering (`contains` on `fullName`/`email`) has no supporting index** — fine at current/expected scale; would need a trigram/GIN index and a migration to scale further, both out of this review's permitted scope.
- **No committed test exercises the real HTTP route against a live database with a genuinely granted permission** — compensated by live manual verification in this review (§10), consistent with every other module in this codebase's review history, and consistent with Docker/PostgreSQL being unreachable in this environment.

None of the above blocks production use of this module as currently scoped.

## 14. Production Readiness Score

| Dimension | Score /10 | Basis |
|---|---:|---|
| Correctness | 9 | All seven workflows behave as specified; the three real bugs found were fixed and verified; remaining items are minor or explicitly out of scope. |
| Maintainability | 8 | Clean layering, consistent error/response contracts, mostly consistent naming; one dead placeholder file and some redundant import statements are the only blemishes. |
| Security | 9 | Strong tenant isolation and mass-assignment protection verified at the repository level; fail-closed authorization verified live; the self-protection bypass and last-admin lockout risk — the two most consequential findings — are now closed. The one residual point (audit sink not wired) is a pre-existing, codebase-wide, explicitly out-of-scope architectural gap, not a defect in this module's own logic. |
| Performance | 8 | Correct two-query pagination, no N+1, indexed on the common `(organizationId, status)` filter shape; unindexed free-text search is a legitimate but non-urgent future scaling item. |
| Testability | 8 | Every function accepts an injectable repository/audit dependency; coverage is genuinely behavioral, not shape-only, and now includes the three fixes; the gap is the lack of a live end-to-end HTTP test, shared with every other module reviewed in this codebase. |
| Production Readiness | 9 | Mounted, reachable, authenticated, authorized, tenant-isolated, self-protection and last-admin-protection now in place, verified via the full command chain and live HTTP probes. |

## 15. Final Recommendation

The Users module is correctly layered, tenant-isolated at every operation, protected against mass assignment and privilege escalation, and — after the three conservative fixes applied in this review — closes the two gaps (self-protection bypass, missing last-administrator protection) that could otherwise have caused real account-lockout or organization-lockout incidents in production. Audit coverage is now consistent across all five mutating operations. No blocking issue remains.

**USERS MODULE: PRODUCTION READY**
