# Server V2 Auth Session Contract Report

## 1. Executive summary

The Server V2 web authentication blocker is resolved. Login now creates a persisted rotating session, returns a short-lived access token and safe identity DTO, and places the refresh credential in an HttpOnly cookie. `/auth/me` returns the active tenant user, organization and authoritative effective permissions. Refresh, current-session logout and logout-all are operational with stable errors, CSRF protection and token-family replay remediation.

## 2. Previous blocker

Previously login returned neither a usable access token nor a persisted refresh session, while `/auth/me` omitted effective permissions. A frontend session provider therefore could not bootstrap or restore a Server V2 session without unsafe token or role assumptions.

## 3. Existing Auth assessment

The module already contained password verification, account lockout, JWT primitives, refresh-token persistence, session revocation, password reset/change revocation, audit, rate limiting and the enterprise effective-permission resolver. The missing work was contract wiring and web transport security. CORS was already configured as an allowlist with credential support.

## 4. Chosen session strategy

One strategy was adopted: JSON short-lived bearer access tokens plus rotating refresh tokens in Secure/HttpOnly/SameSite=Strict cookies. Access JWT claims remain minimal; permissions are loaded from the database through `/auth/me`. A readable Strict CSRF cookie and matching `x-csrf-token` header protect refresh/logout.

## 5. Data model/migration

No schema or migration was added. The existing `RefreshToken` model already has organization/user scope, `tokenHash`, `jti`, expiry/revocation fields, family and parent/replacement lineage, reuse metadata, last-used timestamp, bounded client metadata and suitable indexes. Raw refresh tokens are never persisted.

## 6. Login contract

`POST /api/v2/auth/login` strictly validates organization, email and password; checks tenant/user/lockout state; persists the hashed refresh record; then records successful audit. It returns access/session/user/organization data but strips refresh tokens from JSON. Login rate limiting remains active.

## 7. Me contract

`GET /api/v2/auth/me` verifies bearer identity, active user/organization and current session revocation state. It calls the real effective-permission resolver and returns only safe user, organization, permission strings and session id.

## 8. Refresh contract

`POST /api/v2/auth/refresh` accepts no credential in the body. Cookie and double-submit CSRF proof are required. Rotation is transactional: the old token is atomically claimed before the child is created, then linked to the replacement. A concurrent/replayed claim remediates the family and returns a generic 401.

## 9. Logout/logout-all

Current logout is cookie/CSRF based, idempotent and clears both cookies. Logout-all is bearer authenticated, tenant/user scoped, revokes all active refresh sessions and clears browser cookies.

## 10. Token storage/rotation

Access tokens are designed for frontend memory only. Refresh tokens are HttpOnly cookies and SHA-256 hashes at rest. Default configured lifetimes are 15 minutes access and 30 days refresh. Rotation maintains family/parent lineage; disabled users or organizations cannot refresh.

## 11. Effective permissions

The access token contains identity, not authorization snapshots. `/auth/me` resolves tenant-scoped role grants and direct GRANT/REVOKE overrides from the same fail-closed enterprise source used by protected routes. Role-name authorization was not introduced.

## 12. CORS/CSRF

Server CORS uses `CORS_ORIGINS` and `credentials: true`. Refresh and CSRF cookies are host scoped, SameSite Strict, scoped to `/api/v2/auth`, and controlled by `COOKIE_SECURE` (required true in production). Refresh/logout use constant-time CSRF comparison.

## 13. Error taxonomy

Stable frontend-facing codes now distinguish missing authentication, invalid access, expired access, invalid refresh, revoked session, inactive user and invalid CSRF. Validation and permission failures retain the shared 422/403 contracts. Raw JWT and Prisma errors are suppressed.

## 14. Security controls

- minimal access claims and authoritative permission lookup;
- refresh hashes only, transactional rotation and replay remediation;
- tenant/user predicates on session operations;
- active user and organization checks during refresh and `/me`;
- success audit only after session persistence;
- login and refresh rate limiting;
- bounded user-agent metadata and hashed IP metadata;
- password change/reset session-revocation policy preserved;
- no Firebase dependency and no browser-storage token fallback.

## 15. Tests

Tests cover valid/generic-invalid login, safe DTO and persistence ordering; refresh validation, rotation, family lineage, replay and atomic race remediation; logout, logout-all and ownership; `/me` permissions, tenant organization, inactive/revoked state and DTO safety; real router cookie/CSRF behavior; access-token error mapping; password/session policies and enterprise RBAC regression.

Focused auth/RBAC/users/permissions/dashboard selection: 148 passed, 0 failed, 1 live integration test skipped. Full regression: 602 passed, 0 failed, 1 skipped across 126 files.

## 16. Verification

| Command | Result |
| --- | --- |
| focused auth/RBAC/users/permissions/dashboard Vitest selection | PASSED — 148 passed, 1 skipped |
| `npm test -- --reporter=dot` | PASSED — 602 passed, 1 skipped |
| `npm run typecheck` | PASSED |
| `npm run lint` | PASSED |
| `npm run prisma:validate` | PASSED |
| `npm run prisma:generate` | PASSED after safely renaming the locked generated client directory |
| `npm run schema:drift` | PASSED — 23 documented models present |
| `npm run build` | PASSED |
| `npm run db:status` | BLOCKED BY ENVIRONMENT — PostgreSQL test datasource at `localhost:5433` returned Prisma schema-engine connection failure |

The first Prisma generation attempt hit Windows `EPERM` on `node_modules/.prisma/client/index.js`. Two opaque Node processes were visible, but Windows denied command-line inspection. The generated client directory was renamed to an isolated stale path, generation was rerun with the required filesystem permission and passed, then the verified stale generated directory was removed. No source, schema, migration or package file was removed.

## 17. Baseline comparison

Baseline was 596 passed, 0 failed, 1 skipped. Final is 602 passed, 0 failed, 1 skipped: six net additional passing tests and no regression.

## 18. Environment blockers

Only live PostgreSQL migration/session integration remains unavailable at `localhost:5433`. This does not hide missing implementation: repository, service and real HTTP contracts are covered; Prisma validate/generate, schema drift, typecheck, lint, build and the complete non-live regression all pass. No migration was required.

## 19. Frontend boot sequence

The frontend can now login with credentials included, hold the returned access token in memory, call `/auth/me` for current user/organization/effective permissions, perform one serialized cookie+CSRF refresh on access expiry, and clear state when refresh fails. The exact DTOs, cookie rules and retry prohibitions are defined in `server-v2-web-auth-contract.md`.

## 20. Final decision

`SERVER V2 AUTH SESSION CONTRACT: COMPLETED`
