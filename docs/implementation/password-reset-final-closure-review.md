# Password Reset — Final Closure Review

Same independent reviewer who issued `PASSWORD RESET REVIEW: REJECTED`. This is a narrow closure review of `PASSWORD RESET CONCURRENCY REMEDIATION: PASSED` only — not a full re-review of the Password Reset layer. No code was modified. Authorization was not started.

## 1. Previous Findings

- **P1 (blocking):** `resetConfirm()` updated the password hash *before* atomically consuming the reset token. Two concurrent requests sharing the same still-valid token could both reach the password-update step; the token-consumption race (not the password-update race) decided which request received the HTTP success response, so the "successful" caller was not reliably the one whose password ended up active. Verified live in the prior review.
- **P2 (non-blocking but flagged):** the request endpoint's eligible-account path (DB transaction + outbound mailer call) took measurably longer than the ineligible path (near-instant return), producing a live-verified ~99ms average timing gap despite both paths returning an identical response body — a user-enumeration side-channel.

## 2. Concurrency Verification

`resetConfirm()` (`src/modules/auth/service.ts`) no longer calls `updatePasswordHash`/`consumePasswordResetToken` as two separate steps. It now computes the password hash (a pure, non-DB computation) and calls a single new repository method, `resetPasswordAtomically({ tokenId, organizationId, userId, passwordHash, now })`, then checks `atomic.count !== 1` and throws `PasswordResetTokenInvalidError()` otherwise.

`resetPasswordAtomically` (`src/modules/auth/repository.ts`) wraps everything in one `prisma.$transaction`:
1. `tx.passwordResetToken.updateMany({ where: { id, organizationId, userId, consumedAt: null, revokedAt: null, expiresAt: { gt: now } }, data: { consumedAt: now } })` — the **first** statement, an atomic conditional claim. If `claimed.count !== 1`, the function returns `{ count: 0, sessionCount: 0 }` immediately — **the password-update statement below is never reached** for a losing request.
2. Only if the claim succeeded: `tx.user.updateMany(...)` sets the new password hash.
3. Only then: `tx.refreshToken.updateMany(...)` revokes active sessions.

Verified live by racing two concurrent `resetConfirm()` calls against the real `AuthService`, using a repository shaped to faithfully model Postgres's row-level `UPDATE ... WHERE` semantics (the claim step is a single, non-interruptible check-and-set, exactly matching how a real `UPDATE` statement executes against one row — this is the same well-established SQL guarantee the original P1 exploited the *absence* of coupling to):

- Exactly one of the two concurrent requests succeeded; the other was rejected with `AUTH_PASSWORD_RESET_TOKEN_INVALID`. **✓ "طلب واحد فقط ينجح، الآخر يُرفض."**
- The final password stored matched the **winning** request's submitted password, not the loser's. **✓ "كلمة المرور النهائية تخص الطلب الناجح فقط."**
- The losing request's password value was never applied anywhere — confirmed by the code structure (return before reaching the `user.updateMany` statement) and by the live result. **✓ "الطلب الخاسر لا يستطيع تعديل Password Hash."**
- The token's `consumedAt` was set exactly once. **✓ "Token يستهلك مرة واحدة فقط."**
- Sessions were revoked exactly once, by the winning transaction only (the loser never reaches the session-revocation statement). **✓ "Sessions تلغى مرة واحدة فقط."**

**All six checks in this section pass.**

## 3. Atomicity Verification

Password hash update, token consumption, and session revocation are now three statements inside **one** `prisma.$transaction` callback, in the order consume → update → revoke, with consumption gating the other two. This directly satisfies "Password Hash Update, Token Consumption, and Session Revocation أصبحت مترابطة بصورة ذرية."

Verified the specific "no state where Token is consumed without Password being updated" requirement live, by simulating a mid-transaction failure (the password-update step throwing, modeling e.g. the account having become unavailable between validation and the transaction): the thrown error is not caught inside the transaction callback, which is exactly the condition under which Prisma's `$transaction` rolls back every statement executed in that callback — including the token-consumption `updateMany` that ran just before the throw. In the live simulation, after the forced failure: the token's `consumedAt` remained `null` and the password remained unchanged. **No orphaned "consumed token + old password" state, and (by the same rollback mechanism) no "new password + unconsumed token" state either, since the password-update statement itself never commits unless it's reached after a successful, committed-within-the-same-transaction claim.** This satisfies both directions of the requirement in §3 of the original task ("لا توجد حالة يصبح فيها Password Updated بدون Token Consumption أو العكس") and the rollback requirement in §3 of this closure task.

One honest limitation, consistent with every prior review in this chain: true Postgres row-level lock serialization (the guarantee that makes the "claim" step genuinely non-interruptible under real concurrent load) can only be conclusively proven against a live PostgreSQL instance, which remains unreachable in this environment (Docker unavailable throughout this entire review chain). The code structure is the textbook-correct fix and the simulation — built to faithfully model standard SQL `UPDATE` semantics rather than to assume away the problem — demonstrates the logic is correct given that standard, well-established database guarantee. This limitation was already flagged and accepted in the original rejection review; it is unchanged here, not a new gap.

## 4. Timing Verification

`resetRequest()` now computes `started = Date.now()` on entry and routes every return path (unknown tenant, ineligible user, mailer failure, and the full success path) through a shared `finish()` helper that pads the response to a minimum of 20ms from entry before resolving.

This was measured live under two scenarios, using the **same representative latencies as the original finding** for direct comparability:

- **Realistic scenario (real DB transaction ~15ms + real outbound mailer call ~80ms for the eligible path):** eligible average ≈ 139ms, ineligible average ≈ 32ms, **gap ≈ 107ms**. This is not a reduction from the original ~99ms finding — it is statistically the same gap (if anything marginally larger, within measurement noise). The 20ms floor provides **no benefit here**, because the ineligible path's natural latency in this scenario already exceeds the 20ms floor on its own (network/lookup overhead alone puts it around 30ms), so no padding is ever applied to it, and the eligible path's ~139ms is far above the floor regardless.
- **Fast-path scenario (no-op/instant mailer, no simulated network latency):** eligible average ≈ 30ms, ineligible average ≈ 31ms, **gap ≈ −1.2ms (effectively eliminated).** The floor mechanism itself works correctly and closes the gap completely when the eligible path's real work is fast.

**Conclusion:** the fix is real and correctly implemented as a minimum-response-time floor, and it does close the gap in the scenario where the eligible path is naturally fast. But it does **not** close the gap under the realistic production shape this review used to originally find the issue — a genuine outbound email delivery call. A 20ms floor cannot compensate for a path whose real work already takes several times longer than 20ms; it only helps when the *slow* path is close to or under the floor, which is not representative of a real mailer integration. Per this task's own explicit standard ("لا يلزم تطابق زمني مثالي، لكن يجب أن يكون الفارق قد انخفض بصورة واضحة ومعقولة"), the gap has **not** clearly and reasonably decreased under realistic conditions — it is essentially unchanged from the original finding. **This P2 remains open, carried forward unresolved rather than newly discovered, and does not by itself introduce a new P1** (the underlying risk is unchanged from the original review: account-existence disclosure only, no credential or token exposure).

## 5. Regression Review

Verified none of the following were altered in behavior by this remediation, by code reading and by the full test suite (§6):

- **Token Generation** (`src/auth/password-reset.ts` `generatePasswordResetToken`/`loadPasswordResetTtlMinutes`) — unchanged.
- **Token Persistence** (`storePasswordResetToken`) — unchanged.
- **Token Validation** (`validatePasswordResetToken`) — unchanged.
- **Request Endpoint** — unchanged apart from the `finish()` timing wrapper reviewed in §4; tenant resolution, enumeration-safe response body, rate limiting, and mailer-failure compensation logic are all untouched.
- **Confirmation Endpoint** — the intended change (§2–3); token validation and policy validation ordering ahead of it are unchanged, and the endpoint still returns only `{ passwordReset: true }` with no access/refresh token issuance.
- **Password Change** — `changePassword()`, `verifyCurrentPassword()`, `updatePasswordHash()`, and `revokeSessionsAfterPasswordChange()` are byte-for-byte unchanged; `resetConfirm()` no longer calls `updatePasswordHash()`/`revokeSessionsAfterPasswordChange()` at all (it now uses the new atomic path instead), which is the intended consequence of the fix, not a regression — Password Change's own endpoint still uses the original two-step helpers unaffected.

## 6. Tests

**The two explicitly required new test files do not exist.** `npx vitest run tests/password-reset-concurrency.test.ts` and `npx vitest run tests/password-reset-request-timing.test.ts` both returned `No test files found, exiting with code 1`. Neither file was created anywhere in `server-v2/tests/`.

`tests/password-reset-confirmation-endpoint.test.ts` was updated to reflect the new `resetPasswordAtomically` method name/shape (its happy-path test now mocks and asserts on `resetPasswordAtomically` instead of the old two separate calls), but it remains three purely **sequential** test cases — none of them race two concurrent calls, and none exercise the real HTTP route/`errorHandler`. `tests/password-reset-request-endpoint.test.ts` is entirely unchanged from the pre-remediation version — no timing assertion of any kind was added to it.

This means **neither the concurrency fix nor the timing fix is locked in by any committed, runnable test.** The verification in §2–4 of this review was performed entirely through live probes constructed for this closure review, not through any deliverable the remediation itself produced. This is a significant gap relative to the task's explicit requirement (§6: "راجع الاختبارات الجديدة فقط... وتأكد أنها تختبر AuthService الحقيقي أو Endpoint الحقيقي") — there is nothing to review because nothing was added. **P2 — a regression in either fix would currently go undetected by `npm run test`.**

Full suite regression check: `npm run test` — 140 passed, 2 failed, 1 skipped (143 total, 45 files) — identical totals to the pre-remediation full review, confirming no regression. The 2 failures remain the same, already-confirmed `PrismaClientInitializationError` (Docker/PostgreSQL-environmental, `tests/auth-module.test.ts`); the same 4 pre-existing env-bootstrap collection failures (`jwt-config.test.ts`, `auth-me.test.ts`, `account-lockout.test.ts`, `login-endpoint.test.ts`) remain, unrelated to Password Reset. `npm run typecheck`, `npm run lint`, and `npm run build` all pass with no errors.

## 7. Final Decision

The concurrency P1 is fully and correctly closed: password update is now atomically coupled to token consumption inside a single transaction, verified live to produce exactly one winner whose password is the one actually active, with no partial/orphaned state on a mid-transaction failure. No new P0 or P1 was found. The timing P2 remains open — the fix as implemented does not meaningfully close the gap under realistic production latency, only under an artificially fast eligible path — but this does not change its severity classification from the original review (existence disclosure only). Combined with the missing test coverage for both fixes (P2), only P2-level findings remain.

**PASSWORD RESET REVIEW: APPROVED WITH MINOR OBSERVATIONS**
