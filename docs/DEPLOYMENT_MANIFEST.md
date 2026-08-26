<div dir="rtl" lang="ar">

# مذكرة النشر النهائية — مؤسسة جمال الخير

| البند | القيمة |
|:------|:-------|
| **المشروع** | Jamal Al-Khair Foundation |
| **المسار** | `D:\Jamal- Al-Khair` |
| **Firebase Project** | `gen-lang-client-0227374523` |
| **Firestore Database ID** | `ai-studio-ff261fcf-6bc2-4eb9-b21d-3a90f76ee9df` |
| **تاريخ الإعداد** | 9 يوليو 2026 |
| **نموذج النشر** | **هجين (Hybrid)** — Express يخدم `dist/` + `/api/*`؛ Firebase للقواعد والفهارس والتخزين (اختياري: Functions) |
| **مرجع المراجعة** | [`docs/PRE_DEPLOY_AUDIT.md`](./PRE_DEPLOY_AUDIT.md) — Phase 1 |

---

## 1. حالة الجاهزية

| المحور | الحالة | ملاحظة |
|:-------|:------:|:-------|
| Build / Lint | ✅ | `npm run lint` + `npm run build` — PASS في المراجعة |
| متغيرات `VITE_*` | ✅ | 8 متغيرات موثّقة؛ تُحمَّل وقت البناء |
| قواعد Firestore (Phase 1) | ✅ محلياً | `boardDecisions`, `budgetEstimates`, `readBy`, التوقيعات — **يجب نشرها** |
| قواعد Storage (Phase 1) | ✅ محلياً | `signature`, `meeting-minutes` — **يجب نشرها** |
| Firebase Hosting SPA | ⚠️ مُعد جزئياً | `firebase.json` يحتوي `hosting` → `dist/` — **بدون** proxy لـ `/api/*`؛ راجع [`docs/PRODUCTION_LOGIN_DEPLOY.md`](./PRODUCTION_LOGIN_DEPLOY.md) |
| API Server | ✅ | `dist/server.cjs` + مسارات `/api/*` |
| Blockers معروفة | ⚠️ | انظر §7 — JWT refresh، bypass بريد، SMTP |

**الحكم:** جاهز للنشر **الم Restricted / Staging** بعد ضبط `.env.production` ونشر القواعد. Go-Live عام يتطلب إغلاق Blockers في §7.

---

## 2. متغيرات الإنتاج — `VITE_*` (وقت البناء)

> **مهم:** متغيرات `VITE_*` تُدمَج في حزمة العميل (`dist/assets/*.js`) عند `npm run build` و**لا يمكن تغييرها** بعد البناء دون إعادة build.

### 2.1 آلية التحميل

| الطبقة | الآلية | الملف |
|:-------|:-------|:------|
| **Vite (build)** | عند `vite build` (mode=`production`) يقرأ `.env` ثم `.env.production` ويحقن `import.meta.env.VITE_*` | `vite.config.ts`, `.env.production` |
| **التحقق وقت التشغيل (client)** | `assertFirebaseConfig()` يرفض التشغيل إن نقص أي متغير Firebase | `src/firebase.ts` L37–82 |
| **Express (server)** | **لا يقرأ `VITE_*`** — يستخدم `loadEnv.ts` لـ `.env` / `.env.production` للمتغيرات غير-Vite | `server/config/loadEnv.ts` |

**تأكيد:** شغّل البناء مع `NODE_ENV=production` وملف `.env.production` مكتمل **قبل** `npm run build`.

### 2.2 قائمة `VITE_*` المطلوبة

| المتغير | مطلوب | الوصف |
|:--------|:-----:|:------|
| `VITE_FIREBASE_API_KEY` | ✅ | مفتاح Web API من Firebase Console → Project settings |
| `VITE_FIREBASE_AUTH_DOMAIN` | ✅ | `{projectId}.firebaseapp.com` |
| `VITE_FIREBASE_PROJECT_ID` | ✅ | معرّف مشروع Firebase (مثال: `gen-lang-client-0227374523`) |
| `VITE_FIREBASE_STORAGE_BUCKET` | ✅ | `{projectId}.firebasestorage.app` |
| `VITE_FIREBASE_MESSAGING_SENDER_ID` | ✅ | Sender ID من إعدادات Firebase Web app |
| `VITE_FIREBASE_APP_ID` | ✅ | App ID (`1:…:web:…`) |
| `VITE_FIREBASE_DATABASE_ID` | ✅ | معرّف قاعدة Firestore الم named (ليس `(default)`) — يطابق `firebase.json` → `firestore.database` |
| `VITE_ENABLE_LEGACY_MIGRATION` | ⚙️ | `false` في الإنتاج — يفعّل مسار ترحيل legacy في `App.tsx` عند `true` فقط |

### 2.3 متغيرات وقت التشغيل (Express — **ليست** `VITE_*`)

ضعها في `.env.production` على الخادم (لا تُ commit):

| المتغير | مطلوب | الوصف |
|:--------|:-----:|:------|
| `FIREBASE_SERVICE_ACCOUNT_PATH` | ✅ | مسار JSON للحساب الخدمي (Admin SDK) |
| `FIREBASE_PROJECT_ID` | ✅ | نفس `VITE_FIREBASE_PROJECT_ID` |
| `FIREBASE_DATABASE_ID` | ✅ | نفس `VITE_FIREBASE_DATABASE_ID` |
| `SMTP_HOST` / `SMTP_PORT` / `SMTP_USER` / `SMTP_PASS` | ✅* | البريد الرسمي (*مطلوب للإرسال الفعلي) |
| `SMTP_FROM_NAME` | ⚙️ | افتراضي: `مؤسسة جمال الخير` |
| `PASSWORD_RESET_BASE_URL` | ✅ | `https://YOUR_DOMAIN/reset-password` |
| `GEMINI_API_KEY` | ⚙️ | OCR / AI Admin (اختياري) |
| `NODE_ENV` | ✅ | `production` |
| `PORT` | ⚙️ | افتراضي `3000` |

**تحذير CJS:** في `dist/server.cjs` تأكد من تصدير المتغيرات عبر process manager (PM2 / systemd) إذا فشل `loadEnv` — راجع `PRE_DEPLOY_AUDIT.md` §1.3.

### 2.4 قالب `.env.production` على الخادم

```powershell
# انسخ من .env.production في المستودع واملأ القيم الحقيقية
Copy-Item ".env.production" ".env.production.local"   # اختياري — لا تُ commit
notepad .env.production
```

---

## 3. Firebase — SPA و Hosting

### 3.1 `firebase.json` الحالي

```json
{
  "firestore": { "database": "ai-studio-ff261fcf-6bc2-4eb9-b21d-3a90f76ee9df", ... },
  "storage": { "rules": "storage.rules" },
  "functions": [{ "source": "functions", ... }],
  "hosting": { "public": "dist", "rewrites": [{ "source": "**", "destination": "/index.html" }] }
}
```

> **تحذير:** `firebase deploy --only hosting` ينشر الواجهة فقط. **يجب** `npm run build` مع `.env.production` قبل النشر. الدخول client-only؛ `/api/*` يحتاج Express.

### 3.2 فجوات Hosting / SPA

| البند | الحالة |
|:------|:------:|
| قسم **`hosting`** في `firebase.json` | ✅ موجود — `dist/` + SPA fallback |
| إعادة كتابة SPA → `index.html` (Firebase) | ✅ |
| **SPA fallback في Express** | ✅ `server/bootstrap/startServer.ts` — `app.get('*')` → `dist/index.html` |
| **API `/api/*`** | ✅ Express فقط — **لا** proxy في Firebase Hosting |
| **Cloud Functions** | ⚙️ `functions/` — `aiAdminQuery` (اختياري، europe-west1) |

**الاستنتاج:** النشر المعتمد = **`npm run build && npm start`** على خادم Node (VM / Cloud Run / IIS reverse proxy). إذا أردت Firebase Hosting لاحقاً، أضف:

```json
"hosting": {
  "public": "dist",
  "ignore": ["firebase.json", "**/.*", "**/node_modules/**"],
  "rewrites": [
    { "source": "/api/**", "run": { "serviceId": "jamal-api", "region": "europe-west1" } },
    { "source": "**", "destination": "/index.html" }
  ]
}
```

*(يتطلب Cloud Run أو Cloud Functions للـ API — خارج نطاق الإعداد الحالي.)*

---

## 4. قواعد الأمان — تأكيد Phase 1

### 4.1 Firestore (`firestore.rules`)

| المجموعة / الحقل | الحالة | المرجع |
|:-----------------|:------:|:-------|
| `organizations/{orgId}/boardDecisions` | ✅ | قراءة: `access_board_reports` \| `manage_meetings` — كتابة: `manage_meetings` |
| `organizations/{orgId}/budgetEstimates` | ✅ | قراءة: `manage_budget` \| `manage_finance` \| … — كتابة: `manage_budget` |
| حقول التوقيع (`signature`, `personalSignature`, `signatureImageUrl`, …) | ✅ | `userSelfUpdateIsSafe` + `linkedMemberSignatureSyncIsSafe` |
| `notifications` → `readBy` | ✅ | `affectedKeys().hasOnly([..., "readBy", ...])` — org-scoped + root legacy |
| `meetings` | ✅ | `manage_meetings` / `access_board_reports` |

**تطابق Phase 1:** القواعد المحلية **تطابق** متطلبات المراجعة (كانت مفقودة في تقرير 8 يوليو — **مُضافة الآن**). الإنتاج لا يزال على rules قديمة **حتى** `firebase deploy`.

### 4.2 Storage (`storage.rules`)

| المسار | الحالة | الصلاحيات |
|:-------|:------:|:----------|
| `users/{userId}/signature/**` | ✅ | مستخدم معتمد (`token.status == Approved`)، صورة ≤5MB |
| `organizations/{orgId}/meeting-minutes/**` | ✅ | PDF ≤20MB — كتابة: `manage_meetings` |
| `organizations/{orgId}/boardMembers\|staffMembers/**` | ✅ | صور ملف شخصي ≤5MB |
| Catch-all deny | ✅ | L157–159 |

**تحذير:** Storage يعتمد **`request.auth.token.status`** بينما Firestore يقرأ `users/{uid}.status` — بعد اعتماد مستخدم جديد قد يفشل الرفع حتى `getIdToken(true)` (راجع §7).

---

## 5. أوامر النشر — PowerShell (بالترتيب)

> **المسار:** نفّذ من جذر المستودع. **لا تشغّل `firebase deploy` الكامل** إلا بعد مراجعة الفريق.

### المرحلة 0 — التحضير (مرة واحدة)

```powershell
Set-Location "D:\Jamal- Al-Khair"

# تثبيت الاعتماديات
npm ci

# تسجيل Firebase CLI (إن لزم)
firebase login
firebase use gen-lang-client-0227374523

# تأكد من وجود .env.production مكتمل (VITE_* + server vars)
Test-Path .env.production
```

### (1) بناء الإنتاج

```powershell
Set-Location "D:\Jamal- Al-Khair"

# تحميل متغيرات VITE_* من .env.production
$env:NODE_ENV = "production"

# فحص TypeScript (اختياري موصى به)
npm run lint

# Vite build (يحقن VITE_*) + esbuild → dist/server.cjs
npm run build

# تحقق سريع
Test-Path dist\index.html
Test-Path dist\server.cjs
```

### (2) نشر قواعد Firebase فقط

```powershell
Set-Location "D:\Jamal- Al-Khair"

firebase deploy --only firestore:rules,firestore:indexes,storage
```

**يشمل:** `firestore.rules`, `firestore.indexes.json`, `storage.rules` — **لا** ينشر التطبيق.

### (3) نشر التطبيق الكامل (Hybrid)

```powershell
Set-Location "D:\Jamal- Al-Khair"

$env:NODE_ENV = "production"
# $env:PORT = "3000"   # اختياري

# إن لم تُنفَّذ (1) بعد
npm run build

# تشغيل الخادم (SPA + API)
npm start
```

**إنتاج مستمر (مثال PM2):**

```powershell
npm install -g pm2
pm2 start dist/server.cjs --name jamal-alkhair --env production
pm2 save
```

### (4) اختياري — Cloud Functions

```powershell
Set-Location "D:\Jamal- Al-Khair\functions"
npm ci
npm run deploy
# أو من الجذر:
# firebase deploy --only functions
```

### (5) ما بعد النشر — مزامنة Claims

```powershell
Set-Location "D:\Jamal- Al-Khair"
npm run sync:auth-claims
```

---

## 6. قائمة الاختبار الدخاني (Smoke Test)

> نفّذ بعد (2) + (3). استخدم حسابات بأدوار مختلفة (DataEntry، FinancialDirector، AdministrativeDirector).

### 6.1 المصادقة والدخول

- [ ] **تسجيل الدخول** — email/password أو Google (إن مُفعّل في Console)
- [ ] مستخدم `Pending` يرى شاشة الانتظار ولا يدخل اللوحة
- [ ] مستخدم `Approved` يدخل لوحة التحكم بدون `permission-denied` في Console

### 6.2 المستفيدون

- [ ] **إضافة مستفيد** — نموذج جديد → يظهر في القائمة
- [ ] قراءة/تعديل مستفيد موجود (دور `edit_beneficiaries`)

### 6.3 الطلبات المالية

- [ ] إنشاء طلب مساعدة (Draft)
- [ ] **اعتماد طلب مالي** — انتقال workflow عبر `/api/requests/:id/transition` (موافقة مالية → Disbursement/Paid حسب السياسة)
- [ ] لا أخطاء 403/500 في Network tab

### 6.4 المرفقات والتوقيع

- [ ] **رفع توقيع شخصي** — `users/{uid}/signature/**` (Storage)
- [ ] **رفع محضر اجتماع PDF** — `organizations/{orgId}/meeting-minutes/{meetingId}.pdf`
- [ ] **رفع مرفق PDF/مستند** على طلب أو في `documents`
- [ ] معاينة/طباعة محضر — `MeetingMinutesPrint`

### 6.5 حوكمة وإشعارات (Phase 1)

- [ ] CRUD **قرار مجلس** (`boardDecisions`) — بدون `permission-denied`
- [ ] قراءة **تقديرات الميزانية** (`budgetEstimates`)
- [ ] **تعليم إشعار كمقروء** — حقل `readBy` يتحدّث في Firestore

### 6.6 API و البريد (إن مُعد)

- [ ] `GET /api/...` مع Bearer token — 200 للمسارات المسموحة
- [ ] بريد ترحيب / إشعار مجلس (إن `SMTP_*` مضبوط)

**اختبار آلي (اختياري):**

```powershell
node scripts/e2e-smoke-phase8.mjs
```

---

## 7. Blockers وتحسينات (من Phase 1)

| # | البند | الأولوية | الإجراء |
|:-:|:------|:--------:|:--------|
| 1 | نشر Rules | 🔴 | §5 (2) — **إلزامي قبل Go-Live** |
| 2 | JWT refresh بعد الاعتماد | 🔴 | `getIdToken(true)` في `MainApp.tsx` / post-approval |
| 3 | bypass `os502050@gmail.com` | 🔴 | إزالة من 5+ ملفات — استخدم `isSuperAdmin` claim |
| 4 | SMTP + `PASSWORD_RESET_BASE_URL` | 🟠 | `.env.production` على الخادم |
| 5 | baseline Git commit | 🟠 | commit قبل النشر من revision معروف |

---

## 8. ملخص أوامر سريع

```powershell
# التسلسل الموصى به:
Set-Location "D:\Jamal- Al-Khair"
$env:NODE_ENV = "production"
npm ci
npm run lint
npm run build
firebase deploy --only firestore:rules,firestore:indexes,storage
npm start
npm run sync:auth-claims
```

---

## 9. مراجع

- [`docs/PRODUCTION_LOGIN_DEPLOY.md`](./PRODUCTION_LOGIN_DEPLOY.md) — إصلاح الدخول بعد النشر
- [`docs/PRE_DEPLOY_AUDIT.md`](./PRE_DEPLOY_AUDIT.md) — Phase 1 / 2 / 3
- [`.env.example`](../.env.example) — قالب المتغيرات
- [`.env.production`](../.env.production) — قالب الإنتاج (gitignored)
- [`firebase.json`](../firebase.json) — Firestore DB + Storage + Functions
- [`package.json`](../package.json) — `build`, `start`, `sync:auth-claims`

---

*مذكرة النشر النهائية — Jamal Al-Khair — 2026-07-09*

</div>
