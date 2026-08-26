# Refresh Layer — Final Closure Review (Last Pass)

Same independent reviewer who issued `REFRESH REVIEW: REJECTED` twice. This is the final, narrow closure review after both `REFRESH TOKEN FAMILY REMEDIATION: PASSED` and `REFRESH REUSE FLOW REMEDIATION: PASSED`. Not a full re-review of the Refresh layer. No code was modified. Session Management was not started.

## 1. Previous P1

The sole cause of rejection: inside `AuthService.refresh()`, `validateRefreshToken()` threw on any already-revoked record before the flow could ever reach `detectRefreshTokenReuse()` → `remediateRefreshReuse()`. Proven in the prior review by call-trace instrumentation: replaying a rotated token only ever invoked `findRefreshTokenByHash` — reuse detection and family remediation were unconditionally unreachable, so a stolen-and-first-redeemed token's replacement chain remained valid indefinitely.

## 2. Flow Verification

`validateRefreshToken()` (`server-v2/src/auth/jwt.ts:75-86`) now takes a third parameter, `options: { allowRevoked?: boolean }`, and its persistence check changed from `record.revokedAt` (unconditional reject) to `(!options.allowRevoked && record.revokedAt)` — so a revoked/rotated record no longer terminates the function when the caller opts in. `AuthService.refresh()` (`server-v2/src/modules/auth/service.ts:34`) now calls it as `validateRefreshToken(input.refreshToken, preliminary.organizationId, repository, { allowRevoked: true })`, then unconditionally proceeds to `detectRefreshTokenReuse()` on the returned record before ever considering rotation.

This was verified live, not just read: instrumenting the repository's methods with call-order logging and replaying an already-rotated token through the real `AuthService.refresh()` now shows the call sequence `findRefreshTokenByHash → detectRefreshTokenReuse → remediateRefreshReuse`, in that order — confirming both **#1 (`detectRefreshTokenReuse` is reached)** and **#2 (`remediateRefreshReuse` is actually invoked, not merely present in source)**.

One boundary was checked and remains correctly unaffected: `allowRevoked` only bypasses the `revokedAt` clause — a `!record` (not-found) or expired (`record.expiresAt <= now`) record still throws immediately, as it should, since neither is a reuse scenario. A genuinely active (non-revoked) token still flows straight through to rotation exactly as before, confirmed live (`refresh(A)` → `B` still succeeds normally).

## 3. Family Verification

Unchanged from the prior remediation (already verified correct in the previous review and re-confirmed here, since `repository.ts` has not changed since): `rotateRefreshToken` inherits the caller-supplied `familyId` and links `parentTokenId`; the paired `revokedAt`/`replacedById` update on the old record happens atomically in the same `$transaction`. `remediateRefreshReuse` marks the specifically-reused record's `reuseDetectedAt`/`revokedAt`/`revokedReason: 'REUSE_DETECTED'`, then `updateMany`s every other still-active record sharing `organizationId` + `userId` + `familyId` to the same revoked state — scoped so it cannot cross tenants, users, or unrelated families. This is the piece that was already correct in isolation before this remediation; what changed is that the flow fix in §2 now actually lets it run.

## 4. Security Scenario

Executed live end-to-end against the real `AuthService.refresh()` code (database layer simulated in-memory, faithfully mirroring the current `repository.ts` write/read logic exactly, since Docker/PostgreSQL remains unreachable in this environment — noted per the review's own instruction to state this limitation explicitly):

1. Created A. `familyId` assigned, `parentTokenId=null`, `replacedById=null`.
2. `refresh(A)` → produced B. `B.familyId === A.familyId`. ✓
3. `reuse(A)` → **rejected** (`AUTH_REFRESH_INVALID`/401), and the call trace confirms `detectRefreshTokenReuse` and `remediateRefreshReuse` were both actually invoked (not bypassed). ✓
4. `A.reuseDetectedAt` — **written** (confirmed non-null after the call). `A.revokedReason` — **`'REUSE_DETECTED'`** (correct; previously would have stayed `'ROTATED'`). ✓
5. `revokeFamily`-equivalent (`remediateRefreshReuse`'s family-wide sweep) — **B was revoked** as a side effect of A's reuse (`B.revokedAt` set, `B.revokedReason = 'REUSE_DETECTED'`), even though B itself was never directly presented. ✓
6. `refresh(B)` → **rejected** (`AUTH_REFRESH_INVALID`/401). No access token, no refresh token issued. ✓
7. Neither the `reuse(A)` call nor the subsequent `refresh(B)` call returned any token payload — confirmed both threw before reaching `createAccessToken`/`createRefreshToken`. ✓

**Full 8-step scenario passes.** This is a reversal of the prior review's result, where step 6 onward failed (B remained valid). The fix closes the exact gap previously identified.

Isolation additionally verified live: a sibling refresh token in the same organization/user but a *different* family was left untouched (`revokedAt` still `null`); a token belonging to a different user in the same organization was untouched; a token belonging to the same user id in a *different* organization was untouched. **Meets requirement #5 — no cross-family, cross-user, or cross-tenant blast radius.**

## 5. Remaining Findings

No P0 or P1 remains. Carried-over, non-blocking observations already flagged in the two prior reviews, unchanged by this remediation and out of this review's narrow scope, listed here only for completeness since this is billed as the last pass on the Refresh layer:

- **P2 — Weak/default-secret detection for `JWT_REFRESH_SECRET` is exact-match-only** (`DEFAULTS` set), so an unedited `.env.example`-style placeholder secret would still pass length + default-value checks. Same underlying gap as the access-token secret, unchanged.
- **P2 — Legacy `issueRefreshToken`/standalone `verifyRefreshToken`** (no `organizationId`, no `jti`, no persistence check) remain exported and unused in production. Latent risk if ever wired into a real path; not currently exploitable.
- **P2 — Rotation/remediation transaction atomicity verified by static code reading only**, not against a live PostgreSQL instance (Docker unreachable in this environment throughout this entire review chain).
- **P2 — Test-bootstrap fragility** in `jwt-config.test.ts`, `auth-me.test.ts`, `account-lockout.test.ts`, `login-endpoint.test.ts` (inherited from the earlier JWT-layer P2 remediation, unrelated to Refresh/Family work) persists unchanged — these four files fail to collect (`ZodError`, missing `JWT_ISSUER`/`JWT_AUDIENCE`) deterministically. Not in this review's file scope, noted for completeness only.
- **Not a defect — process note:** `tests/auth-module.test.ts`'s two failures remain the same, already-confirmed `PrismaClientInitializationError: Can't reach database server at localhost:5433` (Docker/PostgreSQL-environmental), unrelated to Refresh logic.

All four in-scope test files pass: `refresh-service-reuse-flow.test.ts` (1/1 — genuinely exercises `AuthService.refresh()` itself with a mocked repository returning a revoked/replaced record, asserting `remediateRefreshReuse` is called and `rotateRefreshToken` is not; this is a real end-to-end service-level test, not a repository-only test, closing the test-coverage gap noted in the prior review), `refresh-token-family.test.ts` (2/2), `refresh-reuse-detection.test.ts` (4/4), `refresh-rotation.test.ts` (2/2). Commands: `npm ci`, `prisma:validate` (0), `prisma:generate` (0), `typecheck` (0), `lint` (0), `build` (0) all clean; `npm run test` — 75 passed, 2 failed (both `auth-module.test.ts`, Docker-environmental), 1 skipped, plus 4 pre-existing env-bootstrap collection failures unrelated to this scope.

## 6. Final Decision

The reuse-flow reordering fix is real, live-verified, and closes the exact control-flow gap that caused the prior rejection: `detectRefreshTokenReuse` and `remediateRefreshReuse` are now actually reached and actually invoked in the real request path, `reuseDetectedAt` is written, the token family is revoked, and the full 8-step theft/reuse scenario now correctly rejects both the replayed token and its already-issued descendant — with confirmed isolation across families, users, and organizations. No P1 remains. Only pre-existing, out-of-scope P2 observations carry forward.

**REFRESH REVIEW: APPROVED WITH MINOR OBSERVATIONS**
