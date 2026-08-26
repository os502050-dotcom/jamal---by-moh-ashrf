# تقرير التدقيق الشامل قبل الإنتاج — مؤسسة جمال الخير
**التاريخ:** 1 أغسطس 2026  
**المشروع:** gen-lang-client-0227374523  
**قاعدة Firestore:** ai-studio-ff261fcf-6bc2-4eb9-b21d-3a90f76ee9df  
**نوع التدقيق:** قراءة فقط — لم يُجرَ أي تعديل على الكود أو البيانات

---

## 1. الملخص التنفيذي

مؤسسة جمال الخير تملك **واجهة React/Vite ضخمة (~69,500 سطر TypeScript/TSX)** مع **طبقة Express جزئية** و**747 سطر قواعد Firestore** — لكن **الإنتاج الحالي غير جاهز للتشغيل**.

### النتائج الحاسمة (مؤكدة بالكود والأوامر)

| # | النتيجة | الأثر |
|---|---------|-------|
| 1 | **قاعدة Firestore الإنتاجية فارغة** (`users: 0`) | لا يوجد مستخدمون ولا بيانات تشغيلية |
| 2 | **`.env` و`firebase-credentials.json` مُتتبَّعان في Git** | تسريب أسرار محتمل (API keys, SMTP, service account) |
| 3 | **`npm run build` يجمّع `server.ts` القديم** وليس `server/routes/*` | مسارات `/api/requests/*` و`/api/finance/*` **غير موجودة** في الإنتاج |
| 4 | **`requireApiAuth` في `server.ts` يتحقق من `API_KEY` وليس Firebase JWT** | مصادقة API ضعيفة/معطلة عند غياب `API_KEY` |
| 5 | **Firebase Hosting = SPA ثابت فقط** | `/api/*` تُرجع `index.html` — العمليات الحرجة معطّلة |
| 6 | **`tsc --noEmit` و`vite build` ينجحان** | البناء يمر لكن **لا يعكس جودة التشغيل** |
| 7 | **لا CI/CD ولا اختبارات آلية** | لا شبكة أمان قبل النشر |
| 8 | **16 ثغرة npm** (12 عالية) | مخاطر supply-chain |

### قرار Go/No-Go

# **NO-GO** ❌

**CONDITIONAL GO** فقط بعد: (أ) إصلاح تسريب الأسرار وإبطال المفاتيح، (ب) ربط خادم Express الكامل (modular routes + Firebase Admin)، (ج) نشر Express على VPS/Node وليس Hosting-only، (د) تهيئة/استعادة بيانات Firestore، (هـ) إزالة bypass البريد الم hardcoded.

---

## 2. تقرير حجم المشروع

### 2.1 عدد الملفات

| النوع | العدد | ملاحظات |
|-------|-------|---------|
| `.ts` | 227 | بدون node_modules/dist |
| `.tsx` | 124 | |
| `.js` | 3 | |
| `.css` | 2 | |
| `.json` | 20 | |
| **المجموع المصدر** | **376** | |

### 2.2 أسطر الكود (LOC)

| النوع | LOC |
|-------|-----|
| TypeScript (`.ts`) | 24,480 |
| TSX (`.tsx`) | 41,154 |
| JavaScript (`.js`) | 3,043 |
| CSS | 836 |
| **المجموع** | **~69,513** |

### 2.3 الأحجام

| المقياس | القيمة |
|---------|--------|
| حجم المصدر (بدون node_modules/dist) | ~12.0 MB |
| حجم `dist/` بعد البناء | ~11.3 MB |
| PWA precache | ~11.4 MB (74 ملف) |

### 2.4 أكبر 20 ملفاً (LOC)

| # | الملف | LOC |
|---|-------|-----|
| 1 | `src/components/campaigns/MawaseemGeographicManager.tsx` | 2,077 |
| 2 | `src/components/analytics/ReportsPage.tsx` | 1,762 |
| 3 | `src/components/SeasonsBudget.tsx` | 1,707 |
| 4 | `src/components/assistance/RequestModals.tsx` | 1,487 |
| 5 | `src/modules/budgets/components/BudgetComponents.tsx` | 1,426 |
| 6 | `src/components/beneficiaries/modals/BeneficiaryDetailsModal.tsx` | 1,395 |
| 7 | `src/modules/seasons/components/SeasonalProject.tsx` | 1,292 |
| 8 | `src/modules/seasons/components/SeasonModals.tsx` | 1,280 |
| 9 | `src/components/beneficiaries/BeneficiariesList.tsx` | 1,112 |
| 10 | `src/components/CombinedReportModal.tsx` | 1,071 |
| 11 | `src/components/assistance/RequestsList.tsx` | 982 |
| 12 | `server/routes/finance.routes.ts` | 897 |
| 13 | `src/components/AdminDiagnosticsConsole.tsx` | 788 |
| 14 | `server/aiAdmin/firestoreTools.ts` | 763 |
| 15 | `src/components/layout/AppSidebar.tsx` | 750 |
| 16 | `src/components/dashboard/AppDashboard.tsx` | 747 |
| 17 | `server.ts` | 719 |
| 18 | `src/types.ts` | 690 |
| 19 | `src/app/auth/useAuthFlow.ts` | 681 |
| 20 | `src/modules/reports/components/BudgetReportModal.tsx` | 665 |

### 2.5 ملفات كبيرة

| العتبة | العدد |
|--------|-------|
| > 500 سطر | 33 ملف |
| > 1000 سطر | 10 ملفات |

---

## 3. نظرة معمارية

### 3.1 نقاط الدخول

| المكوّن | الملف | الدور |
|---------|-------|-------|
| SPA Frontend | `src/main.tsx` → `MainApp.tsx` | React 18 + React Router 7 |
| Dev/Prod Server | `server.ts` (مُجمَّع → `dist/server.cjs`) | Express + Vite middleware (dev) / static (prod) |
| Modular API (غير مربوط بالبناء!) | `server/routes/index.ts` | admin, auth, finance, requests, ai |
| Firebase Client | `src/firebase.ts` | Auth + Firestore + Storage |
| Firebase Admin | `server/services/firebaseAdmin.ts` | يُستخدم فقط من modular routes |
| Cloud Function | `functions/src/index.ts` | `aiAdminQuery` callable |
| Desktop | `electron-main.cjs`, Tauri (`src-tauri/`) | Electron portable + Tauri CLI |
| PWA | `vite.config.ts` (vite-plugin-pwa) | Service Worker + precache |

### 3.2 طبقات التطبيق

```
[المتصفح / Electron / Tauri]
        ↓
[React UI — lazy-loaded chunks]
        ↓
[Zustand: useEnterpriseStore] ←→ [onSnapshot Firestore listeners]
        ↓                              ↓
[fetch /api/*] ──────────→ [server.ts STUB]  ⚠️ ليس server/routes/*
        ↓
[Firebase Auth JWT]        [Firebase Admin SDK — غير مفعّل في server.ts]
        ↓
[Firestore ai-studio-...] + [Storage] + [Cloud Functions]
```

### 3.3 Firebase

| الإعداد | القيمة | المصدر |
|---------|--------|--------|
| Project ID | `gen-lang-client-0227374523` | `.env.example:13`, `firebase.json` |
| Database ID | `ai-studio-ff261fcf-6bc2-4eb9-b21d-3a90f76ee9df` | `firebase.json:3` |
| Hosting | `dist/` — rewrite `**` → `/index.html` | `firebase.json:26-38` |
| Functions | `functions/` — `aiAdminQuery` | `functions/src/index.ts:53` |

### 3.4 المصادقة

- **Client:** Firebase Auth (email/password, Google popup) — `src/app/auth/useAuthFlow.ts`
- **Server (modular):** `server/middleware/auth.ts:15-42` — `verifyIdToken` + custom claims
- **Server (production stub):** `server.ts:68-79` — **`API_KEY` static bearer فقط** ⚠️
- **Firestore-only approval:** `src/lib/auth/userAccess.ts:18-28` — لا يُعتمد JWT للموافقة
- **Orphan repair:** `src/lib/auth/repairOrphanUserProfile.ts`

### 3.5 RBAC

- **Shared matrix:** `shared/rbac/` — `ROLE_PERMISSIONS`, `sensitivePermissions.ts`
- **Firestore rules:** `firestore.rules` — 776 سطر، `hasPermission`, `isOrgMember`
- **Server middleware:** `server/middleware/permissions.ts`
- **Client matrix:** `src/lib/governance/roleMatrix.ts`
- **Governance fields blocked client-side:** `firestore.rules:178-182` (role/permissions/status)

### 3.6 خريطة الوحدات

| الوحدة | المسار | DB Collections |
|--------|--------|----------------|
| Dashboard | `src/components/dashboard/` | org-scoped |
| Beneficiaries | `src/components/beneficiaries/` | `organizations/{orgId}/beneficiaries` |
| Aid Requests | `src/components/assistance/` | `organizations/{orgId}/aidRequests` |
| Budget/Finance | `src/modules/budgets/` | `budgets`, `financial_audit_logs` |
| Seasons | `src/modules/seasons/` | `adha*`, `ramadan*`, `winter*`, `education*` |
| Board Governance | `src/modules/admin/board-governance/` | `boardMembers`, `boardDecisions`, `meetings` |
| Admin Structure | `src/components/administrative-structure/` | `staffMembers`, `staffPayments` |
| Reports | `src/components/analytics/` | aggregated queries |
| AI | `src/modules/ai/` | Gemini via `/api/*` |
| Settings | `src/components/settings/` | `systemConfig`, email templates |
| Super Admin | `src/modules/admin/` | cross-org (super admin only) |
| Store/Sync | `src/modules/store/useEnterpriseStore.ts` | 20+ realtime listeners |

---

## 4. مصفوفة الميزات (30 ميزة)

| # | الميزة | الحالة | الدليل |
|---|--------|--------|--------|
| 1 | تسجيل الدخول (Email/Google) | **مكتمل ويعمل** | `useAuthFlow.ts:9-18` |
| 2 | التسجيل الذاتي + Pending | **مكتمل ويعمل** | `useAuthFlow.ts`, `firestore.rules:156-165` |
| 3 | موافقة الحسابات (Firestore-only) | **مكتمل ويعمل** | `userAccess.ts:18-28` |
| 4 | إدارة المستخدمين (Admin) | **جزئي** | UI + `admin.routes.ts` — **server.ts stub** `411-457` |
| 5 | RBAC + صلاحيات مخصصة | **مكتمل ظاهريًا** | rules + middleware — claims sync يدوي |
| 6 | Maker-Checker للصلاحيات الحساسة | **جزئي** | `admin.routes.ts:120-176` — **غير متاح في prod build** |
| 7 | إدارة المستفيدين CRUD | **مكتمل ويعمل** | Firestore client writes + `BeneficiariesList.tsx` |
| 8 | الحالات السرية (isSecret) | **مكتمل ويعمل** | `firestore.rules:328-331` |
| 9 | طلبات المساعدة | **مكتمل ويعمل** | client-side Firestore |
| 10 | سير عمل الطلبات (transitions) | **معطل** | `serverTransition.ts:28` → `/api/requests` **غير في server.ts** |
| 11 | OCR بطاقة الهوية | **جزئي** | `ai.routes.ts:71` + `server.ts:592` — Hosting-only معطّل |
| 12 | تحليل AI للحالات | **جزئي** | `ai.routes.ts:156` + `server.ts:676` |
| 13 | المساعد الإداري AI | **جزئي** | Express + Cloud Function — quota/rate limits |
| 14 | إدارة الميزانية | **مكتمل ظاهريًا** | client Firestore — server finance routes **غير مربوطة** |
| 15 | المعاملات المالية/اليومية | **معطل** | `finance.routes.ts:804` — `/api/finance/transactions` missing in server.ts |
| 16 | رواتب الموظفين | **معطل** | `finance.routes.ts:656-767` |
| 17 | التقارير وKPI | **مكتمل ظاهريًا** | `ReportsPage.tsx` — يعتمد على listeners |
| 18 | مشاريع موسمية (4) | **مكتمل ظاهريًا** | `SeasonalProject.tsx`, store listeners |
| 19 | حوكمة مجلس الإدارة | **مكتمل ظاهريًا** | `BoardGovernanceShell` |
| 20 | اجتماعات وقرارات المجلس | **مكتمل ظاهريًا** | `BoardMeetingsDecisionsShell` |
| 21 | الهيكل الإداري | **مكتمل ظاهريًا** | `AdministrativeStructure.tsx` (125KB chunk) |
| 22 | المراسلات الداخلية | **مكتمل ظاهريًا** | `CorrespondenceShell` |
| 23 | الإشعارات | **مكتمل ويعمل** | 4 scoped listeners — `useEnterpriseStore.ts:360-394` |
| 24 | PWA + Offline | **جزئي** | PWA built — `OfflineStorage.ts` Firestore-dependent |
| 25 | Multi-tenant (3 برامج) | **مكتمل ويعمل** | `OrganizationContext.tsx`, legacy slug mapping |
| 26 | البريد (ترحيب/reset/مجلس) | **جزئي** | SMTP optional — `server.ts:568` returns 503 |
| 27 | رفع مستندات/توقيعات | **مكتمل ويعمل** | `storage.rules` org-scoped paths |
| 28 | سجلات التدقيق | **جزئي** | `activityLogs` client — financial audit server-only |
| 29 | Super Admin Dashboard | **مكتمل ظاهريًا** | `SuperAdminDashboard` — needs data |
| 30 | Electron/Tauri Desktop | **واجهة فقط** | scripts exist — not production-tested |

---

## 5. حالة المشروع الحالية

| المعيار | التقييم |
|---------|---------|
| **المرحلة** | **Beta / Pre-MVP للإنتاج** |
| **جاهزية الإنتاج** | **~35%** |
| UI/UX completeness | ~75% |
| Backend API completeness | ~40% (modular) / ~15% (actual build) |
| Data layer readiness | ~5% (empty DB) |
| Security posture | ~30% (secrets in git, auth bypass) |
| DevOps/CI | ~10% |
| Test coverage | 0% |

**معايير Production Readiness:**

- [ ] بيانات Firestore موجودة ومُختبرة
- [ ] Express API كامل مُنشر
- [ ] أسرار خارج Git + rotation
- [ ] CI/CD + tests للمسارات المالية
- [ ] Monitoring/logging
- [ ] Backup strategy
- [ ] Rate limiting + helmet على production server

---

## 6. نتائج البناء والجودة

| الأمر | النتيجة | الملاحظات |
|-------|---------|-----------|
| `npm run lint` (`tsc --noEmit`) | ✅ **PASS** | 35s |
| `npm run build` | ✅ **PASS** | vite 29s + esbuild server 9ms |
| `npm run test` | ❌ **N/A** | `Missing script: "test"` |
| `npm audit` | ⚠️ **16 vulnerabilities** | 12 high, 3 moderate, 1 low |
| `npm run audit:data` | ✅ ran | **users: 0** — DB فارغة |
| CI/CD (`.github/`) | ❌ **غير موجود** | |
| Docker | ❌ **غير موجود** | |

### تحذيرات البناء

- Chunk `vendor-core` = **1,580 KB** (> 1200 KB warning)
- PWA precache = **11.4 MB**
- `NODE_ENV=production` in `.env` ignored by Vite (warning)

---

## 7. الأخطاء المؤكدة

| ID | الخطورة | الملف:السطر | الوصف | الأثر | إعادة الإنتاج | الإصلاح المقترح |
|----|---------|-------------|-------|-------|---------------|-----------------|
| BUG-001 | **P0** | `server.ts:411-457` | `POST /api/admin/users` يُنشئ `uid = crypto.randomUUID()` **بدون Firebase Auth** | حسابات وهمية لا يمكن تسجيل الدخول بها | POST with any bearer when API_KEY empty | استخدام `admin.routes.ts:125-162` |
| BUG-002 | **P0** | `server.ts` (grep) | **لا توجد** `/api/requests/*` nor `/api/finance/*` | workflow/finance معطّل بالكامل | `postRequestTransition` → 404/HTML | ربط `server/routes/index.ts` في entry point |
| BUG-003 | **P0** | `server.ts:520` | check-national-id دائماً `{ exists: false, message: 'Firebase removed...' }` | ازدواجية هوية غير مكتشفة | POST national ID | تفعيل `admin.routes.ts:497-515` |
| BUG-004 | **P1** | `server.ts:575` | password-reset يستخدم `createPasswordResetLink` **token عشوائي** وليس Firebase | روابط reset لا تعمل | POST /api/auth/password-reset | `auth.routes.ts:41-44` `generatePasswordResetLink` |
| BUG-005 | **P1** | `package.json:11` | build يجمّع `server.ts` فقط | modular server dead code | compare dist/server.cjs vs server/routes | entry point جديد |
| BUG-006 | **P2** | `useEnterpriseStore.ts:334-337` | users query على root `users` collection | يعمل لكن يختلف عن org subcollections | login as admin, check users list | توثيق/توحيد schema |
| BUG-007 | **P2** | `vite.config.ts:11` | `base: './'` in production | قد يكسر absolute API paths | deploy to subpath | اختبار `/api` routing |
| BUG-008 | **P2** | `functions/` vs `server/routes/ai.routes.ts` | مساران لـ AI admin بدون توحيد | ازدواجية صيانة | call both endpoints | توحيد entry point |

---

## 8. ثغرات أمنية مؤكدة

| ID | OWASP | الخطورة | الملف:السطر | سيناريو الاستغلال | الإصلاح |
|----|-------|---------|-------------|-------------------|---------|
| SEC-001 | A02 Cryptographic Failures | **Critical** | `.env:4-31` (tracked in git) | مستودع Git يحتوي API keys + SMTP password + service account path | إزالة من Git history, rotate keys, `.gitignore` |
| SEC-002 | A02 | **Critical** | `firebase-credentials.json`, `.secrets/firebase-service-account.json` (git tracked) | Full Firebase Admin access | revoke SA, git-filter-repo |
| SEC-003 | A01 Broken Access Control | **High** | `server.ts:68-71` | `requireApiAuth` **skips auth** when `API_KEY` unset | أي client يصل للـ API |
| SEC-004 | A07 Identification Failures | **High** | `userAccess.ts:3`, `useAuthFlow.ts:120` | Hardcoded `os502050@gmail.com` → auto Approved + Admin | bypass approval workflow |
| SEC-005 | A05 Security Misconfiguration | **High** | `.gitignore:1` | فقط `node_modules/` — لا يستثني `.env`, credentials | commit secrets accidentally |
| SEC-006 | A01 | **Medium** | `server.ts:411` | Create user without permission check (no RBAC in stub) | privilege escalation |
| SEC-007 | A04 Insecure Design | **Medium** | `firebase.json:33-37` | Hosting serves SPA for `/api/*` — silent failure | misconfig hides broken API |
| SEC-008 | A06 Vulnerable Components | **Medium** | `npm audit` | react-router CVE-2025-68470, body-parser DoS | `npm audit fix` + test |
| SEC-009 | A09 Logging Failures | **Low** | `server.ts` | no helmet, no structured security logging | add helmet + audit log |
| SEC-010 | A04 | **Medium** | `OrganizationContext.tsx:160-161` | SuperAdmin reads ALL orgs (by design) — ensure rules enforce | audit super admin accounts |

**مسح الأسرار (أنواع فقط — بدون قيم):**

| الملف | النوع |
|-------|-------|
| `.env` | `VITE_FIREBASE_API_KEY`, `GEMINI_API_KEY`, `SMTP_PASS`, `SMTP_USER` |
| `firebase-credentials.json` | Firebase Service Account private key |
| `.secrets/firebase-service-account.json` | Firebase Service Account private key |
| `.env.example:51-57` | Firebase API key placeholder (public client key — lower risk) |

---

## 9. مخاطر محتملة

1. **ازدواجية server.ts vs server/routes/** — صيانة مزدوجة، سلوك مختلف بين dev intent و prod build
2. **20+ Firestore listeners** per session — تكلفة Firebase + بطء على شبكات ضعيفة
3. **Legacy org slug mapping** — `wama_ind_allah` vs `jamal-khair-main` — خطأ routing بيانات
4. **No automated claim sync** — `sync-auth-claims.ts` manual after role changes
5. **Gemini quota** — AI features fail silently under quota (`ai.routes.ts:60-64`)
6. **Electron/Tauri attack surface** — desktop builds not audited
7. **Migration script** — `src/lib/migration.ts` can move root collections — dangerous if run in prod empty DB
8. **Rate limit in-memory** — `server.ts:32` — ineffective in PM2 cluster mode

---

## 10. مخاطر سلامة البيانات

| ID | الخطر | الدليل | الأثر |
|----|-------|--------|-------|
| DATA-001 | **Firestore production فارغة** | `audit:data` → users: 0 | لا production data — أي deploy = greenfield |
| DATA-002 | Client writes لحقول workflow | `firestore.rules:249-260` blocks — **good** | server-only transitions required |
| DATA-003 | Root legacy collections | `migration.ts:133-139` | duplicate data if migration runs wrong |
| DATA-004 | Unscoped `workflow_history` | `workflow/history.ts:136` | cross-tenant leak if rules weak |
| DATA-005 | Unscoped `workflow_tasks` | `tasks/orchestrator.ts:240` | same |
| DATA-006 | Claims vs Firestore drift | manual sync script | user sees wrong permissions until sync |
| DATA-007 | `(default)` DB NOT_FOUND | audit script | only named DB exists |

---

## 11. تقرير عزل Multi-Tenant

### استعلامات مشبوهة (غير scoped بـ organizationId)

| # | الملف:السطر | الاستعلام | الخطورة | ملاحظة |
|---|-------------|-----------|---------|--------|
| 1 | `src/lib/workflow/history.ts:136` | `collection(db, 'workflow_history')` | **High** | root collection |
| 2 | `src/lib/tasks/orchestrator.ts:240` | `collection(db, 'workflow_tasks')` | **High** | root collection |
| 3 | `src/lib/migration.ts:55` | `collection(db, 'users')` | Medium | migration script only |
| 4 | `src/components/dashboard/OrganizationContext.tsx:160-161` | `collection(db, 'organizations')` | Low | super admin only |
| 5 | `useEnterpriseStore.ts:307` | `doc(db, 'systemConfig', 'main')` | Low | global config |
| 6 | `useEnterpriseStore.ts:334-337` | `users` where organizationId | Medium | root users — filtered but global collection |
| 7 | `scripts/sync-auth-claims.ts:20` | `db.collection('users').get()` | Medium | admin script |
| 8 | `scripts/audit-data-counts.mjs:58` | root users count | Low | audit script |

### استعلامات scoped صحيحاً (عينة)

- `organizations/{orgId}/beneficiaries` — `BeneficiaryDetailsModal.tsx:357`
- `organizations/{orgId}/aidRequests` — store listeners
- Server routes — `getAdminDb().collection('organizations').doc(orgId)...`

---

## 12. تقرير المصادقة والتفويض

### تدفق Auth (مؤكد)

```
Firebase Auth sign-in
  → onAuthStateChanged (useAuthFlow.ts:107+)
  → fetchUserDocument (fetchUserDocument.ts)
  → resolveStatusFromFirestoreDoc (Firestore ONLY)
  → isUserApprovedForAccess → dashboard OR pending screen
  → repairOrphanUserProfile if missing doc
```

### Custom Claims (server-side)

- Set via `admin.routes.ts:134-141` on user create
- Verified via `server/middleware/auth.ts:20-26`
- **Client cannot change role/status/permissions** — `firestore.rules:178-182` ✅

### ثغرات Auth

1. **Owner bootstrap email** bypasses Pending — 4 files
2. **Production server.ts** doesn't verify Firebase tokens
3. **Storage rules** use JWT claims (`storage.rules:12-14`) — if claims stale, mismatch with Firestore rules

### Firestore Rules Highlights

- `users/{userId}` — governance fields immutable client-side ✅
- `aidRequests` — workflow fields immutable ✅
- `beneficiaries` — secret case gate ✅
- `organizations/{orgId}` — requires sign-in (was public) ✅

---

## 13. تقرير الأداء

### Bundle Sizes (production build)

| Chunk | Raw | Gzip |
|-------|-----|------|
| vendor-core | 1,580 KB | 474 KB |
| vendor-firebase | 665 KB | 158 KB |
| vendor-pdf | 546 KB | 161 KB |
| App | 379 KB | 97 KB |
| vendor-charts | 312 KB | 80 KB |
| vendor-react | 178 KB | 59 KB |
| BeneficiariesList | 139 KB | 33 KB |
| AdministrativeStructure | 125 KB | 24 KB |
| CSS | 221 KB | 29 KB |
| **PWA precache total** | **~11.4 MB** | |

### Listeners (useEnterpriseStore)

~18-22 concurrent `onSnapshot` when dashboard active — budgets, staff, seasons×8, notifications×4, messages, documents, meetings, board, etc.

### توصيات

- Lazy-load `vendor-pdf`, `vendor-charts` (partially done)
- Ref-count listeners (partially implemented for beneficiaries/requests)
- Reduce PWA precache limit or exclude large chunks

---

## 14. تقرير توافق Hostinger

| البند | Shared Hosting | VPS (موصى) |
|-------|----------------|------------|
| Static SPA (`dist/`) | ✅ | ✅ via Nginx |
| Node.js Express | ⚠️ hPanel Node app | ✅ PM2 + Nginx reverse proxy |
| `/api/*` routes | ⚠️ if Node app supported | ✅ |
| Firebase connection | ✅ outbound HTTPS | ✅ |
| WebSocket (Vite HMR) | ❌ prod N/A | dev only |
| PM2 cluster | ❌ | ✅ `ecosystem.config.cjs` |
| File uploads (Storage) | N/A — uses Firebase Storage | N/A |
| SSL | ✅ Hostinger | ✅ Let's Encrypt |

**Frontend/Backend split:**

- **Option A (current intent):** Single Express serves `dist/` + `/api/*` on VPS — `hostinger_deployment.md`
- **Option B (current Firebase):** Hosting = static only — **API broken** — `backendApi.ts:50-53`

**Firebase dependency:** يبقى Auth + Firestore + Storage حتى مع Hostinger — لا يُستبدل إلا بهجرة كاملة (`docs/hostinger-migration-plan.md`)

---

## 15. Blockers الإنتاج

| Priority | Blocker |
|----------|---------|
| **P0** | Firestore DB فارغة — لا users/data |
| **P0** | Secrets in Git — rotate immediately |
| **P0** | Production build uses stub `server.ts` — critical APIs missing |
| **P0** | Firebase Hosting-only deployment breaks `/api/*` |
| **P0** | `requireApiAuth` in server.ts doesn't verify Firebase JWT |
| **P1** | No tests, no CI/CD |
| **P1** | npm audit high vulnerabilities (react-router, body-parser) |
| **P1** | Hardcoded admin email bypass |
| **P2** | 1.58MB vendor-core bundle |
| **P2** | 20+ realtime listeners cost |
| **P3** | Electron/Tauri untested |
| **P3** | No monitoring/alerting |

---

## 16. خارطة المعالجة (Phases A-F)

### Phase A — أمان فوري (1-3 أيام)
- إزالة `.env`, credentials من Git + rotate all keys
- تحديث `.gitignore` شامل
- إزالة hardcoded owner email → env-based bootstrap
- `npm audit fix` + smoke test

### Phase B — إصلاح Backend (3-7 أيام)
- إنشاء `server/app.ts` يربط `apiRouter` + static
- تغيير build → bundle modular server
- إضافة helmet, trust proxy, structured errors
- Deploy Express on VPS with PM2

### Phase C — البيانات (2-5 أيام)
- Seed org documents + admin user
- Run `sync-auth-claims.ts`
- Verify `audit:data` counts > 0
- Backup strategy

### Phase D — اختبار (5-10 أيام)
- Add vitest/jest for workflow + finance routes
- TestSprite governance scripts (`testsprite:setup`)
- Manual acceptance tests (section 22)
- Firestore rules emulator tests

### Phase E — DevOps (3-5 أيام)
- GitHub Actions: lint + build + audit
- Staging environment on VPS
- Firebase Hosting → proxy or redirect to API domain
- Monitoring (PM2 logs + Firebase console)

### Phase F — Hostinger Production (2-3 أيام)
- Follow section 21 steps
- SSL + Nginx config
- `VITE_BACKEND_API_AVAILABLE=true` in production build
- Cutover checklist

---

## 17. قرار Go/No-Go النهائي

# ❌ NO-GO

**الأسباب:**
1. قاعدة بيانات إنتاج فارغة
2. أسرار في Git
3. API حرجة (workflow, finance) غير موجودة في build الإنتاج
4. Firebase Hosting-only لا يشغّل backend

**CONDITIONAL GO** عند إكمال Phase A + B + C + اختبار acceptance 80%+

---

## 18. (محجوز)

---

## 19. (محجوز)

---

## 20. جدول متغيرات البيئة

| المتغير | مطلوب | Frontend/Backend | مثال آمن |
|---------|-------|------------------|----------|
| `VITE_FIREBASE_API_KEY` | ✅ | Frontend (build) | `AIzaSy...` (public client key) |
| `VITE_FIREBASE_AUTH_DOMAIN` | ✅ | Frontend | `project.firebaseapp.com` |
| `VITE_FIREBASE_PROJECT_ID` | ✅ | Frontend | `gen-lang-client-0227374523` |
| `VITE_FIREBASE_STORAGE_BUCKET` | ✅ | Frontend | `project.firebasestorage.app` |
| `VITE_FIREBASE_MESSAGING_SENDER_ID` | ✅ | Frontend | `485776469375` |
| `VITE_FIREBASE_APP_ID` | ✅ | Frontend | `1:485776469375:web:...` |
| `VITE_FIREBASE_DATABASE_ID` | ✅ | Frontend | `ai-studio-ff261fcf-...` |
| `VITE_BACKEND_API_AVAILABLE` | ⚠️ | Frontend | `true` on VPS, `false` on Hosting-only |
| `VITE_ENABLE_LEGACY_MIGRATION` | ❌ | Frontend | `false` |
| `FIREBASE_PROJECT_ID` | ✅ | Backend | same as above |
| `FIREBASE_DATABASE_ID` | ✅ | Backend | same as above |
| `FIREBASE_SERVICE_ACCOUNT_PATH` | ✅ | Backend | `.secrets/firebase-service-account.json` |
| `GEMINI_API_KEY` | ⚠️ AI | Backend | `AIzaSy...` (secret) |
| `GEMINI_OCR_MODEL` | ❌ | Backend | `gemini-2.5-flash` |
| `GEMINI_ADMIN_MODEL` | ❌ | Backend | `gemini-2.5-flash` |
| `SMTP_HOST` | ⚠️ Email | Backend | `smtp.gmail.com` |
| `SMTP_PORT` | ⚠️ | Backend | `587` |
| `SMTP_USER` | ⚠️ | Backend | `noreply@domain.com` |
| `SMTP_PASS` | ⚠️ | Backend | `(app password)` |
| `SMTP_FROM_NAME` | ❌ | Backend | `مؤسسة جمال الخير` |
| `SMTP_FROM_EMAIL` | ❌ | Backend | `noreply@domain.com` |
| `APP_EMAIL_FROM` | ❌ | Backend | fallback sender |
| `PASSWORD_RESET_BASE_URL` | ⚠️ | Backend | `https://domain.com/reset-password` |
| `TRUST_PROXY_HOPS` | ❌ | Backend | `1` (behind Nginx) |
| `PORT` | ❌ | Backend | `3000` |
| `NODE_ENV` | ❌ | Backend | `production` |
| `API_KEY` | ❌ | Backend (legacy) | **avoid — use Firebase JWT** |
| `DISABLE_HMR` | ❌ | Dev | `true` in AI Studio |

---

## 21. خطة نشر Hostinger (27 خطوة)

1. تأكيد نوع الاستضافة: **VPS** (ليس Shared-only)
2. شراء/تجهيز VPS + domain + SSL
3. SSH إلى الخادم (`ssh root@IP`)
4. تثبيت NVM + Node.js 20 LTS
5. تثبيت PM2 globally
6. تثبيت Nginx
7. إنشاء مستخدم deploy غير root
8. إنشاء `/var/www/jamal-alkhair`
9. **محلياً:** rotate جميع secrets المكشوفة في Git
10. **محلياً:** إصلاح server entry point (modular routes)
11. **محلياً:** إنشاء `.env.production` (gitignored)
12. **محلياً:** `npm run build` مع `VITE_BACKEND_API_AVAILABLE=true`
13. رفع `dist/`, `package.json`, `package-lock.json`, `ecosystem.config.cjs`
14. رفع `.env` إلى الخادم (chmod 600) — **لا ترفعه عبر Git**
15. رفع `firebase-credentials.json` (chmod 600)
16. على الخادم: `npm install --omit=dev`
17. اختبار: `NODE_ENV=production node dist/server.cjs`
18. PM2: `pm2 start ecosystem.config.cjs --env production`
19. `pm2 save` + `pm2 startup`
20. Nginx config: reverse proxy `location /api/` → `localhost:3000`
21. Nginx: serve static from `dist/` for `/`
22. `nginx -t` + reload
23. SSL via Certbot/Let's Encrypt
24. Firebase Console: authorized domains
25. Deploy Firestore rules: `firebase deploy --only firestore:rules,storage`
26. Seed data + `npm run sync:auth-claims` on server
27. Acceptance tests (section 22) + monitor PM2 logs 24h

---

## 22. حالات قبول الاختبار

| ID | الحالة | الخطوات | النتيجة المتوقعة | الأولوية |
|----|--------|---------|------------------|----------|
| AT-01 | تسجيل دخول | email/password حساب Approved | Dashboard يظهر | P0 |
| AT-02 | Pending user | حساب Pending | شاشة انتظار — لا dashboard | P0 |
| AT-03 | إنشاء مستفيد | Add beneficiary + OCR | بيانات تُحفظ في Firestore | P0 |
| AT-04 | طلب مساعدة | Create draft request | status = Draft | P0 |
| AT-05 | Workflow transition | Approve → Paid via API | server-side seal + audit log | P0 |
| AT-06 | RBAC denial | FieldResearcher → approve finance | 403 | P0 |
| AT-07 | Secret case | user without view_secret_cases | PERMISSION_DENIED | P0 |
| AT-08 | Cross-org access | user org A → org B data | denied | P0 |
| AT-09 | Admin create user | POST /api/admin/users | Firebase Auth user + claims | P1 |
| AT-10 | Sensitive permission | grant manage_finance | pending approval flow | P1 |
| AT-11 | Password reset | POST /api/auth/password-reset | email received | P1 |
| AT-12 | National ID check | duplicate ID cross-program | exists: true | P1 |
| AT-13 | Budget create | POST /api/finance/budgets | budget doc + audit | P1 |
| AT-14 | Staff payment | POST /api/finance/staff-payments | payment recorded | P1 |
| AT-15 | AI OCR | POST /api/ocr with ID image | valid JSON | P2 |
| AT-16 | AI analyze | POST /api/ai-analyze | needScore returned | P2 |
| AT-17 | AI admin | POST /api/ai-admin-query | markdown response | P2 |
| AT-18 | Org switch | super admin switch program | data re-scopes | P1 |
| AT-19 | PWA offline | disconnect network | graceful degradation | P2 |
| AT-20 | Firebase Hosting | deploy hosting only | /api returns error not HTML silently | P0 |

---

## ملحق: جدول endpoints (modular server — **غير مفعّل في build الحالي**)

| Method | Path | Auth | Permission | File |
|--------|------|------|------------|------|
| POST | `/api/auth/password-reset` | ❌ | — | `auth.routes.ts:25` |
| GET | `/api/admin/beneficiaries` | ✅ | view_beneficiaries | `admin.routes.ts:49` |
| POST | `/api/admin/users` | ✅ | manage_users | `admin.routes.ts:93` |
| PATCH | `/api/admin/users/:uid/authorization` | ✅ | manage_users | `admin.routes.ts:201` |
| POST | `/api/admin/authorization-requests/:id/approve` | ✅ | manage_users | `admin.routes.ts:327` |
| POST | `/api/admin/authorization-requests/:id/reject` | ✅ | manage_users | `admin.routes.ts:349` |
| DELETE | `/api/admin/users/:uid` | ✅ | manage_users | `admin.routes.ts:371` |
| POST | `/api/admin/send-welcome-email` | ✅ | manage_users | `admin.routes.ts:388` |
| GET/PATCH | `/api/admin/email-templates` | ✅ | manage_users | `admin.routes.ts:468-479` |
| POST | `/api/admin/check-national-id` | ✅ | view_beneficiaries | `admin.routes.ts:497` |
| POST | `/api/admin/send-board-notice-email` | ✅ | send_messages | `admin.routes.ts:518` |
| POST | `/api/admin/staff/:staffId/terminate` | ✅ | manage_users | `admin.routes.ts:544` |
| DELETE | `/api/requests/:id` | ✅ | delete_aid_requests | `requests.routes.ts:55` |
| POST | `/api/requests/:id/transition` | ✅ | role-based | `requests.routes.ts:125` |
| GET | `/api/requests/:id/workflow` | ✅ | audit roles | `requests.routes.ts:356` |
| GET | `/api/finance/audit-logs` | ✅ | manage_finance | `finance.routes.ts:39` |
| GET | `/api/finance/journal-transactions` | ✅ | manage_finance | `finance.routes.ts:93` |
| POST | `/api/finance/budgets` | ✅ | manage_budget | `finance.routes.ts:202` |
| POST | `/api/finance/budgets/sync-request` | ✅ | manage_budget | `finance.routes.ts:343` |
| DELETE | `/api/finance/budgets/by-request/:requestId` | ✅ | manage_budget | `finance.routes.ts:475` |
| PATCH | `/api/finance/budgets/:budgetId` | ✅ | manage_budget | `finance.routes.ts:515` |
| DELETE | `/api/finance/budgets/:budgetId` | ✅ | manage_budget | `finance.routes.ts:610` |
| POST | `/api/finance/staff-payments` | ✅ | manage_payroll | `finance.routes.ts:656` |
| POST | `/api/finance/payroll/:payrollId/approve` | ✅ | manage_payroll | `finance.routes.ts:766` |
| POST | `/api/finance/transactions` | ✅ | manage_finance | `finance.routes.ts:804` |
| POST | `/api/finance/transactions/:id/reconcile` | ✅ | manage_finance | `finance.routes.ts:936` |
| POST | `/api/ai-admin-query` | ✅ | AI admin perms | `ai.routes.ts:19` |
| POST | `/api/ocr` | ✅ | view_beneficiaries | `ai.routes.ts:71` |
| POST | `/api/ai-analyze` | ✅ | view_beneficiaries | `ai.routes.ts:156` |

### Endpoints في server.ts (build الفعلي — degraded)

| Method | Path | ملاحظة |
|--------|------|--------|
| POST | `/api/admin/users` | stub — random UUID |
| POST | `/api/admin/send-welcome-email` | SMTP only |
| POST | `/api/admin/check-national-id` | **disabled** |
| POST | `/api/admin/send-board-notice-email` | SMTP only |
| POST | `/api/auth/password-reset` | fake token |
| POST | `/api/ocr` | Gemini — works if key set |
| POST | `/api/ai-analyze` | Gemini — works if key set |

---

*نهاية التقرير — Generated by pre-production audit 2026-08-01*
