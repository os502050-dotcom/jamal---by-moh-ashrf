# Hostinger Existing Plan Adaptation Audit — Jamal Al-Khair

**Scope:** Read-only. No code, schema, `.env`, or Hostinger account changes made. Goal: adapt the *application* to the Unlimited Web Hosting plan already purchased for gamalel-kheir.com — not the reverse.

---

## A. CURRENT HOSTING FACTS

Taken as given from your verified hPanel inspection (not independently re-checked by me — no account access):

| Fact | Value |
|---|---|
| Plan | Unlimited Web Hosting, active until 2030-08-06 |
| Domain | gamalel-kheir.com |
| SSH | Active |
| MySQL database mgmt | Available (phpMyAdmin, Remote MySQL) |
| Existing database | `u877505129_gamal_elkhair`, ~4 MB, MariaDB engine |
| Existing MySQL user | `u877505129_gamal_elkhair` |
| Web Apps section | Present; explicitly lists Next.js, Vite, Vue, React |
| **Not confirmed / explicitly not to be assumed** | PostgreSQL availability, PM2 availability, Node.js 24 availability, a persistent custom Express process being supported by "Web Apps" |

Everything below treats those four unconfirmed items as **BLOCKED BY ENVIRONMENT** where relevant, per your instruction — not as failures.

---

## B. CURRENT APPLICATION REQUIREMENTS

From direct repository inspection (`server-v2/package.json`, `prisma/schema.prisma`, `src/server.ts`, `src/config/env.ts`), consistent with the prior two audits in this program:

- Node.js pinned to `>=24 <25` in `server-v2/package.json` `engines`.
- Prisma 6.7, datasource `provider = "postgresql"` (`prisma/schema.prisma:6`), connection via `env("DATABASE_URL")`.
- Express 5.1, single persistent HTTP process (`app.listen(env.PORT, ...)`), no clustering, no Docker, no PM2 dependency.
- JWT auth (`jsonwebtoken`, `bcrypt`), 15 domain modules, 615/616 tests passing (verified live in the first audit of this program).
- File storage: `ObjectStorage` interface only, **no concrete implementation wired anywhere** (verified by tracing `app.locals.objectStorage` — never assigned).
- No background job/queue/cron dependency anywhere in `server-v2/src`.
- Frontend: Vite 6 + React, builds to static `dist/`, no `engines` pin at root.

---

## C. POSTGRESQL → MARIADB COMPATIBILITY MATRIX

Exact counts from this session's grep of `server-v2/prisma/schema.prisma` (888 lines) and `server-v2/src`:

| # | Item | Count / Location | Classification |
|---|---|---|---|
| 4 | `@db.Uuid` native type annotations | **144** occurrences, schema-wide | REQUIRES MIGRATION CHANGE — MySQL/MariaDB has no native UUID column type in Prisma's mapping; must become `@db.Char(36)` |
| — | `@default(uuid())` generator | **42** occurrences | COMPATIBLE as-is — Prisma-side generator, not DB-side; only the paired `@db.Uuid` needs to change |
| 5 | `Json` columns | **10** occurrences (e.g. `organizations.legacyAliases`, `organization_settings.value`) | COMPATIBLE — MariaDB 10.5 supports `JSON` (aliased to `LONGTEXT` + `CHECK(JSON_VALID())`); Prisma's `mysql` provider maps `Json` fields to it. Weaker validation/indexing than Postgres `jsonb`, but functionally sufficient for the settings/alias-array use here. |
| 6 | `mode: 'insensitive'` | **12** call sites across 8 files: `administrative-structure/repository.ts` (3), `beneficiaries/repository.ts` (2), `board/repository.ts` (2), `aid-requests/repository.ts` (1), `documents/repository.ts` (1), `meetings/repository.ts` (1), `users/repository.ts` (1), `cli/primary-system-admin.ts` (1) | REQUIRES CODE CHANGE — this Prisma option is Postgres-only and is rejected outright by the `mysql` provider (fails loudly, not silently). Fix: remove the option; enforce case-insensitivity via column collation (`utf8mb4_general_ci`/`utf8mb4_unicode_ci`) instead. Arabic-text case-folding behavior must be re-verified against the new collation, not assumed identical. |
| 7 | Raw SQL (`Prisma.$queryRaw`) | **1 file**: `dashboard/repository.ts` — uses `DATE_TRUNC('month', created_at)`, `TO_CHAR(..., 'YYYY-MM')`, `::uuid`/`::text` casts | REQUIRES CODE CHANGE — none of this syntax is valid MySQL/MariaDB. Rewrite target: `DATE_FORMAT(created_at, '%Y-%m')`, no `::` casts (use `CAST(x AS CHAR)` or rely on implicit typing). Isolated to one query in one file. |
| 8 | `Prisma.TransactionIsolationLevel.Serializable` | **4** occurrences, all in `administrative-structure/repository.ts` (capacity checks, hierarchy-cycle detection, atomic transfer) | REQUIRES VERIFICATION, not a syntax blocker — MySQL/MariaDB support `SERIALIZABLE` as a standard isolation level and Prisma's `mysql` provider accepts the same enum value, but InnoDB's gap-lock/next-key-lock mechanics differ from Postgres MVCC. The *outcome* (no double-assignment under concurrency) should hold but needs real concurrent-write testing against MariaDB, not an assumption carried over from Postgres-passing tests. |
| 8 | Extensions | None found (`grep` for `CREATE EXTENSION`, `pgcrypto`, `uuid-ossp` etc. — no matches in the schema or migrations) | COMPATIBLE — no Postgres extension dependency exists at all |
| 8 | Indexes / constraints / cascade rules | Standard `@@index`, `@@unique`, `onDelete: Restrict/Cascade` throughout | COMPATIBLE — portable Prisma features, direct MySQL/MariaDB equivalents exist |
| 8 | Migrations | 15 existing migrations, all Postgres-flavored SQL (Prisma migrations are provider-specific) | REQUIRES MIGRATION CHANGE — cannot be replayed against MariaDB; a fresh migration history must be generated from the corrected schema, not translated file-by-file |
| — | Enums, `@@map`/`@map`, standard scalar columns (`String`, `Int`, `DateTime`, `Decimal`) | Used throughout | COMPATIBLE as-is |

**Item 9 (business behavior unchanged?)**: Yes, with one caveat — the *mechanism* of case-insensitive search moves from a query-time flag to a schema-time collation choice, which is functionally equivalent for the app's own logic but must be validated for Arabic text specifically (Section N, Risks). No business rule, workflow, or authorization logic depends on Postgres-specific behavior anywhere found in this audit.

**Item 10 (does Prisma support the required schema/queries under MySQL/MariaDB)**: Yes for every construct actually used in this schema, once the changes in rows 4, 6, 7 above are made. Nothing in this schema uses a Prisma feature with no MySQL/MariaDB equivalent at all.

---

## D. NODE/EXPRESS HOSTING REQUIREMENTS

| # | Question | Finding |
|---|---|---|
| 11 | Can Server V2 be adapted to run as a Hostinger Web App? | **BLOCKED BY ENVIRONMENT.** The repository has no blocker to adaptation (see rows 12–15), but whether Hostinger's Web Apps feature — which explicitly advertises "Next.js, Vite, Vue, React" — includes a mechanism for running a persistent, arbitrary Express/Node API process (as opposed to only building/serving specific frontend frameworks' own output) cannot be determined without live confirmation via hPanel's **Node.js App / Setup Node.js App** area specifically, separate from the ZIP/GitHub "Web Apps" flow you quoted. This remains the single pending fact from the earlier SSH request. |
| 12 | Does the current Express startup model match what a Hostinger Node app would expect? | Yes, structurally: single entry file (`dist/server.js`), reads `PORT` from environment, no daemonization logic baked in that would conflict with an external supervisor. Nothing in the code assumes a specific hosting mechanism. |
| 13 | Is PORT configurable via environment variables? | **Yes** — `src/config/env.ts`: `PORT: z.coerce.number().int().positive().default(4000)`, read from `process.env.PORT`. Fully compatible with a host-assigned port. |
| 14 | Does the server bind to `0.0.0.0`? | **Yes, by default** — `app.listen(env.PORT, ...)` in `src/server.ts` passes no host argument; Node's `http.Server.listen(port)` with no host binds all interfaces. Compatible with a reverse-proxy/host-assigned-port model. |
| 15 | Is PM2 actually required by the code? | **No.** No `pm2` dependency in `server-v2/package.json`, no PM2-specific API usage. Only a generic `SIGINT`/`SIGTERM` graceful-shutdown handler (`installShutdownHooks`), compatible with any process supervisor. The only `ecosystem.config.cjs` in the repo targets the unrelated legacy server, not Server V2. |
| 16 | Are background workers or long-running processes required beyond the API server itself? | **No.** No queue library (`bullmq`, `agenda`, etc.), no cron dependency, no recurring `setInterval` job found anywhere in `server-v2/src`. The API server process itself is inherently long-running (Section D-11 concern), but there is no *second* process to provision. |
| 17 | Can scheduled tasks replace any required cron/background functionality? | Not applicable — there is currently no cron/background functionality in the code to replace. If one is added later (e.g., session/token cleanup, report generation), Hostinger's native Cron Jobs feature (standard on shared hosting, typically invoking a PHP/CLI script or a URL on a schedule) could trigger a lightweight Node/CLI script for that purpose without a persistent worker process — but this is speculative since no such requirement exists in the code today. |

---

## E. FRONTEND DEPLOYMENT MODEL

**Item 18**: Yes — confirmed independently in this program's earlier audit via a live `npm run build` run that succeeded cleanly. `vite build` produces a fully static `dist/` (HTML/JS/CSS assets, PWA service worker, manifest) with zero server-side rendering dependency. This deploys entirely independently of whether Server V2 can run anywhere — the frontend's static-hosting compatibility with Hostinger's "Web Apps" (Vite/React explicitly listed) is **not in question**.

Build command: `vite build`. Output directory: `dist/`. No changes required to make the frontend deployable as a static Web App, aside from the environment-variable wiring in Section J.

---

## F. API DEPLOYMENT MODEL

**Item 19 — how frontend requests should reach Server V2 under Hostinger:**

Two paths, contingent entirely on the outcome of D-11:

1. **If Hostinger's Node.js App mechanism does support a persistent Server V2 process** (unverified): the frontend's production API base URL (currently missing entirely from `.env.production` — a gap already flagged in this program's first audit) would point at whatever URL/subpath Hostinger's Node.js App tooling exposes for that app (commonly a subdomain or a `/api` path proxied by the host's reverse proxy to the Node app's port). The exact mechanism is unverified — this is standard for cPanel-style Node.js Selector setups, which typically front the app with Apache/LiteSpeed's own reverse proxy under a chosen application URL.
2. **If it does not** (also unverified, and the other live possibility): Server V2 cannot run under this plan at all in its current always-on-process form, and `/api/*` would have no same-host target — the frontend would need to call an externally hosted API instead, which is outside this audit's "no new purchase" constraint unless a free-tier external host is separately approved by you.

**Item 20 — does `/api/*` routing require frontend or backend changes regardless of outcome?**

Yes, in both cases: the frontend must be given a real, explicit, production API base URL (Section J) — today there is none configured for anything beyond local dev (`vite.config.ts`'s proxy is dev-server-only and does not exist in the static production build). This change is required **either way**, independent of which hosting path is confirmed.

---

## G. FILE STORAGE MODEL

Confirmed by tracing the code (not just reading the interface): `server-v2/src/storage/storage.ts` defines only an `ObjectStorage` interface (`put`/`signedUrl`/`remove`) with **no concrete implementation anywhere in `src/`**; the compiled `dist/storage/storage.js` is literally `export {}`. The Documents upload controller reads its storage instance from `req.app.locals.objectStorage`, which **is never assigned anywhere in the codebase** — confirmed by a full-repository search. `uploadDocument()` defensively guards this (`if(!storage) throw new HttpError(503, ...)`), so it fails safely today rather than crashing, but the Documents feature is non-functional in every environment right now, including local dev.

**For this specific hosting plan**: this is not a hosting-imposed limitation. A local-filesystem `ObjectStorage` implementation (write to a directory outside the web root, serve via an authenticated Express route) is straightforward on shared hosting with SSH/file-write access, and the account's storage headroom (per your earlier-verified figures, tens of GB available against a few hundred MB used) is not remotely a constraint. This is purely missing application code, unrelated to which host it eventually runs on.

---

## H. AUTHENTICATION MODEL

JWT-based, self-contained: `jsonwebtoken` + `bcrypt`, access/refresh token pair, DB-persisted refresh-token sessions with rotation/reuse detection (independently reviewed and test-verified earlier in this program). Nothing in the auth model depends on PostgreSQL specifically — every auth-related table (`users`, `refresh_tokens`, password-reset tokens, etc.) uses only portable column types once the `@db.Uuid` change (Section C) is applied. Account lockout thresholds are read from environment variables directly in the auth code path, not the database — this remains true regardless of which SQL engine backs the rest of the schema. **No changes to the authentication *model* are required for a MariaDB port** — only the mechanical schema/type changes already scoped in Section C.

---

## I. FIREBASE MIGRATION IMPACT

**Item 7 of your closing questions, answered directly: yes, Firebase can remain during this migration**, and this plan doesn't force an earlier cutover. The frontend route catalog (established in the first audit of this program) shows ≈73% of routes still depend on Firebase; nothing about adapting Server V2 to MariaDB/Hostinger requires touching Firebase at all — the two are architecturally independent layers (Firebase serves the still-unmigrated legacy screens directly from the browser; Server V2 serves only the already-migrated/hybrid screens). The existing hybrid routing in `src/App.tsx` continues to work unchanged regardless of what database or host sits behind Server V2. The only interaction point is that Server V2 must be reachable at a real production URL (Section F) for the already-migrated screens to keep working once deployed — Firebase-dependent screens are entirely unaffected either way.

---

## J. REQUIRED CODE CHANGES

Ordered by dependency, each scoped to what this audit actually found — no speculative work included:

1. `prisma/schema.prisma` line 6: `provider = "postgresql"` → `"mysql"`.
2. Replace all 144 `@db.Uuid` annotations with `@db.Char(36)` (schema-wide, mechanical but needs a full pass, not a blind find/replace, since some annotations sit on optional/nullable foreign keys with different edge-case handling).
3. Remove `mode: 'insensitive'` from all 12 call sites (8 files); add explicit collation handling (`utf8mb4_general_ci`/`utf8mb4_unicode_ci`) to the affected `String` columns so search behavior is preserved.
4. Rewrite the one raw SQL query in `dashboard/repository.ts` from Postgres syntax to MySQL/MariaDB syntax (`DATE_FORMAT` instead of `DATE_TRUNC`/`TO_CHAR`, no `::` casts).
5. Regenerate the full Prisma migration history against the `mysql` provider (the existing 15 Postgres migrations cannot be replayed).
6. Add a production frontend environment variable for the Server V2 API base URL, and wire it into the built app (currently entirely absent from `.env.production`).
7. Implement a concrete local-filesystem `ObjectStorage` (Section G) and wire it to `app.locals.objectStorage` at server bootstrap — currently unimplemented regardless of hosting target.
8. Add `app.set('trust proxy', ...)` if Server V2 ends up running behind Hostinger's reverse proxy (Section D-11 dependent) — currently absent, which would otherwise cause rate-limiting/audit-logging to see the proxy's IP rather than the real client's.
9. Set `NODE_ENV=production` and `COOKIE_SECURE=true` explicitly in the production environment (both currently default to non-production-safe values).

**Not required**: any change to business logic, authorization rules, workflow state machines, or the auth model itself (Section H) — the port is a data-layer and deployment-wiring change, not an application-logic rewrite.

---

## K. REQUIRED HOSTINGER CONFIGURATION

(No account changes made — this is what *would* need configuring, contingent on your own action in hPanel, not mine):

1. Confirm via hPanel → Advanced → **Setup Node.js App** (not the "Web Apps" ZIP/GitHub flow) whether a persistent custom Node application is supported at all, and which Node versions are offered — this is the single fact this entire adaptation depends on.
2. If supported: create the Node.js application pointing at `server-v2`'s compiled entry (`dist/server.js`), with a startup file/command matching `npm run build && npm run start`.
3. Set all required environment variables (Section B / the earlier audit's full list) on that Node app's environment configuration panel — `DATABASE_URL` pointing at the existing `u877505129_gamal_elkhair` MariaDB database, `JWT_ACCESS_SECRET`/`JWT_REFRESH_SECRET` (new production-only values, never reused from dev), `NODE_ENV=production`, `COOKIE_SECURE=true`, `CORS_ORIGINS=https://gamalel-kheir.com`.
4. Deploy the frontend's static `dist/` output via the existing "Web Apps" Vite/React flow (no ambiguity here — already confirmed supported).
5. Configure whatever routing mechanism the Node.js App tooling provides (subdomain, path prefix, or reverse-proxy rule) to expose Server V2 under a URL the frontend's new `VITE_SERVER_V2_*` variable (Section J-6) can target.
6. Do **not** create a new database — reuse the existing `u877505129_gamal_elkhair` (empty enough at ~4 MB to safely receive the fresh MariaDB-targeted migration history from Section J-5).

---

## L. FEATURES THAT CANNOT BE SUPPORTED

Based only on verified evidence, nothing in the *application* is unsupportable on this plan. The only item that could genuinely block support is external to the code: **if** Hostinger's Node.js tooling for this specific account does not support a persistent custom Express process at all (still unverified), then Server V2 as an always-on API server cannot run on this plan in its current architectural form, full stop — no code change fixes that, since it's a hosting-capability question, not an application one. Everything else audited (database engine, storage, auth, frontend) has a concrete, bounded adaptation path.

## M. FEATURES THAT CAN BE SUPPORTED

- Static React/Vite frontend — fully supported, already confirmed buildable.
- MariaDB as the database engine — supported by Prisma's `mysql` provider, with the scoped changes in Section C/J.
- JWT authentication — unaffected by any of this, fully portable.
- Local file storage for documents — supported once implemented (Section G), well within account storage limits.
- No background workers/cron needed today — nothing to provision beyond the single API process.
- Firebase continuing temporarily — fully independent of this migration, no conflict.

## N. RISKS

1. **Node.js version/process-model availability is the load-bearing unknown** — every other finding in this report assumes it resolves favorably; if it doesn't, the "Recommended Target Architecture" below changes materially (Section O notes the fallback).
2. **Arabic-text collation behavior under MariaDB is unverified** — the 12 `mode:'insensitive'` call sites all exist because search needs to work correctly on Arabic names/codes; collation-based case-insensitivity must be explicitly tested against real Arabic content, not assumed equivalent to Postgres' ICU-based behavior.
3. **`SERIALIZABLE` isolation behavior under MariaDB's InnoDB locking differs mechanically from Postgres MVCC** — the four capacity/hierarchy-conflict checks in Administrative Structure need real concurrent-write testing post-migration, not a code-read assumption.
4. **A fresh migration history discards the audit trail of the 15 existing Postgres migrations** — this is expected and fine for a genuine engine change, but should be documented as a deliberate reset, not silently lost context.
5. **No test in the repository proves the full stack (frontend + Server V2 + database) works together end-to-end even under Postgres today** (a gap already flagged in this program's first audit) — this gap persists after a MariaDB port unless a real end-to-end smoke test is added.

## O. RECOMMENDED TARGET ARCHITECTURE

```
gamalel-kheir.com (HTTPS, active)
        |
        +-- Static React/Vite build --> Hostinger "Web Apps" (Vite/React, confirmed supported)
        |
        +-- /api/v2/* --> Server V2 (Node/Express)
        |     via Hostinger's Node.js App mechanism, IF confirmed to support
        |     a persistent process (Section D-11, K-1) — this is the one
        |     branching decision the whole architecture depends on.
        |
        +-- MariaDB (u877505129_gamal_elkhair, existing, reused)
        |     replaces PostgreSQL after the scoped port in Section C/J.
        |
        +-- Local filesystem storage
        |     once ObjectStorage is implemented (Section G/J-7).
        |
        +-- Firebase (unchanged, temporary)
              continues serving unmigrated legacy screens exactly as today.
```

**If Section D-11/K-1 resolves unfavorably** (no persistent Node process available on this plan), the architecture above cannot be completed within the "no new purchase" constraint as stated, and the honest next step would be to bring that specific finding back to you for a decision — not to substitute an unapproved paid resource.

---

## P. EXACT IMPLEMENTATION PLAN

Sequenced so nothing later depends on an earlier step failing silently:

1. **Confirm hPanel → Setup Node.js App capability and available Node versions** (K-1) — this gates everything else; no code work should proceed past the schema port until this is known, since it determines whether Server V2 can run on this plan in its current form at all.
2. Port `prisma/schema.prisma` to `provider = "mysql"` with the 144 `@db.Uuid` → `@db.Char(36)` changes (C row 4, J-2).
3. Remove the 12 `mode:'insensitive'` call sites and add explicit collation handling (C row 6, J-3).
4. Rewrite the one raw SQL query in `dashboard/repository.ts` (C row 7, J-4).
5. Regenerate the Prisma migration history against `mysql` and apply it to the existing `u877505129_gamal_elkhair` database (C row 8, K-6).
6. Re-run the full server-v2 test suite against real MariaDB, with explicit attention to Arabic-text search results and the four `Serializable`-isolation concurrency tests (N-2, N-3).
7. Implement a concrete local-filesystem `ObjectStorage` and wire it at bootstrap (G, J-7).
8. Add the production frontend API base URL variable and wire it into the Vite build (F, J-6).
9. Deploy Server V2 to the confirmed Node.js App slot with the full production environment variable set (K-3).
10. Deploy the frontend static build via the existing Web Apps flow (K-4).
11. Configure routing from the frontend's API base URL to the deployed Server V2 app (K-5).
12. Run a real, live smoke test (login → one Server-V2-backed screen → logout) against the deployed environment before calling any of this production-ready (N-5).

No step here has been executed — this is the plan only, pending your approval, per your explicit instruction not to implement until you say so.
