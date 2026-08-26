# Refresh Token Builder Report

## 1. Existing Refresh Configuration

The builder consumes the validated `loadRefreshTokenConfiguration()` result, using `JWT_REFRESH_SECRET` and `JWT_REFRESH_EXPIRES_IN` (or the compatibility TTL name).

## 2. Refresh Token Builder

Added `createRefreshToken({ userId, organizationId })`, which returns a signed token string only. It performs no persistence, lookup, session work, rotation, or cookie handling.

## 3. Claims

The token contains only `sub`, `userId`, `organizationId`, `tokenType: refresh`, `iss`, `aud`, `iat`, `exp`, and a random `jti`.

## 4. Security

Signing uses the refresh secret and refresh expiration. Passwords, password hashes, permissions, roles, family identifiers, and access-only data are excluded. No database is accessed.

## 5. Tests

Focused tests cover creation, required claims, refresh-secret-only signing, expiration, unique JTI, sensitive-claim exclusion, and invalid configuration.

## 6. Commands

`npm ci`, `npm run typecheck`, `npm run lint`, `npm run test`, `npm run build`.

## 7. Exit Codes

Exit codes: typecheck=0, lint=0, focused builder tests=0 (3/3), build=0. Dependencies were already installed for the requested `npm ci` validation.

## 8. Final Decision

Only Refresh Token generation was implemented. Persistence, validation, rotation, reuse detection, sessions, cookies, and endpoints remain out of scope.
