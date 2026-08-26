# دليل نشر تطبيق "مؤسسة جمال الخير" على استضافة هوستنجر (Hostinger)

يوضح هذا الدليل الخطوات التفصيلية لرفع ونشر التطبيق (الواجهة React والخلفية Node.js Express) على استضافة هوستنجر.

---

## 📋 المتطلبات الأساسية قبل البدء
1. **بناء التطبيق محلياً:**
   تأكد من تشغيل أمر بناء المشروع محلياً لإنتاج الملفات النهائية:
   ```bash
   npm run build
   ```
   سيتولد مجلد باسم `dist` يحتوي على ملفات الواجهة وخادم التشغيل (`dist/server.cjs`).
2. **ملف الإعدادات البيئية (`.env`):**
   تأكد من وجود ملف `.env` في الخادم بنفس قيم الملف المحلي (خاصة مفاتيح Firebase ومتغيرات Gemini).
3. **ملف صلاحيات أدمن Firebase (`firebase-credentials.json`):**
   يجب رفع هذا الملف إلى الخادم بجانب ملفات المشروع لتتمكن الخلفية من الاتصال بـ Firebase Admin.

---

## 🛠️ الخيار الأول: النشر عبر تطبيق Node.js في لوحة hPanel (الاستضافة المشتركة/السحابية)

إذا كانت خطة الاستضافة الخاصة بك تدعم تطبيقات Node.js مباشرة من لوحة التحكم:

### الخطوة 1: إنشاء تطبيق Node.js في اللوحة
1. سجل الدخول إلى لوحة **Hostinger hPanel**.
2. انتقل إلى قسم **Node.js** في القائمة الجانبية.
3. اضغط على **Create Application** (إنشاء تطبيق).
4. اضبط الإعدادات التالية:
   * **App Root:** المجلد الرئيسي للمشروع (مثال: `public_html` أو مجلد فرعي).
   * **Application URL:** رابط موقعك (مثال: `https://yourdomain.com`).
   * **Source Directory:** مجلد الكود.
   * **Startup File:** اضبطه على `dist/server.cjs` (حيث يمثل خادم Express المجمع).
   * **Node.js Version:** اختر إصدار `20.x` أو أعلى.

### الخطوة 2: رفع ملفات المشروع
استخدم مدير الملفات (File Manager) في هوستنجر أو بروتوكول FTP لرفع الملفات التالية فقط (لا تقم برفع مجلد `node_modules`):
* مجلد `dist/` بالكامل.
* ملف `package.json` و `package-lock.json`.
* ملف `.env` (قم بتعديل المسارات إن لزم الأمر).
* ملف `firebase-credentials.json`.

### الخطوة 3: تثبيت حزم الاعتمادية (Dependencies)
1. في صفحة تطبيق Node.js في لوحة hPanel، ستجد تبويب باسم **NPM State** أو **Terminal**.
2. قم بتشغيل الأمر التالي لتثبيت الحزم المطلوبة للتشغيل فقط:
   ```bash
   npm install --omit=dev
   ```
3. بعد اكتمال التثبيت، اضغط على زر **Start** أو **Restart** لتشغيل التطبيق.

---

## ⚡ الخيار الثاني: النشر عبر خادم افتراضي خاص (Hostinger VPS) - [موصى به]

الخادم الافتراضي يوفر استقراراً تاماً لخلفية التطبيق وقدرة على إدارة العمليات في الخلفية.

### الخطوة 1: الاتصال بالخادم وتثبيت المتطلبات
اتصل بالخادم الافتراضي عبر SSH:
```bash
ssh root@YOUR_VPS_IP
```
قم بتثبيت Node.js (باستخدام NVM) و مدير العمليات PM2 و Nginx:
```bash
# تثبيت NVM و Node.js
curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.39.7/install.sh | bash
source ~/.bashrc
nvm install 20

# تثبيت PM2 عالمياً
npm install -g pm2

# تثبيت Nginx
apt update
apt install nginx -y
```

### الخطوة 2: رفع كود المشروع وتثبيت الحزم
1. ارفع ملفات المشروع (مجلد `dist`، وملفات `package.json`، و `.env`، و `firebase-credentials.json`، و `ecosystem.config.cjs`) إلى مجلد على الخادم، وليكن `/var/www/jamal-alkhair`.
2. انتقل إلى مجلد المشروع وقم بتثبيت الاعتماديات:
   ```bash
   cd /var/www/jamal-alkhair
   npm install --omit=dev
   ```

### الخطوة 3: تشغيل خادم التطبيق باستخدام PM2
قم بتشغيل خادم Node.js في الخلفية وضبطه ليعيد التشغيل تلقائياً عند إقلاع الخادم:
```bash
# تشغيل التطبيق باستخدام ملف التهيئة
pm2 start ecosystem.config.cjs

# حفظ حالة العمليات لتشغيلها تلقائياً عند إعادة تشغيل الخادم
pm2 save
pm2 startup
```
*ملاحظة: سيقوم خادم Express بالعمل داخلياً على المنفذ `3000`.*

### الخطوة 4: إعداد Nginx لتوجيه حركة المرور (Reverse Proxy)
قم بتهيئة Nginx لتوجيه الزوار من المنفذين `80` و `443` إلى خادم التطبيق العامل على منفذ `3000`.

1. افتح ملف تهيئة جديد في Nginx:
   ```bash
   nano /etc/nginx/sites-available/jamal-alkhair
   ```
2. أضف التهيئة التالية (مع استبدال `yourdomain.com` بنطاقك الفعلي):
   ```nginx
   server {
       listen 80;
       server_name yourdomain.com www.yourdomain.com;

       location / {
           proxy_pass http://127.0.0.1:3000;
           proxy_http_version 1.1;
           proxy_set_header Upgrade $http_upgrade;
           proxy_set_header Connection 'upgrade';
           proxy_set_header Host $host;
           proxy_cache_bypass $http_upgrade;
           proxy_set_header X-Real-IP $remote_addr;
           proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
       }
   }
   ```
3. قم بتفعيل التهيئة واختبار Nginx وإعادة تشغيله:
   ```bash
   ln -s /etc/nginx/sites-available/jamal-alkhair /etc/nginx/sites-enabled/
   rm /etc/nginx/sites-enabled/default
   nginx -t
   systemctl restart nginx
   ```

### الخطوة 5: تثبيت شهادة الأمان المجانية (SSL)
تثبيت شهادة SSL من Let's Encrypt لتأمين الموقع وتشغيل بروتوكول HTTPS بأمان:
```bash
apt install certbot python3-certbot-nginx -y
certbot --nginx -d yourdomain.com -d www.yourdomain.com
```
اتبع التعليمات وسيتم تجديد الشهادة تلقائياً.

---

## 🔒 تأمين ملفات الاعتمادية السحابية
* يرجى الحذر من رفع ملفات الاعتماديات مثل `firebase-credentials.json` أو `.env` إلى مستودع كود عام (مثل GitHub).
* تأكد من إضافتها لملف `.gitignore` ورفعها يدوياً وبأمان تام إلى الخادم المستضيف.
