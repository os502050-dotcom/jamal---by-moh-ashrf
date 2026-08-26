# Documents Foundation — Independent Review

Independent verification of the Documents Module Inventory and Documents Foundation phases. All claims in both prior reports were checked directly against the code, not taken on trust. One conservative fix was applied and is documented in Section 14.

## 1. Executive Summary

The Documents Foundation is genuinely scaffold-only: no route is mounted, no repository/service method is implemented, and no Prisma schema change was made. Every substantive claim in `documents-module-inventory.md` and `documents-foundation-report.md` was independently verified against the actual code and found accurate — including the permission-catalog entries and the reserved error codes, both of which are point of frequent discrepancy in other modules' Foundation reports reviewed earlier in this program (e.g. Aid Requests, where claimed error codes did not exist in code). No such gap exists here.

One genuine Schemas-level validation gap was found and fixed under this task's explicit conservative-fix authorization: `documentMetadataSchema.mimeType` accepted any non-empty string up to 120 characters, including values with no MIME-type shape at all (e.g. `"not-a-mime-type"`, or injected markup). A `type/subtype` format constraint was added, covered by a new test.

Two architectural deviations from the pattern established by every other module's Foundation phase (Users, Beneficiaries, Aid Requests) were found and are documented as findings, not fixed, because they fall outside this task's allowed-fix categories (Contracts, DTOs, Schemas, Repository Interfaces, Error Contracts, Permission bindings, Security Foundation — Routes and Controller shape are not on that list) and neither is a live vulnerability:

- `routes.ts` instantiates a live Express `Router()` instead of the inert array placeholder (`export const routes = [] as const`) used by every sibling module.
- `controller.ts` is a bare `RequestHandler` type alias instead of an empty interface.

All required validation commands pass. The full regression suite shows no new failures beyond the two already-documented, pre-existing, Docker/PostgreSQL-environmental failure categories.

**Verdict: the module is valid to proceed to the remaining workflows.**

## 2. Architecture Review

Layering is clean and consistent with every other reviewed module:

- `controller.ts` — no implementation exists yet (see Section 8 for detail); nothing to violate the "no business logic in controller" rule at this stage.
- `service.ts` — interface only (`getScopedDocument`), no Prisma import, no business logic.
- `repository.ts` — interface only (`findById`), imports only `DocumentRecord` from `types.ts`. No Prisma Client import exists yet, so there is no risk of the repository leaking a raw Prisma model at this phase.
- `types.ts` — pure type/DTO declarations, zero imports, zero logic. Correctly sits as a leaf.

**Circular dependency check** (explicitly required by this task): traced every `import` statement across `server-v2/src/modules/documents/*.ts`.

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

The internal dependency graph is a two-edge DAG (`repository.ts → types.ts`, `service.ts → types.ts`) with no cycle. **No circular dependency found.**

**Responsibility boundaries**: consistent. `service.ts`'s `getScopedDocument` returns `DocumentSummaryDto`, not `DocumentRecord` — the interface signature correctly anticipates that safe DTO-mapping is the service's job, not the repository's, matching the layering convention already established in Users/Beneficiaries/Aid Requests.

**Finding (non-blocking, documented not fixed — outside allowed-fix scope)**: `routes.ts` uses a live `Router()` instance rather than the inert array placeholder pattern (`export const routes = [] as const`) used by Users, Beneficiaries, and Aid Requests at the equivalent Foundation stage. This is a materially different kind of artifact — a `Router()` is a stateful, directly-mountable Express primitive, not an inert data value. It is currently **confirmed unmounted** (see Section 9), so this is not a live vulnerability, but it is a genuine consistency deviation worth correcting in a later phase for uniformity, since a future contributor could mistake it for the same "safe, inert" placeholder used everywhere else and add routes to it without realizing the file is already mountable.

## 3. Contracts Review

`DocumentIdentifier`, `DocumentRecord`, `DocumentSummaryDto` (in `types.ts`) were checked field-by-field against the Prisma `Document` model.

| Field | Prisma type | `DocumentRecord` type | Match |
|---|---|---|---|
| id | `String @id @db.Uuid` | `string` | ✓ |
| organizationId | `String @db.Uuid` | `string` | ✓ |
| ownerId | `String? @db.Uuid` | `string \| null` | ✓ |
| storageKey | `String @db.VarChar(500)` | `string` | ✓ |
| mimeType | `String @db.VarChar(120)` | `string` | ✓ |
| sizeBytes | `BigInt` | `bigint` | ✓ |
| checksum | `String? @db.VarChar(128)` | `string \| null` | ✓ |
| deletedAt | `DateTime?` | `Date \| null` | ✓ |
| createdAt | `DateTime @default(now())` | `Date` | ✓ |

Field-for-field match, no invented field, no missing field, no future-workflow field (version, metadata, status, classification) introduced ahead of schema support.

**Return types**: `DocumentsRepository.findById` → `Promise<DocumentRecord | null>`; `DocumentsService.getScopedDocument` → `Promise<DocumentSummaryDto | null>`. Consistent nullable/Promise shape across layers, with the service correctly narrowing to the safe DTO.

**Unused field found (documented, not fixed)**: `DocumentIdentifier = { organizationId: string; documentId: string }` is declared in `types.ts` but neither `repository.ts` nor `service.ts` actually uses it — both take `organizationId` and `documentId` as separate plain parameters instead of a single `DocumentIdentifier` object. This is dead code, but harmless (no runtime effect, no security implication) and removing an unused type declaration is not clearly within the allowed-fix categories for this task, so it is reported rather than changed.

**No DTO conflict** found between `DocumentRecord` and `DocumentSummaryDto` — the latter is a strict `Pick<>` of the former, not an independently-drifting shape.

## 4. DTO Review

`DocumentSummaryDto = Pick<DocumentRecord, 'id' | 'organizationId' | 'ownerId' | 'mimeType' | 'sizeBytes' | 'checksum' | 'createdAt'>`.

- Excludes `storageKey` — correct. Leaking the raw object-storage key would let a client bypass signed-URL issuance and potentially address the object directly if the storage backend is ever misconfigured for public access.
- Excludes `deletedAt` — correct. Internal soft-delete bookkeeping has no reason to be client-visible.
- No Prisma model is re-exported anywhere; `DocumentSummaryDto` is an explicit field-pick, not a passthrough of a Prisma-generated type.
- `checksum` is retained in the summary DTO — not a leak (a hash reveals nothing about file content) and plausibly useful for future duplicate-detection/integrity UI, so no change needed.

## 5. Schemas Review

`documentIdSchema` — `z.object({ id: z.string().uuid() }).strict()`. Strict, rejects unknown fields, correctly validates UUID shape.

`documentMetadataSchema` (before fix) — `filename` (trim, 1–255), `mimeType` (trim, 1–120, **no format constraint**), `sizeBytes` (coerced positive int, max 50,000,000), `checksum` (optional, trim, 1–128). `.strict()` on the object.

**Validation gap found and fixed** (Schemas — allowed category): `mimeType` was bounded only by length, not by shape. Any non-empty string ≤120 characters passed, including non-MIME values or injected markup (`"not-a-mime-type"`, `"<script>alert(1)</script>"`). A `type/subtype` format regex was added:

```ts
const MIME_TYPE_PATTERN = /^[a-zA-Z0-9][\w.+-]*\/[a-zA-Z0-9][\w.+-]*$/;
```

This enforces MIME-type *shape* only — it does not impose a business-specific allowlist of acceptable document types (e.g. "PDF and images only"), since that is a product decision correctly deferred to the Upload phase, not something Foundation should unilaterally invent. See Section 14 for the full diff and test.

**Considered, not fixed**: `filename` has no control-character/CRLF filtering beyond trim+length. This is a real forward-looking concern (an unsanitized filename could enable header injection if ever placed unescaped into a `Content-Disposition` header during a future Download workflow), but no other module in this codebase applies control-character filtering to free-text fields at the schema level (Beneficiaries' `name`/`reason` fields follow the same trim+length-only pattern), so adding it here alone would be an unprecedented, out-of-convention tightening rather than a like-for-like gap fix. Flagged for the Upload/Download phase, not fixed now, to stay consistent with the codebase's established validation depth and this task's conservative-fix intent.

**Mass assignment**: both schemas are `.strict()`; the existing and new tests directly assert that an unexpected extra field throws. Confirmed working, not just declared.

**sizeBytes**: correctly rejects zero and negative values (`.positive()`), and enforces a 50MB ceiling. Reasonable bound, no defect.

## 6. Repository Review

`DocumentsRepository` declares exactly one method: `findById(organizationId: string, documentId: string): Promise<DocumentRecord | null>`.

- **Tenant-first**: `organizationId` is the first parameter. ✓
- **No id-only lookup path exists** — the only declared method requires both `organizationId` and `documentId`. ✓
- **Signature consistency**: only one method exists, so there is no internal inconsistency to check against; it is consistent with the tenant-first convention used by `findById`-equivalents in Users, Beneficiaries, and Aid Requests.

This interface is noticeably thinner than the Foundation-phase repository interfaces of Users/Beneficiaries/Aid Requests, which each pre-declared several future CRUD/lifecycle method signatures at Foundation time. Given this task's explicit and unusually long prohibition list (no Upload/Download/List/Search/Delete/Archive/Restore/etc.), a minimal single-method interface is the more conservative and arguably more correct choice — it does not pre-commit to method shapes for workflows that are explicitly out of scope this phase. Not a defect.

## 7. Security Review

- **RBAC**: `DOCUMENT_PERMISSION_MAP` binds seven logical actions (`view`, `upload`, `update`, `delete`, `archive`, `restore`, `sensitive`) to seven permission-catalog keys. All seven keys were independently confirmed to exist in `permissionCatalog` (Section 8).
- **Multi-tenant isolation**: `DOCUMENT_TENANT_RULES = { organizationIdRequired: true, ownerScoped: true, storageKeyTenantScoped: true }`. These are declared-intent constants only — nothing in the module enforces them yet, since no repository/service implementation exists. This is appropriate for a Foundation phase and matches the pattern used elsewhere (constants declared ahead of enforcement).
- **Ownership model caveat**: `ownerScoped: true` is aspirational. The Prisma `Document.ownerId` field is a bare nullable scalar with **no declared relation to `User`** (confirmed directly against `schema.prisma`), so ownership cannot be enforced at the database level today. Both prior reports disclose this honestly; it is not a hidden gap. Because a Prisma schema change is explicitly prohibited in this task, no fix is possible here — this is correctly flagged as a constraint the future ownership-enforcing workflow implementation must handle at the application layer (verify the referenced user exists and belongs to the same organization before trusting `ownerId`).
- **Error handling**: `DOCUMENT_ACCESS_DENIED` is distinct from the generic `AUTHORIZATION_DENIED` produced by the shared `requireEffectivePermission` middleware — the former is reserved for an ownership/tenant-scope denial on a specific record, the latter for an RBAC-catalog denial. This is a legitimate, non-duplicative distinction consistent with how ownership-vs-RBAC errors are separated in other modules.

## 8. Permission Review

All seven values referenced by `DOCUMENT_PERMISSION_MAP` were checked directly against the live `permissionCatalog` object (not the report's description of it):

| Map key | Catalog key | Exists | Category | Sensitivity | Dual approval |
|---|---|---|---|---|---|
| view | `view_documents` | ✓ | documents | normal | false |
| upload | `create_documents` | ✓ | documents | high | false |
| update | `update_documents` | ✓ | documents | normal | false |
| delete | `delete_documents` | ✓ | documents | high | true |
| archive | `archive_documents` | ✓ | documents | high | true |
| restore | `restore_documents` | ✓ | documents | high | true |
| sensitive | `view_sensitive_documents` | ✓ | documents | critical | true |

All seven keys exist, all are `tenantScoped: true`, and dual-approval is required for every high-risk mutation, consistent with the existing catalog convention. **No claimed-but-missing permission key found** — unlike the Aid Requests Foundation review, which found reserved error identifiers absent from code, this module's permission-catalog claim is fully accurate.

Note (observation, not a defect): `create_documents` is `sensitivity: 'high'`, stricter than the analogous `create_beneficiaries`/`create_aid_requests` (`sensitivity: 'normal'`). This is a reasonable deliberate choice — uploading a document is inherently higher-risk than creating a structured record — not an inconsistency.

## 9. Storage Foundation Review

Design-only review, as instructed — no Upload was implemented or attempted.

`src/storage/storage.ts` — `ObjectStorage` interface:

```ts
interface ObjectStorage {
  put(key: string, content: Buffer, contentType: string): Promise<void>;
  signedUrl(key: string): Promise<string>;
  remove(key: string): Promise<void>;
}
```

Confirmed genuinely provider-agnostic: no reference to Firebase, S3, local filesystem, or any concrete backend anywhere in the signature. Satisfies the task's explicit requirement that the storage abstraction not couple the module to a specific provider.

Confirmed via direct grep across `server-v2/src/modules/documents/*.ts` that **no file imports or references `ObjectStorage`** — the interface exists and is provider-agnostic, but is genuinely not wired into the Documents module yet, matching the Foundation report's own disclosure ("reviewed but not wired to a provider").

## 10. Error Contracts Review

`DOCUMENT_ERROR_CODES` in `errors.ts`:

```ts
{ DOCUMENT_NOT_FOUND, DOCUMENT_ACCESS_DENIED, DOCUMENT_VALIDATION_FAILED, DOCUMENT_STORAGE_ERROR }
```

All four codes claimed by the Foundation report ("not found, access denied, validation failure, storage failure") were confirmed to genuinely exist in code, self-consistent (constant key equals string value), and typed via `DocumentErrorCode = typeof DOCUMENT_ERROR_CODES[keyof typeof DOCUMENT_ERROR_CODES]`.

**No duplication** with any error code from previously reviewed modules — checked against Users (`AUTH_USER_NOT_FOUND`), Beneficiaries (`BENEFICIARY_NOT_FOUND`), and Aid Requests (`REQUEST_NOT_FOUND`) error sets; all four `DOCUMENT_*` codes are uniquely prefixed with no string collision.

**No report-vs-code gap found.** This is a contrast to the Aid Requests Foundation review, where the report claimed seven reserved error identifiers that did not exist anywhere in code — that failure mode does not recur here.

## 11. Tests Review

`tests/documents-foundation.test.ts` — originally 3 tests, now 4 after the conservative fix:

1. `uses strict metadata validation and rejects unknown fields` — genuine behavioral assertion (parse throws on extra field; parse succeeds and matches expected shape on valid input).
2. `validates UUID identifiers` — genuine assertion (invalid UUID throws).
3. `defines tenant-scoped document permissions and errors` — genuine value assertions against `DOCUMENT_PERMISSION_MAP`, `DOCUMENT_TENANT_RULES`, `DOCUMENT_ERROR_CODES` (not existence-only checks).
4. **New**: `rejects mimeType values that are not shaped like a MIME type` — asserts a non-MIME string and an injected-markup string both throw, and a valid `application/pdf` value still parses correctly (regression guard against over-tightening).

None of the four tests are vacuous (no bare `toBeDefined()`/existence-only checks) — each exercises real schema/constant behavior. All 4 pass (verified live, Section 12).

## 12. Commands Executed

| Command | Result |
|---|---|
| `npm run prisma:validate` | Pass — schema valid |
| `npm run prisma:generate` | Pass — client generated (v6.19.3) |
| `npm run typecheck` (`tsc --noEmit -p tsconfig.json`) | Pass — no errors |
| `npm run lint` (`tsc --noEmit -p tsconfig.json`) | Pass — no errors |
| `npx vitest run tests/documents-foundation.test.ts` | Pass — 4/4 tests |
| `npm run build` (`tsc -p tsconfig.json`) | Pass — no errors |
| `npx vitest run` (full suite) | 235 passed / 2 failed / 1 skipped / 238 total across 70 files |

## 13. Validation Results

All required foundation commands pass cleanly. The full-suite run shows 5 failed test files (`account-lockout.test.ts`, `auth-me.test.ts`, `login-endpoint.test.ts`, `jwt-config.test.ts` fail to collect; `auth-module.test.ts` has 2 failing assertions), which is **exactly** the previously-established, already-documented baseline failure set:

- `auth-module.test.ts`'s 2 assertion failures (expects 401/501, receives 500) are the manifestation of the known Docker Desktop/PostgreSQL unavailability in this environment (`localhost:5433` unreachable) — the handler under test falls through to a 500 when Prisma cannot connect, rather than reaching its expected 401/501 contract path.
- `account-lockout.test.ts`, `auth-me.test.ts`, `login-endpoint.test.ts`, `jwt-config.test.ts` fail to collect with a `ZodError` (`JWT_ISSUER`/`JWT_AUDIENCE` required) at `env.ts` import time — the already-documented test-bootstrap fragility inherited from an earlier JWT-layer remediation.

Totals grew from the last recorded baseline (205 passed / 2 failed / 1 skipped / 208 total, 61 files) to 235 passed / 2 failed / 1 skipped / 238 total, 70 files — the +30 tests / +9 files are fully explained by other modules' progress since the last full-suite run plus the Documents module's own test file (4 tests, 1 file). **No new regression was introduced by this review or its fix.**

## 14. Conservative Fixes

Exactly one fix was applied, within the allowed "Schemas" category.

**File**: `server-v2/src/modules/documents/schemas.ts`

**Before**:
```ts
mimeType: z.string().trim().min(1).max(120)
```

**After**:
```ts
const MIME_TYPE_PATTERN = /^[a-zA-Z0-9][\w.+-]*\/[a-zA-Z0-9][\w.+-]*$/;
...
mimeType: z.string().trim().min(1).max(120).regex(MIME_TYPE_PATTERN)
```

**Why**: `documentMetadataSchema.mimeType` accepted any non-empty, length-bounded string, including values with no MIME-type shape at all. This is a genuine "Schemas / Validation gap" per this task's explicit review checklist, distinct from a business-policy MIME allowlist decision (which types are acceptable is correctly left for the Upload phase — this fix only enforces `type/subtype` *shape*, not a specific allowlist).

**Test coverage**: `server-v2/tests/documents-foundation.test.ts` — new test `rejects mimeType values that are not shaped like a MIME type`, asserting both a non-MIME string and an injected-markup string are rejected, and a valid MIME value (`application/pdf`) still parses correctly.

**Verification**: `npx vitest run tests/documents-foundation.test.ts` → 4/4 pass. Full command chain (Section 12) re-run after the fix, all pass. Full suite (Section 13) shows no new regression.

No other fix was applied. The two architectural deviations noted in Sections 2 and 8 (`routes.ts`'s live `Router()`, `controller.ts`'s bare type alias) and the dead `DocumentIdentifier` type (Section 3) were deliberately left unfixed because they fall outside this task's explicit allowed-fix categories (Contracts, DTOs, Schemas, Repository Interfaces, Error Contracts, Permission bindings, Security Foundation) and none is a live vulnerability or a workflow implementation.

## 15. Remaining Workflows

Unchanged from the Foundation report — still fully unimplemented, as required: Upload, Download, Details, List, Search, Metadata Update, Delete, Archive, Restore, Attachment Linking, Versioning, Duplicate Detection, storage-provider wiring, HTTP mounting, and Frontend integration.

Recommended for a future phase (not blocking, not in scope for this review): align `routes.ts` to the inert array-placeholder pattern used by every sibling module for consistency, and decide whether `controller.ts` should adopt a named-interface shape once controller methods are actually planned.

---

`DOCUMENTS FOUNDATION: APPROVED`
