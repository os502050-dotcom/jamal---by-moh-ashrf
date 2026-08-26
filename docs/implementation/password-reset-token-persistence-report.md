# Password Reset Token Persistence Report

## 1. Existing Password Reset Infrastructure

The existing `PasswordResetToken` model is reused; no parallel model or endpoint was introduced.

## 2. Persistence Design

`storePasswordResetToken` accepts an already generated hash and expiration, validates the tenant-scoped non-deleted user, and returns only a safe internal projection.

## 3. Database / Migration

Migration `0006_password_reset_revocation` adds nullable `revoked_at` and a tenant/user/expiry index. No unrelated schema was changed.

## 4. Repository Flow

Within one Prisma transaction, active prior tokens are marked revoked and the new hash-only record is created.

## 5. Active Token Policy

Only one active unconsumed, unrevoked, unexpired reset token is retained per tenant/user; prior records are preserved with `revokedAt`.

## 6. Tenant Isolation

User existence and all token writes require both organizationId and userId.

## 7. Security

Raw tokens are never accepted, persisted, logged, emailed, or returned. No password, session, JWT, or authorization action occurs.

## 8. Tests

Focused tests cover safe hash-only storage, exact expiry preservation, superseding transaction, unavailable users, and absence of unrelated workflows.

## 9. Commands and Exit Codes

Exit codes: prisma:validate=0, prisma:generate=0, typecheck=0, lint=0, focused persistence tests=0 (3/3), build=0. No live migration or email/password/session workflow was executed.

## 10. Scope Verification

Token validation, request/confirm endpoints, email, password update, sessions, and authorization remain out of scope.

## 11. Final Decision

Only Password Reset Token Persistence was implemented.
