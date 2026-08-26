# Refresh Endpoint Report

## 1. Existing Refresh Layer

The endpoint composes the approved refresh builder, validation, persistence lookup, reuse signal, and atomic rotation primitives.

## 2. Endpoint Flow

`POST /api/v2/auth/refresh` validates the request body, verifies the refresh JWT and tenant-scoped record, checks reuse state, rotates the old record, then issues an access token and replacement refresh token.

## 3. Rotation Integration

The old record is revoked and the replacement hash is persisted by the existing transaction-backed repository operation.

## 4. Reuse Detection Integration

Rotated or revoked records are rejected through the existing read-only reuse detector. All failures use `AUTH_REFRESH_INVALID` with HTTP 401.

## 5. Response Contract

Success returns only `{ data: { accessToken, refreshToken }, meta.requestId, error: null }`. No session, cookie, authorization, or logout data is returned.

## 6. Tests

Focused tests cover successful rotation, invalid tokens, unified errors, replacement issuance, and absence of sessions/authorization.

## 7. Commands

`npm ci`, `npm run prisma:validate`, `npm run prisma:generate`, `npm run typecheck`, `npm run lint`, `npm run test`, `npm run build`.

## 8. Exit Codes

Exit codes: prisma:validate=0, prisma:generate=0, typecheck=0, lint=0, focused endpoint tests=0 (3/3), build=0. No session or authorization workflow was executed.

## 9. Final Decision

Only the refresh endpoint was implemented. Session APIs, logout, device management, authorization, and frontend behavior remain out of scope.
