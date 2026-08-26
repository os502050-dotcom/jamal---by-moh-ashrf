# Refresh Token Layer — Independent Architectural Closure Review

Independent review, acting as Principal Identity Architect / Application Security Engineer / Backend Architect / Authentication Specialist / JWT-Session Security Reviewer, separate from the implementing party. This is a closure review of the seven `APPROVED` phase reports for the Refresh Token layer, to determine whether the layer is safe to build Session Management, Logout, Device Management, and Authorization on top of. No code was modified. No Session/Logout/Authorization work was started.

## 1. Executive Summary

The Refresh Token layer's individual mechanics — configuration, JWT builder, hashed persistence, JWT+persistence validation, atomic rotation, and the composed endpoint — are each implemented correctly and are backed by real, largely non-trivial tests. However, **reuse detection has no remediation action**: the database schema (`familyId`, `parentTokenId`, `replacedById`, `reuseDetectedAt`) and a `revokeFamily()` repository function already exist to support family-wide revocation on detected reuse, but `rotateRefreshToken()` never populates the lineage fields and `revokeFamily()` is never called from anywhere in the codebase. This was verified live, end-to-end, against the real `AuthService.refresh()` code path: when a stolen refresh token is redeemed by an attacker before the legitimate holder, the attacker's new token chain remains valid and usable indefinitely, with no signal recorded and no session terminated — even though the system does, moments later, observe and reject the legitimate holder's now-stale token. This defeats the core purpose of implementing reuse detection and is a P1 finding under the review's own "Token Family Integrity" criterion.

**REFRESH REVIEW: REJECTED**

## 2. Files Reviewed

Reports: `refresh-token-configuration-report.md`, `refresh-token-builder-report.md`, `refresh-token-persistence-report.md`, `refresh-token-validation-report.md`, `refresh-rotation-report.md`, `refresh-reuse-detection-report.md`, `refresh-endpoint-report.md`.

Code: `server-v2/src/auth/jwt.ts`, `server-v2/src/modules/auth/repository.ts`, `server-v2/src/modules/auth/service.ts`, `server-v2/src/modules/auth/routes.ts`, `server-v2/src/modules/auth/controller.ts`, `server-v2/src/modules/auth/errors.ts`, `server-v2/src/modules/auth/types.ts`, `server-v2/src/repositories/session-repository.ts`, `server-v2/src/config/env.ts`, `server-v2/prisma/schema.prisma`, `server-v2/prisma/migrations/0004_refresh_token_self_relations`, `server-v2/prisma/migrations/0005_refresh_token_persistence_fields`, and all `server-v2/tests/refresh-*.test.ts` files plus the pre-existing suites they interact with (`foundation.test.ts`, `auth-module.test.ts`, `jwt-config.test.ts`, `auth-me.test.ts`, `account-lockout.test.ts`, `login-endpoint.test.ts`).

## 3. Configuration Review

`loadRefreshTokenConfiguration()` in `jwt.ts` reads `JWT_REFRESH_SECRET` and `JWT_REFRESH_EXPIRES_IN` (falling back to the compatibility name `JWT_REFRESH_TTL`), rejects a missing/short (<32 char)/exact-match-default secret, and rejects a duration that doesn't match `/^\d+(s|m|h|d)$/`. `env.ts` independently requires `JWT_REFRESH_SECRET` (`.min(32)`) and defaults `JWT_REFRESH_EXPIRES_IN`/`JWT_REFRESH_TTL` to `30d`, parsed eagerly at import — fail-fast at boot, matching the access-token configuration's design.

One gap, confirmed live, mirrors the access-secret gap already flagged in the prior JWT closure review: the weak/default-secret check is an exact case-insensitive match against `{'replace_me','change_me','secret','default'}`, so an unedited placeholder-style secret like `replace_me_with_a_long_random_value` (36 chars) passes both `env.ts` and `loadRefreshTokenConfiguration()` despite obviously being an unreplaced placeholder. Not new to this layer; same underlying design gap, now duplicated for the refresh secret. **P2.**

## 4. Builder Review

`createRefreshToken({ userId, organizationId }, configuration = loadRefreshTokenConfiguration())` in `jwt.ts` signs with `configuration.secret` (the refresh secret only) and `configuration.expiresIn` (the refresh expiration only); algorithm/issuer/audience come from the shared `env.JWT_ALGORITHM`/`env.JWT_ISSUER`/`env.JWT_AUDIENCE` (the same issuer/audience space used for access tokens, differentiated by the `tokenType` claim — a reasonable single-issuer design, not a defect). Confirmed via `refresh-token-builder.test.ts` and direct decoding that the payload contains exactly `sub`, `userId`, `organizationId`, `tokenType: 'refresh'`, `iss`, `aud`, `iat`, `exp`, and a random `jti` (via `jwtid: randomUUID()`) — no password, hash, role, or permission data. No database access occurs in the builder.

A separate, legacy `issueRefreshToken(userId)` function still exists in the same file (uses `env.JWT_REFRESH_SECRET`/`env.JWT_REFRESH_TTL` directly via `baseOptions()`), and it does **not** include `organizationId` or `jti` at all. It is not called from `service.ts`, `routes.ts`, or any production code path — it is referenced only by `foundation.test.ts` to build a throwaway wrong-type token for a negative assertion. It is dead code today, not a live vulnerability, but it is a duplicate/incompatible token-issuance path of exactly the shape that caused the P1-1 finding in the earlier JWT (access-token) closure review, and it would produce tokens `validateRefreshToken`/`detectRefreshTokenReuse` could not properly tenant-scope if it were ever wired into a real endpoint. **P2 (hygiene/latent risk, not currently exploitable).**

## 5. Persistence Review

`refreshTokenRepository.storeRefreshToken`/`findRefreshToken`/`findRefreshTokenByHash` (in `src/modules/auth/repository.ts`) only ever store `hashRefreshToken(rawToken)` — SHA-256 hex — never the raw token; confirmed via `refresh-token-persistence.test.ts` (`hash !== raw`, `/^[a-f0-9]{64}$/`, deterministic hashing for lookup) and by reading every `data:`/`where:` clause. Every lookup predicate includes `organizationId`, giving tenant isolation at the query level; this was also confirmed live (§10) — a token whose claimed `organizationId` doesn't match the caller-supplied tenant scope is rejected before any DB predicate could even be reached.

Migration `0005_refresh_token_persistence_fields` adds `organization_id` (NOT NULL, FK `RESTRICT`) and a unique `jti`, backfilling existing rows from the owning user's organization and generating JTIs — read directly, matches the report's claim.

No obvious design flaw in the persistence surface itself. The one issue found here is downstream in Rotation/Reuse Detection (§7–8): the schema's `familyId`/`parentTokenId`/`replacedById` columns exist (added in migration `0004_refresh_token_self_relations`, further wired in `0005`) but are never populated by any write path, which is the root cause of the P1 finding.

## 6. Validation Review

`validateRefreshToken(token, organizationId, repository)` verifies the JWT (refresh secret, configured issuer/audience, `HS256` algorithm), checks `tokenType === 'refresh'`, required claim shape, and `payload.organizationId === organizationId`; then looks up the record by tenant-scoped hash and additionally requires `record.jti === payload.jti`, `record.userId === payload.userId`, `!record.revokedAt`, and `record.expiresAt > now`. All failure branches funnel through one `catch { throw new Error('Invalid refresh token') }` — confirmed live for wrong-signature/wrong-type/malformed/missing-record/revoked-record/expired-token/cross-tenant, all six normalized to the same message (§10). Only one DB read (`findRefreshTokenByHash`) occurs per validation call — no unnecessary access. `refresh-token-validation.test.ts`'s "does not perform rotation" test confirms no side effects.

## 7. Rotation Review

`rotateRefreshToken` (repository) creates the replacement row and revokes the old row inside a single `prisma.$transaction`, in that order (create before revoke, confirmed by `refresh-rotation.test.ts`'s explicit call-order assertion) — a failed transaction rolls back both, satisfying atomicity for the create+revoke pair. The old record's `updateMany` is scoped by `id`, `organizationId`, and `revokedAt: null`, so it cannot double-revoke or cross tenants.

However, the `create` call never sets `familyId` or `parentTokenId`, so the replacement token gets a **fresh, unrelated** `familyId` (Prisma's schema-level `@default(uuid())` fires every time) instead of inheriting the original token's family — and the `updateMany` on the old record only ever sets `revokedAt`, never `replacedById`. Confirmed by reading `src/modules/auth/repository.ts:13-16` directly and by re-deriving the same result via a live simulation (§10). This means no traceable rotation lineage exists in real data at all, which is the direct cause of the P1 finding in §8.

## 8. Reuse Detection Review — P1

`detectRefreshTokenReuse(organizationId, jti)` is read-only, tenant-scoped, and correctly reports `active`/`revoked`/`not_found` — confirmed by `refresh-reuse-detection.test.ts` and by live testing. Its `'rotated'` branch (`record.replacedById ? 'rotated' : 'revoked'`) is exercised only by that test's artificial mocks (`replacedById:'new-id'`); in real data, per §7, `replacedById` is never written, so this branch is **unreachable in production** — every reused token is (mis)classified as `'revoked'`, never `'rotated'`. This alone is a diagnostic-accuracy defect, not the main finding.

The main finding: **detecting reuse produces no remediating action.** `service.refresh()` calls `detectRefreshTokenReuse` and, if `detected: true`, simply returns the generic 401 `AUTH_REFRESH_INVALID` for that one request — it does not revoke the token family. A `revokeFamily(familyId, reason)` function already exists in `src/repositories/session-repository.ts` (sets `revokedAt`, `revokedReason`, `reuseDetectedAt` for every row sharing a `familyId`) — a `grep` across the entire codebase confirms it is **never called from anywhere**. Even if it were called, it would be useless as currently wired, because (§7) rotation never links tokens into a shared `familyId` in the first place.

This was verified live end-to-end against the real `AuthService.refresh()` code path (not mocks of the service itself — only the DB layer was simulated in-memory, faithfully mirroring the real repository's exact field-population behavior, since Docker/Postgres is unreachable in this environment):

1. An initial refresh token is issued and persisted for `user-1`/`org-1`.
2. An attacker (having obtained the raw token) redeems it first via `service.refresh()` — succeeds, returns a new access+refresh token pair. The new record's `familyId` is fresh/unrelated to the original; `parentTokenId` is `null`. The old record is marked `revokedAt` but `replacedById` stays `null`.
3. The legitimate user then presents the same (now-rotated) original token — correctly rejected with `AUTH_REFRESH_INVALID`/401 (base single-use protection works).
4. The attacker's newly-issued refresh token is used again (`service.refresh()` a second time) — **it succeeds.** The attacker's session was never terminated, despite the system having, one step earlier, directly observed a collision on that exact rotation chain.
5. No record anywhere in the store ever gets `reuseDetectedAt` set.

This is the textbook refresh-token-theft scenario that reuse detection exists to stop (OAuth 2.0 Security BCP / RFC 6819's "revoke the entire family on detected reuse"), and the current implementation detects the collision but takes no action. **P1 — blocks approval.**

## 9. Refresh Endpoint Review

`POST /api/v2/auth/refresh` (unauthenticated route, correctly — the refresh token itself is the credential) composes: `verifyRefreshToken` (JWT-only, used solely to cheaply extract a trusted `organizationId` before the tenant-scoped DB call) → `validateRefreshToken` (JWT + persistence) → `detectRefreshTokenReuse` → `rotateRefreshToken` → `createAccessToken` + `createRefreshToken`. Response contract is exactly `{ data: { accessToken, refreshToken }, meta.requestId, error: null }` on success. The entire method body is wrapped in one `try { ... } catch { return invalid(); }`, so every internal failure — malformed input, JWT failure, DB lookup miss, even an unexpected DB connectivity error — collapses to the single `AUTH_REFRESH_INVALID`/401 contract with no internal detail leaked; this is a stronger information-disclosure posture than `/login` or `/me`, which is a good property, not a defect. Confirmed no session is created and no logout/authorization code runs (`sessions`/`logout`/`revokeSession`/`changePassword` remain the `disabled()`/`Promise<never>` stubs, untouched by `refresh()`).

## 10. Security Review

- **Refresh Replay / Token Replay:** base single-use protection works — a rotated-away token is rejected on reuse (§8 step 3). **Not an issue by itself.**
- **Rotation Race Conditions:** create-then-revoke happens inside one Prisma transaction; a genuinely concurrent double-redemption race (two requests hitting `validateRefreshToken` for the same still-active token at the same instant, both passing the `revokedAt: null` check before either transaction commits) was not reproducible without a live database and is not fully ruled out by static review — flagged as an open question, not a confirmed defect. **P2.**
- **Token Family Integrity: BROKEN.** See §7–8. **P1.**
- **Hash Storage:** correct — SHA-256 of the raw token only, verified never to equal the raw value, tenant-scoped lookup. No issue.
- **Weak Secrets:** length + narrow exact-match default-value check; the `.env.example`-style placeholder gap (§3) is a P2, shared with the access-secret finding from the prior review.
- **Expiration Handling:** correct — verified live that an expired refresh JWT is rejected even when its (already-stale) persistence record is otherwise made to look valid.
- **Information Disclosure:** correct — single generic error contract for all refresh failures (§9); confirmed no raw JWT/DB error text is ever returned to the client.
- **Multi-Tenant Isolation:** correct — verified live that a token whose `organizationId` claim doesn't match the caller-supplied tenant scope is rejected (`validateRefreshToken`'s claim check runs before any DB lookup), and every repository predicate is tenant-scoped.
- **Timing Issues:** no password/credential comparison occurs in this layer (that concern belongs to Login, already reviewed separately); nothing here to flag.
- **Atomicity:** the create+revoke pair for one rotation is atomic (§7); the multi-step `refresh()` flow overall is not, and doesn't need to be — an interrupted flow after `validateRefreshToken` but before `rotateRefreshToken` simply leaves the original token still valid for the next attempt, which is acceptable.

## 11. Tests Review

Each phase has real, non-trivial focused tests (not shape-only): builder tests decode and assert actual claim values and secret isolation; persistence tests assert hash format and non-equality with the raw token; validation tests exercise wrong-signature/wrong-type/malformed/missing/revoked cases; rotation tests assert real call-ordering (`create` before `updateMany`) via mock invocation order, not just that both were called; reuse-detection tests cover active/rotated/revoked/not-found/cross-tenant. This is good-quality, not shallow, coverage of each unit in isolation.

The gap is what no test covers: **nothing in the suite asserts that reuse detection results in family revocation**, because the behavior doesn't exist. `refresh-reuse-detection.test.ts`'s `'rotated'` case is only reachable via a hand-crafted mock (`replacedById:'new-id'`) that does not reflect what `rotateRefreshToken` actually persists (§8) — this test currently provides false assurance about a code path that is unreachable in production.

Two additional regression items surfaced by running the full suite (§12), unrelated to the security finding above:

- `refresh-token-persistence.test.ts`'s `'does not include rotation or revoke operations in the persistence surface'` test now fails deterministically: it asserts `refreshTokenRepository` does **not** have `rotateRefreshToken`, which was true when the Persistence phase was written but became false once the (later, correctly scoped) Rotation phase intentionally added `rotateRefreshToken` to that same repository object. This is a stale phase-boundary assertion, not a functional defect — the Rotation phase's own addition is exactly what was asked of it.
- A test-infrastructure fragility, inherited from the earlier JWT layer's P2 fail-fast remediation (already flagged in the prior `jwt-post-remediation-review.md`), has grown in visible scope: `tests/jwt-config.test.ts`, `tests/auth-me.test.ts`, `tests/account-lockout.test.ts`, and `tests/login-endpoint.test.ts` all crash **deterministically in isolation** (`ZodError: JWT_ISSUER/JWT_AUDIENCE Required`, thrown from `env.ts` at import time) because none of them set those two env vars themselves before importing something that transitively imports `env.ts`; they previously appeared to pass only because of favorable vitest worker-scheduling that happened to run another file (which does set those vars) first in the same worker/thread, letting the shared `process.env` state leak across files. This is not a Refresh-layer defect and not Docker-related, but it means "all green" from `npm run test` currently cannot be trusted at face value for a nontrivial fraction of the suite — a real risk for whatever regression testing Session Management/Logout will need next.

## 12. Commands Review

Run from `server-v2/`:

- `npm ci` — succeeded.
- `npm run prisma:validate` — succeeded ("The schema at prisma\schema.prisma is valid").
- `npm run prisma:generate` — succeeded.
- `npm run typecheck` — passed, no errors.
- `npm run lint` — passed, no errors.
- `npm run build` — passed, no errors.
- `npm run test` — **6 of 26 test files failed** (71 passed, 3 failed, 1 skipped of 75 tests):
  - `tests/refresh-token-persistence.test.ts` — 1 failure: stale phase-boundary assertion (§11). **Refresh-layer-caused, but not a functional defect** — a test that should be updated, not a regression in behavior.
  - `tests/auth-module.test.ts` — 2 failures, both traced (in the prior JWT review) directly to `PrismaClientInitializationError: Can't reach database server at localhost:5433`. **Docker/PostgreSQL-environmental, confirmed pre-existing and unrelated to Refresh.**
  - `tests/jwt-config.test.ts`, `tests/auth-me.test.ts`, `tests/account-lockout.test.ts`, `tests/login-endpoint.test.ts` — all 4 fail to collect at all (`ZodError` from `env.ts`), reproduced deterministically in isolation. **Neither Refresh-layer-caused nor Docker-environmental** — a test-bootstrap gap inherited from the JWT layer's P2 remediation, now affecting a larger set of files than previously observed. All refresh-specific and JWT-specific *logic* was independently re-verified live in this review regardless of these suites' collection failures.

  All Refresh-specific suites besides the one stale assertion passed: `refresh-token-config.test.ts` (6/6), `refresh-token-builder.test.ts` (3/3), `refresh-token-validation.test.ts` (6/6), `refresh-rotation.test.ts` (2/2), `refresh-reuse-detection.test.ts` (4/4), `refresh-endpoint.test.ts` (3/3).

## 13. Remaining Findings

- **P1 — No token-family revocation on detected refresh-token reuse.** `revokeFamily()` exists but is never called; `rotateRefreshToken` never populates `familyId`/`parentTokenId`/`replacedById`, so family tracking is inert even if it were called. Verified live end-to-end (§8). **Must be fixed before this layer is safe to build Session Management on** — Session Management's own device/family listing and revocation semantics would inherit this same broken lineage data.
- **P2 — `detectRefreshTokenReuse`'s `'rotated'` vs `'revoked'` distinction is dead code** in real data (subsumed by the P1 fix once `replacedById`/`familyId` are correctly populated).
- **P2 — Legacy `issueRefreshToken`/standalone `verifyRefreshToken`** (no `organizationId`, no `jti`, no persistence check) remain exported and unused in production; latent risk if ever wired into a real path, not currently exploitable.
- **P2 — Weak/default-secret detection for `JWT_REFRESH_SECRET`** shares the same narrow exact-match gap already flagged for the access secret.
- **P2 — Rotation race condition under concurrent redemption** could not be verified live without a real database; flagged as open, not confirmed.
- **P2 — Test-suite env-bootstrap fragility** now affects ≥4 files deterministically; not a Refresh-layer or Docker issue, but undermines trust in `npm run test` as a regression signal going forward.
- **Not a defect — process note:** `refresh-token-persistence.test.ts`'s one failure is a stale assertion overtaken by the (intended) Rotation phase; `auth-module.test.ts`'s two failures remain confirmed Docker/PostgreSQL-environmental.

## 14. Final Decision

One P1 remains (§8, §13): reuse detection produces no remediation action, verified live against the real service code. Per the review's own decision rule, any remaining P1 requires rejection regardless of how solid the rest of the layer is (and the rest — configuration, builder, persistence, validation, rotation atomicity, endpoint composition and error contract — is solid, well-tested, and independently verified live in this review).

**REFRESH REVIEW: REJECTED**
