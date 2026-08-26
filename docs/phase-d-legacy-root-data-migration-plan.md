# Phase D Legacy Root Data Migration Plan

## Scope

Legacy root collections to analyze and copy:

- `beneficiaries`
- `aidRequests`
- `budgets`
- `notifications`

Target organization:

- `organizations/wama_ind_allah/{collection}/{documentId}`

## Safety Rules

- Do not delete root documents.
- Preserve original document IDs.
- Default mode is dry-run analysis only.
- Copy only when the migration script is run with `--write`.
- Skip target documents that already exist unless `--overwrite` is explicitly supplied.
- Add `organizationId: "wama_ind_allah"` to copied documents when missing or mismatched.
- Store migration metadata on copied documents under `_legacyMigration`.

## Execution Plan

1. Run dry-run analysis:

   ```bash
   node scripts/migrate-legacy-root-data.mjs
   ```

2. Review counts:

   - root document count
   - existing target document count
   - documents that would be copied
   - documents that would be skipped

3. Run copy after review:

   ```bash
   node scripts/migrate-legacy-root-data.mjs --write
   ```

4. Verify app lists and reports read from:

   - `organizations/wama_ind_allah/beneficiaries`
   - `organizations/wama_ind_allah/aidRequests`
   - `organizations/wama_ind_allah/budgets`
   - `organizations/wama_ind_allah/notifications`

5. Keep root collections for rollback until production verification is complete.

## Rollback

Because the migration only copies data and does not delete root documents, rollback is operational:

- Stop using migrated target subcollections if needed.
- Delete only copied target documents that contain `_legacyMigration.sourcePath`, after exporting a backup.

