# Refresh Reuse Flow Remediation Report

## 1. Root Cause

Persistence validation rejected revoked records before `AuthService.refresh()` could evaluate whether the revocation represented rotation/reuse.

## 2. Previous Unreachable Flow

The former order was cryptographic validation → fatal revoked-record rejection → unreachable reuse detection.

## 3. New Refresh Order

JWT and claim validation occur first; persistence validation can now expose a revoked record internally, then the service evaluates reuse before any rotation or issuance.

## 4. Reuse Detection Path

Rotated/replaced records reach `detectRefreshTokenReuse()` and `remediateRefreshReuse()`. The service returns the unified `AUTH_REFRESH_INVALID` error and emits no tokens.

## 5. Family Revocation

The existing transactional remediation writes `reuseDetectedAt` and revokes the tenant/user/family scope, causing replacement tokens in that family to fail subsequently.

## 6. End-to-End Security Scenario

The service-level test proves a reused rotated token invokes remediation and never invokes rotation or token issuance. Repository family tests cover the A→B lineage and family revocation state.

## 7. Tests

Focused refresh-flow, family, reuse-detection, and rotation suites pass.

## 8. Commands and Exit Codes

Exit codes: prisma:validate=0, prisma:generate=0, typecheck=0, lint=0, focused flow/family/reuse/rotation tests=0 (9/9), build=0. No new migration or live database operation was performed.

## 9. Remaining Findings

No remaining finding within refresh reuse flow ordering.

## 10. Final Decision

Reuse detection is reachable before terminal revoked-state rejection, with family remediation and token suppression preserved.
