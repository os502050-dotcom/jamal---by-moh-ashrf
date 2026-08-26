# Migration Execution Debug Report

## Root Cause

The script did invoke `prisma migrate deploy`, but it read only `process.env.DATABASE_TEST_URL`. It did not load the repository's `.env.test`, so a shell that had not exported the variable exited before Prisma ran. It also inherited stdio, making captured diagnostics unavailable to the wrapper.

## Code Path

`npm run db:migrate:test` → `node scripts/migrate-test.mjs` → `spawnSync(npx[.cmd], prisma migrate deploy --schema prisma/schema.prisma)` with `DATABASE_URL` mapped from `DATABASE_TEST_URL`.

## Commands Executed

- `Get-Content scripts/migrate-test.mjs`
- `npm run db:migrate:test` (before fix)
- `npm run db:migrate:test` (after fix)
- `npm run db:status`

## Why Exit Code Was 0

The wrapper propagated the child status, but on Windows `spawnSync('npx.cmd', ...)` returned `EINVAL` in this environment. The previous wrapper also did not load `.env.test`. The corrected wrapper uses `shell` on Windows, loads `.env.test`, forwards stdout/stderr, and propagates process errors.

## Why Migration Was Still Pending

No successful `prisma migrate deploy` had been established against the intended `DATABASE_TEST_URL`; therefore the migration ledger was unchanged.

## Fix Applied

Only `scripts/migrate-test.mjs` was changed: dotenv now loads `.env.test`, `DATABASE_URL` is explicitly set for Prisma, stdout/stderr are captured and forwarded, and spawn errors are fatal.

## Verification

Migration application succeeded. `0001_initial_schema` was applied, both seed executions completed successfully, `prisma migrate status` reported `Database schema is up to date!`, and `db:test` passed 4 tests.
