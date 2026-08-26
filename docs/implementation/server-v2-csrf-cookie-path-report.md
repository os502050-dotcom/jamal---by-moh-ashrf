# Server V2 CSRF Cookie Path Correction Report

## Root Cause

The double-submit CSRF design requires browser JavaScript to read `jamal_csrf` and copy its value into `x-csrf-token` for refresh and logout. The cookie was issued with `Path=/api/v2/auth`. Browser cookie path matching therefore hid it from protected application documents such as `/dashboard`, making session restore, refresh and logout impossible from those pages.

The refresh credential itself was not affected: `jamal_refresh` is HttpOnly and is sent automatically to `/api/v2/auth` endpoints.

## Cookie Contract Before

Both cookies inherited one base policy:

| Cookie | Path | HttpOnly | SameSite | Secure |
| --- | --- | --- | --- | --- |
| `jamal_refresh` | `/api/v2/auth` | yes | Strict | controlled by `COOKIE_SECURE` |
| `jamal_csrf` | `/api/v2/auth` | no | Strict | controlled by `COOKIE_SECURE` |

Although the CSRF cookie was not HttpOnly, its Path prevented application pages outside `/api/v2/auth` from reading it.

## Cookie Contract After

Cookie policies are now intentionally separated:

| Cookie | Path | HttpOnly | SameSite | Secure |
| --- | --- | --- | --- | --- |
| `jamal_refresh` | `/api/v2/auth` | yes | Strict | controlled by `COOKIE_SECURE`; required in production |
| `jamal_csrf` | `/` | no | Strict | controlled by `COOKIE_SECURE`; required in production |

Cookie clearing uses exactly the same Path, HttpOnly, SameSite and Secure attributes as issuance, preventing stale cookies. The official web-auth contract was updated to document `jamal_csrf` as `Path=/`.

## Security Review

- The sensitive refresh token remains HttpOnly and narrowly scoped to auth endpoints.
- Only the random double-submit CSRF value is readable across application paths; it is not an authentication credential by itself.
- SameSite remains `Strict` for both cookies.
- Secure remains environment controlled and was verified enabled in HTTP tests. Production still requires `COOKIE_SECURE=true` and HTTPS.
- Host-only behavior is unchanged because no Domain attribute was added.
- Constant-time cookie/header comparison is unchanged.
- Refresh rotation, JWTs, session persistence, effective permissions, schemas, database models and API response shapes were not modified.
- A request without the matching header still fails closed with `AUTH_CSRF_INVALID`.

## Tests

The real auth router HTTP tests now verify:

- login issues both cookies;
- `jamal_refresh`: `Path=/api/v2/auth`, HttpOnly, Secure, SameSite=Strict;
- `jamal_csrf`: `Path=/`, not HttpOnly, Secure, SameSite=Strict;
- refresh rejects a missing CSRF header;
- refresh succeeds with the cookie value copied to `x-csrf-token`;
- logout succeeds with the protected CSRF request;
- logout clears both cookies using their respective original policies.

Focused auth/HTTP result: 16 passed across 5 files.

## Verification

| Command | Result |
| --- | --- |
| focused Auth/HTTP Vitest command | PASSED — 16/16 |
| `npm test -- --reporter=dot` | PASSED — 602 passed, 0 failed, 1 skipped |
| `npm run typecheck` | PASSED |
| `npm run lint` | PASSED |
| `npm run build` | PASSED |

The single skipped test is the pre-existing opt-in live database integration test and is unrelated to the cookie correction. No regression was detected.

## Final Decision

`SERVER V2 CSRF COOKIE PATH: COMPLETED`
