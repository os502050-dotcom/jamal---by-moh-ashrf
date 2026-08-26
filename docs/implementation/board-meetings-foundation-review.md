# Board & Meetings Foundation — Independent Review

Independent verification of the Board & Meetings Module Inventory and Foundation phases. Every claim in both prior reports was checked directly against the actual code, not taken on trust. Four conservative fixes were found necessary and applied, each within the allowed categories (Contracts, Schemas, Error Codes, Security Foundation/Permission bindings).

## 1. Executive Summary

Board & Meetings is implemented as **two separate, independent module directories** — `src/modules/board/` and `src/modules/meetings/` — not one unified module, despite the task naming them as one feature area. Both are genuinely scaffold-only: neither router is mounted, neither repository/service has a concrete implementation, and no Prisma schema change was made. Most claims in `board-meetings-module-inventory.md` and `board-meetings-foundation-report.md` were verified accurate.

Four genuine gaps were found and fixed, all within this task's allowed-fix categories:

1. **Error Codes — genuine duplication across the two module registries.** `board/errors.ts` declared its own `MEETING_NOT_FOUND: 'MEETING_NOT_FOUND'`, byte-for-byte identical to the one properly owned by `meetings/errors.ts`, and it was never referenced anywhere in the `board` module's own code. Removed the duplicate from `board/errors.ts`.
2. **Security Foundation / Permission bindings — the `meetings` module had no permission map of its own.** Every other module reviewed in this program (Documents, Budget, and `board` itself) defines its own `*_PERMISSION_MAP` constant as the single source of truth for its RBAC bindings; `meetings/security.ts` had only tenant rules, with no equivalent map, meaning a future implementation would either need to reach into the sibling `board` module or hardcode permission strings directly. Added `MEETING_PERMISSION_MAP` referencing the same two catalog keys `board`'s own map already points at for meetings.
3. **Contracts — `status` fields typed as a bare `string`.** `MeetingSummaryDto.status` and `BoardDecisionSummaryDto.status` were typed as unconstrained `string`, even though both map to Prisma's shared `RecordStatus` enum (7 specific values) — providing zero compile-time protection against an invalid status value flowing through. Added `MeetingStatus`/`BoardDecisionStatus` union types mirroring all 7 real `RecordStatus` values, the same fix pattern already applied to `BudgetStatus` in the Budget Foundation Review.
4. **Schemas / Date validation gap.** `meetingFoundationSchema.startsAt` accepted any parseable date with no bound, including nonsensical values (e.g. year 1500 or year 2300). Added a sanity range (`2000-01-01` to `2200-12-31`), mirroring the exact same date-range convention already established for Budget's `fiscalYearSchema`.

Architecture (aside from the module-split observation below), repository/service interface design, DTO safety, and the remaining permission-catalog bindings were all found correct on direct inspection. All required commands pass, and each fix is covered by a new test. No regression was introduced against the established baseline.

**Verdict: the module is valid to proceed to the remaining workflows.**

## 2. Architecture Review

Files reviewed: `board/{types,schemas,repository,service,controller,routes,security,errors,index}.ts` and the identical file set under `meetings/`.

- **Two independent modules, not one.** `board` and `meetings` are fully separate directories with no cross-module import in either direction — confirmed by tracing every `import` statement in both. `BoardDecisionSummaryDto.meetingId` is a plain `string | null` scalar, not a reference to any type from the `meetings` module. This is a legitimate architectural choice (mirrors the Prisma-level relationship, where `BoardDecision.meetingId` is a nullable FK, not an embedded object) but is worth naming explicitly since the task frames this as one feature area — a future workflow phase will need to decide whether `board` and `meetings` remain independently RBAC-gated modules (as they are now, modulo the fix in Section 7) or are merged.
- **`controller.ts`** in both modules is a bare `RequestHandler` type alias, and **`routes.ts`** in both instantiates a live `Router()` rather than the inert array placeholder used by the earlier-generation modules (Users/Beneficiaries/Aid Requests). This is the same recurring architectural deviation already flagged in the Documents and Budget Foundation Reviews, now confirmed to repeat for a third and fourth module. Confirmed via `routes/index.ts` that neither router is mounted — no live risk. Not fixed, for the same reasons already given in those two prior reviews (Routes/Controller shape is not one of this task's allowed-fix categories, and it carries no live risk while unmounted).
- **`repository.ts`/`service.ts`** in both modules are pure interfaces with no concrete implementation — consistent with Budget's more-conservative-than-Documents Foundation pattern.

**Circular dependency check** (explicitly required by this task), traced across both modules:

```
board/controller.ts    → express (external)
board/repository.ts    → ./types.js (internal)
board/routes.ts        → express (external)
board/schemas.ts       → zod (external)
board/service.ts       → ./types.js (internal)
board/types.ts         → (no imports — leaf)
board/security.ts, errors.ts, index.ts → (no imports)
meetings/controller.ts → express (external)
meetings/repository.ts → ./types.js (internal)
meetings/routes.ts     → express (external)
meetings/schemas.ts    → zod (external)
meetings/service.ts    → ./types.js (internal)
meetings/types.ts      → (no imports — leaf)
meetings/security.ts, errors.ts, index.ts → (no imports)
```

Two independent two-edge DAGs, no cycle within either module, and — confirmed by direct grep — **no import at all between `board` and `meetings`**. No circular dependency found, and no hidden coupling either.

**Responsibility boundaries / controller thinness**: both controllers are bare type aliases with zero logic — trivially satisfies "no business logic in controller," since nothing is implemented yet.

**Tenant-first architecture**: every declared repository/service method in both modules takes `organizationId` as its first parameter — confirmed consistent across `findMember`, `findDecision`, and `findMeeting`/`getMeeting`.

## 3. Contracts Review

`BoardMemberSummaryDto`, `BoardDecisionSummaryDto`, `MeetingSummaryDto` were checked field-by-field against the real Prisma `BoardMember`/`BoardDecision`/`Meeting` models (read directly from `prisma/schema.prisma`, not from either report).

| DTO field | Prisma field | Match |
|---|---|---|
| `BoardMemberSummaryDto.{id,organizationId,userId,name,role,active}` | `BoardMember.{id,organizationId,userId?,name(240),role(120),active}` | ✓ field-for-field |
| `BoardDecisionSummaryDto.{id,organizationId,meetingId,decision,status,decidedAt}` | `BoardDecision.{id,organizationId,meetingId?,decision,status,decidedAt?}` | ✓ field-for-field |
| `MeetingSummaryDto.{id,organizationId,title,startsAt,status}` | `Meeting.{id,organizationId,title(240),startsAt,status}` | ✓ field-for-field |

No invented field, no missing field, no future-workflow field (attendance, vote, minutes, resolution number) introduced ahead of schema support — consistent with the task's explicit prohibition on future-workflow contracts.

**Genuine gap found and fixed**: `Meeting.status` and `BoardDecision.status` are both typed `RecordStatus` in Prisma — the same shared 7-value enum (`ACTIVE, INACTIVE, PENDING, APPROVED, REJECTED, CANCELLED, EXPIRED`) already found to be under-represented in `BudgetStatus` during the Budget Foundation Review. Here the gap was more severe: `MeetingSummaryDto.status` and `BoardDecisionSummaryDto.status` were typed as a **bare, unconstrained `string`** — not even a partial union — meaning any string value, valid or not, would type-check silently. Fixed by adding `MeetingStatus` and `BoardDecisionStatus` union types, each enumerating all 7 real `RecordStatus` values (deliberately not a "sensible subset," for the same reason established in the Budget review: narrowing to a hand-picked subset would silently and incorrectly claim the column cannot hold values it actually can). Covered by a new type-level test in both cases.

**Return types**: `BoardRepository.findMember`/`findDecision` and `BoardService.getMember`/`getDecision` return matching `Promise<...SummaryDto | null>` shapes; `MeetingsRepository.findMeeting`/`MeetingsService.getMeeting` likewise match. Consistent.

**Unused declared identifier types** (documented, not fixed — consistent with the same judgment already made for `DocumentIdentifier`/`BudgetIdentifier` in the two prior Foundation reviews): `BoardIdentifier` and `MeetingIdentifier` are declared but neither module's repository/service uses them, both taking plain separate `organizationId`/`...Id` parameters instead. Harmless, carried-over pattern.

**No mass assignment path exists**: no repository method currently accepts a free-form input object, and every schema (`boardMemberFoundationSchema`, `boardDecisionFoundationSchema`, `meetingFoundationSchema`) is `.strict()`.

## 4. DTO Review

None of the three DTOs return a Prisma model, a relation object, or internal-only metadata. `BoardMemberSummaryDto.userId` correctly reflects the Prisma model's nullable, relation-less scalar (the inventory's own disclosed risk — "No unique identity constraint or relation for BoardMember.userId" — is honestly carried through into the DTO's type, not hidden). `BoardDecisionSummaryDto.decision` includes the actual decision text, appropriate given `view_board_decisions` is already gated at `high` sensitivity — the elevated access control, not DTO field-stripping, is the correct place to protect this content, consistent with the pattern already established for `Document`'s `checksum` field in the Documents Foundation Review.

The one DTO-safety-adjacent defect found (loosely-typed `status`) is addressed in Section 3 as a Contracts fix, since it is a type-strictness issue rather than a field-exposure issue.

## 5. Schemas Review

`boardMemberIdSchema`, `boardDecisionIdSchema`, `meetingIdSchema` — all `.strict()` UUID-only schemas, correctly validating shape and rejecting unknown fields (confirmed by test).

`boardMemberFoundationSchema` — `name` (1–240) and `role` (1–120) bounds match `BoardMember.name VarChar(240)`/`role VarChar(120)` exactly. `userId` correctly `.nullable().optional()`, matching the optional nullable scalar.

`boardDecisionFoundationSchema` — `decision` bounded to 1–4000 characters; `BoardDecision.decision` is an unbounded Postgres `TEXT` column in Prisma, so this is purely an application-level ceiling, not mirroring a DB constraint — a reasonable, deliberate business bound for a decision record, not treated as a gap.

**Genuine gap found and fixed**: `meetingFoundationSchema.startsAt` was `z.coerce.date()` with no bound — any parseable date, including clearly nonsensical ones (year 1500, year 2300), would pass. Past dates themselves are legitimate (recording a meeting that already occurred is a normal case, so a "no dates in the past" rule would have been wrong to add), but an entirely unbounded range is a genuine "Date validation" gap matching this task's explicit checklist item. Fixed with a sanity range identical in spirit and bounds to the `fiscalYearSchema` convention already established for Budget: `.min(2000-01-01).max(2200-12-31)`. Covered by a new test asserting both a too-early and a too-late date are rejected.

All four foundation schemas remain `.strict()`, confirmed unchanged.

## 6. Repository Review

- **`BoardRepository`**: `findMember(organizationId, memberId)`, `findDecision(organizationId, decisionId)` — both tenant-first, both require the entity id alongside `organizationId`, no id-only lookup path.
- **`MeetingsRepository`**: `findMeeting(organizationId, meetingId)` — tenant-first, no id-only lookup.
- **Signature consistency**: all three methods follow the identical `(organizationId, entityId)` shape used by every other reviewed module's Foundation-phase repository.
- No implementation exists for either repository (pure interfaces, no Prisma import) — consistent with Budget's Foundation-phase minimalism.
- **No cross-tenant risk**: nothing is implemented yet, so there is no live query to assess, but the interface shape itself correctly makes `organizationId` a mandatory, non-optional first parameter everywhere.

## 7. Security Review

**RBAC bindings, `board` module**: `BOARD_PERMISSION_MAP` binds seven logical actions to seven catalog keys — all independently confirmed present in `permissionCatalog`:

| Key | Sensitivity | Dual approval |
|---|---|---|
| `view_board_members` | normal | false |
| `manage_board_members` | high | true |
| `view_meetings` | normal | false |
| `manage_meetings` | high | true |
| `view_board_decisions` | **high** | false |
| `manage_board_decisions` | critical | true |
| `approve_board_decisions` | critical | true |

`view_board_decisions` being stricter (`high`) than the other two "view" permissions (`normal`) is a deliberate, reasonable choice — decision content is more sensitive than meeting metadata or a member roster.

**Genuine gap found and fixed**: `meetings/security.ts` had only `MEETING_TENANT_RULES` — no `MEETING_PERMISSION_MAP` at all, unlike every other module reviewed in this program (`DOCUMENT_PERMISSION_MAP`, `BUDGET_PERMISSION_MAP`, and `board`'s own `BOARD_PERMISSION_MAP`). Since `meetings` is architecturally independent from `board` (Section 2), a future `meetings/routes.ts` implementation would have had no local, single-source-of-truth reference for its own permission bindings — it would need to either import from the sibling `board` module (an undesirable coupling for two otherwise-independent modules) or hardcode the permission strings directly (losing the safety of a shared constant). Fixed by adding `MEETING_PERMISSION_MAP = { view: 'view_meetings', manage: 'manage_meetings' }`, referencing the exact same two catalog keys `board`'s own map already uses for meetings — no new permission was invented. Covered by a new test asserting both maps agree on these two keys.

**Multi-tenant isolation**: `BOARD_TENANT_RULES = { organizationIdRequired: true, meetingSameTenant: true, decisionSameTenant: true, memberSameTenant: true }` and `MEETING_TENANT_RULES = { organizationIdRequired: true, participantSameTenant: true, decisionSameTenant: true }` — both declared-intent only (nothing enforces them yet, consistent with the Foundation-phase pattern). `meetingSameTenant`/`decisionSameTenant`/`memberSameTenant` on the `board` side and `participantSameTenant`/`decisionSameTenant` on the `meetings` side both anticipate the same underlying concern from each module's own perspective — reasonable, not duplicative, since they're declared by and for different modules.

## 8. Error Contracts Review

`BOARD_ERROR_CODES` (before this review): `{ BOARD_MEMBER_NOT_FOUND, MEETING_NOT_FOUND, BOARD_DECISION_NOT_FOUND, BOARD_ACCESS_DENIED, BOARD_VALIDATION_FAILED }`.
`MEETING_ERROR_CODES`: `{ MEETING_NOT_FOUND, MEETING_ACCESS_DENIED, MEETING_VALIDATION_FAILED }`.

**Genuine duplication found and fixed**: `MEETING_NOT_FOUND: 'MEETING_NOT_FOUND'` was declared **identically in both registries**. Confirmed by grep across the entire `src/` tree that this code is never actually thrown or referenced anywhere in the `board` module's own repository/service/controller — it was a leftover, most likely added because `BoardDecision.meetingId` optionally references a `Meeting`, but the *correct* owner of a "meeting not found" error is the `meetings` module, which already has its own copy. Since both modules produce HTTP responses independently, having the identical string in two registries would make the error's origin genuinely ambiguous to a client or a future maintainer reading either registry in isolation. Removed the duplicate from `board/errors.ts`, leaving `meetings/errors.ts` as the sole owner. Covered by a new regression-guard test asserting `BOARD_ERROR_CODES` no longer has this property.

**No other duplication found**: `MEETING_ACCESS_DENIED`/`MEETING_VALIDATION_FAILED` are not present in `BOARD_ERROR_CODES` (which correctly uses its own generic `BOARD_ACCESS_DENIED`/`BOARD_VALIDATION_FAILED` instead) — the overlap was narrowly the one code.

**Used-but-undefined check**: nothing is implemented in either module yet, so no code currently throws any of these error codes — every code in both registries is defined-but-unused, which is expected and consistent with the Foundation-phase convention already validated in the Documents and Budget Foundation Reviews (Foundation reserves error codes ahead of the workflow that will use them).

## 9. Tests Review

`tests/board-meetings-foundation.test.ts` — originally 2 tests, now 6:

1. `strictly validates member, decision, and meeting contracts` — unchanged, genuine behavioral assertions.
2. `binds tenant-scoped governance permissions` — unchanged.
3. **New**: `rejects meeting dates far outside a reasonable operating range` — covers the date-bound fix; asserts both a too-early (1500) and too-late (2300) date are rejected.
4. **New**: `gives the meetings module its own permission map matching the board module governance keys` — covers the `MEETING_PERMISSION_MAP` fix; asserts both modules' maps agree on the same two underlying catalog keys.
5. **New**: `does not duplicate MEETING_NOT_FOUND across the board and meetings error registries` — the regression guard for the Error Contracts fix.
6. **New**: `BoardDecisionStatus and MeetingStatus include every value of the shared Prisma RecordStatus enum` — a type-level regression guard for the Contracts fix, analogous to the one added for `BudgetStatus`; the test only compiles (and `typecheck`/`build` only pass) if all 7 `RecordStatus` values are assignable to both status union types.

None of the six tests are vacuous. Coverage against the task's checklist (Contracts, DTOs, Schemas, Permission bindings, Error Codes) is now direct: Contracts via test 6, Schemas via tests 1 and 3, Permission bindings via tests 2 and 4, Error Codes via test 5. DTO shape has no dedicated runtime test, consistent with the same judgment already applied in the Documents and Budget Foundation Reviews — nothing constructs a DTO instance anywhere in real code yet.

## 10. Commands Executed

| Command | Result |
|---|---|
| `npm run prisma:validate` | Pass — schema valid |
| `npm run prisma:generate` | Pass — client generated (v6.19.3) |
| `npm run typecheck` (`tsc --noEmit -p tsconfig.json`) | Pass — no errors |
| `npm run lint` (`tsc --noEmit -p tsconfig.json`) | Pass — no errors |
| `npx vitest run tests/board-meetings-foundation.test.ts` | Pass — 6/6 tests |
| `npm run build` (`tsc -p tsconfig.json`) | Pass — no errors |
| `npx vitest run` (full suite) | 271 passed / 2 failed / 1 skipped / 274 total across 80 files |

## 11. Validation Results

All required foundation commands pass cleanly. The full-suite run shows exactly the same 5 failed test files (`account-lockout.test.ts`, `auth-me.test.ts`, `login-endpoint.test.ts`, `jwt-config.test.ts` fail to collect; `auth-module.test.ts` has 2 failing assertions) as every prior checkpoint in this review program — the same already-documented, environment-caused baseline (Docker Desktop/PostgreSQL unreachable at `localhost:5433`; a known JWT env-bootstrap fragility), unrelated to Board & Meetings. Totals grew from the last recorded full-suite baseline (263 passed/2 failed/1 skipped/266 total, 78 files, recorded during the Budget Foundation Review) to 271 passed/2 failed/1 skipped/274 total, 80 files — the +8 tests/+2 files are fully explained by this review's own additions (4 new tests to the pre-existing Board & Meetings foundation file) plus unrelated growth elsewhere in the suite between sessions. **No new regression was introduced.**

## 12. Conservative Fixes

Four fixes were applied, each within the allowed "Contracts," "Schemas," "Error Codes," and "Permission bindings/Security Foundation" categories respectively.

**1. Error Codes — duplicate `MEETING_NOT_FOUND` across two registries.**
File: `server-v2/src/modules/board/errors.ts`.
Removed `MEETING_NOT_FOUND: 'MEETING_NOT_FOUND'` from `BOARD_ERROR_CODES` (confirmed unused anywhere in the `board` module by grep across `src/`). **Why**: identical to the code already correctly owned by `meetings/errors.ts`; keeping it in both registries makes the error's origin ambiguous. **Test**: new assertion that `BOARD_ERROR_CODES` no longer has this property.

**2. Security Foundation / Permission bindings — `meetings` module had no permission map.**
File: `server-v2/src/modules/meetings/security.ts`.
Added `export const MEETING_PERMISSION_MAP = { view: 'view_meetings', manage: 'manage_meetings' } as const;`. **Why**: every other module in this program defines its own permission-map constant; `meetings` had none, despite being architecturally independent from `board`. No new permission was created — both keys already existed in the catalog and in `board`'s own map. **Test**: new assertion that both modules' maps agree on these two keys.

**3. Contracts — untyped `status` fields.**
Files: `server-v2/src/modules/board/types.ts`, `server-v2/src/modules/meetings/types.ts`.
Added `BoardDecisionStatus`/`MeetingStatus` union types (all 7 `RecordStatus` values) and retyped `BoardDecisionSummaryDto.status`/`MeetingSummaryDto.status` from bare `string` to these unions. **Why**: both fields map to Prisma's `RecordStatus` enum but had zero compile-time protection; the same class of gap already fixed for `BudgetStatus`. **Test**: new type-level test asserting all 7 values are assignable to both union types.

**4. Schemas — unbounded meeting date.**
File: `server-v2/src/modules/meetings/schemas.ts`.
Added `.min(2000-01-01).max(2200-12-31)` to `meetingFoundationSchema.startsAt`. **Why**: the schema previously accepted any parseable date with no sanity bound; past dates are legitimate (recording historical meetings) so only an extreme-range bound was added, mirroring Budget's `fiscalYearSchema` convention. **Test**: new assertions that a year-1500 and a year-2300 date are both rejected.

**Verification**: `npx vitest run tests/board-meetings-foundation.test.ts` → 6/6 pass. Full command chain (Section 10) re-run after all four fixes, all pass. Full suite (Section 11) shows no new regression.

No other fix was applied. The `routes.ts`/`controller.ts` architectural-pattern deviations (Section 2) and the unused `BoardIdentifier`/`MeetingIdentifier` types (Section 3) were deliberately left unfixed, consistent with the same judgment already made for the identical patterns in the Documents and Budget Foundation Reviews.

## 13. Remaining Workflows

Unchanged from the Foundation report — still fully unimplemented, as required: Board member management, Meeting CRUD, Attendance, Voting, Quorum, Decisions/Resolutions, Assignments, Minutes, Meeting Attachments (deferred until Documents' attachment-linking is unblocked), and Audit/History integration. No route is mounted in either module; no repository/service implementation exists.

Recommended for a future phase (not blocking, not in scope for this review): decide whether `board` and `meetings` should remain two independently-gated modules or be unified, since the task frames them as one feature area but the code currently treats them as fully separate; align `routes.ts`/`controller.ts` to the earlier-generation modules' inert-placeholder pattern once that broader consistency question is settled for the whole codebase.

---

`BOARD & MEETINGS FOUNDATION: APPROVED`
