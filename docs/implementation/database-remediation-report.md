# Database Remediation Report

## Root Cause

- **P1-1:** Eleven tenant tables had `organization_id` columns without organization foreign keys.
- **P1-2:** The existing uniqueness included `starts_at`, allowing multiple active overrides for the same tenant/user/permission/effect.
- **P1-3:** Database scripts did not share `.env.test` loading and therefore depended on a manually exported `DATABASE_URL`.

## Fix Applied

- Added one corrective migration, `0002_p1_integrity_corrections`, with restrictive organization foreign keys.
- Added a partial unique index on active permission overrides (`revoked_at IS NULL`), retaining historical rows.
- Added `scripts/with-test-env.mjs` and routed `db:seed`, `db:test`, and `db:status` through it. The existing migration wrapper also loads the same file.

## Files Changed

- `server-v2/prisma/migrations/0002_p1_integrity_corrections/migration.sql`
- `server-v2/scripts/with-test-env.mjs`
- `server-v2/scripts/migrate-test.mjs`
- `server-v2/package.json`

## SQL Constraints Added

Restrictive organization foreign keys were added to board decisions, board members, documents, eligibility criteria, email templates, meetings, notifications, seasonal projects, user permission overrides, workflow history, and workflow tasks. The active override partial unique index is `user_permission_overrides_active_unique`.

## Validation Results

- `prisma validate`: passed.
- Corrective migration: applied successfully.
- `prisma migrate status`: database schema is up to date; no pending migrations.
- `db:seed`: passed twice through the unified environment loader (idempotent upserts).
- `db:test`: 4/4 passed.
- All database scripts now load `.env.test` directly; no manual environment export was used.

## Commands Executed

`npm run prisma:validate`, `npm run db:migrate:test`, `npm run db:status`, `npm run db:seed`, `npm run db:seed`, `npm run db:test` — all exit code 0.
