# Beneficiaries Module Inventory

## 1. Executive Summary

The `server-v2/src/modules/beneficiaries` directory is a pure scaffold. It has placeholder controller, service, repository, schemas, types, index, and an empty routes array. No Beneficiaries workflow is implemented or reachable through the new backend.

## 2. Files Reviewed

Reviewed all seven module files, `server-v2/src/routes/index.ts`, `server-v2/src/server.ts`, `prisma/schema.prisma`, relevant aid-request relations, permissions middleware/catalog, tests, architecture/database documents, and legacy Firebase references.

## 3. Router and HTTP Reachability

`routes.ts` is exactly `export const routes = [] as const`; the module is not mounted in `src/routes/index.ts` or `server.ts`. There is therefore no Beneficiaries HTTP base path in `server-v2`.

## 4. Current Architecture

Only horizontal placeholder files exist. No controller-to-service-to-repository call chain, validation, middleware, database adapter, audit hook, attachment integration, or duplicate service exists.

## 5. Data Model Inventory

Prisma `Beneficiary` contains: `id`, `organizationId`, `nationalId`, `name`, `status`, `profile` JSON, `createdAt`, `updatedAt`, and nullable `deletedAt`. It has a required organization relation with `Restrict` delete behavior, a one-to-many `AidRequest` relation, a unique `(organizationId,nationalId)` constraint, and an organization/status index.

Required/non-null: organizationId, nationalId, name, status, profile, timestamps. Optional: deletedAt. `nationalId` is sensitive; profile JSON may contain sensitive data and requires field-level policy. The Prisma model has no branchId, username, phone, birthDate, household, income, archive field, document relation, or scoring columns. Legacy Firebase blueprint/UI describes additional fields that are not represented in server-v2.

## 6. Workflow Matrix

| Workflow | Current Status | Files Involved | Security Risk | Dependencies | Recommended Next Action |
|---|---|---|---|---|---|
| CREATE | Missing | module placeholders, Prisma Beneficiary | High | tenant/auth/permission contract | Define schema and create workflow |
| DETAILS | Missing | module placeholders | High | tenant-scoped read | Implement after Create |
| UPDATE | Missing | module placeholders | High | Details, validation | Implement field allowlist |
| DELETE | Missing | module placeholders | High | AidRequest Restrict FK | Design archive/disable policy |
| LIST | Missing | module placeholders | High | tenant predicates, pagination | Implement after Details |
| STATUS | Missing | module placeholders | High | status enum, audit | Define transition policy |
| SEARCH | Missing | module placeholders | High | List, indexes | Add bounded search |
| DUPLICATE CHECK | Missing | none | High | normalized nationalId and policy | Separate workflow after CRUD |
| FAMILY/HOUSEHOLD | Missing | none | High | data model absent | Requires design/schema decision |
| ATTACHMENTS/DOCUMENTS | Missing | none | High | Documents module absent | Separate integration workflow |
| ELIGIBILITY/SCORING | Missing | EligibilityCriterion model only | Critical | SeasonalProject/criteria | Separate domain workflow |
| ARCHIVE/RESTORE | Missing | deletedAt only | High | deletion policy | Define explicit archive semantics |
| MERGE DUPLICATES | Missing | none | Critical | duplicate and audit workflows | Defer until duplicate model exists |
| AID REQUEST RELATIONS | Schema relation only | Prisma Beneficiary/AidRequest | High | Aid Requests module | Preserve Restrict and tenant checks |
| BUDGET RELATIONS | Missing | none | Medium | Budgets module | No direct relation exists |
| AUDIT HISTORY | Missing | no module hook | High | Audit sink | Add with CRUD workflows |
| IMPORT/EXPORT | Missing | none | High | validation, rate limits | Defer until CRUD is stable |

## 7. Multi-Tenant Isolation Review

No Beneficiary query exists, so no operation is currently safe or unsafe at runtime: all are **Not Implemented**. The Prisma foreign key provides organization ownership, but application predicates and branch scope are absent because no repository exists. Frontend/Firestore organization paths must not be treated as server enforcement.

## 8. Authorization and RBAC Review

No Beneficiaries permission is present in the current catalog; no route or service checks authorization. Legacy Firestore rules reference `view_beneficiaries`, `edit_beneficiaries`, and `delete_beneficiaries`, but those are not server-v2 permissions and are not migrated. No role can currently reach a server-v2 Beneficiary endpoint.

## 9. Validation Review

No schemas or validators exist. Consequently there is no national-ID, phone, length, date, income, family-size, enum, normalization, or strict-unknown-field validation. Create/update/search consistency cannot be assessed beyond being absent.

## 10. Duplicate Detection Review

No duplicate implementation exists. The database unique `(organizationId,nationalId)` is a hard uniqueness constraint, not a duplicate-review workflow; phone/name/fuzzy/household detection is absent. False-positive/false-negative policy is therefore undefined.

## 11. Relationships with Other Modules

Only `Beneficiary -> AidRequest` exists in Prisma, with restricted deletion. No Documents, Attachments, Budgets, Seasonal Projects, Board Decisions, Notifications, or audit-history relation is present. Aid requests can block deletion once implemented; other relationships would currently become separate integration work.

## 12. Delete and Archive Review

No delete/archive/restore code exists. `deletedAt` permits a future soft-delete strategy, while `AidRequest` uses `Restrict`, reducing orphan risk. No current behavior prevents or performs deletion.

## 13. Audit Review

No Beneficiary operation invokes the existing audit interface. Actor, target, organization, before/after values, and sensitive-field redaction are all unimplemented. The project has an audit interface but no concrete Beneficiary sink wiring.

## 14. Test Inventory

There are no Beneficiaries-specific test files. Existing database schema tests only assert that the Prisma model exists; they do not test HTTP, repository predicates, RBAC, validation, duplicate detection, deletion, or tenant isolation.

## 15. Legacy Firebase Dependencies

Legacy frontend and Firebase documentation/rules reference organization-scoped `beneficiaries` collections, national-ID checks, Storage attachments, OCR, and beneficiary UI components. These remain outside `server-v2` and must be preserved during strangler migration; no active Beneficiary Firebase import was found in the server-v2 scaffold.

## 16. Bugs or Risks Found

Primary risks are complete absence of runtime workflows, missing server permissions, sensitive `profile` JSON without a DTO policy, absent branch/family/document model, and deletion/duplicate semantics not defined. Legacy and Prisma models are materially divergent.

## 17. Blockers

Before implementation: approve the server-v2 Beneficiary data contract versus legacy fields; define permissions; decide branch scoping; define profile sensitivity; specify archive/delete behavior; and define duplicate and eligibility policies. No schema or migration was changed.

## 18. Recommended Workflow Order

1. Contract and permission decision (no endpoint).
2. Beneficiaries Create.
3. Beneficiary Details.
4. Beneficiaries Update.
5. Beneficiaries List/Search.
6. Status and archive/restore.
7. Duplicate Check.
8. Family/household (after data-model decision).
9. Documents/attachments integration.
10. Eligibility/scoring.
11. Aid-request integration.
12. Audit and full test suite.
13. Import/export and final review.

## 19. Estimated Complexity per Workflow

Create/Details: medium; Update/List/Search/Status: medium; Delete/Archive: medium-high due Restrict relations; Duplicate/Merge: high; Household/Attachments/Eligibility: high; Aid/Budget integrations: high; Import/Export: high.

## 20. Final Readiness Assessment

TypeScript, lint, and build all exited 0 because the module is non-executable scaffolding. The Beneficiaries module is **not ready for production implementation**; the blockers and sequence above must be resolved first. No code, schema, migration, or frontend was modified.

BENEFICIARIES MODULE INVENTORY: PASSED
