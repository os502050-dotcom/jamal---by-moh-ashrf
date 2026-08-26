# Foundation Remediation Report

## 1. Executive Summary

Closed the independent Foundation findings without adding models, migrations, tables, business logic, Firebase changes, frontend changes, or entity endpoints. The new Foundation is fail-closed and testable.

## 2. Review Findings Addressed

| Finding ID | Severity | Status | Evidence | Test |
|---|---|---|---|---|
| P1 Permission stub | P1 | Closed | `requirePermission` requires auth, Approved status, and effective permission | middleware unit test |
| P1 JSON 404 | P1 | Closed | global JSON not-found middleware before error handler | API/root 404 tests |
| P1 shutdown | P1 | Closed | SIGINT/SIGTERM hooks, close timeout, Prisma/resource hooks | shutdown test |
| P1 Prisma validate | P1 | Closed | schema-only placeholder URL script | `npm run prisma:validate` |
| P1 modules | P1 | Closed | 12 module boundaries with Foundation files and empty routes | typecheck |
| P1 JWT algorithm | P1 | Closed | HS256 fixed, token types and issuer/audience support | JWT test |
| P1 rate limiter | P1 | Closed | policy factory, store interface, headers, cleanup, in-memory warning | limiter test |
| P1 Prisma singleton | P1 | Closed | `globalThis` development reuse and disconnect hook | typecheck/shutdown |
| P2 error contract/Zod | P2 | Closed | `{data,meta,error}` mapping for JSON/Zod/HTTP/Prisma/unknown | contract path + typecheck |
| P2 repository contract | P2 | Closed | tenant scope, transactions, pagination, soft delete | interface compile |
| P3 redaction | P3 | Closed | explicit auth/cookie/password/token/API/SMTP/database redaction | logger configuration |
| P2 Node engine | P2 | Closed | Node `>=24 <25`, `.node-version` 24.16.0 | npm install |

## 3. Files Modified

`server-v2/src/{server,middleware,permissions,auth,database,logging,rateLimit,repositories,app}`, module boundary files under `src/modules/`, `package.json`, lockfile, `.env.example`, `.node-version`, Prisma validation script, tests, and the two implementation reports.

## 4. Permission Middleware

Fail-closed: missing auth → 401; non-Approved status → 403; missing effective permission → 403; super-admin is the only explicit policy exception. Body/query values are never consulted.

## 5. Express and Error Handling

All unknown routes return JSON with `data`, `meta.requestId`, and `error.code=NOT_FOUND`; error handling maps Zod to 422, malformed JSON to 400, HTTP errors, limited Prisma conflicts, and unknown errors to a safe 500.

## 6. Graceful Shutdown

`createServer` is separated from import; SIGINT/SIGTERM are idempotent, stop new connections, close dependencies, log lifecycle, and force exit after timeout.

## 7. Prisma Foundation

Singleton uses `globalThis` in development and exposes `disconnectPrisma`. Prisma schema remains datasource/generator-only; validation injects a non-secret schema-only URL and never connects.

## 8. Modules Structure

Auth, Users, Beneficiaries, Aid Requests, Budgets, Documents, Notifications, Meetings, Board, Governance, Audit, and Reports each have index/routes/controller/service/repository/schemas/types placeholders. Routes are empty and no fake data is returned.

## 9. JWT Hardening

HS256 is explicit for signing and verification; access/refresh secrets and TTLs are separate; issuer/audience are optional environment constraints; token type prevents cross-use; `status` is part of AuthContext; no token/payload is logged.

## 10. Rate Limiting

Factory policies cover general, login, password reset, email, OCR, AI, and financial operations. The default store is process-local memory for one instance only; `RateLimitStore` permits future Redis replacement. Headers and cleanup are implemented without sensitive logging.

## 11. Repository Contracts

`TenantRepository` requires organization scope for ID reads, paginated lists, and soft deletes, with optional transaction context. No unscoped entity method exists.

## 12. Logging and Redaction

Pino redacts authorization, cookies, passwords, token variants, API keys, SMTP passwords, secrets, and database URLs. Request IDs are response headers, log properties, and error metadata; request bodies are not logged.

## 13. Dependency Security

`npm audit` reports one high Nodemailer advisory; fix is `9.0.3` and is a major upgrade from the selected line. No `--force` upgrade was applied. Foundation compensates by keeping mail unimplemented, forbidding raw/json transport, requiring trusted fixed transport configuration, and documenting the gate before mail implementation.

## 14. Tests Added

Vitest/Supertest tests cover health, API/root 404, permission denial/allow, JWT token separation, rate limiting, shutdown idempotence, and request IDs. No PostgreSQL integration is used.

## 15. Command Results

`npm ci` passed; `npm run typecheck` passed; `npm run lint` passed (TypeScript check); `npm run test` passed (7 tests); `npm run build` passed; `npm run prisma:validate` passed schema-only; `npm audit` completed with the documented single high advisory.

## 16. Remaining Findings

Nodemailer requires a reviewed major upgrade or compensating-control sign-off before implementing mail. No database layer or business modules may begin until that gate and the architecture roadmap gates are approved.

## 17. Acceptance Criteria

All Foundation remediation criteria are met; no models, migrations, tables, business logic, frontend, Firebase, or legacy endpoints were changed.

## 18. Final Decision

FOUNDATION REMEDIATION: PASSED

## Final Hotfix

### Root Cause

`@prisma/client` requires the generated client artifact. A clean clone after `npm ci` had dependencies but no generated Prisma client, so importing the Foundation singleton failed before tests ran.

### Fix Applied

Added the standard Prisma `postinstall` script: `prisma generate --schema prisma/schema.prisma`. It runs automatically after `npm ci`/`npm install`; the schema remains datasource/generator-only with no models, migrations, tables, or database connection.

### Commands Executed

`npm ci`, `npm run typecheck`, `npm run test`, `npm run build`, and `npm run prisma:validate`.

### Results

All commands passed after the hotfix. No manual `npx prisma generate` step is required for a clean clone.
