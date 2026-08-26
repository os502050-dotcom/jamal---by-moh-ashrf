# Budget Module — Architecture Decision Review

Architecture-only review. No code was written, no Prisma schema was changed, no migration was created, and no workflow was implemented as part of this review — this document is an analysis and decision record only.

## 1. Executive Summary

The Budget module's foundation, security hardening, and one attempted workflow (`BUDGET ACCOUNTS & BUDGET ITEMS`) are already complete; the latter concluded `BLOCKED BY SCHEMA CONSTRAINTS`. This review independently re-derives that conclusion from the current Prisma schema rather than trusting the prior report's framing, and extends the analysis to every remaining Budget workflow (Approval, Closing, Reconciliation, Transfers, Payments/Commitments, Reports) to determine whether the blocker is narrow (specific to Accounts/Items only) or structural (affecting the module as a whole).

The finding is structural. Of the seven remaining workflow categories, four are independently blocked by distinct, unrelated schema gaps:

- **Budget Accounts** — no chart-of-accounts model exists at all.
- **Budget Items** (as an individually-addressable, coded entity) — `BudgetLine` has no stable item code or account linkage.
- **Closing** — no `RecordStatus` value or timestamp field represents a deliberate, audited closing action distinct from a budget simply lapsing.
- **Transfers** — no mechanism exists to link two transactions together as the two sides of one transfer.

A fifth category, **Reconciliation**, is blocked *if* it is meant to be an auditable, dual-approved governance action (which its `critical`/`requiresDualApproval: true` permission classification strongly implies) rather than a purely ephemeral report — no persisted reconciliation record exists either way.

Only two categories — **Payments/basic Transactions** and **Reports** — are genuinely implementable against the current schema without any change, because `FinancialTransaction` already carries everything a payment or a read-only report needs (`organizationId`, `budgetId`, `costCenterId`, `requestId`, `amount`, `currency`, `direction`, `status`, `idempotencyKey`).

Because the majority of the module's remaining scope is blocked by genuine, distinct structural gaps — not one isolated edge case — and because building the two workable pieces in isolation now would fragment the module and likely require rework once schema changes eventually land, the architecturally sound decision is to treat this as one problem, not several: **Budget needs a dedicated Schema Foundation phase before further financial workflows are implemented.**

## 2. Current Schema Assessment

Models directly relevant to Budget, read from `prisma/schema.prisma`:

| Model | Fields present | Notable gaps |
|---|---|---|
| `Budget` | id, organizationId, fiscalYear, status (`RecordStatus`), total (`Decimal(18,2)`), createdAt, updatedAt | No currency field; no `approvedAt`/`approvedBy`/`closedAt`/`closedBy`; no version/optimistic-lock field; nothing enforces `total` equals the sum of its `BudgetLine.amount` values |
| `BudgetLine` | id, budgetId, costCenterId (nullable), category (`VarChar(160)`), amount (`Decimal(18,2)`) | No item code; no account reference; no status/lifecycle field; `costCenterId` is a **bare scalar with no declared `@relation`** to `CostCenter` |
| `CostCenter` | id, organizationId, code, name, active | Exists and is usable, but represents an organizational/departmental dimension, not an accounting-category dimension — not a substitute for a chart of accounts |
| `FinancialTransaction` | id, organizationId, budgetId (nullable), costCenterId (nullable, **properly related** to `CostCenter`), requestId (nullable, related to `AidRequest`), amount, currency (default `EGP`), direction (`DEBIT`/`CREDIT`), status (`FinancialStatus`), idempotencyKey (unique per org), reversalOfId | `reversalOfId` is a **bare scalar with no declared self-relation**; no distinct account dimension, so `direction` alone does not provide full double-entry bookkeeping; no linkage mechanism pairing two transactions as one transfer |
| `FinancialIdempotency` / `WorkflowIdempotency` | Generic, reusable idempotency-tracking tables, unique per `(organizationId, operationType, idempotencyKey)` | None relevant — these are already usable as-is by future Budget command-level idempotency |
| `FinancialAuditLog` | organizationId, actorUserId (nullable), **transactionId (bare scalar, no declared relation)**, action, details (`Json`), createdAt | Generic and usable for simple event logging, but not a substitute for a structured, queryable approval/reconciliation history |
| `AuthorizationChangeRequest` | Full dual-actor model (`requesterUserId`, `targetUserId`, `approverUserId`, status, reviewedAt) | Exists, but is scoped specifically to user-permission changes (grant/revoke/role-change) — not a general-purpose, reusable dual-approval mechanism for arbitrary financial actions |

**Enums available**: `RecordStatus` (ACTIVE/INACTIVE/PENDING/APPROVED/REJECTED/CANCELLED/EXPIRED) — used by `Budget.status` — and `FinancialStatus` (PENDING/APPROVED/POSTED/REVERSED/CANCELLED) — used by `FinancialTransaction.status`. Neither contains a value that unambiguously means "closed" in the fiscal-period-closing sense.

**A cross-cutting, non-Budget-specific finding**: `requiresDualApproval: true` (set on `approve_budgets`, `close_budgets`, `reconcile_budgets`, `create_budgets`, `update_budgets`, and equivalently on other modules' sensitive permissions) is currently **only catalog metadata** — `resolveEffectivePermissions`/`requireEffectivePermission` (the actual RBAC enforcement code, reviewed in earlier phases of this program) does not read or enforce this flag at all. No generic, reusable "this action needs two distinct approvers" mechanism exists anywhere in the codebase today; `AuthorizationChangeRequest` is the closest analog but is hard-scoped to permission grants. This means genuine dual-approval enforcement for Budget cannot currently be achieved even in principle without either a Budget-specific approval-history model or a separate, currently-nonexistent cross-module dual-approval framework.

## 3. Missing Models

Named only — no shape or implementation is proposed, per this review's scope.

1. **A chart-of-accounts / Budget Account model.** `CostCenter` cannot stand in for this: a cost center is an organizational/departmental dimension (e.g. "Field Operations"), while a budget account is an accounting-category dimension (e.g. "Grants Payable," "Program Expenses"). Conflating the two would corrupt `CostCenter`'s existing, narrower meaning and break `FinancialTransaction.costCenterId`'s current usage. Required for the **Budget Accounts** workflow, and for giving `BudgetLine`/`FinancialTransaction` a proper account dimension.

2. **A Budget status/approval history model** (analogous to the existing `AidRequestStatusHistory` pattern already used elsewhere in this codebase). A single mutable `status` column can record *that* a budget is `APPROVED`, but cannot record *who* the two required distinct approvers were, *when* each approved, or preserve that trail if the status later changes again. Required to honestly satisfy `approve_budgets`'s, `close_budgets`'s, and `reconcile_budgets`'s `requiresDualApproval: true` classification, and to give **Closing** and **Reconciliation** an auditable record of the governance action itself (not just a report of current data).

3. **A Budget Transfer (or generic Financial Transfer) model**, explicitly linking a source and a destination (budget line, cost center, or fiscal year), an amount, a reason, and an approver. A transfer is inherently two-sided; two independent `FinancialTransaction` rows with no linkage between them cannot later be proven or audited as "the two halves of one transfer." Required for the **Transfers** workflow.

## 4. Missing Relations

1. `BudgetLine.costCenterId → CostCenter.id` has no declared `@relation` — it is a bare, unenforced scalar. `FinancialTransaction.costCenterId`, by contrast, *does* have a proper relation to the same target model. This inconsistency means a `BudgetLine` can currently reference a nonexistent or cross-tenant cost center with no database-level protection, unlike the equivalent reference on `FinancialTransaction`.
2. `FinancialTransaction.reversalOfId` has no declared self-relation — a transaction's reversal linkage is unenforced.
3. `FinancialAuditLog.transactionId` has no declared relation to `FinancialTransaction` — the audit trail's own linkage to the transaction it describes is unenforced.
4. Once introduced, the new Accounts model (Section 3.1) would need a relation from `BudgetLine` (or a redesigned Budget Item entity) and plausibly from `FinancialTransaction`, to give both a proper account dimension.

## Constraints, Indexes, and Unique Keys (named, not designed)

- **Constraints**: nothing enforces that `Budget.total` equals the sum of its `BudgetLine.amount` values — this is a classic double-entry/ledger integrity invariant currently left entirely to whatever application code eventually writes these rows, with no database backstop. No `RecordStatus` (or dedicated field) exists to represent a deliberate "closed" state distinctly from a budget simply expiring or being cancelled.
- **Indexes**: any new model introduced (Accounts, status/approval history, Transfers) would need its own tenant-scoped indexes mirroring the existing pattern already used by `CostCenter` (`@@index([organizationId])`) and `FinancialTransaction` (`@@index([organizationId, status, createdAt])`) — the specific shape is not enumerable without first designing the models, which is out of this review's scope.
- **Unique keys**: an Accounts model would need a tenant-scoped unique key analogous to `CostCenter`'s `@@unique([organizationId, code])`. If Budget Items are given a stable item code, a `@@unique([budgetId, itemCode])`-style constraint would be needed to prevent duplicate item codes within one budget.

## 5. Can Budget Continue?

Not uniformly. The picture is mixed, and the report is explicit about both sides rather than collapsing it into a single blanket answer:

**Genuinely implementable today, without any schema change:**
- **Payments and basic Transactions**: `FinancialTransaction` already has every field a payment/disbursement workflow needs — tenant scope, an optional link to the `Budget` and `CostCenter` it affects, an optional link to the originating `AidRequest`, a signed amount with direction, a lifecycle status, and unique per-organization idempotency. A commitment (reserved-but-not-yet-spent amount) can reasonably be represented as a `PENDING`-status transaction using the existing `FinancialStatus` enum.
- **Reports**: purely a read/aggregation operation over existing `Budget`, `BudgetLine`, and `FinancialTransaction` data — no new persistence is needed to build this.

**Not genuinely implementable today:**
- **Budget Accounts** — no model exists (Section 3.1).
- **Budget Items** as a coded, individually-addressable entity — `BudgetLine` lacks the fields (Section 2), confirming the prior `BUDGET ACCOUNTS & BUDGET ITEMS: BLOCKED BY SCHEMA CONSTRAINTS` conclusion independently.
- **Closing** — no status value or timestamp represents this distinctly from expiry/cancellation (Section 2).
- **Transfers** — no linkage mechanism exists (Section 3.3).
- **Reconciliation**, if it must be an auditable, dual-approved action (implied by its permission classification) rather than a pure report — no persisted record of the action exists (Section 3.2).

**Why not simply build the workable pieces now and defer the rest?** Because Payments/Transactions and Reports do not stand alone architecturally — they are the *read and write* surface around a `Budget`/`BudgetLine` structure that itself needs to change (for Accounts and Items) and around a status model that itself needs to change (for Closing and dual-approval auditability). Implementing Payments/Reports in isolation now, then reworking `BudgetLine`'s shape and `Budget`'s status semantics later for Accounts/Items/Closing, risks exactly the kind of fragmented, retrofitted module this review process exists to prevent — a module approved in pieces, each technically correct in isolation, but never coherent as a whole.

## 6. Recommended Next Step

Undertake a dedicated **Budget Schema Foundation Phase** before implementing any further Budget financial workflow. That phase should (without this review prescribing its outcome):

- Decide and design the chart-of-accounts model and its relation to `BudgetLine`/`FinancialTransaction`.
- Decide and design a Budget status/approval history model capable of genuinely satisfying `requiresDualApproval: true` for `approve_budgets`/`close_budgets`/`reconcile_budgets` — noting this may also be an opportunity to design a reusable, cross-module dual-approval mechanism, since no such mechanism currently exists anywhere in the codebase, not just for Budget.
- Decide and design a Transfer model or linkage mechanism.
- Decide whether `Budget.total`-vs-lines integrity should be enforced at the application layer, the database layer (a trigger or generated/check constraint), or both.
- Add the missing `@relation` declarations identified in Section 4, restoring referential-integrity consistency between models that currently treat structurally identical references (a cost-center reference, a reversal reference, a transaction reference) inconsistently.

Once that phase is designed, reviewed, and its migration applied, Payments/Transactions and Reports can be revisited as part of a coherent whole rather than built ahead of the structure they depend on.

---

`BUDGET REQUIRES SCHEMA FOUNDATION`
