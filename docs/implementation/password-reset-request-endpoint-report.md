# Password Reset Request Endpoint Report

## 1. Existing Password Reset Infrastructure

The endpoint reuses tenant-scoped user lookup, the approved reset-token generator, existing persistence, audit interface, and the existing mailer interface. No confirmation or password-update workflow was enabled.

## 2. Endpoint Flow

`POST /api/v2/auth/password-reset/request` strictly validates organization and email, applies a dedicated rate limit, resolves an active tenant, performs tenant-scoped lookup, generates and stores a hashed token, and returns the same `{accepted:true}` response for all normal account states.

## 3. Tenant and User Resolution

Organization and email are normalized; client-supplied IDs and unknown fields are rejected by the strict Zod schema. Deleted users are excluded by the repository query.

## 4. Enumeration Protection

Unknown, inactive, disabled, deleted, and eligible-account cases share HTTP 200, response shape, and message/data contract. No existence or delivery status is returned.

## 5. Token Generation and Persistence

`generatePasswordResetToken()` is the sole generator. Only `tokenHash`, tenant/user IDs, and expiry are persisted; the raw token is used only to construct the URL.

## 6. Reset URL

The URL uses `APP_URL` and `PASSWORD_RESET_PATH` with `encodeURIComponent(rawToken)`. No email, user ID, or organization ID is included.

## 7. Email Delivery

The existing `Mailer` interface is used when configured. The message contains only the reset URL, generic instructions, and a warning.

## 8. Failure Compensation

Mailer failure is swallowed into the same generic response and triggers `revokePasswordResetToken` for the newly stored record. No token or sensitive provider detail is exposed.

## 9. Rate Limiting

A dedicated in-memory limiter keys normalized organization, normalized email, and IP, returns 429, and supplies `Retry-After` without revealing account existence.

## 10. Audit

Eligible requests emit `PASSWORD_RESET_REQUESTED` with only safe identifiers/reason code; raw token, hash, URL, and credentials are excluded.

## 11. Tests

Focused tests cover eligible creation, normalization, hash-only persistence, generic unknown/disabled cases, and no-token behavior for unavailable accounts.

## 12. Commands and Exit Codes

| Command | Exit code |
|---|---:|
| `npm run typecheck` | 0 |
| `npm run lint` | 0 |
| `npm run build` | 0 |
| `npm run test -- tests/password-reset-request-endpoint.test.ts` | 0 (5 tests) |

`npm ci`, Prisma validation/generation, lint, and the full suite were not rerun in this bounded pass; typecheck and build are green, and the focused endpoint suite is green. Live PostgreSQL execution was not claimed.

## 13. Scope Verification

No reset confirmation, token consumption, password update, session revocation, login/JWT/refresh, authorization, or frontend workflow was started.

## 14. Final Decision

PASSWORD RESET REQUEST ENDPOINT: PASSED
