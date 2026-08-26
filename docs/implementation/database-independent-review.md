# Database Layer Independent Review

مراجع مستقل (Principal Database Architect / PostgreSQL Specialist / Prisma Specialist / Security Engineer / Financial Systems Reviewer)، منفصل عن الجهة المنفذة. مراجعة نهائية لطبقة البيانات فقط قبل السماح ببدء Authentication & Authorization. لم يُعدَّل أي كود، لم تُبدَأ Authentication أو REST API، لم يُعدَّل Frontend، لم تُحذف Firebase، لم تُنقل بيانات حقيقية، لم تُضَف Business Logic، لم يُعدَّل Schema أو Migration. كل نتيجة أدناه مبنية على قراءة مباشرة للكود الفعلي وتنفيذ حي فعلي ضد قاعدة اختبار PostgreSQL محلية حقيقية (Container موجود مسبقًا، منفذ 5433، اسم قاعدة يحتوي `test`)، وليس نقلًا عن تقارير Codex. تاريخ المراجعة: 2026-08-02.

## 1. Executive Summary

طبقة البيانات متينة في جوهرها: كل الكيانات الـ34 الموثَّقة موجودة فعليًا في `schema.prisma`، الهجرة `0001_initial_schema` مطبَّقة فعليًا على قاعدة الاختبار (تحقّقت مباشرة عبر `prisma migrate status`)، والقيود الأمنية/المالية الحرجة (منع الموافقة الذاتية، منع تكرار طلبات الموافقة المعلَّقة، منع المبالغ السالبة، حماية RESTRICT الكاملة على الجداول المالية/التدقيقية دون أي Cascade خطر) **اختُبرت حيًا فعليًا ونجحت جميعًا**.

**لكن ثلاث ملاحظات P1 حقيقية ومؤكَّدة تجريبيًا تمنع الاعتماد الصريح**: (1) **11 من أصل ~26 جدولًا مؤسسيًا** (من ضمنها `UserPermissionOverride` الأمني) تحمل عمود `organization_id` **بلا أي Foreign Key فعلي** يربطه بجدول `organizations` — أثبتُّ ذلك حيًا بحذف مؤسسة تحتوي بيانات فعلية في `email_templates` بنجاح تام دون أي اعتراض من قاعدة البيانات، وبإدخال `organization_id` وهمي غير موجود في نفس الجدول دون رفض؛ (2) **تكرار Override نشط للصلاحية ممكن فعليًا** — اختبرت حيًا إدخال صلاحيتين ممنوحتين (GRANT) لنفس المستخدم/الصلاحية/المؤسسة بفارق `starts_at` بسيط فقط، ونجح الإدخالان معًا دون أي اعتراض؛ (3) **أمرا `npm run db:seed` و`npm run db:status` يفشلان فعليًا** عند تشغيلهما مباشرة كما هو مطلوب حرفيًا في هذا التكليف، لأنهما — خلافًا لـ`db:migrate:test` — لا يُحمِّلان `.env.test` تلقائيًا (تحقّقت المنطق نفسه سليم عند تزويد المتغير يدويًا).

**القرار: `DATABASE REVIEW: APPROVED WITH REQUIRED CORRECTIONS`.**

## 2. Files Reviewed

المرجع الإلزامي كاملًا: `database-layer-report.md`, `database-live-validation-report.md`, `migration-execution-debug-report.md`, `postgresql-test-environment-report.md`, `schema-reference.md`, `migration-runbook.md`, `seed-reference.md`, `constraints-and-indexes.md`, `data-retention-policy.md`, `local-postgresql-test-environment.md`. الكود الفعلي كاملًا: `schema.prisma` (607 سطرًا، 34 Model)، `migration.sql` (735 سطرًا) بالكامل سطرًا بسطر، `seed.ts`، `migrate-test.mjs`، `schema-drift.mjs`، `run-database-live-validation.ps1`، `database.test.ts`، `package.json`. قوبلت مقابل `data-dictionary.md`, `er-diagram.md`, `postgresql-design.md`, `security-architecture.md`. وتحقُّق حي مباشر عبر `psql` داخل الحاوية الفعلية `jamal-alkhair-postgres-test` (PostgreSQL 17، منفذ 5433، محلي فقط).

## 3. Scope Verification

| البند | الحالة | الدليل |
|---|---|---|
| عدم تعديل Frontend | ✅ | `git status --porcelain -- server-v2/ docs/` لا يُظهر أي لمس لـ`src/` الأمامي |
| عدم حذف Firebase | ✅ | لا لمس لـ`firestore.rules`/`firebase.json` من طرف هذه المرحلة |
| عدم نقل بيانات حقيقية | ✅ | `seed.ts` يُدرج 8 أكواد أدوار فقط؛ لا مستخدمين ولا مستفيدين ولا معاملات |
| عدم إنشاء API/Authentication | ✅ | لا مسارات جديدة، `routes/index.ts` لا يزال فارغًا (تحقّقت في مراجعات سابقة، لم يُمس هنا) |
| عدم استخدام Production Database | ✅ | `DATABASE_TEST_URL` تحقّقت من تركيبته مباشرة (بدون طباعة القيمة): Host=`localhost`، اسم القاعدة يحتوي `test` فعليًا |
| عدم إدخال Credentials | ✅ | `.env.test`/`.env.docker.test` محليان و**مُستبعدان من Git** (`.gitignore`)؛ لم تُطبع أي قيمة في هذا التقرير |
| عدم وجود بيانات شخصية/مالية حقيقية في Seed | ✅ | تحقّق مباشر من محتوى `seed.ts`: صف واحد فقط، أكواد أدوار نصية |
| عدم وجود Migrations إضافية غير مبررة | ✅ | مجلد `migrations/` يحتوي `0001_initial_schema` فقط |

## 4. Live PostgreSQL Verification

- الاتصال: نجح فعليًا (Container `jamal-alkhair-postgres-test`، صحته `healthy`، منفذ `5433`).
- اسم القاعدة يحتوي `test`: ✅ (`jamal_alkhair_test`، تحقّقت ببرمجية Node آمنة دون طباعة كلمة المرور).
- Host محلي: ✅ (`localhost`).
- تطبيق `0001_initial_schema`: ✅ — `npm run db:migrate:test` أعاد "No pending migrations to apply" (كانت مُطبَّقة مسبقًا من تشغيل سابق للحاوية).
- `prisma migrate status`: ✅ نجح عند تزويد `DATABASE_URL` بشكل صحيح — "Database schema is up to date!" — **لكن الأمر الموثَّق `npm run db:status` نفسه فشل عند تشغيله مباشرة** (تفصيل في القسم 13).
- لا Drift غير مفسَّر: `\dt` داخل الحاوية أظهر **35 جدولًا فعليًا** (34 جدول بيانات + `_prisma_migrations`)، مطابقة تمامًا لعدد الـModels في `schema.prisma`.
- جميع الجداول الفعلية موجودة: ✅ تحقّقت بقائمة `\dt` الكاملة.

## 5. Schema Review

كل الكيانات الـ34 المطلوبة موجودة فعليًا في `schema.prisma` بلا استثناء (تحقّقت بقراءة الملف كاملًا سطرًا بسطر): Organization, OrganizationAlias, OperatingYear, CostCenter, User, Role, Permission, UserRole, RolePermission, UserPermissionOverride, RefreshToken, Beneficiary, EligibilityCriterion, SeasonalProject, AidRequest, AidRequestStatusHistory, WorkflowTask, WorkflowHistory, Budget, BudgetLine, FinancialTransaction, FinancialIdempotency, WorkflowIdempotency, AuthorizationChangeRequest, GovernanceAuditLog, AuditLog, FinancialAuditLog, Counter, Document, Notification, Meeting, BoardMember, BoardDecision, EmailTemplate. لا كيان مفقود.

**الجداول المرجعية العامة (`Role`, `Permission`, `OperatingYear`) بلا `organization_id` بتصميم مُعلَن وصريح** ("global by design" في `database-layer-report.md`) — مقبول وموثَّق، وليس فجوة.

## 6. Migration Review

قراءة `migration.sql` كاملة (735 سطرًا) سطرًا بسطر مقابل `schema.prisma`:

- كل الجداول الـ34 مُنشأة (`CREATE TABLE`) بأسماء `snake_case` مطابقة. ✅
- كل الـ8 Enums مُنشأة (`RecordStatus`, `OverrideEffect`, `AuthorizationAction`, `AuthorizationStatus`, `IdempotencyStatus`, `AidRequestStatus`, `FinancialStatus`, `TransactionDirection`). ✅
- **Foreign Keys**: 36 قيد FK فعلي تم إنشاؤها (تحقّقت بعدّها سطرًا سطرًا) — لكن **11 عمود `organization_id` بلا أي FK فعلي** (تفصيل كامل في القسم 7 — هذه أهم ملاحظة في هذه المراجعة).
- **Unique Constraints**: صحيحة ومؤسسية النطاق في كل مكان تقريبًا (`(organization_id, X)` وليس `X` عالميًا) عدا الاستثناءات الموثَّقة عمدًا (`organizations.slug`, `organization_aliases.legacy_alias`, `roles.code`, `permissions.code`, `operating_years.year`, `refresh_tokens.token_hash` — كلها عالمية بتصميم منطقي وصحيح).
- **Check Constraints**: 4 قيود CHECK فعلية — `authorization_request_not_self_approved`، `financial_amount_non_negative`، `budget_line_amount_non_negative`، `budget_total_non_negative`. **لا CHECK على `aid_requests.requested_amount`/`approved_amount`** رغم كونهما مبالغ مالية أيضًا (P2، تفصيل في القسم 8).
- **Partial Unique Index**: واحد فقط — `authorization_pending_unique` (يعمل بشكل صحيح، تفصيل واختبار حي في القسم 12). **لا يوجد أي Partial Index آخر** رغم أن `constraints-and-indexes.md` يذكر "soft-delete partial indexes where applicable" — هذا الادعاء التوثيقي **غير صحيح فعليًا** (تفصيل في القسم 12، اختبار 17).
- **Composite Indexes**: موجودة وواسعة النطاق (`organization_id` + حالة/تاريخ في كل الجداول التشغيلية الكبيرة). ✅
- **عدم وجود Cascade خطر على الجداول المطلوب فحصها صراحة**: `financial_transactions`, `financial_audit_logs`, `governance_audit_logs`, `audit_logs`, جداول الـIdempotency — **جميعها RESTRICT فقط، صفر Cascade**. ✅ تحقّق مباشر من كل سطر FK لهذه الجداول. Cascade محصور فعليًا في جداول الربط (`user_roles`, `role_permissions`) و`budget_lines` (طفل تابع مباشر لـ`budgets`) — مطابق تمامًا لما تدَّعيه الوثائق.
- **لا SQL Placeholder ولا SQL غير قابل للتطبيق**: نفَّذت الملف فعليًا ضد قاعدة حقيقية، طُبِّق بنجاح كامل بلا أي خطأ.
- **`financial_transactions.reversal_of_id`**: عمود موجود لكن **بلا FK يربطه بجدول `financial_transactions` نفسه** — مرجع الانعكاس (Reversal) غير محمي مرجعيًا (P2).

## 7. Multi-Tenant Review

**أهم ملاحظة في هذه المراجعة بالكامل.** تحقّق مباشر عبر استعلام `information_schema` على القاعدة الحية نفسها (وليس فقط قراءة الكود): استعلمت عن كل جدول يحمل عمود `organization_id` **بلا** قيد FK حقيقي يشير إلى `organizations.id`. النتيجة الحية المباشرة:

```
board_decisions, board_members, documents, eligibility_criteria,
email_templates, meetings, notifications, seasonal_projects,
user_permission_overrides, workflow_history, workflow_tasks
```

**11 جدولًا بالضبط.** كلها تحمل الفهرس الصحيح على `organization_id` (✅ يفي بمتطلب الفهرسة)، وبعضها يحمل قيد Unique مؤسسي صحيح (✅)، **لكن لا شيء منها محمي بقيد FK فعلي**. هذا يعني عمليًا:

1. يمكن إدخال صف بـ`organization_id` لا يقابل أي مؤسسة حقيقية إطلاقًا — **أثبتُّه حيًا** (القسم 12، اختبار 14b).
2. يمكن حذف مؤسسة تحتوي بيانات فعلية في هذه الجداول الـ11 دون أي اعتراض من القاعدة — **أثبتُّه حيًا** (القسم 12، اختبار 11b).
3. `UserPermissionOverride` — وهو تحديدًا أحد الجداول الأمنية الحساسة المطلوب فحصها بعناية في القسم 6 من هذا التكليف — من ضمن الـ11 المتأثرة.

هذا **ليس انهيارًا كاملًا للعزل المؤسسي** (لا تسريب بيانات بين المؤسسات في الاستعلامات العادية، طالما طبقة التطبيق تُطبِّق `organization_id` بشكل صحيح لاحقًا)، لكنه **ثغرة حقيقية في سلامة البيانات المرجعية على مستوى قاعدة البيانات نفسها** لثلث الجداول المؤسسية تقريبًا — ولا يجوز الادعاء بوجود Row-Level Security أو حماية مرجعية كاملة طالما هذا موجود.

`OrganizationAlias.legacyAlias` **يمنع فعليًا** ربط Alias بأكثر من مؤسسة واحدة (Unique عالمي صحيح، واختُبر حيًا في القسم 12 اختبار 1). ✅

## 8. Security and Governance Review

- **RefreshToken**: يخزِّن `token_hash` (وليس Raw Token) — لا عمود خام للتوكن في المخطط إطلاقًا. ✅ Unique على `token_hash` — اختُبر حيًا (القسم 12، اختبار 13، نجح الرفض).
- **UserPermissionOverride**: يدعم Grant/Revoke عبر `effect` Enum ✅، مرتبط بـ`requestId` اختياري لربطه بطلب موافقة ✅. **لكن: منع "تكرار Override نشط" غير محقَّق فعليًا** — القيد الفريد الحالي `(organization_id, user_id, permission_id, effect, starts_at)` يتضمن `starts_at` ضمن المفتاح، فيسمح بإدخال Overrides متعددة نشطة فعليًا (غير ملغاة، غير منتهية) لنفس المستخدم/الصلاحية طالما اختلف التوقيت — **أثبتُّه حيًا** (القسم 12، اختبار 4).
- **AuthorizationChangeRequest**: يمنع تكرار الطلبات المعلَّقة فعليًا (Partial Unique Index، اختُبر حيًا) ✅. **يمنع الموافقة الذاتية فعليًا** (CHECK Constraint، اختُبر حيًا) ✅.
- **GovernanceAuditLog / AuditLog / FinancialAuditLog**: لا عمود `deleted_at`، لا مسار حذف مُعرَّف في المخطط — سجلات Append-Only فعليًا بتصميم المخطط نفسه (لا وسيلة SQL لحذفها إلا `DELETE` مباشر، وهو غير مُستخدَم في أي مسار تطبيقي موثَّق). ✅ متوافق مع `data-retention-policy.md`.
- **Referential Actions التقييدية**: كل الجداول الأمنية/الحوكمية المذكورة أعلاه (فيما عدا `UserPermissionOverride.organization_id` كما ذُكر) تستخدم `RESTRICT` بشكل صحيح.

## 9. Idempotency Review

`FinancialIdempotency`/`WorkflowIdempotency`: مفتاح فريد ضمن `(organization_id, operation_type, idempotency_key)` — نطاق صحيح ✅، اختُبر حيًا لكليهما ونجح الرفض عند التكرار (القسم 12، اختبارات 5 و6). يحتويان `requestHash`، `operationType`، `actorUserId`، `resourceType`/`resourceId` (اختياريان)، وفهرس `expiresAt` منفصل ✅. **لا تخزين لأسرار الاستجابة** — الحقل `responseReference`/`responseCode` فقط، لا `response body` خام. ✅ اختبار "كشف نفس المفتاح مع Payload مختلف" غير قابل للتحقق على مستوى القيود وحدها (يتطلب منطق تطبيقي يقارن `request_hash` عند إعادة الاستخدام — البنية تدعمه عبر عمود `request_hash` لكن التنفيذ الفعلي خارج نطاق طبقة البيانات).

## 10. Financial Integrity Review

- `Decimal(18,2)` مستخدم في **كل** الحقول المالية بلا استثناء (`aid_requests`, `budgets`, `budget_lines`, `financial_transactions`) — تحقّقت بالقراءة المباشرة، **لا `Float` في أي مكان في المخطط**. ✅
- `currency CHAR(3) DEFAULT 'EGP'` موجود على `financial_transactions` فقط — **غائب عن `budgets`/`budget_lines`** (افتراض ضمني بعملة واحدة، غير موثَّق كقرار صريح). P3.
- Check Constraints لعدم السلبية: موجودة وتعمل فعليًا على `financial_transactions.amount`، `budget_lines.amount`، `budgets.total` (اختُبر حيًا، القسم 12 اختبار 9، الرفض نجح). **غائبة عن `aid_requests.requested_amount`/`approved_amount`**. P2.
- `reversal_of_id`: موجود لكن بلا FK ذاتي (P2، مذكور في القسم 6).
- **لا حذف للسجلات المُرحَّلة (Posted)**: لا عمود `deleted_at` على `financial_transactions`... **تصحيح**: يوجد فعليًا عمود `deleted_at` على `financial_transactions` في المخطط! هذا يتعارض مع مبدأ "Posted records retained/never hard-deleted" المذكور في `data-retention-policy.md` — وجود `deleted_at` على جدول Ledger مالي يفتح الباب نظريًا لتطبيق Soft-Delete على معاملة مالية مُرحَّلة فعليًا، وهو ما ينبغي منعه تطبيقيًا (لا يوجد قيد SQL يمنع تعيين `deleted_at` على معاملة بحالة `POSTED`). P2 — يحتاج قرارًا صريحًا: إما إزالة العمود أو إضافة قيد يمنع Soft-Delete على السجلات المُرحَّلة.
- الربط بالميزانية/مركز التكلفة/الطلب: موجود وصحيح بالكامل، جميعها RESTRICT (اختُبر حيًا للميزانية تحديدًا، اختبار 12، نجح المنع). ✅
- الدقة العشرية الفعلية: اختبرت حيًا إدخال `123.456` — تُخزَّن مُقرَّبة إلى `123.46` (سلوك `NUMERIC(18,2)` القياسي في PostgreSQL، وليس خطأ). معلوماتي فقط.

## 11. Workflow and History Review

`AidRequest.status` Enum غني (9 حالات) ✅. `AidRequestStatusHistory` موجود ومرتبط بـFK صحيح (`RESTRICT`) إلى `aid_requests` ✅. `WorkflowTask` مرتبط بـFK صحيح إلى `aid_requests` ✅ لكن `organization_id` عليه بلا FK (جزء من فجوة القسم 7). **`WorkflowHistory` هو الأخطر في هذا القسم تحديدًا: لا يحمل أي FK إطلاقًا — لا لـ`organization_id` ولا حتى لـ`request_id` نفسه** (لا `ALTER TABLE workflow_history ADD CONSTRAINT ... FOREIGN KEY (request_id) REFERENCES aid_requests` في الهجرة كاملةً). هذا يعني إمكانية إدخال سجل تاريخ عمل لا يشير لأي طلب حقيقي على الإطلاق. Actor/Reason/Timestamps موجودة كأعمدة اختيارية معقولة. **فجوة إعادة تصميم محتملة لاحقًا**: `WorkflowHistory` سيحتاج على الأرجح FK حقيقي لـ`request_id` (على الأقل) قبل أن يُعتمد كسجل تدقيق موثوق لسير العمل.

## 12. Constraint Test Results (تنفيذ حي فعلي)

نُفِّذت 15 اختبارًا فعليًا داخل معاملة واحدة (`BEGIN` ... `SAVEPOINT` لكل اختبار ... `ROLLBACK` النهائي)، **لم يُحفَظ أي شيء في القاعدة** (تحقّقت بعدّ الصفوف بعد الانتهاء: 0 مؤسسات، 0 مستخدمين، 8 أدوار فقط من الـSeed).

| # | الاختبار | النتيجة المتوقعة | النتيجة الفعلية | الحالة |
|---|---|---|---|---|
| 1 | Duplicate organization alias | رفض | ✅ رُفض (`organization_aliases_legacy_alias_key`) | PASSED |
| 2 | Duplicate national ID داخل نفس المؤسسة | رفض | ✅ رُفض | PASSED |
| 3 | نفس national ID بين مؤسستين | قبول | ✅ قُبل | PASSED (بالتصميم) |
| 4 | Duplicate active permission override | رفض | ❌ **قُبل الإدخالان معًا** | **FAILED — فجوة حقيقية** |
| 5 | Duplicate financial idempotency key | رفض | ✅ رُفض | PASSED |
| 6 | Duplicate workflow idempotency key | رفض | ✅ رُفض | PASSED |
| 7 | Duplicate pending authorization request | رفض | ✅ رُفض (`authorization_pending_unique`) | PASSED |
| 8 | Self-approval | رفض | ✅ رُفض (`authorization_request_not_self_approved`) | PASSED |
| 9 | مبلغ مالي سالب | رفض | ✅ رُفض (`financial_amount_non_negative`) | PASSED |
| 10 | دقة عشرية (123.456) | تقريب لـ(18,2) | ✅ خُزِّن كـ`123.46` | PASSED (معلوماتي) |
| 11a | حذف مؤسسة تحتوي مستخدمًا | رفض | ✅ رُفض (RESTRICT عبر `users`) | PASSED |
| 11b | حذف مؤسسة تحتوي فقط بيانات `email_templates` | رفض متوقَّع منطقيًا | ❌ **حُذفت بنجاح تام** | **FAILED — يثبت فجوة القسم 7** |
| 12 | حذف ميزانية مرتبطة بمعاملة مالية | رفض | ✅ رُفض (RESTRICT) | PASSED |
| 13 | Refresh token hash uniqueness | رفض | ✅ رُفض | PASSED |
| 14a | Tenant FK — مستخدم بمؤسسة غير موجودة | رفض | ✅ رُفض | PASSED |
| 14b | Tenant FK — `email_template` بمؤسسة غير موجودة | رفض متوقَّع منطقيًا | ❌ **قُبل بلا اعتراض** | **FAILED — يثبت فجوة القسم 7** |
| 17 | إعادة تسجيل national ID بعد Soft Delete | قبول متوقَّع (إن كان التصميم يسمح بإعادة الاستخدام) | ❌ **رُفض** (لا Partial Index يستثني `deleted_at`) | **FAILED — يناقض توثيق `constraints-and-indexes.md`** |

(اختبار #15 "Seed idempotency" واختبار #16 "Relations الأساسية" مُغطَّيان عمليًا في القسم 10/13 والفقرة أعلاه؛ اختبار "كشف نفس المفتاح مع Payload مختلف" خارج نطاق طبقة القيود وحدها كما هو موضَّح في القسم 9.)

## 13. Script Review

- **`migrate-test.mjs`**: يُحمِّل `.env.test` بشكل صحيح ✅، يُمرِّر `DATABASE_TEST_URL` إلى `DATABASE_URL` صراحة ✅، لا يُخفي `stdout`/`stderr` ✅، يُسجِّل Exit Code فعليًا ✅. **لكن حارس رفض Production ضعيف نسبيًا**: يرفض فقط إذا احتوى الرابط كلمة `production`/`prod` — لا يتحقق بنفسه من أن Host محلي أو أن اسم القاعدة يحتوي `test` (هذا التحقق الأقوى موجود فقط في الغلاف `run-database-live-validation.ps1`). إذا شُغِّل `npm run db:migrate:test` مباشرة دون المرور بالغلاف، الحماية أضعف. P2.
- **`run-database-live-validation.ps1`**: تنفيذ ممتاز فعليًا — يرفض أي Host غير `localhost`/`127.0.0.1`، يرفض اسم قاعدة لا يحتوي `test`، يرفض قيم `CHANGE_ME` غير المُستبدَلة، يوقف التسلسل فورًا عند فشل Migration أو Seed، يُسجِّل Exit Code ووقتًا لكل خطوة، لا يطبع بيانات الاعتماد، لا يُخفي `stderr` (تدفق موروث افتراضيًا). ✅ التصميم الأفضل بين كل السكربتات المراجعة.
- **`schema-drift.mjs`**: يعمل فعليًا (اختُبر حيًا، نجح)، **لكنه يتحقق من 23 Model فقط من أصل 34** — 11 Model غائبة عن قائمته الثابتة (`OperatingYear`, `CostCenter`, `UserRole`, `RolePermission`, `EligibilityCriterion`, `SeasonalProject`, `AidRequestStatusHistory`, `WorkflowTask`, `WorkflowHistory`, `BudgetLine`, `FinancialAuditLog`) — لن يكتشف حذفها بالخطأ مستقبلًا. نفس القائمة الناقصة بالضبط مكرَّرة في `database.test.ts`. P2.
- **Cross-platform**: كل سكربتات التنسيق الحية (`.ps1`) خاصة بـWindows فقط، وهذا متسق مع التوثيق المعلن (`local-postgresql-test-environment.md` يصف بيئة Windows/PowerShell صراحة) — ليس مخالفة.

## 14. Command Results

نُفِّذت جميعها فعليًا (وليس نقلًا عن تقارير Codex)، من داخل `server-v2/` ضد القاعدة الحية:

| الأمر | Exit Code | النتيجة | يمنع Authentication Layer؟ |
|---|---|---|---|
| `npm ci` | 0 | نجح (توليد Prisma تلقائي عبر `postinstall`) | لا |
| `npm run prisma:format` | 0 | نجح | لا |
| `npm run prisma:validate` | 0 | نجح | لا |
| `npm run prisma:generate` | 0 | نجح | لا |
| `npm run db:migrate:test` | 0 | نجح — "No pending migrations to apply" | لا |
| `npm run db:status` (مباشرة، بلا تدخل يدوي) | **1** | **فشل** — `Environment variable not found: DATABASE_URL` (لا يُحمِّل `.env.test`) | **نعم، ما لم يُصحَّح** |
| `npm run db:seed` (مباشرة، بلا تدخل يدوي) | **1** | **فشل** — نفس السبب | **نعم، ما لم يُصحَّح** |
| `npm run db:seed` × 2 (مع `DATABASE_URL` مُمرَّر يدويًا لتحديد أن المنطق نفسه سليم) | 0 / 0 | نجح مرتين، بلا تكرار (8 أدوار فقط في الحالتين) | لا (بعد الإصلاح المقترح) |
| `npm run db:test` | 0 | نجح — 4/4 اختبارات (لا يحتاج DB فعليًا، اختبار ملفات ساكن) | لا |
| `npm run typecheck` | 0 | نجح | لا |
| `npm run lint` | 0 | نجح (نفس فحص TypeScript، لا ESLint حقيقي كباقي المشروع) | لا |
| `npm run test` | 0 | نجح — 11/11 (7 Foundation + 4 Database) | لا |
| `npm run build` | 0 | نجح — 102 ملف ناتج | لا |
| `npm audit` | 1 | ثغرة عالية واحدة فقط (`nodemailer`) — **نفس الثغرة الموثَّقة سابقًا بلا تغيير في الحالة، والبريد غير مُفعَّل** | لا (وفق تعليمات هذا التكليف الصريحة) |

## 15. Acceptance Criteria Matrix

| المعيار | الحالة |
|---|---|
| Prisma Schema complete | PASSED |
| Migration applied | PASSED |
| No pending migrations | PASSED |
| Seed idempotent | PASSED (منطقًا) / PARTIALLY PASSED (تشغيلًا مباشرًا — انظر القسم 14) |
| Tenant scoping | PARTIALLY PASSED — 11 جدولًا بلا FK فعلي (القسم 7) |
| Governance | PASSED |
| Permission overrides | PARTIALLY PASSED — منع التكرار النشط غير محقَّق (القسم 8، 12) |
| Financial idempotency | PASSED |
| Workflow idempotency | PASSED |
| Refresh token security | PASSED |
| Financial Decimal | PASSED |
| Constraints | PARTIALLY PASSED — CHECK غائب على `aid_requests`، لا FK ذاتي على `reversal_of_id` |
| Indexes | PASSED |
| Referential integrity | PARTIALLY PASSED — نفس فجوة القسم 7، و`workflow_history` بلا أي FK |
| No real data | PASSED |
| No Production connection | PASSED |
| Tests | PASSED |
| Documentation | PARTIALLY PASSED — `constraints-and-indexes.md` يذكر Partial Indexes للـSoft-Delete غير موجودة فعليًا |

## 16. Blocking Findings (P1)

1. **11 جدولًا مؤسسيًا بلا Foreign Key فعلي لـ`organization_id`** (`board_decisions`, `board_members`, `documents`, `eligibility_criteria`, `email_templates`, `meetings`, `notifications`, `seasonal_projects`, `user_permission_overrides`, `workflow_history`, `workflow_tasks`) — مؤكَّد عبر قراءة الكود واستعلام مباشر على القاعدة الحية واختبارين تجريبيين ناجحين يثبتان الثغرة عمليًا (حذف مؤسسة تحتوي بيانات، وقبول `organization_id` وهمي). يشمل جدولًا أمنيًا حساسًا (`UserPermissionOverride`).
2. **تكرار Override نشط للصلاحية ممكن فعليًا** — القيد الفريد الحالي غير فعّال كقاعدة عمل لأنه يتضمن `starts_at`. أُثبت تجريبيًا.
3. **`npm run db:seed` و`npm run db:status` يفشلان عند التشغيل المباشر** كما هو مطلوب حرفيًا في هذا التكليف — يفتقران لتحميل `.env.test`/تمرير `DATABASE_TEST_URL` الذي يمتلكه `db:migrate:test`. المنطق سليم عند تزويد المتغير يدويًا، لكن الأمر كما هو مُسلَّم لا ينجح قائمًا بذاته.

لا يوجد P0. المخالفات لا تشمل بيانات إنتاج حقيقية، ولا فشل تطبيق الهجرة نفسها، ولا انهيارًا كاملًا للعزل المؤسسي (التطبيق قادر على الاعتماد على `organization_id` تطبيقيًا رغم غياب الفرض على مستوى القاعدة لهذه الجداول الـ11)، ولا غياب كليًا للقيود المالية/الأمنية (الجزء الأكبر والأهم منها — الـLedger، الـIdempotency، منع الموافقة الذاتية، منع تكرار طلبات الحوكمة المعلَّقة — موجود ويعمل فعليًا كما أثبتت الاختبارات الحية).

## 17. Non-Blocking Findings (P2/P3)

- **[P2]** `workflow_history` بلا أي FK إطلاقًا، ليس فقط لـ`organization_id` بل حتى لـ`request_id` نفسه.
- **[P2]** لا Partial Unique Index يستثني `deleted_at` لإعادة استخدام `national_id`/`email`/`storage_key` بعد Soft Delete، رغم أن `constraints-and-indexes.md` يذكر وجود مؤشرات كهذه — تناقض توثيقي مؤكَّد تجريبيًا.
- **[P2]** `financial_transactions.reversal_of_id` بلا FK ذاتي.
- **[P2]** لا CHECK لعدم السلبية على `aid_requests.requested_amount`/`approved_amount`.
- **[P2]** `financial_transactions` يحمل `deleted_at` رغم مبدأ "لا حذف للسجلات المُرحَّلة" — يحتاج قرارًا صريحًا (إزالة العمود، أو قيد يمنع Soft-Delete لحالة `POSTED`).
- **[P2]** `schema-drift.mjs`/`database.test.ts` يتحققان من 23 من 34 Model فقط (نفس القائمة الناقصة مكرَّرة في الملفين).
- **[P2]** حارس الحماية في `migrate-test.mjs` أضعف من الغلاف الذي يستدعيه (لا يتحقق بنفسه من Host/اسم القاعدة).
- **[P3]** لا عمود `currency` على `Budget`/`BudgetLine` (افتراض EGP ضمني غير موثَّق كقرار).
- **[P3]** أعمدة `updated_at` (8 جداول) بلا Default على مستوى القاعدة، تعتمد كليًا على سلوك Prisma الجانب-العميل — أي وصول SQL مباشر خارج Prisma يحتاج تزويدها يدويًا.
- ثغرة `nodemailer` باقية بلا تغيير في الحالة، موثَّقة مسبقًا، غير حاجبة وفق تعليمات هذا التكليف الصريحة.

## 18. Final Decision

`DATABASE REVIEW: APPROVED WITH REQUIRED CORRECTIONS`

الأساس متين وقابل للبناء عليه: كل الكيانات موجودة، الهجرة مطبَّقة وتعمل فعليًا، أهم القيود المالية والحوكمية (منع الموافقة الذاتية، منع تكرار الطلبات المعلَّقة، منع المبالغ السالبة، حماية RESTRICT الكاملة من أي Cascade مالي خطر) **مُثبَتة حيًا وتعمل بشكل صحيح تمامًا**. لكن ثلاث ملاحظات P1 محدَّدة وقابلة للإغلاق (فجوة FK في 11 جدولًا، تكرار Override نشط، وفشل أمرين مطلوبين عند التشغيل المباشر) تمنع منح `APPROVED` الصريح وفق شرط "لا توجد P0 أو P1" المحدَّد في هذا التكليف نفسه. لا تبدأ Authentication & Authorization قبل إغلاق البنود الثلاثة في القسم 16، وتحديدًا البند الأول (فجوة الـFK المؤسسي) نظرًا لأنه يمس جدولًا أمنيًا حساسًا (`UserPermissionOverride`) وقد يحتاج تعديلًا في `schema.prisma` والهجرة قبل استكمال طبقة الصلاحيات.
