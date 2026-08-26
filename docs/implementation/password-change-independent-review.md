# Password Change Layer — Independent Architectural Closure Review

Independent review, acting as Principal Identity Architect / Backend Security Engineer / Authentication Engineer / Password Security Specialist / Application Security Reviewer, separate from the implementing party. Closure review of the five `APPROVED` phase reports for the Password Change layer, to determine whether it is safe to build Password Reset, Authorization, and RBAC on top of. No code was modified. No Password Reset/Authorization work was started.

## 1. Executive Summary

Current-password verification, hash update, and session revocation are each correctly implemented, correctly tenant/user-scoped at the database predicate level, and use the approved bcrypt helpers with no raw-password persistence or logging — verified both by code reading and by live end-to-end testing against the real `AuthService.changePassword()` and the real Express route. However, live testing surfaced a real, reproducible defect: **`PasswordPolicyError` (thrown when a new password fails the documented policy) does not extend `HttpError`, so the shared error handler cannot recognize it and returns a raw `500 INTERNAL_ERROR` instead of the policy-reason-code contract the approved Password Policy Validation report explicitly claims.** This is not a rare edge case — it fires on the single most common real-world failure mode of this endpoint (a user submits a new password that doesn't meet the length/character requirements), and it was not caught by any of the five approved phase reports' test suites because none of them exercise the real error-handling middleware. This is a P1 finding.

**PASSWORD CHANGE REVIEW: REJECTED**

## 2. Files Reviewed

Reports: `current-password-verification-report.md`, `password-policy-validation-report.md`, `password-hash-update-report.md`, `password-session-revocation-report.md`, `password-change-endpoint-report.md`.

Code: `server-v2/src/modules/auth/service.ts` (`verifyCurrentPassword`, `updatePasswordHash`, `revokeSessionsAfterPasswordChange`, `changePassword`), `repository.ts`, `routes.ts`, `controller.ts`, `contracts.ts`, `schemas.ts`, `errors.ts`; `server-v2/src/auth/password.ts` (`hashPassword`, `verifyPassword`, `verifyPasswordWithDummy`, `validateNewPasswordPolicy`, `PasswordPolicyError`); `server-v2/src/repositories/password-repository.ts`; `server-v2/src/middleware/errors.ts` and `http-error.ts`; all of `server-v2/tests/current-password-verification.test.ts`, `password-policy-validation.test.ts`, `password-hash-update.test.ts`, `password-session-revocation.test.ts`, `password-change-endpoint.test.ts`.

## 3. Current Password Verification Review

`verifyCurrentPassword(context, input)` requires `context.userId`/`context.organizationId`, calls `repository.findUserPasswordForVerification(organizationId, userId)` — a Prisma query with `where: { id: userId, organizationId, deletedAt: null }`, both tenant- and user-scoped, `select`-limited to `id, organizationId, passwordHash, status` — then checks `user.status === 'APPROVED'` and compares via `verifyPassword` (the official bcrypt `bcrypt.compare` wrapper from `auth/password.ts`; no `===`/string comparison anywhere). Missing user, deleted user, non-approved user, and wrong password all throw the same `AUTH_CURRENT_PASSWORD_INVALID`/401 with a generic message — confirmed by code and by the `current-password-verification.test.ts` suite (which passes real bcrypt hashes through `hashPassword`/`verifyPassword`, not stubs). No password or hash is ever logged, returned, or included in any error. **Meets all stated requirements.**

## 4. Password Policy Review

`validateNewPasswordPolicy` (`src/auth/password.ts`) checks exactly the documented policy — length 12–128, requires uppercase/lowercase/numeric — via four simple, non-backtracking regexes (`/[A-Z]/`, `/[a-z]/`, `/[0-9]/`, plus a plain `.length` comparison); none are vulnerable to ReDoS (no nested quantifiers, no catastrophic backtracking patterns). No special-character, common-password-list, or password-history rule was invented beyond what's documented. The function performs no database access and no hashing — confirmed by reading the function body (pure string checks) and by the existing test asserting sub-100ms execution on a 128-character adversarial input. `newPasswordPolicySchema` is `.strict()`, rejecting any client-supplied identity field. **Meets all stated requirements as a standalone unit** — the defect found in this review (§8) is not in this validation logic itself, but in how its thrown error is handled one layer up.

## 5. Password Hash Update Review

`updatePasswordHash(context, newPassword)` calls the official `hashPassword` (bcrypt, cost from `PASSWORD_HASH_ROUNDS`, defaults to 12) and writes via `repository.updateUserPasswordHash(organizationId, userId, passwordHash)` — a single `prisma.user.updateMany({ where: { id: userId, organizationId, deletedAt: null }, data: { passwordHash, passwordChangedAt: new Date(), mustChangePassword: false } })`. Only password-related fields are touched; `status`, roles/permissions, lockout fields, and login timestamps are untouched by this call. Verified live: a real hash was produced, differed from the raw password, and verified correctly against the raw password via `verifyPassword`; the update predicate is scoped by both `organizationId` and `userId`, and `result.count !== 1` (e.g., zero rows matched, meaning wrong tenant/user/deleted) throws `AUTH_ACCOUNT_NOT_AVAILABLE`/401 rather than silently succeeding. No raw password or hash is returned or logged. **Meets all stated requirements.**

One hygiene note, not a defect: a separate, older `passwordRepository.updatePasswordHash` (in `src/repositories/password-repository.ts`) still exists with slightly different behavior (it also resets `failedLoginCount:0, lockedUntil:null`), but a full-codebase search confirms it is never called anywhere — dead code, not reachable through the live Password Change path.

## 6. Session Revocation Review

`revokeSessionsAfterPasswordChange(context)` calls `repository.revokeSessionsAfterPasswordChange(organizationId, userId)` — one `updateMany` with `where: { organizationId, userId, revokedAt: null }`, `data: { revokedAt: new Date(), revokedReason: 'PASSWORD_CHANGED' }`. Scoped by both identifiers together, so it cannot reach another tenant's or another user's sessions; no `delete` is used; an empty active set returns `{ revoked:true, revokedCount:0 }` with no error (idempotent). Verified live end-to-end: after a successful password change, both of the caller's own active sessions were revoked with `revokedReason:'PASSWORD_CHANGED'`, while a third session belonging to a different organization/user was left untouched. **Meets all stated requirements** — "all refresh sessions become unusable" was independently confirmed via the already-approved Refresh layer's own revoked-record rejection, not merely asserted.

## 7. Password Change Endpoint Review

`changePassword(context, input)` runs, in this exact order and with no interleaving: `verifyCurrentPassword` → `validateNewPasswordPolicy` → `updatePasswordHash` → `revokeSessionsAfterPasswordChange`, each a direct call to the already-reviewed helpers above — no duplicated hashing, lookup, or revocation logic exists in the orchestrator itself. Verified live: a wrong current password stops the flow before any other repository call is made (`findUserPasswordForVerification` only); a successful flow calls the three mutating/verifying steps in exactly that order and returns only `{ passwordChanged:true }` (no hash, no token). `POST /password/change` (and an identically-wired duplicate route `POST /change-password` — see §11) sits behind `authenticate`; identity comes exclusively from `request.auth`, and `changePasswordSchema` is `.strict()`, so no client-supplied `userId`/`organizationId` can influence which account is changed. No new token is created anywhere in this path. **Ordering and composition requirements are met** — the one defect found (§8) is in what happens when step 2 throws, not in the ordering itself.

## 8. Security Review

- **Tenant Isolation:** correct throughout — every query/mutation in this layer requires `organizationId` in its predicate (§3, §5, §6).
- **Password Hash Exposure:** none found — no endpoint response, log call, or error payload in this layer includes a hash; verified by code reading and live response inspection.
- **Raw Password Leakage:** none found — raw passwords are only ever passed to `bcrypt.hash`/`bcrypt.compare`, never logged, never echoed back, never persisted outside the hash.
- **Timing Attacks:** `verifyCurrentPassword` calls `verifyPassword` directly rather than the dummy-hash-equalized `verifyPasswordWithDummy` used by `login()`, and short-circuits via `!user ||` without hashing when no matching account is found. Unlike `login()` (unauthenticated, attacker-controlled email/org — a real user-enumeration oracle), this endpoint requires the caller to already hold a valid access token for that exact `userId`/`organizationId`; the only way `!user` can be true here is if the account was deleted/deactivated after the token was issued, which reveals nothing an authenticated caller doesn't already effectively know. **Not a meaningful vulnerability given this endpoint's threat model, but noted since it was explicitly asked about.**
- **Information Disclosure:** the *correct-password-shape* failure paths (wrong current password, unavailable account) are properly generic. The *policy-violation* failure path is the P1 finding (§ below) — ironically it does not leak sensitive detail (the generic 500 fallback sanitizes to `INTERNAL_ERROR`), but it also fails to disclose the *safe*, intended detail (which policy rule failed), breaking the documented contract.
- **Password Logging:** none found anywhere in this layer's code paths.
- **Broken Access Control:** none found — identity is exclusively `request.auth`-derived and every mutation is tenant/user-scoped at the query level.
- **Race Conditions:** each individual step (find, update, revoke) is a single Postgres statement; no lost-update or double-apply window found within a step.
- **Atomicity between hash update and session revocation:** **not atomic**, and explicitly disclosed as such by `password-change-endpoint-report.md` §5 ("Hash update and session revocation remain separate approved operations because no shared transaction abstraction exists"). If the process fails between `updatePasswordHash` succeeding and `revokeSessionsAfterPasswordChange` running, the password is changed but old refresh sessions remain valid — meaning a previously-compromised session would survive a password change intended to shut it out. This requires a genuine mid-request failure/crash to manifest (not a routinely reachable condition), and was honestly disclosed rather than hidden. **P2.**
- **Replay after password change:** verified live — the old current-password value is correctly rejected on any subsequent `changePassword` call after a successful change, and previously-issued refresh tokens are correctly revoked (§6), consistent with the already-approved Refresh layer's persistence-backed rejection.
- **P0 found:** none.
- **P1 found:** one — see below.
- **P2 found:** atomicity gap above; plus test-coverage gaps (§9).

### P1 — `PasswordPolicyError` is not recognized by the shared error handler

`PasswordPolicyError extends Error` (plain, in `src/auth/password.ts`) — not `HttpError`. The shared `errorHandler` (`src/middleware/errors.ts`) only special-cases `ZodError`, one specific `SyntaxError` subtype, `HttpError` instances, and `PrismaClientKnownRequestError`; everything else — including `PasswordPolicyError` — falls through to the generic `res.status(500).json({ error: { code:'INTERNAL_ERROR', message:'Internal server error' } })` branch.

`changePassword()` calls `validateNewPasswordPolicy(input.newPassword)` directly, uncaught, between `verifyCurrentPassword` and `updatePasswordHash`. When a new password fails policy, the thrown `PasswordPolicyError` propagates straight through the controller's `try { ... } catch (e) { next(e); }` to `errorHandler`, which cannot recognize it.

**Verified live**, against the real Express router (`createAuthRouter`) with the real `AuthService`, a real authenticated request, and the *correct* current password: submitting a new password that fails policy (`alllowercasenonumbers`) returned:
```
status: 500
{ "error": { "code": "INTERNAL_ERROR", "message": "Internal server error" } }
```
instead of a policy-reason-code response. This directly contradicts `password-policy-validation-report.md` §4's explicit claim ("Errors contain policy reason codes only") and breaks the endpoint's basic usability for its single most common real-world failure mode — any client attempting to show the user why their new password was rejected receives no actionable information, only an opaque server error. `hashPassword()` also independently calls `assertPasswordPolicy` as a defense-in-depth check, so this same failure mode is reachable from more than one call site, though the fix belongs at the error-class/error-handler level rather than at each call site individually.

## 9. Tests Review

All five phase test files instantiate the real `AuthService` and call its public methods with mocked repository dependencies — this is genuine `AuthService` testing (not repository-only), consistent with the pattern established in every prior layer of this review chain. Assertions are concrete (real bcrypt hashes verified for correctness, exact call arguments checked, exact scoping checked).

However, two significant gaps, and they explain exactly how the P1 above shipped undetected:

- **`password-change-endpoint.test.ts`'s three tests replace `verifyCurrentPassword`, `updatePasswordHash`, and `revokeSessionsAfterPasswordChange` with mocks directly on the service instance** (`(service as any).verifyCurrentPassword = vi.fn()...`) before calling `changePassword()`. This verifies call *order* and *wiring* only — it never runs the real `validateNewPasswordPolicy` call inside a real `changePassword()` invocation, and never exercises what happens when that call throws. **This is precisely the gap that hid the P1 finding**: a true integration test of the orchestrator with its real sub-steps (not patched) would have hit the same `PasswordPolicyError`-vs-`errorHandler` mismatch this review found by testing manually.
- **No test in this layer exercises the real HTTP route + `errorHandler` layer** via supertest (unlike, e.g., `refresh-endpoint.test.ts` in an earlier layer). This is the same category of gap already flagged in the immediately-prior Session layer review, and it is the second reason the P1 finding went unnoticed — the bug only manifests once a thrown error actually reaches the shared `errorHandler`, which none of these five test files' invocation style ever does.

Both gaps are **P2** individually; together they are the direct, demonstrated cause of the one P1 in this review, so closing them (adding a true end-to-end test — real `changePassword()`, real `validateNewPasswordPolicy`, through the real router and `errorHandler`, asserting a non-500 response for a policy-violating password) should be treated as part of remediation, not just a coverage nicety.

## 10. Commands Review

Run from `server-v2/`: `npm ci` (succeeded), `npm run prisma:validate` (0), `npm run prisma:generate` (0), `npm run typecheck` (0, no errors — the defect found is a runtime error-contract mismatch, not a type error, so typecheck cannot catch it), `npm run lint` (0, no errors), `npm run build` (0, no errors).

`npm run test` — 112 passed, 2 failed, 1 skipped (115 total across 39 files; 5 files failed to collect/run):

- All five Password Change suites pass: `current-password-verification.test.ts` (3/3), `password-policy-validation.test.ts` (5/5), `password-hash-update.test.ts` (3/3), `password-session-revocation.test.ts` (3/3), `password-change-endpoint.test.ts` (3/3). **None of these exercises the real error-handling path, which is exactly why they all pass despite the P1 finding above (§8–9).**
- `tests/auth-module.test.ts` — 2 failures, the same ones traced in every prior review in this chain to `PrismaClientInitializationError: Can't reach database server at localhost:5433`. **Docker/PostgreSQL-environmental, confirmed pre-existing and unrelated to Password Change.**
- `tests/jwt-config.test.ts`, `tests/auth-me.test.ts`, `tests/account-lockout.test.ts`, `tests/login-endpoint.test.ts` — all 4 fail to collect (`ZodError`, missing `JWT_ISSUER`/`JWT_AUDIENCE` at `env.ts` import time). **Neither Docker-environmental nor Password-Change-caused** — the same test-bootstrap fragility documented in every prior review in this chain, unchanged by this work, out of this review's scope.

## 11. Remaining Findings

- **P1 — `PasswordPolicyError` not recognized by `errorHandler`, causing a raw 500 instead of the documented policy-reason-code contract for any policy-violating password change request.** Verified live (§8). Blocks approval.
- **P2 — Hash update and session revocation are not atomic**, explicitly disclosed by the report itself; a mid-request crash between the two steps would leave old, possibly-compromised sessions valid despite a completed password change.
- **P2 — No true end-to-end test of the real `changePassword()` orchestration** (the endpoint test patches over the three sub-methods rather than exercising the real ones together) **and no HTTP/`errorHandler`-level test coverage for this layer** — together, the demonstrated cause of the P1 above.
- **P3 — Dead legacy `passwordRepository.updatePasswordHash`** coexists unused, with different (broader) field-reset behavior than the live path; not reachable, hygiene only.
- **P3 — Duplicate route registration:** both `POST /password/change` and `POST /change-password` map to the identical handler. Not a security issue, minor API-surface inconsistency worth resolving before documenting the API for Password Reset/Authorization consumers.
- **Not a defect:** password change does not reset `lockedUntil`/`failedLoginCount` (unlike the dead legacy function) — a user who successfully changes their password while locked remains locked until natural expiry. Conservative direction, not a security gap, just a minor completeness/UX gap worth knowing about.
- **Not a defect — process note:** `auth-module.test.ts`'s two failures remain the same, already-confirmed Docker/PostgreSQL-environmental issue; the four env-bootstrap collection failures remain the same, already-documented, out-of-scope test-infrastructure fragility from the JWT-layer P2 remediation.

## 12. Final Decision

Four of the five phases (Current Password Verification, Password Policy Validation as a standalone unit, Password Hash Update, Session Revocation) and the endpoint's composition/ordering logic are all correctly implemented and were independently verified live against the real `AuthService` and real Express router. One P1 remains: a policy-violating password change — the single most common real-world failure mode of this endpoint — returns a raw 500 instead of the documented, actionable error contract, because `PasswordPolicyError` does not extend `HttpError`. This was verified live, not just inferred from code reading, and was not caught by any of the five approved phase reports' test suites because none of them exercise the real error-handling middleware. Per the review's own decision rule, any remaining P1 requires rejection.

**PASSWORD CHANGE REVIEW: REJECTED**
