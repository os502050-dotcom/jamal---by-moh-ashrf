# بيئة اختبار معزولة لـ TestSprite

الهدف: بيئة Firebase **خالية من أي حساب بشري حقيقي**، بحيث يصبح أي ID token صادر منها بلا قيمة خارجها — وعندها يصبح إرسال التوكنات إلى سحابة TestSprite بلا مخاطرة، وتُنفَّذ السيناريوهات 1–6 داخل TestSprite بدل الاكتفاء بالمشغّل المحلي.

الوضع الحالي (2026-08-26): الاختبارات تعمل على `gen-lang-client-0108196339` — ليس مشروع الإنتاج (`gen-lang-client-0227374523`)، لكنه يحتوي على **3 حسابات حقيقية** من ضمنها حساب المالك بصلاحية super admin. لذلك هو غير صالح كبيئة معزولة.

---

## المسار (أ) — المحاكي المحلي (Firebase Emulator) — **الموصى به**

عزل كامل بحكم التصميم: لا سحابة، لا حسابات حقيقية، والتوكنات لا تُقبل إلا من خادمنا المحلي. مناسب أيضًا لـ CI.

### 1. إضافة كتلة المحاكيات إلى `firebase.json`

```jsonc
"emulators": {
  "auth":      { "port": 9099 },
  "firestore": { "port": 8080 },
  "ui":        { "enabled": true, "port": 4000 },
  "singleProjectMode": true
}
```

### 2. ملف بيئة مخصّص `.env.emulator`

```env
FIREBASE_PROJECT_ID=demo-jamal-alkhair-test
FIREBASE_DATABASE_ID=(default)
FIRESTORE_EMULATOR_HOST=127.0.0.1:8080
FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099
FIREBASE_WEB_API_KEY=any-string-works-on-the-emulator
```

بادئة `demo-` تجعل المحاكي يعمل **دون أي بيانات اعتماد** ودون أي اتصال بالسحابة. لاحظ أن `FIREBASE_SERVICE_ACCOUNT_PATH` يجب أن يبقى غير مضبوط هنا.

### 3. التشغيل

```bash
npx firebase emulators:start --only auth,firestore --project demo-jamal-alkhair-test
```

### 4. التغييرات البرمجية المطلوبة

| الملف | التغيير | الحجم |
|-------|---------|-------|
| `firebase.json` | كتلة `emulators` أعلاه | سطور |
| `scripts/firebase-target.mjs` | قبول `(default)` كـ databaseId، وتخطّي فحص الإنتاج عند وجود `FIRESTORE_EMULATOR_HOST` | صغير |
| `scripts/*.mjs` (الثلاثة) | جعل `credential` اختياريًا عند التشغيل على المحاكي | صغير |
| `scripts/export-testsprite-tokens.mjs` | توجيه تبادل التوكن إلى `http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithCustomToken?key=...` | صغير |
| `package.json` | `testsprite:emulator` يجمع تشغيل المحاكي + setup + run | سطر |

الـ Admin SDK يلتقط `FIRESTORE_EMULATOR_HOST` و`FIREBASE_AUTH_EMULATOR_HOST` من البيئة تلقائيًا، فلا يحتاج `server/services/firebaseAdmin.ts` أي تعديل.

### 5. نتيجة التحقّق من `createCustomToken` — **مؤكَّدة عمليًا (2026-08-26)**

كان هذا هو الافتراض الوحيد غير المتحقَّق منه في الخطة. جرّبته فعليًا على محاكي Auth، والنتيجة:

```
project      : demo-jamal-alkhair-test
auth emulator: 127.0.0.1:9099
credential   : none (demo project)

createUser            : OK  uid = YIJff1jMVyx40mE483h4j5bN9NF7
setCustomUserClaims   : OK
createCustomToken     : OK  alg = none | signature length = 0
signInWithCustomToken : OK  role = FinancialDirector | org = jamal-khair-main
accounts:signUp       : OK  idToken length = 613
```

الخلاصة:

- `createCustomToken` **يعمل بلا أي بيانات اعتماد** ويُرجع توكنًا غير موقّع (`alg: none`، توقيع بطول صفر) — تمامًا كما كان مفترضًا.
- التبادل عبر `accounts:signInWithCustomToken` على نقطة المحاكي ينجح، و**الـ custom claims (`role`, `organizationId`) تصل سليمة داخل الـ ID token** — وهي بالضبط ما تعتمد عليه سيناريوهات الصلاحيات.
- المسار البديل (`accounts:signUp`) يعمل أيضًا، لكنه **لم يعد ضروريًا**. يبقى موثّقًا كاحتياطي فقط.

بناءً عليه: `export-testsprite-tokens.mjs` لا يحتاج سوى تغيير نقطة النهاية، وهو ما تم عبر `identityToolkitBaseUrl()`.

### 5.1 متطلّب Java — **مُثبَّت ويعمل**

محاكي **Auth** يعمل على Node، أما محاكي **Firestore** فهو تطبيق Java.

انتبه للإصدار: `firebase-tools` 15 يرفض أي Java أقدم من **21** صراحةً —

```
Error: firebase-tools no longer supports Java version before 21.
```

(الإرشاد الأول في هذه الوثيقة قال «JDK 11+» وكان خاطئًا؛ JDK 17 ثُبِّت فعليًا ثم رُفض.)

كذلك حزمتا `Microsoft.OpenJDK.21` و`EclipseAdoptium.Temurin.21.JDK` على winget لا تتوفّران إلا بتثبيت على مستوى الجهاز (يتطلب صلاحيات مرتفعة). الحل المستخدم — بلا أي تعديل على النظام:

```powershell
$dest = "$env:LOCALAPPDATA\Programs\jdk21"
Invoke-WebRequest 'https://api.adoptium.net/v3/binary/latest/21/ga/windows/x64/jdk/hotspot/normal/eclipse' -OutFile "$env:TEMP\t21.zip" -UseBasicParsing
Expand-Archive "$env:TEMP\t21.zip" -DestinationPath $dest -Force
```

ثم قبل تشغيل المحاكي:

```bash
export JAVA_HOME="/c/Users/<user>/AppData/Local/Programs/jdk21/jdk-21.0.12.1+1"
export PATH="$JAVA_HOME/bin:$PATH"
```

### 6. الحدود

- بيانات المحاكي مؤقتة. للثبات: `emulators:start --import ./.emulator-seed --export-on-exit`.
- المحاكي يطبّق `firestore.rules` فعليًا — مكسب إضافي: يصبح قفل حقول الـ workflow من جهة العميل قابلًا للاختبار، وهو غير مغطّى حاليًا.
- لا يحاكي انتهاء صلاحية التوكن بدقة السحابة.

---

## المسار (ب) — مشروع Firebase مستقل (staging)

أقرب إلى الإنتاج، وأبطأ في الإعداد، ويظل مسؤولية بشرية ألّا يدخله حساب حقيقي.

1. أنشئ مشروعًا جديدًا، مثلًا `jamal-alkhair-test`.
2. فعّل Authentication (Email/Password) و Firestore في نفس منطقة الإنتاج.
3. أنشئ قاعدة بيانات بنفس اسم قاعدة الإنتاج أو استخدم `(default)`، وسجّل الاسم.
4. نزّل مفتاح حساب خدمة إلى `.secrets/firebase-credentials-test.json` (مُستثنى في `.gitignore` عبر `.secrets/`).
5. أنشئ `.env.testsprite-target` بـ `FIREBASE_PROJECT_ID` و`FIREBASE_DATABASE_ID` و`FIREBASE_SERVICE_ACCOUNT_PATH` و`FIREBASE_WEB_API_KEY` الجديدة.
6. انشر القواعد والفهارس:
   ```bash
   npx firebase deploy --only firestore:rules,firestore:indexes --project jamal-alkhair-test
   ```
7. شغّل الإعداد: `npm run testsprite:setup` — الحاجز الجديد سيطبع الهدف قبل أي كتابة، فتأكّد أنه المشروع الجديد.
8. **لا تُنشئ أي حساب بشري في هذا المشروع مطلقًا** — لا تسجيل دخول بـ Google، لا دعوات.

---

## البوابة الميكانيكية قبل إرسال التوكنات

الاعتماد على الانضباط البشري وحده لا يكفي. المقترح: فحص صارم داخل `export-testsprite-tokens.mjs` يرفض إصدار أي توكن ما لم تكن البيئة معزولة فعليًا:

```js
// يرفض التشغيل إذا كان في users/ أي حساب غير مُعلَّم testFixture،
// أو أي بريد لا ينتهي بـ @jamal-alkhair.local
assertNoHumanAccounts(db);
```

بهذا يصبح ادّعاء «البيئة خالية من حسابات حقيقية» **مُتحقَّقًا منه آليًا عند كل تشغيل**، لا افتراضًا. وهذه هي النقطة التي أعتبرها شرطًا لإرسال التوكنات إلى TestSprite.

---

## الحالة

| # | الخطوة | الحالة |
|---|--------|--------|
| 1 | تجربة `createCustomToken` على المحاكي (§5) | ✅ يعمل بلا اعتماد، والـ claims تصل سليمة |
| 2 | كتلة `emulators` + `.env.emulator` + سكربتات npm | ✅ |
| 3 | تعديلات السكربتات (اعتماد اختياري، `(default)`، نقطة التبادل) | ✅ |
| 4 | `assertNoHumanAccounts` في المُصدِّر | ✅ متحقَّق منه في الاتجاهين |
| 5 | JDK 21 (§5.1) | ✅ مثبَّت في مجلد المستخدم |
| 6 | تشغيل الحزمة الكاملة على المحاكي | ✅ **22/22، مرّتين متتاليتين** |
| 7 | إرسال التوكنات إلى TestSprite وتشغيل TC001–TC008 | ⏸ موقوف على موافقتك |

## التشغيل

المنفذ 4200 مقصود: يترك خادم التطوير المعتاد (Vite 3000 ← API 4100) على السحابة كما هو دون تعارض.

```bash
export JAVA_HOME="/c/Users/Number One/AppData/Local/Programs/jdk21/jdk-21.0.12.1+1"
export PATH="$JAVA_HOME/bin:$PATH"

npm run emulator                    # auth :9099 + firestore :8080 + UI :4000
npm run dev:api:emulator            # الـ API على :4200 موجَّهًا للمحاكي
npm run testsprite:setup:emulator   # fixtures + إصدار التوكنات
npm run testsprite:run:emulator     # حزمة الحوكمة — 22/22
```

> `npm run testsprite:setup` (بلا لاحقة `:emulator`) يفشل عمدًا على الهدف السحابي الحالي لأنه يحتوي حسابات بشرية. هذا هو السلوك المقصود.

## لماذا صار إرسال التوكنات آمنًا

توكنات المحاكي `alg: none` وبلا توقيع، وصالحة فقط أمام خادم ضُبط عليه `FIREBASE_AUTH_EMULATOR_HOST`. لا تفتح شيئًا في أي مشروع Firebase حقيقي، ومستخدموها كلهم اصطناعيون. تبقى الموافقة قرارك.
