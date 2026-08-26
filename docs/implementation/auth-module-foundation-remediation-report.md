# Auth Module Foundation Remediation Report

## Original Finding

Auth workflow errors were being treated as generic 500 responses, and authentication middleware returned a non-contract 401 body.

## Root Cause

`AuthModuleError` did not inherit from the shared `HttpError`; the middleware emitted ad-hoc JSON instead of the common error envelope.

## Fix Applied

Auth errors now use shared `HttpError` handling. Missing and invalid bearer authentication now return the unified `{ data, meta, error }` contract with request ID and no token details.

## Error Contract

Disabled workflows return HTTP 501, code `AUTH_WORKFLOW_NOT_ENABLED`, and the safe message `Authentication workflow is not enabled`. Unknown failures retain the common sanitized 500 fallback.

## Authentication Middleware Contract

Missing or invalid credentials return HTTP 401, code `AUTHENTICATION_REQUIRED`, message `Authentication required`, and request ID. Authorization headers and token reasons are never returned.

## Tests Added

Five HTTP tests cover protected route 401, invalid/unknown routes, disabled login 501, disabled `/me` after a valid access token, and request IDs.

## Command Results

`npm run test -- tests/auth-module.test.ts`: exit 0, 5 passed. `npm run typecheck`: exit 0. `npm run build`: exit 0.

## Scope Verification

No Schema, migration, login, refresh, password reset, RBAC, Governance, Frontend, or Firebase changes were made.

## Final Decision

AUTH MODULE FOUNDATION REMEDIATION: PASSED
