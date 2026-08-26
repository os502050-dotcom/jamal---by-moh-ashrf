# Database Seed Environment Fix

## Executive Summary

The development seed command was incorrectly routed through the test-environment wrapper. That wrapper is intentionally designed to replace `DATABASE_URL` with an isolated `DATABASE_TEST_URL` for database-backed tests, but applying it to the general `db:seed` command made development seeding depend on the legacy test PostgreSQL instance at `localhost:5433`.

Development and test seeding are now separate. `npm run db:seed` loads the active `.env` and targets the development `DATABASE_URL`; `npm run db:seed:test` explicitly uses the isolated test environment. Automated database validation was updated to call the test-specific command.

## Root Cause

The previous package script was:

```text
db:seed -> with-test-env.mjs -> DATABASE_URL = DATABASE_TEST_URL -> seed.ts
```

`with-test-env.mjs` exists to opt database-backed test processes into `RUN_DATABASE_INTEGRATION=true` and to prevent them from using the development database. Its use by `db:test` and auth integration tests is intentional. Its use by the unqualified development `db:seed` command was not: it prevented that command from honoring the active development `DATABASE_URL`.

The local test configuration also belonged to the former PostgreSQL environment: it referenced port 5433 and a database user unavailable in the new installation. The operational PostgreSQL server is on port 5432.

## Implementation

### Development seed

- `db:seed` now runs `tsx prisma/seed/seed.ts` directly.
- The seed entry point imports `dotenv/config`, so a normal invocation loads the active `.env`.
- Existing environment variables still take precedence, preserving deployment and automation behavior.
- The seed remains idempotent because it continues to upsert the reference roles.

### Test seed

- Added `db:seed:test`, which deliberately runs the same seed through `with-test-env.mjs`.
- `run-database-live-validation.ps1` now uses `db:seed:test` for both its first and idempotency seed passes.

### Test database resolution

- Added `scripts/test-database-url.mjs` as the shared resolver used by `with-test-env.mjs` and `migrate-test.mjs`.
- An externally supplied `DATABASE_TEST_URL` remains authoritative for CI.
- For local development, the resolver reuses the active local PostgreSQL connection authority and credentials while retaining the explicitly configured test database name.
- The resolver rejects production-like URLs, requires a database name containing `test`, and rejects the development database name.
- The local test database is `jamal_alkhair_test` on port 5432; the development database remains `jamal_alkhair` on port 5432. They are separate PostgreSQL databases.

## Files Changed

- `server-v2/package.json`
- `server-v2/prisma/seed/seed.ts`
- `server-v2/scripts/test-database-url.mjs`
- `server-v2/scripts/with-test-env.mjs`
- `server-v2/scripts/migrate-test.mjs`
- `server-v2/scripts/run-database-live-validation.ps1`

## Test Isolation

Test isolation remains intact:

- Development seed target: `jamal_alkhair`.
- Test seed/test target: `jamal_alkhair_test`.
- The wrapper continues setting `RUN_DATABASE_INTEGRATION=true` only for test commands.
- Local credentials are reused without copying secrets into test scripts or reports.
- CI can continue injecting a fully independent `DATABASE_TEST_URL`.

The missing local `jamal_alkhair_test` database was created, and the complete 15-migration history was applied successfully before test seeding.

## Verification

| Command / check | Result | Evidence |
| --- | --- | --- |
| `npm run db:seed` | PASSED | Seed completed against `jamal_alkhair` on port 5432. |
| Development seed data check | PASSED | All 8 reference roles exist in `jamal_alkhair`. |
| `npm run db:migrate:test` | PASSED | All 15 migrations applied to `jamal_alkhair_test` on port 5432. |
| `npm run db:seed:test` | PASSED | Test-only seed completed through the isolated wrapper. |
| `npm run db:test` | PASSED | 1 file and 4 tests passed. |
| CI-style explicit test environment simulation | PASSED | `db:test` passed when both process URLs intentionally pointed to the isolated test database. |
| `npm run db:migrate:dev -- --skip-generate` | PASSED | Development database already in sync; no pending schema change. |
| `npx prisma migrate deploy --schema prisma/schema.prisma` | PASSED | 15 migrations found; none pending. |

## Safety Review

- No migration was changed or deleted.
- No development data was reset.
- No production URL or credential was introduced.
- No test command was redirected to the development database.
- No automated test script lost its test-environment wrapper.

## Final Decision

Development seeding now honors the active development `DATABASE_URL`, test seeding is explicit, the isolated test database is operational, and all requested database checks pass.

`DB SEED ENVIRONMENT: COMPLETED`
