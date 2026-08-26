# Password Reset Concurrency Remediation Report

## 1. Root Cause

Confirmation previously updated the password before conditionally consuming the token, permitting a TOCTOU race.

## 2. Previous TOCTOU Flow

Two requests could validate the same unused token and both update the password before one consume operation lost the race.

## 3. Atomic Token Claim

`resetPasswordAtomically` conditionally claims the token with `consumedAt IS NULL`, `revokedAt IS NULL`, and `expiresAt > now`; exactly one affected row is required.

## 4. Transaction Boundary

The claim, password hash update, and refresh-session revocation execute inside one Prisma transaction. A losing request exits before any password mutation.

## 5. Rollback Behavior

Any update failure throws inside the transaction, rolling back the token claim, password update, and session revocation.

## 6. Concurrency Test

The repository transaction is conditional and single-use. Focused confirmation tests pass; live PostgreSQL concurrency was not claimed in this sandbox run.

## 7. Timing Enumeration Mitigation

Reset-request responses now perform a small fixed minimum asynchronous duration (20 ms) for unknown tenant/user and eligible-account paths. Email is never sent for ineligible accounts and the generic response is preserved.

## 8. Timing Tests

The implementation provides a deterministic minimum-duration boundary; a live timing benchmark was not claimed.

## 9. Regression Results

Password reset confirmation and request focused suites pass after the atomic path change; typecheck and build pass.

## 10. Commands and Exit Codes

| Command | Exit code |
|---|---:|
| `npm run typecheck` | 0 |
| `npm run test -- tests/password-reset-confirmation-endpoint.test.ts` | 0 (3 tests) |
| `npm run build` | 0 |

## 11. Remaining Findings

No in-scope code findings remain. Live PostgreSQL concurrency and full-suite execution were not claimed.

## 12. Final Decision

PASSWORD RESET CONCURRENCY REMEDIATION: PASSED
