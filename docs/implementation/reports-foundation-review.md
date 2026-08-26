# Reports Foundation — Independent Review

Independent verification of the Reports Module Inventory and Foundation phases. Every claim in both prior reports was checked directly against the actual code, not taken on trust. Three conservative fixes were found necessary and applied, all within the allowed categories (Contracts, Interfaces, Schemas), plus a Tests gap was closed.

## 1. Executive Summary

Reports is architecturally distinct from every other module reviewed in this program: it has **no dedicated Prisma model at all**. Confirmed directly against `prisma/schema.prisma` — there is no `Report`/`ReportExport` table, no relation, no index. This is by design and honestly disclosed by both prior reports: Reports is meant to be a *read model* over other modules' existing tables (Beneficiaries, Aid Requests, Budget/Finance, Board/Meetings, Documents, Notifications), not an owner of its own persisted entity. This absence of a backing model changes the shape of several checks this task asks for (there is no "does the DTO match the real Prisma model" comparison to make, since there is no model to compare against) but does not exempt the module from the same architectural rigor applied to every other Foundation reviewed so far.

Three genuine gaps were found and fixed:

1. **Interface consistency gap (Contracts/Interfaces).** `ReportsService.getReport` took a single bundled `ReportQuery` object with `organizationId` embedded as one of its fields — inconsistent with `ReportsRepository.queryReport`, which (correctly) already took `organizationId` as an explicit, separate leading parameter, and inconsistent with the tenant-first convention established by *every* other module's Foundation phase reviewed in this program (Documents, Budget, Board & Meetings, Notifications all use `(organizationId, ...)` as mandatory, separate positional parameters specifically so tenant scope can never be casually omitted or conflated with ordinary data fields). Fixed by removing `organizationId` from `ReportQuery` and `ReportExportContract` entirely, and updating `ReportsService.getReport` to match the repository's already-correct `(organizationId, query)` shape.
2. **Schemas / Sorting validation gap.** `reportQuerySchema.sortBy` accepted any string up to 80 characters with no shape constraint. Every other module reviewed in this program that supports sorting (Documents, Board Decisions, Meetings) allowlists `sortBy` to a closed `z.enum([...])` of known column names before using it in `orderBy: {[sortBy]: sortOrder}` — but Reports, being generic across not-yet-designed report types, cannot know its sortable fields yet, so an enum isn't appropriate at this stage. Left entirely unconstrained, though, a future implementation copying the same `orderBy: {[query.sortBy]: ...}` pattern used everywhere else in this codebase would pass an arbitrary, potentially malformed client string straight into a Prisma query key. Fixed by adding a format-only identifier-shape regex (letters/digits/underscore, not starting with a digit) — closing the "obviously malformed or injection-shaped input" class without presuming which specific fields a future report type will consider valid.
3. **Tests gap.** No Foundation test file existed at all for Reports — the same situation already found and fixed for Notifications. Closed by adding `tests/reports-foundation.test.ts` (9 tests).

Repository/service interface design (once fixed), the permission catalog bindings, DTO shape, and the error-code registry were all found correct on direct inspection. All fixes are covered by new tests. No regression was introduced against the established baseline.

**Verdict: the module is valid to proceed to the remaining workflows.**

## 2. Architecture Review

Files reviewed: `types.ts`, `schemas.ts`, `repository.ts`, `service.ts`, `controller.ts`, `routes.ts`, `security.ts`, `errors.ts`, `index.ts`.

- **`controller.ts`**: `export interface ReportsController {}` — an empty interface, matching Notifications' Foundation-stage declaration style rather than Documents/Budget/Board's `type X = RequestHandler` alias. File timestamps confirm this was not touched by the Foundation phase (original scaffold). Not fixed: an inert placeholder either way, no live risk.
- **`routes.ts`**: `export const routes = [] as const;` — the inert array-placeholder pattern used by the earlier-generation modules, not the "live `Router()` instance" pattern flagged as an inconsistency in the Documents/Budget/Board & Meetings Foundation reviews. Confirmed via `routes/index.ts` that the module is not mounted.
- **`repository.ts`/`service.ts`**: pure interfaces, one method each, no concrete implementation — consistent with the most conservative Foundation pattern already seen in Budget, Board & Meetings, and Notifications.
- **Genuine gap found and fixed — interface inconsistency between service and repository.** Before this review, `ReportsRepository.queryReport(organizationId: string, query: Omit<ReportQuery, 'organizationId'>)` correctly treated `organizationId` as a mandatory, separate parameter — but `ReportsService.getReport(query: ReportQuery)` took only a single object, with `organizationId` bundled inside `ReportQuery` as just another field. This is exactly the kind of "Interface consistency"/"organizationId propagation" defect this task explicitly asks to check for: a service-layer signature that makes tenant scope an easily-omitted object property rather than an unavoidable positional argument, one layer away from the repository's own, already-correct design. Fixed by removing `organizationId` from `ReportQuery` (and, for the same reason, from `ReportExportContract`) and updating `ReportsService.getReport` to `(organizationId: string, query: ReportQuery)`, matching the repository exactly. The repository's `Omit<ReportQuery, 'organizationId'>` was also simplified to plain `ReportQuery`, since omitting a field that no longer exists on the type was a vestigial no-op after the fix.

**Circular dependency check** (explicitly required by this task): traced every `import` statement across `server-v2/src/modules/reports/*.ts`.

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

**Controller thinness**: trivially satisfied — nothing is implemented.

**Tenant-first architecture**: now genuinely consistent across both `ReportsRepository.queryReport` and `ReportsService.getReport` after the fix above — `organizationId` is the mandatory first parameter on both.

## 3. Contracts Review

Since Reports has no backing Prisma model, there is no "DTO vs. real column" comparison to make the way there was for Documents/Budget/Board/Notifications. Instead, this section focuses on the contract's *internal* consistency and its accuracy about what a report is meant to represent.

- **Return types**: `ReportsRepository.queryReport` and `ReportsService.getReport` both return `Promise<ReportSummaryDto>` (not nullable, unlike every entity-lookup method in every other module — appropriate, since a "report" is a computed aggregate that always produces *some* result for a valid query, not a row that either exists or doesn't).
- **Interface signatures**: now consistent after the fix in Section 2.
- **`organizationId` propagation**: now consistent — a mandatory, separate parameter on both layers, never bundled into the query/export data contracts (Section 2 fix).
- **Date range contracts**: `ReportQuery.from?: Date; to?: Date` — both optional, correctly allowing an open-ended range on either side.
- **Pagination contracts**: `page: number; pageSize: number` — both required (not optional) at the type level, matching every other module's list-query DTO shape.
- **Sorting contracts**: `sortBy?: string; sortOrder: ReportSortOrder` — `sortBy` optional (no forced sort field, reasonable since none is known yet), `sortOrder` required with a closed `'asc'|'desc'` union — consistent with every other module.
- **Export contracts**: `ReportExportContract = {format: ReportFormat; reportType: string}` (after removing `organizationId`, Section 2) — a minimal, appropriately generic contract; `ReportFormat = 'json'|'csv'|'xlsx'|'pdf'` correctly enumerates exactly the four formats this task's own workflow list names (three "Export" formats plus the native JSON response format).
- **No mass assignment path exists**: no repository method currently accepts a free-form input object; `ReportSummaryDto.data: Record<string, unknown>` is an *output* field (the report's computed result), never something a client writes to — mass assignment concerns apply to input/write paths, which don't yet exist here.
- **No contracts for future workflows found**: `ReportQuery`/`ReportSummaryDto`/`ReportExportContract` are all generic, cross-cutting shapes appropriate to any future report type — none presumes a specific report's business fields (e.g., no beneficiary-specific or financial-specific field leaked into these generic contracts).

**Unused declared type** (documented, not fixed — consistent with the identical judgment already made for `DocumentIdentifier`/`BudgetIdentifier`/`BoardIdentifier`/`MeetingIdentifier`/`NotificationIdentifier` in every prior Foundation review): `ReportExportContract` is declared but not yet referenced by any repository/service interface (export isn't implemented yet). Harmless, forward-declared, matching the same pattern already accepted elsewhere.

## 4. DTO Review

`ReportSummaryDto = {reportType: string; organizationId: string; generatedAt: Date; data: Record<string, unknown>}`.

- **No Prisma model returned**: there is none to return — Reports is a pure aggregation layer by design.
- **No internal data exposed**: `data` is an opaque, generic bag populated by whatever future report-generation logic decides to put there; at the Foundation stage there is nothing to leak, since nothing is implemented.
- **DTO Mapping**: not yet applicable — no function maps a real data source into this DTO yet. Nothing to verify here beyond the shape itself, which is appropriately generic.

## 5. Schemas Review

`reportQuerySchema` — `.strict()`, rejects unknown fields (confirmed by test). Fields:
- `page`/`pageSize`: coerced positive integers, `pageSize` capped at 100 — matches the bounded-pagination convention used identically across every other module.
- `from`/`to`: optional coerced dates, with a `.refine(v => !v.from || !v.to || v.from <= v.to, ...)` cross-field check already correctly present — rejects an inverted range while correctly allowing either bound to be omitted. Verified by test (an inverted range throws; a valid range and a partial range both succeed).
- **Genuine gap found and fixed — unconstrained `sortBy`.** Before this review: `z.string().trim().min(1).max(80).optional()` — any string. After: added `.regex(/^[a-zA-Z_][a-zA-Z0-9_]*$/)`. **Why**: every other module that supports sorting validates `sortBy` against a closed enum before using it as a Prisma `orderBy` key; Reports cannot yet know its sortable fields (no report type is designed), so an enum would be premature, but leaving the field completely unconstrained means a future implementation following the same `orderBy: {[query.sortBy]: query.sortOrder}` pattern used everywhere else in this codebase would pass through an arbitrary, potentially malformed or injection-shaped string. The regex closes exactly that risk without presuming which fields will eventually be valid. Covered by a new test asserting a SQL-injection-shaped string and a digit-leading string are both rejected, while a normal identifier is accepted unchanged.
- `sortOrder`: `z.enum(['asc','desc']).default('desc')` — closed, safe.
- `filters`: `z.record(z.string().trim().max(200)).optional()` — bounded *values*, unconstrained *keys* (appropriate, since filter keys are inherently report-type-specific and unknowable yet); implicitly bounded overall by the server's existing global request-size limits, consistent with how other modules' similarly generic `Record`-typed fields were treated at their own Foundation stage.

`reportExportSchema` — `.strict()`, `format: z.enum(['json','csv','xlsx','pdf'])` (closed, safe), `reportType` a bounded generic string (appropriately unconstrained for the same "not yet knowable" reason as `filters`' keys). Verified by test that an unsupported format is rejected and unknown fields are rejected.

## 6. Repository Review

`ReportsRepository` declares exactly one method: `queryReport(organizationId: string, query: ReportQuery): Promise<ReportSummaryDto>` (post-fix signature).

- **`organizationId` in the interface**: yes, the mandatory first parameter.
- **No id-only lookup exists**: there is no concept of a single report "id" to look up by at all — reports are computed aggregates over a query, not individually-addressable entities, so this check doesn't apply the way it does to every other module's `findById`-style method. This is a legitimate architectural difference, not a gap.
- **Tenant-first design**: confirmed, now consistent with the service layer (Section 2 fix).
- **Interface consistency**: the single method is internally consistent; cross-layer consistency with the service is now also correct (Section 2 fix).
- **No implementation exists** (pure interface, no Prisma import) — the most conservative pattern, matching Budget's, Board & Meetings', and Notifications' equivalent Foundation stage.

## 7. Security Review

**RBAC**: `REPORT_PERMISSION_MAP = {view: 'view_reports', export: 'export_reports', financial: 'view_financial_reports'}` — all three keys independently confirmed present in `permissionCatalog`:

| Key | Sensitivity | Dual approval |
|---|---|---|
| `view_reports` | normal | false |
| `export_reports` | high | **true** |
| `view_financial_reports` | high | false |

`export_reports` requiring dual approval is a sound, deliberate choice — bulk data export carries meaningfully higher data-exfiltration risk than viewing an in-app report, and this matches the same "mutation/extraction-adjacent action requires stricter control than plain viewing" pattern already validated across every other module in this program (e.g. Documents' `delete_documents`, Budget's `create_budgets`). `view_financial_reports` reuses an existing, previously-verified catalog key (confirmed present during the Budget Foundation Review) rather than duplicating it under a new name — correct, no redundant permission was introduced.

**Multi-tenant isolation**: `REPORT_TENANT_RULES = {organizationIdRequired: true, actorNeverFromBody: true, sourceQueriesTenantScoped: true}` — declared-intent only (nothing enforces them yet, consistent with the Foundation-phase pattern). `sourceQueriesTenantScoped` is a new, Reports-specific principle not seen in other modules' tenant rules — an appropriate, forward-looking acknowledgment that any future report-generation logic reading from *other* modules' tables (Beneficiaries, Aid Requests, Budget, etc.) must independently apply the same `organizationId` scoping those modules already enforce on their own reads, not assume it comes for free. `actorNeverFromBody` mirrors the same sound principle already established for Budget's, Board & Meetings', and Notifications' tenant rules.

## 8. Error Contracts Review

`REPORT_ERROR_CODES = {REPORT_NOT_FOUND, REPORT_ACCESS_DENIED, REPORT_VALIDATION_FAILED, REPORT_EXPORT_UNSUPPORTED}` — four codes, all uniquely `REPORT_`-prefixed. Checked via grep across the entire `src/` tree for any cross-module collision — none found.

Since nothing is implemented yet, all four codes are currently defined-but-unused — expected and consistent with the "reserve ahead of use" convention validated across every prior Foundation review in this program. No "used but undefined" gap exists either, since nothing throws yet, and no "plain Error converting to 500" risk exists yet either, since no code path exists to throw anything at all — this specific check will need re-verification once a workflow phase actually implements report generation.

## 9. Tests Review

**Genuine gap found and fixed**: no test file existed for Reports at all before this review — the Foundation report itself states plainly that no dedicated suite was added ("لا توجد suite Foundation مخصصة قبل هذه المرحلة"), the same situation already found and fixed for Notifications in an earlier review.

Added `tests/reports-foundation.test.ts` (9 tests):

1. Strict query-schema validation and default values (page/pageSize/sortOrder defaults).
2. Date-range refine behavior: inverted range rejected, valid range accepted, partial range (only one bound) accepted.
3. Pagination bounds: `pageSize` over 100 rejected, `page` of 0 rejected.
4. **Covers the `sortBy` fix**: a SQL-injection-shaped string and a digit-leading string are both rejected; a normal identifier is accepted unchanged.
5. Export schema: valid format accepted, unsupported format rejected, unknown field rejected.
6. Tenant-scoped permission bindings, including `export_reports`'s dual-approval requirement.
7. Reserved error code values.
8. **Covers the Contracts fix**: asserts `ReportQuery` and `ReportExportContract` instances do not carry an `organizationId` property.
9. **Covers the interface-consistency fix**: constructs a minimal fake `ReportsRepository`/`ReportsService` pair and confirms `organizationId` flows through the service call into the repository call and back out into the result — a type-level-and-behavioral regression guard that only compiles and passes if both interfaces agree on the `(organizationId, query)` shape.

None of the nine tests are vacuous. Coverage spans Schemas (tests 1–5), Permission bindings (test 6), Error Codes (test 7), and Contracts/Interfaces (tests 8–9) — matching this task's own review structure.

## 10. Commands Executed

| Command | Result |
|---|---|
| `npm run prisma:validate` | Pass — schema valid |
| `npm run prisma:generate` | Pass — client generated (v6.19.3) |
| `npm run typecheck` (`tsc --noEmit -p tsconfig.json`) | Pass — no errors |
| `npm run lint` (`tsc --noEmit -p tsconfig.json`) | Pass — no errors |
| `npx vitest run tests/reports-foundation.test.ts` | Pass — 9/9 tests |
| `npm run build` (`tsc -p tsconfig.json`) | Pass — no errors |
| `npx vitest run` (full suite) | 314 passed / 2 failed / 1 skipped / 317 total across 88 files |

## 11. Validation Results

All six requested commands completed with a definitive result in this session — none required a `BLOCKED BY ENVIRONMENT` classification. The prior Foundation report's `build: BLOCKED BY ENVIRONMENT` (an `EPERM` lock on `server-v2/dist`) was independently re-tested here and did not recur — consistent with the same transient, session-specific (not persistent) environment issue already observed and superseded for every other module reviewed earlier in this program.

The full-suite run shows exactly the same 5 failed test files (`account-lockout.test.ts`, `auth-me.test.ts`, `login-endpoint.test.ts`, `jwt-config.test.ts` fail to collect with a `JWT_ISSUER`/`JWT_AUDIENCE` `ZodError`; `auth-module.test.ts` has 2 failing assertions expecting 401/501 but receiving 500) as every prior checkpoint in this review program — all attributable to Docker Desktop/PostgreSQL being unreachable at `localhost:5433` and a pre-existing JWT env-bootstrap fragility, neither of which touches Reports. **No new regression was introduced.** Totals grew from the last recorded full-suite baseline (305 passed/2 failed/1 skipped/308 total, 87 files, recorded during the Notifications Final Review) to 314 passed/2 failed/1 skipped/317 total, 88 files — the +9 tests/+1 file are exactly this review's own new test file, with no unaccounted growth.

## 12. Conservative Fixes

Three fixes were applied, each within the allowed "Contracts," "Interfaces," and "Schemas" categories respectively.

**1. Contracts/Interfaces — `organizationId` bundled inside the query/export data contracts instead of being a separate parameter.**
Files: `server-v2/src/modules/reports/types.ts`, `service.ts`, `repository.ts`.
Removed `organizationId` from `ReportQuery` and `ReportExportContract`; changed `ReportsService.getReport` from `(query: ReportQuery)` to `(organizationId: string, query: ReportQuery)`, matching `ReportsRepository.queryReport`'s already-correct shape; simplified the repository's now-vestigial `Omit<ReportQuery, 'organizationId'>` to plain `ReportQuery`. **Why**: every other module's Foundation phase established `organizationId` as a mandatory, separate leading parameter specifically so tenant scope can never be casually conflated with ordinary data fields or accidentally omitted; the pre-fix service signature was the one exception found in this entire review program. **Test**: 2 cases in `tests/reports-foundation.test.ts` (tests 8 and 9).

**2. Schemas — unconstrained `sortBy` (sorting validation gap).**
File: `server-v2/src/modules/reports/schemas.ts`.
Added `.regex(/^[a-zA-Z_][a-zA-Z0-9_]*$/)` to `reportQuerySchema.sortBy`. **Why**: every other module using the `orderBy: {[sortBy]: sortOrder}` pattern allowlists `sortBy` to a closed enum; Reports cannot yet do the same (no report type is designed), but leaving it completely unconstrained would let an arbitrary, potentially malformed string reach a future Prisma query key. The fix is format-only and does not presume any specific field name will eventually be valid. **Test**: 1 case (test 4), asserting a SQL-injection-shaped and a digit-leading string are rejected while a normal identifier passes.

**Test-only addition (Section 9, not a code fix)**: `tests/reports-foundation.test.ts` was created from scratch, since none existed — closing a real Tests gap distinct from, but reported alongside, the two code fixes above.

**Verification**: `npx vitest run tests/reports-foundation.test.ts` → 9/9 pass. Full command chain (Section 10) re-run after both fixes, all pass. Full suite (Section 11) shows no new regression.

No fix touched a Prisma schema, a migration, or any workflow (Dashboard, Financial, Beneficiaries, Aid Requests reports, Export CSV/Excel/PDF, Analytics, KPI) — each change corrected a contract or schema already present in the reviewed Foundation, without adding new capability.

## 13. Remaining Workflows

Unchanged from the Foundation report's own disclosure, and confirmed still true by direct inspection: Dashboard Reports, Financial Reports, Beneficiaries Reports, Aid Requests Reports, Board/Meetings/Documents/Notifications Reports, Export (CSV/Excel/PDF), Analytics, and KPI reporting all remain fully unimplemented — no route is mounted, no repository/service implementation exists beyond the single, still-abstract `queryReport`/`getReport` interface pair.

Recommended for a future phase (not blocking, not in scope for this review): once the first concrete report type is designed, decide its specific `sortBy` allowlist (replacing or supplementing the generic format check added in this review) and its specific `filters` key shape, following the same allowlisting pattern already established across every other module's own list/search endpoints.

---

`REPORTS FOUNDATION: APPROVED`
