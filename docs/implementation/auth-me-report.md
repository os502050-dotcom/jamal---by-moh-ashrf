# Auth ME Report

## 1. Existing Authentication Layer

`GET /api/v2/auth/me` uses the existing authentication middleware and consumes `request.auth` only; it does not re-read or re-verify the Authorization header.

## 2. Endpoint Flow

The protected route authenticates first, then calls the service with the authenticated user and organization identifiers. The service performs one tenant-scoped read for the current, non-deleted profile when profile fields are not present in the token.

## 3. Returned User

The response contains only `id`, `organizationId`, `email`, `fullName`, `status`, and `mustChangePassword`, wrapped with the standard `data`, `meta.requestId`, and `error: null` envelope.

## 4. Error Handling

Missing authentication is handled by the unified 401 middleware contract. An invalid context or missing current profile returns a generic 401 token-invalid error without sensitive details.

## 5. Tests

Focused tests cover an authenticated current-user result, one scoped read, invalid/missing context, request-safe fields, and absence of password, token, session, role, or permission data.

## 6. Commands

`npm ci`, `npm run typecheck`, `npm run lint`, `npm run test -- tests/auth-me.test.ts`, `npm run test`, `npm run build`.

## 7. Exit Codes

Typecheck=0, lint=0, focused `/auth/me` tests=0 (2/2), build=0. The repository contract and implementation were extended only to support the single permitted profile read and its required response fields.

## 8. Final Decision

Only `/api/v2/auth/me` was implemented. Refresh tokens, sessions, logout, password change/reset, RBAC, authorization, and frontend behavior remain out of scope.
