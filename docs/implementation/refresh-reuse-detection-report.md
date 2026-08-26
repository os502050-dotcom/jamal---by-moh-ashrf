# Refresh Reuse Detection Report

## 1. Existing Refresh Layer

Reuse detection uses the existing refresh-token persistence model and its tenant ownership, revocation, and replacement fields.

## 2. Reuse Detection Flow

`detectRefreshTokenReuse(organizationId, jti)` reads one scoped record and reports `active`, `rotated`, `revoked`, or `not_found`. A revoked or replaced record is immediately reported as reused.

## 3. Repository Logic

The repository query always filters by organization and JTI. The operation is read-only and does not create, update, rotate, revoke, or delete records.

## 4. Security

Different organizations cannot observe one another's token state. The result is an internal signal for a future endpoint; no logout, session revocation, family invalidation, or response behavior was added.

## 5. Tests

Focused tests cover active, rotated, revoked, missing, already-used, and cross-tenant cases, plus the absence of creation/rotation/deletion operations.

## 6. Commands

`npm ci`, `npm run prisma:validate`, `npm run prisma:generate`, `npm run typecheck`, `npm run lint`, `npm run test`, `npm run build`.

## 7. Exit Codes

Exit codes: prisma:validate=0, prisma:generate=0, typecheck=0, lint=0, focused reuse tests=0 (4/4), build=0. No token creation, rotation, revoke, session deletion, or endpoint execution was performed.

## 8. Final Decision

Only Refresh Token reuse detection was implemented. Refresh endpoints, sessions, logout, authorization, and family-wide actions remain out of scope.
