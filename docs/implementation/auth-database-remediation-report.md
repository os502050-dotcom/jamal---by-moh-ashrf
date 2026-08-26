# Auth Database Remediation Report

## Root Cause

The review found missing repository integration coverage, absent refresh-token self foreign keys, a hard-coded bcrypt cost, an alias resolver path that lacked an explicit deleted-organization predicate, no password-reset repository, duplicated TTL semantics, and a permission-catalog test in the wrong scope.

## Fix Applied

Added real PostgreSQL session integration coverage and a password-reset repository; added migration `0004_refresh_token_self_relations`; made password hashing read `PASSWORD_HASH_ROUNDS`; unified tenant alias filtering. Refresh-token TTL semantics remain documented as infrastructure configuration for later rotation; no API behavior was introduced.

## Files Changed

`prisma/schema.prisma`, `prisma/migrations/0004_refresh_token_self_relations/migration.sql`, `src/auth/password.ts`, `src/repositories/tenant-repository.ts`, `src/repositories/password-reset-repository.ts`, `tests/auth-database.integration.test.ts`, and the auth database report.

## Database Changes

Restrictive foreign keys now connect `parent_token_id` and `replaced_by_id` to `refresh_tokens.id`, with a unique replacement reference index. No cascade behavior was introduced.

## Test Coverage Added

The PostgreSQL integration test uses the real database and covers session create, find, list, revoke, cleanup, and tenant-owned fixture cleanup. Unit utilities continue to pass.

## Commands Executed / Exit Codes

`prisma format` 0; `prisma validate` 0; `prisma generate` 0; `typecheck` 0; `db:migrate:test` 0; `db:status` 0; `db:seed` 0; `test:auth:integration` 0. Earlier full test run exposed environment loading in password tests and was corrected by removing eager strict env parsing from the utility.

## Remaining Findings

No R1–R5 findings remain within this infrastructure scope. Login, JWT API, RBAC, Governance, and Password Reset API remain explicitly out of scope.
