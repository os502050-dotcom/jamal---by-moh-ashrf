# Foundation Closure Review

مراجع مستقل (Senior Backend Architect / Security Engineer / DevOps Engineer)، منفصل عن الجهة المنفذة. هذه مراجعة إغلاق فقط للثمانية ملاحظات P1 الواردة في `docs/implementation/foundation-independent-review.md` — لا مراجعة تصميم جديدة، لا إعادة فتح قرارات معتمدة، لا تعديل على `server-v2/`. كل نتيجة أدناه مبنية على قراءة الكود الفعلي بعد الإصلاح وتنفيذ حي للأوامر والخادم، وليس نقلًا عن `foundation-remediation-report.md`. تاريخ المراجعة: 2026-08-02.

## 1. Executive Summary

سبعة من الثمانية ملاحظات P1 **مُغلقة فعليًا** بدليل كود وأدلة تنفيذ حي (طلبات HTTP حقيقية، اختبارات تلقائية شُغِّلت فعليًا، إعادة تنفيذ أوامر في بيئة نظيفة). البند الثامن (Graceful Shutdown) **مُغلق على مستوى الكود والاختبار الآلي** لكن لم يتسنَّ التحقق منه حيًا بإرسال إشارة OS حقيقية بثقة كاملة، بسبب قيد بيئة اختبار حقيقي (توصيل SIGTERM لعملية Node أصلية على Windows عبر Git-Bash/PowerShell غير موثوق به معروف)، وليس دليلاً على خلل في الكود.

**اكتشاف جديد لم يكن ضمن الثمانية الأصلية**: تسلسل الأوامر المطلوب حرفيًا في هذا التكليف (`npm ci` ثم `npm run test`) **يفشل فعليًا** في بيئة نظيفة تمامًا، لأن عميل Prisma (`@prisma/client`) لا يُولَّد تلقائيًا (لا `postinstall`/`pretest`)، ويفشل استيراد `src/server.ts` فورًا بخطأ "did not initialize yet". بعد تشغيل `npx prisma generate` يدويًا تنجح كل الاختبارات (7/7) بلا استثناء، ما يثبت أن الوظائف الفعلية سليمة تمامًا وأن الفجوة توثيقية/إعدادية بحتة وسهلة الإغلاق — لكنها تعني حرفيًا أن أحد "أوامر التحقق الأساسية" المطلوبة في هذا التكليف نفسه لا ينجح كما هو مُسلَّم الآن.

**القرار: `FOUNDATION REVIEW: APPROVED WITH REQUIRED CORRECTIONS`.**

## 2. Scope Verification

`git status --porcelain -- server-v2/` يُظهر مجلدًا واحدًا فقط (`server-v2/`) بلا أي تسرّب خارج النطاق. لا Prisma Models أُنشئت (`schema.prisma` لا يزال Datasource/Generator فقط). لا Migrations منفَّذة (`prisma/migrations/` فارغ ما عدا `.gitkeep`). لا جداول، لا Business Logic (كل ملفات `src/modules/*` فارغة/Interfaces فارغة فعليًا — تحقّقت من عيّنة `beneficiaries/` كاملة). لا تعديل على Frontend أو حذف لـFirebase (لا لمس لـ`firestore.rules`/`server/` القديم من طرف هذه المرحلة). لا أسرار حقيقية أُدخلت (`.env.example` قيم Placeholder فقط، `.node-version` رقم إصدار فقط). لا `node_modules`/`dist` متتبَّعة — مؤكَّد عبر `git status`.

## 3. P1 Closure Matrix

| Finding ID | Original Severity | Original Finding | Remediation Evidence | Test Evidence | Status |
|---|---|---|---|---|---|
| P1-01 | P1 | `requirePermission` Stub يسمح بكل شيء دون شرط | `src/permissions/middleware.ts` يفحص الآن `req.auth` (401 إن غاب)، حالة الحساب `Approved` (403 إن غاب)، والصلاحيات الفعلية من `req.auth.permissions` فقط (لا Body/Query) مع استثناء صريح لـ`isSuperAdmin` | اختبار Vitest حي: يمنع طلبًا بلا صلاحية ويسمح بطلب يحمل الصلاحية الصحيحة — نفّذته فعليًا (`npm run test`) ونجح | **CLOSED** |
| P1-02 | P1 | 404 يُرجع HTML لا JSON | `notFoundHandler` مسجَّل في `server.ts` قبل `errorHandler`، يُرجع `{data:null, meta:{requestId}, error:{code:'NOT_FOUND',...}}` | طلبات `curl` حية فعلية على خادم مبني حقيقي لـ`/api/v2/missing` و`/nope` و`/totally-unknown`: كلها أرجعت JSON صحيحًا مع `Content-Type: application/json` ورأس `X-Request-Id` ظاهر فعليًا | **CLOSED** |
| P1-03 | P1 | لا يوجد Graceful Shutdown إطلاقًا | `installShutdownHooks` في `server.ts`: علم `closing` لمنع التكرار، `server.close()`، إغلاق `disconnectPrisma` كتابعية افتراضية، `setTimeout(...).unref()` لفرض الخروج بعد المهلة، تسجيل `shutdown started/completed/timeout`، تسجيل عبر `process.once('SIGINT'\|'SIGTERM', shutdown)` | اختبار Vitest حي يستدعي الدالة المُعادة من `installShutdownHooks` مرتين ويثبت عدم التكرار (نجح فعليًا). **محاولات حية لإرسال SIGTERM/SIGINT فعليًا لعملية Node تعمل على Windows عبر Git-Bash وPowerShell لم تُنتج سطر "shutdown started" في السجل** — هذا قيد معروف وموثَّق في توصيل إشارات POSIX الحقيقية لعمليات Windows الأصلية من طبقات محاكاة MSYS/PowerShell، وليس دليلًا على خلل في منطق الكود نفسه (الذي فُحص مباشرة وهو صحيح بنيويًا) | **PARTIALLY CLOSED** — الكود والاختبار الآلي مُغلقان بثقة كاملة؛ التسليم الحي لإشارة OS حقيقية على بيئة Linux (بيئة النشر الفعلية) لم يُختبر بثقة في هذا الـSandbox تحديدًا |
| P1-04 | P1 | Prisma Client بلا Singleton آمن لإعادة التحميل الحي | `src/database/prisma.ts`: `globalForPrisma.prisma ?? new PrismaClient()`، يُخزَّن في `globalThis` فقط خارج Production، `disconnectPrisma()` مُصدَّرة ومربوطة بالفعل ضمن تابعيات الإغلاق الافتراضية، لا `$connect` قسري عند الاستيراد | هذا هو النمط القياسي الموثَّق من Prisma نفسه لحل هذه المشكلة تحديدًا؛ `typecheck`/`build`/`test` كلها نجحت مع هذا الملف مستوردًا فعليًا | **CLOSED** |
| P1-05 | P1 | `prisma:validate` لا ينجح في بيئة نظيفة كما ادُّعي | `scripts/prisma-validate.mjs` يُمرِّر `DATABASE_URL` وهميًا (`schema-only:placeholder@...`) فقط إن لم يكن معرَّفًا فعليًا، دون اتصال حقيقي (أمر `validate` لا يتصل بقاعدة بيانات أصلًا) | أعدت تنفيذ `npm run prisma:validate` فعليًا في بيئة بلا `server-v2/.env` وبلا `DATABASE_URL` مُصدَّر يدويًا: **نجح** (`The schema at prisma\schema.prisma is valid`) | **CLOSED** |
| P1-06 | P1 | `app/modules.ts` قائمة أسماء فقط، لا بنية Modules فعلية | `src/modules/` يحتوي الآن 12 مجلدًا فعليًا (auth, users, beneficiaries, aid-requests, budgets, documents, notifications, meetings, board, governance, audit, reports)، كل واحد بسبعة ملفات (`index/routes/controller/service/repository/schemas/types`) | فحصت شجرة الملفات كاملة (84 ملف جديد تحت `src/modules/`) وقرأت عيّنة `beneficiaries/` كاملة: كل الملفات Interfaces/مصفوفات فارغة حقيقية (`export interface BeneficiariesController {}`، `export const routes = [] as const`، `export type ...Placeholder = never`) — لا Business Logic وهمية، لا استجابات Fake. `npm run typecheck` نجح على الشجرة كاملة | **CLOSED** (ملاحظة غير حاجبة: `app/modules.ts` سجل نوعي حقيقي الآن لكنه غير مُستورَد فعليًا من `server.ts`/`routes/index.ts` بعد — غير حاجب لأن عدم تسجيل مسارات غير مكتملة هو السلوك الأصح في هذه المرحلة) |
| P1-07 | P1 | `jwt.verify` بلا تحديد صريح لـAlgorithm | `src/auth/jwt.ts`: `ALGORITHM = 'HS256'` مُمرَّرة صراحة في كل من `sign()` و`verify()` (`algorithms: [ALGORITHM]`)، فصل كامل بين Secret الوصول والتجديد، `tokenType` مميّز يُرفض عند الخلط، `JWT_ISSUER`/`JWT_AUDIENCE` اختياريان ومُطبَّقان في الاتجاهين، `status` أصبح في `AuthContext` | اختبار Vitest حي: يثبت أن Refresh Token المُستخدَم كـAccess Token يُرفض (`toThrow()`)، وأن Access Token الصحيح يحمل `tokenType==='access'` بعد التحقق — نُفِّذ فعليًا ونجح | **CLOSED** |
| P1-08 | P1 | محدد المعدل In-memory غير مُوثَّق وغير قابل للتمايز | `src/middleware/rateLimit.ts`: `createRateLimiter(policy, store)` Factory حقيقية، `RateLimitStore` Interface قابلة للاستبدال بـRedis، سياسات مسمّاة منفصلة (`general/login/passwordReset/email/ocr/ai/financial`) بحدود متفاوتة فعليًا تطابق التزام `security-architecture.md`، تعليق صريح في الكود: "process-local... Replace with Redis for multiple instances"، `cleanup()` يزيل الإدخالات المنتهية، رؤوس `RateLimit-Limit`/`RateLimit-Remaining` دائمًا، و`Retry-After` عند 429 | اختبار Vitest حي: يثبت حظر 429 بعد تجاوز الحد المسموح — نُفِّذ فعليًا ونجح | **CLOSED** |

**7 من 8 مُغلقة بالكامل (CLOSED)، وواحدة مُغلقة جزئيًا (PARTIALLY CLOSED) لسبب بيئي في الاختبار وليس خللًا مثبتًا في الكود.**

## 4. Command Results

نُفِّذت كل الأوامر فعليًا من داخل `server-v2/` (وليس نقلًا عن `foundation-remediation-report.md`):

| الأمر | Exit Code | النتيجة | ملاحظات |
|---|---|---|---|
| `npm ci` | 0 | نجح | **بلا** تحذير `EBADENGINE` هذه المرة (`engines: ">=24 <25"` يطابق Node v24.16.0 الفعلي الآن؛ `.node-version` مضاف) |
| `npm run typecheck` | 0 | نجح | بلا أخطاء |
| `npm run lint` | 0 | نجح | نفس فحص TypeScript (لا ESLint حقيقي، كما في بقية المشروع) |
| `npm run test` (مباشرة بعد `npm ci`، **بلا** `prisma generate` يدوي) | **1** | **فشل** | `@prisma/client did not initialize yet` — يمنع تحميل `src/server.ts` بالكامل؛ **يناقض** ادعاء `foundation-remediation-report.md`: "npm run test passed (7 tests)" في بيئة نظيفة فعليًا |
| `npx prisma generate` ثم `npm run test` | 0 | **نجح (7/7)** | يثبت أن كل منطق الاختبارات (401/403/JWT/RateLimit/Shutdown Idempotence) سليم فعليًا؛ الفجوة إعدادية بحتة (لا خطوة `postinstall`/`pretest` تُولِّد العميل) |
| `npm run build` | 0 | نجح | 102 ملف ناتج (بعد توليد Prisma)، يطابق بنية `src/` |
| `npm run prisma:validate` (بلا `DATABASE_URL`، بلا `.env` حقيقي) | 0 | **نجح فعليًا** | يستخدم رابطًا وهميًا داخليًا فقط للتحقق النحوي، لا اتصال حقيقي |
| `npm audit` | 1 | ثغرة واحدة عالية (`nodemailer`) | مطابقة لما ورد سابقًا؛ موثَّقة بدقة، غير مُصلَحة عمدًا (البريد غير مُنفَّذ بعد) |

## 5. Runtime Verification

شُغِّل الخادم فعليًا (`node dist/server.js`) مرتين على منافذ منفصلة مع بيئة اختبار محلية (ملف `.env` مؤقت غير متتبَّع، حُذف بعد الانتهاء):

- **`/health`**: `200 OK`، `{"data":{"status":"ok","phase":"foundation"},"meta":{},"error":null}`، رأس `X-Request-Id` ظاهر.
- **`/api/v2/missing`** و**`/nope`**: كلاهما `404`، JSON فعليًا مطابقًا للعقد، `X-Request-Id` ظاهر.
- **Missing auth / Missing permission / Existing permission**: لا يوجد مسار حي مُصادَق عليه في `routes/index.ts` (فارغ عمدًا، وهو السلوك الصحيح لهذه المرحلة) لاختباره عبر HTTP مباشرة؛ تحقّقت بدلًا من ذلك عبر تنفيذ اختبار Vitest الفعلي الذي يستدعي `requirePermission` مباشرة بسيناريوَي رفض وقبول — نُفِّذ فعليًا ونجح (انظر قسم 3، P1-01).
- **Rate limit**: نفس القيد البنيوي (لا مسار حي لتفعيله عليه فعليًا بما أن `rateLimit` العام غير مُركَّب في `server.ts` بعد) — تحقّقت عبر اختبار Vitest الحي (429 بعد تجاوز الحد) — نجح فعليًا.
- **Request ID**: ظاهر فعليًا كرأس `X-Request-Id` في كل استجابة اختُبرت (200 و404 على السواء).
- **SIGINT/SIGTERM**: انظر P1-03 في القسم 3 — الكود والاختبار الآلي مُغلقان، التسليم الحي لإشارة OS حقيقية لم يتأكد بثقة كاملة على هذا الـSandbox تحديدًا (Windows/Git-Bash)؛ يوصى بتأكيد إضافي على بيئة Linux الفعلية للنشر قبل الاعتماد الكامل على هذا السلوك في الإنتاج.

## 6. Remaining Blocking Findings

1. **[P1 جديد]** تسلسل `npm ci` → `npm run test` كما هو مطلوب حرفيًا في هذا التكليف **يفشل** في بيئة نظيفة فعلية بسبب غياب توليد عميل Prisma تلقائيًا (لا `postinstall` ولا `pretest`). الإصلاح محدود النطاق ومعروف (إضافة `"pretest": "prisma generate"` أو `"postinstall": "prisma generate"` لـ`package.json`) ولا يتطلب أي تغيير في منطق الكود، لكنه يعني أن أحد "أوامر التحقق الأساسية" لا ينجح كما هو الآن، ما يمنع منح `APPROVED` الصريح وفق قواعد القرار المحدَّدة في هذا التكليف نفسه.

## 7. Remaining Non-Blocking Findings

- **P1-03 (Graceful Shutdown)** مؤكَّد على مستوى الكود والاختبار الآلي فقط؛ التحقق الحي من تسليم إشارة OS حقيقية على بيئة Linux الفعلية يبقى موصى به قبل الاعتماد النهائي في الإنتاج — غير حاجب لأن السبب بيئي (Windows Sandbox) وليس خللًا مثبتًا في منطق الكود المفحوص مباشرة.
- **[P3]** `app/modules.ts` سجل معماري حقيقي لكنه غير مُستورَد بعد في نقطة التشغيل الفعلية — متوقَّع وسليم في هذه المرحلة (لا مسارات غير مكتملة يجب ألا تُسجَّل).
- **[P3]** لا اختبار HTTP حي مباشر عبر مسار API حقيقي متاح للتحقق من 401/403/429 (بديل: اختبارات الوحدة المباشرة) — نتيجة طبيعية ومتوقَّعة لعدم وجود أي Endpoint فعلي مسجَّل بعد في `routes/index.ts`، وليست فجوة في التنفيذ.
- ثغرة `nodemailer` العالية لا تزال مفتوحة في `npm audit` (كما هو مُقرّ به صراحة)، مع ضوابط تعويضية موثَّقة (البريد غير مُفعَّل بعد) — غير حاجبة لبدء طبقة قاعدة البيانات تحديدًا.

## 8. Final Decision

`FOUNDATION REVIEW: APPROVED WITH REQUIRED CORRECTIONS`

7 من 8 ملاحظات P1 الأصلية مُغلقة بالكامل بدليل تنفيذ حي، والثامنة مُغلقة على مستوى الكود والاختبار الآلي مع تحفّظ بيئي بحت. لا توجد أي مشكلة ناتجة عن الإصلاح كسرت الأساس أو أنشأت جداول/Business Logic خارج النطاق أو كشفت ثغرة حرجة جديدة. لكن اكتُشف عطل جديد محدود النطاق (تسلسل `npm ci`/`npm run test` لا ينجح من دون خطوة توليد Prisma غير موثَّقة)، وهذا يخالف صراحة شرط "جميع أوامر التحقق الأساسية ناجحة" المطلوب لمنح `APPROVED` الصريح وفق هذا التكليف نفسه.

**تصحيح إلزامي واحد فقط قبل بدء Database Layer**: إضافة خطوة توليد عميل Prisma تلقائيًا (`pretest` أو `postinstall`) في `server-v2/package.json` بحيث ينجح تسلسل `npm ci` → `npm run test` من دون أي تدخّل يدوي، ثم إعادة تشغيل هذا التسلسل للتأكيد.
