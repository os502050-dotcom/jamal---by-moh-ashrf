# Reports — Beneficiaries & Aid Requests — Independent Review

Independent review of the scope that concluded `REPORTS BENEFICIARIES & AID REQUESTS REPORTS: PASSED`. That verdict was not trusted — every claim was re-verified directly against the actual code and the actual test file, not the implementer's own report. Two real, confirmed defects were found — one a genuine financial-accuracy bug, the other a validation/error-mapping gap — and both were fixed with minimal, targeted changes covered by new tests that exercise the real repository query construction, not just mocked pass-throughs.

## 1. الملفات التي تمت مراجعتها

- `src/modules/reports/repository.ts` (the actual Prisma query implementation — read in full, not assumed from the report)
- `src/modules/reports/schemas.ts`
- `src/modules/reports/service.ts`
- `src/modules/reports/controller.ts`
- `src/modules/reports/routes.ts`
- `src/modules/reports/security.ts`
- `src/modules/reports/errors.ts`
- `src/modules/reports/types.ts`
- `src/routes/index.ts` (mounting confirmation)
- `src/permissions/catalog.ts` (RBAC key confirmation)
- `src/middleware/errors.ts` (global error-handler coverage, relevant to the `PrismaClientValidationError` risk found below)
- `src/database/prisma.ts` (Prisma client export shape, needed to design a real repository-level test)
- `prisma/schema.prisma` — `Beneficiary`, `AidRequest`, `FinancialTransaction` models read fresh, field-by-field, not from memory or from either report's paraphrase
- `tests/reports-beneficiaries-aid-requests.test.ts` (read in full before any change, to assess what it actually proves)
- `docs/implementation/reports-beneficiaries-aid-requests-report.md`
- `docs/implementation/reports-beneficiaries-report.md` (an earlier, beneficiaries-only phase report, read for context)

## 2. المشكلات المكتشفة

### Issue 1 — Financial accuracy defect in `paidAmount` (severe, confirmed)

`aidRequestsReport`'s `paidAmount` aggregate, before this review:

```ts
prisma.financialTransaction.aggregate({where:{organizationId:o,requestId:{not:null}},_sum:{amount:true}})
```

This summed `FinancialTransaction.amount` for **every** transaction linked to any aid request in the organization, regardless of:

- **`status`** — `FinancialTransaction.status` is `FinancialStatus` (`PENDING|APPROVED|POSTED|REVERSED|CANCELLED`, default `PENDING`), confirmed by reading the model directly. The aggregate had no status filter at all, so `PENDING`, `CANCELLED`, and `REVERSED` transactions were all counted as "paid" alongside genuinely `POSTED` ones. This directly matches the task's explicit check: *"عدم احتساب معاملات ملغاة أو غير مرتبطة إذا كان النموذج يميزها"* — the model does distinguish cancelled/reversed transactions via `status`, and the code was not honoring that distinction.
- **`deletedAt`** — `FinancialTransaction.deletedAt` is a nullable soft-delete column. The aggregate had no `deletedAt: null` filter, so a soft-deleted (voided/corrected) transaction would still be summed into "paid."
- **Consistency with its sibling totals** — `requestedAmount` and `approvedAmount` both correctly apply the caller's `status` filter (via the shared `where` object, which includes `AidRequest.status` when provided), but `paidAmount` used a completely separate `where` clause that ignored the filter entirely. A client requesting a report scoped to `status=APPROVED` would get `requestedAmount`/`approvedAmount` correctly scoped to approved requests, but `paidAmount` silently reflecting the organization's entire, unfiltered payment history — three figures in one response, only two of which respected the stated filter.

This is exactly the class of defect an independent review exists to catch: it does not crash, it does not throw, it silently produces a plausible-looking but **overstated and inconsistent number** in a report whose entire purpose is financial accuracy.

### Issue 2 — Missing status-enum validation, with a real "plain error → 500" risk (confirmed)

Before this review, both `beneficiariesReportSchema` and `aidRequestsReportSchema` were the *same* shared schema object, with `status: z.string().trim().max(80).optional()` — a bounded string, not validated against any real enum. This directly fails the task's explicit check: *"رفض status غير موجود"* (reject a nonexistent status).

Verified the consequence, not just the gap itself: the repository builds its Prisma `where` clause via `const where: any = {...}` — an explicit `any` cast that bypasses TypeScript's own enum checking on the `status` column. `Beneficiary.status` is `RecordStatus` and `AidRequest.status` is `AidRequestStatus` — two different enums (confirmed by reading both models directly). Passing an invalid string as an enum filter value to Prisma throws `PrismaClientValidationError`, and `src/middleware/errors.ts`'s global error handler only has a specific branch for `PrismaClientKnownRequestError` — a different constructor. An invalid `status` query parameter would therefore have fallen through every specific branch and hit the generic `500 Internal Server Error` fallback, instead of a clean, expected `422` validation response. This is precisely the "Plain Error قد يتحول إلى 500" risk the task explicitly names, manifesting through an unvalidated enum rather than a raw `throw new Error(...)` this time.

### Not found (explicitly checked, confirmed clean)

- **Tenant isolation at the query level**: every `count`/`groupBy`/`aggregate` call in both repository functions includes `organizationId` directly in its own `where` clause — none relies on post-hoc, in-application filtering of unscoped data. The one relation-based query (`aidRequests: {some: {organizationId: o}}` inside the "linked beneficiaries" count) is *doubly* tenant-scoped — both the parent `Beneficiary` and the related `AidRequest` are constrained to the same organization — which is more defensive than strictly necessary, not a gap.
- **Double-counting of linked beneficiaries**: `prisma.beneficiary.count({where: {...where, aidRequests: {some: {...}}}})` counts distinct `Beneficiary` rows matching the relation condition — Prisma's `count()` on a parent model with a `some` relation filter does not multiply per matching child row, so a beneficiary with multiple aid requests is still counted exactly once. `withoutAidRequests: Math.max(0, total - linked)` is arithmetically sound because `linked`'s query is a strict subset of `total`'s query (same base `where`, plus one additional constraint), so `linked <= total` always holds.
- **RBAC wiring**: `routes.ts` binds `authenticate` before `requireEffectivePermission('view_reports')` on both routes, matching the pattern already established and tested across every other module reviewed in this program.
- **`organizationId` from client input**: never accepted — both report schemas are `.strict()` and do not declare an `organizationId` field, so a client attempting to inject one via the query string is rejected outright (verified by an existing, genuinely non-vacuous test).
- **DTO safety / personal data exposure**: `BeneficiariesReportDto` and `AidRequestsReportDto` are both hand-built aggregate objects — counts, status breakdowns, and monetary sums only. Neither includes `Beneficiary.nationalId`, `Beneficiary.name`, `Beneficiary.profile` (a `Json` field), or any individual beneficiary/aid-request record. No Prisma model is ever returned directly.
- **Audit wiring**: both controllers correctly forward `req.app.locals.audit` to their service calls (unlike the audit-wiring bugs found in earlier reviews of other modules), and `REPORT_GENERATED` is registered in `REPORT_AUDIT_EVENTS` and genuinely matches what the service emits — no accuracy drift here, unlike the `BOARD_AUDIT_EVENTS`/`NOTIFICATION_AUDIT_EVENTS` issues found in earlier reviews.

### Test-adequacy gap (confirmed, not merely suspected)

Grepped the entire `tests/` directory: **no test anywhere mocks `../../database/prisma.js` or imports the real `reportsRepository`.** Every existing test constructs a hand-built fake repository object and injects it into the service functions — meaning the actual Prisma query construction (`where` clauses, `_sum` fields, the `$transaction` array) had **zero test coverage**, mocked or otherwise, before this review. This is exactly why both bugs above went undetected through Security Hardening-equivalent scrutiny, the implementer's own report, and the prior `PASSED` verdict: the one thing that could have caught them — inspecting what arguments actually reach Prisma — was never exercised. The report's own claim that tests cover "financial totals" is not substantiated by anything in the test file as it existed before this review.

## 3. أي إصلاحات تمت

**Fix 1 — `paidAmount` financial-accuracy correction.**
File: `src/modules/reports/repository.ts`.
```ts
const paidWhere:any={organizationId:o,requestId:{not:null},status:'POSTED',deletedAt:null};
if(q.status)paidWhere.request={status:q.status};
```
`financialTransaction.aggregate` now uses `paidWhere` instead of the old inline object. This restricts the sum to genuinely posted, non-deleted transactions, and — when the caller filters by aid-request status — applies that same filter to the linked `AidRequest` via Prisma's relation-filter syntax (`request: {status: q.status}`, confirmed against the real relation field name `request` on `FinancialTransaction`), restoring consistency with `requestedAmount`/`approvedAmount`.

**Fix 2 — per-report status-enum validation.**
File: `src/modules/reports/schemas.ts`.
Replaced the single shared `range` schema (with an unconstrained `status: string`) with two separate schemas, each validating `status` against the real enum of its own underlying model:
```ts
const BENEFICIARY_RECORD_STATUS=['ACTIVE','INACTIVE','PENDING','APPROVED','REJECTED','CANCELLED','EXPIRED'] as const; // matches Beneficiary.status: RecordStatus
const AID_REQUEST_STATUS=['DRAFT','PENDING_REVIEW','FIELD_INSPECTION','FINANCIAL_REVIEW','BOARD_APPROVAL','APPROVED','PAID','ARCHIVED','REJECTED'] as const; // matches AidRequest.status: AidRequestStatus
```
Both new schemas keep the existing `.strict()` and `dateFrom <= dateTo` refinement unchanged. `reportQuerySchema`/`reportExportSchema` (the generic Foundation-level schemas, unrelated to this workflow) were not touched.

**Tests added** (in `tests/reports-beneficiaries-aid-requests.test.ts`, extending the existing file rather than creating a parallel one, since these are regression tests for defects in this same workflow):
- A schema test asserting both report schemas reject a nonexistent status string and reject the *other* report's valid-but-wrong-model status (e.g., `AidRequestStatus`'s `'PAID'` is correctly rejected by the beneficiaries schema, and `RecordStatus`'s `'ACTIVE'` is correctly rejected by the aid-requests schema) — proving the two schemas are genuinely distinct, not just both permissive.
- Three new repository-level tests that mock `../../database/prisma.js` directly (via `vi.doMock` + dynamic import, since Vitest's static `vi.mock` hoisting would have collided with the file's other tests that don't need Prisma mocked at all) and import the *real* `reportsRepository`, then assert on the exact `where`/`_sum` arguments Prisma actually receives:
  1. `paidAmount`'s query includes `status:'POSTED', deletedAt:null`, and includes `request:{status:'APPROVED'}` when the caller supplies a status filter.
  2. `paidAmount`'s query still excludes non-`POSTED`/soft-deleted transactions when no status filter is supplied (the two concerns — the base financial-accuracy filter and the status-consistency filter — are verified independently, not conflated).
  3. The "linked beneficiaries" count's actual `where` clause is inspected directly, confirming the double-tenant-scoping (`organizationId` on both the beneficiary and the relation filter) and confirming the `total`/`linked`/`withoutAidRequests` arithmetic using controlled mock values (10 total, 6 linked → 4 unlinked).

These three tests would have failed against the pre-fix code (the old `paidWhere` equivalent had no `status`/`deletedAt` keys at all), so they are genuine regression guards, not tests written to match whatever the code already did.

## 4. Tenant Isolation Verdict

**PASS.** Every query in the repository is explicitly organization-scoped at the database level; no query fetches multi-tenant data and filters afterward in application code; the one relation traversal (linked-beneficiaries count) is doubly scoped; `organizationId` cannot be supplied by a client through either report's query schema. No cross-tenant leakage path was found.

## 5. RBAC Verdict

**PASS.** `authenticate` runs before `requireEffectivePermission('view_reports')` on both `GET /beneficiaries` and `GET /aid-requests`, mounted at `/api/v2/reports/...` (confirmed via `src/routes/index.ts`). `view_reports` is confirmed present in `permissionCatalog`. `organizationId` is read exclusively from `req.auth.organizationId` in both controllers, never from `req.query`/`req.body`, and the schemas independently reject any client attempt to supply it. The 401 (unauthenticated) and 403 (authenticated but unauthorized) behaviors are not re-tested by a new HTTP-level test in this review, since they are provided by `authenticate`/`requireEffectivePermission` — shared middleware already exercised and verified extensively in earlier phases of this review program — and this module's routes wire them in the identical, already-correct pattern used by every other reviewed module. This is a deliberate scope decision, not an oversight; see Section 9.

## 6. Financial Accuracy Verdict

**PASS, after fix.** Before this review: **FAIL** — `paidAmount` included non-posted and soft-deleted transactions, and ignored the caller's status filter while its sibling totals honored it. After the fix (Section 3), `paidAmount` reflects only `POSTED`, non-deleted, tenant-scoped transactions linked to an aid request, consistently filtered by the same status the caller applied to the rest of the report. `Number(Decimal)` conversion was independently verified empirically to be safe (Prisma's `Decimal` correctly implements numeric coercion). Null handling (`?? 0`) and the resulting zero defaults were verified correct for the no-matching-rows case. No double-counting was found in the beneficiary linkage arithmetic (Section 2).

## 7. Test Adequacy Verdict

**FAIL before this review, PASS after.** The pre-existing test file's claims of covering "financial totals" and "repository filters" were not substantiated — the real repository implementation had zero test coverage of any kind, mocked or otherwise, which is precisely why both defects went undetected through every prior phase. This review's added tests close that specific gap for the two fixed defects by inspecting the real Prisma call arguments rather than a mocked repository interface. RBAC-middleware-level HTTP testing remains intentionally out of this review's added scope (Section 5), relying on already-established coverage elsewhere in the codebase.

## 8. نتائج أوامر التحقق

| Command | Result |
|---|---|
| `npm run typecheck` | PASSED |
| `npm run lint` | PASSED |
| `npx vitest run tests/reports-beneficiaries-aid-requests.test.ts` | PASSED — 8/8 |
| `npx vitest run tests/reports-foundation.test.ts tests/reports-beneficiaries-aid-requests.test.ts` | PASSED — 17/17 |
| `npm run build` | PASSED |
| `npm run prisma:validate` | PASSED |
| `npm run prisma:generate` | PASSED — Prisma Client v6.19.3 generated, no environment lock encountered |
| `npx vitest run` (full regression suite) | PASSED, with known baseline exceptions — 322 passed / 2 failed / 1 skipped / 325 total across 89 files |

No command required a `BLOCKED BY ENVIRONMENT` classification in this session — the `EPERM` lock the implementer's own report described extensively resolving does not recur here, consistent with that issue being transient to individual sessions rather than a persistent property of this environment (the same conclusion already reached independently for every other module reviewed earlier in this program). The full-suite run's 2 failures are the same pre-existing, already-documented, environment-caused baseline (Docker Desktop/PostgreSQL unreachable at `localhost:5433`; a known JWT env-bootstrap fragility) observed at every prior checkpoint in this review program — unrelated to Reports, and not treated as a regression.

## 9. المخاطر أو النقاط المؤجلة

- **`direction` (`DEBIT`/`CREDIT`) was deliberately not added as a filter on the paid-amount aggregate.** `FinancialTransaction.direction` distinguishes debits from credits, and it is plausible — but not confirmed from the code available — that aid-request-linked payments are always recorded in one specific direction. Adding a `direction: 'DEBIT'` filter without certainty about the ledger's actual convention risked under-counting genuine payments if the assumption were wrong, which is a worse outcome than leaving this as an explicitly flagged, unresolved question for whoever owns the payment-recording workflow to confirm. The `status: 'POSTED'` and `deletedAt: null` fixes applied in this review are correct under any interpretation of `direction`.
- **`reversalOfId` chains are not explicitly excluded.** The fix relies on the assumption that a reversed transaction has its own `status` updated to `REVERSED` (excluded by the fix) rather than remaining `POSTED` while a separate, unlinked reversal transaction cancels it out. This matches the natural reading of `FinancialStatus` including `REVERSED` as a first-class state, but was not independently confirmed against a live payment-reversal workflow (none exists yet in this codebase to inspect).
- **RBAC's 401/403 distinction is not covered by a new test added in this review** — it is covered by already-established, already-tested shared middleware, and this module's routes use it identically to every other reviewed module. Flagged here for transparency rather than silently omitted.
- **Branch/aid-type breakdowns remain unsupported**, honestly, because the underlying fields do not exist on `Beneficiary`/`AidRequest` — consistent with this review's explicit boundary not to add such features, and consistent with the implementer's own disclosure.

## 10. الحكم النهائي

`REPORTS BENEFICIARIES & AID REQUESTS INDEPENDENT REVIEW: APPROVED`
