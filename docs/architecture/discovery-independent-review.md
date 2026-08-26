# مراجعة مستقلة لمرحلة Discovery & Architecture Audit

مراجِع مستقل (Independent Principal Software Architect)، منفصل عن الجهة المنفذة (Codex). لا تعديل على الكود، لا حذف Firebase، لا إنشاء Backend، لا كتابة PostgreSQL، لا تغيير Dependencies — هذه مراجعة توثيقية بحتة. تاريخ المراجعة: 2026-08-02.

## 1. الملخص التنفيذي

أصدر Codex `DISCOVERY PHASE: PASSED` استنادًا إلى 11 ملفًا داخل `docs/architecture/`. حجم هذه الملفات مجتمعة **أقل من 15 كيلوبايت نص** لتطبيق يتجاوز 69,000 سطر TypeScript/TSX، بعشرات مجموعات Firestore، ونظام صلاحيات وحوكمة مالية معقّد تم بناء جزء كبير منه وإصلاح ثغرة حقيقية فيه خلال هذا المشروع نفسه.

**الاتجاه المعماري العام سليم**: اختيار React/Express/PostgreSQL/Prisma/JWT/RBAC، ونمط الهجرة التدريجي (Strangler Pattern عبر Read Shadowing ثم API Strangler)، وتصنيف المخاطر العام — كلها معقولة ولا تحتاج إعادة بناء من الصفر.

**لكن المحتوى تحته غير مكتمل بشكل يمس أنظمة حرجة فعليًا موجودة ومُشغّلة الآن**: نظام الموافقة الثنائية على الصلاحيات الحساسة (`authorization_change_requests`, `governance_audit_logs`) ونظام مفاتيح idempotency المالية (`financial_idempotency`, `workflow_idempotency`) — وكلاهما تم بناؤه وإصلاح ثغرة أمنية حقيقية فيه سابقًا في هذا المشروع — **غائبان تمامًا** عن نموذج البيانات المقترح وER Diagram وتصميم API. كذلك يوجد قناتا توزيع Desktop كاملتان (Electron وTauri) غير مذكورتين إطلاقًا. هذه ليست تفاصيل ثانوية؛ فقدانها يعني أن أي تنفيذ يُبنى على هذه الحزمة كما هي سيُسقط ضوابط أمان ونزاهة مالية تم إثبات الحاجة إليها بالفعل.

**القرار: `DISCOVERY REVIEW: APPROVED WITH REQUIRED CORRECTIONS`** — الهيكل العام يُبنى عليه، لكن التصحيحات المطلوبة قبل بدء أي إعادة بناء واسعة النطاق وليست تجميلية.

## 2. الملفات التي روجعت

قُرئت الملفات الأحد عشر كاملة: `project-inventory.md` (2,136 bytes)، `current-architecture.md` (1,578)، `firebase-dependency-report.md` (2,037)، `frontend-analysis.md` (595)، `backend-analysis.md` (638)، `postgresql-design.md` (972)، `er-diagram.md` (731)، `api-design.md` (817)، `migration-plan.md` (1,064)، `risk-register.md` (1,118)، `implementation-roadmap.md` (530). قوبلت مقابل: `server/routes/*.ts` (6 ملفات فعلية فقط)، `shared/rbac/*.ts`، `firestore.rules` الحالي، `package.json` الفعلي (Scripts وBuild targets)، بنية المستودع الحقيقية (`find`/`grep`)، والوثيقة السابقة `docs/hostinger-migration-plan.md` الموجودة أصلًا في المستودع.

## 3. مراجعة Inventory

- **الأرقام العددية دقيقة إلى حد كبير**: TS=227، TSX=124، JSON=20، MJS=13 — تطابقت تمامًا مع العد المستقل (`find`/`wc -l`).
- **رقم Markdown غير دقيق**: التقرير يذكر 26، والعد الفعلي (باستثناء `node_modules`/`.git`/`dist`/`release`/`.firebase`) هو 117، منها 80 داخل `.agents/` (ملفات تهيئة أدوات AI، يصح استبعادها ضمن معيار "tool caches" المذكور لكنه غير معلن صراحة)، و27 داخل `docs/` (قريب من الرقم المذكور)، والباقي متفرق. **النتيجة**: الاستبعاد نفسه معقول، لكن معايير الاستبعاد لكل فئة غير موثقة بوضوح، ما يجعل الرقم 26 غير قابل للتحقق المستقل بثقة كاملة دون شرح إضافي.
- **فجوة جوهرية: قناتا Desktop كاملتان غائبتان**. `electron-main.cjs` (نقطة دخول Electron فعلية) و`src-tauri/` (مشروع Tauri كامل بلغة Rust) موجودان في جذر المشروع، ومربوطان بـ Scripts حقيقية في `package.json` (`electron:dev`, `build:exe`, `tauri`, `tauri:dev`, `tauri:build`) — **لا ذكر لأي منهما في `project-inventory.md` أو `current-architecture.md` أو `migration-plan.md`**. هذان تطبيقا سطح مكتب يستهلكان نفس الواجهة الأمامية، وبدون خطة صريحة لكيفية انتقالهما من Firebase المضمّن إلى الـ REST/JWT الجديد، فإن أي تنفيذ سيترك هذين التطبيقين معطّلين أو غير مُغطّيين دون قصد.
- **لم تُستشهد وثيقة سابقة ذات صلة مباشرة موجودة أصلًا في المستودع**: `docs/hostinger-migration-plan.md` (التي تحتوي بالفعل تحليلًا دقيقًا: 44 ملفًا بكتابة مباشرة على Firestore من المتصفح، 15 ملفًا بقراءة مباشرة، 6 ملفات بـ`onSnapshot`) **غير مذكورة ولا مُستشهد بها في أي من الملفات الأحد عشر**، ولا تظهر أرقامها (44/15/6) في أي مكان. هذا يعني أن Codex لم يبنِ على عمل سابق موجود فعليًا وذي صلة مباشرة بنفس السؤال الذي يحاول الإجابة عنه.
- **`postman/`** (مجموعة Postman موجودة في جذر المشروع، مصدر محتمل للتحقق من سطح API الحالي الفعلي) لم تُذكر كمصدر تم فحصه.
- **`libs/node-domexception-mock`** (حزمة بديلة مُثبّتة عبر `overrides` في `package.json`) غير مذكورة — تفصيل بسيط لكنه يُظهر أن مسح البنية لم يكن شاملًا 100%.

## 4. مراجعة Architecture

- الرسم البياني في `current-architecture.md` يغطي المسار العام (Client → Auth/Firestore/Storage، Express → Admin Firestore، Gemini، Nodemailer، IndexedDB) بشكل معقول كمخطط عالي المستوى.
- **RBAC/Multi-Tenant غير مُفصّلين بما يكفي مقابل الواقع الفعلي** (تفصيل كامل في القسم 6 أدناه).
- **تدفق OCR/AI**: مذكور بإيجاز في الجدول (`Gemini`, `/ocr`, `/ai-analyze`) لكن بلا تفصيل لحدود المعدل (rate limiting) المختلفة بين المسارين، رغم أنها موجودة فعليًا في الكود (`ocrRateLimit`, `aiAnalyzeRateLimit` بمعدلات مختلفة).
- **تدفق Email**: مذكور ("Nodemailer SMTP") لكن دون تفصيل نقاط النهاية الفعلية (`send-board-notice-email`, `send-welcome-email`) أو منطق القوالب (`email-templates`).
- **تدفق Audit/Workflow**: `audit_logs` مذكورة، لكن **لا تمييز بين `audit_logs` العام و`financial_audit_logs` و`governance_audit_logs`** — وهي ثلاث مجموعات منفصلة فعليًا بأغراض مختلفة (تدقيق عام، تدقيق مالي، تدقيق حوكمة/صلاحيات) حسب ما هو موثق في تقارير سابقة لنفس المشروع (`phase-00-baseline.md`).
- **تدفق Workflow الفعلي (`server/requestWorkflow.ts` وما شابه، وحالات `workflow_history`/`workflow_idempotency`/`workflow_tasks`)** غير مذكور كتدفق مستقل رغم طلب المراجعة الصريح تغطيته.
- **تدفق Budget**: `postgresql-design.md` يذكر `budgets`/`budget_lines` فقط، لكن الكود الفعلي يحتوي بنية مواسم متعددة (Ramadan/Adha/إلخ عبر `OperatingYearPanel`, `SeasonsBudget`, `SeasonModals`) بمنطق "سنة تشغيلية" (`operating year`) لم يُذكر إطلاقًا في تصميم قاعدة البيانات أو ER Diagram — `seasonal_projects` جدول واحد عام غير كافٍ لتمثيل هذه البنية دون شرح إضافي.

## 5. مراجعة Firebase Dependency Report

مقارنة مباشرة مع القائمة الإلزامية المطلوبة من المستخدم:

| البند المطلوب فحصه | الحالة في `firebase-dependency-report.md` |
|---|---|
| `initializeApp`, `getFirestore`, `getStorage`, `getAuth` | ✅ مذكورة |
| Firebase Admin | ✅ مذكورة |
| `uploadBytes` | ✅ مذكورة (كجزء من "Storage") |
| `onSnapshot` | ✅ مذكورة |
| `addDoc`/`updateDoc`/`deleteDoc`/`query`/`where` | ⚠️ مذكورة ضمنيًا فقط تحت "Firestore reads/writes" العامة، دون تعداد صريح |
| **`collectionGroup`** | ❌ غير مذكور إطلاقًا — تحقّق مستقل عبر `grep` أظهر استخدامه في 9 ملفات `src/` و4 ملفات `server/` (13 ملفًا) |
| **Transactions (`runTransaction`)** | ❌ غير مذكور — نفس الملفات أعلاه تستخدمه فعليًا (خصوصًا `finance.routes.ts`, `requests.routes.ts`, `admin.routes.ts`) |
| **Batch Writes (`writeBatch`)** | ❌ غير مذكور — مُصدَّر ومُستخدم في `src/firebase.ts` وملفات أخرى |
| Security Rules | ⚠️ مذكورة كصف واحد "Very high complexity" دون أي تفصيل للدوال الفعلية (انظر القسم 6) |
| Functions | ✅ مذكورة (`aiAdminQuery`) |
| **Custom Claims** | ⚠️ إشارة عابرة فقط ("Auth/claims: High")، رغم تأكيد الاستخدام الفعلي عبر `setCustomUserClaims` في 5 ملفات، وأنها كانت سبب ثغرة أمنية حقيقية تم إصلاحها سابقًا (ازدواجية مصدر الصلاحيات بين Firestore وClaims) — **لا ذكر لهذا السياق التاريخي المهم جدًا لتصميم JWT الجديد** |
| Listeners | ✅ مذكورة |
| Offline Cache / IndexedDB | ✅ مذكورة في `project-inventory.md` |
| **Emulator** | ❌ لم يُذكر لا وجودًا ولا غيابًا. التحقق المستقل: `firebase.json` لا يحتوي قسم `emulators` — الاستنتاج الصحيح "لا يوجد Emulator مُهيّأ"، لكن التقرير يجب أن يذكر هذا صراحة بدل الصمت |

**أهم فجوة في هذا القسم**: مجموعات `authorization_change_requests`, `governance_audit_logs`, `financial_idempotency`, `workflow_idempotency` — بحث مباشر في كل ملفات `docs/architecture/` لم يُظهر أي ذكر لأي منها. هذه مجموعات حقيقية، مُستخدمة الآن، وتُمثّل: (أ) نظام الموافقة الثنائية على منح الصلاحيات الحساسة (`manage_finance`, `approve_finance`, `manage_budget`, `manage_payroll`) الذي تم بناؤه تحديدًا لسد ثغرة تصعيد صلاحيات ذاتي مكتشفة سابقًا في هذا المشروع، و(ب) آلية منع تكرار العمليات المالية (Idempotency Keys) المستخدمة في الميزانيات والمدفوعات والمعاملات. غيابهما من التقرير يعني أن أي Backend/Schema جديد يُبنى على أساس هذه الوثائق فقط **سيُعيد فتح فئة الثغرة الأمنية نفسها التي أُصلحت سابقًا**، وسيفقد الحماية من التكرار المالي المزدوج.

## 6. مراجعة نموذج البيانات

- **الكيانات الأساسية ممثّلة بشكل عام** (organizations, users, beneficiaries, aid_requests, budgets, financial_transactions, documents, notifications, meetings, board_members, board_decisions, audit_logs, workflow_tasks, refresh_tokens) — وهذا هيكل معقول كنقطة انطلاق.
- **كيانات مفقودة مؤكَّدة بالمقارنة مع الكود الفعلي**:
  - `authorization_change_requests` / `governance_audit_logs` (تفصيل في القسم 5).
  - `financial_idempotency` / `workflow_idempotency` (تفصيل في القسم 5) — بدون عمود/قيد `idempotency_key` فريد على الجداول المالية، لا توجد آلية مذكورة لمنع التكرار.
  - `cost_centers` (مذكورة في كود `finance.routes.ts` — `costCenterId`) — غير موجودة في `postgresql-design.md`.
  - فصل `staffPayments` عن `financial_transactions` العامة غير موضّح — هل هما كيان واحد أم منفصلان؟
  - `eligibilityCriteria`, `counters` (مذكورتان في تقرير `phase-00-baseline.md` كمجموعات حقيقية) غير مذكورتين.
  - **صلاحيات مخصّصة لكل مستخدم (Per-user permission overrides)**: النظام الفعلي (`shared/rbac/governanceRoles.ts`, `rolePermissionMatrix.ts`, ودالة `mergeEffectivePermissions` المُشار إليها في تقارير سابقة لهذا المشروع) هو **قائمة أدوار ثابتة (enum من 8 أدوار) + مصفوفة صلاحيات ثابتة لكل دور + صلاحيات إضافية مخصّصة تُمنح لمستخدم بعينه فوق صلاحيات دوره الافتراضية** (وهذا بالضبط ما يستخدمه نظام الموافقة الثنائية لمنح `manage_finance` لمستخدم محدد). التصميم المقترح في `postgresql-design.md`/`er-diagram.md` هو نموذج **Roles↔Permissions Many-to-Many ديناميكي عام** (`roles`, `permissions`, `user_roles`, `role_permissions`) **بدون أي جدول أو علاقة تمثّل "صلاحية إضافية خاصة بمستخدم واحد فوق دوره"**. هذا اختلاف جوهري غير معلن: إما أن يكون قرارًا مقصودًا بتبسيط/تغيير النموذج (يجب توثيقه والموافقة عليه صراحة)، أو فجوة تصميم فعلية ستفقد قدرة موجودة حاليًا.
  - **تعدد أسماء المؤسسات القديمة (Legacy Org Slug Aliasing)**: `firestore.rules` الحالي (والسكربتات `audit-data-counts.mjs`, `migrate-organization-slugs.mjs`) يحتويان منطقًا صريحًا لمطابقة معرّفات مؤسسات قديمة (`wama_ind_allah`, `wama-ind-allah-baq-2`, إلخ) بمعرّفات كنسية جديدة (`jamal-khair-main`, إلخ). **لا ذكر لهذه الحقيقة في أي من الملفات الأحد عشر**. تصميم `organization_id` كـ Foreign Key بسيط (كما هو مقترح) سيكسر الوصول/الربط لأي مستخدم أو سجل لا يزال يحمل معرّفًا قديمًا، ما لم تُحسم هذه المسألة صراحة أثناء الهجرة (توحيد المعرّفات) أو في التصميم (جدول Alias).

## 7. مراجعة ER Diagram

- الكيانات والعلاقات المذكورة سليمة بنيويًا (PK/FK ضمنية عبر Mermaid، Cardinality معقولة لـ`||--o{`و`}o--o{`).
- **تناقض داخلي بين ملفين**: `postgresql-design.md` يُدرج `refresh_tokens` كجدول أساسي ضمن قائمة الجداول الأساسية، لكن `er-diagram.md` **لا يحتوي كيان `REFRESH_TOKENS` إطلاقًا** في مخطط Mermaid — أحد الملفين ناقص مقابل الآخر، ويجب توحيدهما.
- لا يوجد كيان `ROLE_ASSIGNMENTS`/`PERMISSION_OVERRIDES` مستقل يمثّل الصلاحيات المخصّصة لكل مستخدم (انظر القسم 6) — غياب في المخطط، وليس فقط في الوصف النصي.
- لا جداول وسيطة موضّحة صراحة لـ`USERS }o--o{ ROLES` و`ROLES }o--o{ PERMISSIONS` (الأسماء الفعلية `user_roles`/`role_permissions` موجودة في `postgresql-design.md` لكن غير مربوطة بصريًا في مخطط ER كجداول Many-to-Many منفصلة قابلة للفحص).
- لا يوجد تمثيل لـ`AUTHORIZATION_CHANGE_REQUESTS` (يترتب مباشرة على غيابه من نموذج البيانات، القسم 6).

## 8. مراجعة REST API

- البنية العامة (`/api/v1`, JWT + Refresh, DTO validation, envelopes موحّدة) معقولة كمبدأ.
- **لا ذكر لـ Idempotency Keys** رغم كونها جزءًا أساسيًا وموجودًا فعليًا من عمليات الميزانية/الدفع/المعاملات الحالية (`finance.routes.ts`، `requests.routes.ts`) — أي تصميم REST بديل بدون آلية مكافئة يُعيد فتح خطر التكرار المالي المزدوج.
- **لا ذكر لنقاط نهاية الموافقة على الصلاحيات الحساسة** (`/authorization-requests/:id/approve|reject` الحالية فعليًا في `admin.routes.ts`).
- **لا ذكر لنقاط نهاية فعلية موجودة حاليًا** مثل `/check-national-id`, `/send-board-notice-email`, `/send-welcome-email`, `/email-templates` — هذه عمليات حقيقية يجب أن يكون لها مقابل صريح في تصميم API الجديد، لا أن تُترك ضمنية داخل "CRUD /users" العامة.
- Pagination/Filtering/Rate Limiting مذكورة كمبدأ عام لكن دون تمييز أن معدلات التقييد الفعلية الحالية **متفاوتة عمدًا حسب الحساسية** (OCR ≠ AI-Analyze ≠ Password Reset) — يجب أن يُحافظ التصميم الجديد على نفس الفروقات لا معدلًا موحّدًا.
- عدد ملفات المسارات الفعلي الحالي هو **6 ملفات فقط** (`admin`, `ai`, `auth`, `finance`, `requests`, `index`) وليس تجميعًا مسطّحًا بعدد كبير من "الموديولات" كما توحي بعض التقارير السابقة لنفس المشروع؛ هذا لا يُعد خطأً في `api-design.md` نفسه، لكنه يعني أن هجرة "موديول بموديول" المذكورة في `migration-plan.md` تحتاج خريطة أدق للمسارات الفرعية داخل كل ملف (خصوصًا `finance.routes.ts` و`admin.routes.ts` اللذين يحتويان مجالات وظيفية متعددة).

## 9. مراجعة خطة Migration

`migration-plan.md` (1,064 bytes، 7 مراحل بسطر واحد لكل مرحلة تقريبًا) **رقيق جدًا لتقييمه بالعمق الذي يطلبه هذا النوع من المراجعة**. الترتيب العام منطقي (Foundation → Read Shadowing → API Strangler → Realtime → Cutover → Decommission)، ولا يوجد تناقض صريح في الترتيب. لكن:

- لا تفصيل لكيفية معالجة تعدد معرّفات المؤسسات القديمة أثناء "Read Shadowing"/"Cutover" (القسم 6) — خطوة ناقصة فعليًا وليست مجرد نقص تفصيل، لأنها قد تُنتج فروقات عد (`counts/hashes`) كاذبة أثناء المطابقة المذكورة في المرحلة 3.
- "API Strangler" يذكر ترتيب النطاقات (auth/users → beneficiaries/requests → budgets/finance → governance/documents → AI/email) لكن Governance مذكورة بعد Budgets/Finance رغم أن نظام الموافقة على الصلاحيات الحساسة (`authorization_change_requests`) يتحكم أصلًا في من يملك حق العمل على المالية — **ترتيب معكوس منطقيًا**: يجب نقل الحوكمة/الصلاحيات قبل أو مع المالية، لا بعدها.
- لا خطوة صريحة لتدوير/إبطال الأسرار المتتبَّعة في Git (`.env*`, `firebase-credentials.json`, `.secrets/firebase-service-account.json`) رغم أن `risk-register.md` نفسه يذكرها كخطر (R4) — يجب أن تكون خطوة صريحة ومبكرة في خطة الهجرة، وليست إشارة عابرة في سجل المخاطر فقط.
- "Cutover" يذكر "final reconciliation" لكن دون تحديد آلية أو حد مقبول للفروقات (Tolerance) قبل اعتبار المطابقة ناجحة — نقطة قد تؤدي لفقد بيانات إذا اعتُمد Cutover دون معيار قبول واضح.

## 10. مراجعة خارطة الطريق

`implementation-roadmap.md` (530 bytes، فقرة واحدة) صريح وصحيح في نقطة جوهرية: **"لا تنفيذ مُصرَّح به في A2"** ويحصر الخطوة التالية في نموذج أولي للقراءة فقط (Read-only Prisma prototype) خلف Feature Flags — هذا مبدأ سليم ومتوافق مع طلب عدم البدء بالتنفيذ. الترتيب العام (ADRs → نموذج أولي → عقود API → شريحة عمودية واحدة → توسّع تدريجي → مراجعة أمنية → مرحلة تنفيذ منفصلة) منطقي. لكن هذا الملف رقيق جدًا ليُقيَّم مقابل معايير "هل يمكن تنفيذها دون توقف النظام" و"هل يمكن الرجوع للخلف عند الفشل" بتفصيل كافٍ — لا يوجد فيه أي ذكر صريح لآلية Rollback أو لمعيار قبول لكل خطوة.

## 11. مراجعة Risk Register

المخاطر العشرة المذكورة (R1–R10) حقيقية ومصنّفة بشكل معقول عمومًا. ملاحظات:

- **R4 (أسرار متتبَّعة في Git) مصنَّفة P1 — يجب رفعها إلى P0.** تحقّق مستقل سابق لهذا المشروع (مراجعة Phase 0) أكّد أن `.env`, `.env.local`, `.env.production`, `.env.testsprite`, `.secrets/firebase-service-account.json`, `firebase-credentials.json` **متتبَّعة الآن فعليًا في Git، وليست فقط "تاريخية"**، ولا يوجد أي إعداد `.gitignore` يستثنيها — أي شخص بحق قراءة المستودع (بما في ذلك أي أداة/وكيل يُمنح صلاحية الوصول لتنفيذ مرحلة إعادة البناء القادمة) يمكنه رؤية هذه الأسرار الآن. هذا خطر تشغيلي قائم وليس تاريخيًا، ويجب معالجته **قبل** منح أي طرف تنفيذي إضافي (بما فيه Codex نفسه لمرحلة البناء القادمة) وصولًا كاملًا للمستودع.
- **مخاطر غير مسجَّلة يجب إضافتها**:
  - **R11 (مقترح)**: غياب تغطية Electron/Tauri من نطاق الهجرة — خطر توقف أو عدم تحديث تطبيقي سطح المكتب دون أن يُلاحَظ ذلك أثناء التنفيذ. الأولوية المقترحة: P1.
  - **R12 (مقترح)**: فقدان نموذج الصلاحيات المخصّصة لكل مستخدم (Per-user permission overrides) عند التحول لمخطط Roles↔Permissions العام المُقترح، ما لم يُصمَّم جدول Override صريح. الأولوية المقترحة: P0 (لأنه يمس نفس فئة الثغرة الأمنية المُصلحة سابقًا في هذا المشروع).
  - **R13 (مقترح)**: كسر الوصول للمستخدمين/السجلات ذات معرّفات المؤسسات القديمة (Legacy Org Aliasing) عند تبسيط `organization_id` إلى FK مباشر بدون طبقة Alias. الأولوية المقترحة: P1.

## 12. أهم نقطة: هل المشروع جاهز فعلًا لبدء التنفيذ؟

**لا. مرحلة Discovery لا تزال ناقصة في جوانب حرجة**، تحديدًا: نظام الحوكمة/الموافقة الثنائية على الصلاحيات الحساسة، نظام Idempotency المالي، تعدد معرّفات المؤسسات القديمة، ونموذج الصلاحيات المخصّصة لكل مستخدم — وكلها أنظمة **موجودة ومُشغّلة فعليًا الآن**، وليست ميزات مستقبلية. أي بدء لمرحلة "Foundation" (إنشاء Prisma Schema فعلي) استنادًا إلى `postgresql-design.md`/`er-diagram.md` بصيغتهما الحالية سيبني على نموذج بيانات ناقص عمدًا من زاوية الأمان والنزاهة المالية. إضافة لذلك، حجم التوثيق نفسه (٪15 كيلوبايت لكل هذا النطاق) غير كافٍ لتبرير الثقة الكاملة المطلوبة قبل قرار بهذا الحجم (إزالة Firebase كليًا من نظام تشغيلي حقيقي).

## 13. تصحيحات إلزامية قبل السماح ببدء إعادة البناء

1. توسيع `firebase-dependency-report.md` ليشمل صراحة: `collectionGroup`, `runTransaction`, `writeBatch`, وتفصيل حقيقي لـCustom Claims مع ذكر تاريخ ثغرة ازدواجية مصدر الصلاحيات المُصلحة سابقًا في هذا المشروع، وذكر صريح لغياب Emulator بدل الصمت.
2. إضافة `authorization_change_requests`, `governance_audit_logs`, `financial_idempotency`, `workflow_idempotency`, `cost_centers`, `eligibilityCriteria`, `counters` إلى نموذج البيانات، `postgresql-design.md`، وER Diagram، مع تصميم صريح لآلية Idempotency Key (قيد Unique) على الجداول المالية.
3. حسم نموذج الصلاحيات: إما تصميم جدول `user_permission_overrides` صريح يحافظ على قدرة منح صلاحية إضافية لمستخدم واحد فوق دوره الافتراضي، أو توثيق قرار صريح ومعتمد بإلغاء هذه القدرة مع تحليل الأثر.
4. حسم معالجة معرّفات المؤسسات القديمة (Legacy Org Aliasing): إما توحيدها أثناء الهجرة (تحديث كل سجل لمعرّف كنسي واحد) أو تصميم جدول Alias صريح في PostgreSQL، مع ذكر القرار في `migration-plan.md`.
5. إضافة Electron وTauri إلى `project-inventory.md` وتحديد صراحة في `migration-plan.md` كيف/متى تنتقل هاتان القناتان لاستهلاك الـ REST API الجديد.
6. إضافة نقاط نهاية Idempotency-aware والموافقة على الصلاحيات الحساسة (`/authorization-requests/*`) والنقاط الفعلية الأخرى المفقودة (`/check-national-id`, `/send-*-email`, `/email-templates`) إلى `api-design.md` صراحة.
7. حل التناقض بين `postgresql-design.md` وEr Diagram بخصوص `refresh_tokens` (إضافته للمخطط أو إزالته من القائمة، بما يتفق مع القرار الفعلي).
8. رفع تصنيف R4 (أسرار Git) إلى P0 في `risk-register.md`، وإضافة خطوة صريحة ومبكرة لتدوير/إبطال هذه الأسرار في `migration-plan.md` قبل منح أي وصول تنفيذي إضافي للمستودع.
9. إعادة ترتيب "API Strangler" في `migration-plan.md` بحيث تُنقل الحوكمة/الصلاحيات قبل أو مع المالية، وليس بعدها.
10. توسيع `migration-plan.md` بمعيار قبول صريح (Tolerance) لخطوة "Final Reconciliation" في Cutover، وخطوة واضحة لمعالجة فروقات العدّ الناتجة عن معرّفات المؤسسات القديمة أثناء Read Shadowing.
11. توسيع `implementation-roadmap.md` ليشمل آلية Rollback صريحة ومعيار قبول لكل خطوة تنفيذية.
12. إضافة المخاطر R11 وR12 وR13 المقترحة أعلاه إلى `risk-register.md` بأولوياتها المذكورة.
13. الاستشهاد الصريح بـ`docs/hostinger-migration-plan.md` الموجود أصلًا في المستودع والبناء على تحليله الرقمي (44/15/6 ملفًا) بدل تجاهله.

## 14. القرار النهائي

`DISCOVERY REVIEW: APPROVED WITH REQUIRED CORRECTIONS`

الاتجاه المعماري العام والنهج التدريجي سليمان ويصلحان أساسًا للبناء عليه، لكن لا يجوز الانتقال لمرحلة "Foundation" (إنشاء Prisma Schema الفعلي أو أي كود تنفيذي) قبل إتمام التصحيحات الثلاثة عشر أعلاه، وتحديدًا البنود 2 و3 و4 و8 (الأنظمة الأمنية/المالية الحرجة الغائبة) التي تُعد الأخطر أثرًا. لا تبدأ أي مرحلة تنفيذية بعد هذا التقرير.
