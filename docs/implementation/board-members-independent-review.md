# Board Members Core Operations — Independent Review

## 1. Files Reviewed

Source under review:
- `server-v2/src/modules/board/routes.ts`
- `server-v2/src/modules/board/controller.ts`
- `server-v2/src/modules/board/service.ts`
- `server-v2/src/modules/board/repository.ts`
- `server-v2/src/modules/board/schemas.ts`
- `server-v2/src/modules/board/validation.ts`
- `server-v2/src/modules/board/tenant.ts`
- `server-v2/src/modules/board/audit.ts`
- `server-v2/src/modules/board/context.ts`
- `server-v2/src/modules/board/types.ts`
- `server-v2/src/modules/board/errors.ts`
- `server-v2/src/modules/board/security.ts`
- `server-v2/src/modules/board/decision-state.ts`
- `server-v2/src/modules/board/index.ts`

Tests under review:
- `server-v2/tests/board-members-core.test.ts`
- `server-v2/tests/board-members-repository.test.ts`
- `server-v2/tests/board-members-http.test.ts`

Adjacent references consulted:
- `server-v2/prisma/schema.prisma` — `BoardMember` and `User` models
- `server-v2/src/middleware/auth.ts` and `server-v2/src/auth/jwt.ts` — actor/tenant context source
- `server-v2/src/permissions/middleware.ts` and `server-v2/src/permissions/catalog.ts` — RBAC entries for `view_board_members` and `manage_board_members`
- `server-v2/src/routes/index.ts` and `server-v2/src/server.ts` — router mount at `/api/v2/board`
- `server-v2/src/modules/users/*` — user existence and organization scoping patterns
- Prior report: `docs/implementation/board-members-core-operations-report.md`

## 2. Observations

Reviewed each layer against the reported behavior. Observations classified as non-blocking:

1. **Reactivation audit type** — `PATCH /members/:id` with `{ active: true }` emits `BOARD_MEMBER_UPDATED` with `fields: ['active']` rather than a dedicated `BOARD_MEMBER_REACTIVATED` event. The reviewed scope does not require one; the field-level trail is sufficient. Not a defect.
2. **Deactivation concurrency error text** — When `deactivateMember` sees a race (found active, updated 0 rows), it throws `HttpError(409, 'Board member state changed concurrently', 'BOARD_MEMBER_ALREADY_INACTIVE')`. The message and code disagree slightly in tone but the semantic outcome (409, cannot proceed) is correct.
3. **`sortBy: 'active'`** — Allowed by `boardMemberListSchema` but not exercised in tests. `name` and `role` are covered. Repository order-by uses a straight `{ [sortBy]: sortOrder }` and is derived from an allow-listed enum, so no query-injection risk.
4. **Create accepts `active: false`** — `boardMemberFoundationSchema` permits creating an already-inactive member. The report treats this as intentional. No tenant/security implication.
5. **Application-level uniqueness for `BoardMember.userId`** — `BoardMember.userId` has no Prisma FK to `User` and no composite unique on `(organizationId, userId)`. Enforcement is entirely at the application boundary via `assertMemberUserLink`. This matches the report's explicit deferral of DB-level enforcement to a future migration.

No blocking defects were found.

## 3. Fixes Applied

None. Nothing observed rose to the level of a required correction inside the reviewed scope.

## 4. Tenant Isolation Verdict

Every read, list, count, create, update, and deactivate path routes through `boardMemberTenantWhere(organizationId, extra)` or, for the User existence check, through `{ organizationId, id: userId, deletedAt: null }`. Confirmed:

- `findMember`, `findMemberByUserId`, `listMembers`, `countMembers` all include `organizationId` in the `where`.
- `updateMember` and `deactivateMember` use tenant-scoped `updateMany` and then re-`findFirst` with the tenant predicate.
- `userBelongsToOrganization` filters on `organizationId` — no cross-tenant linking is possible via the service.
- No id-only updates. No post-fetch in-memory tenant filtering. No caller-supplied override of `organizationId` (spread order in `boardMemberTenantWhere` places `organizationId` last).

Repository tenant predicates are asserted directly against Prisma mock arguments in [board-members-repository.test.ts](server-v2/tests/board-members-repository.test.ts).

Verdict: **PASS**.

## 5. User Linking Verdict

- **Existence** — enforced by `userBelongsToOrganization` before any create/update accepts a `userId`.
- **Same organization** — the same query pins `organizationId`, so a User in another tenant is treated as not found (404 `BOARD_MEMBER_USER_NOT_FOUND`).
- **Duplicate binding** — `findMemberByUserId` with `excludeMemberId` correctly excludes the current member on update; duplicate returns 409 `BOARD_MEMBER_USER_ALREADY_LINKED`.
- **Unlink** — `userId: null` is accepted on update; `assertMemberUserLink` short-circuits on `null`/`undefined`.
- **Nullable userId / named-only** — supported at the schema, service, and Prisma model level (`userId String?`).
- **Deleted users** — `deletedAt: null` filter prevents linking to soft-deleted users.

Verdict: **PASS**.

## 6. RBAC Verdict

- `POST /members` → `manage_board_members`
- `GET /members` → `view_board_members`
- `GET /members/:id` → `view_board_members`
- `PATCH /members/:id` → `manage_board_members`
- `POST /members/:id/deactivate` → `manage_board_members`

Both keys exist in `permissionCatalog` with correct sensitivity and tenant scoping. The generic `manage_board` key is not used on any member route. `requireEffectivePermission` returns 401 without auth and 403 on missing permission; both are covered in [board-members-http.test.ts](server-v2/tests/board-members-http.test.ts).

Verdict: **PASS**.

## 7. Audit Verdict

- Event names: `BOARD_MEMBER_CREATED`, `BOARD_MEMBER_UPDATED`, `BOARD_MEMBER_DEACTIVATED` — all registered in `BOARD_AUDIT_EVENTS`.
- `buildBoardAuditEvent` sets top-level `action`, `entityType='board_member'`, `entityId`, `actorId`, `organizationId`, and details containing only field NAMES (`Object.keys(input)` or `['active']`). No names, roles, or linked-user IDs are recorded.
- Audit is emitted only after successful mutation — failure paths in `createMember`, `updateMember`, and `deactivateMember` throw before the `recordBoardAudit` call. Idempotent deactivation (already inactive) does not audit.
- Actor and tenant are drawn from `req.auth`, never from the request body (`BOARD_TENANT_RULES.actorNeverFromBody = true`).

Verdict: **PASS**.

## 8. Validation Verdict

- `boardMemberFoundationSchema` is `.strict()` — unknown keys including `organizationId` injection are rejected.
- `name` and `role` are trimmed and length-bounded (1–240 / 1–120).
- `userId` is a UUID, nullable, optional. Invalid UUIDs are rejected.
- `active` is a boolean, optional.
- `boardMemberUpdateSchema` derives from the foundation schema, keeps strict mode, and additionally refuses empty payloads via `refine(v => Object.keys(v).length > 0, …)`.
- `boardMemberListSchema` is strict, coerces `page`/`pageSize` from strings, caps `pageSize` at 100, and constrains `sortBy` and `sortOrder` to enums.
- `boardMemberIdSchema` is strict and validates the UUID in `:id`.
- Controller parses `req.params`, `req.query`, and `req.body` before touching the service, so invalid input never reaches persistence.

Verdict: **PASS**.

## 9. Test Coverage Verdict

Verified test-by-test that the assertions match the reviewed code paths — no vacuous coverage:

- **Schemas** — accept/reject cases for create, list, update; unknown key rejection; empty update rejection; `organizationId` injection rejection; nullable unlink; string→boolean coercion for `active`.
- **Repository** — asserts exact Prisma `where` arguments for create, findMember, findMemberByUserId (including `id: { not: excludeMemberId }`), listMembers/countMembers with search + filters + sort + pagination, tenant-scoped `updateMany` for update and `active-only` `updateMany` for deactivate, plus the User lookup shape.
- **Service** — named-only vs linked create, missing/cross-tenant user (404 + no audit), duplicate binding on create and update (409), safe DTO (no `organizationId` leak), list envelope, update field forwarding, 404 on missing member, deactivation success + idempotency + no redundant audit.
- **HTTP** — five routes mount at their expected paths and return 201/200 with the `{ data, meta.requestId, error }` envelope, 401 without auth, 403 without permission, 422 on validation failure (including `organizationId` injection blocked before the service), and 404 mapped from `HttpError`.

No test claimed coverage that the code does not deliver.

Minor gap noted (not required): `sortBy: 'active'` is allowed but not exercised. Risk is negligible because the order-by comes from an enum-restricted allow-list and is spread through a typed Prisma orderBy.

Verdict: **PASS**.

## 10. Verification Results

Executed from `server-v2/`:

| Command | Result |
| --- | --- |
| `npx vitest run tests/board-members-core.test.ts tests/board-members-repository.test.ts tests/board-members-http.test.ts` | **PASS — 18/18** |
| `npx vitest run tests/board` (full Board suite) | **PASS — 46/46 across 9 files** |
| `npm run typecheck` | **PASS** |
| `npm run lint` | **PASS** (project-defined as `tsc --noEmit`) |
| `npm run prisma:validate` | **PASS** — schema valid |
| `npm run build` | **PASS** |

`npm run prisma:generate` and the full `npm test` sweep were not re-executed in this review. The prior report documents them as previously passing (Prisma Client 6.19.3) and noted only pre-existing, out-of-scope failures in Auth suites due to missing environment variables. Nothing in the current diff would plausibly change either outcome, and rerunning them adds no signal to Board Members Core Operations.

## 11. Final Decision

All five endpoints, tenant scoping, user-linking safety, specialized RBAC, audit contract, strict validation, repository query shape, and layered tests were reviewed independently against the code. No blocking defects were found; the non-blocking observations in §2 are design choices consistent with the reviewed scope.

**BOARD MEMBERS INDEPENDENT REVIEW: APPROVED**
