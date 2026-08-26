# Prisma Drift Analysis Report

## Executive Summary

The reported drift was not evidence that migration `0009_notifications_complete` was still incorrect. It was the combined result of historical SQL migrations defining tenant foreign keys and explicitly named indexes that were not fully represented in `prisma/schema.prisma`, plus two transitional column defaults. A reset was rejected as the remedy because replaying the unchanged history on a clean database reproduced the mismatch.

The database and migration history were reconciled using forward-only migrations. No migration record, migration directory, production history, schema data, or application data was deleted. Both the existing development database and a newly created clean verification database now replay all 15 migrations and match the Prisma data model with no drift.

## Root Cause

- Historical migrations created 13 organization foreign keys and the composite password-reset index directly in SQL, while the Prisma data model did not declare the corresponding relations/index.
- Several historical indexes had explicit PostgreSQL names longer than Prisma's generated names. Their `map` names were absent from the data model, so Prisma interpreted them as renames.
- `notifications.updated_at` and `refresh_tokens.family_id` retained defaults introduced for migration/backfill purposes, while the current model correctly defines no database default.
- A previous non-interactive `migrate dev` generated migration `20260805110749` from that incomplete model. Its checksum/history was preserved. The tenant-integrity objects it removed were restored by the existing compensating migration `20260805111500_restore_tenant_integrity`.

Therefore, the drift was expected from previous development history and an incomplete representation of that history in the Prisma schema. It was not a reason to rewrite migration `0009`, delete migration history, or reset the database.

## Decision Analysis

### Migration history repair

Deleting or editing applied migration records was not appropriate. All applied migrations remain present with their original ordering and checksums. The existing history was preserved and reconciled with new forward-only migrations.

### Database reconciliation

This was the correct solution. The data model was updated to describe the already-approved tenant relations and explicit index names. Narrow migrations then converged the transitional defaults and index names on both existing and clean databases.

### Development reset

A reset is **not required**. Before reconciliation, a clean replay reproduced the same mismatch, meaning reset would have destroyed development data without fixing the underlying model/history divergence. After reconciliation, both existing and clean databases are in sync, so reset offers no technical benefit.

## Changes Applied

### Prisma data model

`server-v2/prisma/schema.prisma` now models:

- The 13 existing organization relations used by tenant-owned tables.
- The existing composite password-reset lookup index.
- Explicit mapped names for the administrative-position, staff-assignment, notification, and notification-preference indexes.

These declarations align Prisma's expected schema with objects already established by the approved migration history.

### Forward-only reconciliation migrations

- `20260805111500_restore_tenant_integrity` preserves/restores the 13 organization foreign keys and password-reset composite index after the previously generated migration.
- `20260805113000_reconcile_prisma_defaults` removes only the two transitional defaults not represented by the current model.
- `20260805114000_reconcile_index_names` conditionally restores the canonical historical index names. It is safe on databases already using those names and converges clean replays that temporarily use Prisma's shortened names.

No existing applied migration was removed from history.

## Verification Results

| Check | Result | Evidence |
| --- | --- | --- |
| `npm run db:migrate:dev -- --skip-generate` on development DB | PASSED | Already in sync; no pending migration or schema change. |
| `npx prisma migrate deploy --schema prisma/schema.prisma` on development DB | PASSED | 15 migrations found; no pending migrations. |
| `npx prisma migrate status --schema prisma/schema.prisma` | PASSED | Database schema is up to date. |
| `npm run prisma:validate` | PASSED | Prisma schema is valid. |
| `npm run prisma:generate` | PASSED | Prisma Client 6.19.3 generated successfully. |
| Clean database migration replay | PASSED | All 15 migrations applied successfully in order. |
| `migrate dev --skip-generate` after clean replay | PASSED | Already in sync; no drift detected. |
| Clean DB schema-to-datamodel diff | PASSED | `No difference detected.` |
| Clean DB migration history integrity | PASSED | 15 total, 15 finished successfully, 0 invalid/rolled back. |
| Tenant integrity after clean replay | PASSED | All 13 expected organization foreign keys exist. |

## Shadow Database Verification

A dedicated temporary clean PostgreSQL database, `jamal_alkhair_shadow_drift_verify`, was created solely for replay verification. All 15 migrations were deployed to it, `migrate dev` completed without drift, and Prisma reported no schema/data-model difference. The verification database was removed after the checks completed.

This clean replay exercises the same migration-history property required for Prisma's shadow database and confirms that a new shadow database can apply the complete history successfully.

## Migration History Integrity

- Migration directories retained: 15.
- Successfully replayed migrations: 15.
- Failed, unfinished, or rolled-back records in clean verification: 0.
- Applied migration rows deleted or rewritten: 0.
- Migration reset executed: no.
- Production migration history discarded: no.

## Final Decision

The drift has been reconciled without reset or history deletion. Development migration, deployment migration, clean/shadow replay, schema comparison, client generation, and history-integrity checks all pass.

`PRISMA DRIFT ANALYSIS: COMPLETED`
