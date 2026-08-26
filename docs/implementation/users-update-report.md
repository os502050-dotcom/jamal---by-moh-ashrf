# Users Update Report

## 1. Endpoint

`PATCH /api/v2/users/:userId` is mounted on the users router. No delete, activation, role, permission, or password workflow was added.

## 2. Authentication

The route requires `authenticate` and takes tenant scope solely from `req.auth.organizationId`.

## 3. Authorization

`requireEffectivePermission('manage_users')` precedes validation and controller execution.

## 4. Tenant Isolation

Both existence and update predicates require `organizationId` and `userId`; cross-tenant users return `AUTH_USER_NOT_FOUND` (404).

## 5. Validation

Strict partial input permits only name, email, status, and mustChangePassword. Empty payloads, unknown fields, organization IDs, hashes, roles, permissions, sessions, and audit fields are rejected.

## 6. Repository

The repository performs one tenant-scoped `updateMany` mutation after a scoped existence check and does not use raw SQL or role mutation.

## 7. Safe DTO

The response is reloaded through the safe user-details projection and excludes hashes, tokens, sessions, counters, locks, overrides, and internal metadata.

## 8. Tests

Focused tests cover allowed-field update, strict sensitive-field rejection, empty payload rejection, and cross-tenant 404 behavior.

## 9. Commands

Typecheck, lint, build, and focused tests were executed after implementation.

## 10. Final Decision

USERS UPDATE: PASSED
