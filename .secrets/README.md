# مجلد الأسرار المحلي (لا يُرفع إلى Git)

ضع هنا ملف **Firebase Service Account** بعد تنزيله من Console:

```
firebase-service-account.json
```

## إنشاء الملف من Firebase Console

1. [Firebase Console](https://console.firebase.google.com/) → المشروع `gen-lang-client-0227374523`
2. **Project settings** (⚙️) → **Service accounts**
3. **Generate new private key** → **Generate key**
4. انسخ الملف المُنزَّل إلى هذا المجلد باسم `firebase-service-account.json`

## ضبط `.env.production`

```env
FIREBASE_SERVICE_ACCOUNT_PATH=D:\Jamal- Al-Khair\.secrets\firebase-service-account.json
```

> **Windows:** استخدم شرطة مائلة للخلف `\` أو مساراً مطلقاً. لا تضع علامات اقتباس حول المسار.

بدون هذا الملف يعمل الخادم في **وضع static-only** (الواجهة فقط) — مسارات `/api/*` ترجع `503`.
