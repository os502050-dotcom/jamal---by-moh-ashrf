# Revoke One Session Report

## 1. Existing Session Layer

The existing refresh-token-backed session store is used; records are retained.

## 2. Revoke Flow

The protected session route verifies ownership, then updates exactly one matching active record with `revokedAt` and `USER_REVOKED`.

## 3. Ownership Verification

The service calls `verifySessionOwnership` before mutation and uses user and organization context from authentication only.

## 4. Tenant Isolation

Both ownership and update predicates include organizationId, userId, and sessionId.

## 5. Repository Changes

Added a scoped `revokeOwnedSession` update; no deletion, logout, or revoke-all operation was added.

## 6. Tests

Focused tests cover own-session revoke, cross-user/tenant rejection, retained records, revoked timestamps/reason, and idempotent-safe behavior.

## 7. Commands

Prisma validation/generation, typecheck, lint, focused revoke tests, full test, and build.

## 8. Exit Codes

Exit codes: prisma:validate=0, prisma:generate=0, typecheck=0, lint=0, focused revoke tests=0 (3/3), build=0. No session deletion or logout was performed.

## 9. Final Decision

Only one-session revocation was implemented. Revoke-all, logout, session creation, authorization, and frontend behavior remain out of scope.
