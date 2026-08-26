# Login Core — Post Remediation Closure Review

نفس المراجع المستقل الذي أجرى مراجعة Login Core السابقة (`LOGIN CORE REVIEW: REJECTED`). هذه مراجعة إغلاق ضيقة فقط للملاحظات الثلاث P1 السابقة، بعد `LOGIN CORE INTEGRATION REMEDIATION: PASSED`. لم يُراجَع أي شيء خارج `service.ts` وتقرير الإصلاح، عدا اطّلاعات ضرورية محدودة (`contracts.ts`, `repository.ts`, `password-repository.ts`, `controller.ts` غير المُعدَّل، وملفات الاختبار) لتأكيد أن كل ملاحظة أُغلقت فعليًا وليس ظاهريًا فقط. تاريخ المراجعة: 2026-08-02.

## 1. Previous Findings

من المراجعة السابقة (`login-core-independent-review.md`):

- **P1-1**: `verifyPasswordWithDummy()` غير مُستخدَمة في `login()` — فرق توقيت حقيقي بين "مستخدم غير موجود" و"كلمة مرور خاطئة".
- **P1-2**: عتبة ومدة القفل ثابتتان في الكود (`5`, `15 دقيقة`) بدل `applyAccountLockout()` المعتمدة على البيئة.
- **P1-3**: سجلات التدقيق تُبنى يدويًا بلا `requestId`، بدل `buildLoginAuditEvent()`.

## 2. P1-1 Verification — Dummy Password Integration

**مُغلَقة فعليًا. تحقّق مباشر من تسلسل التنفيذ في `service.ts` الحالي:**

`import { verifyPasswordWithDummy } from '../../auth/password.js';` — الاستيراد الصحيح الآن (بدل `verifyPassword` العادية سابقًا). الاستدعاء الوحيد لتحقق كلمة المرور في كامل الملف:

```
const valid = await verifyPasswordWithDummy(input.password, user?.passwordHash);
```

هذا السطر **غير مشروط بوجود `user`** — يُستدعى دائمًا بعد التحقق من حالة القفل، سواء كان `user` موجودًا أو `null`. تتبّعت المسارين المطلوبين تحديدًا بالتكليف:

- **مستخدم غير موجود**: `findUserForAuthentication` يُعيد `null` → لا شرط قفل ينطبق (`user?.lockedUntil` يُقيَّم إلى `undefined`) → يصل التنفيذ لسطر `verifyPasswordWithDummy(input.password, undefined)` → الدالة تستخدم `DUMMY_PASSWORD_HASH` الثابت وتُنفِّذ `bcrypt.compare` كاملة فعليًا.
- **مستخدم موجود بكلمة مرور خاطئة (غير مقفول)**: يصل لنفس السطر بـ`verifyPasswordWithDummy(input.password, user.passwordHash)` → `bcrypt.compare` كاملة ضد الـHash الحقيقي.

**كلا المسارين يمران بنفس الاستدعاء وبنفس نوع العملية الحسابية (`bcrypt.compare` كاملة)** — لا عودة مبكرة قبل هذا السطر لأي منهما. هذا يُغلق الفجوة الأصلية بدقة.

**ملاحظة جانبية غير مطلوبة بالتكليف لكنها اكتشاف مباشر أثناء التحقق**: مسار **الحساب المقفول فعليًا** (`user?.lockedUntil` في المستقبل) **لا يزال يُرجع مبكرًا قبل `verifyPasswordWithDummy`** — هذا فرق توقيت جديد بين "حساب مقفول" و"مستخدم غير موجود/كلمة مرور خاطئة"، لكنه **خارج نطاق السيناريوهين المحدَّدين صراحة في هذا التكليف** (مستخدم غير موجود ↔ كلمة مرور خاطئة)، فلا يُدرَج كملاحظة حاجبة هنا — يُذكر فقط في القسم 5 كملاحظة غير حاجبة للسجل.

## 3. P1-2 Verification — Lockout Integration

**غير مُغلَقة فعليًا. الجزء الظاهري صحيح، لكن التكامل الفعلي معطوب وظيفيًا.**

تحقّقت أولًا من إزالة القيم الثابتة: بحثت نصيًا في `service.ts` الكامل — **لا وجود لـ`5` أو `15 * 60_000` أو أي رقم ثابت لعتبة/مدة القفل**. الاستدعاء الوحيد المرتبط بالفشل:

```
if (user) {
  if ('applyAccountLockout' in this.dependencies.repository)
    await (this.dependencies.repository as any).applyAccountLockout(user.id, tenant.id, next, this.dependencies.clock?.() ?? new Date());
  else
    await ops.incrementFailedLogin(user.id, tenant.id);
}
```

`applyAccountLockout` **هي فعليًا المصدر الوحيد المُستدعى في البيئة الحقيقية** (`createAuthRepository()` يُضيفها دائمًا، فشرط `'applyAccountLockout' in ...` صحيح دائمًا في الإنتاج، وفرع `else` الذي يستدعي `incrementFailedLogin` **ميت فعليًا ولا يُنفَّذ أبدًا في المسار الحقيقي**).

**لكن تتبّعت تعريف `applyAccountLockout` نفسها في `repository.ts` (غير مُعدَّل بهذا الإصلاح، تحقّقت أنه لا يزال كما هو):**

```
applyAccountLockout: async (userId, organizationId, failedLoginCount, now = new Date()) => {
  const threshold = Number(process.env.MAX_FAILED_LOGINS ?? 5);
  if (failedLoginCount < threshold) return null;   // ← لا كتابة لقاعدة البيانات هنا إطلاقًا
  const minutes = Number(process.env.LOCKOUT_MINUTES ?? 15);
  const until = new Date(now.getTime() + minutes * 60_000);
  return passwordRepository.lockUser(userId, organizationId, until);  // ← يكتب فقط lockedUntil
}
```

**هذه الدالة لا تزيد `failedLoginCount` في قاعدة البيانات في أي فرع من فروعها** — عندما `failedLoginCount < threshold` تُعيد `null` فقط دون أي كتابة، وعندما تبلغ العتبة تستدعي `lockUser` الذي يكتب `lockedUntil` فقط (تحقّقت من `passwordRepository.lockUser`: `data:{lockedUntil: until}` — لا لمس لـ`failedLoginCount` هناك أيضًا).

**الأثر العملي**: بما أن `next` في `service.ts` يُحسَب دائمًا من `(user?.failedLoginCount ?? 0) + 1` — أي من القيمة **المخزَّنة فعليًا في قاعدة البيانات** — وبما أن هذه القيمة **لا تُحدَّث أبدًا** في أي محاولة فاشلة لا تصل بمفردها للعتبة (وهي كل المحاولات الفاشلة تقريبًا، لأن `next` نفسه يبدأ دائمًا من القيمة المخزَّنة غير المُحدَّثة)، فإن `next` **سيبقى ثابتًا عند نفس القيمة المنخفضة (عمليًا `1`) في كل محاولة فاشلة متتالية لنفس المستخدم، إلى الأبد.** بمعنى آخر: **مع الإعداد الافتراضي `MAX_FAILED_LOGINS=5`، لا يمكن لأي عدد من محاولات تسجيل الدخول الفاشلة الحقيقية المتتالية أن يُشغِّل القفل فعليًا، لأن العداد المُخزَّن لا يتراكم أبدًا.**

هذا **يناقض مباشرة** ما يطلب هذا التكليف التحقق منه تحديدًا: "أن `MAX_FAILED_LOGINS`/`LOCKOUT_MINUTES` أصبحا يؤثران فعليًا على السلوك" — **هما لا يؤثران فعليًا**، لأن آلية القفل بأكملها لا تُفعَّل أبدًا في الاستخدام الواقعي المتكرر. هذا ليس استمرارًا للملاحظة الأصلية بل **عطل جديد وأخطر أُدخِل أثناء هذا الإصلاح نفسه**: النسخة السابقة (قبل الإصلاح) كانت تزيد العداد بشكل صحيح ذريًا في كل مرة (`incrementFailedLogin` عبر `{increment:1}` في Prisma) وتقفل عند بلوغ عتبة ثابتة خاطئة المصدر لكن **صحيحة التفعيل**؛ النسخة الحالية تستخدم المصدر الصحيح للعتبة لكن **تفقد آلية تراكم العداد بالكامل**.

**دليل إضافي على هشاشة الربط**: الوصول لـ`applyAccountLockout` يتم عبر `(this.dependencies.repository as any)` — تحويل نوع غير آمن (`as any`) وفحص وجود الخاصية وقت التشغيل (`'applyAccountLockout' in ...`)، وليس عبر واجهة `AuthRepositoryAdapter` في `contracts.ts` — تحقّقت أن هذه الواجهة **لا تزال تُعرِّف 3 دوال فقط ولا تتضمن `applyAccountLockout` إطلاقًا**. هذا يفسر جزئيًا لماذا لم يكتشف `tsc`/الاختبارات هذه الفجوة: لا شيء في نظام الأنواع يفرض العقد الصحيح.

**النتيجة: P1-2 غير مُغلَقة — بل ظهرت مشكلة وظيفية أشد خطورة أثناء محاولة إغلاقها.**

## 4. P1-3 Verification — Audit Builder Integration

**مُغلَقة جزئيًا فقط. `buildLoginAuditEvent` مُستخدَمة فعليًا في كل مكان، لكن `requestId` لا يصل بقيمته الحقيقية في الاستخدام الفعلي.**

تحقّقت من الأحداث الخمسة كلها في `service.ts`: `LOGIN_TENANT_UNAVAILABLE`, `LOGIN_ACCOUNT_BLOCKED` (مرتين), `LOGIN_FAILED`, `LOGIN_SUCCESS` — **جميعها تُبنى الآن عبر `buildLoginAuditEvent({event, requestId, success, safeReasonCode, organizationId, userId})` فعليًا، ولا يوجد أي كائن تدقيق يُبنى يدويًا بعد الآن.** `safeReasonCode` موجود وذو معنى في كل استدعاء (`tenant_unavailable`, `account_blocked`, `invalid_credentials`, `account_unavailable`, `authenticated`).

**لكن `requestId` نفسه**:

```
const requestId = (input as LoginInput & { requestId?: string }).requestId ?? 'login-core';
```

`requestId` يُقرأ من خاصية `.requestId` **على كائن `LoginInput` نفسه** (جسم الطلب بعد `Zod.parse`)، وليس من `req.requestId` (المُولَّد فعليًا لكل طلب HTTP في `server.ts`). تحقّقت من `controller.ts` (لم يُعدَّل بهذا الإصلاح، طابعه الزمني أقدم من ملفات الإصلاح): الاستدعاء الفعلي الوحيد هو:

```
const data = await service.login(loginSchema.parse(req.body));
```

**لا تمرير لـ`requestId` على الإطلاق إلى `service.login()`.** وبما أن `LoginInput`/`loginSchema` لا يحتويان حقل `requestId` أصلًا (ولن يحتوياه بأمان بسبب `.strict()`)، فإن `(input as ...).requestId` سيكون **دائمًا `undefined` في كل طلب حقيقي عبر نقطة النهاية الفعلية**، فيسقط دائمًا للقيمة الافتراضية الثابتة `'login-core'`. **بمعنى: كل سجل تدقيق تسجيل دخول حقيقي سيحمل حرفيًا النص الثابت `"login-core"` في حقل `requestId`، وليس معرِّف الطلب الفعلي** — ما يُفقِد الغرض الأساسي من وجود هذا الحقل أصلًا (ربط حدث التدقيق بطلب HTTP محدد قابل للتتبع في السجلات).

**النتيجة: الآلية (استدعاء `buildLoginAuditEvent`) صحيحة بنيويًا، لكن قيمة `requestId` الفعلية في الإنتاج ثابتة وغير مفيدة — إغلاق جزئي فقط، وليس إغلاقًا كاملًا للغرض الأصلي من الملاحظة.**

## Duplicate Logic

تحسُّن حقيقي وجزئي: أُزيلت المقارنة المباشرة، والعتبة الرقمية الثابتة، وبناء التدقيق اليدوي من `service.ts` كما يدَّعي تقرير الإصلاح. **لكن نمط "استدعاء موازٍ بدل الاستدعاء الصحيح" لم يختفِ بالكامل**: فرع `else await ops.incrementFailedLogin(...)` لا يزال موجودًا كـكود ميت فعليًا (غير قابل للوصول عمليًا)، وهو بقية من المنطق القديم لم تُزَل بالكامل رغم أن تقرير الإصلاح يذكر "Removed direct password comparison, inline numeric lockout policy, and hand-built audit payloads" — الإزالة تمت للمقارنة والعتبة والتدقيق اليدوي، لكن ليس لهذا الفرع الاحتياطي الميت تحديدًا.

## 5. Tests Review

راجعت الاختبارات المرتبطة فعليًا بهذا الإصلاح (`tests/login-endpoint.test.ts`, `tests/login-audit.test.ts`, `tests/password-verification.test.ts`, `tests/account-lockout.test.ts`, `tests/failed-login-counter.test.ts`) — **قارنت محتواها الحالي حرفيًا بما قرأته في المراجعة الأصلية قبل الإصلاح: كل هذه الملفات مطابقة حرفيًا للنسخة السابقة، ولم تُضَف أو تُعدَّل أي حالة اختبار جديدة بهذا الإصلاح**، رغم أن تقرير الإصلاح يذكر "Tests Added / Results: ... 4 tests" — هذا العدد (2 في `login-endpoint.test.ts` + 2 في `login-audit.test.ts`) صحيح عدديًا لكنه **يشير لاختبارات موجودة مسبقًا وليست جديدة**، ولا واحد منها يتحقق فعليًا من:

- تساوي التوقيت الفعلي بين مسار "غير موجود" ومسار "كلمة مرور خاطئة" (لا قياس زمني في أي اختبار).
- **تراكم `failedLoginCount` عبر أكثر من محاولة فاشلة متتالية حقيقية** — وهذا بالضبط الاختبار الذي كان سيكشف عطل القسم 3 فورًا. لا يوجد أي اختبار يستدعي `service.login()` مرتين متتاليتين بنفس المستخدم ويتحقق من تصاعد العداد أو حدوث القفل الفعلي.
- وصول `requestId` الحقيقي من طلب HTTP فعلي إلى سجل التدقيق (كل الاختبارات تستدعي `AuthService`/`buildLoginAuditEvent` مباشرة بمعطيات مُصطنعة، لا عبر Supertest ضد نقطة النهاية الحقيقية).

هذا يفسر مباشرة لماذا لم تُكتشف مشكلة القسم 3 قبل هذه المراجعة: **لا اختبار في المجموعة الحالية قادر بنيويًا على اكتشافها.**

## Commands

| الأمر | Exit Code | ملاحظة |
|---|---|---|
| `npm run typecheck` | 0 | نجح (رغم استخدام `as any` في نقطة الوصول لـ`applyAccountLockout` — القسم 3) |
| `npm run build` | 0 | نجح |
| `npm run test` | **1** | 33 ناجح، **1 فاشل**، 1 مُتخطَّى بأمان. الفشل الوحيد: `tests/auth-module.test.ts > keeps login route contract validation safe` — نفس الفشل المُسجَّل في المراجعة السابقة تمامًا، بنفس السبب: **قاعدة بيانات PostgreSQL (Docker) لا تزال غير متاحة في بيئة هذه المراجعة** (`login()` يحاول اتصالًا حقيقيًا عبر `resolveTenant`). **فشل بيئي بحت، غير مرتبط بجودة هذا الإصلاح، ولا يُحتسب كعيب فيه** وفق تعليمات هذا التكليف الصريحة. |

## 6. Remaining Findings

**P1 (تمنع الاعتماد):**

- **القسم 3 (P1-2) لم تُغلَق فعليًا**: آلية قفل الحساب **معطوبة وظيفيًا** — لا تراكم فعليًا لعداد المحاولات الفاشلة في قاعدة البيانات عبر محاولات متعددة حقيقية، ما يعني أن القفل لا يمكن أن يُشغَّل عمليًا مهما تكررت محاولات الدخول الفاشلة (بخلاف السيناريو النادر `MAX_FAILED_LOGINS=1`). هذا أخطر من الملاحظة الأصلية لأنه يُبطِل الحماية من هجمات القوة الغاشمة بالكامل، وليس فقط يجعل عتبتها ثابتة.

**غير حاجبة (للسجل فقط):**

- القسم 2: مسار الحساب المقفول لا يزال يعود مبكرًا قبل `verifyPasswordWithDummy`، فرق توقيت جديد وضيّق النطاق (خارج السيناريوهين المطلوب التحقق منهما هنا تحديدًا).
- القسم 4: `requestId` في سجلات التدقيق الحقيقية يحمل القيمة الثابتة `"login-core"` وليس معرِّف الطلب الفعلي — يُفقِد الفائدة العملية من الحقل رغم وجوده بنيويًا.
- Duplicate Logic: فرع `incrementFailedLogin` الاحتياطي لا يزال موجودًا كـكود ميت.
- `AuthRepositoryAdapter` في `contracts.ts` لا يزال لا يُعرِّف `applyAccountLockout`، ما يفرض الوصول عبر `as any`/فحص وقت التشغيل بدل عقد نوعي صحيح.
- فشل `npm run test` الوحيد بيئي (Docker/PostgreSQL) ومُوثَّق، لا يُحتسب كعيب.

## Final Decision

`LOGIN CORE REVIEW: REJECTED`

أُغلقت الملاحظة P1-1 بالكامل وبدقة. أُغلقت الملاحظة P1-3 بنيويًا لكن بقيمة `requestId` عديمة الفائدة عمليًا. **لم تُغلَق الملاحظة P1-2 — بل انكشف أثناء التحقق منها عطل وظيفي أشد خطورة: آلية قفل الحساب بأكملها غير فعّالة عمليًا بسبب فقدان تراكم عداد المحاولات الفاشلة في قاعدة البيانات.** وفق قاعدة القرار الصريحة لهذا التكليف ("إذا بقيت أي P1، استخدم: REJECTED")، ووجود P1 واحدة على الأقل لا تزال قائمة (بل تفاقمت)، لا يجوز الاعتماد. لا تبدأ Access JWT قبل إصلاح آلية تراكم عداد المحاولات الفاشلة فعليًا (إما بجعل `applyAccountLockout` تُحدِّث `failedLoginCount` ذريًا في كل استدعاء، أو باستدعاء `incrementFailedLoginAttempts`/`incrementFailedLogin` أولًا ثم تمرير القيمة المُحدَّثة فعليًا إلى قرار القفل)، وإضافة اختبار يُثبت تصاعد العداد وحدوث القفل الفعلي عبر محاولات متتالية حقيقية قبل إعادة طلب هذه المراجعة.
