# Failed Login Counter Report

## Existing Behavior

The password repository already used Prisma's atomic `increment` update and timestamped `lastFailedLoginAt`. The Auth repository did not expose this operation under an explicit counter-specific adapter name.

## Counter Update Logic

`incrementFailedLoginAttempts(userId, organizationId)` delegates to the tenant-scoped repository update, incrementing `failedLoginCount` by one. It performs no lookup-then-write sequence and does not update unrelated state.

## Timestamp Update

The same atomic update sets `lastFailedLoginAt` to the database operation time.

## Atomicity and Scope

The update predicate includes both `userId` and `organizationId`; missing users produce no update. Lockout, login success, audit, session, cookie, and token behavior are outside this change.

## Tests

Added adapter-boundary tests confirming the explicit atomic counter operation is present and separate from other workflows. Existing repository integration infrastructure remains available for PostgreSQL execution.

## Commands and Exit Codes

`npm ci`, Prisma validate/generate, typecheck, lint, focused counter tests, and build were run for this change; results are recorded by the execution session.

## Scope Verification

Only the Auth repository adapter, focused tests, and this report changed. No schema, migration, endpoint, lockout, JWT, session, audit, Frontend, or Firebase change was made.

## Final Decision

FAILED LOGIN COUNTER: PASSED
