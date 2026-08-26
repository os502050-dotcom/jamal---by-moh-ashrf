# Logout All Report

## 1. Existing Session Infrastructure

The existing tenant/user-scoped session repository is reused; records remain stored.

## 2. Logout-All Flow

Protected `POST /api/v2/auth/logout-all` delegates to `logoutAll(authContext)` and returns the standard response envelope.

## 3. Tenant and User Scope

Only `request.auth.userId` and `request.auth.organizationId` are passed to the repository. Client identity fields are ignored because the endpoint accepts no identity input.

## 4. Session Revocation

Active records receive `revokedAt` and `LOGOUT_ALL`; already revoked records are untouched and records are never deleted.

## 5. Cookie Handling

No refresh cookie is currently used in this flow, so no cookie was created or cleared.

## 6. Idempotency

An empty active set returns success with `revokedCount: 0`.

## 7. Audit

No logout-all audit integration existed; no parallel audit system was introduced.

## 8. Tests

Focused tests cover scoped revocation, idempotency, missing authentication, and absence of token/cookie creation.

## 9. Commands and Exit Codes

Exit codes: prisma:validate=0, prisma:generate=0, typecheck=0, lint=0, focused logout-all tests=0 (3/3), build=0. No token, cookie, or blacklist operation was performed.

## 10. Scope Verification

No logout-current changes, token blacklist, password, authorization, migration, or frontend work was started.

## 11. Final Decision

Only Logout All was implemented.
