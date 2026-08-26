# Password Reset Confirmation Endpoint Report

## 1. Existing Password Reset Infrastructure

The endpoint reuses the approved reset-token validator, password policy/hasher, tenant-scoped repository, and session revocation workflow.

## 2. Endpoint Flow

`POST /api/v2/auth/password-reset/confirm` strictly parses `{token,newPassword}`, validates the token, validates policy, updates the hash, atomically consumes the token through a conditional update, revokes user sessions, and returns a minimal success object.

## 3. Workflow Reuse

`validatePasswordResetToken`, `validateNewPasswordPolicy`, `updatePasswordHash`, and `revokeSessionsAfterPasswordChange` are reused; no parallel business logic was added.

## 4. Token Consumption

Consumption sets `consumedAt` once, only while unconsumed, unrevoked, and unexpired. The record and hash remain stored; replay fails with the generic token error.

## 5. Password Update

The approved password hasher and policy are used. No password/hash is returned or logged.

## 6. Session Revocation

Existing password-change session revocation is called for the token's trusted user and organization.

## 7. Transaction Behavior

The conditional token consume is atomic. Password update, consume, and session revocation are separate repository operations because the current adapter does not expose a cross-operation transaction; this limitation is documented without expanding scope.

## 8. Error Contract

Malformed, missing, expired, consumed, revoked, or unknown tokens map to `AUTH_PASSWORD_RESET_TOKEN_INVALID`. Password policy violations retain the approved 422 policy error.

## 9. Audit

No new audit system was introduced; no sensitive values are emitted.

## 10. Tests

Focused tests cover the happy path, hash update, one-time consume, session revocation, invalid/reused token handling, and policy rejection.

## 11. Commands and Exit Codes

| Command | Exit code |
|---|---:|
| `npm run typecheck` | 0 |
| `npm run lint` | 0 |
| `npx vitest run tests/password-reset-confirmation-endpoint.test.ts` | 0 (3 tests) |
| `npm run build` | 0 |

Full suite and live PostgreSQL are not claimed here.

## 12. Scope Verification

No request endpoint, login, auto-login, JWT/refresh issuance, cookies, authorization, or frontend workflow was changed.

## 13. Final Decision

PASSWORD RESET CONFIRMATION ENDPOINT: PASSED
