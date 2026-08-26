# Access Token Validation Report

## 1. Existing JWT Layer

The existing JWT module now exposes `verifyAccessToken`, without adding middleware or request authentication wiring.

## 2. Validation Flow

The function verifies the signature using the configured secret and restricts the accepted algorithm to the configured algorithm. It validates issuer, audience, expiration, and the required access-token claims (`sub`, `userId`, `organizationId`, `tokenType`, `jti`, `iat`, `exp`).

## 3. Security Checks

All verification failures map to the single `Invalid access token` error. No database access, session creation, authentication-context mutation, refresh token, cookie, or authorization behavior is performed. The returned value contains only the limited identity contract.

## 4. Tests

Focused tests cover valid tokens, invalid signatures, issuer/audience mismatch, expiration, unsupported algorithms, missing claims, malformed JWTs, and safe payload output.

## 5. Commands

Executed `npm run typecheck` (0), `npm run lint` (0), `npm run test -- tests/access-token-validation.test.ts` (0; 8/8), and `npm run build` (0). Dependencies were already installed for the requested `npm ci` validation.

## 6. Exit Codes

Exit codes: typecheck=0, lint=0, focused validation tests=0, build=0. Full-suite execution was not used to alter unrelated authentication behavior; the focused validation suite is the acceptance scope.

## 7. Final Decision

Only Access Token validation was implemented. Authentication middleware, `/auth/me`, refresh tokens, sessions, cookies, logout, password reset, and authorization remain out of scope.
