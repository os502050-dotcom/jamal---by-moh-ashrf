# Server V2 Web Authentication Contract

## Session strategy

Server V2 uses one web-session strategy: a short-lived bearer access token plus a rotating refresh token. The access token is returned in JSON and kept in frontend memory. The refresh token is stored only in the host-scoped `jamal_refresh` cookie and is never returned in response JSON. Refresh records are persisted as SHA-256 hashes in the existing `RefreshToken` table.

The access token contains minimal identity (`userId`, `organizationId`, `sessionId`, token type and standard JWT metadata). Effective permissions are loaded from the authoritative RBAC resolver through `/auth/me`; the web client must never infer authorization from role names.

## Common envelope

Successful responses use:

```json
{"data":{},"meta":{"requestId":"uuid"},"error":null}
```

Errors use the same envelope with `data: null` and a stable `error.code`. JWT, Prisma, token, cookie and stack details are never returned.

## Endpoints

### `POST /api/v2/auth/login`

Strict JSON body:

```json
{"organization":"tenant-slug","email":"user@example.com","password":"secret"}
```

Success `200` data:

```json
{
  "authenticated": true,
  "accessToken": "short-lived-jwt",
  "accessTokenExpiresIn": "15m",
  "session": {"id":"uuid","expiresAt":"ISO-8601"},
  "user": {
    "id":"uuid","organizationId":"uuid","email":"user@example.com",
    "fullName":"User Name","status":"APPROVED","mustChangePassword":false
  },
  "organization":{"id":"uuid","name":"Organization"}
}
```

Login creates the hashed refresh-session record before recording `LOGIN_SUCCESS`. Invalid tenant, password, locked, disabled or deleted accounts receive the generic `AUTH_INVALID_CREDENTIALS` response. Login is rate limited.

### `GET /api/v2/auth/me`

Requires `Authorization: Bearer <accessToken>`. Success `200` data:

```json
{
  "user":{"id":"uuid","organizationId":"uuid","email":"user@example.com","fullName":"User Name","status":"APPROVED","mustChangePassword":false},
  "organization":{"id":"uuid","name":"Organization"},
  "permissions":["view_dashboard"],
  "session":{"id":"uuid"}
}
```

The endpoint checks the active user, active organization, and referenced non-revoked session, then resolves effective permissions from tenant-scoped role grants and direct GRANT/REVOKE overrides. It returns no role-based authorization shortcut, password data, token hash or raw token.

### `POST /api/v2/auth/refresh`

The body must be an empty object. The request must include credentials/cookies and `x-csrf-token` matching the readable `jamal_csrf` cookie. The server reads `jamal_refresh`, atomically claims and revokes the old record, creates a child record in the same token family, and replaces both cookies.

Success `200` data:

```json
{
  "accessToken":"new-short-lived-jwt",
  "accessTokenExpiresIn":"15m",
  "session":{"id":"new-session-uuid","expiresAt":"ISO-8601"}
}
```

The old refresh token cannot rotate twice. Replay or a concurrent second claim triggers token-family remediation and a generic `AUTH_REFRESH_TOKEN_INVALID` response.

### `POST /api/v2/auth/logout`

The body must be empty and the same double-submit CSRF contract applies. The refresh cookie identifies the current session; the operation revokes it when present and is otherwise idempotent. Both cookies are cleared on success and on rejected attempts.

### `POST /api/v2/auth/logout-all`

Requires a valid bearer access token. It revokes every active refresh session for the authenticated tenant/user and clears the current browser cookies. Response data is `{ "loggedOutAll": true, "revokedCount": number }`.

## Cookie and CSRF semantics

| Cookie | HttpOnly | SameSite | Secure | Path | Purpose |
| --- | --- | --- | --- | --- | --- |
| `jamal_refresh` | yes | Strict | required in production via `COOKIE_SECURE=true` | `/api/v2/auth` | rotating refresh credential |
| `jamal_csrf` | no | Strict | same policy | `/` | double-submit value readable by protected application pages |

Cookies are host scoped because no Domain attribute is set. The frontend must send `credentials: "include"` for login, refresh and logout and copy `jamal_csrf` into `x-csrf-token` for refresh/logout. Server CORS uses an explicit `CORS_ORIGINS` allowlist with `credentials: true`; wildcard origins are not supported.

Default lifetimes are `JWT_ACCESS_EXPIRES_IN=15m` and `JWT_REFRESH_EXPIRES_IN=30d`. Deployment must supply strong, distinct JWT secrets and set `COOKIE_SECURE=true` behind HTTPS.

## Error codes

| Condition | HTTP | Code |
| --- | ---: | --- |
| Missing bearer credential | 401 | `AUTHENTICATION_REQUIRED` |
| Invalid access token | 401 | `AUTH_ACCESS_TOKEN_INVALID` |
| Expired access token | 401 | `AUTH_ACCESS_TOKEN_EXPIRED` |
| Invalid, expired, revoked or replayed refresh | 401 | `AUTH_REFRESH_TOKEN_INVALID` |
| Revoked/missing current session | 401 | `AUTH_SESSION_REVOKED` |
| Inactive/deleted user or tenant | 401 | `AUTH_USER_INACTIVE` |
| Invalid CSRF proof | 403 | `AUTH_CSRF_INVALID` |
| Missing permission | 403 | existing authorization error contract |
| Strict schema validation | 422 | existing validation error contract |
| Rate limit | 429 | `RATE_LIMITED` |

## Frontend boot and retry sequence

1. Keep the access token in memory only; never LocalStorage, SessionStorage, IndexedDB, URL parameters or logs.
2. After login, retain the returned access token and call `/auth/me` to load the authoritative user, organization and effective permissions.
3. On a single `AUTH_ACCESS_TOKEN_EXPIRED`, call `/auth/refresh` once with credentials and CSRF header, replace the in-memory access token, then retry the original idempotent request once.
4. Serialize concurrent refresh attempts in the client. Never retry refresh recursively.
5. On refresh failure, clear all in-memory auth state and transition to unauthenticated.
6. Logout calls `/auth/logout`; logout-all calls `/auth/logout-all`. Client state is cleared regardless of an idempotent logout response.

## Security prohibitions and compatibility

- Never expose, read or persist the refresh token in JavaScript.
- Never send a refresh token in JSON, query strings or authorization headers.
- Never use a Firebase token as a Server V2 bearer token.
- Never derive permissions from a role label or cached navigation state.
- Never log credentials, cookies, authorization headers, JWTs or token hashes.
- Password change/reset revokes sessions according to the existing auth policy.

No Prisma change or migration is required: the existing additive `RefreshToken` model already supplies tenant/user scope, hash, expiry, revocation, family lineage, last use and reuse-detection metadata. Legacy Firebase authentication may coexist temporarily, but it is not part of this contract and cannot mint Server V2 credentials.
