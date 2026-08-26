# JWT Layer — Post-Remediation Closure Review

Independent closure review by the same reviewer who issued `JWT REVIEW: REJECTED`. Scope is narrow: verify that `JWT LAYER REMEDIATION: PASSED` actually closed the two P1 findings (P1-1 JWT Unification, P1-2 Error Normalization) and re-check the P2 Fail-Fast Configuration claims. No full re-review was performed, no code was modified, and Refresh Tokens/Sessions work was not started.

## 1. Previous Findings

From the prior independent review (`JWT REVIEW: REJECTED`):

- **P1-1 — Dual Access Token systems.** `issueAccessToken` (old, no `jti`, `env.JWT_ACCESS_SECRET`/`env.JWT_ACCESS_TTL`) and `createAccessToken`/`verifyAccessToken` (new, requires `jti`) were two independent, incompatible signing/claim contracts. A token from one system could fail against the other's verifier.
- **P1-2 — Raw config errors leaking.** `verifyAccessToken(token, configuration = loadJwtConfiguration())` evaluated its default parameter outside the function's internal `try/catch`, so a JWT configuration failure (e.g. missing `JWT_ISSUER`) threw the raw message `JWT issuer is required` instead of the normalized `Invalid access token` contract.
- **P2 — Fail-Fast Configuration gap.** `src/config/env.ts` did not validate `JWT_SECRET`, `JWT_ACCESS_EXPIRES_IN`, or `JWT_ALGORITHM` at all, and `JWT_ISSUER`/`JWT_AUDIENCE` were `.optional()`, so invalid JWT configuration was only discovered lazily on the first token operation instead of at boot.

## 2. JWT Unification Verification (P1-1)

Code review of `server-v2/src/auth/jwt.ts` confirms `issueAccessToken(subject)` is now a compatibility wrapper: it calls `createAccessToken({ userId, organizationId }, configuration)` with an explicit `env.*`-sourced configuration, rather than building a token independently. It no longer bypasses `jti` generation, since `createAccessToken` always sets `jwtid: randomUUID()`.

This was tested live (not just read), by calling both entry points directly against the same in-process module and inspecting the signed payloads and cross-verification:

```
issueAccessToken payload keys: aud, exp, iat, iss, jti, organizationId, sub, tokenType, userId
createAccessToken payload keys: aud, exp, iat, iss, jti, organizationId, sub, tokenType, userId
issueAccessToken has jti: true  (988167d5-...)
createAccessToken has jti: true (b383992c-...)
verifyAccessToken(issueAccessToken token)  => OK, tokenType: 'access', jti present
verifyAccessToken(createAccessToken token) => OK, tokenType: 'access', jti present
```

Both entry points produce an identical claim shape (same issuer, audience, algorithm, `jti`, and required claims), and a token from either is accepted by `verifyAccessToken`. This also reproduces cleanly in the automated suite: `foundation.test.ts`'s `rejects refresh token as access and wrong algorithm` test (the one that previously exercised this exact interaction) now passes, and `access-token-builder.test.ts` / `access-token-validation.test.ts` (which exclusively use `createAccessToken`/`verifyAccessToken`) continue to pass unchanged.

The old, independent `issueRefreshToken` / `verifyRefreshToken` / internal `verify()` / `baseOptions()` code in the same file still exists, but it is the **refresh-token** path, explicitly out of scope for this review (Refresh Tokens have not started), and is not a second **access**-token system. The task's own acceptance condition — "removed **or** became a genuine wrapper" — is satisfied by the wrapper outcome.

**P1-1: CLOSED.**

## 3. Error Normalization Verification (P1-2)

Code review confirms the fix: `verifyAccessToken`'s signature changed from a default-parameter expression to `suppliedConfiguration?: JwtConfiguration`, and `const configuration = suppliedConfiguration ?? loadJwtConfiguration();` is now the first statement inside the function's own `try { ... } catch { throw new Error('Invalid access token'); }` block — the exact root cause identified in the prior review (JS/TS evaluates default-parameter expressions outside the function body's `try/catch`) is fixed.

This was tested live for every case the task requires:

```
missing-config (JWT_ISSUER unset, no supplied config) => Invalid access token
wrong-signature                                        => Invalid access token
wrong-issuer                                            => Invalid access token
wrong-audience                                          => Invalid access token
expired token                                           => Invalid access token
malformed token                                         => Invalid access token
```

All six cases return exactly the normalized `Invalid access token` message — no raw config or `jsonwebtoken` error text leaks through `verifyAccessToken`. `foundation.test.ts`'s previously-failing case (raw `Error: JWT issuer is required` leak) now passes cleanly with no raw error surfacing.

**P1-2: CLOSED.**

## 4. Fail-Fast Configuration Verification (P2)

`src/config/env.ts` now includes `JWT_ACCESS_SECRET` (renamed from the old ad-hoc split; `.min(32)`), `JWT_ISSUER` and `JWT_AUDIENCE` as required (`.min(1)`, no longer `.optional()`), `JWT_ACCESS_EXPIRES_IN` (`.default('15m')`), and `JWT_ALGORITHM` (`enum(['HS256','HS384','HS512'])`, `.default('HS256')`). The schema is parsed eagerly at module import (`export const env = schema.parse(process.env)`), so any import of `env.ts` — which `jwt.ts` performs unconditionally — fails at process start, not on first request.

Verified live: importing `env.ts` with `JWT_ISSUER`/`JWT_AUDIENCE` unset throws a `ZodError` at import time, before the module is usable. Confirmed Issuer/Audience are no longer optional.

Two gaps remain, both verified live, both narrower than the closed P1s:

- **`JWT_ACCESS_EXPIRES_IN` has no format check in `env.ts`.** Booting with `JWT_ACCESS_EXPIRES_IN=banana-not-a-duration` succeeds — `env.ts` only requires a string. `loadJwtConfiguration()`'s own regex (`/^\d+(s|m|h|d)$/`) still catches it, but only lazily, on first token operation — the exact "fails early instead of waiting for the first JWT request" property this section is meant to guarantee is not fully met for this one field.
- **`JWT_ACCESS_SECRET`'s weak/default-value check is length-only in `env.ts`.** Booting with `JWT_ACCESS_SECRET=replace_me_with_a_long_random_value` (the literal `.env.example` placeholder, 36 characters) succeeds at boot. `loadJwtConfiguration()`'s `DEFAULTS` set (`replace_me`, `change_me`, `secret`, `default`) only rejects exact (case-insensitive) matches, and this placeholder does not exactly match any of them, so neither system currently catches an operator who copy-pastes `.env.example` without editing the secret.

Algorithm and secret-length rejection were confirmed working (`JWT_ALGORITHM=none` and `JWT_SECRET` under 32 chars both throw, per the pre-existing `jwt-config.test.ts` assertions and this review's own probing).

**P2: substantially closed; two narrow residual gaps remain (see §7).**

## 5. Environment Verification

`server-v2/.env.example` was read in full. It now documents `JWT_ACCESS_EXPIRES_IN=15m` and `JWT_ALGORITHM=HS256` alongside the pre-existing JWT variables, matching the remediation report's claim. No real secrets are present — all values are placeholders (`replace_me...`, example hosts/domains). This satisfies the stated requirement, subject to the weak-secret observation in §4/§7 (the placeholder itself would silently pass both validation layers if left unedited).

## 6. Regression Results

Ran the full sequence from `server-v2/`: `npm ci`, `npm run typecheck`, `npm run lint`, `npm run test`, `npm run build`.

- `npm ci` — succeeded (Prisma client generated, 246 packages installed).
- `npm run typecheck` — passed, no errors.
- `npm run lint` — passed, no errors.
- `npm run build` — passed, no errors.
- `npm run test` — **2 of 19 test files failed** (52 passed, 2 failed, 1 skipped of 55 tests):

  1. **`tests/auth-module.test.ts`** — 2 of 5 tests failed:
     - `keeps login route contract validation safe`: expected `[401, 501]`, got `500`.
     - `returns a safe 501 contract after valid authentication for disabled me workflow`: expected `501`, got `500`.

     Both were traced past the HTTP layer directly into the service methods (`AuthService.me`, `AuthService.login`), bypassing the generic 500 envelope to inspect the real underlying exception. Both throw `PrismaClientInitializationError: Can't reach database server at localhost:5433` — Docker Desktop is unavailable in this environment (consistent with every prior review in this chain). **Classification: Docker/PostgreSQL-environmental, not JWT-layer.** Note: the remediation report attributes these to stale `/me`-then-implemented and status-contract expectations; the live root cause is actually the unreachable database, but the conclusion — these are not JWT/token-compatibility failures — is correct either way. In both cases the response body returned the generic `{"error":{"code":"INTERNAL_ERROR"}}` envelope with no sensitive detail leaked, so the shared error handler's fail-safe behavior held even under this failure.

  2. **`tests/jwt-config.test.ts`** — entire suite failed to collect (0 tests ran), reproducible in isolation:
     ```
     ZodError: JWT_ISSUER Required, JWT_AUDIENCE Required
       at src/config/env.ts:24 (schema.parse)
       at src/auth/jwt.ts:3 (import env)
     ```
     This file sets `DATABASE_URL`/`JWT_ACCESS_SECRET`/`JWT_REFRESH_SECRET` before dynamically importing `../src/auth/jwt.js`, but never sets `JWT_ISSUER`/`JWT_AUDIENCE`. Before this remediation, `env.ts` did not require those two variables, so the omission was harmless. After the P2 change (`JWT_ISSUER`/`JWT_AUDIENCE` now required), and because `jwt.ts` unconditionally imports `env.ts` (for the legacy `issueAccessToken`/`issueRefreshToken` code path), importing `jwt.ts` now crashes this test file at collection time. **Classification: JWT-layer-caused (a direct side effect of the P2 remediation), not Docker/PostgreSQL-environmental**, and not disclosed in the remediation report, which states "JWT builder, validator, middleware, and foundation JWT tests pass" without qualification. This is a test-bootstrap defect, not a production defect — production always supplies `JWT_ISSUER`/`JWT_AUDIENCE` per the now-mandatory schema — but it means `loadJwtConfiguration`'s own dedicated unit tests (valid config, missing `JWT_SECRET`/`JWT_ISSUER`/`JWT_AUDIENCE`, invalid expiration, unsupported algorithm) currently execute zero times in CI. This review independently re-verified that exact behavior live (§3–4) to compensate, but the automated coverage gap itself is real and unresolved.

  All previously-passing JWT-specific suites remain green: `access-token-builder.test.ts` (3/3), `access-token-validation.test.ts` (8/8), `authentication-middleware.test.ts` (6/6), `auth-me.test.ts` (2/2), `foundation.test.ts` (7/7, including the specific test that previously leaked the raw config error).

## 7. Remaining Findings

No P0 or P1 findings remain. All findings below are P2, none block Refresh Token work from starting:

- **P2 — `tests/jwt-config.test.ts` fails to collect (regression introduced by the P2 remediation).** Root cause: the test never sets `JWT_ISSUER`/`JWT_AUDIENCE` before importing `jwt.ts`, which now transitively requires them via `env.ts`'s eager parse. Fix is mechanical (add the two env vars to the file's existing bootstrap line, matching the pattern already used in `auth-module.test.ts` and `foundation.test.ts`), but it is currently broken and should be fixed before it is relied on again.
- **P2 — `JWT_ACCESS_EXPIRES_IN` is not format-validated in `env.ts`.** A malformed value passes boot and only fails lazily on first token issuance/verification, partially undermining the "fails early" guarantee for this field specifically.
- **P2 — `JWT_ACCESS_SECRET`'s weak/default-value rejection is length-only in `env.ts`; `loadJwtConfiguration`'s `DEFAULTS` set is exact-match only.** The literal, unedited `.env.example` placeholder secret (`replace_me_with_a_long_random_value`) passes both validation layers at boot, despite being an obviously-unreplaced placeholder.
- **Not a code defect — process note:** `tests/auth-module.test.ts`'s two failures are Docker/PostgreSQL environmental (§6) and were already present before this remediation; they are unrelated to JWT correctness and do not need to be fixed as part of the JWT layer.

## 8. Final Decision

P1-1 and P1-2 are both closed and independently verified live, not just by re-reading the remediation report's claims. All regression failures were individually traced to their true root cause: two are confirmed Docker/PostgreSQL-environmental (pre-existing, unrelated to JWT), and one (`jwt-config.test.ts`) is a real but P2-level test-bootstrap regression caused by the P2 fail-fast hardening — it does not affect production runtime behavior, and the behavior it was meant to cover was independently re-verified live in this review. No P0 or P1 remains.

**JWT REVIEW: APPROVED WITH MINOR OBSERVATIONS**
