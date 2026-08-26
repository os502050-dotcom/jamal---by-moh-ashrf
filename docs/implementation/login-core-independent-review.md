# Login Core — Independent Architectural Closure Review

مراجع مستقل تمامًا عن الجهة المنفذة (Principal Identity Architect / Principal Application Security Engineer / Principal Backend Architect / Senior PostgreSQL Architect / Express-TypeScript Reviewer). هذه مراجعة إغلاق فقط، لا تنفيذ. كل نتيجة أدناه مبنية على قراءة الكود الفعلي الكامل لكل ملف ذي صلة، ومطابقته مباشرة بمحتوى ملفات الاختبار الفعلية، وتنفيذ حي لسلسلة أوامر التحقق الكاملة — وليست نقلًا عن التقارير السبعة. تاريخ المراجعة: 2026-08-02.

## 1. Executive Summary

Login Core يحتوي بنية معمارية سليمة على مستوى الطبقات (Controller نظيف، Repository بلا منطق أعمال، Schemas صارمة، عقد استجابة موحَّد)، وقد تحققت مباشرة من أن كل مرحلة من المراحل السبع بُنيت بجودة عالية **كوحدة معزولة**: عزل المؤسسة (Slug ثم Alias، بلا تطابق جزئي، استبعاد صريح للمحذوف/غير النشط)، البحث عن المستخدم (Tenant Scoped بالكامل)، دالة التحقق من كلمة المرور مع Dummy Hash، عداد المحاولات الفاشلة الذري، منطق القفل المعتمد على البيئة، ومُنشئ سجل تدقيق آمن ومُصفَّى — **كل هذه الوحدات مبنية بشكل صحيح ومختبرة بنجاح بمعزل عن بعضها.**

**لكن الاكتشاف الأهم في هذه المراجعة**: عند تتبع `AuthService.login()` الفعلي في `service.ts` سطرًا بسطر، اكتشفت **نمطًا متكررًا ثلاث مرات**: كل واحدة من ثلاث حمايات جوهرية بُنيت واختُبرت بنجاح في مرحلتها المعزولة، لكن **لا يستدعيها Login Flow الفعلي إطلاقًا** — بل يُعيد `service.ts` تنفيذ منطق موازٍ ومُبسَّط (وأحيانًا خاطئ) داخليًا بدلًا منها:

1. **`verifyPasswordWithDummy`** (حماية التوقيت/Enumeration) موجودة ومختبرة، لكن `login()` يستخدم `verifyPassword` العادية فقط، بل ولا يستدعي أي دالة تحقق كلمة مرور إطلاقًا في مسار "المستخدم غير موجود" (عودة مبكرة قبل أي استدعاء Bcrypt) — **ثغرة توقيت حقيقية لتعداد المستخدمين**.
2. **`applyAccountLockout`** (يقرأ `MAX_FAILED_LOGINS`/`LOCKOUT_MINUTES` من البيئة) موجودة ومختبرة، لكن `login()` يستخدم قيمًا ثابتة `5` محاولات و`15` دقيقة مباشرة في الكود — **متغيرات البيئة المخصصة لهذا الغرض بلا أي أثر فعلي على سلوك القفل الحقيقي**.
3. **`buildLoginAuditEvent`** (يبني سجل تدقيق مُصفَّى يتضمن `requestId`) موجودة ومختبرة، لكن `login()` يبني كائنات تدقيق يدوية مباشرة **بلا `requestId` إطلاقًا** في أي من الأحداث الخمسة.

هذا نمط معماري متكرر وليس خطأً معزولًا: التقارير الفردية السبعة صحيحة فيما تصفه عن **وحدتها المعزولة**، لكنها تُعطي انطباعًا غير دقيق بأن هذه الحمايات **فعّالة فعليًا أثناء تسجيل الدخول** — وهي ليست كذلك.

**القرار: `LOGIN CORE REVIEW: REJECTED`** — وفق قاعدة القرار الصريحة في هذا التكليف ("REJECTED إذا وجدت P0 أو P1")، ووجدت ثلاث ملاحظات P1 مباشرة ومؤكَّدة بالكود والاختبارات معًا.

## 2. Files Reviewed

التقارير السبعة كاملة. الكود: كل ملفات `server-v2/src/modules/auth/` (`service.ts`, `repository.ts`, `contracts.ts`, `types.ts`, `controller.ts`, `errors.ts`, `schemas.ts`, `routes.ts`, `index.ts`)، `server-v2/src/auth/` (`password.ts`, `jwt.ts`, `secure-random.ts`, `types.ts`)، `server-v2/src/repositories/tenant-repository.ts`, `password-repository.ts`, و`server-v2/src/repositories/` عمومًا، `server-v2/src/services/audit.ts`، `server-v2/src/middleware/` (`auth.ts`, `errors.ts`, `http-error.ts`, `rateLimit.ts`)، وكل ملفات `server-v2/tests/` ذات الصلة (14 ملفًا، بما فيها `login-endpoint.test.ts`, `account-lockout.test.ts`, `password-verification.test.ts`, `failed-login-counter.test.ts`, `tenant-resolution.test.ts`, `user-lookup.test.ts`, `login-audit.test.ts`, `auth-module.test.ts`).

## 3. Architecture Review

- **ترتيب Login Flow منطقي**: Tenant → User → Lockout Check → Password → Status Check → Success. تسلسل صحيح أمنيًا (لا يكشف عن وجود المستخدم قبل التحقق من المؤسسة، ولا يتحقق من كلمة المرور لحساب مقفول).
- **فصل المسؤوليات على مستوى الطبقات سليم**: `controller.ts` يتحقق من الصحة فقط ويُفوِّض، `repository.ts` بيانات فقط بلا قرار، `service.ts` هو مركز القرار كما يجب.
- **لا Circular Dependencies**: تدفق أحادي الاتجاه، `tsc`/`build` نجحا بلا تحذير.
- **❌ لا Duplicate Logic — غير محقَّق. هذا أهم اكتشاف في المراجعة كاملة**: ثلاث حالات مؤكَّدة (تفصيل كامل في الأقسام 6، 8، 9) حيث يُعيد `service.ts` تنفيذ منطق مواز لدوال مُختبرة ومبنية خصيصًا لنفس الغرض، بدل استدعائها.
- **❌ Dead Code موجود (تأكيد إضافي وليس السبب الرئيسي للقرار)**: الشرط `tenant.status !== 'ACTIVE'` في `service.ts` غير قابل للوصول فعليًا — `tenantRepository.resolveOrganization`/`findOrganizationBySlug`/`findOrganizationByAlias` كلها تُصفِّي بالفعل على `status: 'ACTIVE'` ضمن استعلام Prisma نفسه (`const active = {deletedAt:null, status:'ACTIVE'}` مُدمَجة في كل `where`)، فلا يمكن لكائن `tenant` غير Null أن يحمل حالة غير `ACTIVE` أصلًا.

## 4. Tenant Resolution Review

قراءة `tenant-repository.ts` كاملة تؤكد كل ادعاءات `tenant-resolution-report.md` بدقة:

- **البحث بالـSlug أولًا ثم Legacy Alias**: ✅ `resolveOrganization` يجرِّب `findFirst` بالـSlug أولًا؛ إن لم يجد يجرِّب Alias.
- **التطبيع صحيح**: ✅ `normalize()` يُطبِّق `trim().toLowerCase()` على كل معرِّف قبل أي استعلام.
- **لا Partial Match**: ✅ كل الاستعلامات `findFirst` بمساواة تامة (`slug: identifier`, `legacyAlias: identifier`) — لا `contains`/`startsWith`/Regex.
- **Deleted Organization مرفوضة**: ✅ `deletedAt: null` ضمن `active` المُدمَجة في كل استعلام.
- **Inactive Organization مرفوضة**: ✅ `status: 'ACTIVE'` ضمن نفس الكائن `active`.
- **لا Trust لـ`organizationId` من العميل**: ✅ `loginSchema` لا يحتوي حقل `organizationId` إطلاقًا، و`.strict()` يرفض أي محاولة حقنه (مؤكَّد حيًا في مراجعة سابقة لنفس هذا المسار).

لا ملاحظات على هذه المرحلة.

## 5. User Lookup Review

- **البحث Tenant Scoped ويعتمد على `organizationId`**: ✅ `findUserForAuthentication(organizationId, email)` في `repository.ts` يستخدم `where: {organizationId, email: normalizedEmail, deletedAt: null}` — `organizationId` جزء أصيل من شرط الاستعلام، وليس فلترة لاحقة على نتيجة عامة.
- **البريد يتم Normalize**: ✅ `email.trim().toLowerCase()` مع رفض القيم الفارغة أو الأطول من 320 حرفًا قبل أي استعلام.
- **لا Global Lookup**: ✅ مؤكَّد بالكود وباختبار مخصص (`user-lookup.test.ts`: `expect(repo.findUserByEmail).toBeUndefined()`).
- **لا Cross Tenant Access**: ✅ نتيجة مباشرة لكون `organizationId` جزءًا من شرط `where` نفسه، لا يمكن لسجل من مؤسسة أخرى المطابقة.
- **البيانات المرجعة محدودة**: ⚠️ محدودة لكن **⚠️ تتضمن `passwordHash` كحقل داخل `SafeUser`** — تفصيل في القسم 11 (ليس تسريبًا فعليًا اليوم، لكنه فجوة تصميم في النوع نفسه).

## 6. Password Verification Review

- Password Hasher الرسمي (`bcrypt` عبر `hashPassword`/`verifyPassword`) مستخدم فعليًا. **لا مقارنة نصية** في أي مكان.
- **Dummy Hash موجود فعليًا في `password.ts`**: `verifyPasswordWithDummy(password, hash)` يستخدم `DUMMY_PASSWORD_HASH` ثابتًا (قيمة Bcrypt وليست نصًا صريحًا) عند غياب الـHash، ويستدعي `bcrypt.compare` الحقيقي دائمًا — **مبني بشكل صحيح تمامًا ومختبر بنجاح** (`password-verification.test.ts`).
- **❌ لكن `service.ts` لا يستدعي `verifyPasswordWithDummy` إطلاقًا** — السطر `import { verifyPassword } from '../../auth/password.js';` يستورد الدالة العادية فقط، ولا وجود لـ`verifyPasswordWithDummy` في كامل ملف `service.ts` (تحقّقت بالبحث النصي المباشر).
- **❌ الأخطر: مسار "المستخدم غير موجود" لا يستدعي أي دالة تحقق كلمة مرور إطلاقًا**: السطر `if (!user || !user.passwordHash) { ...; return generic(); }` هو عودة مبكرة **قبل** سطر `const valid = await verifyPassword(...)` بثلاثة أسطر. عمليًا: طلب بمستخدم غير موجود لا يُنفِّذ أي عملية Bcrypt (سريع جدًا، أقل من مللي ثانية)، بينما طلب بمستخدم موجود وكلمة مرور خاطئة يُنفِّذ `bcrypt.compare` كاملة (600-1000+ مللي ثانية حسب قياسات هذه الجلسة نفسها لعمليات Bcrypt المماثلة). **هذا فرق توقيت حقيقي وقابل للقياس يكشف وجود/عدم وجود حساب بريد إلكتروني معيّن — بالضبط الثغرة التي صُمِّمت `verifyPasswordWithDummy` لمنعها، وهي غير مُفعَّلة في المسار الذي يحتاجها فعليًا.**
- **لا Password Logging**: ✅ مؤكَّد (لا استدعاء `console`/`logger` بكلمة مرور في `service.ts`/`password.ts`).
- **لا Password Hash في أي Response**: ✅ `LoginResult.user` لا يتضمن `passwordHash` (مُستبعد صراحة عند بناء كائن الإرجاع في نهاية `login()`).

## 7. Failed Login Counter Review

- **العداد يزيد فقط عند الفشل**: ✅ `ops.incrementFailedLogin(...)` يُستدعى فقط داخل فرع `if (!valid)`.
- **`lastFailedLoginAt` يتحدث**: ✅ (مؤكَّد من `passwordRepository.incrementFailedLogin`: `data:{failedLoginCount:{increment:1}, lastFailedLoginAt:new Date()}`).
- **لا يحدث للمستخدم غير الموجود**: ✅ العودة المبكرة تمنع الوصول لهذا الفرع أصلًا.
- **لا يحدث `lastLoginAt`**: ✅ يُحدَّث فقط في فرع النجاح النهائي عبر `updateLastLogin`.
- **لا ينشئ Session**: ✅ لا استدعاء لـ`sessionRepository` في كامل `login()`.
- **⚠️ ملاحظة معمارية**: `login()` لا يستدعي `repository.incrementFailedLoginAttempts` (الدالة المُغلَّفة صراحة والمُختبرة في `failed-login-counter.test.ts`) بل يستدعي `passwordRepository.incrementFailedLogin` مباشرة عبر مسار حقن تبعيات منفصل (`this.dependencies.passwordOps ?? passwordRepository`) — نفس نمط تجاوز الطبقة الموصوفة في الأقسام الأخرى، وإن كانت النتيجة الوظيفية هنا (الزيادة نفسها) صحيحة عمليًا.

## 8. Account Lockout Review

- `applyAccountLockout(userId, organizationId, failedLoginCount, now)` في `repository.ts` مبنية بشكل صحيح تمامًا: تقرأ `process.env.MAX_FAILED_LOGINS` (افتراضي 5) و`process.env.LOCKOUT_MINUTES` (افتراضي 15)، ولا تقفل إلا عند بلوغ العتبة، والمدة محسوبة من `now` المُمرَّرة/الحالية وليست ثابتة. **مبنية ومختبرة بنجاح بمعزل عن الاستخدام الفعلي.**
- **❌ لكن `login()` لا يستدعي `applyAccountLockout` إطلاقًا**. المنطق الفعلي داخل `service.ts` مباشرة:
  ```
  const next = (user.failedLoginCount ?? 0) + 1;
  if (next >= 5) { await ops.lockUser(user.id, tenant.id, new Date(Date.now() + 15 * 60_000)); ... }
  ```
  **العتبة `5` والمدة `15 * 60_000` (15 دقيقة) ثابتتان مباشرة في الكود، ولا علاقة لهما بـ`env.MAX_FAILED_LOGINS`/`env.LOCKOUT_MINUTES`** رغم أن هذين المتغيرين مُعرَّفان ومُتحقَّق منهما فعليًا في `env.ts` بالضبط لهذا الغرض. **تغيير قيمة `MAX_FAILED_LOGINS` أو `LOCKOUT_MINUTES` في بيئة التشغيل الفعلية لن يُغيِّر سلوك القفل الحقيقي إطلاقًا.**
- **لا يتحدد قبل الحد**: ✅ صحيح كمنطق (`>= 5`)، لكن مصدر الرقم `5` نفسه خاطئ كما سبق.
- **لا يوجد Lockout دائم**: ✅ دائمًا طابع زمني مستقبلي محدود، ليس `Infinity` أو ثابتًا دائمًا.
- **⚠️ Race Condition محتملة (P2)**: قرار "هل نقفل أم نزيد فقط" (`next >= 5`) يُبنى على قيمة `user.failedLoginCount` المُلتقطة في بداية الطلب (لقطة واحدة)، وليس على القيمة الذرية الحقيقية في قاعدة البيانات وقت اتخاذ القرار. طلبان فاشلان متزامنان لنفس المستخدم قد يقرآن نفس القيمة القديمة، فيحسب كلاهما `next` أقل من العتبة الفعلية بعد التزايد المزدوج، فلا يُشغِّل أيٌّ منهما القفل رغم أن العداد الذري في القاعدة تجاوز العتبة الحقيقية بالفعل. ليس تجاوزًا كاملًا (الطلب التالي سيكتشف القفل عبر القيمة المُحدَّثة)، لكنه ثغرة توقيت حقيقية تحت هجوم متوازٍ متعمَّد.

## 9. Login Audit Review

- الأحداث الخمسة المطلوبة **جميعها موجودة فعليًا في `login()`**: `LOGIN_SUCCESS`، `LOGIN_FAILED` (مرتين: مستخدم غير موجود، وكلمة مرور خاطئة)، `LOGIN_ACCOUNT_BLOCKED` (مرتين: قفل نشط، وحالة حساب غير `APPROVED`)، `LOGIN_LOCKOUT_TRIGGERED`، `LOGIN_TENANT_UNAVAILABLE`. ✅ تغطية كاملة للأحداث الخمسة.
- **لا Password/Hash/JWT/Token/Cookie/Authorization Header** في أي حمولة تدقيق — مؤكَّد بالقراءة المباشرة لكل استدعاء `audit.record(...)` في `login()`: الحمولات تحتوي فقط `success`/`reason` نصيَّين بسيطين.
- **❌ لكن `buildLoginAuditEvent` (المُختبرة والمُصمَّمة خصيصًا لهذه الأحداث الخمسة، وتتضمن `requestId` صراحة في تعريفها) لا تُستدعى إطلاقًا من `login()`**. الاستدعاءات الفعلية تبني كائنات يدوية مباشرة عبر `this.dependencies.audit?.record({action, entityType, organizationId, entityId, details:{success, reason}})`. **النتيجة: لا سجل تدقيق واحد من أحداث تسجيل الدخول الفعلية يحتوي `requestId`** — رغم أن تقرير `login-audit-report.md` نفسه يصف `requestId` كحقل أساسي في حمولة التدقيق. هذا يكسر إمكانية ربط أي حدث تدقيق بطلب HTTP محدد لاحقًا — فجوة حقيقية في تتبُّع الحوكمة، وليست مجرد تفصيل تجميلي.
- استخدام `reason` بدل `safeReasonCode` (اسم الحقل في `LoginAuditInput`) — اختلاف تسمية إضافي يؤكد عدم المرور عبر البنّاء المشترك.

## 10. Login Endpoint Review

- **يستخدم كل Workflows السابقة**: ⚠️ يستدعي `resolveTenant`/`findUserForAuthentication` بشكل صحيح، **لكن لا يستدعي `applyAccountLockout`/`isAccountLocked`/`buildLoginAuditEvent`/`verifyPasswordWithDummy`** كما فُصِّل أعلاه.
- **لا ينشئ JWT، لا ينشئ Session، لا ينشئ Cookie**: ✅ مؤكَّد — لا استيراد لـ`jwt.ts`/`sessionRepository`/`res.cookie` في `service.ts`/`controller.ts` لمسار `login`.
- **يعيد Temporary Response فقط**: ✅ `LoginResult = {authenticated:true, user:{id, organizationId, fullName, status, mustChangePassword}}` — لا حقول حساسة.
- **يستخدم Generic Credentials**: ✅ **جميع** مسارات الفشل الخمسة (مؤسسة غير متاحة، مستخدم غير موجود، حساب مقفول، كلمة مرور خاطئة، حساب غير معتمد) تنتهي بنفس الاستدعاء `generic()` الذي يرمي `AUTH_INVALID_CREDENTIALS`/401 موحَّدًا — لا فرق في **رمز الخطأ** بين الحالات (نقطة قوة حقيقية)، وإن كان فرق **التوقيت** لا يزال قائمًا (القسم 6).
- **يستخدم Request ID**: ✅ الاستجابة الناجحة تتضمن `meta.requestId` عبر `controller.ts`.
- **يستخدم Validation الصحيحة**: ✅ `loginSchema.parse(req.body)` قبل أي استدعاء للخدمة.

## 11. Security Review

| البند | الحالة | التصنيف |
|---|---|---|
| User Enumeration (رمز الخطأ) | آمن — رمز موحَّد لكل الحالات | — |
| **User Enumeration / Timing Differences (التوقيت الفعلي)** | **غير آمن — فرق توقيت حقيقي وقابل للقياس بين "مستخدم غير موجود" و"كلمة مرور خاطئة"** | **P1** |
| SQL Injection | غير وارد — Prisma بمعاملات مُجهَّزة في كل مكان، لا SQL خام | — |
| Cross Tenant Access | آمن — `organizationId` جزء أصيل من كل استعلام مستخدم | — |
| Mass Assignment | آمن — `.strict()` على `loginSchema`، `organizationId` غير معرَّف فيه | — |
| Sensitive Logging | آمن — لا كلمة مرور/Hash في السجلات أو التدقيق | — |
| Information Disclosure | آمن على مستوى الاستجابة (لا Hash/Token)، **لكن ناقص على مستوى سجل التدقيق (لا `requestId`)** | P2 (تدقيق) |
| Generic Errors | آمن — رمز موحَّد لكل فشل | — |
| **Fail Closed Behavior (القفل الفعلي)** | **العتبة والمدة الفعليتان غير مرتبطتين بضبط البيئة المخصص لهما** | **P1** |
| **سجل التدقيق (Requestid)** | **مفقود في كل حدث تسجيل دخول فعلي** | **P1** (يُصنَّف هنا P1 لأنه يمس نزاهة التدقيق التي يعتمد عليها القسم الحوكمي بالكامل لاحقًا، لا مجرد نقص توثيقي) |
| `SafeUser` يحمل `passwordHash` كحقل نوعي | لا تسريب فعلي اليوم، لكن تصميم خطر لاحقًا | P2 |
| Dead Code (`tenant.status`, `normalize()` raw Error) | لا خطر فعلي، لكنه يؤكد نمط عدم تكامل الطبقات | P3 |

## 12. Tests Review

اختبارات كل مرحلة **موجودة فعليًا وحقيقية وليست وهمية** — كل ملف اختبار (`tenant-resolution.test.ts`, `user-lookup.test.ts`, `password-verification.test.ts`, `failed-login-counter.test.ts`, `account-lockout.test.ts`, `login-audit.test.ts`) يحتوي تأكيدات (Assertions) فعلية ضد سلوك حقيقي، وليست `expect(true).toBe(true)` أو ما شابه.

**لكن الفجوة الجوهرية في التغطية**: كل اختبار مرحلة يختبر **دالة المستودع المعزولة بشكل مباشر** (مثال: `repo.applyAccountLockout`, `repo.incrementFailedLoginAttempts`, `buildLoginAuditEvent(...)`) — **لا يوجد اختبار واحد يتحقق من أن `AuthService.login()` فعليًا يستدعي هذه الدوال بالذات**. `login-endpoint.test.ts` يختبر `AuthService.login()` مباشرة لكن بـ`passwordOps`/`repository` مُصطنعة (Mock) بسيطة تتحقق فقط من "هل يعيد نجاحًا مؤقتًا بلا Token" و"هل يرفض بيانات اعتماد خاطئة برمز موحَّد" — **لا اختبار يتحقق من أن العتبة المستخدمة فعليًا هي `env.MAX_FAILED_LOGINS`، ولا اختبار يتحقق من أن سجل التدقيق يحتوي `requestId`، ولا اختبار يقيس التوقيت النسبي بين مستخدم موجود وغير موجود.** هذا بالضبط سبب عدم اكتشاف الثغرات الثلاث المذكورة أعلاه من قبل الاختبارات الموجودة رغم نجاحها جميعًا.

## 13. Command Review

نُفِّذت جميعها فعليًا من داخل `server-v2/`:

| الأمر | Exit Code | ملاحظة |
|---|---|---|
| `npm ci` | 0 | نجح |
| `npm run prisma:validate` | 0 | نجح |
| `npm run prisma:generate` | 0 | نجح |
| `npm run typecheck` | 0 | نجح |
| `npm run lint` | 0 | نجح |
| `npm run test` | **1** | **35 اختبارًا: 33 ناجح، 1 فاشل، 1 مُتخطَّى بأمان.** الفشل الوحيد: `tests/auth-module.test.ts > keeps login route contract validation safe` — يتوقع الحالة `401` أو `501` لكنه استلم فعليًا **`500`**. **السبب الجذري: قاعدة بيانات PostgreSQL المحلية (Docker) غير متاحة في بيئة هذه المراجعة تحديدًا** (تحقّقت مباشرة: `docker ps` يفشل بخطأ اتصال بمحرك Docker) — بما أن `login()` أصبح يتصل فعليًا بقاعدة البيانات عبر `tenantRepository`، فشل الاتصال يُنتج خطأ Prisma غير مُصنَّف يسقط للـFallback العام 500. **هذا فشل بيئي خارج نطاق منطق Login Core نفسه (تمامًا كمثال JWT غير المنفذ المذكور في التكليف)، وليس عيبًا في الكود** — لكنه يعني أيضًا أن التحقق الحي الكامل لسلوك تسجيل الدخول ضد قاعدة بيانات حقيقية لم يكن ممكنًا في هذه الجولة؛ نتائج القسمين 6 و8 (P1) مبنية على قراءة الكود المباشرة المؤكَّدة بملفات الاختبار المعزولة، وهو دليل قوي ومباشر بذاته لكنه ليس اختبارًا حيًا شاملًا للتدفق الكامل. |
| `npm run build` | 0 | نجح — 111 ملف ناتج |

## 14. Remaining Findings

**P1 (تمنع الاعتماد وفق قاعدة القرار الصريحة لهذا التكليف):**

1. حماية التوقيت ضد تعداد المستخدمين (`verifyPasswordWithDummy`) غير مُفعَّلة في `login()` الفعلي — فرق توقيت حقيقي وقابل للقياس بين "مستخدم غير موجود" و"كلمة مرور خاطئة".
2. عتبة ومدة قفل الحساب ثابتتان في الكود (`5`, `15 دقيقة`) بدل الاعتماد على `MAX_FAILED_LOGINS`/`LOCKOUT_MINUTES` — الدالة الصحيحة والمختبرة (`applyAccountLockout`) موجودة لكنها غير مُستخدَمة.
3. سجل تدقيق تسجيل الدخول لا يحتوي `requestId` في أي حدث فعلي — البنّاء الصحيح والمختبر (`buildLoginAuditEvent`) موجود لكنه غير مُستخدَم.

هذه الثلاثة أوجه لنفس النمط المعماري الأساسي: تكامل سطحي بين مراحل بُنيت ومُختبرة بمعزل عن بعضها، دون تحقق نهائي فعلي من أن التدفق المُجمَّع (`login()`) يستخدم فعليًا الأدوات الصحيحة التي بنتها كل مرحلة سابقة.

**P2 (غير حاجبة بذاتها لكن تستحق الإصلاح):**

4. Race Condition محتملة في قرار القفل (لقطة العداد في الذاكرة بدل القراءة الذرية وقت القرار).
5. `SafeUser` يحمل `passwordHash` كحقل نوعي رغم اسمه — تصميم خطر للمراحل القادمة (`/me` وغيرها).
6. `npm run test` يفشل حاليًا في هذه البيئة بسبب تعذُّر الوصول لـPostgreSQL — بيئي وليس كودًا معطوبًا، لكنه يمنع تحققًا حيًا كاملًا لهذه المراجعة.

**P3:**

7. كود ميت (`tenant.status !== 'ACTIVE'` غير قابل للوصول، `normalize()` يرمي `Error` خامًا بدل `AuthModuleError`).

## 15. Final Decision

`LOGIN CORE REVIEW: REJECTED`

البنية المعمارية للطبقات سليمة، وكل مرحلة من المراحل السبع مبنية بجودة عالية **كوحدة معزولة** وتعمل بشكل صحيح عند اختبارها بمفردها. لكن التكامل الفعلي في `AuthService.login()` — وهو بالضبط ما يُفترض أن تتحقق منه هذه المراجعة قبل البناء عليها — **لا يستخدم فعليًا ثلاثًا من أهم الحمايات التي بنتها المراحل السابقة** (حماية التوقيت، القفل المُهيَّأ بيئيًا، سجل التدقيق الكامل)، ويُعيد تنفيذ منطق مواز مُبسَّط وأحيانًا خاطئ بدلًا منها. هذا يخالف صراحة معايير القبول المطلوبة في القسمين 4 و6 و7 من هذا التكليف، ويشكّل ثلاث ملاحظات P1 مستقلة ومؤكَّدة بالكود وباختبارات المشروع نفسها. لا يجوز البدء في Access JWT قبل إعادة ربط `login()` فعليًا بالدوال الثلاث المذكورة (`verifyPasswordWithDummy`, `applyAccountLockout`, `buildLoginAuditEvent`) والتحقق من إزالة التكرار في المنطق، تليها إعادة تحقق حي كامل ضد قاعدة بيانات فعلية.
