# Effective Permission Resolution Report

## 1. Existing Authorization Infrastructure

Resolution uses the existing permission catalog and database relations; no middleware, guards, mutations, or cache were added.

## 2. Permission Sources

Role assignments and role-permission relations provide base allows. Tenant- and user-scoped permission overrides provide explicit ALLOW/DENY decisions.

## 3. Tenant and User Scope

The repository query is scoped by `organizationId` and `userId`; overrides are additionally constrained by both values. Client-supplied permission data is not accepted.

## 4. Role Permission Resolution

Permissions come from actual `UserRole -> Role -> RolePermission -> Permission` relations, not role-name mapping.

## 5. Override Resolution

Revoked, future, expired, foreign, and unknown overrides are ignored. Active overrides are evaluated against the injected clock.

## 6. DENY/ALLOW Precedence

Explicit DENY wins deterministically over role and user ALLOW values.

## 7. Catalog Validation

Only keys present in the approved catalog are returned.

## 8. Fail-Closed Behavior

Missing, deleted, inactive, or unapproved users/organizations return an empty permission set.

## 9. Tests

Focused tests cover role resolution, unique merge, tenant isolation, override lifecycle, DENY precedence, catalog filtering, and fail-closed principals.

## 10. Commands and Exit Codes

Focused tests, typecheck, and build are recorded after execution; live PostgreSQL was not claimed.

## 11. Scope Verification

No authorization middleware, route guard, role/permission mutation, administration flow, or cache was introduced.

## 12. Final Decision

EFFECTIVE PERMISSION RESOLUTION: PASSED
