# Login Core P1-2 Remediation Report

## Root Cause

The service delegated directly to `applyAccountLockout()` at the threshold but did not first invoke the atomic failed-login increment, so the persisted counter could remain unchanged.

## Counter Accumulation

`login()` now calls the typed repository `incrementFailedLoginAttempts()` on every failed password verification before evaluating lockout.

## Lockout Trigger

The incremented count is passed to the repository's `applyAccountLockout()`; environment-driven `MAX_FAILED_LOGINS` and `LOCKOUT_MINUTES` remain the only policy source.

## Contract Update

`AuthRepositoryAdapter` now declares both methods, eliminating the previous `as any` integration cast.

## Tests

Focused tests pass, including a five-attempt sequence proving counts 1–5 accumulate and lockout is invoked once at the threshold. Login endpoint regression tests also pass.

## Commands / Exit Codes

`npm run typecheck`: 0; focused account-lockout and login-endpoint tests: 0; `npm run build`: 0.

## Final Decision

LOGIN CORE P1-2 REMEDIATION: PASSED
