# JWT Layer — Independent Architectural Closure Review

مراجع مستقل تمامًا عن الجهة المنفذة (Principal Identity Architect / Application Security Engineer / Backend Architect / JWT Specialist / Express-TypeScript Reviewer). مراجعة إغلاق فقط. كل نتيجة أدناه مبنية على قراءة الكود الكامل الفعلي، ومقارنته مباشرة بمحتوى كل ملف اختبار، وتنفيذ حي كامل لسلسلة الأوامر — وليست نقلًا عن التقارير الخمسة. تاريخ المراجعة: 2026-08-02.

## 1. Executive Summary

كل مكوِّن من مكوِّنات طبقة JWT الخمسة **يعمل بشكل صحيح تمامًا عند اختباره بمعزل عن غيره**: بناء التوكن، التحقق منه، الوسيط، ونقطة `/auth/me` — كل واحد منها مبني بجودة عالية ومطابق لمتطلبات الأمان الأساسية (JTI فريد، لا بيانات حساسة، خوارزمية واحدة مُثبَّتة، لا كشف تفاصيل داخلية عند الفشل العادي، لا وصول لقاعدة بيانات في الوسيط، عزل مؤسسي في `/me`).

**لكن اكتُشف عطل حقيقي وخطير أثناء التحقق المباشر**: ملف `server-v2/src/auth/jwt.ts` يحتوي الآن **نظامَي JWT متوازيين ومتعارضين فعليًا**: النظام القديم (`issueAccessToken`, يعتمد على `env.ts`) لا يزال موجودًا ومُصدَّرًا بجانب النظام الجديد (`createAccessToken`/`verifyAccessToken`, يعتمد على `loadJwtConfiguration()` المستقلة). **أثبتُّ حيًا وبتشغيل فعلي للاختبارات وجود عطلين حقيقيين ناتجين عن هذا التعارض**:

1. توكن يُنشَأ عبر `issueAccessToken` القديمة (بلا `jti`) **يُرفَض فعليًا** من `verifyAccessToken` الجديدة (تتطلب `jti` إلزاميًا) — أثبتُّه بفشل اختبار موجود مسبقًا (`auth-module.test.ts`) كان ناجحًا قبل هذه المرحلة.
2. الادعاء الصريح في `access-token-validation-report.md` بأن "جميع أخطاء التحقق تُصنَّف برسالة موحَّدة `Invalid access token`" **غير صحيح فعليًا** — أثبتُّه بفشل اختبار آخر موجود مسبقًا (`foundation.test.ts`) يُظهر خطأ خامًا غير مُعالَج (`JWT issuer is required`) يتسرَّب مباشرة من دالة تحميل الإعدادات، لأنها تُقيَّم كقيمة افتراضية للمعامل **خارج** كتلة `try/catch` الداخلية للدالة.

هذان العطلان جذرهما واحد: **انقسام حقيقي في مصدر إعدادات JWT** — `env.ts` (المُتحقَّق منه إلزاميًا عند إقلاع التطبيق) لا يعرف شيئًا عن `JWT_SECRET`/`JWT_ACCESS_EXPIRES_IN`/`JWT_ALGORITHM`، ويعامل `JWT_ISSUER`/`JWT_AUDIENCE` كاختياريَين، بينما `loadJwtConfiguration()` الجديدة (تُقيَّم كسولًا عند أول استخدام فعلي) تشترطهما إلزاميًا.

**القرار: `JWT REVIEW: REJECTED`.**

## 2. Files Reviewed

التقارير الخمسة كاملة. الكود: `server-v2/src/auth/jwt.ts` (كامل، 43 سطرًا)، `types.ts`، `password.ts`، `secure-random.ts`، `server-v2/src/modules/auth/service.ts` (خاصة `me()`)، `contracts.ts`، `repository.ts`، `server-v2/src/middleware/auth.ts`، `errors.ts`، `http-error.ts`، `server-v2/src/config/env.ts`، `.env.example`، وكل ملفات الاختبار ذات الصلة (`access-token-builder.test.ts`, `access-token-validation.test.ts`, `authentication-middleware.test.ts`, `auth-me.test.ts`, بالإضافة لإعادة تشغيل `auth-module.test.ts` و`foundation.test.ts` الموجودين مسبقًا للتحقق من عدم الانحدار).

## 3. JWT Configuration Review

`loadJwtConfiguration()` تتحقق من: `JWT_SECRET` (سقوط احتياطي لـ`JWT_ACCESS_SECRET`، حد أدنى 32 حرفًا، **ورفض قيم افتراضية معروفة** `replace_me`/`change_me`/`secret`/`default` — تحسين أمني حقيقي غير موجود في `env.ts` القديم)، `JWT_ISSUER`/`JWT_AUDIENCE` (إلزاميان، غير فارغين)، `JWT_ACCESS_EXPIRES_IN` (سقوط احتياطي لـ`JWT_ACCESS_TTL`، تنسيق رقمي مُتحقَّق منه بـRegex)، `JWT_ALGORITHM` (سقوط افتراضي `HS256`، مقيَّد بـ`HS256`/`HS384`/`HS512`). هذا الجزء **سليم بذاته ومختبر جيدًا** (`access-token-builder.test.ts`'s "rejects an invalid JWT secret configuration").

**❌ لكن المشكلة الجوهرية: هذا التحقق لا يحدث عند إقلاع التطبيق إطلاقًا.** تحقّقت من `env.ts` (المصدر الوحيد للتحقق الإلزامي الفوري عبر `schema.parse(process.env)` عند الاستيراد): **لا يحتوي `JWT_SECRET`، ولا `JWT_ACCESS_EXPIRES_IN`، ولا `JWT_ALGORITHM` إطلاقًا**، ويُعامل `JWT_ISSUER`/`JWT_AUDIENCE` كـ`.optional()`. هذا يعني أن `loadJwtConfiguration()` — رغم صحتها الداخلية — **لا تُستدعى إلا كسولًا عند أول عملية توقيع أو تحقق فعلية**، وليس عند الإقلاع، مخالفةً مبدأ "Fail-Fast عند الإقلاع" الذي التزم به كل جزء آخر من هذا المشروع حتى الآن (`env.ts` نفسه، `auth-database`، إلخ).

## 4. Access Token Builder Review

`createAccessToken(input, configuration = loadJwtConfiguration())` تُنشئ JWT باستخدام الإعدادات المُتحقَّق منها فقط — **لا قيم Hardcoded** (لا Secret ثابت، لا مدة صلاحية ثابتة). Claims الأساسية موجودة: `sub`, `userId`, `organizationId`, `iss`, `aud`, `iat`, `exp`, `jti` (عبر `randomUUID()` — مصدر عشوائي آمن، فريد فعليًا، مؤكَّد باختبار `first.jti !== second.jti`). **لا بيانات حساسة**: مؤكَّد مباشرة بالكود (لا `password`/`passwordHash`/`refreshToken`/`permissions` في الحمولة) وباختبار صريح لنفس النقاط. لا ملاحظات على هذا المكوِّن بمعزله.

## 5. Access Token Validation Review

`verifyAccessToken` تتحقق من: التوقيع (عبر Secret المُهيَّأ)، المُصدِر (`issuer`)، الجمهور (`audience`)، الانتهاء (`exp` تلقائيًا عبر `jwt.verify`)، الخوارزمية (`algorithms: [configuration.algorithm]` — قائمة مُقيَّدة صراحةً بخوارزمية واحدة، **لا احتمال Algorithm Confusion**)، والـClaims المطلوبة (`tokenType==='access'`, `sub`, `userId`, `organizationId`, `jti`, `iat`, `exp` كلها مُتحقَّق من نوعها). **لا وصول لقاعدة بيانات** — مؤكَّد بقراءة الملف كاملًا، لا استيراد لـPrisma أو أي مستودع. الاختبار المخصص (`access-token-validation.test.ts`) يغطي 8 سيناريوهات فشل مختلفة (توقيع خاطئ، مُصدِر خاطئ، جمهور خاطئ، منتهي الصلاحية، خوارزمية غير مدعومة، Claims ناقصة، JWT مشوَّه) — **كلها تمر فعليًا بنجاح عند التشغيل الحي**.

**❌ لكن اكتشفت عطلًا حقيقيًا في اكتمال معالجة الأخطاء داخل الدالة نفسها، مؤكَّدًا بفشل اختبار حي**: `verifyAccessToken(token: string, configuration = loadJwtConfiguration())` — القيمة الافتراضية للمعامل الثاني **تُقيَّم قبل الدخول لجسم الدالة، أي خارج كتلة `try/catch` الداخلية**. إن رُمي خطأ أثناء هذا التقييم (مثلًا: `JWT_ISSUER` غير مضبوط في البيئة، فتُرمى `Error('JWT issuer is required')` من `loadJwtConfiguration`)، **فإنه يتسرَّب خامًا من الدالة دون أن تُحوِّله إلى الرسالة الموحَّدة `'Invalid access token'`** كما يدَّعي `access-token-validation-report.md` صراحة ("All verification failures map to the single `Invalid access token` error").

**أثبتُّ هذا حيًا**: أعدت تشغيل `npm run test` الكامل — اختبار موجود مسبقًا (`tests/foundation.test.ts > JWT and rate limiting > rejects refresh token as access and wrong algorithm`) **فشل فعليًا** برسالة غير مُعالَجة:
```
Error: JWT issuer is required
  ❯ loadJwtConfiguration src/auth/jwt.ts:15:30
  ❯ verifyAccessToken src/auth/jwt.ts:30:66
```
هذا اختبار كان ناجحًا قبل هذه المرحلة (يستدعي `verifyAccessToken(token)` بمعامل واحد، معتمدًا على القيمة الافتراضية). **هذا يثبت أن ادعاء "معالجة موحَّدة لكل أخطاء التحقق" غير صحيح فعليًا لمسار استدعاء حقيقي ومُستخدَم فعليًا في هذا المشروع نفسه.**

## 6. Authentication Middleware Review

`authenticate` يقرأ `Authorization: Bearer <token>` عبر Regex قوي (`^Bearer\s+(\S+)$/i`، يتعامل بأمان مع حالات الأحرف والمسافات الزائدة). `verifyAccessToken()` هي **المصدر الوحيد** للتحقق — لا منطق تحقق موازٍ داخل الوسيط نفسه. عند النجاح، `req.auth` يُبنى بالكامل من قيمة الإرجاع (لا حقن يدوي لأي حقل إضافي). **لا اتصال بقاعدة بيانات** (لا استيراد لـPrisma/مستودعات). **لا تنفيذ Authorization** (لا فحص أدوار/صلاحيات). **لا إنشاء Session** (لا استيراد لـ`sessionRepository`). اختبار `authentication-middleware.test.ts` (6 حالات: توكن صالح، رأس مفقود/مشوَّه بأربع صيغ، JWT غير صالح) **جميعها ناجحة فعليًا عند التشغيل الحي**.

**⚠️ ملاحظة غير حاجبة بذاتها هنا لكنها امتداد مباشر لعطل القسم 5**: بما أن `verifyAccessToken(match[1])` يُستدعى بمعامل واحد داخل `try { ... } catch { res.status(401)... }` في الوسيط، فإن أي خطأ تهيئة (بما فيه `Error('JWT issuer is required')`) **يُلتقَط فعليًا هنا بفضل الـ`try/catch` الخارجي على مستوى الوسيط نفسه** — أي أن نقطة النهاية الفعلية **لا تُسرِّب** هذه الرسالة للعميل حاليًا. لكن هذا يعني أن السلامة الحالية للمسار الحي **تعتمد بالصدفة على وجود `try/catch` خارجي في كل مستدعٍ**، وليس على ضمان داخلي في `verifyAccessToken` نفسها كما تدَّعي وثائقها — أي استخدام مستقبلي لـ`verifyAccessToken` بمعامل واحد **بدون** غلاف `try/catch` خارجي (كما حدث فعليًا في اختبار `foundation.test.ts`) سيُسرِّب الخطأ الخام.

## 7. Auth Me Review

`GET /api/v2/auth/me` يعتمد على `authenticate` (`routes.ts` غير مُعدَّل، لا يزال `r.get('/me', authenticate, c.me)`). `service.me(context)` **لا يعيد التحقق من JWT** (لا استيراد لـ`jwt.ts` في `service.ts`) **ولا يعيد قراءة رأس Authorization** (يقرأ فقط `context.userId`/`context.organizationId` المُمرَّرة من `req.auth` عبر `controller.ts`). يُنفِّذ قراءة واحدة مؤسسية النطاق (`findCurrentUser(organizationId, userId)`). **لا ينشئ Session ولا Refresh Token** (لا استيراد لأي منهما). **لا يكشف بيانات حساسة**: الاستجابة تقتصر على `id, organizationId, email, fullName, status, mustChangePassword` — مؤكَّد بالكود وباختبار صريح (`not.toHaveProperty('password'|'passwordHash'|'refreshToken'|'sessionId'|'permissions'|'role')`). **يستخدم عقد 401 الموحَّد**: عبر `AuthModuleError extends HttpError` (رمز `AUTH_TOKEN_INVALID`، حالة 401) الذي يمر عبر `errorHandler` المشترك. اختبارا `auth-me.test.ts` **ناجحان فعليًا عند التشغيل الحي**.

لا ملاحظات على هذا المكوِّن بمعزله — تكامله مع طبقة JWT هو ما يحمل الخطر الفعلي (القسم 5).

## 8. Security Review

| البند | الحالة | التصنيف |
|---|---|---|
| JWT Algorithm Confusion | آمن — خوارزمية واحدة مُثبَّتة صراحة في `algorithms: [...]` | — |
| Missing Claims | آمن — كل الـClaims المطلوبة مُتحقَّق من نوعها إلزاميًا | — |
| Weak Secret Validation | آمن، بل مُحسَّن (رفض قيم افتراضية معروفة إضافة لطول 32) | — |
| Audience/Issuer Validation | آمن على مستوى منطق التحقق نفسه | — |
| Expiration Handling | آمن — قياسي عبر `jsonwebtoken` | — |
| **Token Tampering / Split JWT Systems** | **نظامان متوازيان متعارضان فعليًا — توكن من أحدهما يُرفَض من الآخر، مؤكَّد بفشل اختبار حي** | **P1** |
| **Information Disclosure (رسائل الخطأ)** | **ادعاء "رسالة موحَّدة لكل الأخطاء" غير صحيح فعليًا لمسار استدعاء حقيقي — مؤكَّد بفشل اختبار حي** | **P1** |
| Sensitive Logging | آمن — لا Token/Secret في أي استدعاء تسجيل عبر كل الملفات المراجَعة | — |
| Authentication Context Injection | آمن — `req.auth` يُبنى فقط من نتيجة `verifyAccessToken`، لا حقن خارجي ممكن | — |
| **Fail-Fast عند الإقلاع (JWT Config)** | **مفقود — `env.ts` لا يعرف `JWT_SECRET`/`JWT_ACCESS_EXPIRES_IN`/`JWT_ALGORITHM` إطلاقًا، ويُعامل `JWT_ISSUER`/`JWT_AUDIENCE` كاختياريَين خلافًا لما تشترطه `loadJwtConfiguration` فعليًا** | P2 (هذا هو الجذر المباشر لعطلي P1 أعلاه) |
| `.env.example` غير مُحدَّث بالمتغيرات الجديدة | فجوة توثيقية | P3 |

## 9. Tests Review

الاختبارات الأربعة الجديدة (`access-token-builder.test.ts`, `access-token-validation.test.ts`, `authentication-middleware.test.ts`, `auth-me.test.ts`) **حقيقية وليست وهمية** — كل واحد يغطي سيناريوهات إيجابية وسلبية فعلية بتأكيدات دقيقة، ولكل Workflow اختباره المستقل كما هو مطلوب. جودتها عالية (مثال: 8 حالات فشل مختلفة في اختبار التحقق وحده).

**❌ لكن مراجعة الاختبارات كشفت العطلين الرئيسيين في هذا التقرير**: عند تشغيل الحزمة الكاملة (وليس فقط الاختبارات الجديدة المركَّزة كما فعلت التقارير الفردية)، **ظهر انحدار حقيقي في اختبارين موجودين مسبقًا وكانا ناجحين قبل هذه المرحلة** (`auth-module.test.ts`, `foundation.test.ts`). هذا يؤكد نمطًا مُلاحَظًا بشكل متكرر عبر هذه السلسلة الكاملة من المراجعات: **الاعتماد على تشغيل الاختبارات المركَّزة فقط (`test -- tests/access-token-*.test.ts`) بدل الحزمة الكاملة يُخفي انحدارات حقيقية في التكامل بين المكوِّنات.** كل تقرير من التقارير الخمسة يذكر صراحة أنه استخدم اختبارات مركَّزة كـ"نطاق القبول"، وأن الحزمة الكاملة "غير ذات صلة" — وهذا بالضبط ما سمح لهذين العطلين بالمرور دون اكتشاف.

## 10. Commands Review

نُفِّذت جميعها فعليًا:

| الأمر | Exit Code | ملاحظة |
|---|---|---|
| `npm ci` | 0 | نجح |
| `npm run typecheck` | 0 | نجح |
| `npm run lint` | 0 | نجح (نفس فحص TypeScript كباقي المشروع) |
| `npm run test` (الحزمة الكاملة) | **1** | **60 اختبارًا: 56 ناجح، 3 فاشلة، 1 مُتخطَّى بأمان.** فشلان جديدان مباشران بهذه المرحلة (`auth-module.test.ts`'s disabled-me-workflow، `foundation.test.ts`'s JWT algorithm test) — **هذان ضمن نطاق طبقة JWT ويُحتسبان كعيوب فيها مباشرة**، وليسا فشلًا بيئيًا. الفشل الثالث (`auth-module.test.ts`'s login route safety) هو نفس الفشل البيئي الموثَّق في كل مراجعة سابقة (Docker/PostgreSQL غير متاح) — **هذا فقط لا يُحتسب كعيب في هذه المرحلة**. |
| `npm run build` | 0 | نجح |

## 11. Remaining Findings

**P1 (تمنع الاعتماد):**

1. نظاما JWT متوازيان ومتعارضان في `jwt.ts` (`issueAccessToken` القديمة لا تزال مُصدَّرة وتُنتج توكنات بلا `jti`، بينما `verifyAccessToken` الجديدة تشترط `jti` إلزاميًا) — أثبتُّ حيًا أن هذا يكسر مسارًا كان يعمل سابقًا.
2. `verifyAccessToken` لا تُعالِج فعليًا كل مسارات الفشل ضمن الرسالة الموحَّدة المُدَّعاة — أخطاء تهيئة الإعدادات (عند الاعتماد على القيمة الافتراضية للمعامل) تتسرَّب خامة، مؤكَّد بفشل اختبار حي.

**P2 (غير حاجبة بذاتها، لكنها الجذر المباشر للعطلين أعلاه):**

3. غياب تحقق Fail-Fast عند إقلاع التطبيق لإعدادات JWT الجديدة (`JWT_SECRET`, `JWT_ACCESS_EXPIRES_IN`, `JWT_ALGORITHM` غائبة تمامًا عن `env.ts`؛ `JWT_ISSUER`/`JWT_AUDIENCE` اختياريان فيه رغم كونهما إلزاميين فعليًا في `loadJwtConfiguration`).

**P3:**

4. `.env.example` لم يُحدَّث بالمتغيرات الجديدة (`JWT_SECRET`, `JWT_ACCESS_EXPIRES_IN`, `JWT_ALGORITHM`).

## 12. Final Decision

`JWT REVIEW: REJECTED`

كل مكوِّن من مكوِّنات طبقة JWT سليم بجودة عالية **عند اختباره بمعزل عن غيره**، وهذا ما تُظهره التقارير الخمسة بدقة ضمن نطاقها الضيق. لكن التكامل الفعلي بين هذه المكوِّنات — وتحديدًا وجود نظامي JWT متوازيين ومتعارضين في نفس الملف — **يكسر فعليًا اختبارين كانا ناجحين قبل هذه المرحلة**، وهو نمط مطابق تمامًا لما وُجد ثلاث مرات متتالية في مراجعات Login Core السابقة (وحدات مبنية بشكل صحيح بمعزلها، لكن التكامل النهائي بينها غير مُتحقَّق منه فعليًا). وفق قاعدة القرار الصريحة لهذا التكليف ("REJECTED إذا وجدت أي P0 أو P1")، ووجود ملاحظتين P1 مباشرتين ومؤكَّدتين بتشغيل حي فعلي للاختبارات، لا يجوز الاعتماد. لا تبدأ Refresh Tokens قبل: (أ) إزالة `issueAccessToken`/النظام القديم بالكامل من `jwt.ts` أو توحيده مع `createAccessToken` بحيث ينتج توكنات متوافقة دائمًا، (ب) نقل `loadJwtConfiguration()` إلى تحقق Fail-Fast عند إقلاع التطبيق (ضمن `env.ts` أو مكافئ يُستدعى عند بدء التشغيل)، (ج) ضمان أن كل مسارات فشل `verifyAccessToken` — بما فيها فشل تحميل الإعدادات نفسها — تُعالَج ضمن الرسالة الموحَّدة كما تدَّعي الوثائق، ثم إعادة تشغيل الحزمة الكاملة للاختبارات (وليس فقط المجموعات المركَّزة) للتأكد من عدم وجود انحدار آخر.
