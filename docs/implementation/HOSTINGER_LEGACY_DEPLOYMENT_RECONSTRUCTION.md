# Hostinger Legacy Deployment Reconstruction — Jamal Al-Khair

**Scope:** Read-only. No code, package.json, Prisma schema, or Hostinger account changes made. Goal: reconstruct what the pre-Server-V2 production deployment *actually was*, using only repository/git-history evidence, and use that as the real baseline — not a theoretical one.

---

## 1. Executive Conclusion

**The central premise driving this task — that the application had a previously working deployment on Hostinger before Server V2 — is not supported by any evidence found in this repository or its git history.** No `.htaccess`, no PHP file, no Apache/Nginx config, no commit message, and no historical file anywhere in the repo's history references Hostinger. The two files that *do* reference Hostinger (`hostinger_deployment.md`, `ecosystem.config.cjs`) exist only in the current uncommitted working tree — git shows **zero commits ever added them** — meaning they are recent planning artifacts (very likely produced earlier in this same multi-session review program, before this audit), not evidence of a historical working deployment.

**What the evidence actually shows**: the application's real, provable legacy production architecture was **Firebase Hosting (static frontend) + Firebase Auth + Firestore + Firebase Storage + a Firebase Cloud Function (`functions/`, deployed as `firebase deploy --only functions:aiAdminQuery`) for the AI Admin Assistant feature**. This is confirmed by `firebase.json`'s hosting config, `.firebaserc`'s live Firebase project binding, and the legacy Express auth middleware itself verifying Firebase ID tokens. The root `server.ts` Express server's own deployment target could not be confirmed anywhere in the repository — no hosting config, container file, or process manager config from that era exists for it. It is `CANNOT VERIFY` whether `server.ts` was ever deployed anywhere in production, on Hostinger or otherwise.

This changes the correct framing of the task: there is no legacy Hostinger runtime to "reconstruct" — the real, evidenced baseline is a **static-hosting + BaaS (Backend-as-a-Service)** architecture, which is a genuinely useful precedent, just not the one named in the request. Section 11 uses this corrected baseline.

---

## 2. What the Old Production Architecture Actually Was

| Layer | Evidence | Conclusion |
|---|---|---|
| Frontend hosting | `firebase.json`: `"hosting": { "public": "dist", "rewrites": [{ "source": "**", "destination": "/index.html" }] }` | **Firebase Hosting**, serving the Vite-built static `dist/` with standard SPA rewrite |
| Firebase project | `.firebaserc`: `"default": "gen-lang-client-0227374523"` | A real, specific Firebase project was configured and bound — not a placeholder |
| Authentication | `server/middleware/auth.ts`: `getAdminAuth().verifyIdToken(token, true)`, rejects requests without a valid Firebase ID token | **Firebase Auth** was the authentication backbone, used even by the custom Express API (`requireApiAuth`) |
| Database | `firestore.rules`, `firestore.indexes.json` present since early in the project's history; `firebase.json`'s `"firestore"` block references a named Firestore database | **Firestore** |
| File storage | `storage.rules` present | **Firebase Storage** |
| AI Admin Assistant feature | `functions/package.json`: `"deploy": "npm run build && firebase deploy --only functions:aiAdminQuery"`, dependencies `firebase-functions`, `firebase-admin`, `@google/genai` | **Firebase Cloud Function**, a distinct, separately deployed unit named `aiAdminQuery` — not the root `server.ts` |
| Root `server.ts` (Express, 720 lines, Gemini AI + email/OCR + `requireApiAuth`) | No hosting config, Dockerfile, Cloud Run/App Engine manifest, Procfile, or process-manager config from any point in git history references how or where this file was ever run in production | **CANNOT VERIFY** — no evidence this was ever deployed anywhere, Hostinger or otherwise. It may have run only in local development, or its production deployment mechanism was never committed to this repository. |
| PHP / `.htaccess` / Apache rewrite mechanism | Full-repository and full-history search: zero matches, at any commit | **Confirmed absent — never existed at any point in this project's history** |

---

## 3. Evidence From Repository / History

- The project's true origin: `e7988ba feat: Initialize AI Studio app for charity aid management` (2026-03-12) — this is a **Google AI Studio**-scaffolded application. AI Studio's standard generated-app pattern is exactly what's found here: a Vite/React frontend + Firebase (Hosting/Firestore/Auth/Storage) + optionally a Cloud Function for a specific AI feature. This is strong corroborating context for why Firebase, not Hostinger, is the real evidenced target.
- `firebase.json` and `.firebaserc` did **not** exist in the first two commits (`681c4f7`, `e7988ba`) — confirmed directly (`git show 681c4f7:firebase.json` → `fatal: path ... exists on disk, but not in '681c4f7'`). They were introduced later, in commit `3c17112` ("osama", 2026-06-09) per `git log --follow`.
- `hostinger_deployment.md` and `ecosystem.config.cjs`: `git log --follow --oneline -- <file>` returns **empty** for both — meaning no commit in this repository's entire history has ever added them. `git ls-files` confirms they are currently tracked (staged), consistent with the "uncommitted work" state already noted in this program's first Hostinger audit (they appeared as `A` in `git status`). **They document an aspiration/plan, not a historical fact.**
- `git log --oneline -i --grep="hostinger|deploy|htaccess|pm2"` across all commits: **zero matches**. No commit message in this project's entire history ever mentions Hostinger, PM2, or a deployment event.
- README.md history: no mention of Hostinger at any point.
- `functions/` directory: a fully separate Node project (`jamal-alkhair-functions`, `engines.node: "20"`) with its own `package.json`, deployed via the Firebase CLI directly to Cloud Functions — this is real, runnable infrastructure, distinct from and unrelated to the root `server.ts`.

---

## 4. Exact Files Involved

**Confirmed real (Firebase) legacy architecture:**
`firebase.json`, `.firebaserc`, `firestore.rules`, `firestore.indexes.json`, `storage.rules`, `functions/package.json`, `functions/src/`, `functions/tsconfig.json`.

**Unresolved (root Express server, deployment target unknown):**
`server.ts`, `server/middleware/auth.ts`, `server/` subdirectory generally.

**Recent, uncommitted, aspirational (not historical evidence):**
`hostinger_deployment.md`, `ecosystem.config.cjs`, `docs/hostinger-migration-plan.md` (all three already flagged as mutually inconsistent/stale in this program's first Hostinger audit — this reconstruction adds the additional fact that two of the three have no git history at all).

**Confirmed absent, at every point in history:**
Any `.htaccess`, any `*.php` file, any Apache/Nginx config, any Cloud Run/App Engine manifest, any `Procfile`.

---

## 5. How the Old Deployment Worked

To the extent it can be reconstructed from evidence: a developer would run `vite build` (or the AI-Studio-generated equivalent), producing `dist/`, then `firebase deploy --only hosting` would publish it to Firebase Hosting under the `gen-lang-client-0227374523` project. The app would authenticate users directly against Firebase Auth from the browser, read/write Firestore directly from the browser (per the extensive direct-Firestore-access pattern documented in this program's first audit — 26 files still import Firebase, 12 use `onSnapshot`), and store files in Firebase Storage. The one server-side compute unit with **provable** deployment tooling is the `aiAdminQuery` Cloud Function, deployed independently via `firebase deploy --only functions:aiAdminQuery`.

**Where `server.ts` fit into this picture is not reconstructable from evidence.** Given it also implements Gemini AI calls and email/OCR features with its own `requireApiAuth` Firebase-token-checking middleware, it may have been an **alternate or superseding** implementation of similar functionality to the Cloud Function, run only locally during development, or deployed through some external, uncommitted mechanism (a separate hosting account, a personal machine, a platform never documented in this repo). Any of these are plausible; none is provable. Marking this `CANNOT VERIFY` is the honest answer, not a guess in either direction.

---

## 6. What Changed When Server V2 Was Introduced

Server V2 (`server-v2/`) replaced the *aspiration* of a self-hosted Express+SQL backend with a real, working one: PostgreSQL via Prisma, JWT-based auth, 15 domain modules, independently verified in this program to be functionally correct (615/616 tests passing, live HTTP behavior confirmed). This was new work layered on top of the existing Firebase-based frontend, not a replacement for the Hostinger deployment — because, per Sections 1–5, there is no evidence a Hostinger deployment ever existed to replace. What Server V2 actually replaced, piece by piece and only partially (≈27% of frontend routes per this program's first audit), is direct Firestore access from the browser.

---

## 7. Why Server V2 Currently Differs From the Old Deployment

Because the "old deployment" was a **BaaS pattern** (Firebase Hosting + Firestore + Firebase Auth, no self-managed database or persistent server process required for the core app, aside from the one narrowly-scoped Cloud Function), and Server V2 is a **traditional self-hosted pattern** (Postgres + Prisma + a persistent Express process requiring a real Node runtime and process supervision). These are architecturally opposite approaches to hosting. The mismatch you're now hitting against Hostinger's Unlimited plan isn't a regression from a working Hostinger setup — it's the natural consequence of choosing a self-hosted architecture for Server V2 while the only proven precedent this project has ever had is a BaaS one, which happens to map cleanly onto exactly the two things Hostinger's Unlimited plan *does* offer (static hosting, MariaDB) and not onto the one thing it needs for Server V2 as currently built (a persistent Node process).

---

## 8. Hostinger Capabilities We Actually Have

Per your fresh hPanel discovery, confirmed present:

- SSH Access
- PHP Configuration / PHP Info
- MariaDB/MySQL management + phpMyAdmin (database `u877505129_gamal_elkhair`, ~4 MB, already provisioned)
- DNS Zone Editor
- Cron Jobs
- Git
- Cache Manager
- Password Protect Directories, IP Manager, Hotlink Protection, Folder Index Manager, Fix File Ownership, Activity Log
- Static web hosting (the "Web Apps" Vite/React flow, already confirmed compatible with a static frontend build in this program's second audit)

**Confirmed absent** (your own fresh discovery, most important facts of this whole task):
- No Setup Node.js App / Node.js Selector
- No PM2 manager
- No PostgreSQL manager

---

## 9. Incompatibilities

| Server V2 requirement | Hostinger capability | Verdict |
|---|---|---|
| A persistent, always-listening Node/Express process (`app.listen()`, no serverless model) | No Node.js Selector/App tooling exists on this account | **INCOMPATIBLE as currently architected** — there is no confirmed mechanism on this plan to keep an arbitrary Node process alive and reachable over HTTP |
| PostgreSQL (`provider = "postgresql"` hard-coded in `prisma/schema.prisma`) | Only MariaDB/MySQL available | **INCOMPATIBLE as currently configured** — requires the scoped Prisma/MariaDB port already detailed in this program's third audit (144 `@db.Uuid` annotations, 12 `mode:'insensitive'` call sites, 1 raw-SQL rewrite) |
| Node.js `>=24 <25` engine pin | No Node runtime exposed on this plan at all (not just a version question — no runtime) | **INCOMPATIBLE**, and moot until/unless a Node execution path is found (see Section 10) |
| PM2 | Not present on this plan | **Not required by the code anyway** (confirmed in this program's third audit — no PM2-specific dependency), so this specific incompatibility is irrelevant once/if a Node runtime path exists |

---

## 10. Compatible Architecture Options (Existing Plan Only)

Given the confirmed absence of any Node runtime on this plan, here are the real, non-VPS, non-upgrade options, ranked by how well they fit what's actually available:

**Option A — Static frontend + Firebase (unchanged), Server V2 not deployed to Hostinger at all.**
Deploy only the React/Vite build to Hostinger's static "Web Apps" flow. Keep every currently-Firebase-dependent screen exactly as-is. Server V2 simply isn't reachable in production yet — the ≈2 fully-migrated and 9 hybrid routes (per this program's first audit) would need to either fall back to their pre-migration Firebase behavior or remain unavailable until a Node-capable path is found. This uses **only** confirmed-available capabilities and requires **zero** database porting work yet. It is the smallest, safest path in the strict sense of "ships something today," but it does not advance the Server V2 migration at all.

**Option B — Static frontend + Server V2 running elsewhere, MariaDB still local to Hostinger via Remote MySQL.**
Hostinger's hPanel explicitly lists **Remote MySQL** as available. This means the existing `u877505129_gamal_elkhair` MariaDB database could, in principle, be reached from a Node process running somewhere with a Node runtime (a free-tier external host) while still using the database resource you've already paid for and provisioned here. This still requires the MariaDB/Prisma port work already scoped in the third audit, and it requires a Node execution environment that is **not this Hostinger plan** — which is outside your stated "no new purchase" constraint unless a genuinely free-tier option is separately approved. I am not recommending this without your explicit sign-off, per your standing instruction not to recommend anything beyond the existing paid plan.

**Option C — PHP bridge/API in front of MariaDB, replacing Server V2's role entirely for the shared-hosting deployment.**
Technically possible (Hostinger has real PHP support, confirmed), but this means writing and maintaining a **second, parallel backend implementation** in an entirely different language, duplicating every business rule, validation rule, and authorization check already built and independently verified in Server V2's 15 TypeScript modules (Section 15 covers the real cost and risk of this path — it is substantial and carries meaningful security re-verification burden, since the whole authorization/tenant-isolation model would need to be re-implemented and re-proven in PHP, not just translated).

**Option D — Cron-job-driven batch processing for anything that doesn't need to be a live API.**
Hostinger's Cron Jobs feature is confirmed available and could run scheduled PHP or CLI scripts. This has no bearing on Server V2's actual requirement (a live, request/response HTTP API for user-facing screens) — cron jobs cannot serve synchronous API requests. This option only matters if/when Server V2 grows an actual background-job requirement (Section 16 of this program's second audit already confirmed none exists today).

---

## 11. Recommended Architecture WITHOUT Buying Anything

Given the corrected baseline (Section 1–7) and the confirmed hPanel capabilities (Section 8), the smallest, safest path that uses **only** what this plan actually offers today is **Option A**: deploy the static frontend to Hostinger now, leave Server V2 undeployed to this plan for the moment, and keep Firebase serving everything it already serves. This is not a regression — per Section 1, there was never a working Hostinger deployment to regress from. It is the first real, evidenced production deployment this project would have to Hostinger specifically.

This does **not** resolve the underlying tension (Server V2 needs a Node runtime, this plan doesn't confirm having one) — it defers that decision rather than forcing a bad one. The database and code-porting work scoped in this program's third audit remains valid preparatory work regardless of which option is ultimately chosen for where Server V2 itself runs, since Option B also depends on it and Option C would only avoid it by duplicating the same logic elsewhere.

---

## 12. Minimum Migration Required

To execute Option A (the only option fully compatible with confirmed capabilities and today's "no purchase" constraint):

1. Add the frontend's missing production environment configuration (already flagged as absent in every audit in this program) — but pointed at nothing-yet for Server V2, since Option A doesn't deploy it.
2. Build (`vite build`) and deploy the static `dist/` via Hostinger's confirmed Web Apps Vite/React flow.
3. No Prisma, database, or Server V2 code changes are required for Option A specifically.

If/when a Node-capable path is found or approved (Option B) or explicitly chosen (Option C, with its added cost acknowledged), the minimum additional work is exactly what this program's third audit already scoped: the `provider="mysql"` change, 144 `@db.Uuid` conversions, 12 `mode:'insensitive'` removals, 1 raw-SQL rewrite, and a fresh migration history.

---

## 13. Risk Assessment

- **Highest risk: acting on the unverified premise that Hostinger previously ran this app.** Building a deployment plan around a nonexistent precedent would waste effort reconstructing infrastructure that never existed instead of designing for what's actually available. This report corrects that before any further planning happens.
- **Option A risk**: freezes Server V2's production rollout — the modules already built and verified (Users, Beneficiaries, Board, etc.) remain inaccessible to real users until a Node-capable path is resolved. This is a business/timeline risk, not a technical one.
- **Option B risk**: depends on a Node host outside this Hostinger plan, which is explicitly out of scope for this task unless you separately approve it — flagging, not recommending.
- **Option C risk**: highest technical/security risk of all options — re-implementing tenant isolation, RBAC, and financial-approval-ceiling logic in a second language creates two sources of truth that can drift out of sync, and any gap in the PHP re-implementation reopens exactly the class of privilege-escalation risk this program's earlier audits confirmed Server V2 currently guards against correctly.
- **Firebase-remains risk**: none beyond what already exists today (Section 9 of this program's first audit) — Option A changes nothing about Firebase's current exposure.

---

## 14. Security Implications

No new security exposure is introduced by Option A itself — it's a subset of what's already running. The main security-relevant finding from this reconstruction task specifically: the legacy `server/middleware/auth.ts` verifies Firebase ID tokens with `verifyIdToken(token, true)` (the `true` argument requests **revocation checking**, a genuinely good practice) — this is a real, positive security detail worth preserving if `server.ts` or an equivalent ever does get deployed anywhere, Hostinger or otherwise.

---

## 15. Deployment Sequence (Option A)

1. Build the frontend (`vite build`).
2. Deploy `dist/` via Hostinger's confirmed Web Apps flow for Vite/React.
3. Verify the deployed site loads and Firebase-backed screens function identically to local dev (a live check, not assumed).
4. Leave Server V2 and the MariaDB/Prisma port as prepared-but-not-yet-deployed work, pending your decision on Option B vs. C vs. a future re-evaluation of this plan's Node capabilities.

---

## 16. Items That Require Live Hostinger Verification

- Whether "Remote MySQL" (Section 10, Option B) as listed in hPanel actually permits connections from an arbitrary external IP/host, or only from specific pre-registered ones — **BLOCKED BY ENVIRONMENT**, not tested here.
- Whether the Web Apps Vite/React flow handles SPA client-side routing correctly (rewrite-to-`index.html` behavior) without additional configuration — **BLOCKED BY ENVIRONMENT**, should be confirmed with a real deploy-and-click-through test once Option A is executed.
- Whether any other, less-visible Node execution path exists on this account that wasn't listed among the Advanced-tab items you shared (some Hostinger plans expose Node differently than a dedicated "Node.js Selector" tile) — **BLOCKED BY ENVIRONMENT**, worth one more explicit look before fully ruling it out, since its absence from the Advanced tab is strong but not 100% exhaustive evidence.

---

## 17. Final GO / NO-GO Recommendation

**GO on Option A** (static frontend to Hostinger, Firebase unchanged, Server V2 not deployed here yet) — it uses only confirmed capabilities, requires no purchase, no upgrade, no database migration, and is a strict subset of what's already running safely today.

**NO-GO on deploying Server V2 to this plan as currently architected** — there is no confirmed Node runtime on this account to run it on. This is not a permanent NO-GO on Server V2 reaching production on this domain; it's a decision point that needs your input (Option B vs. C vs. re-checking for a hidden Node path per Section 16) before further engineering effort goes into the MariaDB port for a specific deployment target.

---

# Summary

```
CURRENT HOSTING:
Hostinger Unlimited Web Hosting — SSH, MariaDB/phpMyAdmin, PHP, Cron Jobs,
Git, static Web Apps (Vite/React confirmed). No Node.js Selector, no PM2,
no PostgreSQL manager.

LEGACY DEPLOYMENT:
Firebase Hosting (static frontend) + Firebase Auth + Firestore + Firebase
Storage + one Firebase Cloud Function (aiAdminQuery). No evidence this
project was ever deployed to Hostinger, at any point in its git history.
The root server.ts Express server's own production deployment target
could not be verified from any evidence in the repository.

SERVER V2:
Requires a persistent Node.js process and PostgreSQL — neither is
confirmed available on this Hostinger plan. Not deployable here as
currently architected without either finding/approving a Node-capable
path elsewhere (Remote MySQL can still point at the existing MariaDB
database) or duplicating its logic in PHP (not recommended — see Section 13).

REQUIRED CHANGES:
None to deploy the static frontend today (Option A). The MariaDB/Prisma
port already scoped in this program's third audit remains the correct
next step only once a Node-capable target is chosen.

FIREBASE:
Keep — temporary, unaffected by any option in this report.

MARIADB:
Optional today (not required for Option A); required if/when Server V2
is deployed anywhere, since it's the only SQL engine this Hostinger
plan actually provides.

NODE.JS:
Not available on this Hostinger plan (confirmed absent from Advanced
tab). Required by Server V2 as currently built — this is the real
blocker, not a code issue.

PRODUCTION PATH:
Deploy the static React/Vite frontend to Hostinger now (Option A).
Decide separately, with your explicit input, how Server V2 reaches
production — Remote MySQL to an external Node host, a PHP
reimplementation, or a fresh check for a hidden Node capability on
this account.

ADDITIONAL PURCHASE:
NO

UPGRADE:
NO
```
