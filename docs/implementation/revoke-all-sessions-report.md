# Revoke All Sessions Report

## 1. Existing Session Layer

The existing refresh-token-backed session table remains the source of truth; records are retained.

## 2. Revoke-All Flow

`POST /api/v2/auth/sessions/revoke-all` uses the authenticated context and updates all currently active records with `revokedAt` and `USER_REVOKED_ALL`.

## 3. Tenant and User Scope

The repository update requires both `organizationId` and `userId`; no client identity fields are accepted.

## 4. Idempotency

Already revoked sessions are excluded, and an empty active set succeeds with `revokedCount: 0`.

## 5. Current Session Policy

The current session may be revoked as part of the scoped set; no cookie is cleared, token is replaced, redirect occurs, or logout workflow runs.

## 6. Tests

Focused tests cover scoped revocation, counts, idempotency, missing authentication, and absence of token/cookie/logout behavior.

## 7. Commands and Exit Codes

Exit codes: prisma:validate=0, prisma:generate=0, typecheck=0, lint=0, focused revoke-all tests=0 (3/3), build=0. No cookie, token, or logout operation was performed.

## 8. Scope Verification

No revoke-one changes, logout, session creation, authorization, migration, or frontend work was started.

## 9. Final Decision

Only Revoke All Sessions was implemented.
