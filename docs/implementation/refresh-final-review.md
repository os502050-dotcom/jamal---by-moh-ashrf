# Refresh Layer — Final Closure Review (Token Family Integrity Only)

Same independent reviewer who issued `REFRESH REVIEW: REJECTED`. This is a narrow closure review of `REFRESH TOKEN FAMILY REMEDIATION: PASSED` only — not a full re-review of the Refresh layer. No code was modified. Session Management was not started.

## 1. Previous P1

The prior rejection had one cause: Token Family Integrity was incomplete. `rotateRefreshToken` did not preserve `familyId`/link `parentTokenId`/`replacedById`, `revokeFamily`-style remediation was never called, and reuse detection produced no response — a stolen-and-first-redeemed refresh token gave an attacker an undetected, permanently valid rotation chain, verified live in the prior review.

## 2. Family Verification

`refreshTokenRepository.storeRefreshToken` (initial issuance) does not set `familyId`/`parentTokenId`/`replacedById` explicitly in its `data:` object, so the Prisma schema's `familyId String @default(uuid())` generates a fresh family id and `parentTokenId`/`replacedById` remain their nullable defaults (`null`). Confirmed by direct code reading and live: creating token A produced `familyId=<uuid>`, `parentTokenId=null`, `replacedById=null`. **Meets requirement 1.**

## 3. Rotation Verification

`rotateRefreshToken` now takes an explicit `familyId` parameter and its `create` call sets `familyId: input.familyId, parentTokenId: input.oldTokenId` — the replacement inherits the *same* family rather than generating a new one, and records its parent. The paired `updateMany` on the old record (inside the same `prisma.$transaction`) sets `revokedAt`, `revokedReason: 'ROTATED'`, and `replacedById: created.id`, linking old→new. `service.ts`'s `refresh()` supplies `familyId: validated.record.familyId` (now selected by `findRefreshTokenByHash`), so the lineage is correctly threaded from the persistence layer through to the repository call.

Verified live: rotating A into B produced `B.familyId === A.familyId` (true), `B.parentTokenId === A.id` (true), and `A.replacedById === B.id` (true) after rotation. `refresh-token-family.test.ts`'s first test and `refresh-rotation.test.ts` corroborate this at the mock level. **Meets requirement 2 — no new family created, full lineage recorded.**

## 4. Reuse Verification

The repository now has `remediateRefreshReuse(organizationId, jti)`: inside one `$transaction`, it marks the specific reused record `reuseDetectedAt` + `revokedAt` + `revokedReason:'REUSE_DETECTED'`, then `updateMany`s every other record sharing `organizationId`, `userId`, and `familyId` with `revokedAt: null` to also revoke them with the same reason. Scoping is by `organizationId` + `userId` + `familyId` together, so it cannot cross tenants, users, or unrelated families. In isolation (mocked transaction, per `refresh-token-family.test.ts`'s second test), this function behaves exactly as specified — this part of the fix is correct on its own.

**However, this function is never reached in the live request flow, for any input.** `service.ts`'s `refresh()` calls `validateRefreshToken` *before* `detectRefreshTokenReuse`/`remediateRefreshReuse`, and `validateRefreshToken` (`src/auth/jwt.ts:81`) itself throws whenever the looked-up record has `revokedAt` set — which is unconditionally true for any already-rotated or already-revoked token, i.e. every real reuse case. `validateRefreshToken`'s throw is caught by `service.refresh()`'s outer `catch { return invalid(); }` before the reuse-detection branch is ever evaluated. This was proven by instrumenting the repository's methods with call-order logging and replaying an already-rotated token through the real `AuthService.refresh()`: only `findRefreshTokenByHash` was invoked; `detectRefreshTokenReuse` and `remediateRefreshReuse` were **not called at all**. This is not a rare race — it is the deterministic, always-taken path for the primary reuse scenario, because `rotateRefreshToken` always sets `revokedAt` and `replacedById` together atomically, so there is no reachable state where a record has `replacedById` set but `revokedAt` unset for `detectRefreshTokenReuse` to ever observe.

**Does not meet requirement 3.** `reuseDetectedAt` is not written, `remediateRefreshReuse` is not called, and — critically for requirement 3's "no access token / no refresh token issued" clause — while no new tokens *are* issued for the replayed token A itself (it fails validation and the flow stops), this is incidental: the failure comes from generic invalid-token handling, not from reuse remediation, and consequently the family is never revoked (see §5).

## 5. Security Scenario

Executed live against the real `server-v2/src/modules/auth/service.ts` `AuthService.refresh()` code (only the database layer was simulated in-memory, faithfully reproducing the exact field-population behavior read from the current `repository.ts`, since Docker/PostgreSQL is unreachable in this environment):

1. Created refresh token A, persisted with `familyId=F`, `parentTokenId=null`, `replacedById=null`. ✓
2–3. Used A via `service.refresh()` → produced B. Confirmed `B.familyId === F`, `B.parentTokenId === A.id`, `A.replacedById === B.id`, `A.revokedAt` set. ✓
4–5. Reused A via `service.refresh()` a second time → rejected with `AUTH_REFRESH_INVALID`/401. **But** the call trace shows this rejection came from `validateRefreshToken`'s generic revoked-record check, not from reuse detection: `A.revokedReason` remained `'ROTATED'` (unchanged), `A.reuseDetectedAt` stayed unset. ✗ (rejected, but not via the reuse-detection path — "reuse detected" per se did not happen)
6. Family revocation: **did not occur.** No record's `revokedAt`/`revokedReason` changed as a result of step 4–5 beyond A's pre-existing rotation state; `remediateRefreshReuse` was never invoked (confirmed by call trace).
7–8. Attempted to use B → **succeeded**, returning a valid new access token and a valid new refresh token. B was not rejected.

**Scenario result: FAILS at steps 6–8.** The single most important acceptance criterion specified by this review does not pass. An attacker who redeems a stolen refresh token first retains a fully valid, indefinitely rotatable session even after the legitimate holder's replay of the stolen token is observed by the system — functionally the same outcome as before the remediation, despite the underlying family data model now being correct.

## 6. Atomicity

Both `rotateRefreshToken` and `remediateRefreshReuse` execute their writes inside a single `prisma.$transaction`, so — considered in isolation — neither can leave a partial lineage or partial family-revocation state if the transaction fails partway. This matches the remediation report's claim for the two functions individually. This could not be verified against a live PostgreSQL instance (Docker is unreachable in this environment, consistent with every prior review in this chain) — the transaction-callback structure was confirmed by static code reading only, not by inducing a real mid-transaction failure. **Stating this limitation explicitly, as required.**

This atomicity claim is moot for the actual security scenario, however, since §5 shows `remediateRefreshReuse` is never invoked in the live flow regardless of how atomic it is in isolation.

## 7. Tests

`refresh-token-family.test.ts` (2 tests, both passing): correctly tests `rotateRefreshToken`'s lineage-writing (`familyId`, `parentTokenId`, `replacedById`) and `remediateRefreshReuse`'s scoped update, but both tests call the repository functions **directly** with mocked Prisma transactions — neither test exercises `AuthService.refresh()` or the control-flow path that determines whether `remediateRefreshReuse` is ever reached in a real request.

`refresh-reuse-detection.test.ts` (4 tests, unchanged from before this remediation, all passing): tests `detectRefreshTokenReuse` in isolation against hand-constructed mock rows (e.g. `{ revokedAt:new Date(), replacedById:'new-id' }`) — this input shape is reachable in principle now that `rotateRefreshToken` does write `replacedById`, but the test never calls `remediateRefreshReuse` or `AuthService.refresh()`, so it cannot catch the unreachability bug in §4.

`refresh-rotation.test.ts` (2 tests, passing): tests `rotateRefreshToken`'s atomicity and call-ordering directly; unrelated to reuse detection.

**None of the three reviewed test files, individually or together, exercise the full `AuthService.refresh()` request path with a genuinely reused (already-rotated) token.** This is exactly the gap that let the control-flow bug in §4–5 ship: every unit, tested in isolation, behaves correctly; the composition does not. No test in this reviewed set covers the security scenario end-to-end.

## 8. Commands

Run from `server-v2/`: `npm ci`, `npm run prisma:validate` (0), `npm run prisma:generate` (0), `npm run typecheck` (0), `npm run lint` (0), `npm run build` (0) — all clean.

`npm run test` — 74 passed, 2 failed, 1 skipped (77 total across 27 files; 5 files failed to collect/run):

- `tests/refresh-token-family.test.ts` (2/2), `tests/refresh-reuse-detection.test.ts` (4/4), `tests/refresh-rotation.test.ts` (2/2), `tests/refresh-token-persistence.test.ts` (3/3) — **all pass.** Refresh-layer-caused: none (all green).
- `tests/auth-module.test.ts` — 2 failures, same as both prior reviews: traced previously to `PrismaClientInitializationError: Can't reach database server at localhost:5433`. **Docker/PostgreSQL-environmental, not logical.**
- `tests/jwt-config.test.ts`, `tests/auth-me.test.ts`, `tests/account-lockout.test.ts`, `tests/login-endpoint.test.ts` — all 4 fail to collect (`ZodError`, missing `JWT_ISSUER`/`JWT_AUDIENCE` at `env.ts` import time). **Neither Docker-environmental nor Refresh-Family-caused** — this is the same test-bootstrap fragility already documented in the two prior reviews in this chain (inherited from the JWT layer's P2 fail-fast remediation); unchanged by this remediation, out of this review's scope (not one of the three reviewed test files), noted for completeness only.

## 9. Remaining Findings

- **P1 — Reuse detection and family revocation are unreachable in the live `refresh()` flow.** `validateRefreshToken` rejects any already-revoked/rotated record before `detectRefreshTokenReuse`/`remediateRefreshReuse` can run, for every real reuse case (proven by call-trace and by the failed security scenario, §4–5). The family data model and the remediation function are both individually correct — the composition in `service.ts` never invokes them. Fix requires reordering `service.refresh()` so a revoked/rotated record is still routed through `detectRefreshTokenReuse`/`remediateRefreshReuse` before the generic-invalid rejection is returned (e.g., by having `validateRefreshToken` distinguish "not found/expired" from "revoked" and letting the revoked case flow into reuse handling, or by checking reuse state prior to calling `validateRefreshToken`'s persistence check).
- **P2 — No test exercises the full `AuthService.refresh()` path with an already-rotated token**, which is precisely what let the P1 above ship despite all unit tests passing (§7).
- **P2 — Atomicity of `rotateRefreshToken`/`remediateRefreshReuse` verified only by static code reading**, not against a live PostgreSQL instance (Docker unavailable in this environment).
- **Unchanged, out of scope — test-bootstrap fragility** in `jwt-config.test.ts`/`auth-me.test.ts`/`account-lockout.test.ts`/`login-endpoint.test.ts` (§8), already flagged in the two prior reviews in this chain.

## 10. Final Decision

The remediation correctly fixed the token-family data model (creation, rotation lineage) and implemented a correct `remediateRefreshReuse` function in isolation — but did not fix the control-flow defect that makes reuse detection and family revocation unreachable from the real request path. The security scenario this review was specifically asked to execute (§5) fails at its final and most important step: an attacker's rotated token chain remains valid after the stolen token's reuse is observed. This is the same class of P1 as the prior rejection, now proven still present at the integration level despite the underlying data/remediation pieces being individually correct.

**REFRESH REVIEW: REJECTED**
