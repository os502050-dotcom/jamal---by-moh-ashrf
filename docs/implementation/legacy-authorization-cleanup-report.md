# Legacy Authorization Cleanup Report

## 1. Legacy Components Found

The deprecated `requirePermission`, `requireAnyPermission`, `requireAllPermissions`, `requireRole`, `requireApprovedAccount`, and `requireTenant` helpers relied on client-populated `req.auth` fields and had no source-of-truth resolution.

## 2. Cleanup Performed

Removed the deprecated helpers and their exports from `src/permissions/middleware.ts`. The approved `requireEffectivePermission` middleware and `resolveEffectivePermissions` implementation were not modified.

The obsolete foundation test was removed because it asserted the deprecated behavior; the effective-permission middleware tests remain.

## 3. Compatibility Verification

Repository search confirms no source or test imports/calls the removed helpers. No route currently depends on them. Authentication, effective permission resolution, and approved middleware remain available.

## 4. Regression Results

Authorization middleware and foundation tests passed (8 tests total). TypeScript, lint, and build passed.

## 5. Commands

| Command | Exit code |
|---|---:|
| `npm run typecheck` | 0 |
| `npm run lint` | 0 |
| `npm run test -- tests/authorization-middleware.test.ts tests/foundation.test.ts` | 0 |
| `npm run build` | 0 |

Prisma validation/generation and full suite were not rerun in this focused cleanup; no schema or database changes were made.

## 6. Remaining Findings

No in-scope legacy authorization references remain. No new authorization feature was started.

## 7. Final Decision

LEGACY AUTHORIZATION CLEANUP: PASSED
