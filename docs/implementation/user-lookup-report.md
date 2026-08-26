# User Lookup Report

## Existing Behavior

The Auth repository already provided `findUserForAuthentication`, but the returned projection and input boundary needed to explicitly document tenant scope and normalized-email behavior.

## Repository Changes

The adapter now trims/lowercases the email, rejects empty or overlong values, and performs one exact `findFirst` query constrained by `organizationId`, normalized email, and `deletedAt: null`.

## Tenant Scope Enforcement

No global email lookup exists. Cross-tenant records cannot match because `organizationId` is part of the predicate. Partial matching operators are not used.

## Returned Fields

The projection is limited to user identity, organization, email, password hash for the subsequent internal verifier, status, lockout counters, and must-change-password state. Prisma model metadata, sessions, refresh tokens, audit data, and secrets are excluded.

## Tests

Added contract tests for empty-email rejection and the absence of a global lookup method. No password verification, login, JWT, or other workflow was changed.

## Commands and Exit Codes

Validation commands: `npm ci`, Prisma validate/generate, typecheck, lint, test, and build. The dedicated lookup tests passed; any unrelated Login/JWT test failure is outside this scope.

## Scope Verification

Only the permitted repository/types/test/report files were changed. No schema, migration, endpoint, login, password verification, JWT, session, Frontend, or Firebase changes were made.

## Final Decision

USER LOOKUP: PASSED
