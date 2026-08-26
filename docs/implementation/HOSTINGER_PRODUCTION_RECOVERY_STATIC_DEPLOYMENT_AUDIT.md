# Jamal Al-Khair — Production Recovery & Static Deployment Audit

**Scope:** Diagnostic only. The one non-diagnostic action taken was running the normal production build command, as explicitly permitted ("temporary build artifacts"). No application code, Prisma schema, Firebase config, or Hostinger account was touched.

---

## TASK 1 — Current Frontend State

1. **Active entry point**: `src/main.tsx` → `src/App.tsx`. `App.tsx`'s `ApplicationEntry` component does pathname-based dispatch: `/dashboard` and `/users` render Server V2-integrated screens directly; `/` and `/login` render the Server V2 login screen; anything matched by `resolveRoute()` (the app-shell route catalog) renders `ServerV2MigrationRoute`; everything else falls through to `LegacyMainApp` (lazy-loaded from `./app/MainApp`), wrapped in `LegacyApplicationProviders`. This is unchanged from every prior audit in this program.

2. **Is the frontend still capable of running against Firebase?** **Yes, fully.** `LegacyApplicationProviders`/`LegacyMainApp` and the entire Firebase SDK surface (23 files importing `firebase/firestore`, 5 importing `firebase/storage`, 1 importing `firebase/auth`) remain intact and unmodified. Nothing in this session's inspection found any code path that has been severed from Firebase.

3. **Which routes currently use Firebase?** Per `src/app-shell/route-metadata/catalog.ts` (unchanged since the first audit in this program): 13 routes marked `dataSourceStatus: 'firebase-legacy'` (field-tasks, secret-cases, correspondence, operating-year, the 4 seasonal-project routes, seasons-budget, settings, audit, super-admin, admin-assistant) plus 9 routes marked `'hybrid'` (beneficiaries, aid-requests, budget, admin-structure, board-members, board-decisions, reports, notifications, documents) that mix Firebase and Server V2 calls.

4. **Which routes currently call Server V2 / `/api`?** 2 routes marked `'server-v2'` (dashboard, users) fully, plus the 9 `'hybrid'` routes partially. 3 routes (`policy-general`, `policy-governance`, `policy-finance`) are `'static'` — no backend call of either kind.

5. **Feature flag controlling Server V2 usage?** Not directly — there is no single flag that toggles Server V2 on/off. Routing is hardcoded per-pathname in `App.tsx` plus the route catalog's `dataSourceStatus`. The one related flag, `VITE_ENABLE_LEGACY_MIGRATION`, controls something different: a client-side, super-admin-gated **data migration routine** (`checkAndMigrateData()`), not which backend a route calls. It defaults to unset/false-equivalent and is present but empty in `.env.production` (confirmed by reading the file directly — the key exists with no value, meaning this migration trigger is inert in the current production env file as-is).

6. **Does the current build depend on Server V2?** **No, not for the build to succeed** — confirmed empirically in Task 2 below: the build completes with zero errors and no Server V2 process needs to be running. At **runtime**, the 2 fully-`server-v2` routes and the 9 `hybrid` routes will make network calls to a Server V2 API; if that API isn't reachable in production, those specific screens will show request failures (401/network errors) rather than the build failing — this is a runtime/UX concern, not a build blocker, and it is not new: `.env.production` has never contained a Server V2 API base URL in any audit in this program.

7. **Latest known-good Git state for the frontend**: Cannot be stated with confidence from commit history alone — the working tree currently has **105 uncommitted changes** (confirmed via `git status --short | wc -l`, consistent with every prior audit in this program), and the most recent commit (`a6d4563`, 2026-07-12) predates most of the work this program has independently verified as functioning (Server V2 modules, the dashboard redesign, etc.). The most defensible answer: **the current uncommitted working tree is the latest known-good state**, since it is what just built successfully in Task 2 — not any specific prior commit, which would be a regression from everything since 2026-07-12.

---

## TASK 2 — Build Validation

**Exact command run**: `npm run build`, which executes `vite build && esbuild server.ts --bundle --platform=node --format=cjs --packages=external --sourcemap --outfile=dist/server.cjs` (the root `package.json` `build` script, unmodified).

**Result: SUCCESS.** Full output captured live in this session:

- `vite v6.4.3 building for production... ✓ 4668 modules transformed... ✓ built in 36.27s`
- **Zero TypeScript errors, zero Vite errors, zero missing-import errors.**
- One informational (non-error) notice from Vite: `NODE_ENV=production is not supported in the .env file. Only NODE_ENV=development is supported...` — this is Vite's own build-time guard explaining that it manages `NODE_ENV` itself and ignores any `NODE_ENV=production` line inside `.env`/`.env.production`; it does **not** fail the build and does not need fixing for this task's purposes (Vite always produces a production build under `vite build` regardless of this variable).
- One pre-existing advisory (not an error): a chunk-size warning for `vendor-core` (1,580.70 kB) and several others over 500 kB, including `vendor-firebase` (664.77 kB, gzip 157.61 kB) — same warning seen in every prior build in this program, unrelated to correctness.
- PWA generation succeeded: `dist/sw.js`, `dist/workbox-2fbc6a65.js`, 78 precached entries.
- The `esbuild` step also succeeded, producing `dist/server.cjs` (62.3kb) — this is the **legacy** Express server bundle, irrelevant to a static deployment but not an error either.

**Missing environment variables**: none caused a build failure. `.env`, `.env.local`, and `.env.production` all exist physically on disk (confirmed via `ls -la`) despite showing as deleted (`D`) in `git status` — they were untracked from git (a prior deliberate secrets-hygiene cleanup, already noted in this program's first audit) but never removed from the filesystem, so the build read them normally.

**Generated `dist/` location**: `dist/` at repo root, containing `index.html`, `assets/*.js`/`*.css`, `manifest.webmanifest`, `sw.js`, `workbox-*.js`, `registerSW.js`, plus the unrelated `server.cjs`/`server.cjs.map`.

**No code changes were made to achieve this result** — the build succeeded as-is, on the first attempt, with no diagnosis-and-fix cycle needed.

---

## TASK 3 — Firebase Runtime Dependency Inventory

| Firebase SDK area | File count (this session's grep) | Classification | Backing modules |
|---|---|---|---|
| `firebase/auth` | 1 file | **AUTH** | Legacy login/session handling for every non-Server-V2 screen |
| `firebase/firestore` | 23 files | **FIRESTORE** | The bulk of legacy data access — beneficiaries, aid requests (legacy portions), field tasks, secret cases, correspondence, operating year, all 4 seasonal-project modules, seasons budget, settings, audit, super-admin, admin-assistant, plus the legacy portions of hybrid modules |
| `firebase/storage` | 5 files | **STORAGE** | File/document upload-download for legacy-backed screens (distinct from Server V2's own unimplemented `ObjectStorage`, covered in this program's earlier audits) |
| `firebase/functions` / `httpsCallable` | 0 files | **CLOUD FUNCTION** | **None found in the current frontend** — the one confirmed Cloud Function in this project (`aiAdminQuery`, per the previous Legacy Deployment Reconstruction audit) is not called via the client Functions SDK from anywhere in `src/` today; if it's invoked at all, it isn't from this code path |
| — | — | **OTHER** | The production build also still bundles a full `vendor-firebase` chunk (664.77 kB) regardless of which specific screen a user visits, since it's a shared vendor chunk, not code-split per Firebase feature |

**Module classification** (cross-referenced against the route catalog, Task 1 item 3–4): Firebase-backed = 13 legacy + partially 9 hybrid routes. Server-V2-backed = 2 full + partially 9 hybrid routes. This split is unchanged from every audit in this program — this task did not find any new migration progress or regression since the last check.

---

## TASK 4 — Hostinger Static Deployment Readiness

- **Required build command**: `vite build` (the frontend-only portion of `npm run build`; the `esbuild server.ts` half is irrelevant to a static deployment and can simply be ignored — its output isn't uploaded).
- **Output directory**: `dist/` — confirmed by this session's actual build run, not assumed.
- **SPA routing requirement — corrected finding, more favorable than every prior audit in this program assumed**: the app uses **`HashRouter`**, not `BrowserRouter` (`src/providers/AppProviders.tsx:2`, confirmed: `import { HashRouter } from 'react-router-dom'`, and independently corroborated by this program's earlier dashboard-preview evidence, which loaded the app at `http://127.0.0.1:3000/#/dashboard`). **This means no server-side rewrite rule is required at all.** Every prior audit in this program flagged "SPA rewrite/`.htaccess` configuration" as an open requirement — that was based on an assumption about client-side routing that this task's direct code inspection now corrects: with `HashRouter`, all route state lives after the `#` in the URL, which the browser never sends to the server, so a plain static file server serving `index.html` at the root is sufficient for every route in the app, including deep links.
- **Required environment variables**: `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_STORAGE_BUCKET`, `VITE_FIREBASE_MESSAGING_SENDER_ID`, `VITE_FIREBASE_APP_ID`, `VITE_FIREBASE_DATABASE_ID` (all present in `.env.production` as confirmed by this session's direct read) — these are embedded into the build **at build time**, not read at runtime, so whatever values are in `.env.production` when `vite build` runs are what ships. `VITE_ENABLE_LEGACY_MIGRATION` is present but empty (inert). No Server V2 API base URL variable exists — consistent with every prior audit.
- **Is `/api/*` required for the current frontend to function at all?** **No, not for the app to load and for Firebase-backed screens to work.** It is required only for the 2 fully-`server-v2` routes (`/dashboard`, `/users`) and partially for the 9 `hybrid` routes to fetch real data — those specific screens would show request failures without a reachable Server V2 API, but this does not prevent the rest of the application (the 13 Firebase-legacy routes, the 3 static policy routes, and login itself, which per Task 1 item 1 routes through `ServerV2LoginScreen`) — **note**: login itself (`/` and `/login`) is currently wired to the **Server V2** login screen, not a Firebase login screen, per `App.tsx`'s routing logic. This is an important nuance: **without a reachable Server V2 API, users could not log in through the current entry flow at all**, even though most of the app's data screens are still Firebase-backed. This is the single most consequential finding of Task 4.
- **Can Firebase-backed routes work without `/api`?** Yes, for their own data access — but they are only reachable *after* a successful login, and login itself currently depends on Server V2 (see above). This is a real, structural blocker for a "frontend-only, Firebase-only" deployment today, not a hypothetical one.
- **Is a rewrite configuration needed?** **No** — corrected from prior audits, per the `HashRouter` finding above.

---

## TASK 5 — Production Decision

```
STATUS: BLOCKED BY SERVER V2 DEPENDENCY
```

This is not `BLOCKED BY FRONTEND BUILD` — the build succeeds cleanly, verified live in this session. It is not `BLOCKED BY MISSING ENVIRONMENT CONFIGURATION` in the sense of a build-breaking gap — every variable the *build* needs is present. The blocker is specifically that **the current entry flow's login screen requires a reachable Server V2 API**, and Section on Task 4's Hostinger readiness in every prior audit in this program has established that Server V2 has no confirmed deployment path on the existing Hostinger plan yet. Deploying the static `dist/` as-is today would put a working, buildable frontend online whose login screen cannot succeed without Server V2 being reachable somewhere.

### A. What is working now
- The production build itself: clean, zero errors, verified live in this session.
- Firebase Auth/Firestore/Storage SDKs: fully intact, unmodified, would function normally for any screen reached *after* login.
- `HashRouter`-based client-side routing: requires no server rewrite configuration, simplifying static deployment.
- All Firebase environment variables needed for the build: present in `.env.production`.

### B. What is blocking deployment today
- The app's actual entry/login path (`/` and `/login` in `App.tsx`) is wired to `ServerV2LoginScreen`, which depends on a reachable Server V2 API — and per this program's own prior, still-unresolved audits, there is no confirmed Node-capable deployment target for Server V2 on the current Hostinger plan.
- No production `VITE_*` variable exists anywhere in `.env.production` pointing at a Server V2 API base URL — even if a Node-capable host were found today, the frontend build has no configured way to reach it yet.

### C. Exact files that would need modification, if any
**None to make the build succeed** — it already does. To make a **static-only, Firebase-only** deployment functionally usable today (i.e., to unblock Task 5 without deploying Server V2 anywhere), the only path that respects "no architectural changes" would be a **narrow, reversible routing change**: making `/` and `/login` render a Firebase-based login screen instead of `ServerV2LoginScreen` when no Server V2 API is configured/reachable, in `src/App.tsx`. This is explicitly **not implemented in this task**, per your instruction to diagnose only — it's named here only because Task 5-C asked for the exact files, and this is the one place the actual blocker lives.

### D. Exact Hostinger actions required (for today's static deployment only, once B is resolved or explicitly accepted as-is)
1. Build (`vite build`) and upload the contents of `dist/` via Hostinger's confirmed static Web Apps (Vite/React) flow — already established as compatible in this program's prior audits.
2. No rewrite/`.htaccess` configuration is needed, per the `HashRouter` finding in Task 4.
3. No database, Node, or backend configuration is needed for this specific narrow deployment, since the static frontend has no server-side component of its own.

### E. What must NOT be changed (and was not changed in this task)
- Server V2: untouched, fully preserved.
- Firebase: untouched, fully preserved — all SDK usage, config, and rules remain exactly as found.
- Prisma schema and PostgreSQL configuration: untouched.
- Database architecture and authentication architecture: untouched.
- Hostinger account/DNS: not accessed in any modifying way — this task performed only local repository inspection and one local build.
- Git history: untouched — no commits, resets, or rebases performed.

---

**NO ARCHITECTURAL CHANGES MADE.**
**SERVER V2 PRESERVED.**
**FIREBASE PRESERVED.**
**HOSTINGER NOT MODIFIED.**
