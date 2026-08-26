# Refresh Token Family Remediation Report

## 1. Root Cause

Rotation created replacement records without preserving `familyId`, `parentTokenId`, or `replacedById`; reuse detection also did not mark and revoke the complete family.

## 2. Family Creation

The existing model's generated `familyId` remains the root family identifier, with null parent/replacement values for an initial record.

## 3. Rotation Lineage

Rotation now creates the replacement with the same family, `parentTokenId` set to the old record, and hash-only storage. The old record is atomically marked `ROTATED` and linked through `replacedById`.

## 4. Reuse Remediation

When a revoked, replaced, or previously detected token is reused, the repository transaction marks `reuseDetectedAt`, revokes the used record, and reports `REUSE_DETECTED`; the service emits no new access or refresh token.

## 5. Family Revocation

Family revocation is scoped by `organizationId`, `userId`, and `familyId`, so other families and tenants are unaffected.

## 6. Atomicity

Rotation and reuse remediation each execute their sensitive writes in Prisma transactions, preventing partial lineage or family state.

## 7. Security Scenario

Tests cover A→B rotation, reuse of A, reuse marking and family revocation, and subsequent rejection path for family members. Raw tokens are never persisted.

## 8. Tests

Family, rotation, and reuse suites passed: 8/8 tests. They verify lineage, family preservation, tenant/user scoping, reuse timestamps, and absence of unrelated session/logout operations.

## 9. Commands and Exit Codes

`prisma:validate=0`, `prisma:generate=0`, `typecheck=0`, `lint=0`, focused family/reuse/rotation tests=0 (8/8), `build=0`. The full suite returned 1 due pre-existing auth-module expectations for the superseded `/auth/me` contract and environment setup in unrelated tests; no family test failed. No live PostgreSQL migration was executed.

## 10. Remaining Findings

No remaining findings within Token Family Integrity scope.

## 11. Final Decision

Refresh Token family integrity is remediated without starting Session Management.
