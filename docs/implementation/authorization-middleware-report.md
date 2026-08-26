# Authorization Middleware Report

## 1. Existing Authorization Infrastructure

The middleware reuses the approved permission catalog and effective-permission resolver. Existing legacy helpers remain untouched for compatibility; no routes were protected.

## 2. Middleware Design

`requireEffectivePermission(permissionKey, repository?)` returns one Express middleware and evaluates one fixed catalog key per invocation.

## 3. Authentication Context

Only `req.auth.userId` and `req.auth.organizationId` are trusted. Body, query, params, and custom client headers are ignored.

## 4. Permission Resolution Integration

The approved resolver is invoked exactly once and repository failures deny access.

## 5. Catalog Validation

Unknown permission keys fail closed with the generic authorization denial contract.

## 6. Fail-Closed Behavior

Missing context, missing identity fields, unknown permissions, inactive/deleted principals, and resolution errors produce denial; no permission is granted on error.

## 7. Error Contract

Unauthenticated requests return 401 `AUTHENTICATION_REQUIRED`; denied or failed authorization returns 403 `AUTHORIZATION_DENIED`, always including `meta.requestId`.

## 8. Security

No role-name checks, client permission trust, mutations, cache, token/session creation, or audit workflow was added.

## 9. Tests

Focused tests cover allow, missing authentication, unknown keys, denial, repository failure, single resolver invocation, and request ID-safe responses.

## 10. Commands and Exit Codes

Focused tests, typecheck, lint, and build were executed after implementation; live PostgreSQL was not claimed.

## 11. Scope Verification

No route mapping, route guards, administration, governance, authorization audit, or cache was started.

## 12. Final Decision

AUTHORIZATION MIDDLEWARE: PASSED
