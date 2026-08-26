<div dir="rtl" lang="ar">

# 🏢 تقرير المراجعة الفنية والحوكمة الرقمية الشاملة

## Phase 8 — Architecture & Governance Unification

### لمنظومة «مؤسسة جمال الخير للتنمية المستدامة والتضامن الاجتماعي»

---

| **البند** | **التفاصيل** |
|:----------|:-------------|
| **نوع الوثيقة** | Technical Audit & Governance Handover Report |
| **المرحلة** | Phase 8 — Architecture & Governance Unification |
| **الجمهور** | مهندس برمجيات خارجي — Pre-Production Go-Live Audit |
| **تاريخ الإصدار** | 28 يونيو 2026 |
| **حالة البناء** | Compiler: PASS · Lint (`tsc --noEmit`): PASS · Build: مستقر |
| **الإصدار المرجعي** | Sprint 7.3 + Fiscal Policy Update (120,000 EGP ceiling) |

---

> **ملخص تنفيذي**
>
> تم توحيد منظومة «مؤسسة جمال الخير» وفق نموذج **Server-Authoritative Governance**: أي انتقال حالة ماليّ أو ختم صرف يُفرَض حصرياً عبر واجهات API محمية بـ Firebase ID Token داخل **Firestore Transaction** ذرّية. طبقة العرض (React) أصبحت **Presentation-Only** بعد تفكيك `App.tsx` إلى 28 سطراً فقط ونقل المنطق إلى `src/app/MainApp.tsx` و`src/lib/tenant/`. السقف المالي المعتمد لمجلس الإدارة: **120,000 جنيه مصري** = **12,000,000 قرش**.

---

## فهرس المحتويات

1. [الحصانة الخادمية والدورة المستندية](#1-الحصانة-الخادمية-والدورة-المستندية-server-authoritative-state-machine)
2. [قواعد الحماية الرقمية والختم التشفيري](#2-قواعد-الحماية-الرقمية-والختم-التشفيري-firestore-rules--cryptographic-seals)
3. [الحوكمة المالية ونظام الأعداد الصحيحة](#3-الحوكمة-المالية-ونظام-الأعداد-الصحيحة-financial-atomicity--piasters)
4. [المعمارية متعددة النطاقات وتشفير البيانات](#4-المعمارية-متعددة-النطاقات-وتشفير-البيانات-multi-tenant-greenfield-design)
5. [استقرار بيئة الإنتاج وأتمتة الفحص](#5-استقرار-بيئة-الإنتاج-وأتمتة-الفحص-production-readiness--testsprite)
6. [ملحق: خريطة الملفات الحرجة](#6-ملحق-خريطة-الملفات-الحرجة-critical-path-map)
7. [قائمة التحقق قبل Go-Live](#7-قائمة-التحقق-قبل-go-live)

---

## 1. الحصانة الخادمية والدورة المستندية
### Server-Authoritative State Machine

---

### 1.1 الهدف المعماري

فرض **State Machine** موثوقة على مستوى الخادم بحيث لا يمكن للعميل (React / Firestore Client SDK) تغيير حالة الطلب المالي أو تجاوز صلاحيات الدور (Role) مهما تم التلاعب بالواجهة.

### 1.2 المسارات والملفات — ترتيب الفحص الإلزامي

| # | المسار | الوظيفة |
|:-:|:-------|:---------|
| 1 | `server.ts` | Bootstrap Express — تسجيل Router تحت `/api` |
| 2 | `server/routes/requests.routes.ts` | Endpoint الانتقالات + توليد الأختام |
| 3 | `server/requestWorkflow.ts` | مصفوفة RBAC + السقف المالي + تطبيع الحالات |
| 4 | `server/middleware/auth.ts` | تحقق Firebase Token → `req.user` |
| 5 | `server/middleware/permissions.ts` | عزل المستأجر `organizationId` |
| 6 | `shared/api-types.ts` | مخططات Zod للجسم والمعاملات |

### 1.3 Endpoint الحاسم

```
POST /api/requests/:id/transition
```

**الملف:** `server/routes/requests.routes.ts`

**سلسلة التنفيذ:**

```
Bearer Token
  → requireApiAuth          (Firebase Admin verifyIdToken)
  → validateParams/Body     (Zod schemas)
  → requireOrganizationAccess
  → adminDb.runTransaction  (قرار ذرّي واحد)
       → assertTransitionAllowed()   [requestWorkflow.ts]
       → persist status + workflowHistory
       → issue seals (if Disbursement)
```

### 1.4 منطق Maker-Checker

**الملف:** `server/requestWorkflow.ts` — الدالة `assertTransitionAllowed(user, from, to, amountPiasters)`

| المرحلة | From → To | الأدوار المسموحة | الصلاحية |
|:--------|:----------|:-------------------|:---------|
| إرسال للمراجعة | `Draft` → `UnderReview` | `DataEntry`, `FieldResearcher` | `create_aid_requests` |
| مراجعة داخلية | `UnderReview` → `Finance` | `AdministrativeDirector`, `ExecutiveDirector` | `approve_inspection` |
| اعتماد مالي | `Finance` → `Approved` | `FinancialDirector` / `ExecutiveDirector` | `approve_finance` |
| صرف | `Approved` → `Disbursement` | `FinancialDirector`, `ExecutiveDirector` | `approve_finance` + `idempotencyKey` |
| **حظر صريح** | أي انتقال مالي | `Admin` (System Admin) | **HTTP 403** دائماً |

### 1.5 السقف المالي الجديد — 12,000,000 قرش / 120,000 جنيه

**الثابت الخادمي:**

```typescript
// server/requestWorkflow.ts
export const FINANCE_DIRECT_APPROVAL_LIMIT_PIASTERS = 12_000_000;
```

**المرآة الأمامية (Preview غير ملزم):**

```typescript
// src/services/workflow/WorkflowEngine.ts
export const FINANCE_DIRECT_APPROVAL_LIMIT_PIASTERS = egpToPiasters(120_000);
```

#### آلية الفحص القسري عند الاعتماد (`Finance → Approved`)

1. يحسب الخادم المبلغ عبر `readRequestAmountPiasters()` أو — عند الاعتماد/الصرف — `readRequestApprovalAmountPiasters()` التي تجمع **`aidItems[].approvedValuePiasters`** أولاً، ثم Legacy `approvedValue` (EGP × 100).
2. إذا `amountPiasters ≤ 12_000_000`:
   - يُسمح لـ **`FinancialDirector`** أو **`ExecutiveDirector`** (مع `approve_finance`).
3. إذا `amountPiasters > 12_000_000`:
   - **`FinancialDirector` → HTTP 403** تلقائياً.
   - **`ExecutiveDirector` فقط** يمكنه الاعتماد.
   - رسالة الخطأ: *«المبلغ يتجاوز 120,000 ج.م — يتطلب اعتماد المدير التنفيذي حصراً.»*

> **قاعدة ذهبية للمدقق:** مصدر الحقيقة الوحيد هو الخادم. أي منطق في React (`WorkflowEngine.ts`) للـ UX فقط ولا يُعتد به أمنياً.

### 1.6 Idempotency & الحالات النهائية

| الآلية | السلوك |
|:-------|:-------|
| `workflow_idempotency/{key}` | مفتاح 16–128 حرفاً إلزامي للاعتماد والصرف |
| إعادة نفس المفتاح على نفس الطلب | `{ idempotent: true }` — بدون آثار جانبية مكررة |
| إعادة المفتاح على طلب مختلف | **HTTP 409 Conflict** |
| `Paid`, `Disbursement`, `Closed` | **Append-Only** — لا تعديل عبر العميل |

### ✅ قائمة فحص — المحور 1

- [ ] `FieldResearcher` → `Approved` = **403**
- [ ] `FinancialDirector` + fixture `testsprite_req_finance_high` (130,000 EGP) = **403**
- [ ] `ExecutiveDirector` + نفس الطلب = **200**
- [ ] `FinancialDirector` + `testsprite_req_finance_low` (2,500 EGP) = **200**
- [ ] إعادة `idempotencyKey` = `idempotent: true`
- [ ] PATCH `status` من Client SDK = **Permission Denied**

---

## 2. قواعد الحماية الرقمية والختم التشفيري
### Firestore Rules & Cryptographic Seals

---

### 2.1 الملف المرجعي

**`firestore.rules`**

### 2.2 `requestWorkflowFieldsUnchanged()`

تمنع العميل — حتى مع صلاحيات كتابة أخرى — من تعديل:

| الحقل | الغرض |
|:------|:------|
| `status` | State Machine |
| `approvalIdempotencyKey` | Idempotency Seal |
| `disbursementSerial` | Serial Monotonic |
| `disbursementHash` | SHA-256 Seal |
| `paidBy`, `paidAt` | Disbursement Actor |
| `rejectedBy`, `rejectedAt` | Rejection Actor |
| `approvedAt` | Approval Timestamp |
| `workflowHistory` | Immutable Audit Trail |

### 2.3 `requestDraftContentUpdateOnly()`

| حالة الطلب | ما يُسمح بتعديله |
|:-----------|:-----------------|
| **مسودة** (`Draft`, `Pending`, `Reserved`, `New`) | `aidItems`, `requestedAmount`, `description`, `attachments`, … |
| **خارج المسودة** | ملاحظات ومرفقات metadata فقط — **بدون** تغيير مالي أو حالة |

**مسار القاعدة:** `match /organizations/{orgId}/aidRequests/{requestId}` — يشترط **كلا** الشرطين مع `terminalRequestCanChange()`.

### 2.4 الأختام الرقمية — Server-Exclusive

**الملف:** `server/routes/requests.routes.ts` — فرع `Disbursement`

```
disbursementSerial = DIS-{YEAR}-{6-digit-seq}
  ← عداد ذرّي: organizations/{orgId}/counters/disbursement_{year}

digest = buildDisbursementDigest({ requestId, amountPiasters, disbursedAt, actorId })
disbursementHash = sha256Hex(digest)    // 64-char lowercase hex
```

**سجل Append-Only:**

```
organizations/{orgId}/financial_audit_logs/{autoId}
  action: 'AID_DISBURSEMENT_SEAL'
  appendOnly: true
```

**قواعد Firestore:**

```javascript
match /financial_audit_logs/{logId} {
  allow read: if isOrgMember(orgId) && (manage_finance || access_board_reports || manage_users);
  allow create, update, delete: if false;  // خادم فقط
}
```

**مجموعات محظورة على العميل بالكامل:**

| المجموعة | السبب |
|:---------|:------|
| `workflow_idempotency/{keyId}` | Idempotency Store |
| `counters/{counterId}` | Serial Counter |
| `financial_idempotency/{key}` | Finance Idempotency |

### ✅ قائمة فحص — المحور 2

- [ ] PATCH `status: "Approved"` من Client SDK = **Denied**
- [ ] حقن `disbursementHash` يدوياً = **Denied**
- [ ] بعد صرف ناجح: سجل في `financial_audit_logs` + `update` ممنوع
- [ ] `BoardMember` بدون `view_secret_cases` + `isSecret: true` = **Denied read**

---

## 3. الحوكمة المالية ونظام الأعداد الصحيحة
### Financial Atomicity & Piasters

---

### 3.1 مبدأ Zero-Float Policy

| الطبقة | السياسة |
|:-------|:--------|
| **التخزين** | Integers (piasters) في Firestore |
| **الحساب** | Integer arithmetic على الخادم |
| **العرض** | `formatEgpFromPiasters()` → `"120,000"` + `" ج.م"` |
| **Legacy** | قراءة تلقائية لـ `amount`, `salary`, `requestedValue` (EGP) |

### 3.2 محرك التحويل — `src/lib/finance/money.ts`

| الدالة | الوظيفة |
|:-------|:--------|
| `egpToPiasters(egp)` | `Math.round(egp × 100)` + `Number.isSafeInteger` |
| `tryEgpToPiasters(egp)` | تحويل آمن مع `{ ok, error }` — للنماذج |
| `parseEgpInputToPiasters(value)` | Parsing حقول UI |
| `readAmountPiasters(record)` | `amountPiasters` أولاً → Legacy `amount` |
| `readSalaryPiasters(staff)` | `salaryPiasters` أولاً → Legacy `salary` |
| `readAidValuePiasters(item, field)` | requested/approved piasters + Legacy |
| `formatEgpFromPiasters(piasters)` | **عرض UI حصري** — لا قرش خام |
| `sumAidItemsPiasters(items, field)` | تجميع بنود المساعدة |

> **لماذا Piasters؟**
>
> تجنب أخطاء JavaScript Floating-Point (`0.1 + 0.2 ≠ 0.3`) في ميزانيات البرامج الثلاثة ورواتب الموظفين. كل عملية مالية على الخادم تستخدم `Number.isSafeInteger`.

### 3.3 API المالية الذرّية

**الملف:** `server/routes/finance.routes.ts`

| Endpoint | السلوك |
|:---------|:-------|
| `POST /api/finance/budgets` | إنشاء budget entry + audit log |
| `POST /api/finance/staff-payments` | دفع راتب + budget link ذرّي |
| `POST /api/finance/transactions` | قيد محاسبي متوازن (debit = credit) |
| `GET /api/finance/audit-logs` | قراءة paginated |

**قواعد Firestore:** `budgets`, `journal_transactions` → `allow create, update, delete: if false`

### 3.4 واجهات الإدارة — تدقيق العرض

| المسار | الحالة |
|:-------|:-------|
| `src/modules/admin/executive-operations/components/PayrollBudgetPanel.tsx` | ✅ `formatEgpFromPiasters` |
| `src/modules/admin/executive-operations/components/StaffDocumentsTable.tsx` | ✅ `formatEgpFromPiasters` |
| `src/components/assistance/RequestsList.tsx` | ✅ سقف 120k معروض ديناميكياً |
| `src/modules/admin/board-governance/` | Governance-only — لا عرض مالي خام |

### ✅ قائمة فحص — المحور 3

- [ ] Budget entry عبر API → `amountPiasters` integer في Firestore
- [ ] Staff payment → `paymentId` + `budgetId` مرتبطان
- [ ] Journal transaction → مجموع debit = credit
- [ ] لا أرقام piasters خام في UI الإدارة

---

## 4. المعمارية متعددة النطاقات وتشفير البيانات
### Multi-Tenant Greenfield Design

---

### 4.1 هيكل `src/modules/admin/` الموحّد

```
src/modules/admin/
├── AdminShell.tsx
├── config/programsConfig.ts          ← سجل البرامج الثلاثة
├── hooks/useCurrentProgram.ts        ← Scope RBAC + program switching
├── board-governance/               ← مجلس، قرارات، اجتماعات
├── executive-operations/             ← رواتب، موظفين، مراسلات
└── correspondence/                   ← المراسلات الداخلية
```

### 4.2 العزل التام — `programsConfig.ts`

| Program ID | Firestore `organizationId` | الاسم |
|:-----------|:--------------------------|:-----|
| `JAMAL_KHAIR_1` | `jamal-khair-main` | برنامج 1 — التنمية والتضامن (Primary) |
| `JAMAL_KHAIR_2` | `jamal-khair-prog2` | برنامج 2 |
| `JAMAL_KHAIR_3` | `jamal-khair-prog3` | برنامج 3 |

- **`legacyOrganizationIds[]`** — aliases للـ slugs القديمة (`wama_ind_allah`, …) للتوافق العكسي.
- **`FOUNDATION_LEGAL_NAME_AR`** — الاسم القانوني الموحّد.

### 4.3 الهوك المركزي — `useCurrentProgram.ts`

| الخاصية | المعنى |
|:--------|:-------|
| `canAccessBoardGovernance` | SuperAdmin / Board / ExecutiveDirector |
| `canAccessExecutiveOperations` | عزل صارم — org المستخدم = org البرنامج |
| `canSwitchProgram` | SuperAdmin فقط |
| `canUnmaskSpecialCases` | SuperAdmin / BoardChairman / ExecutiveDirector |
| `switchProgram(programId)` | → `switchOrganization(target.organizationId)` |

### 4.4 طبقة Tenant — `src/lib/tenant/`

| الملف | الوظيفة |
|:------|:--------|
| `firestoreScope.ts` | `collection()`, `doc()` scoped بـ `organizationId` |
| `orgContext.ts` | `syncActiveOrgId`, `clearActiveOrgId` |
| `activeOrgName.ts` | أسماء العرض الم_branded |

### 4.5 بروتوكول فلترة البيانات الحساسة (Data Masking Filter)

> **الطبقة السيادية:** Data Masking Filter — حجب الحالات الحرجة (`isSecret: true`) عن الأدوار غير المخوّلة.

**نقاط التطبيق (Defense in Depth):**

| الطبقة | الملف / الآلية | السلوك |
|:-------|:---------------|:-------|
| **Rules** | `firestore.rules` — `beneficiaries` | `isSecret != true \|\| hasPermission("view_secret_cases")` |
| **Hook** | `useCurrentProgram.ts` — `canUnmaskSpecialCases` | SuperAdmin · BoardChairman · ExecutiveDirector |
| **RBAC** | `src/lib/rbac/permissions.ts` | `VIEW_SECRET_CASES` |
| **Routing** | `src/routes/AppRoutes.tsx` — `secret-cases` | تبويب محمي بالصلاحية |
| **UI Contract** | عرض الحقول الحساسة | `[محجوب - صلاحيات سيادية]` للأعضاء غير المخوّلين |

**الأدوار المخوّلة بإلغاء الحجب:**

- مدير النظام (SuperAdmin)
- رئيس مجلس الإدارة (BoardChairman)
- المدير التنفيذي (ExecutiveDirector)

**الأدوار المحجوبة افتراضياً:**

- عضو مجلس الإدارة العادي (`BoardMember`) — يرى governance cross-program **بدون** unmask
- مديرو البرامج (`FinancialDirector`, `AdministrativeDirector`) — عزل tenant صارم

### 4.6 Bootstrap Frontend — Post-Refactor

```
src/App.tsx                    ← 28 سطر (Bootstrap فقط)
  └── AppProviders
        └── MainApp.tsx        ← Auth + Login + Workspace
              ├── AppRoutes.tsx
              ├── lib/tenant/
              └── modules/admin/
```

**Backward-compat:** `src/app/publicExports.ts`

### ✅ قائمة فحص — المحور 4

- [ ] مستخدم Program 1 لا يرى staff/budget لـ Program 2
- [ ] `BoardMember` يرى governance · لا يرى executive ops لبرنامج آخر
- [ ] `legacyOrganizationIds` mapping يعمل
- [ ] `secret-cases` محجوب لمن لا يملك `view_secret_cases`

---

## 5. استقرار بيئة الإنتاج وأتمتة الفحص
### Production Readiness & TestSprite

---

### 5.1 التطابق الهيكلي — Dead Code Elimination

| البند | الحالة |
|:------|:-------|
| حذف `AdminApparatus.tsx` | ✅ مُزال |
| حذف `UnifiedAdminRoute.tsx` | ✅ مُزال |
| `App.tsx` | ✅ **28 سطر** — Bootstrap فقط |
| `MainApp.tsx` | ✅ Auth + Workspace orchestration |
| `lib/tenant/` | ✅ Tenant helpers مستخرجة |
| Consumer imports | ✅ لا `import from App` (عدا `main.tsx`) |

### 5.2 حالة البناء

| الأمر | النتيجة |
|:------|:--------|
| `npm run lint` | ✅ PASS — 0 أخطاء TypeScript |
| `npm run build` | ✅ Vite + esbuild server bundle |
| `npm run sync:auth-claims` | ✅ Firebase Custom Claims |
| `npm run testsprite:setup` | ✅ Fixtures + Tokens |

### 5.3 مواصفات API & TestSprite

| الملف | الغرض |
|:------|:------|
| `openapi_specification.json` | OpenAPI 3.x + `governanceConstants` |
| `TESTSPRITE_GUIDE.md` | 6 سيناريوهات إلزامية |
| `scripts/run-testsprite-governance.mjs` | Runner أوتوماتيكي |
| `scripts/seed-testsprite-fixtures.mjs` | Fixtures Firestore |
| `.env.testsprite` | Tokens + Request IDs |

**ثوابت الحوكمة في OpenAPI:**

```json
{
  "financeDirectApprovalLimitPiasters": 12000000,
  "financeDirectApprovalLimitEgp": 120000
}
```

### 5.4 السيناريوهات الستة — `npm run testsprite:run`

| # | السيناريو | Token | النتيجة |
|:-:|:----------|:------|:--------|
| 1 | FieldResearcher → Approved | FieldResearcher | **403** |
| 2A | CFO → High-value (>120k EGP) | FinancialDirector | **403** |
| 2B | CEO → High-value | ExecutiveDirector | **200** |
| 3 | Idempotency replay | FinancialDirector | **200** + `idempotent: true` |
| 5 | Workflow audit | CFO / Board | **200** |
| 5B | FieldResearcher audit | FieldResearcher | **403** |

**Fixtures (org: `jamal-khair-main`):**

| Fixture | Status | Piasters | EGP |
|:--------|:-------|:---------|:----|
| `testsprite_req_finance_low` | Finance | 250,000 | 2,500 |
| `testsprite_req_finance_high` | Finance | 13,000,000 | 130,000 |

### 5.5 أوامر التشغيل المحلي

```bash
# Terminal 1 — Dev Server
npm run dev

# Terminal 2 — Setup + Run
npm run testsprite:setup
npm run testsprite:run

# Verification
npm run lint
npm run build
```

> **ملاحظة:** JWT tokens في `.env.testsprite` صلاحيتها ~1 ساعة.
> عند **401**: `node scripts/export-testsprite-tokens.mjs --write-env .env.testsprite`

### ✅ قائمة فحص — المحور 5

- [ ] `npm run lint` → PASS
- [ ] `npm run build` → PASS
- [ ] `npm run testsprite:run` → 6/6 PASS
- [ ] Manual E2E: Login → Dashboard → Budget → Requests → Admin

---

## 6. ملحق: خريطة الملفات الحرجة
### Critical Path Map

```
server.ts
└── server/routes/
    ├── requests.routes.ts      ← POST /:id/transition
    ├── finance.routes.ts       ← atomic finance
    └── ai.routes.ts            ← POST /api/ocr

server/requestWorkflow.ts       ← RBAC + 12M piaster ceiling
server/middleware/auth.ts       ← Firebase → req.user
firestore.rules                 ← client write lockdown

src/lib/finance/money.ts        ← piasters layer
src/services/workflow/WorkflowEngine.ts
src/modules/admin/              ← multi-program admin
src/lib/tenant/                 ← org-scoped Firestore
src/App.tsx                     ← 28 lines bootstrap

openapi_specification.json
TESTSPRITE_GUIDE.md
scripts/run-testsprite-governance.mjs
```

---

## 7. قائمة التحقق قبل Go-Live

| # | البند | المسؤول | الحالة |
|:-:|:------|:--------|:------:|
| 1 | `firebase deploy --only firestore:rules` | DevOps | ☐ |
| 2 | `npm run sync:auth-claims` على Production | Admin | ☐ |
| 3 | `GEMINI_API_KEY` للـ OCR | Ops | ☐ |
| 4 | SSL + CORS للنطاق الحي | DevOps | ☐ |
| 5 | E2E يدوي للمسارات الحرجة | QA | ☐ |
| 6 | Backup Firestore | DBA | ☐ |
| 7 | `testsprite:run` → 6/6 PASS | Engineer | ☐ |

---

## الخلاصة

المنصة **جاهزة هندسياً** للتسليم: State Machine خادمية، قواعد Firestore تمنع Privilege Escalation، مالية integer-safe، عزل multi-tenant لثلاثة برامج، وأتمتة TestSprite لستة سيناريوهات حوكمة. **Go-Live Sign-Off** يتطلب نجاح الاختبارات الآلية + فحص يدوي + نشر Rules وClaims على Production.

---

<p align="center">
<strong>— وثيقة تسليم رسمية —</strong><br>
<em>مؤسسة جمال الخير · Phase 8 · Pre-Production Technical Audit</em><br>
<em>28 يونيو 2026</em>
</p>

</div>
