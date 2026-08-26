# Primary Admin Bootstrap Organization — Live Verification

## 1. Why the Previous Verdict Was Inaccurate

The previous `COMPLETED` verdict verified bootstrap with an explicit, different value:

```text
--organization=jamal-al-khair
```

The live administrator configuration uses:

```text
PRIMARY_ADMIN_ORGANIZATION=jamal-khair-main
```

Those values were not equivalent in PostgreSQL. The previous verification proved that bootstrap worked for the manually supplied seeded slug, but did not prove that the real environment contract worked. Therefore its final verdict did not match the live command requested by the operator.

## 2. Live Database Contents Before Fix

The live development database was `jamal_alkhair` on `localhost:5432`. The safe organization query returned:

| id | slug | name | status | deletedAt |
| --- | --- | --- | --- | --- |
| `ce4779d4-7b2f-4515-bc89-f882bb867f77` | `jamal-al-khair` | `Jamal Al-Khair` | `ACTIVE` | `null` |

No organization alias existed. Therefore the failure was case 2 from the requested investigation: an organization existed, but its slug differed from the configured bootstrap identifier.

## 3. Seed Behavior Before Fix

The original seed only created roles and no organization. The first organization correction subsequently added a default `jamal-al-khair` slug, but it did not consume `PRIMARY_ADMIN_ORGANIZATION`. Running seed and bootstrap therefore used two independent identifiers and could still fail in the live environment.

## 4. Bootstrap Resolver Behavior Before Fix

`resolveOrganization(value)` performs these lookups in order:

1. `Organization.slug = value`, additionally requiring `status = ACTIVE` and `deletedAt = null`.
2. `OrganizationAlias.legacyAlias = value`, with the linked organization subject to the same active/non-deleted policy.

The input is trimmed and lowercased by the operation layer before repository lookup. It is **not** compared with:

- `Organization.id`
- `Organization.name`
- a user's `organizationId`
- Firebase claims

Thus `jamal-khair-main` could not resolve to the sole `jamal-al-khair` row.

## 5. Exact Root Cause

The seed's canonical slug and the CLI's configured canonical slug had different sources of truth. The seed used `DEVELOPMENT_ORGANIZATION_SLUG` or a default; bootstrap used `PRIMARY_ADMIN_ORGANIZATION`. No alias connected the two values. The bootstrap correctly failed closed.

## 6. Chosen Organization Identifier Contract

`PRIMARY_ADMIN_ORGANIZATION` officially represents a canonical `Organization.slug`.

- It is normalized with `trim + lowercase`.
- It is consumed by both the development seed and bootstrap.
- `DEVELOPMENT_ORGANIZATION_SLUG` remains a migration/fallback input for reconciling the earlier development row.
- `OrganizationAlias.legacyAlias` remains a supported compatibility lookup, not the primary contract.
- No UUID, display name, email address, or hardcoded email bypass is accepted as a substitute.

This contract is documented in `server-v2/.env.example`.

## 7. Code Changes

- Added `prisma/seed/reference-data.ts` with testable, centralized seed policy.
- Updated `prisma/seed/seed.ts` to obtain the canonical slug from `PRIMARY_ADMIN_ORGANIZATION`, falling back to the documented development slug only when absent.
- Reconciled the previously seeded development slug to the configured canonical slug using the same organization UUID.
- Added conflict checks for two distinct organizations claiming the canonical/previous identities and for a canonical value already owned as another organization's alias.
- Added focused seed tests in `tests/reference-seed.test.ts`.
- Documented the canonical variable in `.env.example`.
- Did not modify `src/cli/primary-system-admin.ts` or `src/operations/primary-admin-bootstrap.ts`.

## 8. Seed Idempotency

The seed was executed repeatedly with `PRIMARY_ADMIN_ORGANIZATION=jamal-khair-main`.

- First corrected run reconciled the existing row.
- Second run succeeded without creating a duplicate.
- Final organization count remained exactly 1.
- The organization UUID remained `ce4779d4-7b2f-4515-bc89-f882bb867f77`.
- Existing roles continue to be upserted idempotently.

The development seed explicitly enforces its required policy of `ACTIVE` and `deletedAt = null`. This reactivation behavior is covered by a focused test and applies only when the operator runs the official seed.

## 9. Tenant Safety

- Reconciliation renames the canonical slug on the same organization record; it does not move any user to another `organizationId`.
- If canonical and previous slugs belong to different organization IDs, seed fails closed.
- If the canonical slug is already an alias of another organization, seed fails closed.
- No user, email, password, permission override, or administrator account is created by the reference seed.
- Bootstrap tenant-conflict and duplicate-user protections are unchanged and remain tested.

## 10. Live Database Contents After Fix

After the final repeated seed, the safe query returned exactly one organization:

| id | slug | name | status | deletedAt |
| --- | --- | --- | --- | --- |
| `ce4779d4-7b2f-4515-bc89-f882bb867f77` | `jamal-khair-main` | `Jamal Al-Khair` | `ACTIVE` | `null` |

Organization count: **1**.

## 11. Exact Live Dry-Run Command

The three environment variables were assigned in the process environment without logging any password or secret, followed by:

```text
npm run admin:bootstrap -- --dry-run
```

## 12. Exact Live Dry-Run Result

The command exited with code 0 and returned:

```json
{
  "mode": "dry-run",
  "action": "create",
  "organizationId": "ce4779d4-7b2f-4515-bc89-f882bb867f77",
  "userId": null,
  "changes": ["create", "status", "role", "super-admin"],
  "applied": false
}
```

The prior `The active target organization was not found` error no longer occurs.

## 13. Password-Required Behavior

Dry-run deliberately does not require or read `PRIMARY_ADMIN_PASSWORD`, and it performed no write. Because the result is `action=create`, a future apply command will require `PRIMARY_ADMIN_PASSWORD` through the secret environment. No password was requested, printed, stored, or added to logs during this task.

## 14. Tests

- Reference seed: 5/5 passed.
- Primary admin bootstrap: 6/6 passed.
- Combined focused total: 11/11 passed.
- Auth/Users/Permissions regression: 64/64 passed across 19 files.
- Seed coverage includes absent creation, repeated/idempotent use, restoration policy, previous-slug reconciliation, duplicate identity conflict, cross-tenant alias conflict, normalization, and absence of email/secret bypasses.
- Existing bootstrap coverage includes slug normalization, dry-run, tenant conflict, duplicate normalized user identity, role restoration, and password policy.

## 15. Build and Regression Verification

| Verification | Result |
| --- | --- |
| `npm run prisma:validate` | PASSED |
| `npm run prisma:generate` | PASSED |
| Live `npm run db:seed` | PASSED |
| Repeated live `npm run db:seed` | PASSED |
| Live `npm run admin:bootstrap -- --dry-run` | PASSED |
| Focused bootstrap/seed tests | PASSED — 11/11 |
| Auth/Users/Permissions regression | PASSED — 64/64 |
| `npm run typecheck` | PASSED |
| `npm run lint` | PASSED |
| `npm run build` | PASSED |
| Full `npm run test` | PASSED — 127 files, 613 tests; 1 database integration test skipped by its existing opt-in policy |

No regression or executable failure remains in scope.

## 16. Final Decision

The configured organization slug is now the shared seed/bootstrap source of truth, the live database contains the matching active tenant, and the exact live dry-run command succeeds.

`PRIMARY ADMIN BOOTSTRAP ORGANIZATION: COMPLETED`
