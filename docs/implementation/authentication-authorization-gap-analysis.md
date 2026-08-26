# Authentication, Authorization & Governance Gap Analysis

## Existing implementation

`server-v2` contains JWT helpers, an authentication middleware, rate-limit scaffolding, Prisma models for users, roles, permissions, refresh tokens, overrides, authorization requests, and audit records. The auth, users, and governance module files currently expose foundation structure but not complete production workflows.

## Missing database fields/models

The current User model has password hash and account status, while RefreshToken stores a hash and revocation timestamps. Password reset token persistence, failed-login lockout metadata, token-family reuse metadata, and password-change timestamps are not yet represented. These require a bounded corrective migration before full password reset and reuse-family behavior can be production-complete.

## Missing modules

Missing or incomplete services include login/logout/rotation, effective permission calculation, governance approval transactions, session management, password reset, and security audit event orchestration. Existing route/controller files are not sufficient to claim these workflows complete.

## Required migrations

Add only the authentication fields required by implementation: password-change and lockout metadata, refresh-token family/replacement metadata if needed, and a one-time password-reset token table. Do not alter business tables.

## Required endpoints

Auth login, refresh, logout, logout-all, me, password reset request/confirm, change password, session list/revoke; users administration endpoints; governance authorization-request create/list/read/approve/reject/cancel.

## Required tests

Unit tests for password policy/hash, JWT claims and algorithm/type checks, effective permissions, middleware outcomes, and request validation. PostgreSQL integration/security tests for tenant resolution, rotation/reuse, sessions, governance dual approval, audit records, and cross-tenant denial.

## Blocking items

The scope is broad and the current modules are foundation stubs. Full completion requires implementing the bounded auth migration and workflows before a passing decision can be made. No production database or Firebase changes are permitted.

## Execution order

1. Add and validate bounded auth persistence migration.
2. Implement password policy/hash and JWT contracts.
3. Implement repositories and auth/session services.
4. Implement permission evaluation and middleware.
5. Implement governance approval transaction and audit events.
6. Wire routes and rate policies.
7. Run unit, static, PostgreSQL integration, and security tests.
8. Publish implementation and test reports.
