<div dir="rtl" lang="ar">

# إصلاح الدخول بعد النشر — Jamal Al-Khair

## ماذا يحدث عند النشر؟

| طريقة النشر | SPA | Firebase Auth | Firestore | `/api/*` |
|:------------|:---:|:-------------:|:---------:|:--------:|
| **`npm run build && npm start`** (Express) | ✅ | ✅ | ✅ | ✅ |
| **`firebase deploy --only hosting`** | ✅ | ✅ | ✅ | ❌ لا يعمل |
| **`firebase deploy`** (كامل) | ✅ | ✅ | ✅ | ❌ (ما لم تُعد Cloud Run) |

**تسجيل الدخول الأساسي لا يحتاج `/api`** — يكفي: Firebase Auth → قراءة `users/{uid}` → تحديد المؤسسة → لوحة التحكم.

**لكن** إدارة المستخدمين، إعادة تعيين كلمة المرور عبر الخادم، وانتقالات الطلبات تحتاج Express أو Cloud Functions.

---

## الأسباب الثلاثة الأكثر شيوعاً لفشل الدخول

### 1. بناء بدون `.env.production` (الأكثر احتمالاً)

متغيرات `VITE_*` تُدمَج في `dist/assets/*.js` **وقت البناء فقط**. إذا نُشر `dist/` بدونها:
- شاشة بيضاء أو رسالة «إعدادات Firebase غير مكتملة»
- أو `auth/invalid-api-key` عند محاولة الدخول

### 2. نشر Hosting فقط بدون قواعد Firestore

إذا نُشر `hosting` دون `firestore:rules`:
- قواعد قديمة قد ترفض قراءة/كتابة `users/{uid}`
- رسالة: «تعذر قراءة ملف المستخدم — قواعد Firestore ترفض الطلب»

### 3. عدم تطابق معرّف قاعدة البيانات

`VITE_FIREBASE_DATABASE_ID` يجب أن يساوي:

```
ai-studio-ff261fcf-6bc2-4eb9-b21d-3a90f76ee9df
```

(نفس `firebase.json` → `firestore.database` — **ليس** `(default)`)

---

## خطوات الإصلاح اليوم (PowerShell)

```powershell
Set-Location "D:\Jamal- Al-Khair"

# 1) انسخ واملأ متغيرات الإنتاج
Copy-Item .env.example .env.production
notepad .env.production
# تأكد من VITE_* الثمانية + FIREBASE_DATABASE_ID

# 2) بناء صحيح
$env:NODE_ENV = "production"
npm ci
npm run lint
npm run build

# 3) نشر القواعد والفهارس (إلزامي)
firebase use gen-lang-client-0227374523
firebase deploy --only firestore:rules,firestore:indexes,storage

# 4أ) إن كنت تستخدم Express (موصى به للـ API):
npm start
# أو PM2 على الخادم

# 4ب) إن كنت تستخدم Firebase Hosting فقط (دخول فقط، بدون API):
firebase deploy --only hosting

# 5) مزامنة claims (بعد اعتماد مستخدمين)
npm run sync:auth-claims
```

---

## ماذا يحتاج إعادة نشر؟

| الإجراء | أين |
|:--------|:----|
| إصلاح `VITE_*` | **إعادة `npm run build`** ثم hosting أو Express |
| قواعد Firestore | `firebase deploy --only firestore:rules` |
| فهارس Firestore | `firebase deploy --only firestore:indexes` |
| SMTP / API secrets | `.env.production` على الخادم + إعادة تشغيل Express |
| تفعيل Email/Password Auth | **Firebase Console** → Authentication → Sign-in method |
| إضافة نطاق Hosting المصرّح | **Firebase Console** → Authentication → Authorized domains |

---

## مسار الدخول الأدنى (Client-only)

```
signInWithEmailAndPassword
  → fetchUserDocument(users/{uid})
  → repairOrphanUserProfile (إن لم يوجد مستند أو نقص organizationId)
  → resolveProvisionalOrganizationId
  → orgReady → لوحة التحكم
```

قواعد Firestore الحالية **تسمح** للمستخدم بقراءة مستنده:

```
match /users/{userId} {
  allow read: if isSignedIn() && (hasPermission("manage_users") || request.auth.uid == userId);
}
```

---

## اختبار سريع بعد الإصلاح

1. افتح الموقع في نافذة خاصة (Incognito)
2. سجّل دخول بحساب معتمد
3. في DevTools → Network: لا `permission-denied` على Firestore
4. في Console: لا `invalid-api-key` أو `خطأ في الإعدادات`

---

*آخر تحديث: 2026-07-10*

</div>
