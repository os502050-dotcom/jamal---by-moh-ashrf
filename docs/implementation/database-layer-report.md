# Database Layer Report

## Executive Summary

Implemented the Prisma/PostgreSQL data layer for the approved Foundation design. The schema uses UUIDs, snake_case mappings, tenant FKs, Decimal finance fields, governance/security/idempotency entities, soft-delete fields on business records, and restrictive referential actions. Firebase and the legacy system were not changed.

## Models Created

Organization, OrganizationAlias, OperatingYear, CostCenter, User, Role, Permission, UserRole, RolePermission, UserPermissionOverride, RefreshToken, Beneficiary, EligibilityCriterion, SeasonalProject, AidRequest, AidRequestStatusHistory, WorkflowTask, WorkflowHistory, Budget, BudgetLine, FinancialTransaction, FinancialIdempotency, WorkflowIdempotency, AuthorizationChangeRequest, GovernanceAuditLog, AuditLog, FinancialAuditLog, Counter, Document, Notification, Meeting, BoardMember, BoardDecision, EmailTemplate.

## Entity Traceability

| Documented entity | Prisma model | PostgreSQL table | Legacy source | Tenant scoped | Soft delete | Audit required |
|---|---|---|---|---|---|---|
| Organization | Organization | organizations | organizations | No | Yes | Yes |
| User | User | users | users | Yes | Yes | Yes |
| Beneficiary | Beneficiary | beneficiaries | beneficiaries | Yes | Yes | Yes |
| Aid request | AidRequest | aid_requests | aid_requests | Yes | Yes | Yes |
| Budget / line | Budget / BudgetLine | budgets / budget_lines | budgets | Yes | No | Yes |
| Financial transaction | FinancialTransaction | financial_transactions | transactions | Yes | No | Yes |
| Authorization change | AuthorizationChangeRequest | authorization_change_requests | governance | Yes | No | Yes |
| Document | Document | documents | documents | Yes | Yes | Yes |
| Notification | Notification | notifications | notifications | Yes | No | Yes |
| Meeting / board decision | Meeting / BoardDecision | meetings / board_decisions | board | Yes | No | Yes |
| Audit records | AuditLog / FinancialAuditLog / GovernanceAuditLog | audit_logs / financial_audit_logs / governance_audit_logs | audit collections | Yes | No | N/A (system record) |

## Tenant Strategy

Organization-scoped models carry `organization_id` with FK/indexes and composite uniqueness. OrganizationAlias provides globally unique legacy aliases. Global reference tables (roles/permissions/operating years) are global by design; user assignments and all operational records remain tenant-scoped.

## Security and Governance Models

Role/permission M:N bridges, per-user grant/revoke overrides, refresh-token hashes, authorization change requests, self-approval check, governance/audit logs, and restrictive deletes are represented. Permission calculation and approval workflow remain outside this phase.

## Financial Integrity

FinancialTransaction, Budget, BudgetLine, CostCenter, and FinancialAuditLog use Decimal(18,2), currency, explicit status/direction, reversal reference, non-negative SQL checks, and no cascading delete. Posted records are retained.

## Idempotency

FinancialIdempotency and WorkflowIdempotency separate domains, hash requests, store safe response references, enforce scoped unique keys, and index expiration. Raw response secrets are not stored.

## Constraints and Indexes

The generated migration includes tenant uniques, partial pending authorization uniqueness, self-approval and non-negative checks, FK restrictions, workflow/notification/finance/audit indexes, and expiration indexes. See `docs/database/constraints-and-indexes.md`.

## Migration

`prisma/migrations/0001_initial_schema/migration.sql` is generated and reviewable. It has not been applied to production or any real database. Test deployment is guarded by `DATABASE_TEST_URL` and rejects production-like URLs.

## Seed

`prisma/seed/seed.ts` is idempotent and reference-only: eight role codes, no users, credentials, beneficiaries, financial data, or real organization IDs.

## Tests and Command Results

Schema/static database tests cover model presence, critical SQL constraints, Decimal/UUID policy, and no credentials. `prisma:format`, `prisma:validate`, `prisma:generate`, typecheck, lint, unit tests, database static tests, schema drift check, and build were executed. The build emitted EPERM while replacing generated files in the locked workspace; this is an environment file-lock issue, not a TypeScript error. A live migration/constraint test requires an explicit isolated PostgreSQL test URL and was not run without one.

## Open Risks

No PostgreSQL test service is configured in this environment; live migration/seed/constraint execution remains a gated follow-up. Nodemailer’s previously documented high advisory remains unrelated to this data layer.

## Live Migration Attempt

The execution wrapper was corrected to load `.env.test`, map `DATABASE_TEST_URL` to Prisma's `DATABASE_URL`, use Windows-compatible process spawning, and forward stdout/stderr. The existing `0001_initial_schema` is applied with no pending migrations. Seed completed twice, `db:test` passed 4 tests, and typecheck, lint, and build passed (build required elevated filesystem access due a workspace EPERM lock).

## Final Decision

DATABASE LAYER: PASSED

## P1 Remediation Closure

Corrective migration `0002_p1_integrity_corrections` is applied. It adds restrictive organization foreign keys and the active permission-override partial unique index. Database scripts share `.env.test` loading; status, seed twice, and database tests completed successfully with no pending migrations.

## Acceptance Criteria

Schema, migration artifact, reference seed, tenant/security/finance/idempotency models, safety guards, and documentation are present; no API/Frontend/Firebase migration was started.
