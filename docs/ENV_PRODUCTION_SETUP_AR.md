<div dir="rtl" lang="ar">

# دليل إعداد `.env.production` — مؤسسة جمال الخير

> **المشروع:** Jamal Al-Khair Foundation  
> **المسار:** `D:\Jamal- Al-Khair`  
> **Firebase Project ID:** `gen-lang-client-0227374523`  
> **Firestore Database ID:** `ai-studio-ff261fcf-6bc2-4eb9-b21d-3a90f76ee9df`

---

## قبل البدء

1. افتح الملف: `D:\Jamal- Al-Khair\.env.production`
2. القيم المُعبّأة مسبقاً (معرّف المشروع، معرّف قاعدة البيانات، النطاقات المشتقة) **لا تحتاج تغييراً** إن كنت تستخدم نفس مشروع Firebase.
3. المتغيرات التي تحمل `YOUR_*` **يجب** استبدالها يدوياً.
4. **لا ترفع** `.env.production` إلى Git — الملف مُستثنى في `.gitignore`.

### آلية التحميل

| الطبقة | متى تُقرأ | الملف |
|:-------|:----------|:------|
| **Vite (العميل)** | وقت `npm run build` فقط | `.env` ثم `.env.production` |
| **Express (الخادم)** | وقت `npm start` | `.env` ثم `.env.production` |

> **تنبيه:** تغيير أي `VITE_*` بعد البناء **لا يؤثر** — أعد `npm run build`.

---

## الخطوة 1 — فتح Firebase Console

1. اذهب إلى [Firebase Console](https://console.firebase.google.com/)
2. اختر المشروع: **`gen-lang-client-0227374523`**
3. *(وصف الشاشة)*: قائمة المشاريع على اليسار، اسم المشروع في أعلى الصفحة بجانب شعار Firebase.

---

## الخطوة 2 — إعدادات الويب (متغيرات `VITE_*`)

### المسار في Console

**⚙️ Project settings** (أيقونة الترس بجانب «Project Overview») → تبويب **General** → قسم **Your apps** → تطبيق **Web** (`</>`).

إن لم يوجد تطبيق ويب:
1. اضغط **Add app** → **Web**
2. سجّل اسماً (مثلاً `jamal-alkhair-web`)
3. لا تحتاج Firebase Hosting الآن — اضغط **Register app**

### *(وصف الشاشة)*

بطاقة **Firebase SDK snippet** تعرض كائناً `firebaseConfig` يحتوي الحقول التالية.

| المتغير في `.env.production` | الحقل في Console | الحالة |
|:-----------------------------|:-----------------|:------:|
| `VITE_FIREBASE_API_KEY` | `apiKey` | **[من Console]** |
| `VITE_FIREBASE_AUTH_DOMAIN` | `authDomain` | مُعبّأ: `gen-lang-client-0227374523.firebaseapp.com` |
| `VITE_FIREBASE_PROJECT_ID` | `projectId` | مُعبّأ: `gen-lang-client-0227374523` |
| `VITE_FIREBASE_STORAGE_BUCKET` | `storageBucket` | مُعبّأ: `gen-lang-client-0227374523.firebasestorage.app` |
| `VITE_FIREBASE_MESSAGING_SENDER_ID` | `messagingSenderId` | مُعبّأ: `485776469375` |
| `VITE_FIREBASE_APP_ID` | `appId` | مُعبّأ: `1:485776469375:web:4ee0a897cd42be6f5f7e4a` |
| `VITE_FIREBASE_DATABASE_ID` | *(ليس في firebaseConfig)* | مُعبّأ — انظر الخطوة 3 |
| `VITE_ENABLE_LEGACY_MIGRATION` | — | مُعبّأ: `false` |

**انسخ من Console:** `apiKey` فقط — وتأكد أن بقية الحقول تطابق القيم المُعبّأة في `.env.production`.

---

## الخطوة 3 — معرّف قاعدة Firestore

### المسار في Console

**Build** → **Firestore Database** → أعلى الصفحة بجانب اسم المشروع يظهر **قائمة منسدلة لقواعد البيانات**.

### *(وصف الشاشة)*

القائمة تعرض قاعدة باسم طويل (UUID) وليس `(default)` فقط.

| المتغير | القيمة المتوقعة | الحالة |
|:--------|:-----------------|:------:|
| `FIREBASE_DATABASE_ID` | `ai-studio-ff261fcf-6bc2-4eb9-b21d-3a90f76ee9df` | مُعبّأ |
| `VITE_FIREBASE_DATABASE_ID` | نفس القيمة | مُعبّأ |

> يطابق `firebase.json` → `firestore.database`. **لا تستخدم** `(default)` إن كان المشروع يعمل على قاعدة مُسماة.

---

## الخطوة 4 — حساب الخدمة (Service Account)

### المسار في Console

**⚙️ Project settings** → تبويب **Service accounts** → **Firebase Admin SDK** → **Generate new private key** → **Generate key**.

### *(وصف الشاشة)*

يُنزّل ملف JSON (مثل `gen-lang-client-0227374523-firebase-adminsdk-xxxxx.json`).

| المتغير | ماذا تضع | الحالة |
|:--------|:---------|:------:|
| `FIREBASE_SERVICE_ACCOUNT_PATH` | مسار ملف JSON (مطلق أو `.secrets/...`) | **[من مزود]** |
| `FIREBASE_PROJECT_ID` | `project_id` داخل JSON أو `gen-lang-client-0227374523` | مُعبّأ |

**أمثلة مسار (Windows — هذا المشروع):**

```
D:\Jamal- Al-Khair\.secrets\firebase-service-account.json
```

**أمثلة مسار (Windows — عام):**

```
D:\secrets\jamal-alkhair-firebase-adminsdk.json
```

**أمثلة مسار (Linux):**

```
/opt/jamal-alkhair/secrets/firebase-service-account.json
```

> **أمان:** لا تضع الملف داخل المستودع. لا ترفعه إلى Git. استخدم مجلد `.secrets/` المُستثنى في `.gitignore`.

### وضع static-only (بدون حساب خدمي)

إذا تركت `FIREBASE_SERVICE_ACCOUNT_PATH` **فارغاً** أو كان المسار نموذجياً (`YOUR_FIREBASE...`):

- **`npm start` يعمل** ويقدّم الواجهة من `dist/`
- **مسارات `/api/*` ترجع `503`** مع رسالة عربية وخطوات الإعداد في JSON
- مناسب لاختبار Firebase Hosting أو معاينة الواجهة فقط

---

## الخطوة 5 — مفتاح Gemini (اختياري للذكاء الاصطناعي)

### المسار

[Google AI Studio](https://aistudio.google.com/apikey) → **Create API key** → اختر مشروع Google Cloud المرتبط أو أنشئ مفتاحاً.

| المتغير | الحالة |
|:--------|:------:|
| `GEMINI_API_KEY` | **[من Console]** |
| `GEMINI_OCR_MODEL` | مُعبّأ: `gemini-2.5-flash` |
| `GEMINI_ADMIN_MODEL` | مُعبّأ: `gemini-2.5-flash` |

بدون `GEMINI_API_KEY`: تسجيل الدخول وإدارة الطلبات تعمل؛ مساعد الإدارة AI و OCR **لن يعملا**.

---

## الخطوة 6 — إعداد SMTP (البريد)

ليس من Firebase — من مزود البريد (Gmail، Zoho، SendGrid، Outlook، خادم المؤسسة).

| المتغير | الوصف | الحالة |
|:--------|:------|:------:|
| `SMTP_HOST` | خادم SMTP (مثال Gmail: `smtp.gmail.com`) | **[من مزود]** |
| `SMTP_PORT` | `587` (TLS) أو `465` (SSL) | مُعبّأ: `587` |
| `SMTP_USER` | اسم مستخدم صندوق الإرسال | **[من مزود]** |
| `SMTP_PASS` | كلمة مرور أو App Password | **[من مزود]** |
| `SMTP_FROM_NAME` | اسم المرسل الظاهر | مُعبّأ: `مؤسسة جمال الخير` |
| `SMTP_FROM_EMAIL` | بريد المرسل الاحتياطي | اختياري |
| `APP_EMAIL_FROM` | بريد احتياطي آخر | اختياري |

> **البريد الرسمي في التطبيق:** يُفضّل ضبطه من **السياسة → التواصل** (يُخزَّن في Firestore). متغيرات SMTP أعلاه تُستخدم عند غياب ذلك الإعداد.

### Gmail *(وصف)*

Google Account → Security → 2-Step Verification → **App passwords** → أنشئ كلمة مرور للتطبيق واستخدمها في `SMTP_PASS`.

---

## الخطوة 7 — رابط إعادة تعيين كلمة المرور

| المتغير | مثال | الحالة |
|:--------|:-----|:------:|
| `PASSWORD_RESET_BASE_URL` | `https://gen-lang-client-0227374523.web.app/reset-password` | **[من مزود]** |

يجب أن:
- يبدأ بـ `https://`
- ينتهي بمسار `/reset-password` (كما في التطبيق)
- يطابق النطاق المصرّح في Firebase Auth

### إضافة النطاق في Firebase

**Build** → **Authentication** → تبويب **Settings** → **Authorized domains** → **Add domain**.

*(وصف الشاشة)*: قائمة نطاقات مثل `localhost` و `gen-lang-client-0227374523.web.app` — أضف نطاق الإنتاج إن استخدمت دوميناً مخصصاً.

---

## الخطوة 8 — التحقق والبناء

```powershell
Set-Location "D:\Jamal- Al-Khair"

# تأكد أن كل YOUR_* استُبدلت
Select-String -Path .env.production -Pattern "YOUR_"
# يجب ألا يظهر شيء

$env:NODE_ENV = "production"
npm run build
npm start
```

### قائمة تحقق سريعة

- [ ] لا يوجد `YOUR_` متبقٍ في `.env.production`
- [ ] `VITE_FIREBASE_DATABASE_ID` = `ai-studio-ff261fcf-6bc2-4eb9-b21d-3a90f76ee9df`
- [ ] ملف Service Account موجود في المسار المحدد
- [ ] `PASSWORD_RESET_BASE_URL` يطابق نطاق النشر
- [ ] نُشرت قواعد Firestore: `firebase deploy --only firestore:rules,firestore:indexes,storage`

---

## جدول شامل — كل المتغيرات

| المتغير | مطلوب | أين تجده | الحالة في القالب |
|:--------|:-----:|:---------|:-----------------|
| `GEMINI_API_KEY` | للـ AI | Google AI Studio → API keys | `YOUR_GEMINI_API_KEY` |
| `GEMINI_OCR_MODEL` | ⚙️ | افتراضي في الكود | مُعبّأ |
| `GEMINI_ADMIN_MODEL` | ⚙️ | افتراضي في الكود | مُعبّأ |
| `FIREBASE_SERVICE_ACCOUNT_PATH` | ✅ | مسار ملف JSON من Service accounts | `YOUR_...` |
| `FIREBASE_PROJECT_ID` | ✅ | `.firebaserc` / Console | مُعبّأ |
| `FIREBASE_DATABASE_ID` | ✅ | `firebase.json` / Firestore dropdown | مُعبّأ |
| `SMTP_HOST` | ✅* | مزود البريد | `YOUR_SMTP_HOST` |
| `SMTP_PORT` | ✅* | مزود البريد | `587` |
| `SMTP_USER` | ✅* | مزود البريد | `YOUR_SMTP_USER` |
| `SMTP_PASS` | ✅* | مزود البريد | `YOUR_SMTP_PASSWORD` |
| `SMTP_FROM_NAME` | ⚙️ | ثابت التطبيق | مُعبّأ |
| `SMTP_FROM_EMAIL` | ⚙️ | اختياري | فارغ |
| `APP_EMAIL_FROM` | ⚙️ | اختياري | فارغ |
| `PASSWORD_RESET_BASE_URL` | ✅ | نطاقك + `/reset-password` | `YOUR_PRODUCTION_DOMAIN` |
| `VITE_ENABLE_LEGACY_MIGRATION` | ⚙️ | إعداد تطوير | `false` |
| `VITE_FIREBASE_API_KEY` | ✅ | Project settings → Web app | `YOUR_FIREBASE_WEB_API_KEY` |
| `VITE_FIREBASE_AUTH_DOMAIN` | ✅ | Project settings | مُعبّأ |
| `VITE_FIREBASE_PROJECT_ID` | ✅ | Project settings | مُعبّأ |
| `VITE_FIREBASE_STORAGE_BUCKET` | ✅ | Project settings | مُعبّأ |
| `VITE_FIREBASE_MESSAGING_SENDER_ID` | ✅ | Project settings | مُعبّأ |
| `VITE_FIREBASE_APP_ID` | ✅ | Project settings | مُعبّأ |
| `VITE_FIREBASE_DATABASE_ID` | ✅ | Firestore database ID | مُعبّأ |
| `NODE_ENV` | ✅ | ثابت | `production` |
| `PORT` | ⚙️ | منفذ الخادم | `3000` |

\* مطلوب لإرسال البريد فعلياً.

---

## الخطوة التالية في Firebase Console (بعد ملء الملف)

1. **Authentication** → **Sign-in method** → فعّل **Email/Password**
2. **Authentication** → **Authorized domains** → أضف نطاق الإنتاج
3. **Firestore** → تأكد أن القاعدة النشطة هي `ai-studio-ff261fcf-...`
4. من الطرفية:

```powershell
firebase use gen-lang-client-0227374523
firebase deploy --only firestore:rules,firestore:indexes,storage
$env:NODE_ENV = "production"
npm run build
npm start
```

---

## مراجع

- [`docs/DEPLOYMENT_MANIFEST.md`](./DEPLOYMENT_MANIFEST.md) — مذكرة النشر الكاملة
- [`docs/PRODUCTION_LOGIN_DEPLOY.md`](./PRODUCTION_LOGIN_DEPLOY.md) — إصلاح الدخول بعد النشر
- [`.env.example`](../.env.example) — قالب التطوير

*آخر تحديث: 10 يوليو 2026*

</div>
