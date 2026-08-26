# المراجعة المعمارية النهائية (Pre-Implementation Gate)

رئيس لجنة المراجعة المعمارية المستقلة (Independent Architecture Review Board Chair)، منفصل عن الجهة المنفذة. هذه ليست مراجعة كود ولا تنفيذ — هي البوابة التصميمية الأخيرة قبل بدء إعادة البناء. لم يُعدَّل أي كود، ولم تُحذف Firebase، ولم يبدأ Prisma/Backend/API/Dependencies. تاريخ المراجعة: 2026-08-02.

## 1. الملخص التنفيذي

أغلقت مرحلة "Architecture Consolidation" **9 من أصل 13** تصحيحًا إلزاميًا بشكل كامل ومتّسق عبر الوثائق المتعددة — وهذا تقدّم حقيقي وقابل للتحقق: الكيانات الأمنية/المالية الحرجة (`authorization_change_requests`, `governance_audit_logs`, `financial_idempotency`, `workflow_idempotency`, `user_permission_overrides`, `cost_centers`, `eligibility_criteria`, `counters`, `refresh_tokens`) أصبحت الآن ممثَّلة بشكل متطابق عبر ER Diagram وPostgreSQL Design وData Dictionary وREST API معًا، وتغطية Electron/Tauri تحسّنت بشكل ملحوظ عبر ملف مخصص جديد وقرار معماري (ADR-008) وخطوة هجرة صريحة.

**لكن 4 عناصر لم تُغلق بشكل صحيح**، اثنان منها **تعارضات تصميمية مباشرة داخل وبين الوثائق** (وليسا مجرد نقص تفصيل): (أ) `migration-plan.md` يتناقض مع نفسه حول ترتيب الحوكمة مقابل المالية، (ب) توقيت تدوير الأسرار غير متّسق بين `risk-register.md` وخطوات `migration-plan.md` الفعلية. إضافة لذلك، `implementation-roadmap.md` لم يُلمَس إطلاقًا رغم كونه أحد التصحيحات المطلوبة صراحة، ولم يُستشهد بوثيقة `docs/hostinger-migration-plan.md` الموجودة أصلًا كما طُلب.

**اكتشاف بنيوي جديد لم يكن جزءًا من المراجعة السابقة**: `data-dictionary.md` — رغم اسمه — **لا يُعدّد الأعمدة الفعلية لكل جدول**، بل يعرض فقط "أعمدة مفتاحية" مختارة (عمودان إلى أربعة أعمدة لكل جدول من عشرات الأعمدة الحقيقية المتوقعة، مثل بيانات المستفيد الكاملة). هذا لا يفي بمتطلب "يمثّل جميع الأعمدة" المطلوب صراحة في هذه المراجعة، ويعني أن التوثيق الحالي **غير كافٍ بمفرده** لبدء فريق جديد كليًا في التنفيذ دون الرجوع للكود القديم.

**القرار: `ARCHITECTURE REVIEW: APPROVED WITH REQUIRED CORRECTIONS`**.

## 2. الملفات التي روجعت

قُرئت جميع الملفات الحالية في `docs/architecture/` (17 ملفًا)، مع تركيز خاص على الملفات الجديدة/المحدَّثة: `architecture-consolidation-report.md`, `architecture-decisions.md`, `data-dictionary.md`, `security-architecture.md`, `desktop-architecture.md`, `current-architecture.md`, `firebase-dependency-report.md`, `postgresql-design.md`, `er-diagram.md`, `api-design.md`, `migration-plan.md`, `project-inventory.md`, `risk-register.md`. قوبلت مقابل: طوابع تعديل الملفات (`ls -la`)، `scripts/sync-auth-claims.ts` (Custom Claims الفعلية)، `server/middleware/auth.ts`/`permissions.ts`، ووجود/غياب استشهاد بـ`docs/hostinger-migration-plan.md` عبر بحث نصي مباشر في كل الوثائق.

**ملاحظة مهمة**: `frontend-analysis.md`, `backend-analysis.md`, `implementation-roadmap.md` تحمل طابع تعديل **مطابقًا تمامًا** لمرحلة Discovery الأصلية (لم تُلمَس في A3) — هذه حقيقة يمكن التحقق منها مباشرة عبر نظام الملفات، وليست استنتاجًا من المحتوى فقط.

## 3. التحقق من إغلاق التصحيحات (بندًا بندًا)

| # | التصحيح المطلوب | الحالة | الدليل |
|---|---|---|---|
| 1 | Firebase deps: `collectionGroup`/`runTransaction`/`writeBatch`/Custom Claims/Emulator | ✅ مُغلَق (مع ملاحظة دقة بسيطة) | `firebase-dependency-report.md` يذكر الثلاثة صراحة الآن، ويذكر "No Firebase Emulator configuration was found" صراحة. **لكن**: أسماء حقول Custom Claims المذكورة ("role, roleId, organizationId, permissions, isSuperAdmin") لا تُطابق تمامًا الكود الفعلي (`scripts/sync-auth-claims.ts` سطر 36-42): الـ Claim الفعلي هو `{role, organizationId, permissions, isSuperAdmin, status}` — **`roleId` ليس Claim فعليًا** (هو فقط حقل مصدر احتياطي عند حساب `role`)، بينما **`status` Claim فعلي مفقود من القائمة**. دقة بسيطة يجب تصحيحها. لا ذكر صريح للسياق التاريخي لثغرة ازدواجية مصدر الصلاحيات، لكن مبدأ الحل الصحيح مذكور ("server/JWT single authority") |
| 2 | إضافة `authorization_change_requests`, `governance_audit_logs`, `financial_idempotency`, `workflow_idempotency`, `cost_centers`, `eligibility_criteria`, `counters` لنموذج البيانات | ✅ مُغلَق بالكامل ومتّسق | موجودة في الثلاثة معًا: `postgresql-design.md`, `er-diagram.md`, `data-dictionary.md` — تحقّقتُ بالمقارنة المباشرة، لا نقص |
| 3 | `user_permission_overrides` | ✅ مُغلَق بالكامل ومتّسق | موجود في ER (كيان + علاقتان)، PostgreSQL (قيد unique صريح)، Data Dictionary، ADR-005، Security Architecture — التغطية الأعمق بين كل التصحيحات |
| 4 | Legacy Organization Aliasing | ✅ مُغلَق | عمود `legacy_aliases` صريح على `organizations` في Data Dictionary، مذكور في خطوة Cutover Validation، وR13 محدَّثة |
| 5 | Electron/Tauri في Inventory وMigration Plan | ✅ مُغلَق، يتجاوز المطلوب | صف مخصص في `project-inventory.md`، ملف `desktop-architecture.md` جديد بالكامل، ADR-008، خطوة هجرة مستقلة (٨)، قسم مخصص في `current-architecture.md` |
| 6 | نقاط نهاية مفقودة (`authorization-requests`, idempotency, email-templates, check-national-id) | ⚠️ مُغلَق جزئيًا | `/authorization-requests`, `/idempotency/{key}`, `/email-templates`, `/national-id/validate` مذكورة الآن. **لكن**: لا يوجد Endpoint صريح لفعل "الإرسال" الفعلي (إرسال إشعار مجلس/ترحيب) — فقط "CRUD/preview" للقوالب، بدون فعل إرسال منفصل مطابق لسلوك `/send-board-notice-email`/`/send-welcome-email` الحالي فعليًا |
| 7 | تناقض `refresh_tokens` بين PostgreSQL Design وER Diagram | ✅ مُغلَق | `REFRESH_TOKENS` أُضيف الآن لمخطط Mermaid صراحة (`USERS \|\|--o{ REFRESH_TOKENS`) |
| 8 | رفع R4 إلى P0 + خطوة تدوير أسرار **مبكرة وصريحة** | ❌ **غير مُغلَق بشكل صحيح** | R4 أصبحت P0 فعلًا (✅)، لكن التخفيف المكتوب في السجل نفسه يقول "rotate/revoke... **before Foundation**" (أي قبل المرحلة الثانية من أصل 11)، بينما `migration-plan.md` **لا يحتوي خطوة مستقلة مبكرة لتدوير الأسرار** — الإشارة الوحيدة لتدوير الأسرار موجودة داخل نص خطوة **10 (Rollback)**: "Rotate secrets before cutover" — أي في نهاية الخطة تقريبًا وبربطها بـCutover لا بالبدء. **هذا تناقض توقيت مباشر بين وثيقتين**: سجل المخاطر يطلب التدوير قبل كل شيء تقريبًا، وخطة الهجرة تضعه ضمنيًا في آخر خطوة |
| 9 | إعادة ترتيب الحوكمة قبل/مع المالية في API Strangler | ❌ **غير مُغلَق — تناقض داخلي جديد** | الخطوة 4 لم تُعدَّل: **لا تزال** تقول "…**budgets/finance**, governance/documents…" (المالية قبل الحوكمة/الوثائق). أُضيفت خطوة **7 جديدة** منفصلة تقول صراحة "migrate authorization requests, overrides, audit streams, counters, and idempotency records **before finance**". **الخطوتان 4 و7 تتناقضان مباشرة** حول ترتيب الحوكمة مقابل المالية داخل نفس الملف — هذا بالضبط نوع "التعارض التصميمي" الذي يمنع منح `APPROVED` وفق الشرط الذي حدده الطلب |
| 10 | معيار قبول (Tolerance) لـFinal Reconciliation + معالجة فروقات معرّفات المؤسسات القديمة | ✅ مُغلَق بشكل معقول | خطوة 9 "Cutover validation" تذكر "tenant aliases" و"within an agreed tolerance" صراحة؛ الرقم الفعلي للـTolerance غير محدَّد بعد، لكن هذا مقبول في مستوى وثيقة تصميم (يُحسم في مرحلة Foundation) |
| 11 | توسيع `implementation-roadmap.md` بـRollback ومعيار قبول لكل خطوة | ❌ **غير مُغلَق إطلاقًا** | طابع تعديل الملف مطابق تمامًا لنسخة Discovery الأصلية (530 byte، بدون تغيير). لم يُمس هذا الملف في مرحلة Consolidation رغم كونه بندًا مرقّمًا صريحًا في المراجعة المستقلة السابقة |
| 12 | إضافة R11/R12/R13 بأولوياتها | ✅ مُغلَق بدقة | R11 (P1)، R12 (P0)، R13 (P1) — مطابقة تمامًا للأولويات المقترحة في المراجعة السابقة |
| 13 | الاستشهاد بـ`docs/hostinger-migration-plan.md` والبناء على أرقامه (44/15/6) | ❌ **غير مُغلَق** | بحث نصي مباشر (`grep`) عبر كل ملفات `docs/architecture/` الحالية: لا استشهاد بالملف، ولا ظهور للأرقام 44/15/6 في أي مكان. لا يزال العمل التحليلي السابق الموجود فعليًا في المستودع غير مُستفاد منه |

**الحصيلة: 9 مُغلَقة بالكامل، 2 مُغلَقة جزئيًا (1، 6)، 4 غير مُغلَقة أو مُغلَقة بتناقض (8، 9، 11، 13).**

## 4. التوافق بين الوثائق (Cross-Document Consistency)

- **ER Diagram ↔ PostgreSQL Design ↔ Data Dictionary**: تحقّق مباشر بمطابقة أسماء الكيانات الثلاثة والعشرين+ جدولًا — **متطابقة الآن فعليًا**، بما فيها كل الكيانات الحرجة المضافة حديثًا. هذا تحسّن حقيقي وقابل للقياس عن الحزمة السابقة.
- **REST API ↔ نموذج البيانات**: متّسقة إلى حد كبير (كل كيان جديد له Endpoint مقابل تقريبًا)، فيما عدا فجوة "فعل الإرسال" الصريح المذكورة في البند 6 أعلاه.
- **Migration Plan ↔ نفسه (تناقض داخلي)**: ❌ الخطوة 4 والخطوة 7 تتعارضان حول ترتيب الحوكمة/المالية (تفصيل في البند 9 أعلاه). هذا ليس خلافًا بين ملفين بل داخل نفس الملف — علامة على أن التصحيح أُضيف كإلحاق (Patch) دون إعادة قراءة الخطوات الأصلية وتحديثها بما يتّسق معه.
- **Migration Plan ↔ Risk Register**: ❌ عدم اتساق في توقيت تدوير الأسرار (تفصيل في البند 8 أعلاه).
- **Security Architecture ↔ ADRs ↔ Data Dictionary**: متّسقة — `user_permission_overrides`, Dual Approval, Idempotency, Refresh Tokens مذكورة بنفس المفهوم عبر الثلاثة.
- **Desktop Architecture ↔ Migration Plan ↔ ADR-008 ↔ Risk Register (R11)**: متّسقة تمامًا وهي التغطية الأفضل عبر كل الوثائق.

## 5. جاهزية العمارة (Architecture Readiness)

الهيكل العام للنموذج (الكيانات، RBAC مع Overrides، الحوكمة، الـIdempotency) أصبح متينًا وقابلاً للبناء عليه من ناحية **الاكتمال المفاهيمي**. لكن من ناحية **العمق التنفيذي**، لا يزال غير كافٍ: انظر البند التالي مباشرة.

## 6. مراجعة Data Dictionary — اكتشاف بنيوي

طُلب صراحة التحقق من أن Data Dictionary يمثّل "جميع الجداول، وجميع الأعمدة، وجميع العلاقات، وجميع القيود". التحقّق المباشر من `data-dictionary.md`:

- **الجداول**: ممثَّلة (٢٥+ جدولًا/مجموعة جداول). ✅
- **العلاقات**: مذكورة ضمنيًا عبر أعمدة FK المذكورة. ✅ إلى حد معقول.
- **القيود (Constraints)**: مذكورة جزئيًا لكل جدول (unique، بعض الفهارس). ⚠️ جزئي.
- **الأعمدة**: ❌ **غير ممثَّلة فعليًا**. كل صف في الجدول يعرض عمودين إلى أربعة أعمدة "مفتاحية" فقط، وليس القائمة الكاملة. مثال مباشر: صف `beneficiaries` يذكر فقط `organization_id, national_id` — بينما كيان "مستفيد" في نظام تكافل اجتماعي حقيقي يحتاج حتمًا عشرات الأعمدة الأخرى (الاسم، تاريخ الميلاد، العنوان، الحالة الاجتماعية، بيانات الأسرة، حالة الأهلية، تاريخ التسجيل، الصور، إلخ) — لا شيء من هذا مذكور، لا هنا ولا في أي وثيقة أخرى بمستوى عمود-بعمود.

**الأثر**: هذا ليس نقصًا تجميليًا. "Data Dictionary" الذي لا يعدّد الأعمدة الفعلية **لا يمكن أن يكون العقد (Contract) الذي يُبنى عليه Prisma Schema فعليًا** — فريق التنفيذ سيُضطر للرجوع للكود القديم (Firestore documents الفعلية) لمعرفة الحقول الحقيقية، وهو بالضبط ما يُفترض أن تمنعه هذه المرحلة.

## 7. جاهزية الأمان (Security Readiness)

`security-architecture.md` يغطي **جميع** البنود المطلوبة نصًا واحدًا: Authentication، Authorization/RBAC، Permission Overrides، Dual Approval، Governance (ضمنيًا عبر Audit)، Audit، Financial Integrity (ضمنيًا)، Idempotency، Refresh Tokens، Secret Rotation، Rate Limiting، Desktop Security. **لا يوجد بند من القائمة المطلوبة غائب كليًا** — وهذا تحسّن حقيقي.

لكن الملف **فقرة واحدة (586 بايت)** لنظام مالي/حوكمي سبق أن وقع فيه اختراق صلاحيات حقيقي تم إصلاحه. لا تفصيل لآلية إنفاذ "Tenant Predicates على كل Repository" عمليًا، ولا لحالات آلة الحالة (State Machine) الفعلية لـDual Approval (من يمكنه الموافقة؟ هل يُمنع الموافق من كونه نفس الطالب أو نفس المستهدف؟ — وهو بالضبط الشرط الذي يطبّقه الكود الحالي فعليًا في `authorizationRequests.ts` ولم يُذكر هنا)، ولا لأرقام محددة لـRate Limiting لكل فئة Endpoint (كانت هذه متفاوتة عمدًا في النظام الحالي - OCR ≠ AI ≠ Password Reset - ولم يُذكر إن كان هذا التفاوت سيُحافَظ عليه).

## 8. جاهزية الهجرة (Migration Readiness)

الترتيب العام سليم (Foundation → Read Shadowing → API Strangler → Realtime → Cutover → Governance/Idempotency → Desktop → Cutover Validation → Rollback → Decommission)، ومعيار قبول Tolerance للمطابقة النهائية مذكور. **لكن التناقض الداخلي بين الخطوتين 4 و7 (البند 9 أعلاه) يجعل ترتيب التنفيذ الفعلي غامضًا فعليًا لأي فريق تنفيذي**: هل تُنقل الحوكمة قبل المالية أم بعدها؟ الوثيقة تقول الاثنين معًا في مكانين مختلفين. لا يمكن اعتماد خطة هجرة بهذا التناقض دون حسمه.

لا فقد بيانات محتمل واضح في التسلسل العام (Read Shadowing قبل أي Cutover، Firebase يبقى Fallback للقراءة). Rollback موجود كخطوة مستقلة (10) وهذا إيجابي.

## 9. المخاطر المتبقية

- سجل المخاطر (13 خطرًا) يغطي كل الفئات المطلوبة بأولويات معقولة الآن (R4 وR12 كلاهما P0 بحق).
- **خطر جديد غير مسجَّل**: التناقض الداخلي في `migration-plan.md` (البند 9) نفسه يُشكّل خطرًا تنفيذيًا (Execution Ambiguity) — يُنصح بإضافته كـR14 (P1) حتى يُحسم.
- **خطر جديد غير مسجَّل**: عدم اكتمال Data Dictionary على مستوى الأعمدة (البند 6) يعني أن أي عمل Prisma Schema فعلي سيعتمد على قراءة وثائق Firestore الفعلية مباشرة أثناء التنفيذ — ما يُبطل جزئيًا فائدة "توثيق مستقل عن الكود القديم" الذي هو الهدف المعلن لهذه المرحلة كلها. يُنصح بإضافته كـR15 (P1).

## 10. المسائل الحاجبة (Blocking Issues)

هذه العناصر تمنع منح `APPROVED` الصريح وفق الشرط الذي حدده الطلب نفسه (تعارض تصميمي / خطر إعادة كتابة لاحقة):

1. التناقض المباشر في `migration-plan.md` بين الخطوتين 4 و7 حول ترتيب الحوكمة/المالية.
2. عدم اتساق توقيت تدوير الأسرار بين `risk-register.md` ("قبل Foundation") وخطوات `migration-plan.md` الفعلية (مذكور فقط ضمن خطوة Rollback المتأخرة).
3. `implementation-roadmap.md` لم يُحدَّث إطلاقًا رغم كونه تصحيحًا إلزاميًا صريحًا سابقًا.
4. `data-dictionary.md` لا يعدّد الأعمدة الفعلية — عائق حقيقي أمام الاستقلال الكامل عن الكود القديم.

## 11. التوصية

الاتجاه المعماري سليم ومعظم الفجوات الحرجة السابقة (الحوكمة، الـIdempotency، الصلاحيات المخصّصة، تعدد المؤسسات القديمة، تغطية Desktop) أُغلقت فعليًا وبتماسك جيد بين الوثائق. لا يوجد ما يبرر رفض الحزمة بالكامل (`REJECTED`) لأن العمل المُنجز حقيقي وقابل للتحقق. لكن العناصر الأربعة الحاجبة أعلاه — وأهمها التناقض التصميمي المباشر داخل خطة الهجرة نفسها — تمنع بشكل مباشر منح `APPROVED` وفق الشرط الصريح المذكور في الطلب.

### تصحيحات إلزامية قبل السماح ببدء مرحلة Foundation

1. حسم التناقض في `migration-plan.md`: تعديل الخطوة 4 بحيث يتوافق ترتيبها مع الخطوة 7 (الحوكمة/الصلاحيات/الـIdempotency قبل أو مع المالية، وليس بعدها)، أو دمج الخطوتين في تسلسل واحد غير متناقض.
2. إضافة خطوة مبكرة ومستقلة وصريحة لتدوير/إبطال الأسرار المتتبَّعة (`.env*`, `firebase-credentials.json`, `.secrets/firebase-service-account.json`) في `migration-plan.md` تسبق خطوة Foundation، بما يتوافق مع تصنيف R4 كـP0 و"before Foundation" في سجل المخاطر.
3. تحديث `implementation-roadmap.md` فعليًا بآلية Rollback صريحة ومعيار قبول لكل خطوة تنفيذية، كما هو مطلوب أصلًا.
4. توسيع `data-dictionary.md` ليشمل قائمة أعمدة كاملة (وليس أعمدة مفتاحية فقط) لكل جدول، مع النوع والقيد لكل عمود — أو صراحة توثيق أنه ملخّص مستوى-جدول ووضع وثيقة منفصلة (Schema Reference) كاملة العمود قبل اعتباره جاهزًا كعقد لـPrisma.
5. تصحيح دقة أسماء Custom Claims في `firebase-dependency-report.md` (إزالة `roleId`، إضافة `status`) لتطابق `scripts/sync-auth-claims.ts` فعليًا.
6. إضافة Endpoint صريح لفعل "الإرسال" (وليس فقط إدارة القوالب) لإشعارات المجلس/الترحيب في `api-design.md`.
7. الاستشهاد الصريح بـ`docs/hostinger-migration-plan.md` والبناء على تحليله الرقمي (44 ملفًا بكتابة مباشرة، 15 بقراءة مباشرة، 6 بـ`onSnapshot`) في `firebase-dependency-report.md` أو `project-inventory.md`.
8. تفصيل آلية الموافقة الثنائية الفعلية (منع الموافق من كونه نفس الطالب/المستهدف) وأرقام Rate Limiting الفعلية المتفاوتة حسب حساسية كل Endpoint في `security-architecture.md`.
9. إضافة R14 (تناقض تنفيذي في خطة الهجرة) وR15 (اكتمال Data Dictionary) إلى `risk-register.md` بأولوية P1 لكل منهما، حتى يُغلقا رسميًا.

## القرار النهائي

`ARCHITECTURE REVIEW: APPROVED WITH REQUIRED CORRECTIONS`

لا تبدأ أي مرحلة تنفيذية (Foundation، Prisma، Backend، API، إزالة Firebase التدريجية) قبل إغلاق التصحيحات التسعة أعلاه، وتحديدًا البندين 1 و2 (التناقض التصميمي المباشر وتوقيت تدوير الأسرار) اللذين يمثّلان السبب المباشر لعدم منح `APPROVED` الصريح.
