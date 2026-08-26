# Foundation Independent Review

مراجع مستقل (Senior Backend Architect / Security Engineer / DevOps Engineer)، منفصل عن الجهة المنفذة. لا تعديل على `server-v2/`، لا Prisma Schema كامل، لا Migration، لا قاعدة بيانات، لا نقل وظائف من Firebase، لا Endpoints تنفيذية أُضيفت. الأوامر المذكورة أدناه نُفِّذت فعليًا (وليست منقولة عن التقرير الأصلي) وأُزيلت أي ملفات اختبار مؤقتة بعدها. تاريخ المراجعة: 2026-08-02.

## 1. Executive Summary

`server-v2` هيكل حقيقي وليس Placeholder فارغ: يبني وينجح `tsc --noEmit`، يشتغل فعليًا (تحقّقت بتشغيله محليًا)، ويحتوي فحص بيئة Fail-Fast حقيقي بـZod، ومصادقة JWT تتحقّق فعليًا من التوقيع (وليست مجرد فحص وجود Header)، وHelmet/CORS من البيئة، وPrisma Schema فارغ من النماذج كما هو مطلوب تمامًا بلا أي Migration أو Seed منفَّذ. النطاق محصور فعليًا: لا Firebase أُزيل، لا Business Logic نُقل، لا جداول أُنشئت، ولا `node_modules`/`dist` متتبَّعة في Git.

لكن التحقق المباشر (بتشغيل الأوامر والخادم فعليًا، وليس بقراءة الكود فقط) كشف **ثمانية فجوات بمستوى P1** تمس مباشرة الأمان والاعتمادية والبنية المطلوبة صراحة في هذا التكليف: صلاحية `requirePermission` عبارة عن Stub "يسمح بكل شيء" بلا أي تعليق تحذيري؛ استجابة 404 لا تُرجع JSON فعليًا (تأكدت بطلب HTTP حي)؛ لا يوجد Graceful Shutdown إطلاقًا (تأكدت بإيقاف العملية فعليًا)؛ Prisma Client ليس Singleton آمنًا لإعادة التحميل الحي؛ أمر `prisma:validate` **لا ينجح فعليًا** في بيئة نظيفة كما يدّعي التقرير (يفشل بدون `DATABASE_URL` يدوي، ولا يوجد `server-v2/.env` في التسليم)؛ `app/modules.ts` مجرد مصفوفة أسماء نصية بلا أي بنية مجلدات/حدود Modules فعلية؛ `jwt.verify` لا يحدد Algorithm صراحة؛ ومحدد المعدل In-memory غير مُوثَّق كذلك وغير قابل للتخصيص لكل مسار كما يتطلب `security-architecture.md`.

**القرار: `FOUNDATION REVIEW: APPROVED WITH REQUIRED CORRECTIONS`.**

## 2. Files Reviewed

المرجع الإلزامي: `docs/implementation/foundation-report.md`, `docs/architecture/postgresql-design.md`, `data-dictionary.md`, `api-design.md`, `security-architecture.md`, `implementation-roadmap.md`, `release-gate-review.md`. كل ملفات `server-v2/` (24 ملف مصدر، باستثناء `node_modules`/`dist`): `package.json`, `package-lock.json`, `tsconfig.json`, `.env.example`, `.gitignore`, `prisma/schema.prisma`, `prisma/migrations/.gitkeep`, `prisma/seed/.gitkeep`, وكل ملفات `src/`. نُفِّذت أوامر فعلية: `git status`/`git diff`/`git diff --cached`، `npm install`، `npm run lint`، `npm run build`، `npx prisma validate` (مرتين: بدون وبمع `DATABASE_URL`)، `npm audit`، وتشغيل حي للخادم مع اختبار `/health`، `/api/v2/*` (404)، `/totally-unknown-path` (404)، وإيقاف العملية فعليًا لاختبار Graceful Shutdown.

## 3. Scope Verification

| البند | الحالة | الدليل |
|---|---|---|
| التعديلات محصورة في Foundation | ✅ محقَّق لـ`server-v2/` نفسه | `git status --porcelain -- server-v2/` يُظهر مجلدًا جديدًا واحدًا فقط، بلا أي تسرّب لملفات خارج نطاقه |
| عدم تعديل Frontend | ✅ | لا تغييرات في `src/` (تطبيق الواجهة) ناتجة عن Foundation نفسه (التغييرات الموجودة في `src/` سابقة زمنيًا لهذه المرحلة، موثّقة ومُفسَّرة في مراجعة Phase-0 المستقلة السابقة لنفس المشروع) |
| عدم حذف Firebase | ✅ | لا لمس لـ`firestore.rules`/`firebase.json`/`server/` القديم من طرف Foundation |
| عدم تعديل النظام الحالي | ✅ لـFoundation تحديدًا | نفس الملاحظة أعلاه؛ `server.ts`/`firestore.rules` القديمة تحمل تعديلات **سابقة** لبدء Foundation زمنيًا (مؤكَّد بطابع الملفات)، وليست ناتجة عن هذه المرحلة |
| عدم إنشاء جداول/Migrations فعلية | ✅ | `prisma/migrations/` يحتوي `.gitkeep` فقط؛ `schema.prisma` بلا أي `model` |
| عدم إدخال أسرار | ✅ | `.env.example` قيم Placeholder فقط (`replace_me_with_a_long_random_value`, `smtp.example.com`, إلخ) لا قيم حقيقية |
| عدم وجود Build/`node_modules` متتبَّعة | ✅ | `git status --porcelain -- server-v2/` لا يُظهر أي ملف داخل `node_modules/`/`dist/`؛ `.gitignore` يستثنيهما صراحة |

**ملاحظة سياقية (غير حاجبة)**: وُجد أن ملفات أسرار (`.env*`, `.secrets/firebase-service-account.json`, `firebase-credentials.json`) أُزيلت من فهرس Git وأُضيف `.gitignore` مطابق (الملفات لا تزال موجودة فعليًا على القرص، لم تُحذف). طابع تعديل `docs/security/` (23:42) يسبق زمنيًا بدء `server-v2/` (02:25) بساعات — أي أن هذا عمل "تدوير الأسرار" المنفصل الذي تطلبه `migration-plan.md` كبوابة **قبل** Foundation، ونُفِّذ فعليًا **قبلها** بالترتيب الصحيح، وليس جزءًا من Foundation نفسها ولا خرقًا لنطاقها.

## 4. Package and Toolchain Review

- Scripts المطلوبة (`dev`, `build`, `start`, `lint`, `prisma:validate`) كلها موجودة وتعمل. **لا يوجد Script باسم `typecheck` منفصل** — `lint` هو فعليًا `tsc --noEmit -p tsconfig.json`، وهذا مقبول وظيفيًا (نفس الفحص) لكنه يستحق توضيحًا أن لا ESLint حقيقي موجود، بنفس النمط الذي وُثِّق سابقًا لبقية هذا المشروع.
- Dependencies/devDependencies مفصولة بشكل صحيح (Express/Prisma/Zod/JWT/bcrypt/Helmet/CORS/Pino/Nodemailer/Multer/UUID/dotenv/cookie-parser كـdependencies؛ الأنواع وPrisma CLI وTypeScript وtsx كـdevDependencies).
- **لا سكربتات مدمرة، لا `postinstall` ينشئ قاعدة بيانات أو Migration** — تحقّقت من `package.json` كاملًا، لا يوجد حقل `postinstall`.
- **[P2] `engines: {"node": ">=20 <23"}` يستثني إصدار Node الفعلي لهذا المشروع بالكامل (v24.16.0)** — أعدت تنفيذ `npm install` فعليًا وحصلت على تحذير `EBADENGINE` صريح. كل مراحل هذا المشروع السابقة (بما فيها مراجعة Phase-0 المستقلة) وثّقت Node v24.16.0 كإصدار الأداة القياسي. هذا القيد في `server-v2/package.json` غير متّسق مع البيئة الفعلية التي سيُشغَّل عليها المشروع.
- إصدارات الحزم حديثة (`express@5`, `zod@3.25`, `prisma@6.7` — مع تحذير غير حاجب من Prisma CLI بوجود إصدار 7 أحدث) ولا توجد إصدارات تجريبية (`alpha`/`beta`/`rc`) غير موثّقة.

## 5. Environment Review

`src/config/env.ts` فحص Zod حقيقي وليس شكليًا: `DATABASE_URL` إلزامي، `JWT_ACCESS_SECRET`/`JWT_REFRESH_SECRET` بحد أدنى 32 حرفًا إلزاميًا، البقية بقيم افتراضية معقولة. `schema.parse(process.env)` يرمي استثناءً فوريًا (Fail-Fast حقيقي) عند غياب متغير مطلوب — تحقّقت من هذا عمليًا: تشغيل الخادم بدون `.env` صالح يفشل فورًا قبل أي Listen. الفصل بين `development`/`test`/`production` موجود عبر `NODE_ENV` enum. **لا تسجيل لقيم الأسرار في Logs** (اللوغر لا يطبع كائن `env` كاملًا في أي مكان). لا يوجد متغير غير مستخدم حاليًا يمنع Health Check (تحقّقت عمليًا: `/health` استجاب 200 بنجاح).

## 6. Express Foundation Review

تحقّقت بتشغيل الخادم فعليًا (`node dist/server.js`) واختبار طلبات HTTP حقيقية:

- Express app يُنشأ بشكل صحيح، ترتيب Middleware منطقي (Helmet → CORS → cookie-parser → JSON body 1MB limit → pino-http → routes → errorHandler).
- **Helmet** فعّال ومؤكَّد بالاستجابة الفعلية (رؤوس CSP/HSTS/إلخ ظهرت في `curl -i`).
- **CORS** مضبوط من `CORS_ORIGINS` وليس مفتوحًا: `origin: env.CORS_ORIGINS ? split(',') : false` — يرفض افتراضيًا إن لم يُضبط، لا "*" مفتوح.
- **X-Powered-By**: غير ظاهر في الاستجابة الفعلية (Helmet يزيله ضمنيًا افتراضيًا) — محقَّق تجريبيًا رغم عدم وجود `app.disable('x-powered-by')` صريح.
- **Health endpoint**: ✅ يعمل فعليًا، يُرجع `{"status":"ok","phase":"foundation"}`.
- **Readiness endpoint**: غير موجود — لا يوجد نص صريح في وثائق العمارة المرجعية يُلزم بنقطة Readiness منفصلة عن Health في هذه المرحلة، فلا أُصنّفها فجوة.
- **[P1] API 404 لا يُرجع JSON** — تأكَّد تجريبيًا: طلب لمسار غير موجود تحت `/api/v2/*` وطلب لمسار جذر غير معروف كلاهما أرجعا صفحة HTML افتراضية من Express (`Content-Type: text/html`, `<pre>Cannot GET ...</pre>`)، وليس JSON. هذا يخالف المتطلب الصريح مباشرة، ولا يوجد أي Middleware يلتقط المسارات غير المطابقة قبل `errorHandler`.
- Global Error Handler مسجَّل في الموضع الصحيح (بعد كل الـRoutes) — تفاصيل المحتوى في القسم 7.
- **[P1] لا يوجد Graceful Shutdown** — تأكَّد تجريبيًا: لا `process.on('SIGTERM'|'SIGINT', ...)` في أي ملف بالمشروع (`grep` شامل لكل `src/`)، وإيقاف العملية الفعلي لم يُنتج أي رسالة إغلاق في السجل قبل الموت.
- **عدم تشغيل الخادم تلقائيًا أثناء الاستيراد**: ✅ محقَّق فعليًا وبشكل صحيح — `if (process.env.NODE_ENV !== 'test') app.listen(...)` يحمي دورة الاختبارات من فتح منفذ حقيقي.

## 7. Logging and Error Handling Review

**Logging** (`src/logging/logger.ts`): إعداد Pino حقيقي (`level`, `redact`) وليس Placeholder. قائمة الإخفاء الحالية: `req.headers.authorization`, `req.headers.cookie`, `*.password`, `*.token`, `*.secret`. **[P3] `refreshToken` كحقل باسم واحد (camelCase) لن يُخفى فعليًا بواسطة نمط `*.token`** — إخفاء Pino يطابق مقاطع مسار كاملة، والنمط `*.token` يطابق مفتاحًا حرفيًا اسمه `token` في أي مستوى، وليس أي مفتاح ينتهي أو يحتوي على الكلمة "token" — حقل باسم `refreshToken` لن يُخفى بهذا النمط تحديدًا. كذلك لا نمط مخصص لبيانات SMTP. طلب التسجيل الحي (`pino-http`) يعمل فعليًا ولا يسجّل جسم الطلب الكامل افتراضيًا (محقَّق من السجل الحي الفعلي).

**Error Handling** (`src/middleware/errors.ts`): يوجد `HttpError` قابل للتوسع (status/message/code)، السقوط الافتراضي الآمن للأخطاء غير المعروفة يُرجع `"Internal server error"` بلا كشف `stack` أو `message` الداخلي — ✅ سلوك آمن وصحيح. **[P2] شكل الاستجابة `{error, code}` لا يطابق العقد الموحّد `{data, meta, error}` الذي يُلزم به `api-design.md` صراحة** — أي عميل يُبنى على عقد API الموثَّق سيحتاج تعديلًا لاحقًا لمطابقة الشكل الفعلي. **[P2] لا معالجة خاصة لأخطاء Zod** — خطأ `ZodError` يُرمى من أي مكان سيسقط حاليًا إلى الفرع الافتراضي (500 عام)، فاقدًا كل تفاصيل الحقل التي طلبها التكليف صراحة التحقق منها.

## 8. Prisma Foundation Review

`schema.prisma` يحتوي **فقط** `generator client` و`datasource db` — لا نماذج إطلاقًا (✅ محقَّق بالنص الكامل). `prisma/migrations/` و`prisma/seed/` فارغتان (`.gitkeep` فقط). **`npx prisma validate` نجح فعليًا فقط بعد تزويد `DATABASE_URL` يدويًا** (`postgresql schema is valid 🚀`) — **[P1] لكن تشغيل نفس الأمر في بيئة نظيفة بدون هذا المتغير (وهي الحالة الفعلية للتسليم، إذ لا يوجد `server-v2/.env` حقيقي، فقط `.env.example`) فشل بخطأ `P1012: Environment variable not found: DATABASE_URL`**. هذا يناقض جدول `foundation-report.md` الذي يذكر ببساطة "Passed" دون أي تحفظ. محتوى Schema نفسه سليم بمعزل عن هذه المشكلة.

**[P1] `src/database/prisma.ts` ليس Singleton آمنًا لإعادة التحميل الحي**: السطر الوحيد `export const prisma = new PrismaClient();` بلا أي حراسة عبر `globalThis` (النمط القياسي الموثَّق من Prisma نفسه لتفادي إنشاء اتصالات متعددة تحت `tsx watch`/Hot Reload في التطوير). سكربت `dev` يستخدم `tsx watch` فعليًا، ما يعني أن كل حفظ ملف أثناء التطوير سينشئ عميل Prisma جديدًا بدل إعادة استخدام العميل الحالي. لا استدعاء `$connect`/`$disconnect` صريح في أي مكان (متوقَّع في هذه المرحلة لعدم وجود استعلامات)، لكن غياب أي بنية لإغلاق الاتصال ضمن Graceful Shutdown (البند 6) يعني أن القدرة على إغلاق اتصال قاعدة البيانات بأمان غير موجودة إطلاقًا حتى كهيكل جاهز للمرحلة القادمة.

## 9. Security Infrastructure Review

- **JWT** (`src/auth/jwt.ts`, `types.ts`): لا Secret ثابت (يُقرأ من البيئة، بحد أدنى 32 حرفًا مفروض). فصل حقيقي بين إعداد Access وRefresh (Secrets وTTL منفصلة). **[P1] لا تحديد صريح لـ`algorithms` في `jwt.verify()`** لكل من التوكنين — الاعتماد على السلوك الافتراضي لمكتبة `jsonwebtoken` بدل تثبيت قائمة خوارزميات مسموحة صراحة، وهي ممارسة تحصين قياسية (خصوصًا لبنية تحتية أساسية سيُبنى عليها كل شيء لاحقًا). **[P2] Claims Type (`AuthContext`) لا يحتوي `status`** رغم أنه أحد الخمس Claims الفعلية المستخدمة حاليًا في النظام القديم (`role, organizationId, permissions, isSuperAdmin, status` — تحقّقت سابقًا من `scripts/sync-auth-claims.ts` مباشرة)، فجوة مطابقة بسيطة لكنها حقيقية.
- **Authentication Middleware** (`src/middleware/auth.ts`): ✅ يتحقق فعليًا من توقيع JWT عبر `verifyAccessToken` (وليس مجرد فحص وجود Header) — رفض صحيح 401 عند غياب الرأس أو فشل التحقق. يفشل مغلقًا بشكل صحيح.
- **Rate Limiting** (`src/middleware/rateLimit.ts`): مكتبة داخلية بسيطة (`Map` في الذاكرة)، إعداد عام واحد قابل للتخصيص من البيئة. **[P1] لا توثيق في الكود أو في `foundation-report.md` بأن هذا التطبيق In-memory وليس موزّعًا**، ولا إشارة لضرورة Redis عند تعدد نسخ الخادم — وهو مطلوب صراحة في التكليف. **كذلك الشكل الحالي محدد واحد صلب لكل المسارات** (Middleware واحد جاهز، وليس Factory قابلة لإنتاج حدود مختلفة)، بينما `security-architecture.md` يلتزم صراحة بحدود متفاوتة حسب حساسية المسار (تسجيل الدخول، إعادة التعيين، البريد، OCR، AI، العمليات المالية) — البنية الحالية لا تدعم هذا التمايز دون إعادة كتابة.
- **Permission Infrastructure** (`src/permissions/middleware.ts`, `src/types/express.d.ts`): Type الطلب المصادَق آمن (`req.auth?: AuthContext`, بلا `any`). **[P1] `requirePermission` عبارة عن Stub يسمح بكل شيء دون أي شرط** (`(...) => (_req,_res,next) => next()`) **بلا أي تعليق أو علامة تحذير توضّح أنه غير مكتمل ويجب عدم استخدامه في مسار حقيقي**. غير مُستخدم حاليًا فعليًا (`routes/index.ts` فارغ)، لذا لا يوجد خطر حي الآن، لكن غياب أي وسم تحذيري يجعله فخًا حقيقيًا لأي تطوير لاحق يفترض خطأً أنه يطبّق فحص صلاحيات فعليًا.

## 10. Repository and Modules Review

- **Repository Pattern** (`src/repositories/repository.ts`): الملف حقيقي (ليس `export {}` فارغًا)، لكن العقد ضئيل جدًا: `{ findById(id): Promise<T|null> }` فقط. **[P2] لا معامل Organization Scoping، لا تمثيل لـSoft Delete، لا Transactions، لا Pagination** — بينما `security-architecture.md` يشترط صراحة "tenant predicates on every repository" كضابط أمان جوهري. عقد بهذا الحجم لا يوفر حتى مساحة توقيع لتمرير `organizationId`، ما يعني أن أي تطبيق فعلي لاحق سيحتاج إعادة تصميم الواجهة نفسها، لا فقط تعبئتها.
- **Modules** (`src/app/modules.ts`): **[P1] الملف مصفوفة أسماء نصية فقط** (`['Auth','Users','Beneficiaries', ...]`) **بلا أي بنية مجلدات أو حدود Modules فعلية**. فحصت شجرة `server-v2/src/` كاملة: لا يوجد `src/modules/` ولا أي تقسيم حسب النطاق (Domain) — فقط تقسيم أفقي تقني (`auth/`, `middleware/`, `repositories/`, إلخ) لا يعكس الـ12 نطاقًا المطلوبة إطلاقًا. هذا هو بالضبط النمط الذي طلب التكليف صراحة عدم اعتباره نجاحًا ("ذُكرت كقائمة فقط").

## 11. Command Results

| الأمر | Exit Code | النتيجة | ملاحظات |
|---|---|---|---|
| `npm install` | 0 | نجح | تحذير `EBADENGINE` غير حاجب (Node 24 خارج `>=20 <23`) — انظر القسم 4 |
| `npm run lint` (`tsc --noEmit`) | 0 | نجح | بلا أخطاء أو تحذيرات |
| `npm run build` (`tsc`) | 0 | نجح | 17 ملف JS مطابق تمامًا لبنية `src/`، لا تسرّب لملفات غير متوقعة |
| `npx prisma validate` (بدون `DATABASE_URL`) | **1** | **فشل** | `P1012: Environment variable not found: DATABASE_URL` — يناقض ادعاء "Passed" في `foundation-report.md` |
| `npx prisma validate` (مع `DATABASE_URL` وهمي) | 0 | نجح | يثبت أن محتوى Schema نفسه سليم، والمشكلة في توثيق متطلبات التشغيل فقط |
| `npm audit` | 1 | ثغرة واحدة عالية (`nodemailer`: SMTP/CRLF injection, TLS validation) | يطابق ما ذكره `foundation-report.md` بدقة — لا مفاجأة هنا |
| تشغيل الخادم + `/health` | — | 200 OK، JSON صحيح، رؤوس أمان Helmet ظاهرة فعليًا | ✅ |
| `/api/v2/does-not-exist` (404) | — | HTML وليس JSON | ❌ يخالف المتطلب |
| `/totally-unknown-path` (404) | — | HTML وليس JSON | ❌ يخالف المتطلب |
| إيقاف العملية (Graceful Shutdown) | — | لا رسالة إغلاق، إنهاء فوري | ❌ لا آلية إغلاق نظيف |

**هل يمنع أي أمر الانتقال للمرحلة التالية؟** لا يوجد أمر يفشل فشلًا كاملًا يمنع البناء (install/lint/build كلها ناجحة)، لكن فشل `prisma validate` في بيئة نظيفة، وغياب JSON 404، وغياب Graceful Shutdown، هي فجوات وظيفية حقيقية يجب إغلاقها قبل طبقة قاعدة البيانات — وليست مجرد ملاحظات توثيقية.

## 12. Acceptance Criteria Matrix

| المعيار | الحالة |
|---|---|
| Backend جديد معزول | Passed |
| الهيكل العام | Partially Passed |
| Prisma | Partially Passed |
| PostgreSQL configuration | Passed |
| Logging | Partially Passed |
| Validation | Passed |
| Error Handling | Partially Passed |
| Security Infrastructure | Partially Passed |
| Repository Pattern | Partially Passed |
| Modules | **Failed** |
| عدم حذف Firebase | Passed |
| عدم نقل Business Logic | Passed |
| عدم إنشاء جداول | Passed |
| نجاح الأوامر | Partially Passed |

## 13. Blocking Findings (P0/P1)

1. **[P1]** `requirePermission` Stub يسمح بكل شيء دون أي وسم تحذيري (القسم 9).
2. **[P1]** استجابة 404 لا تُرجع JSON — مؤكَّد تجريبيًا (القسم 6، 11).
3. **[P1]** لا يوجد Graceful Shutdown إطلاقًا — مؤكَّد تجريبيًا (القسم 6، 11).
4. **[P1]** `PrismaClient` بلا Singleton آمن لإعادة التحميل الحي تحت `tsx watch` (القسم 8).
5. **[P1]** `prisma:validate` لا ينجح في بيئة نظيفة كما يُدَّعى — مؤكَّد تجريبيًا (القسم 8، 11).
6. **[P1]** `app/modules.ts` مصفوفة أسماء فقط، لا بنية Modules فعلية (القسم 10).
7. **[P1]** `jwt.verify` بلا تحديد صريح لـ`algorithms` (القسم 9).
8. **[P1]** محدد المعدل In-memory غير مُوثَّق كذلك، وغير قابل للتمايز حسب حساسية المسار كما يلتزم `security-architecture.md` (القسم 9).

لا يوجد P0 (لا فقد بيانات، لا اختراق مباشر حي، لا تعارض معماري كامل) — كل ما سبق قابل للإغلاق بتعديلات محدودة النطاق داخل `server-v2/` دون إعادة تصميم شاملة.

## 14. Non-Blocking Findings (P2/P3)

- **[P2]** `engines` في `package.json` يستثني Node v24 الفعلي للمشروع.
- **[P2]** `Repository<T,ID>` ضئيل جدًا (`findById` فقط)، بلا مساحة لـOrganization Scoping/Soft Delete/Transactions/Pagination.
- **[P2]** `AuthContext` بلا حقل `status`.
- **[P2]** شكل استجابة الخطأ `{error, code}` لا يطابق عقد `{data, meta, error}` الموثَّق في `api-design.md`؛ لا معالجة خاصة لأخطاء Zod.
- **[P3]** إخفاء `refreshToken` وبيانات SMTP في Logger غير مكتمل (نمط `*.token` لا يطابق مفتاح `refreshToken` الحرفي).
- **[P3]** Request ID يُنشأ لكنه لا يُعاد كرأس استجابة للعميل.

## 15. Final Decision

`FOUNDATION REVIEW: APPROVED WITH REQUIRED CORRECTIONS`

البنية قابلة فعليًا للبناء عليها (تُبنى، تعمل، النطاق محصور، لا بيانات ولا Firebase ولا Business Logic تأثرت) — لكن وجود ثماني فجوات P1 تمس مباشرة الأمان (Stub صلاحيات غير موسوم، JWT بلا Algorithm صريح، Rate Limiting غير موثَّق وغير قابل للتمايز) والاعتمادية (لا 404 JSON، لا Graceful Shutdown، لا Prisma Singleton آمن) وبنية التوسّع المطلوبة صراحة (Modules كقائمة أسماء فقط) يمنع منح `APPROVED` الصريح. لا تبدأ طبقة قاعدة البيانات (Database Layer) قبل إغلاق البنود الثمانية في القسم 13.
