# Hostinger "Unlimited Web Hosting" Plan — Deployment Compatibility Audit

**Scope:** Read-only inspection of the current repository (no files modified). Target: deploy on the Hostinger plan already purchased for gamalel-kheir.com (expires 2030-08-06) — no VPS, no upgrade, no new paid service. This audit answers what the repository itself proves; anything that requires live confirmation on the actual hosting account is marked accordingly and is still pending your SSH output from the earlier request.

---

## 1–2. Exact Node.js Requirements

| Source | Finding |
|---|---|
| Root `package.json` | **No `engines` field.** The frontend build/typecheck tooling (Vite 6, TypeScript, esbuild) has no explicit Node version pin in this repo. |
| `server-v2/package.json` | `"engines": { "node": ">=24 <25" }` — **hard-pinned to Node 24.x only**, excluding Node 25+ and everything below 24. |
| `server-v2/package-lock.json` | Sub-dependency `engines` entries seen: one package requiring `>=24 <25` (the project's own declared constraint reflected in the lockfile), several others requiring only `>=18`. The binding constraint is the project's own `>=24 <25`, not its dependencies. |
| `.nvmrc` | **Does not exist**, at root or in `server-v2/`. |
| `tsconfig.json` (server-v2) | `target: ES2022`, `module: NodeNext` — consistent with a modern Node runtime, not itself proof of the 24.x requirement (that comes only from `engines`). |

**Exact requirement: Node.js 24.x specifically for Server V2.** This is the single most consequential fact for this audit — most shared-hosting Node.js selectors (cPanel-style, which is what Hostinger's Node.js app tooling is built on) offer a curated list of LTS versions and lag behind the newest major release. Whether 24.x is on Hostinger's list for this account is **unverified — pending your SSH/hPanel output**.

---

## 3. Can Server V2 run as a Hostinger "Web App"?

**Cannot verify from the repository alone — and the hPanel text you quoted doesn't resolve it either.** "Connect GitHub for auto-deployments or upload a ZIP file. Supports Next.js, Vite, Vue, React, and others" describes a **framework-build pipeline** (build the project, serve the output), which is a very different capability from **running an arbitrary persistent Express server that binds a TCP port and stays alive indefinitely**. Some cPanel-based Node.js hosting products (this looks like it) do support the latter via a Node.js "Application" concept (specify an entry file, the panel manages the process under `passenger` or similar and reverse-proxies to it) — but that's a different, older mechanism than a "Web Apps: Vite/React" auto-deploy button, and the text you pasted doesn't confirm generic Express-app hosting is included. Genuinely **CANNOT VERIFY** without opening hPanel → Advanced → **Setup Node.js App** specifically (separate from the "Web Apps" ZIP/GitHub feature) and reporting what it offers.

---

## 4. Production Start Command (Server V2)

`server-v2/package.json`:
```
"build": "tsc -p tsconfig.json"
"start": "node dist/server.js"
```
`server-v2/tsconfig.json` has `rootDir: "src"`, `outDir: "dist"` — compiling `src/server.ts` deterministically produces `dist/server.js`. **This resolves a gap flagged in the prior Hostinger audit** (previously unconfirmed whether `start` and `build` agreed on the output path — they do).

Exact commands: `npm run build` then `npm run start`, or directly `node dist/server.js` after a build.

---

## 5–6. Port and Bind Address

`src/server.ts`: `export function createServer(): Server { return app.listen(env.PORT, () => ...); }`

- **Port**: `env.PORT`, from `src/config/env.ts` — `z.coerce.number().int().positive().default(4000)`. Fully configurable via the `PORT` environment variable; defaults to `4000` if unset.
- **Bind address**: `app.listen(env.PORT, ...)` passes **no host argument**. Node's `http.Server.listen(port)` with no host defaults to binding **all interfaces (`0.0.0.0`)** — not localhost-only. This matters for a shared-hosting Node app manager, which typically expects the app to listen on a specific port it assigns and then reverse-proxies to it; binding `0.0.0.0` is compatible with that model (it doesn't hard-restrict to loopback in a way that would block a proxy).

---

## 7. Does it assume PM2?

**No hard assumption.** `server-v2/package.json` has no `pm2` dependency, no `ecosystem.config.js` inside `server-v2/`. The only `ecosystem.config.cjs` in the repo (at root) targets the **legacy** `dist/server.cjs`, not Server V2 — confirmed in the prior audit and unchanged. `server.ts` implements its own `installShutdownHooks()` listening for `SIGINT`/`SIGTERM` and closing Prisma cleanly — this is generic graceful-shutdown handling, compatible with **any** process supervisor (PM2, systemd, a cPanel Node app manager, or none), not PM2-specific.

**PM2 verdict: NOT REQUIRED.** Whatever process manager Hostinger's Node.js app tooling uses natively (if it exposes one at all) should work equally well, since nothing in the code depends on PM2's specific API (no `pm2.js` config consumption, no cluster-mode-specific code).

---

## 8. Does it assume Nginx or a reverse proxy?

**No explicit assumption found.** Grepped for `trust proxy`, `X-Forwarded`, `app.set(...)` — none found in `server-v2/src`. The app does not call Express's `app.set('trust proxy', ...)`, meaning if it ever sits behind a reverse proxy that terminates HTTPS, `req.secure`/`req.ip` would reflect the proxy connection, not the original client, unless the hosting layer's proxy passes/rewrites this transparently. This is a **latent correctness gap** if deployed behind a proxy (e.g., rate-limiting or audit logging by IP could see the proxy's IP, not the client's) — worth fixing, but it is not a deployment **blocker**: the server runs fine either directly exposed or behind a proxy, just with this IP-attribution caveat behind one.

`COOKIE_SECURE` is an explicit env-driven toggle — the app expects **whoever terminates HTTPS** to tell it via this variable whether to mark cookies `Secure`, rather than assuming Nginx specifically.

---

## 9. Does it assume Docker?

**No.** No `Dockerfile` exists inside `server-v2/`. The only Docker artifact in the whole repo is `server-v2/docker-compose.test.yml`, which is test-infrastructure only (almost certainly a local Postgres container for running the test suite), not a runtime dependency of the app itself. **Fully compatible with a non-Docker shared-hosting environment.**

---

## 10. Is PostgreSQL hard-coded or configurable via `DATABASE_URL`?

**Both, in different senses — this is the key nuance:**

- The **connection string** is fully configurable: `prisma/schema.prisma` → `datasource db { url = env("DATABASE_URL") }`. You can point `DATABASE_URL` at any reachable Postgres instance without touching code.
- The **database engine/dialect** is **hard-coded**: `datasource db { provider = "postgresql" }` (`server-v2/prisma/schema.prisma:6`). This one line tells Prisma to generate Postgres-flavored SQL, use Postgres-only native types, and validate the schema against Postgres' feature set. **You cannot point this configuration at a MariaDB server just by changing `DATABASE_URL`** — Prisma will reject a MySQL/MariaDB connection string against a `provider = "postgresql"` schema. Changing the engine requires editing this line to `provider = "mysql"` (Prisma's MySQL connector is what's used to talk to MariaDB) **and** resolving every Postgres-specific feature below.

---

## 11–13. Postgres-Specific Prisma Schema Features and Raw SQL (exact counts, this repository)

| Feature | Count | Where | MariaDB (Prisma `mysql` provider) compatibility |
|---|---|---|---|
| `@db.Uuid` native type annotation | **144 occurrences** across `prisma/schema.prisma` (888 lines total) | Nearly every model's `id`, foreign-key, and reference columns | **Not supported.** MySQL/MariaDB has no native UUID column type in Prisma's type mapping; must become `@db.Char(36)` (or `String @db.VarChar(36)`) — a real, mechanical, but repo-wide schema edit. |
| `@default(uuid())` | **42 occurrences** | ID defaults across models | Prisma's `uuid()` default generator works identically under the `mysql` provider (it's Prisma-side, not DB-side) — **compatible as-is**, only the paired `@db.Uuid` annotation needs to change. |
| `Json` columns | **10 occurrences** | e.g. `organizations.legacyAliases`, `organization_settings.value` | MariaDB 10.5 (the account's version) supports `JSON` as an alias for `LONGTEXT` with a `CHECK (JSON_VALID(...))` constraint — Prisma's `mysql` provider does map `Json` fields to this. **Compatible, but with weaker validation guarantees than real Postgres `jsonb`** (no native binary JSON storage/indexing) — functionally fine for this app's apparent usage (settings blobs, alias arrays), not a blocker. |
| `mode: 'insensitive'` (case-insensitive search) | **12 call sites** across `administrative-structure` (3), `beneficiaries` (2), `board` (2), `aid-requests` (1), `documents` (1), `meetings` (1), `users` (1), `cli/primary-system-admin.ts` (1) | Every module's list/search endpoint that does a text `contains` filter | **Not supported by Prisma's `mysql` provider at all** — this option is Postgres-only in Prisma's query engine (it errors, it doesn't silently do something wrong, so at least this fails loudly rather than corrupting behavior). Under MySQL/MariaDB, case sensitivity is controlled by the **column's collation** instead (e.g. `utf8mb4_general_ci` is case-insensitive by default; `utf8mb4_bin` is case-sensitive) — the fix is to remove the `mode: 'insensitive'` argument from all 12 call sites and instead ensure the relevant columns use a case-insensitive collation at the schema level. Mechanical, but touches 8 files and needs care to preserve the exact current search behavior (Arabic text case-folding behavior may also differ between Postgres' ICU-based collation and MariaDB's collation implementation — worth explicit re-testing, not just a syntax port). |
| `Prisma.TransactionIsolationLevel.Serializable` | **4 occurrences**, all in `administrative-structure/repository.ts` (capacity checks, hierarchy-cycle detection, atomic transfer logic) | Concurrency-sensitive writes | MySQL/MariaDB support `SERIALIZABLE` isolation as a standard SQL isolation level and Prisma's `mysql` provider accepts the same enum value — **likely compatible**, though InnoDB's actual locking mechanics (gap locks, next-key locks) differ from Postgres' MVCC-based serializable implementation. The *outcome* (no two concurrent requests can double-assign the same position/capacity) should still hold, but this is a claim that would need to be re-verified with real concurrent-write tests against MariaDB, not assumed from the Postgres test results. |
| Raw SQL (`Prisma.$queryRaw`) | **1 file**: `src/modules/dashboard/repository.ts` | The dashboard's monthly-trend chart query | Uses `DATE_TRUNC('month', created_at)`, `TO_CHAR(..., 'YYYY-MM')`, and `::uuid`/`::text` PostgreSQL cast syntax — **all invalid in MySQL/MariaDB**. The MariaDB equivalent would use `DATE_FORMAT(created_at, '%Y-%m')` and no `::` casts at all (MySQL uses `CAST(x AS CHAR)` / implicit typing). This single query needs a full rewrite, not a syntax tweak — but it is genuinely isolated to **one file**. |

**Everything else in the schema** — the 7 enums, the `@@map`/`@map` table/column naming, standard `String`/`Int`/`DateTime`/`Decimal` columns, foreign keys, `@@unique`/`@@index` composite constraints, cascade rules — uses portable Prisma features with direct MySQL/MariaDB equivalents and is **COMPATIBLE as-is** (aside from the mechanical provider-line change).

---

## 14–15. Is MariaDB Migration Technically Possible, and What's the Scope?

**Yes, technically possible.** Prisma officially supports MySQL/MariaDB as a first-class `provider = "mysql"` datasource. Nothing found in this audit indicates a hard architectural blocker.

**Scope, stated as concrete, countable work items from this repository (not a guess):**

1. `prisma/schema.prisma` line 6: `provider = "postgresql"` → `"mysql"` (1 line).
2. `@db.Uuid` → `@db.Char(36)` (or equivalent): **144 occurrences**, one schema file, mechanical find/replace but must be reviewed since some of these 144 may be on optional/nullable foreign-key columns with different edge-case handling.
3. Remove `mode: 'insensitive'` from **12 call sites in 8 files**, and instead set an explicit case-insensitive collation (e.g. `utf8mb4_general_ci` or `utf8mb4_unicode_ci`, chosen for correct Arabic text handling) on the affected `String` columns via `@db.VarChar(n)` collation annotations or a database-level default collation.
4. Rewrite the one raw SQL query in `dashboard/repository.ts` from Postgres syntax (`DATE_TRUNC`, `TO_CHAR`, `::uuid`/`::text`) to MySQL/MariaDB syntax (`DATE_FORMAT`, `CAST`).
5. Regenerate all 15 migrations from scratch against the `mysql` provider (Prisma migrations are provider-specific SQL — the existing 15 Postgres migrations cannot be replayed against MariaDB; a fresh `prisma migrate dev` history must be generated from the corrected schema).
6. Re-run the full test suite (**615/616 tests** as of the last verified run) against a real MariaDB instance, not just typecheck-compile — several of these tests exercise search/filter behavior that depended on `mode: 'insensitive'`, and the isolation-level tests (Section above) specifically need real concurrent-write verification against MariaDB's locking model, not an assumption that "Serializable" means the same thing in both engines.
7. Spot-check Arabic-text collation behavior specifically (search-by-name, search-by-code across Beneficiaries, Users, Administrative Structure) since this app's primary content is Arabic and collation-driven case-insensitivity can behave differently across engines for non-Latin scripts — this is a **functional correctness risk unique to this app's content**, not a generic porting concern, and deserves explicit testing rather than assuming the Postgres-verified behavior carries over.

**This is a real, scoped, single-file-plus-one-schema-file porting effort** — not a rewrite, and not trivial either. Given that 615 tests already exist and pass against Postgres, the same suite re-run against MariaDB (once the schema/code changes above are made) would be the fastest way to get honest confidence, rather than assuming correctness from a code read alone.

---

## 16. Filesystem / Storage Requirements

**Confirmed by tracing the code, not just reading the interface:** `server-v2/src/storage/storage.ts` defines only an `ObjectStorage` **interface** — `put`/`signedUrl`/`remove` — with **zero concrete implementations anywhere in `src/`**, and the compiled `dist/storage/storage.js` output is literally `export {};` (nothing, because an interface compiles to nothing). The Documents upload path (`src/modules/documents/controller.ts`) reads the storage instance from `req.app.locals.objectStorage` — but **`app.locals.objectStorage` is never assigned anywhere in the codebase** (confirmed by a repo-wide search). `uploadDocument()` in `documents/service.ts` does defensively check `if(!storage) throw new HttpError(503, 'Storage provider not configured', 'DOCUMENT_STORAGE_ERROR')` — so this fails safely with a clear `503`, not a crash, but **the Documents feature would return this error for every upload attempt today, on any hosting target, including this one.** File upload itself is buffered via `multer.memoryStorage()` (RAM only, `50MB` per-file limit configured) — no disk write happens anywhere in Server V2's current code.

**Implication for Hostinger specifically**: this is not a hosting-plan limitation — the account's ~50 GiB storage and file-write access via SSH/File Manager are more than adequate for a local-disk `ObjectStorage` implementation once one is written. This is purely a **missing implementation in the app**, independent of which host it eventually runs on.

## 17. Background-Job / Queue Requirements

**None found.** No `bullmq`, `agenda`, `node-cron`, or comparable job-queue dependency in `server-v2/package.json`; no recurring `setInterval`/`setTimeout`-based scheduler in `src/`. (An earlier broad grep for "queue"/"agenda" only matched the **Meetings module's agenda-item** domain feature — an unrelated false positive, not a job queue.) **Server V2 is a single request/response HTTP process with no separate worker process to provision.**

## 18. Persistent-Process Requirements

**Yes — required.** `app.listen()` starts a long-lived Express HTTP server that must remain running continuously to serve requests; it is not a per-request CGI-style or serverless-function model. Combined with the graceful-shutdown handling (`SIGINT`/`SIGTERM` hooks that drain in-flight requests and close the Prisma connection before exiting), the code is written with the expectation of running under **some** process supervisor that restarts it if it exits — but as established in Section 7, nothing requires that supervisor to specifically be PM2.

---

## 19. Environment Variables Required for Production

From `server-v2/src/config/env.ts`'s Zod schema — this throws at startup (the whole process fails to boot) if any variable **without a default** is missing:

**Required, no default (process crashes on boot without these):**
`DATABASE_URL`, `JWT_ACCESS_SECRET` (min 32 chars), `JWT_REFRESH_SECRET` (min 32 chars), `JWT_ISSUER`, `JWT_AUDIENCE`.

**Have safe defaults but should be explicitly set for production:**
`NODE_ENV` (default `development` — **must** be set to `production`), `PORT` (default `4000`), `JWT_ACCESS_TTL`/`JWT_ACCESS_EXPIRES_IN` (default `15m`), `JWT_REFRESH_TTL`/`JWT_REFRESH_EXPIRES_IN` (default `30d`), `JWT_ALGORITHM` (default `HS256`), `COOKIE_SECURE` (default `false` — **must** be `true` in production, since gamalel-kheir.com already has SSL active), `CORS_ORIGINS` (default empty string, which per Section 10 of the earlier audit means CORS **fails closed** — must be explicitly set to the real production frontend origin, e.g. `https://gamalel-kheir.com`), `RATE_LIMIT_WINDOW_MS`/`RATE_LIMIT_MAX`, `LOG_LEVEL`, `PASSWORD_HASH_ROUNDS`, `MAX_FAILED_LOGINS`, `LOCKOUT_MINUTES`, `PASSWORD_RESET_TTL`/`PASSWORD_RESET_TOKEN_TTL_MINUTES`, `REFRESH_TOKEN_TTL`, `MAX_ACTIVE_SESSIONS`.

**Optional (email/password-reset delivery silently no-ops without them, per code elsewhere in this program's earlier review):**
`SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`.

---

## 20–21. Frontend as Static Vite Output

**Yes — already confirmed working.** `npm run build` (root) runs `vite build && esbuild server.ts ...`; the pure frontend portion is `vite build`, which produces a standard static `dist/` (client assets, `index.html`, PWA `sw.js`/manifest) — this was executed live and passed cleanly in the earlier Hostinger Production Readiness audit in this session history. Exact build command: **`vite build`** (or `npm run build`, which also builds the unrelated legacy server bundle alongside it — you'd only deploy the Vite-produced portion of that output for a static-hosting target). Output directory: `dist/` (Vite default, confirmed by the actual build output).

**Not yet resolved (carried over from the prior audit, still open):** the frontend has no production `VITE_*` variable pointing at a Server V2 API base URL — `.env.production` only contains Firebase-related keys. This must be added before a production build could reach a deployed Server V2 instance, wherever it ends up running.

---

## 22. Exact Production Start Command (Backend)

Already established in Section 4: **`node dist/server.js`**, after `npm run build` (`tsc -p tsconfig.json`) inside `server-v2/`.

---

## 23. Architecture Assumptions That Could Block Shared-Hosting/Web-Apps Deployment

| Assumption | Verified? | Blocking risk |
|---|---|---|
| Node.js 24.x specifically | Confirmed in code (`engines`) | **HIGH** — unverified whether Hostinger's Node selector for this account offers 24.x; this was the exact reason the earlier SSH command block was requested and is still outstanding |
| Persistent, always-on TCP listener | Confirmed in code | **MEDIUM–HIGH** — depends entirely on whether this account's "Web Apps" or a separate "Node.js App" feature genuinely keeps a custom Express process alive long-term vs. only building/serving specific frontend frameworks; unresolved from the hPanel text alone |
| PostgreSQL as the hard-coded schema provider | Confirmed in code | **HIGH as currently written** — the account only exposes MariaDB; Server V2 cannot connect to it today without the schema/code changes scoped in Sections 11–15 |
| Docker | Confirmed absent | Not a blocker — nothing requires it |
| Background workers/queues | Confirmed absent | Not a blocker — single process is sufficient, consistent with a shared-hosting Node app slot |
| PM2 specifically | Confirmed not required | Not a blocker — any supervisor works |
| Local disk for file storage | Confirmed unimplemented in code (not a hosting limitation) | **MEDIUM** — must be built regardless of host; the ~50 GiB/600k-inode account limits are not remotely close to being a constraint for this app's current storage usage (~265 MiB), so once implemented, this account has ample room |
| Reverse-proxy IP/HTTPS awareness | Confirmed absent (`trust proxy` never set) | **LOW** — a correctness gap (IP-based rate limiting/audit logging would see the proxy's IP if deployed behind one), not a hard deployment blocker |

---

# Summary

```
CURRENT HOSTINGER PLAN:
Unlimited Web Hosting

FRONTEND:
READY

NODE.JS SERVER V2:
CANNOT VERIFY
(Node 24.x is hard-pinned in code; whether this account's Node.js application
tooling offers 24.x, and whether that tooling supports a persistent custom
Express process at all as opposed to only specific frontend-framework builds,
is not knowable from the repository — this is exactly what the earlier
SSH command block was requested to establish, and that output is still pending.)

DATABASE:
Requires migration
(Schema currently hard-codes provider = "postgresql"; the account only
exposes MariaDB. Migration is technically straightforward — Prisma
officially supports MySQL/MariaDB — but is real, scoped engineering work,
not a config change: 144 @db.Uuid annotations, 12 mode:'insensitive'
call sites across 8 files, 1 raw-SQL query needing a full rewrite, and a
fresh migration history, all needing re-verification against MariaDB's
actual behavior, not assumed from the Postgres-passing test suite.)

PRISMA:
REQUIRES DATABASE ADAPTER MIGRATION

PM2:
NOT REQUIRED

PERSISTENT PROCESS:
YES

OVERALL DEPLOYMENT:
REQUIRES ADAPTATION
```

---

# Smallest Practical Architecture on the Plan Already Purchased

Based only on what this audit could verify, without assuming anything about capabilities that still need your SSH/hPanel confirmation:

```
gamalel-kheir.com (HTTPS, already active)
        |
        +---- Static React/Vite build (dist/)
        |     served directly by Hostinger's web server (Apache/LiteSpeed),
        |     via File Manager upload or the "Web Apps" GitHub/ZIP flow.
        |     No adaptation needed beyond adding a production API base URL
        |     env var to the frontend build (Section 20–21).
        |
        +---- /api/v2/* -> Server V2 (Node/Express)
        |     ONLY IF confirmed as deployable via Hostinger's Node.js App
        |     mechanism (Section 3 — still unverified) AND Node 24.x is
        |     available (Section 1–2 — still unverified).
        |     If either is unavailable, this is the one component that
        |     cannot run on this plan as-is; the code itself has no other
        |     blocker (no Docker, no PM2 requirement, no worker processes).
        |
        +---- MariaDB 10.5 (already provisioned on this account)
        |     replaces PostgreSQL, after the scoped schema/code port in
        |     Sections 11-15 — real work, but bounded and already counted.
        |
        +---- Local disk storage (this account's filesystem)
        |     once ObjectStorage gets a concrete implementation (Section 16)
        |     — current usage (~265 MiB of ~50 GiB) leaves enormous headroom.
        |
        +---- Firebase (unchanged, temporary)
              continues serving the ~73% of frontend routes not yet migrated
              to Server V2, exactly as today — no change required here to
              fit this hosting plan.
```

**The one open question that determines whether this whole architecture is even reachable on this plan** is Section 3/1–2 together: does this specific Hostinger account's Node.js tooling run a persistent custom Express process, and does it offer Node 24? Everything else in this audit (MariaDB port, storage, frontend) is scoped, bounded, non-VPS work. If Node/Express turns out to be unavailable on this plan even after checking hPanel's Node.js App Setup, the fallback within the "no purchase" constraint would be serving the frontend here and asking whether a **free-tier** external Node+Postgres/MySQL host (not a paid VPS) is acceptable for the API layer — but that is a decision for you to make, not one this audit assumes.
