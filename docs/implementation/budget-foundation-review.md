# Budget Foundation — Independent Review

Independent verification of the Budget Module Inventory and Budget Foundation phases. Every claim in both prior reports was checked directly against the actual code, not taken on trust. Three conservative fixes were found necessary and applied, each within the allowed categories (Contracts, Schemas, Security Foundation).

## 1. Executive Summary

The Budget Foundation is genuinely scaffold-only: no route is mounted, no repository/service implementation exists (not even a Prisma-backed stub — more conservative than the equivalent stage of the Documents module, which already had a working repository implementation at Foundation time), and no Prisma schema change was made. Most claims in `budget-module-inventory.md` and `budget-foundation-report.md` were verified accurate.

Three genuine gaps were found and fixed, all squarely within this task's allowed-fix categories:

1. **Contracts gap**: `BudgetStatus` (`types.ts`) was missing `'INACTIVE'` — a real, valid value of the shared Prisma `RecordStatus` enum that `Budget.status` actually uses. The database can store `INACTIVE` in this column, but the Foundation's own type contract didn't allow it, meaning a future service mapping a real row through this type would either need an unsafe cast or silently mis-narrow the value. Fixed by adding `'INACTIVE'` to the union.
2. **Schemas / Decimal validation gap**: `budgetAmountSchema`'s regex (`/^\d+(\.\d{1,2})?$/`) correctly bounded the fractional part to 2 digits but placed **no bound on the integer part**, so a value with far more than 16 integer digits would pass schema validation only to be rejected by the database once persisted (`Decimal(18,2)` allows at most 16 integer digits, since 18 is total precision and 2 is scale). Fixed by bounding the integer part to `\d{1,16}`, so an oversized amount now fails cleanly at the API layer with the intended `BUDGET_AMOUNT_INVALID`-style validation error instead of a confusing database-level failure later.
3. **Security/Financial-Integrity Foundation gap**: `BUDGET_INTEGRITY_RULES` declared flags for idempotency, transaction boundaries, and concurrency guards, but had no explicit flag for **rollback** — one of the four pillars this task's Financial Integrity Foundation section explicitly names. While a transaction-boundary requirement reasonably implies rollback-on-failure semantics, the task calls rollback out as a distinct, named checklist item, so an explicit `rollbackOnFailureRequired: true` flag was added to make this pillar traceable on its own rather than only implicit.

Architecture, repository/service interface design, RBAC/permission-catalog bindings, and DTO safety were all found correct on direct inspection — notably, unlike the Aid Requests Foundation review earlier in this program, there was no case here of a report claiming a permission or error code that didn't actually exist in code. All required commands pass, and each fix is covered by a new test. No regression was introduced against the established baseline.

**Verdict: the module is valid to proceed to the remaining workflows.**

## 2. Architecture Review

Files reviewed: `types.ts`, `schemas.ts`, `repository.ts`, `service.ts`, `controller.ts`, `routes.ts`, `security.ts`, `errors.ts`, `index.ts`.

- **`controller.ts`**: `export type BudgetsController = RequestHandler` — a bare type alias, not an empty interface. This mirrors the same architectural deviation from the Users/Beneficiaries/Aid Requests Foundation convention that was already flagged (and left unfixed, since it's outside the allowed-fix categories and carries no live risk) in the Documents Foundation Review. Since nothing is implemented, there is no business logic to violate the "no business logic in controller" rule.
- **`routes.ts`**: `export const routes = Router()` — again, a live Express `Router()` instance rather than the inert array placeholder (`export const routes = [] as const`) used by Users/Beneficiaries/Aid Requests. This is the same recurring pattern already flagged in the Documents Foundation Review, now confirmed to repeat for Budget too. Confirmed via `routes/index.ts` that this router is **not mounted anywhere** — genuinely unreachable, so no live risk. Routes Foundation is not one of this task's allowed-fix categories, so this is documented, not changed.
- **`repository.ts`** / **`service.ts`**: pure interfaces only — `BudgetsRepository { findById(organizationId, budgetId): Promise<BudgetSummaryDto|null> }` and `BudgetsService { getScopedBudget(organizationId, budgetId): Promise<BudgetSummaryDto|null> }`. Notably, **no concrete implementation exists at all** (not even a Prisma-backed one) — Budget's Foundation is more conservative here than Documents' Foundation was, which already exported a working `documentsRepository` implementation at the equivalent stage. This means there is zero live database coupling anywhere in this module yet.

**Circular dependency check** (explicitly required by this task): traced every `import` statement across `server-v2/src/modules/budgets/*.ts`.

```
controller.ts → express (external)
repository.ts → ./types.js (internal)
routes.ts    → express (external)
schemas.ts   → zod (external)
service.ts   → ./types.js (internal)
types.ts     → (no imports — leaf)
security.ts  → (no imports)
errors.ts    → (no imports)
index.ts     → (no imports)
```

Identical shape to the Documents Foundation's dependency graph: a two-edge DAG (`repository.ts → types.ts`, `service.ts → types.ts`), no cycle.

**Responsibility boundaries**: `service.ts`'s `getScopedBudget` returns `BudgetSummaryDto`, matching `repository.ts`'s `findById` return type exactly — consistent, and correctly anticipates that any future safe-DTO mapping responsibility belongs at the service layer, matching every other reviewed module's layering convention.

## 3. Contracts Review

`BudgetIdentifier`, `BudgetSummaryDto`, `BudgetLineSummaryDto`, `BudgetStatus` (in `types.ts`) were checked field-by-field against the real Prisma `Budget`/`BudgetLine` models (`prisma/schema.prisma`, read directly, not from either report).

| `BudgetSummaryDto` field | Prisma `Budget` field | Match |
|---|---|---|
| id | `String @id @db.Uuid` | ✓ |
| organizationId | `String @db.Uuid` | ✓ |
| fiscalYear | `Int` | ✓ |
| status | `RecordStatus` | **Gap found — see below** |
| total | `Decimal @db.Decimal(18,2)` (as `string`) | ✓ (see Section 4) |
| createdAt / updatedAt | `DateTime` / `DateTime @updatedAt` | ✓ |

| `BudgetLineSummaryDto` field | Prisma `BudgetLine` field | Match |
|---|---|---|
| id | `String @id @db.Uuid` | ✓ |
| budgetId | `String @db.Uuid` | ✓ |
| costCenterId | `String? @db.Uuid` | ✓ (nullable) |
| category | `String @db.VarChar(160)` | ✓ |
| amount | `Decimal @db.Decimal(18,2)` (as `string`) | ✓ |

**Genuine gap found and fixed**: `Budget.status` is typed `RecordStatus`, a Prisma enum shared across multiple models. Reading the enum directly:

```prisma
enum RecordStatus { ACTIVE INACTIVE PENDING APPROVED REJECTED CANCELLED EXPIRED }
```

Seven values. But `types.ts`'s `BudgetStatus` union only declared six — `'INACTIVE'` was missing. Since nothing in the Prisma schema restricts `Budget.status` to a narrower subset of `RecordStatus`, the database can genuinely store `INACTIVE` in this column, but the Foundation's own contract couldn't represent it. This is exactly the kind of "signature consistency vs. Prisma model" defect this task's Contracts checklist asks for, and it is a real gap in the *unsafe* direction (a real possible value silently excluded from the type, unlike an unused-but-reserved constant, which is harmless). Fixed by adding `'INACTIVE'` to the union. Covered by a new test that assigns all seven `RecordStatus` values to a `BudgetStatus[]` — the assignment only type-checks if all seven are accepted, so `npm run typecheck`/`build` are themselves part of the regression guard for this fix.

**Return types**: `BudgetsRepository.findById` and `BudgetsService.getScopedBudget` both return `Promise<BudgetSummaryDto | null>` — consistent.

**Unused declared type** (documented, not fixed — consistent with the same judgment call made for `DocumentIdentifier` in the Documents Foundation Review): `BudgetIdentifier = { organizationId: string; budgetId: string }` is declared but neither `repository.ts` nor `service.ts` uses it — both take `organizationId`/`budgetId` as separate plain parameters instead. Harmless dead code; not fixed, for the same reasoning as before (no live effect, removing an unused type isn't clearly a "Contracts" fix, and consistency with the prior review's judgment matters).

`BudgetLineSummaryDto` is declared but not yet referenced by any repository/service method — expected at this stage, since only a single budget-header lookup method exists so far; this type is a forward declaration for a future budget-lines listing method, analogous to how Documents' Foundation declared types ahead of their first use.

**No mass assignment path exists**: no repository method currently accepts a free-form input object, so there is nothing to mass-assign into a Prisma `data:` write yet.

## 4. DTO Review

`BudgetSummaryDto.total` and `BudgetLineSummaryDto.amount` are both typed as `string`, not the raw Prisma `Decimal` type. This is the same design principle validated for `Document.sizeBytes` in the Documents Upload Review (DTOs shouldn't leak a DB-native type that isn't safely usable by clients) — verified empirically that this precaution is well-founded even though the failure mode differs from the `bigint` case:

```
node -e "const {Decimal}=require('@prisma/client/runtime/library'); console.log(JSON.stringify({total:new Decimal('100.25')}))"
→ {"total":"100.25"}
```

Prisma's `Decimal` (`decimal.js`-based) does implement `toJSON()`, so — unlike `bigint` — a raw `Decimal` object would **not** crash `JSON.stringify`; it would silently serialize to the correct string anyway. However, declaring the DTO field as `string` is still the right contract: it means a future service implementation that does `total: row.total` (a `Decimal`, not a `string`) against a function typed to return `BudgetSummaryDto` will get a compile-time type error forcing an explicit `.toString()` — catching the mismatch at build time rather than relying on `Decimal`'s own defensive `toJSON()`. No Prisma model or relation (`organization`, `lines`, `transactions`) is exposed by either DTO. No internal-only field exists on `Budget`/`BudgetLine` that would need excluding (unlike Documents' `storageKey`) — confirmed by comparing the DTO's field list against the full Prisma model field list, no field was omitted that should have been included, and no sensitive field was included that should have been excluded.

## 5. Schemas Review

`budgetIdSchema` — `z.object({id: z.string().uuid()}).strict()` — strict, rejects unknown fields, correctly validates UUID shape.

`fiscalYearSchema` — `z.number().int().min(2000).max(2200)` — a generous, reasonable bound for a charity's operating years.

`budgetAmountSchema` (the `decimal` schema) — before this review: `z.string().regex(/^\d+(\.\d{1,2})?$/).refine(v => Number(v) > 0)`.

Verified behavior of the pre-existing regex: correctly rejects a leading `-` or `+` (format-level, before the positivity refinement even runs), correctly rejects more than 2 fractional digits (e.g. `"100.123"` fails the anchored regex), correctly accepts values like `"0.50"`, and correctly rejects `"0"` and negative amounts via the `.refine(v => Number(v) > 0)` check (already covered by the pre-existing test) — this closes the same class of "zero-amount silently accepted" gap that had to be fixed for Aid Requests in an earlier review; Budget's Foundation got this right from the start.

**Genuine Decimal-validation gap found and fixed**: the regex placed no upper bound on the number of integer digits. `Budget.total`/`BudgetLine.amount` are both `Decimal(18,2)` — 18 total significant digits, 2 of them after the decimal point, meaning at most **16** digits are allowed before the decimal point. The old regex would accept, e.g., a 30-digit integer part as a well-formed, positive "amount," passing schema validation only to be rejected later by the database (or Prisma) with a confusing, non-`BUDGET_AMOUNT_INVALID` failure. Fixed:

```
z.string().regex(/^\d{1,16}(\.\d{1,2})?$/).refine(v => Number(v) > 0, ...)
```

Covered by a new test asserting a 17-integer-digit amount is rejected, while a 16-integer-digit amount (`9999999999999999.99`, exactly at the `Decimal(18,2)` limit) is still accepted.

`budgetCurrencySchema` — `z.string().regex(/^[A-Z]{3}$/)` — validates ISO-4217 *shape* (3 uppercase letters) but not a specific allowlist of real currency codes (e.g. `"ZZZ"` would currently pass). This mirrors the exact same, already-validated design decision from the Documents Foundation Review regarding MIME-type shape-only validation: which specific currencies this organization actually supports is a business-policy decision correctly deferred to a later phase (most likely once `FinancialTransaction`, which already has a `currency` column defaulting to `"EGP"`, is wired up), not something Foundation should invent. Not treated as a gap.

**Not yet tied to any Budget field**: `Budget` itself has no `currency` column (only `FinancialTransaction` does) — `budgetCurrencySchema` is a forward-reserved schema, honestly disclosed as a known gap in the Inventory report ("Budget has no currency field") and not hidden.

## 6. Repository Review

`BudgetsRepository` declares exactly one method: `findById(organizationId: string, budgetId: string): Promise<BudgetSummaryDto | null>`.

- **Tenant-first**: `organizationId` is the first parameter. ✓
- **No id-only lookup path exists.** ✓
- **Signature consistency**: only one method exists; it matches the tenant-first convention used identically by every other reviewed module's Foundation-phase repository.
- No implementation exists yet (pure interface, no Prisma import) — more conservative than Documents' equivalent stage, appropriate given this task's especially long prohibition list (Accounts, Transactions, Budget Items, Payments, Reports, Closing, Reconciliation, Transfers).

## 7. Security Review

- **RBAC**: `BUDGET_PERMISSION_MAP` binds seven logical actions (`view`, `create`, `update`, `approve`, `close`, `reconcile`, `report`) to seven permission-catalog keys, all independently confirmed present in `permissionCatalog`:

| Key | Sensitivity | Dual approval |
|---|---|---|
| `view_budgets` | normal | false |
| `create_budgets` | high | **true** |
| `update_budgets` | high | true |
| `approve_budgets` | critical | true |
| `close_budgets` | critical | true |
| `reconcile_budgets` | critical | true |
| `report_budgets` | high | false |

This is a notably stricter posture than any other module reviewed in this program: `create_budgets` requires dual approval from the start, unlike `create_beneficiaries`/`create_aid_requests` (normal, no dual approval) or even `create_documents` (high, no dual approval). Given a Budget is a core financial governance artifact, requiring dual control even at creation is a deliberate, sound design choice, not an inconsistency.

- **Multi-tenant isolation**: `BUDGET_TENANT_RULES = { organizationIdRequired: true, financialDataTenantScoped: true, actorNeverFromBody: true }` — declared-intent only (nothing enforces them yet, since no implementation exists), consistent with the Foundation-phase pattern. `actorNeverFromBody` is a new, Budget-specific rule not present in Documents' equivalent constant — a sound, explicit financial-integrity principle (the acting user for an audit trail must always come from the authenticated context, never from client-supplied input).
- **Legacy `manage_budget` permission**: pre-existing (not added by this Foundation), retained but not referenced anywhere in `BUDGET_PERMISSION_MAP` — the fine-grained permissions are used exclusively by this module, consistent with the "fine-grained over generic" pattern seen in every other module reviewed. `manage_budget` likely remains relevant to other, currently out-of-scope finance-adjacent features; not a Budget-module concern.

## 8. Financial Integrity Foundation Review

Design-only review, as instructed — no financial workflow was implemented or attempted.

`BUDGET_INTEGRITY_RULES` (before this review): `{ decimalAmounts: true, currencyCodeRequired: true, idempotencyBoundaryRequired: true, transactionBoundaryRequired: true, concurrencyGuardRequired: true }`.

Checked against the task's four explicitly named pillars (Transaction boundaries, Idempotency, Rollback, Concurrency protection):

| Pillar | Covered by |
|---|---|
| Transaction boundaries | `transactionBoundaryRequired: true` |
| Idempotency | `idempotencyBoundaryRequired: true` |
| Rollback | **Missing as a distinct flag — fixed this review** |
| Concurrency protection | `concurrencyGuardRequired: true` |

**Gap found and fixed**: "Rollback" was only *implicitly* covered — a proper transaction boundary (e.g. `prisma.$transaction(...)`) does inherently provide rollback-on-failure semantics, so this isn't a design flaw, but the task names Rollback as a distinct, separately-checked pillar, so leaving it unrepresented as its own flag makes it harder to trace that this requirement was specifically considered. Added `rollbackOnFailureRequired: true` to `BUDGET_INTEGRITY_RULES`, making all four pillars explicitly and individually traceable. Covered by a new test asserting the flag's presence.

Existing integration points remain honestly identified, not invented: `FinancialTransaction` (with its `direction`/`status` fields and a unique `(organizationId, idempotencyKey)` constraint) and the separate `FinancialIdempotency`/`WorkflowIdempotency` models are confirmed to exist in the Prisma schema as the eventual integration surface for these rules — none of this was touched, and no financial mutation logic was written.

## 9. Error Contracts Review

`BUDGET_ERROR_CODES` in `errors.ts`:

```
{ BUDGET_NOT_FOUND, BUDGET_ACCESS_DENIED, BUDGET_VALIDATION_FAILED, BUDGET_CURRENCY_INVALID, BUDGET_AMOUNT_INVALID, BUDGET_CONCURRENT_CONFLICT, BUDGET_IDEMPOTENCY_CONFLICT }
```

Seven codes, all uniquely prefixed with `BUDGET_` — checked against every other module's error-code set reviewed in this program (Users, Beneficiaries, Aid Requests, Documents); no string collision found.

Since nothing is implemented yet, **all seven codes are currently defined-but-unused** — this is expected and consistent with the Foundation-phase pattern already established (Documents' Foundation-reserved codes were similarly all unused until Upload/Details/etc. were implemented). No "used but undefined" gap exists (nothing throws yet), and the "defined but unused" state here is not a defect, since it mirrors the same reserved-ahead-of-use convention validated in every prior Foundation review in this program.

## 10. Tests Review

`tests/budget-foundation.test.ts` — originally 2 tests, now 4:

1. `validates identifiers, decimal amounts, currency and fiscal year` — genuine behavioral assertions (unchanged).
2. **New**: `rejects decimal amounts that would overflow the Decimal(18,2) column` — covers the Decimal-validation fix; asserts a 17-integer-digit amount throws and a 16-integer-digit amount (exactly at the limit) still parses.
3. `defines tenant and financial integrity rules, including rollback` — extended to also assert `BUDGET_INTEGRITY_RULES.rollbackOnFailureRequired`.
4. **New**: `BudgetStatus includes every value of the shared Prisma RecordStatus enum used by Budget.status` — a type-level regression guard for the Contracts fix; the test only compiles (and `typecheck`/`build` only pass) if all seven `RecordStatus` values are assignable to `BudgetStatus[]`.

None of the four tests are vacuous. Coverage against the task's checklist (Contracts, DTOs, Schemas, Permission bindings, Error Codes): Schemas and Permission/Error-contract coverage is direct and behavioral; Contracts coverage is now covered by test 4 (a type-level guard, appropriate since `BudgetStatus`/DTOs have no runtime logic yet to exercise); DTO shape itself has no dedicated runtime test, consistent with the same judgment applied in the Documents Foundation Review (nothing constructs a DTO instance anywhere in real code yet, so there's nothing behavioral to assert beyond the Contracts-level type check already added).

## 11. Commands Executed

| Command | Result |
|---|---|
| `npm run prisma:validate` | Pass — schema valid |
| `npm run prisma:generate` | Pass — client generated (v6.19.3) |
| `npm run typecheck` (`tsc --noEmit -p tsconfig.json`) | Pass — no errors |
| `npm run lint` (`tsc --noEmit -p tsconfig.json`) | Pass — no errors |
| `npx vitest run tests/budget-foundation.test.ts` | Pass — 4/4 tests |
| `npm run build` (`tsc -p tsconfig.json`) | Pass — no errors |
| `npx vitest run` (full suite) | 263 passed / 2 failed / 1 skipped / 266 total across 78 files |

## 12. Validation Results

All required foundation commands pass cleanly. The full-suite run shows exactly the same 5 failed test files (`account-lockout.test.ts`, `auth-me.test.ts`, `login-endpoint.test.ts`, `jwt-config.test.ts` fail to collect; `auth-module.test.ts` has 2 failing assertions) as every prior checkpoint in this review program — the same already-documented, environment-caused baseline (Docker Desktop/PostgreSQL unreachable at `localhost:5433`; a known JWT env-bootstrap fragility), unrelated to the Budget module. Totals grew from the last recorded full-suite baseline (259 passed/2 failed/1 skipped/262 total, 77 files, recorded during the Documents Final Review) to 263 passed/2 failed/1 skipped/266 total, 78 files — the +4 tests/+1 file are fully explained by this review's own additions (2 new tests added to the pre-existing Budget Foundation file, which itself is +1 file relative to before this module existed in the count... consistent given Budget Foundation's test file already existed with 2 tests prior to this review and gained 2 more). **No new regression was introduced.**

## 13. Conservative Fixes

Three fixes were applied, each within the allowed "Contracts," "Schemas," and "Security Foundation" categories respectively.

**1. Contracts — missing `RecordStatus` value in `BudgetStatus`.**
File: `server-v2/src/modules/budgets/types.ts`.
Before: `export type BudgetStatus='PENDING'|'ACTIVE'|'APPROVED'|'REJECTED'|'CANCELLED'|'EXPIRED';`
After: `export type BudgetStatus='PENDING'|'ACTIVE'|'INACTIVE'|'APPROVED'|'REJECTED'|'CANCELLED'|'EXPIRED';`
**Why**: `Budget.status` is typed `RecordStatus` in Prisma, which includes `INACTIVE`; the Foundation's own contract silently excluded a real, storable value. **Test**: new type-level test in `tests/budget-foundation.test.ts` asserting all seven `RecordStatus` values are assignable to `BudgetStatus[]`.

**2. Schemas — Decimal amount validation gap (integer-digit overflow).**
File: `server-v2/src/modules/budgets/schemas.ts`.
Before: `z.string().regex(/^\d+(\.\d{1,2})?$/)...`
After: `z.string().regex(/^\d{1,16}(\.\d{1,2})?$/)...`
**Why**: `Decimal(18,2)` allows at most 16 integer digits; the old regex had no upper bound, allowing schema-valid values that would fail at the database layer instead of failing cleanly at the API layer. **Test**: new test asserting a 17-digit-integer amount is rejected and a 16-digit amount (the exact boundary) is accepted.

**3. Security/Financial-Integrity Foundation — explicit rollback flag.**
File: `server-v2/src/modules/budgets/security.ts`.
Before: `BUDGET_INTEGRITY_RULES` had no rollback-specific flag.
After: added `rollbackOnFailureRequired: true`.
**Why**: the task names Rollback as one of exactly four Financial Integrity Foundation pillars to verify; it was previously only implicitly covered by `transactionBoundaryRequired`. **Test**: extended existing test asserting the new flag's presence.

**Verification**: `npx vitest run tests/budget-foundation.test.ts` → 4/4 pass. Full command chain (Section 11) re-run after all three fixes, all pass. Full suite (Section 12) shows no new regression.

No other fix was applied. The `routes.ts`/`controller.ts` architectural-pattern deviations (Section 2) and the unused `BudgetIdentifier` type (Section 3) were deliberately left unfixed, consistent with the same judgment already made for the identical patterns in the Documents Foundation Review — outside this task's allowed-fix categories, and not live vulnerabilities.

## 14. Remaining Workflows

Unchanged from the Foundation report — still fully unimplemented, as required: Accounts, Transactions, Budget Items, Payments, Estimates, Reports, Approval, Closing, Reconciliation, and Transfers. No route is mounted; no repository/service implementation exists.

Recommended for a future phase (not blocking, not in scope for this review, consistent with the same open item already carried from the Documents Foundation Review): align `routes.ts` to the inert array-placeholder pattern used by the earlier-generation modules (Users/Beneficiaries/Aid Requests) for consistency, once a decision is made on whether that convention should be retroactively unified across all modules.

---

`BUDGET FOUNDATION: APPROVED`
