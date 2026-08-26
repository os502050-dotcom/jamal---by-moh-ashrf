# Password Change — Final Closure Review

Same independent reviewer who issued `PASSWORD CHANGE REVIEW: REJECTED`. This is a narrow closure review of `PASSWORD POLICY ERROR REMEDIATION: PASSED` only — not a full re-review of the Password Change layer. No code was modified. Password Reset/Authorization were not started.

## 1. Previous P1

`PasswordPolicyError` (thrown by `validateNewPasswordPolicy`/`assertPasswordPolicy` in `src/auth/password.ts`) extended plain `Error`, not `HttpError`. The shared `errorHandler` only recognized `ZodError`, one `SyntaxError` subtype, `HttpError` instances, and `PrismaClientKnownRequestError` — everything else fell through to a generic `500 INTERNAL_ERROR`. Verified live in the prior review: `POST /api/v2/auth/password/change` with a correct current password and a policy-violating new password returned `500 INTERNAL_ERROR` instead of the documented policy-reason-code contract.

## 2. Verification

`src/auth/password.ts` now defines:
```ts
export class PasswordPolicyError extends HttpError { constructor(public readonly reasons: string[]) { super(422, 'The new password does not meet the password policy', 'AUTH_PASSWORD_POLICY_VIOLATION', reasons); this.name = 'PasswordPolicyError'; } }
```
`HttpError` (`src/middleware/http-error.ts`) now also carries a `details: unknown[] = []` field, and `errorHandler` (`src/middleware/errors.ts`) now forwards it: `res.status(error.status).json(body(req, error.code, error.message, error.details))`. `PasswordPolicyError` is therefore a genuine `HttpError` subclass — the shared error handler's existing `instanceof HttpError` branch now correctly recognizes it, with no special-casing needed. **PasswordPolicyError is now correctly part of the error contract.**

## 3. HTTP Contract

Verified live against the real `POST /api/v2/auth/password/change`, through the real Express router (`createAuthRouter`), the real `authenticate` middleware, the real `AuthService.changePassword()`, and the real `errorHandler` — with a correct `currentPassword` and a policy-violating `newPassword`:

```
status: 422
body: {
  "data": null,
  "meta": { "requestId": "4e333f95-c7b5-49b8-9fa8-4826239aedf8" },
  "error": {
    "code": "AUTH_PASSWORD_POLICY_VIOLATION",
    "message": "The new password does not meet the password policy",
    "details": ["PASSWORD_REQUIRES_UPPERCASE","PASSWORD_REQUIRES_NUMBER"]
  }
}
```

Correct HTTP status (422), correct error code, `requestId` present, and safe/typed reason codes in `details` (matching exactly the rules the submitted password actually violated — no password value, hash, or stack trace present anywhere in the body). **No `500 INTERNAL_ERROR` — the original defect is closed.**

## 4. Mutation Safety

Verified live, same request as §3, with the repository's mutating methods instrumented: only `findUserPasswordForVerification` was called. `updateUserPasswordHash` and `revokeSessionsAfterPasswordChange` were **not** invoked. The stored password hash was confirmed unchanged after the request, and no session record was touched. `changePassword()`'s existing ordering (`verifyCurrentPassword` → `validateNewPasswordPolicy` → `updatePasswordHash` → `revokeSessionsAfterPasswordChange`, each unguarded by its own try/catch) means the thrown `PasswordPolicyError` still stops execution at exactly the same point it did before the fix — only its handling downstream, in the shared error handler, changed. **No mutation occurs on policy failure.**

Regression checks, also run live through the same real router/middleware/service:

- **Happy path unaffected:** correct current password + valid new password → `200 { passwordChanged: true }`; call order `findUserPasswordForVerification → updateUserPasswordHash → revokeSessionsAfterPasswordChange`; hash actually changed and verified against the new raw password; the caller's own session was revoked while a session belonging to a different organization/user was left untouched.
- **Wrong current password unaffected:** → `401 AUTH_CURRENT_PASSWORD_INVALID`; only the verification lookup was called; hash unchanged.
- **Missing authentication unaffected:** no `Authorization` header on the same policy-violating body → `401 AUTHENTICATION_REQUIRED`, confirming the fix didn't loosen the authentication requirement.
- **Session revocation and password hash update, as standalone units, are untouched by this remediation** — the fix is scoped entirely to the `PasswordPolicyError` class definition and the shared `HttpError`/`errorHandler` `details` plumbing; neither `updatePasswordHash()` nor `revokeSessionsAfterPasswordChange()` nor their repository calls were modified.

## 5. Tests

`tests/password-change-policy-error.test.ts` (2/2 passing) constructs a minimal synthetic Express app that wires only the real `errorHandler` and a throwaway route that directly does `next(new PasswordPolicyError([...]))`. It correctly proves the `errorHandler` itself now maps `PasswordPolicyError` to `422`/`AUTH_PASSWORD_POLICY_VIOLATION`/`details`/`requestId`, and that no raw password value leaks into the response.

This test does **not**, however, go through the real `createAuthRouter`, the real `authenticate` middleware, or a real `AuthService.changePassword()` call — it bypasses the router/service entirely and injects the error directly into a synthetic route. Per the review's explicit requirement to confirm the test "يمر عبر Router الحقيقي، Middleware الحقيقي، Shared Error Handler الحقيقي — وليس استدعاء Service فقط," this shipped test only satisfies the "real Shared Error Handler" part; it does not exercise the real router or real service. This is the same category of gap flagged in the prior full review (§9 of `password-change-independent-review.md`) and remains open. It does not block this closure, since the actual end-to-end behavior was independently verified live in §3–4 above using the real router, real middleware, and real service — but the automated suite still does not lock that in. **P2, carried forward, not blocking.**

## 6. Final Decision

The sole P1 that caused the prior rejection — `PasswordPolicyError` unreachable by the shared error handler, producing a raw 500 instead of the documented policy contract — is fully closed and verified live through the real router, real middleware, and real service. No mutation occurs on policy failure. The happy path, wrong-current-password path, session revocation, and hash update are all unaffected. No new P1 was found. The one remaining item — the new test's HTTP coverage bypasses the real router/service rather than exercising them — is a P2 test-coverage gap, not a functional or security defect, since the real behavior was independently confirmed live in this review.

**PASSWORD CHANGE REVIEW: APPROVED WITH MINOR OBSERVATIONS**
