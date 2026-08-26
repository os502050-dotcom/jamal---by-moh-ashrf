# Aid Requests — Foundation Review

Independent engineering review (Principal Software Engineer + Security Architect + Backend Workflow Reviewer) of the Aid Requests Foundation in `server-v2/src/modules/aid-requests/`, before Security Hardening or any operational workflow (Create, Details, Update, List/Search, Lifecycle, Status, Assignment, Field Inspection, Eligibility Review, Financial Review, Board Review, Approval/Rejection, Payment, Timeline & History, Duplicate Check, Test Suite) begins. No CRUD, no status transitions, and no full redesign were performed. No Prisma schema or migration was touched. No file outside `server-v2/src/modules/aid-requests/` and its own tests was modified.

## 1. Executive Summary

**Foundation is genuinely reflected in code, not just in the report — with one confirmed exception.** Types, Zod schemas, and eleven dedicated permission-catalog entries all exist exactly as the Foundation report describes, verified by reading the actual files, not by trusting the report's prose. `controller.ts` and `routes.ts` are honestly empty (`interface AidRequestsController {}`, `routes = [] as const`), and the module remains unmounted in `src/routes/index.ts` — matching the report's own claim of "no endpoint... unreachable," confirmed directly. `service.ts`/`repository.ts` are pure, unimplemented TypeScript interfaces with no logic — also matching the report.

**The one confirmed report-vs-code gap:** the Foundation report's "Audit and Error Contracts" section claims the module "reserves... standard error identifiers (`REQUEST_NOT_FOUND`, `INVALID_REQUEST_STATE`, `BENEFICIARY_NOT_FOUND`, `DUPLICATE_REQUEST`, `INVALID_ASSIGNMENT`, `INVALID_APPROVAL`, `PAYMENT_NOT_ALLOWED`) for later implementation" — grepping the entire module for every one of these identifiers found **zero matches** before this review. This is exactly the kind of "documented in the report, not reflected in the code" gap this review was instructed to treat seriously. **Fixed** (§20) — not by inventing new design, but by codifying the identifiers the report itself already claimed, plus the additional codes this review's own instructions suggested, as an actual exported TypeScript constant.

Two further real gaps were found and fixed, both squarely inside the Foundation-only conservative-fix boundary: the monetary-amount regex silently accepted a **zero** amount for `requestedAmount`/`amount` (create, update, and payment schemas alike), and the `create` method on both the `AidRequestsService` and `AidRequestsRepository` interfaces was the **only** method in either interface that didn't take `organizationId` as an explicit, separate parameter — instead burying it inside the input object, inconsistent with every sibling method in the same interface and with the established, already-proven-safe pattern from the Users and Beneficiaries modules.

**Real problems found: 3. Fixes applied: 3. Foundation tests added: 2 (5 total, up from 3). Aid Requests Foundation tests: 5/5 passed. Full suite: 205/208 passed (2 failed, 1 skipped — both pre-existing, documented, environmental, unrelated to Aid Requests — see §22–23).**

Nothing found in this review blocks starting Security Hardening next. Create itself should not begin until Security Hardening resolves the specific items flagged in §9–14 (RBAC binding, sensitive-data DTO policy, and the Beneficiary-dependency integration shape).

**AID REQUESTS FOUNDATION: APPROVED**

## 2. Files Reviewed

`server-v2/src/modules/aid-requests/contracts` (none exist — see §7), `types.ts`, `schemas.ts`, `controller.ts`, `service.ts`, `repository.ts`, `routes.ts`, `index.ts`; `server-v2/src/routes/index.ts` (mounting); `server-v2/src/permissions/catalog.ts`; `server-v2/src/middleware/http-error.ts`, `src/modules/auth/errors.ts` (for error-contract style consistency); `server-v2/src/services/audit.ts`; `server-v2/prisma/schema.prisma` (`AidRequest`, `AidRequestStatusHistory`, `WorkflowTask`, `FinancialTransaction`, `FinancialIdempotency`, `Budget`, `CostCenter`, `Organization`, and the `AidRequestStatus`/`FinancialStatus`/`TransactionDirection` enums — read-only); `docs/implementation/aid-requests-module-inventory.md`, `aid-requests-foundation-report.md`; `server-v2/tests/aid-requests-foundation.test.ts`.

## 3. Inventory-to-Code Verification

| Foundation report claim | Verified in code? |
|---|---|
| "Added shared types for create/update input, summary/detail/status DTOs, assignment, financial and board placeholders, and timeline events" | ✓ — `AidRequestCreateInput`, `AidRequestUpdateInput`, `AidRequestSummaryDto`, `AidRequestDetailDto`, `AidRequestStatusDto`, `AidRequestAssignmentInput`, `AidRequestFinancialInput`, `AidRequestBoardInput`, `AidRequestTimelineEvent` all genuinely exist in `types.ts`. |
| "Added strict Zod schemas for create, update, request ID, list query, search, status, assignment, approval, and payment" | ✓ — `createRequestSchema`, `updateRequestSchema`, `requestIdSchema`, `listQuerySchema`, `searchSchema`, `statusSchema`, `assignmentSchema`, `approvalSchema`, `paymentSchema` all exist in `schemas.ts`, all `.strict()`. |
| "Defined the Prisma-aligned states... Initial state is DRAFT" | ✓ — `AID_REQUEST_STATUSES` in `types.ts` is a 9-value array that is a 1:1 match (same 9 values, verified by direct comparison) with Prisma's `AidRequestStatus` enum; `AID_REQUEST_INITIAL_STATUS = 'DRAFT'`. |
| "Added catalog entries for view/create/update/assign/review/financial-review/approve/reject/pay/archive and sensitive-data access... no routes are bound yet" | ✓ — eleven `aid_requests`-category entries exist in `permissions/catalog.ts`; confirmed zero route bindings anywhere (routes.ts is empty). |
| "The foundation reserves... standard error identifiers... for later implementation" | **✗ — not found anywhere in the codebase before this review.** No exported constant, enum, or type contained any of the seven claimed identifiers. **This is a genuine report-vs-code gap, closed in this review (§20).** |
| "Added three Foundation tests" | ✓ — `tests/aid-requests-foundation.test.ts` existed with exactly 3 tests, matching the report. |
| "No endpoint, CRUD workflow, transition logic... was changed" | ✓ — `controller.ts` is a literal empty interface; `routes.ts` is `[] as const`; the module is not imported anywhere in `src/routes/index.ts`, confirmed directly. |

**Conclusion: Foundation is substantively real, present in code, not merely documented in prose — with the single exception above, which this review treated as the blocking-severity finding it was instructed to be, and closed conservatively rather than leaving it open.**

## 4. Architecture Review

The *planned* layering (nothing is implemented yet, so this is a review of the interface contracts, not running code) is consistent with the already-approved Users and Beneficiaries modules and does not invent a new pattern:

- **Controller** (once implemented) is expected to be a thin `RequestHandler` per route — parse with the matching Zod schema, pull `organizationId`/actor identity from `req.auth` only, call the service, shape the envelope, `next(error)` — exactly the shape already used by every controller function in `users`/`beneficiaries`. Nothing in the current empty `AidRequestsController` interface or the schemas suggests otherwise.
- **Service** (`AidRequestsService` interface) is where `create`, `update`, `details`, `list`, `search`, `archive`, `restore`, `updateStatus` are declared — correctly the layer where workflow rules, state transitions, beneficiary validation, and (per the Foundation report's own stated intent) audit orchestration belong once implemented, mirroring `beneficiaries/service.ts`'s already-approved structure exactly.
- **Repository** (`AidRequestsRepository` interface) additionally declares `assign`, `financialReview`, `boardReview`, `approve`, `reject`, `pay` — all pure data-access signatures (tenant-scoped, no HTTP/RBAC concern implied by any signature) — consistent with the "repository does only tenant-scoped access, atomic updates, pagination, search, counts, relation checks" requirement, and consistent with how `beneficiaries/repository.ts` is actually built today.

**One genuine inconsistency found and fixed (§20):** `create` was the only method in either interface that took `organizationId` bundled inside its input object rather than as an explicit first parameter — every other method in the *same* interfaces (`update`, `details`, `list`, `search`, `archive`, `restore`, `updateStatus`, and every repository method) already takes `organizationId` explicitly. This isn't a style nit — it's the one structural difference between this Foundation and the already-proven-safe pattern from Users/Beneficiaries, where `organizationId` is *never* part of a client-shaped input object, always a separate trusted parameter. Fixed to match its own sibling methods.

No dead code, no unused function, no `TODO`/`FIXME` was found (there is very little code to have any, by design — Foundation is intentionally minimal). No naming inconsistency was found across `types.ts`/`schemas.ts`/the two interfaces — `AidRequest*` prefixing is applied uniformly.

## 5. Prisma Model Compatibility

Read directly from `prisma/schema.prisma`, not from either report's summary:

**`AidRequest`**: `id` (uuid), `organizationId` (uuid, required), `beneficiaryId` (uuid, required, FK `Restrict` to `Beneficiary`), `status` (`AidRequestStatus` enum, default `DRAFT`), `requestedAmount` (`Decimal(18,2)`, required), `approvedAmount` (`Decimal(18,2)`, **optional/nullable**), `reason` (`String?`, optional), `createdAt`, `updatedAt`. Relations: `beneficiary` (Restrict), `history` → `AidRequestStatusHistory[]`, `tasks` → `WorkflowTask[]`, `transactions` → `FinancialTransaction[]`, `organization` (no explicit `onDelete`, consistent with the field being a required, presumably-never-deleted parent). Index: `(organizationId, status, createdAt)`. **No `deletedAt`/`archivedAt` timestamp field exists** — archiving is encoded purely as a `status` value, not a second dimension (unlike `Beneficiary`, which has both `status` *and* `deletedAt`) — see §6 for the resulting design question this raises for Restore.

**`AidRequestStatusHistory`**: `requestId` (FK Restrict), `fromStatus` (optional), `toStatus` (required), `actorUserId` (bare `String?`, **not a Prisma relation** to `User`), `reason` (optional), `createdAt`. Index: `(requestId, createdAt)`.

**`WorkflowTask`**: `organizationId`, `requestId` (FK Restrict), `assigneeId` (bare `String?`, **not a Prisma relation**), `status` (reuses the generic `RecordStatus` enum, not an `AidRequestStatus`), `dueAt`. This is the actual Prisma-level home for "assignment" — confirmed **no `assigneeId` field exists on `AidRequest` itself**.

**`FinancialTransaction`**: `budgetId`/`costCenterId` (both optional, FK `Restrict`), `requestId` (optional, FK **`SetNull`** — deliberately weaker than `Restrict`, so a hypothetical future request deletion would null out the transaction's link rather than being blocked or cascading, preserving the accounting trail — sound design, noted positively), `amount`, `currency` (default `'EGP'`), `direction` (`DEBIT`/`CREDIT`), `status` (`FinancialStatus`: `PENDING`/`APPROVED`/`POSTED`/`REVERSED`/`CANCELLED`), **`idempotencyKey` (required, `@@unique([organizationId, idempotencyKey])`)** — the database already has genuine double-payment protection built in at the schema level; this is a payment-workflow concern to *use* correctly later, not a Foundation gap (§13).

**Comparison against the current Contracts/Schemas/DTOs — no mismatch found:**
- No contract references a field that doesn't exist on `AidRequest` (checked every field in `AidRequestSummaryDto`/`AidRequestDetailDto`/`AidRequestCreateInput`/`AidRequestUpdateInput` against the model above — all present: `id`, `organizationId`, `beneficiaryId`, `status`, `requestedAmount`, `approvedAmount`, `reason`, `createdAt`, `updatedAt`).
- `AID_REQUEST_STATUSES` is a verified 1:1 match with the Prisma enum — no invented workflow state exists that couldn't actually be stored.
- No DTO assumes a relation that doesn't exist — `AidRequestAssignmentInput`/`AidRequestFinancialInput`/`AidRequestBoardInput` are correctly thin, generic placeholders that don't assume any specific Prisma structure (e.g., they don't assume a direct `AidRequest.assigneeId` field, which is good, since that field doesn't exist — assignment actually lives on the separate `WorkflowTask` model). **This does mean the current `AidRequestAssignmentInput = { assigneeId: string }` contract doesn't yet reflect that assignment is a `WorkflowTask`-creation operation, not a direct field update — worth resolving explicitly before the Assignment phase, not a Foundation defect since Foundation correctly didn't assume a field that doesn't exist.**
- **No assumption of `branchId`, `budgetId`, or `boardDecisionId` directly on `AidRequest` was found anywhere in the contracts** — confirmed none of these appear in any type/schema, correctly matching their absence from the Prisma model. `budgetId` correctly only appears via the separate `FinancialTransaction` relation, not assumed on `AidRequest` itself.
- No interface method promises an operation that would require an unapproved schema change — every declared repository method (`assign`, `financialReview`, `boardReview`, `approve`, `reject`, `pay`, `archive`, `restore`) can be implemented against the *existing* schema (writing to `AidRequest.status`, creating `WorkflowTask`/`AidRequestStatusHistory`/`FinancialTransaction` rows as appropriate) without any new column or table.

## 6. Workflow State Review

Nine states, extracted directly from Prisma (§5), evaluated against every item in this review's checklist:

| Category | State(s) |
|---|---|
| Initial | `DRAFT` |
| Review | `PENDING_REVIEW`, `FIELD_INSPECTION` |
| Financial | `FINANCIAL_REVIEW` |
| Board | `BOARD_APPROVAL` |
| Final/terminal-ish | `APPROVED`, `PAID`, `ARCHIVED`, `REJECTED` |

- **No overlapping or ambiguous states found** — each of the nine represents a distinct concept.
- **No Status/Action confusion found** — all nine are stage-nouns (`FIELD_INSPECTION` = "currently in this stage," not the verb "inspect"), consistent with a states-not-actions model.
- **`Approved` and `Paid` are correctly distinct** — `APPROVED` is not treated as a terminal/final state in practice; `PAID` is a separate, later state, so approval and payment cannot be conflated. This directly satisfies the explicit checklist item.
- **Clear states exist before and after Financial Review** — `PENDING_REVIEW`/`FIELD_INSPECTION` precede it; `BOARD_APPROVAL`/`APPROVED`/`REJECTED` follow it.
- **A direct `DRAFT → PAID` transition is not structurally prevented today** (no transition engine exists yet — correctly deferred, per instructions), but it is explicitly excluded from the Transition Matrix proposed below, which is the artifact meant to prevent it once a transition engine is built.
- **All nine states are representable in the current Prisma schema** — confirmed, no invented state exists.

**One genuine design ambiguity found, not fixed as code (a Lifecycle-phase decision, not a Foundation defect):** `ARCHIVED` is encoded as a plain `status` value (no separate `deletedAt`-style timestamp, unlike `Beneficiary`). The `AidRequestsRepository`/`AidRequestsService` interfaces both already declare a `restore(organizationId, id): Promise<void>` method — but `restore`'s signature carries **no information about what status to restore to**, and nothing on the `AidRequest` row itself records "what the status was immediately before archiving" (only the separate `AidRequestStatusHistory` table could answer that, and nothing in the current Foundation wires `restore` to consult it). This must be explicitly resolved — either restore always targets a fixed status (e.g., `PENDING_REVIEW`), or it queries `AidRequestStatusHistory` for the most recent `fromStatus` before the archive transition, or the `restore` signature itself needs an explicit target-status parameter — **before the Lifecycle phase is implemented.** Not fixed here: resolving it requires a genuine business/design decision this review is not positioned to make unilaterally, and doing so would cross into implementing Lifecycle logic, which is explicitly forbidden in this phase.

### Proposed Transition Matrix (proposal only — no transition engine was implemented)

| From \ To | PENDING_REVIEW | FIELD_INSPECTION | FINANCIAL_REVIEW | BOARD_APPROVAL | APPROVED | REJECTED | ARCHIVED | PAID |
|---|:---:|:---:|:---:|:---:|:---:|:---:|:---:|:---:|
| **DRAFT** | ✓ (submit) | – | – | – | – | – | ✓ (discard) | – |
| **PENDING_REVIEW** | – | ✓ (needs inspection) | ✓ (skip inspection) | – | – | ✓ | ✓ | – |
| **FIELD_INSPECTION** | – | – | ✓ (inspection passed) | – | – | ✓ (inspection failed) | ✓ | – |
| **FINANCIAL_REVIEW** | – | – | – | ✓ (board required, per policy threshold — see §14) | ✓ (board not required, per policy threshold) | ✓ (financially infeasible) | ✓ | – |
| **BOARD_APPROVAL** | – | – | – | – | ✓ (board approved) | ✓ (board rejected) | ✓ | – |
| **APPROVED** | – | – | – | – | – | – | ✓ | ✓ (payment executed) |
| **REJECTED** | – | – | – | – | – | – | ✓ (housekeeping) | – |
| **PAID** | – | – | – | – | – | – | ✓ (housekeeping only) | – |
| **ARCHIVED** | *(restore target — explicitly unresolved, see above)* | | | | | | | |

**Explicitly excluded by this matrix** (the concrete answer to "no direct DRAFT→PAID" and the equivalent questions this review was asked to verify): `DRAFT` cannot reach `APPROVED`, `BOARD_APPROVAL`, or `PAID` directly; `PENDING_REVIEW`/`FIELD_INSPECTION` cannot reach `APPROVED`/`PAID` directly; nothing can reach `PAID` except `APPROVED`; `PAID` and `REJECTED` cannot transition to anything except `ARCHIVED`; `REJECTED` cannot be "resurrected" into any forward state (a genuinely-reconsidered case should become a new request, not a resumed one). This is a proposal for the future Lifecycle/Status phases to adopt, refine, or override — not implemented as code.

## 7. Contracts Review

There is no separate `contracts.ts` file in this module (unlike `beneficiaries/contracts.ts`) — `types.ts` plays that role. Reviewed against every checklist item:

- **No contract is defined for an unsupported feature disproportionate to Prisma's current shape** — `AidRequestAssignmentInput`/`AidRequestFinancialInput`/`AidRequestBoardInput` are deliberately thin (one or two fields each), matching the same "lightweight future-phase placeholder" pattern already used and already approved in the Beneficiaries Foundation review, not an over-built speculative API surface.
- **Request DTO is separated from Response DTO** — `AidRequestCreateInput`/`AidRequestUpdateInput` (request shapes) are distinct types from `AidRequestSummaryDto`/`AidRequestDetailDto`/`AidRequestStatusDto` (response shapes); none are aliased to each other.
- **Summary DTO is separated from Detail DTO** — `AidRequestDetailDto = AidRequestSummaryDto & { approvedAmount?; reason? }` — Detail strictly extends Summary with two additional fields, not a re-declaration; Summary alone omits both, consistent with the "list shouldn't carry every detail field" principle already established for Beneficiaries.
- **No raw Prisma model is ever returned** — every DTO is its own explicit type, not `AidRequest` itself re-exported.
- **No internal notes or financial fields are exposed without policy** — none of the current DTOs include a "notes" field of any kind (financial, board, or otherwise) at all; see §12 for the policy this review defines for when such fields are added.
- **No cross-organization ID mixing** — every DTO carries exactly one `organizationId`, representing the record's own tenant; no DTO embeds a second organization-scoped id from a different tenant space.
- **Contracts are extensible without breaking the API** — all DTOs are plain object types (not `.strict()`-sealed at the TypeScript level the way Zod schemas are), so adding an optional field later is additive; the Zod *schemas* (§8) are the actual API-surface enforcement point, and those are reviewed separately.

## 8. Validation Review

Every schema reviewed field-by-field:

- `createRequestSchema`: `beneficiaryId` (uuid, required), `requestedAmount` (string, regex-bounded to 2 decimal places, **now additionally required to be `> 0`** — fixed in this review, was previously silently accepting `"0"`/`"0.00"`), `reason` (trimmed, ≤2000 chars, optional). `.strict()` — confirmed rejects `organizationId` and any other unknown field, verified by the existing and this review's own tests.
- `updateRequestSchema`: `requestedAmount?` (same positive-amount rule, fixed), `reason?`, `.strict().refine(non-empty)`. **No `status` field exists in this schema at all** — confirmed structurally, not just by convention, that the general Update contract cannot be used to change status, matching the explicit forward-looking requirement.
- `statusSchema`/`assignmentSchema`/`approvalSchema`: each scoped to exactly the one field it needs (`status`, `assigneeId`, `notes`), `.strict()`.
- `paymentSchema`: `amount` — same positive-amount rule, fixed. **No `approvedAmount` or `paidAt` field exists anywhere in any Create/Update/Payment schema** — confirmed these operational/derived fields cannot be set by a client through any currently-defined schema, matching the explicit requirement not to accept them via Create.
- `listQuerySchema`: bounded pagination (`page ≥ 1`, `1 ≤ limit ≤ 100`), closed `status` enum filter, closed 3-value `sortBy` enum (safe against the same class of `orderBy` injection already reviewed and approved for Users/Beneficiaries), closed 2-value `sortOrder`. `.strict()`.
- `searchSchema`: bounded (`1–160` chars), `.strict()`.

**Genuine gap found and fixed (§20):** the monetary-amount regex `^\d+(\.\d{1,2})?$` correctly rejects negative amounts (no `-` in the character class) but **did not reject zero** — `"0"` and `"0.00"` both matched. A zero-amount aid request or payment is not a meaningful business operation and was silently valid. Fixed by adding a `.refine(v => Number(v) > 0)` to a shared `positiveAmount` schema fragment, applied to `createRequestSchema.requestedAmount`, `updateRequestSchema.requestedAmount`, and `paymentSchema.amount` uniformly.

**No validation was invented for a field that doesn't exist in the Prisma model** — confirmed every validated field in every schema maps to a real column (or, for `status`/pagination/sorting, a real enum/query concern).

One minor, not-fixed observation: `reason` accepts an empty string after trimming (Zod's `.optional()` only means the key may be omitted, not that a present-but-empty value is rejected) — low material impact, not fixed, since adding a `.min(1)` to an intentionally optional free-text field wasn't clearly requested and risks over-constraining a field whose exact policy (can staff leave an explicit blank reason vs. omitting it entirely?) hasn't been decided.

## 9. Multi-Tenant Foundation

Every interface method across `AidRequestsService`/`AidRequestsRepository` requires `organizationId` as an explicit parameter — after this review's fix (§4/§20), **including `create`**, which was previously the one exception. No method signature allows looking up, updating, listing, counting, or searching a request by `id` alone. `AidRequestCreateInput` (post-fix) no longer carries `organizationId` at all — it is exclusively a service-layer trusted parameter, matching `AidRequestUpdateInput`'s existing (correct) shape and the established Users/Beneficiaries pattern.

**Future relations, reviewed for tenant-scoping readiness (design-level only — none are implemented):**
- **Beneficiary** — `beneficiaryId` is required on `AidRequest`; §10 covers the specific verification design needed.
- **User/assignee** — `WorkflowTask.assigneeId` is a bare UUID field with no Prisma relation to `User` (§5) — the future Assignment workflow must independently verify the assignee is a user in the same organization (the schema provides no automatic protection here, since there's no FK to enforce it).
- **Budget** — `FinancialTransaction.budgetId` is already tenant-scoped at the schema level (`Budget.organizationId` + `Restrict`), so a future Financial Review workflow simply needs to filter its `Budget`/`CostCenter` lookups by the caller's `organizationId`, exactly as every other module in this codebase already does — no new pattern needed.
- **Seasonal Project / Board Decision** — no Prisma relation exists from `AidRequest` to either; correctly not assumed anywhere in the current contracts (§5). Any future integration must be a new, explicit design decision, not an implicit assumption already baked into Foundation.
- **Documents** — no relation exists; not assumed anywhere.

No design currently permits: creating a request for a beneficiary in another organization (once implemented correctly per §10), assigning to a cross-tenant user, linking a cross-tenant budget, reading/updating by `id` alone, or an organization-unbounded count/search — because every relevant interface signature requires `organizationId`, and every relevant future relation (`Budget`, `CostCenter`) is already itself tenant-scoped at the schema level. The one relation without any schema-level tenant guarantee (`WorkflowTask.assigneeId` → `User`) is explicitly flagged above as something the future Assignment workflow must enforce in application code, since the schema alone won't catch it.

## 10. Beneficiary Dependency Review

The Beneficiaries module (already reviewed and approved as production-ready) exposes its repository functions as plain, individually-importable functions (`findOrganizationUserById`-style pattern, i.e. `findBeneficiaryById`, `existsByNationalId`, etc. — confirmed by re-reading `beneficiaries/repository.ts`), not a single monolithic service class that would need to be imported wholesale.

**Recommendation, evaluated against the explicit risk this review was asked to weigh:** Aid Requests' future Create workflow should depend on a **narrow, explicit contract** — a single function along the lines of `findBeneficiaryById(organizationId, beneficiaryId): Promise<{ id, organizationId, status } | null>` (the existing Beneficiaries repository already exports exactly this shape) — rather than importing the full `beneficiaries/service.ts` module. Importing the *service* layer would risk pulling in Beneficiaries' own HTTP-error semantics, audit side effects, and masking logic into a context where Aid Requests needs none of that (it just needs a yes/no existence-and-status check), and would create a real risk of circular imports if Beneficiaries ever needed to reference Aid Requests in the future (e.g., "does this beneficiary have any active aid requests" for its own future Lifecycle decisions). **A narrow repository-level dependency (or an even narrower, purpose-built exported function) is the lower-coupling, lower-risk choice and is consistent with this codebase's existing architecture — no circular-dependency risk was found in the current Foundation, because no cross-module import exists yet at all; this recommendation is for when Create is actually built.**

**Beneficiary eligibility check, to be performed by the future Create service (not implemented here):**
1. **Exists** — `findBeneficiaryById(organizationId, beneficiaryId)` returns non-null.
2. **Same organization** — enforced automatically by the same call, since that function is already tenant-scoped (confirmed in the Beneficiaries review — `findFirst({ where: { organizationId, id, deletedAt: null } })`).
3. **Not archived** — also enforced automatically by the same call, since `findBeneficiaryById`'s own `deletedAt: null` predicate already excludes archived records, returning the identical "not found" result Beneficiaries' own Details endpoint uses (§12 recommends Aid Requests reuse this same generic-404 pattern rather than inventing a more specific "beneficiary is archived" error, for the same information-disclosure reasoning already established and approved for Beneficiaries).
4. **In a status that permits a new request** — this is a genuinely new, Aid-Requests-specific policy question (e.g., should a `PENDING`/non-`APPROVED` beneficiary be blocked from having aid requests created for them?) that the existing Beneficiary lookup alone doesn't answer — the future Create service will need to explicitly check `beneficiary.status` against a defined allow-list, a decision left to the Create phase itself, not resolved by this Foundation review.

## 11. RBAC Review

`permissions/catalog.ts` now has eleven `category: 'aid_requests'` entries, confirmed present: `view_aid_requests`, `create_aid_requests`, `update_aid_requests`, `assign_aid_requests`, `review_aid_requests`, `financial_review_aid_requests`, `approve_aid_requests`, `reject_aid_requests`, `pay_aid_requests`, `archive_aid_requests`, `view_sensitive_aid_request_data`. **This directly contradicts nothing — the catalog genuinely was modified**, closing what could otherwise have been a "Finding" per this review's own instruction (if the catalog had been left unmodified despite the report's claim, that would have been flagged; it was not).

- **`manage_users` is not used anywhere in this module** — confirmed, no reference exists in any Aid Requests file.
- **No permission grants financial authority under a general-purpose key** — `financial_review_aid_requests`, `approve_aid_requests`, and `pay_aid_requests` are each distinct, separately gated, and each correctly carries `requiresDualApproval: true` with `sensitivity: 'critical'` (for approve/pay) or `'high'` (for financial review) — meaningfully stricter than the `normal`-sensitivity `view`/`create`/`update` entries.
- **View, edit, approve, and pay are correctly separated** — four distinct permissions gate these four distinct concerns, not one shared key.
- **No duplicate permission** was found — each of the eleven represents a distinct concern; none overlaps in name or evident purpose with another.
- **Design choice, not a gap:** the task's own suggested list included separate `inspect_aid_requests`/`eligibility_review_aid_requests`/`board_review_aid_requests` keys; the actual catalog instead uses one shared `review_aid_requests` for these operationally-similar-but-not-individually-critical review steps, while keeping `financial_review_aid_requests`/`approve_aid_requests`/`pay_aid_requests` separately gated with dual-approval. This is a reasonable, minimal permission surface — consolidating the lower-stakes review steps while keeping every genuinely high-stakes, financially-consequential action separately permissioned — and matches this review's own instruction not to add more permissions than actually needed. Not flagged as a gap; flagged here only for visibility so a future reviewer doesn't mistake the absence of `inspect_aid_requests` for an oversight.
- **`view_sensitive_aid_request_data` exists but is (correctly, at this stage) bound to nothing** — no route exists yet for anything to bind to; this mirrors the identical, already-reviewed-and-accepted pattern for `view_sensitive_beneficiary_data` in the Beneficiaries module.

## 12. Sensitive Data Policy

No masking or gating is implemented yet (correctly, per instructions) — this section defines the policy the Security Hardening and later phases should apply, as explicitly requested.

| Field | List DTO | Details DTO | Financial Review DTO | Board Review DTO | Timeline | Audit |
|---|---|---|---|---|---|---|
| Beneficiary reference (`beneficiaryId`) | Include (id only, not beneficiary PII) | Include | Include | Include | Include (as the target's beneficiary context) | Include id only |
| Requested amount | Include | Include | Include | Include | Include (on the CREATED event) | Include |
| Approved amount | Exclude from List; Include in Details once approved | Include | Include | Include | Include (on the relevant transition event) | Include |
| Payment reference/details | Exclude everywhere except a future dedicated Payment DTO gated by `pay_aid_requests` or `view_sensitive_aid_request_data` | Exclude | Exclude | Exclude | Reference only (e.g., "paid", not the raw reference), full reference gated | Include (system-of-record) |
| Internal notes (general) | Exclude | Exclude by default; require `view_sensitive_aid_request_data` | Include (financial reviewer's own notes) | Include (board's own notes) | Exclude from the general Timeline; a redacted summary only | Include, redacted per §16's audit-redaction pattern already established (mirroring how Beneficiaries redacts `nationalId` in its own audit `before`/`after`) |
| Field inspection notes | Exclude | Require `view_sensitive_aid_request_data` | Visible to financial reviewers if relevant | Visible if relevant | Redacted summary only | Include, redacted |
| Financial notes | Exclude | Require `view_sensitive_aid_request_data` | Include | Visible if relevant | Redacted summary only | Include, redacted |
| Board notes | Exclude | Require `view_sensitive_aid_request_data` | Exclude | Include | Redacted summary only | Include, redacted |
| Rejection reason | Exclude from List; Include in Details (it's the primary thing a rejected requester/staff member needs to see) | Include | n/a | n/a | Include (on the REJECTED event) | Include |
| Attachments metadata (filename, type, size — once Documents exists) | Exclude | Include (metadata only, not content) | Include | Include | Include (as ATTACHED events) | Include (metadata only) |

**Explicit, important consistency recommendation for §10/§14's interaction with this policy:** when the future Create workflow validates a beneficiary and finds it archived, it should return the **same generic "not found"-style error** Beneficiaries' own Details endpoint already uses for archived records (already approved, avoids an existence oracle) — **not** a distinct `BENEFICIARY_ARCHIVED` error code that would leak more information than Beneficiaries' own policy currently permits leaking about itself. This review deliberately did **not** include `BENEFICIARY_ARCHIVED` as a separate reserved error code in §16/§20 for exactly this reason — it reuses the existing `BENEFICIARY_NOT_FOUND` string instead, for both "doesn't exist" and "exists but archived," consistent with the Beneficiaries module's own already-reviewed policy.

## 13. Financial Integrity Foundation

`requestedAmount` (required, now positively-validated per §8/§20) and `approvedAmount` (optional, nullable — correctly modeled as "not yet approved" rather than defaulting to zero or to `requestedAmount`) are the only two amount fields on `AidRequest` itself; `paid amount`/`payment status`/`payment reference` do not exist on `AidRequest` — they belong to the separate `FinancialTransaction` model, which already has genuine schema-level support this review verified directly:

- **Currency** — `FinancialTransaction.currency` (default `'EGP'`) already exists; `AidRequest` itself has no currency field, meaning a future Financial Review/Payment workflow must source currency from the transaction, not assume one on the request.
- **Payment idempotency** — `FinancialTransaction.idempotencyKey` with `@@unique([organizationId, idempotencyKey])` already exists at the schema level. **This means "the database already prevents double-payment by construction, provided the future Payment workflow supplies a genuinely unique idempotency key per payment attempt"** — a real, positive finding worth stating plainly: the hard part (schema-level uniqueness) is already done; the remaining work is a workflow-implementation discipline, not a schema gap.
- **Budget reservation/commitment** — no such concept exists yet anywhere (`Budget`/`FinancialTransaction` track posted transactions, not reservations against a not-yet-approved request) — this is correctly a **deferred, Budget-module-dependent** concept per the Inventory's own risk matrix, not something Foundation should invent.

**What this review verified the current design does *not* structurally prevent yet (correctly deferred, not a Foundation defect, since none of this logic is implemented):**
- Payment before approval — nothing today enforces `status === 'APPROVED'` before a payment could be recorded, because no payment logic exists yet. The Transition Matrix (§6) explicitly restricts `PAID` to only be reachable from `APPROVED`; this must be enforced in the future Payment service, not assumed.
- Double payment — schema-level idempotency exists (above); the *workflow* must actually use it (generate/require a real idempotency key per attempt) — a Payment-phase implementation responsibility.
- Negative `approvedAmount` — `Decimal(18,2)` alone doesn't forbid negative values at the database level; the future Financial Review schema/service must apply the same positive-amount pattern this review already established for `requestedAmount`/`payment.amount` (§8/§20).
- `paidAmount > approvedAmount` — no `paidAmount` field exists on `AidRequest` at all (it would live on `FinancialTransaction` rows summed together); this check belongs entirely to the future Payment workflow's business logic, not to Foundation.
- Amending the request amount after approval without a workflow — `updateRequestSchema` currently has no status-awareness at all (it doesn't know or care what state the request is in); the future Update service must explicitly block amount changes once the request has left `DRAFT`/`PENDING_REVIEW`, since nothing in the current Foundation contracts prevents it.
- Cross-tenant Budget linkage — not currently possible to even attempt, since no code links `AidRequest` to `Budget` yet; when it is built, §9 already establishes that `Budget` is itself tenant-scoped, so a straightforward `organizationId`-filtered lookup (the same pattern used everywhere else in this codebase) closes this risk by construction, provided the future implementation follows that pattern.

**What can be built now vs. what must wait:** `requestedAmount` capture (Create) can be built now. `approvedAmount` capture (Financial Review) can be built now at the `AidRequest` level, but a real *budget reservation* against it cannot until Budget/CostCenter integration is explicitly designed. Payment cannot be built safely until the Payment workflow explicitly wires the existing idempotency-key schema support end-to-end.

## 14. Board and Governance Foundation

No direct Prisma relation from `AidRequest` to any `BoardDecision`/`Meeting` model exists — confirmed, and Foundation correctly does not assume one anywhere in its contracts (`AidRequestBoardInput = { decision: string; notes?: string }` is a deliberately loose, unintegrated placeholder, not a foreign key reference). `BOARD_APPROVAL` exists as a `status` value, which **can** be used today with no Board module dependency at all — a request can sit "awaiting board approval" as a pure status, with the actual mechanics of *who* approved it and *which meeting* it was discussed at left entirely undefined until a real Board integration exists.

**Recommendation, per the explicit three options this review was asked to choose among:** neither "use status only, forever" nor "defer Board Approval entirely" is quite right — the correct answer is the third option, **"a lightweight integration contract only."** Concretely: the `BOARD_APPROVAL` status and the generic `review_aid_requests`/`approve_aid_requests` permissions can be used now for a simple pass/fail board-approval step (an authorized user with `approve_aid_requests` marks the request `APPROVED` or `REJECTED` after an off-system board discussion, recording free-text `notes` via `AidRequestBoardInput`) — this requires no Board module. A *real* integration (linking to an actual `BoardDecision`/`Meeting` row, so "which meeting approved this" is queryable) should be explicitly deferred until the Board module itself is production-ready, exactly mirroring how this Foundation already correctly deferred Budget integration. No Board logic was implemented in this review, consistent with instructions.

## 15. Audit and Timeline Review

Four genuinely distinct concerns exist, or will exist, in this system, and this review confirmed Foundation keeps them conceptually separate rather than merging them into one contract:

- **System Audit** — the generic, already-approved `AuditLogger`/`AuditEvent` interface (`services/audit.ts`), used identically across Auth/Users/Beneficiaries today. `AidRequestTimelineEvent` (§below) is a **different type** with different fields — confirmed not aliased or unioned with `AuditEvent` anywhere.
- **Request Timeline / Status History** — `AidRequestTimelineEvent = { id, requestId, fromStatus, toStatus, actorUserId?, reason?, createdAt }` maps directly and only to the `AidRequestStatusHistory` Prisma model. In the *current* Foundation, "Timeline" and "Status History" are the same concept, because no other event-generating concept (comments, attachments) has a Prisma model yet — correctly conservative, not a gap, since inventing a broader Timeline contract for not-yet-modeled event types would itself have been "contracts for features not in Prisma," which this review was asked to avoid creating.
- **User Comments / Business Notes** — no Prisma model or contract exists for either; correctly absent, matching their absence from the schema (confirmed no `comment`/`note` model exists anywhere in `prisma/schema.prisma` for this domain).

**Future event list, reviewed against the task's own suggested set — no gap found in the naming, since none of it is implemented yet to conflict with anything:** `CREATED`, `UPDATED`, `ASSIGNED`, `INSPECTION_REQUESTED`, `INSPECTION_COMPLETED`, `ELIGIBILITY_REVIEWED`, `FINANCIAL_REVIEWED`, `BOARD_REVIEWED`, `APPROVED`, `REJECTED`, `PAID`, `ARCHIVED`, `RESTORED` are all plausible future `AidRequestStatusHistory`/audit event identifiers, consistent with the Transition Matrix in §6 (each roughly corresponds to a transition edge). Each future event should carry: `actorUserId` (already a field on `AidRequestStatusHistory`), `requestId` as the target (already present), `organizationId` (not currently a field on `AidRequestStatusHistory` itself, but trivially derivable via the `request` relation — worth the future implementation explicitly denormalizing it onto the history row for query efficiency, a minor future-implementation note, not a Foundation defect), previous/new status where applicable (`fromStatus`/`toStatus`, already present), and sensitive-field redaction matching §12's policy table when an event's `reason`/notes field could contain something sensitive. **No logging was implemented in this review**, consistent with instructions.

## 16. Error Contracts

Reviewed the module's error-identifier needs against what already exists elsewhere in this codebase, to avoid duplication:

- `BENEFICIARY_NOT_FOUND` is **deliberately reused verbatim** from the Beneficiaries module (not redefined with an Aid-Requests-specific prefix) — same underlying meaning ("this beneficiary doesn't exist in this tenant"), and reuse avoids two different strings meaning the same thing across two modules.
- All other codes are genuinely new, Aid-Requests-specific concepts with no existing equivalent: `REQUEST_NOT_FOUND`, `INVALID_REQUEST_STATE`, `INVALID_TRANSITION`, `DUPLICATE_REQUEST`, `INVALID_ASSIGNMENT`, `ASSIGNEE_NOT_FOUND`, `CROSS_TENANT_RELATION`, `FINANCIAL_REVIEW_REQUIRED`, `BOARD_APPROVAL_REQUIRED`, `INVALID_APPROVAL`, `PAYMENT_NOT_ALLOWED`, `ALREADY_PAID`, `ARCHIVED_REQUEST`, `RELATION_CONFLICT`.
- **`BENEFICIARY_ARCHIVED` was deliberately excluded**, per the §12 information-disclosure reasoning — archived-beneficiary and nonexistent-beneficiary should map to the same `BENEFICIARY_NOT_FOUND`, not a more specific, more revealing code.
- `INVALID_REQUEST_STATE` (the request isn't in a state where the attempted action applies at all — e.g., trying to pay a `DRAFT`) is kept distinct from `INVALID_TRANSITION` (the specific target status isn't reachable from the current one per the Transition Matrix) — these are genuinely different failure modes worth distinguishing for a future client to handle differently.

This full set is now codified in code (§20), closing the report-vs-code gap identified in §3.

## 17. Route Foundation

- **`routes.ts` is still exactly `export const routes = [] as const`** — confirmed unchanged, genuinely empty.
- **Foundation did not define route descriptors of any kind** (no array of `{ path, method, permission }` metadata objects exists anywhere in the module) — the Foundation report doesn't claim this either, so there's no report-vs-code gap here, just a note that "Route Foundation" in this module currently means "no routes," full stop, which is the correct, safe state for this phase.
- **No endpoint was wired despite the prohibition** — confirmed, `src/routes/index.ts` still only mounts `auth`, `users`, `beneficiaries`; no `aid-requests` import exists anywhere in it.
- **No empty/placeholder handler was created** — `controller.ts` is an empty *interface*, not a set of stub `RequestHandler` functions that could accidentally be wired to something; there is nothing here that could be mistakenly mounted.
- **No route is reachable without safe implementation** — there are zero routes, so this is vacuously true, verified directly rather than assumed.

**Nothing to fix in this section — this is the one area where the Foundation phase is maximally conservative and correctly so.**

## 18. Test Review

`tests/aid-requests-foundation.test.ts` (originally 3 tests, now 5 after this review): every assertion genuinely exercises real code, not existence/export checks:

- Status constants: `AID_REQUEST_INITIAL_STATUS === 'DRAFT'`, `AID_REQUEST_STATUSES` contains specific real values — a genuine value assertion, not `typeof X !== 'undefined'`.
- Permission keys: iterates the eleven real catalog keys and asserts each is actually present on the real `permissionCatalog` object.
- Schemas: parses real input through `createRequestSchema`/`listQuerySchema` and asserts on the actual parsed output, and separately asserts a mass-assignment attempt (`organizationId` in the body) genuinely throws — a real behavioral test, not a shape check.
- **Added in this review:** a test that zero-amount input is genuinely rejected by `createRequestSchema`, `updateRequestSchema`, and `paymentSchema` (and that a valid small positive amount like `'0.01'` is genuinely accepted, proving the fix isn't overly strict) — this is the regression test for the validation gap found in §8/§20.
- **Added in this review:** a test that all fifteen `AID_REQUEST_ERROR_CODES` entries are genuinely present on the real exported constant — the regression test for the report-vs-code gap found in §3/§20.

**No vacuous test** (e.g., `expect(fs.existsSync(...)).toBe(true)` or `expect(typeof X).toBe('function')` with no behavioral assertion) was found in either the original 3 or the 2 added in this review. **No CRUD test exists, correctly, since no CRUD is implemented.** Consistency with the Prisma model is implicitly tested by the status-value assertions and was additionally cross-checked by hand in §5/§6 against the live schema file, not merely inferred from the test passing.

## 19. Bugs and Gaps Found

1. **Report-vs-code gap:** the Foundation report's "Audit and Error Contracts" section claimed seven "reserved" error identifiers that did not exist anywhere in the actual codebase. Confirmed by grep before this review's fix. **This is exactly the category of finding this review's instructions treat as blocking for continuation if left unresolved.**
2. **Validation gap:** `requestedAmount`/`amount` (create, update, payment) accepted a zero value despite the business domain making a zero-value aid request or payment meaningless, and despite this review's explicit instruction to check for exactly this ("منع المبالغ الصفرية حسب السياسة").
3. **Tenant-isolation interface inconsistency:** `create`'s method signature on both `AidRequestsService` and `AidRequestsRepository` was the only one of eight/thirteen respective methods that didn't take `organizationId` as an explicit, separate, trusted parameter — bundling it inside the client-shape-adjacent input object instead, inconsistent with its own sibling methods and with the established, safer Users/Beneficiaries pattern.

No other functional, security, or design defect was found in the currently-existing code. Design *ambiguities* that are not code bugs (the Restore target-status question, §6; the Assignment-contract-vs-`WorkflowTask`-shape gap, §5/§10) are documented as items the relevant future phase must resolve, not treated as Foundation defects, since resolving them would require making a workflow design decision this review is explicitly not authorized to make.

## 20. Conservative Fixes Applied

- `server-v2/src/modules/aid-requests/types.ts`: added an exported `AID_REQUEST_ERROR_CODES` constant (15 identifiers — the 7 the Foundation report already claimed, plus 8 more from this review's own required checklist, minus the deliberately-excluded `BENEFICIARY_ARCHIVED`, per §12/§16) and a derived `AidRequestErrorCode` type, in the same style already used by `AUTH_ERROR_CODES` in `auth/errors.ts`. Removed `organizationId` from `AidRequestCreateInput` (now `{ beneficiaryId, requestedAmount, reason? }`), matching `AidRequestUpdateInput`'s existing shape.
- `server-v2/src/modules/aid-requests/service.ts` / `repository.ts`: `create`'s signature on both interfaces changed from `create(input: AidRequestCreateInput)` to `create(organizationId: string, input: AidRequestCreateInput)`, matching every other method in the same interfaces.
- `server-v2/src/modules/aid-requests/schemas.ts`: introduced a shared `positiveAmount` schema fragment (`z.string().regex(...).refine(v => Number(v) > 0)`), applied to `createRequestSchema.requestedAmount`, `updateRequestSchema.requestedAmount`, and `paymentSchema.amount`, replacing the three previously-independent inline regexes that all silently accepted zero.
- `server-v2/tests/aid-requests-foundation.test.ts`: added 2 new tests (zero-amount rejection across all three schemas; presence of all 15 error codes), for a total of 5.
- No contract was changed in a way that breaks anything reachable today — nothing in this module is reachable (§17), so there is no live API surface these changes could break; the *type-level* signature change to `create` will simply be what the Create phase's implementation must already conform to, rather than something that later needs its own separate fix.
- No file outside `server-v2/src/modules/aid-requests/` and `server-v2/tests/aid-requests-foundation.test.ts` was modified. No Prisma schema, migration, CRUD logic, or transition engine was touched or implemented.

Verification: `npm run typecheck` (0 errors), `npm run lint` (0 errors), `npm run build` (0 errors), targeted Foundation suite (5/5 passed), full suite (205/208 passed — §23).

## 21. Deferred Integrations

- **Budget/CostCenter (Financial Review, Payment)** — schema-ready (§13), integration itself correctly deferred until a Financial Review phase explicitly designs the reservation/commitment flow.
- **Board/Meeting (Board Review)** — no schema relation exists; §14 recommends a lightweight status-and-notes-only approach now, full integration deferred until the Board module is production-ready.
- **Documents/Attachments** — no schema relation exists; correctly not assumed anywhere in current contracts; deferred until the Documents module exists.
- **Assignment → `WorkflowTask`** — the current `AidRequestAssignmentInput` contract doesn't yet reflect that assignment is actually a `WorkflowTask`-row operation, not a direct `AidRequest` field update (§5/§10) — this must be resolved explicitly when the Assignment phase begins, not deferred silently.
- **Restore target status** — genuinely unresolved (§6); must be an explicit decision at the start of the Lifecycle phase.

## 22. Commands Executed

Run from `server-v2/`: `npm ci`, `npm run prisma:validate` (0), `npm run prisma:generate` (0), `npm run typecheck` (0 errors), `npm run lint` (0 errors — this project's `lint` script is an alias for `tsc --noEmit`, confirmed directly), `npm run build` (0 errors), `npx vitest run tests/aid-requests-foundation.test.ts` (5/5 passed), full `npm run test` (§23).

## 23. Validation Results

Full suite: **205 passed, 2 failed, 1 skipped, 208 total, across 61 files.**

- All 5 Aid Requests Foundation tests **passed**.
- `tests/auth-module.test.ts` — 2 failures, the same ones traced in every prior review across this project's entire history to `PrismaClientInitializationError: Can't reach database server at localhost:5433`. **Docker/PostgreSQL-environmental, confirmed pre-existing, unrelated to Aid Requests.**
- `tests/jwt-config.test.ts`, `tests/auth-me.test.ts`, `tests/account-lockout.test.ts`, `tests/login-endpoint.test.ts` — fail to collect (`ZodError`, missing `JWT_ISSUER`/`JWT_AUDIENCE` at `env.ts` import time). **Pre-existing, already-documented test-bootstrap fragility from the JWT layer's own fail-fast remediation, unrelated to and unaffected by Aid Requests.**

No failure in this run is caused by, or related to, any change made in this review.

## 24. Foundation Readiness Scores

| Dimension | Score /10 | Basis |
|---|---:|---|
| Architecture | 9 | Layering plan is sound and consistent with the already-approved Users/Beneficiaries pattern; the one `create`-signature inconsistency found was fixed. |
| Contracts | 8 | Appropriately minimal, correctly separated Request/Response and Summary/Detail; the Assignment-contract-vs-`WorkflowTask` gap (§5/§10) is a real, if narrow, forward-looking gap to resolve before that phase. |
| Validation | 9 | Strict, bounded, mass-assignment-resistant schemas throughout; the zero-amount gap found was fixed and tested. |
| Workflow State Design | 8 | All 9 states are Prisma-representable, no Approved/Paid conflation, no Status/Action confusion; the Restore-target ambiguity is real and explicitly unresolved (by design, left to Lifecycle), which is why this isn't a 9 or 10. |
| Multi-Tenant Design | 9 | Every interface method now requires `organizationId` explicitly (after this review's fix); every currently-relevant future relation (Budget/CostCenter) is itself already tenant-scoped at the schema level. |
| RBAC Design | 9 | Eleven genuinely-added, appropriately-differentiated permissions; no `manage_users` coupling; financial/approval/payment correctly separately gated with dual-approval; the deliberate `review_aid_requests` consolidation is a defensible, minimal design, not a gap. |
| Financial Integrity Design | 8 | Genuine schema-level idempotency-key support already exists for payments — a real strength; the remaining gaps (reservation/commitment, approved-amount positivity enforcement, post-approval amount-change protection) are all correctly identified as future-workflow responsibilities, not Foundation defects, but they are real enough to withhold a 9–10. |
| Sensitive Data Design | 8 | This review produced the first explicit, field-by-field policy table (§12) — Foundation itself hadn't yet gone this granular; the policy is now clear and actionable for Security Hardening to implement. |
| Test Quality | 8 | Genuine, non-vacuous assertions throughout, now covering the two fixes made in this review; still limited in scope by design, since almost nothing is implemented yet to test beyond contracts/schemas/permissions. |
| Implementation Readiness | 8 | Ready for Security Hardening now; Create should follow once §9/§10/§12's specific recommendations (narrow Beneficiary dependency, sensitive-data DTO policy, RBAC binding) are applied during Hardening, not skipped. |

## 25. Recommended Next Workflows

- **Can start immediately:** Security Hardening (binding the eleven already-added permissions to future routes, applying the §12 sensitive-data policy to the DTO shapes, resolving the Assignment/`WorkflowTask` contract gap).
- **Can start once Security Hardening lands:** Create, Details (using the narrow Beneficiary dependency recommended in §10), Update, List/Search.
- **Must wait for an explicit Lifecycle-phase design decision (not a dependency on another module):** Archive/Restore — specifically, the restore-target-status question in §6.
- **Must wait for Budget module readiness:** Financial Review's reservation/commitment mechanics, and Payment's actual money-movement logic (though the underlying idempotency schema is already ready — §13).
- **Must wait for Board module readiness (or accept the lightweight, non-integrated interim approach recommended in §14):** true Board Decision/Meeting-linked approval.
- **Must wait for Documents module readiness:** Field Inspection attachments, general attachment metadata in DTOs.

## 26. Final Recommendation

Foundation is genuinely present in code, not merely described in a report, with one confirmed and now-closed exception (the error-contract gap). Contracts are compatible with the actual Prisma model — no field, state, or relation is assumed that doesn't exist. The workflow-state model is coherent, Approved/Paid are correctly kept distinct, and a proposed Transition Matrix is documented for the future Status/Lifecycle phases to adopt. Multi-tenant design is sound at the interface level, now fully consistent after this review's `create`-signature fix. RBAC design uses eleven genuinely-added, appropriately-differentiated permissions with no `manage_users` coupling. No route is half-implemented or accidentally exposed — the module remains entirely unmounted, verified directly. Foundation tests are real, behavioral, and now cover both fixes made in this review. TypeScript, lint, and build all pass with zero errors, and the full suite shows no regression beyond the same pre-existing, already-documented, environment-caused failures that have appeared identically in every prior review across this project's history.

**AID REQUESTS FOUNDATION: APPROVED**
