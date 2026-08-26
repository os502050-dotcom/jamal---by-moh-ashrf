# Login Core — Final Closure Review

نفس المراجع المستقل الذي أصدر `LOGIN CORE REVIEW: REJECTED` مرتين متتاليتين. هذه مراجعة إغلاق نهائية ضيقة جدًا، تتحقق فقط من إغلاق آخر ملاحظة P1 متبقية (تراكم العداد وتفعيل القفل) بعد `LOGIN CORE P1-2 REMEDIATION: PASSED`. لم يُراجَع أي شيء خارج الملفات الثلاثة والتقريرين المحدَّدين، عدا تشغيل حي للاختبار الجديد وسلسلة الأوامر للتأكد. تاريخ المراجعة: 2026-08-02.

## 1. Previous P1

من المراجعتين السابقتين، الملاحظة المتبقية الوحيدة قبل هذا الإصلاح:

**P1-2 (لم تُغلَق في الجولة السابقة، بل تفاقمت)**: `applyAccountLockout()` أصبحت مصدر قرار القفل، لكنها **لا تزيد `failedLoginCount` في قاعدة البيانات في أي حالة** — بينما `incrementFailedLoginAttempts` (الدالة الذرية الصحيحة لزيادة العداد) أصبحت **غير مُستدعاة إطلاقًا** في المسار الحقيقي. النتيجة: العداد المخزَّن لا يتراكم أبدًا عبر محاولات متتالية حقيقية، فلا يمكن للقفل أن يُشغَّل عمليًا مع الإعداد الافتراضي `MAX_FAILED_LOGINS=5`.

## 2. Counter Verification

**مُغلَقة بالكامل ومؤكَّدة حيًا.**

تتبّعت السطر الحرج في `service.ts` الحالي:

```
if (user) {
  await this.dependencies.repository.incrementFailedLoginAttempts(user.id, tenant.id);
  await this.dependencies.repository.applyAccountLockout(user.id, tenant.id, next, this.dependencies.clock?.() ?? new Date());
}
```

**الفرق الجوهري عن الجولة السابقة**: `incrementFailedLoginAttempts()` تُستدعى الآن **دائمًا وأولًا** قبل `applyAccountLockout()`، وليس بديلًا عنها بشرط `if/else` كما كان سابقًا. `incrementFailedLoginAttempts` في `repository.ts` تُفوِّض لـ`passwordRepository.incrementFailedLogin` — وهي عملية Prisma ذرية حقيقية (`data:{failedLoginCount:{increment:1}, lastFailedLoginAt:new Date()}`) تكتب فعليًا لقاعدة البيانات في كل محاولة فاشلة.

**تتبّع منطقي لخمس محاولات متتالية حقيقية لنفس المستخدم**: كل طلب جديد يجلب `user.failedLoginCount` **من قاعدة البيانات مباشرة** عبر `findUserForAuthentication` في بداية الطلب — وبما أن كل محاولة سابقة كتبت فعليًا الزيادة، فإن كل طلب جديد يرى القيمة الصحيحة المتراكمة من الطلب السابق (0→1→2→3→4→5).

**تأكيد حي مباشر**: نفَّذت `npx vitest run tests/account-lockout.test.ts` بنفسي — الاختبار الجديد `accumulates five failed attempts before applying lockout` **نجح فعليًا**، ويُحاكي مستودعًا وهميًا يُحدِّث `user.failedLoginCount` فعليًا عند كل استدعاء لـ`incrementFailedLoginAttempts` (محاكاة صادقة لسلوك Prisma الذري)، ثم يستدعي `service.login()` خمس مرات متتالية بكلمة مرور خاطئة، ويؤكد `user.failedLoginCount === 5` في النهاية.

**النتيجة: `failedLoginCount` يتراكم فعليًا عبر محاولات Login الفاشلة المتتالية — مؤكَّد بالكود وبتنفيذ حي للاختبار.**

## 3. Lockout Verification

**مُغلَقة بالكامل.**

- **`applyAccountLockout()` تُستخدم بالطريقة الصحيحة**: تُستدعى بترتيب معاملات صحيح (`userId, organizationId, next, now`) بعد أن يكون `next` قد أصبح يعكس فعليًا القيمة المتراكمة (القسم 2)، وعبر واجهة نوعية مباشرة `this.dependencies.repository.applyAccountLockout(...)` — لا Cast ولا فحص وقت تشغيل.
- **لا Hardcoded قيم**: بحثت نصيًا في `service.ts` الحالي كاملًا — **لا وجود لـ`5` أو `15` أو `60_000` أو أي رقم ثابت لعتبة/مدة القفل** في أي مكان.
- **`lockedUntil` يتحدد عند بلوغ `MAX_FAILED_LOGINS` باستخدام `LOCKOUT_MINUTES`**: تعريف `applyAccountLockout` في `repository.ts` (غير مُعدَّل بهذا الإصلاح، وهذا صحيح لأنه كان سليمًا أصلًا): `const threshold = Number(process.env.MAX_FAILED_LOGINS ?? 5); if (failedLoginCount < threshold) return null; const minutes = Number(process.env.LOCKOUT_MINUTES ?? 15); const until = new Date(now.getTime() + minutes * 60_000); return passwordRepository.lockUser(...)`. بما أن `failedLoginCount` (عبر `next`) أصبح يعكس الآن القيمة الحقيقية المتراكمة (القسم 2)، فإن هذه المقارنة أصبحت **ذات معنى فعلي** لأول مرة عبر كامل جولات المراجعة الثلاث.
- **تأكيد حي**: نفس الاختبار المذكور في القسم 2 يؤكد أيضًا `locks === 1` — أي أن القفل يُستدعى **مرة واحدة بالضبط**، عند المحاولة الخامسة تحديدًا (حيث `next` يبلغ العتبة الافتراضية 5 لأول مرة)، وليس قبلها.

**النتيجة: `MAX_FAILED_LOGINS` و`LOCKOUT_MINUTES` يؤثران فعليًا على السلوك الآن — مؤكَّد بالكود وبتنفيذ حي.**

## 4. Tests Verification

راجعت `tests/account-lockout.test.ts` — يحتوي الآن **3 اختبارات** (كان يحتوي اختبارين فقط في الجولتين السابقتين): الاختبار الثالث الجديد `'accumulates five failed attempts before applying lockout'` **حقيقي وغير وهمي** — يُنشئ `AuthService` فعليًا بمستودع وهمي يُحاكي التخزين الحقيقي (وليس Mock ثابت يُعيد نجاحًا دائمًا)، ويُنفِّذ خمس استدعاءات فعلية متتالية لـ`service.login()`، ويتحقق من **كلا الأمرين معًا** بشكل مباشر: تراكم العداد (`failedLoginCount === 5`) وتفعيل القفل مرة واحدة بالضبط (`locks === 1`). هذا بالضبط الاختبار الذي كان غائبًا في الجولتين السابقتين وأدَّى لعدم اكتشاف العطل الأصلي.

نفَّذت هذا الاختبار حيًا بنفسي (`npx vitest run tests/account-lockout.test.ts`) — **نجح فعليًا (3/3)**.

**غياب**: لا يوجد اختبار HTTP كامل (عبر Supertest ضد نقطة النهاية الفعلية عبر عدة طلبات منفصلة) لنفس السيناريو — الاختبار الجديد على مستوى `AuthService` مباشرة، وهو كافٍ لإثبات صحة منطق التراكم والقفل نفسه (وهو ما يُطلب التحقق منه هنا تحديدًا)، لكنه لا يغطي طبقة HTTP/Controller الكاملة. غير حاجب لهذا الإغلاق الضيق.

## 5. Remaining Findings

**لا توجد P1 متبقية.**

**ملاحظات غير حاجبة، مُرحَّلة من مراجعات سابقة ولم تكن جزءًا من نطاق هذا الإصلاح الضيق (P1-2 تحديدًا)، لذا لم تُعالَج هنا ولا يُفترض أن تُعالَج:**

- مسار الحساب المقفول فعليًا لا يزال يعود مبكرًا قبل `verifyPasswordWithDummy` (فرق توقيت ضيق النطاق، خارج السيناريوهين المُغلَقين سابقًا في P1-1).
- `requestId` في سجلات التدقيق الحقيقية لا يزال يسقط للقيمة الثابتة `'login-core'` لأن `controller.ts` لا يمرره (متبقٍ من P1-3، غير مُعدَّل بهذا الإصلاح تحديدًا).
- Race Condition نظرية ضيقة النطاق تحت طلبات متزامنة حقيقية (لا متتالية) — القرار لا يزال يعتمد على قيمة `next` محسوبة من لقطة الطلب لا من قراءة ذرية لاحقة للقفل نفسه؛ لا علاقة لها بمتطلب "المحاولات المتتالية" المُتحقَّق منه هنا وهو الآن سليم بالكامل.
- فشل بيئي واحد ثابت في `npm run test` (`tests/auth-module.test.ts`) بسبب تعذُّر الوصول لـPostgreSQL/Docker في هذه البيئة — نفس السبب الموثَّق في كل مراجعة سابقة، غير مرتبط بهذا الإصلاح.

## Command Results

| الأمر | Exit Code |
|---|---|
| `npm run typecheck` | 0 |
| `npm run build` | 0 |
| `npx vitest run tests/account-lockout.test.ts` | 0 (3/3 ناجحة) |
| `npm run test` (الحزمة الكاملة) | 1 — فشل بيئي واحد فقط (Docker/PostgreSQL)، 34 ناجح، 1 مُتخطَّى بأمان |

## 6. Final Decision

`LOGIN CORE REVIEW: APPROVED WITH MINOR OBSERVATIONS`

آخر ملاحظة P1 المتبقية (تراكم عداد المحاولات الفاشلة وتفعيل القفل الفعلي) مُغلَقة بالكامل ومؤكَّدة بالكود وبتنفيذ حي لاختبار جديد وحقيقي يُثبت السلوك الصحيح مباشرة. `applyAccountLockout()` أصبحت المصدر الفعلي والوحيد للقفل، `MAX_FAILED_LOGINS`/`LOCKOUT_MINUTES` يؤثران فعليًا على السلوك الآن، ولم تعد هناك حاجة لـ`as any` (أُزيلت فعليًا عبر تحديث `AuthRepositoryAdapter` في `contracts.ts` ليُعرِّف الدالتين صراحة). لا توجد P1 متبقية — الملاحظات المتبقية جميعها P2/P3 ومُرحَّلة من نطاق خارج هذا الإصلاح الضيق. يمكن البدء في Access JWT.
