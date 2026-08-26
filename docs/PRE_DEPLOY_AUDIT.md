<div dir="rtl" lang="ar">

# تقرير المراجعة الشاملة قبل النشر (Pre-Deployment Audit)

## مؤسسة جمال الخير — Jamal Al-Khair Foundation

| البند | القيمة |
|:------|:-------|
| **تاريخ المراجعة** | 8 يوليو 2026 |
| **المراجع** | Senior Software Engineer — Full Stack Audit |
| **نطاق المراجعة** | React + TypeScript + Firebase + Express (`server/`) |
| **Lint** | `npm run lint` → **PASS** (`tsc --noEmit`, ~47s) |
| **Build** | `npm run build` → **PASS** (Vite + esbuild server bundle) |
| **نسبة الجاهزية للنشر** | **74%** — انظر §3 |

---

## 1. الجاهزية التشغيلية (User Flows)

### 1.1 المصادقة — Login / Registration / Approval / Password Reset

| التدفق | الحالة | مسار الكود | ملاحظات |
|:-------|:------:|:-----------|:---------|
| **تسجيل الدخول (email/password)** | ✅ يعمل | `src/app/MainApp.tsx` L578–616 | يحوّل اسم المستخدم إلى `{username}@charity.local` إن لم يكن بريداً |
| **تسجيل الدخول (Google)** | ⚠️ جزئي | `MainApp.tsx` L618–628 | رسالة خطأ عامة فقط؛ يعتمد على تفعيل Google في Firebase Console |
| **التسجيل الذاتي** | ✅ يعمل | `MainApp.tsx` L630–682 | `createUserWithEmailAndPassword` + `setDoc(users/{uid})` بحالة `Pending` ودور `DataEntry` — متوافق مع `userCreateIsSafe` في `firestore.rules` L128–136 |
| **شاشة انتظار الموافقة** | ✅ يعمل | `MainApp.tsx` L521–533, L1018+ | المستخدمون `Pending`/`Rejected` لا يدخلون لوحة التحكم |
| **اعتماد/رفض المستخدم** | ✅ يعمل (API) | `UserApprovalPanel.tsx` L45–94 → `updateUserAuthorization()` → `PATCH /api/admin/users/:uid/authorization` | يحدّث Auth claims + Firestore عبر Admin SDK |
| **إنشاء مستخدم من المدير** | ✅ يعمل | `UserModals.tsx` L48–94 → `POST /api/admin/users` | ينشئ Auth + claims `Approved` مباشرة |
| **استعادة كلمة المرور** | ⚠️ ازدواجية | `MainApp.tsx` L684–709 | يستخدم **`sendPasswordResetEmail` من Firebase Client** — **لا** يستخدم `POST /api/auth/password-reset` في `server/routes/auth.routes.ts` الذي يدعم القوالب الرسمية و`ContactManager` |

**معالجة الأخطاء:** جيدة في Login/Register (رموز Firebase مترجمة). Password reset يعرض رسائل Firebase الخام.

**Blockers معروفة:**
- **CRITICAL:** لا يوجد `auth.currentUser.getIdToken(true)` في أي مكان بالمشروع — بعد اعتماد المستخدم أو تغيير الدور، **claims في JWT قديمة حتى ~1 ساعة**. يؤثر على **Storage Rules** (تعتمد `request.auth.token.status`) و**صلاحيات API** (تقرأ claims من Token في `server/middleware/auth.ts` L20–36).
- **CRITICAL:** bypass ثابت لبريد `os502050@gmail.com` في `MainApp.tsx` L523–548, `App.tsx` L15, `OrganizationContext.tsx` L35, `AppSidebar.tsx` L85 — يتجاوز حالة `Pending` ويمنح super-admin ضمنياً.

---

### 1.2 Firebase — Firestore Reads/Writes & Rules Alignment

#### ما يعمل (بعد نشر القواعد المحدّثة)

| المجال | القواعد | مسار العميل |
|:-------|:--------|:------------|
| **users** | `firestore.rules` L262–269 | تسجيل ذاتي + تحديث توقيع ذاتي L139–156 |
| **beneficiaries / aidRequests** | L276–314 | `useEnterpriseStore.initListeners` + نماذج المساعدة |
| **notifications (org-scoped)** | L395–416 | `firebase.ts` L166–173, `readStatus.ts` L72–89 |
| **signatures (Firestore fields)** | L145–156 | `savePersonalSignature.ts` L104 |
| **meetings** | L465–467 | `BoardMeetingsPanel`, `AddMeetingModal` |
| **settings/contactInfo** | L450–452 | `ContactManager.tsx` L56–59 |
| **staff/board signature sync** | L159–171, L354–365, L441–447 | `savePersonalSignature.ts` L138–167 |
| **budgets (read-only client)** | L325–332 | `budgetEntries.ts` → `/api/finance/budgets` للكتابة |

#### فجوات Rules — **يجب إصلاحها قبل النشر**

| المجموعة | المشكلة | الملفات المتأثرة |
|:---------|:--------|:-----------------|
| **`boardDecisions`** | **لا توجد قواعد** — القراءة/الكتابة مرفوضة افتراضياً | `BoardDecisionsPanel.tsx`, `BoardDecisionModal.tsx` L78, `useEnterpriseStore.ts` L525–528 |
| **`budgetEstimates`** | **لا توجد قواعد** | `useEnterpriseStore.ts` L399–405 — listener يفشل (`console.warn`) |
| **قواعد root vs org للإشعارات** | ازدواجية `organizations/{orgId}/notifications` (L395) و`/notifications` (L586) | العميل يستخدم **org-scoped فقط** — متوافق، لكن القواعد الجذرية legacy قد تربك الصيانة |

#### Indexes

`firestore.indexes.json` يغطي `notifications`, `financial_audit_logs`, `aidRequests`, `workflow_history`. استعلامات الإشعارات في `useEnterpriseStore.ts` L328–361 تستخدم `where` بحق واحد — **لا تحتاج index مركّب** حالياً.

#### **حالة النشر (Uncommitted)**

```
firebase.json   | 13 lines changed
firestore.rules | +278 lines (net)
storage.rules   | +102 lines (net)
```

**234+ ملفاً** غير مُلتزَم في Git — منها القواعد أعلاه. **النشر بدون `firebase deploy --only firestore:rules,storage` يترك الإنتاج على rules قديمة** → توقّع `permission-denied` للتوقيعات، محاضر PDF، الإشعارات، وsync التوقيع.

---

### 1.3 API Server Routes (`server/routes/*`)

| Router | Prefix | Endpoints رئيسية | الحالة |
|:-------|:-------|:-----------------|:------:|
| `auth.routes.ts` | `/api/auth` | `POST /password-reset` | ✅ (غير مستخدم من UI) |
| `admin.routes.ts` | `/api/admin` | users CRUD, beneficiaries, welcome email, board notice, email templates, check-national-id | ✅ |
| `requests.routes.ts` | `/api/requests` | `POST /:id/transition`, `DELETE /:id` (orphan), workflow audit | ✅ Server-authoritative |
| `finance.routes.ts` | `/api/finance` | budgets, transactions, staff-payments, payroll approve, audit-logs | ✅ (~865 سطر) |
| `ai.routes.ts` | `/api` | `/ai-admin-query`, `/ocr`, `/ai-analyze` | ⚠️ يتطلب `GEMINI_API_KEY` |

**Bootstrap:** `server.ts` → `express.json` → `/api` → `errorHandler` → `startServer` (Vite dev / static prod).

**Auth middleware:** `requireApiAuth` يتحقق من Firebase ID Token + claims (`role`, `organizationId`). **لا يتحقق من `status === Approved`** — مستخدم Pending بclaims ناقصة يحصل 403 قبل الوصول.

**تحذير Build:** esbuild CJS bundle يحذّر أن `import.meta` فارغ في `server/config/loadEnv.ts` L5 — `.env` قد **لا يُحمّل** في `dist/server.cjs` بالإنتاج إن لم تُصدّر المتغيرات عبر process manager.

---

### 1.4 Dashboard / Policy Axes (`PolicyContent`) / Requests / Budgets / Board

| المنطقة | الحالة | تفاصيل |
|:--------|:------:|:-------|
| **Dashboard KPIs** | ✅ | `AppDashboard.tsx`, `kpiMetrics.ts` — يقرأ من Zustand listeners |
| **PolicyContent — محاور البرامج** | ⚠️ | المحاور المخصصة/المخفية في **`localStorage`** فقط (`src/lib/policy/programAxes.ts`) — **لا تُزامَن بين الأجهزة أو المستخدمين** |
| **PolicyContent — محاور AID_CATEGORIES** | ✅ | ثابتة في `types.ts` |
| **EligibilityManager** | ✅ | Firestore `eligibilityCriteria` + `eligibilityAxes` (rules L455–463) |
| **ContactManager** | ✅ | يكتب `organizations/{orgId}/settings/contactInfo` — يغذّي `officialSender.ts` |
| **Requests workflow** | ✅ | `WorkflowEngine.transitionRequest` → `postRequestTransition` → `/api/requests/:id/transition` |
| **Budget writes** | ✅ | Client read-only rules; writes عبر `src/lib/finance/budgetEntries.ts` → API |
| **Board meetings** | ⚠️ | CRUD meetings في Firestore — يحتاج `manage_meetings` + **storage rules منشورة** |
| **Board decisions** | ❌ | **Rules مفقودة** — CRUD من Client سيفشل |
| **Users listener لكل الأدوار** | ⚠️ | `useEnterpriseStore.ts` L302–310 — استعلام `users` بدون `manage_users` → **permission-denied** لمعظم الأدوار (ضجيج console) |

---

### 1.5 Email — Official Sender من ContactManager

| البند | الحالة |
|:------|:------:|
| **حفظ البريد الرسمي** | ✅ `ContactManager.tsx` → `settings/contactInfo.email` |
| **قراءة Backend** | ✅ `server/services/email/officialSender.ts` L36–57 — cache 60s |
| **أولوية الإرسال** | Contact email → `APP_EMAIL_FROM` / `SMTP_FROM_EMAIL` / `SMTP_USER` |
| **Reply-To عند اختلاف SMTP** | ✅ L128–134 |
| **Welcome / Board notice** | ✅ `admin.routes.ts` — يستخدم `resolveMailSender` |
| **Password reset (API)** | ⚠️ جاهز لكن **UI لا يستدعيه** |
| **Blocker** | `SMTP_*` فارغ في `.env.example` — بدونها `isSmtpConfigured()` → preview فقط أو Firebase default reset |

---

### 1.6 Notifications — Mark Read

| البند | التفاصيل |
|:------|:---------|
| **مسار التخزين** | `organizations/{orgId}/notifications/{id}` |
| **Mark single/all** | `NotificationCenter.tsx` L57–87 → `persistNotificationRead` / `persistNotificationsRead` |
| **تحديث Firestore** | `readBy: arrayUnion`, `isRead` للمستلم المباشر — متوافق مع rules L405–415 |
| **Optimistic UI** | `markNotificationsReadLocally` في Zustand |
| **Error handling** | toast + `console.error`; partial failures في batch → `console.warn` |
| **الحالة** | ✅ **يعمل** بعد نشر rules الإشعارات المحدّثة |

---

### 1.7 Signature Onboarding / Save

| الخطوة | الملف | الحالة |
|:-------|:------|:------:|
| **إلزام التوقيع** | `MainApp.tsx` + `personalSignature.ts` | ✅ |
| **Onboarding modal** | `SignatureOnboardingModal.tsx` | ✅ |
| **حفظ Firestore** | `savePersonalSignature.ts` L104 | ✅ (rules self-update) |
| **رفع صورة** | `signatureUpload.ts` → `users/{uid}/signature/**` | ⚠️ Storage rule L123–128 يتطلب **`token.status == Approved`** |
| **Sync board/staff** | `savePersonalSignature.ts` L138–167 | ✅ |
| **Blocker** | بدون `getIdToken(true)` بعد الاعتماد، رفع صورة التوقيع قد يفشل حتى انتهاء صلاحية Token |

---

### 1.8 PDF Meeting Minutes — Upload / Print

| العملية | الملف | Storage path |
|:--------|:------|:-------------|
| **Validate** | `meetingMinutesUpload.ts` L6–13 | PDF ≤ 20MB |
| **Upload** | L20–36 | `organizations/{orgId}/meeting-minutes/{meetingId}.pdf` |
| **Print** | `MeetingMinutesPrint.tsx` | html2canvas + print area |
| **Rules** | `storage.rules` L130–143 | `manage_meetings` للكتابة، `manage_meetings` أو `access_board_reports` للقراءة |
| **Blocker** | Rules **غير منشورة** + JWT claims قديمة |

---

### 1.9 Storage Rules — Deploy Gaps

| Path | Rule | Deploy؟ |
|:-----|:-----|:-------:|
| `users/{uid}/signature/**` | approved user, own uid, image ≤5MB | ❌ local only |
| `organizations/{orgId}/meeting-minutes/**` | PDF ≤20MB | ❌ local only |
| `organizations/{orgId}/boardMembers|staffMembers/**` | profile images | ❌ local only |
| Catch-all deny | L145–159 | ✅ defense in depth |

**عدم تطابق Firestore vs Storage للموافقة:**
- Firestore: `isApprovedUser()` يقرأ **`users/{uid}.status`** من Firestore
- Storage: `isApproved()` يقرأ **`request.auth.token.status`**
→ سلوك مختلف بعد الاعتماد مباشرة.

---

## 2. Dead Code & Cleanup

### 2.1 ملفات محذوفة — لا مراجع متبقية ✅

| ملف محذوف | حالة المراجع |
|:----------|:-------------|
| `src/components/AdminApparatus.tsx` | لا imports |
| `src/infrastructure/ApiAbstractLayer.ts` | لا imports |
| `src/components/forms/AdvancedEnterpriseForm.tsx` | لا imports |
| `scripts/sync-users-to-governance.mjs` | استُبدل بـ `.ts` |

### 2.2 Dead / Low-usage Code (concrete paths)

| الملف | السبب |
|:------|:------|
| `src/lib/finance/budgets.ts` | `calculateBudgetConsumption` / `checkApprovalThreshold` — **لا importer** في المشروع |
| `server.js` + `server.js.map` (root) | artifact قديم (~686 سطر bundled) — `package.json` يستخدم `dist/server.cjs` |
| `src/lib/admin/emailTemplates.ts` L100–110 | روابط `example.com/reset-password` — placeholders فقط |
| `src/components/modals/RegistrationModal.tsx` | مُصدَّر في `publicExports.ts` لكن **MainApp يستخدم تسجيلاً مدمجاً** — modal مكرر |

### 2.3 Duplicate Logic Needing Refactor

| الموضوع | المواقع |
|:--------|:--------|
| **PERMISSION_LABELS** | `UserModals.tsx` L24–37 و L204–217 (نسختان متطابقتان) |
| **Super-admin email bypass** | 5+ ملفات (انظر §1.1) |
| **Password reset** | Client Firebase vs `server/routes/auth.routes.ts` |
| **Role permission checks** | `lib/rbac/uiPermissions.ts` vs `RoleManager.ts` vs `WorkflowEngine.ts` — ثلاث طبقات متداخلة |
| **Windows path duplicates in git status** | `server\config\constants.ts` vs `server/config/constants.ts` — نفس الملف، artifact نظام |

### 2.4 Large Files (>1000 lines) — Refactor Candidates

| Lines | Path |
|------:|:-----|
| 2172 | `src/components/AdministrativeStructure.tsx` |
| 2072 | `src/modules/beneficiaries/components/BeneficiaryModals.tsx` |
| 2058 | `src/components/campaigns/MawaseemGeographicManager.tsx` |
| 1756 | `src/components/analytics/ReportsPage.tsx` |
| 1707 | `src/components/SeasonsBudget.tsx` |
| 1531 | `src/app/MainApp.tsx` |
| 1487 | `src/components/assistance/RequestModals.tsx` |
| 1420 | `src/modules/budgets/components/BudgetComponents.tsx` |
| 865 | `server/routes/finance.routes.ts` |

### 2.5 Bundle Size (Build Warning)

`vendor-core` **1.7MB** minified; `index` **833KB**. يُوصى بتقسيم dynamic imports إضافية قبل النشر على شبكات بطيئة.

---

## 3. Technical Report

### 3.1 Deployment Readiness: **74%**

| المحور | الوزن | النسبة | المبرر |
|:-------|:-----:|:------:|:-------|
| Build/Lint/TS | 15% | 100% | PASS |
| Auth & claims | 15% | 70% | bypass email, no token refresh, dual password reset |
| Firestore rules coverage | 20% | 55% | undeployed + `boardDecisions`/`budgetEstimates` missing |
| Storage rules | 10% | 50% | undeployed + claims mismatch |
| API/Server | 15% | 88% | solid; env + import.meta caveat |
| Critical user flows | 15% | 80% | workflow server-authoritative; board decisions broken |
| Email/ops config | 10% | 65% | SMTP unset; large uncommitted tree |

**74% = جاهز للنشر التجريبي الم Restricted، وليس Go-Live عام** حتى إصلاح Critical items.

---

### 3.2 Critical — Must Fix Before Deploy

1. **نشر Firebase Rules + Indexes**
   - `firebase deploy --only firestore:rules,firestore:indexes,storage`
   - Files: `firestore.rules`, `storage.rules`, `firestore.indexes.json`, `firebase.json`
   - **+334 سطر** تغييرات rules غير منشورة

2. **إضافة قواعد Firestore لـ `boardDecisions` و `budgetEstimates`**
   - Under `match /organizations/{orgId}` in `firestore.rules`
   - Align permissions: `access_board_reports` read, `manage_meetings` write (decisions); `manage_budget` read/write (estimates)

3. **Token refresh بعد تغيير Authorization**
   - Add `await auth.currentUser?.getIdToken(true)` after approval/login in:
     - `src/app/MainApp.tsx` (auth state handler ~L503)
     - `src/firebase.ts` `updateUserAuthorization` wrapper post-success
   - Alternative: align `storage.rules` `isApproved()` to read Firestore user doc (harder in Storage rules)

4. **إزالة hardcoded super-admin bypass**
   - Remove `os502050@gmail.com` checks from:
     - `src/app/MainApp.tsx` L523, L548
     - `src/App.tsx` L15
     - `src/components/dashboard/OrganizationContext.tsx` L35
     - `src/components/layout/AppSidebar.tsx` L85
     - `src/lib/migration.ts` L63
   - Use `isSuperAdmin` claim + `npm run sync:auth-claims`

5. **Production environment**
   - Set in host (not committed): `FIREBASE_SERVICE_ACCOUNT_PATH`, `SMTP_*`, `PASSWORD_RESET_BASE_URL`, `GEMINI_API_KEY`
   - Fix `server/config/loadEnv.ts` for CJS prod (`__dirname` fallback)

---

### 3.3 Improvements — Should Fix Before Deploy

| # | Issue | File(s) |
|:-:|:------|:--------|
| 1 | Wire forgot-password UI to `POST /api/auth/password-reset` for branded email | `src/app/MainApp.tsx` L684–709 |
| 2 | Guard `users` listener behind `manage_users` | `src/modules/store/useEnterpriseStore.ts` L301–310 |
| 3 | Persist policy custom/hidden axes to Firestore (not localStorage) | `src/lib/policy/programAxes.ts`, `PolicyContent.tsx` |
| 4 | `ContactManager` edit button: use `hasPermission(MANAGE_USERS)` not `role === 'Admin'` | `ContactManager.tsx` L70 |
| 5 | Add `storage.rules` + `server.js` to `.gitignore` or delete artifacts | `.gitignore`, root `server.js` |
| 6 | Commit or stash 234 uncommitted files — deploy from known revision | repo root |
| 7 | Run `npm run sync:auth-claims` after bulk user imports | `scripts/sync-auth-claims.ts` |

---

### 3.4 General Cleanup

- Split `MainApp.tsx` (1531 lines) — extract auth screens
- Remove dead `src/lib/finance/budgets.ts` or wire to cost center UI
- Consolidate `RegistrationModal` vs inline register in `MainApp`
- Reduce bundle: lazy-load `vendor-core` dependencies
- Deploy Cloud Function optionally: `functions/` → `aiAdminQuery` (europe-west1)
- Document TestSprite path: `npm run testsprite:setup` / `testsprite:run`

---

## 4. Roadmap (Milestones)

### Phase 1 — Critical Fixes (Pre-Deploy Blockers)

| Task | File(s) |
|:-----|:--------|
| Add `boardDecisions` rules | `firestore.rules` (~after L467) |
| Add `budgetEstimates` rules | `firestore.rules` |
| Deploy rules + indexes + storage | CLI: `firebase deploy --only firestore,storage` |
| Implement `getIdToken(true)` on auth/approval | `src/app/MainApp.tsx`, `src/firebase.ts` |
| Remove email super-admin bypass | files listed §3.2.4 |
| Fix prod env loading | `server/config/loadEnv.ts`, host env vars |
| Configure SMTP + `PASSWORD_RESET_BASE_URL` | `.env` (from `.env.example`) |

### Phase 2 — Code Cleanup

| Task | File(s) |
|:-----|:--------|
| Unified password reset via API | `src/app/MainApp.tsx`, `server/routes/auth.routes.ts` |
| Conditional users listener | `src/modules/store/useEnterpriseStore.ts` |
| Firestore-backed policy axes | `src/lib/policy/programAxes.ts`, `PolicyContent.tsx` |
| Delete dead code | `src/lib/finance/budgets.ts`, `server.js`, `server.js.map` |
| Deduplicate PERMISSION_LABELS | `src/components/modals/UserModals.tsx` |
| Git commit deployment baseline | repo root |

### Phase 3 — Final Testing

| Test | Command / Path |
|:-----|:---------------|
| Typecheck | `npm run lint` |
| Production build | `npm run build && node dist/server.cjs` |
| Auth: register → approve → login → signature upload | manual / TestSprite |
| Request: draft → paid transition | `/api/requests/:id/transition` |
| Budget create via API | `src/lib/finance/budgetEntries.ts` |
| Board: meeting PDF upload + print | `meetingMinutesUpload.ts`, `MeetingMinutesPrint.tsx` |
| Board decisions CRUD | `BoardDecisionsPanel.tsx` (after rules) |
| Email welcome + official sender | `ContactManager` + `POST /api/admin/send-welcome-email` |
| Notifications mark-read | `NotificationCenter.tsx` |
| Claims sync | `npm run sync:auth-claims` |
| E2E smoke (optional) | `node scripts/e2e-smoke-phase8.mjs` |

---

## 5. Lint & Config Snapshot

### `npm run lint`

```
> tsc --noEmit
(exit 0)
```

### `package.json` scripts (deployment-relevant)

| Script | Purpose |
|:-------|:--------|
| `npm run build` | Vite + esbuild → `dist/` |
| `npm start` | `node dist/server.cjs` |
| `npm run sync:auth-claims` | Sync Firestore users → Auth custom claims |
| `npm run sync:governance` | Governance user sync |

### `.env.example` — required for production

- `FIREBASE_SERVICE_ACCOUNT_PATH` — **required** for Admin SDK
- `SMTP_HOST/PORT/USER/PASS` — transactional email
- `PASSWORD_RESET_BASE_URL` — must match reset page route
- `GEMINI_API_KEY` — AI/OCR routes
- `VITE_FIREBASE_*` — client config (public)

### `firebase.json`

- Firestore DB: `ai-studio-ff261fcf-6bc2-4eb9-b21d-3a90f76ee9df`
- Rules: `firestore.rules`, `storage.rules`
- Functions predeploy build configured

---

## 6. Top 5 Critical Items (Summary)

1. **Deploy updated `firestore.rules` + `storage.rules`** (+ uncommitted +334/+102 lines)
2. **Add missing rules for `boardDecisions` and `budgetEstimates`**
3. **Force JWT refresh (`getIdToken(true)`) after approval/role changes** — Storage uploads depend on it
4. **Remove hardcoded `os502050@gmail.com` super-admin bypass** — security debt
5. **Configure production secrets** (`FIREBASE_SERVICE_ACCOUNT_PATH`, SMTP, `PASSWORD_RESET_BASE_URL`) and fix CJS `loadEnv`

---

## 7. Uncommitted Work (Recent Session)

From `git status` (~234 files):

- **Rules deploy pending:** `firestore.rules`, `storage.rules`, `firebase.json`, `firestore.indexes.json`
- **Server layer (new):** entire `server/` tree, `shared/api-types/`, `shared/rbac/`
- **Deleted legacy:** `AdminApparatus.tsx`, `ApiAbstractLayer.ts`, `AdvancedEnterpriseForm.tsx`
- **Feature additions:** signatures, meeting minutes storage, notifications readStatus, official email sender, board governance modules

**Recommendation:** commit a deployment baseline tag, then deploy rules before app server.

---

*End of Pre-Deployment Audit — generated 2026-07-08*

</div>
