# المرحلة 00: تثبيت خط الأساس وحماية النسخة الحالية

تاريخ القياس: 2026-08-01 (Africa/Cairo)

## 1. ملخص الحالة قبل التنفيذ

- جذر المشروع: `D:\Jamal- Al-Khair`.
- المشروع مستودع Git قائم، وشجرة العمل غير نظيفة قبل المرحلة.
- لم تُنفذ أي إصلاحات تطبيق، Migration، Seed، نشر، Commit، Push، أو كتابة إلى Firebase.
- كانت هناك 104 خانة في `git status --porcelain` بعد البناء؛ 82 منها تخص `dist`، بينما كانت تعديلات المصدر والقواعد والنشر موجودة مسبقًا وتم الحفاظ عليها.
- توجد ملفات بيئة واعتماد Firebase محتملة الحساسية ومتتبعة في Git. لم تُعرض قيم الأسرار ولم تُنسخ ملفات البيئة أو المفاتيح إلى تقرير أو Backup متتبع.

## 2. Git baseline

| البند | القيمة |
|---|---|
| الفرع | `cursor/beneficiary-print-governance-sync` |
| upstream | `origin/cursor/beneficiary-print-governance-sync` |
| HEAD | `a6d4563dbd041d6e137894f056a27f5cdb5e3fd7` |
| وصف آخر Commit | `a6d4563`، بتاريخ `2026-07-12T03:02:34+03:00`، الرسالة `osama` |
| التزامن مع upstream قبل القياس | `+0 / -0` |
| remote | `origin` على مستودع GitHub (لم يُنفذ اتصال أو Push) |
| الفروع المهمة | الفرع الحالي و`main` محليًا وعن بعد |
| Tags | لا توجد Tags محلية |
| Releases | لا توجد أدلة محلية على Releases؛ لم يُستعلم عن GitHub Releases |

### التغييرات القائمة قبل المرحلة

كانت التغييرات غير الخاصة بـ`dist` تشمل: `.firebase/hosting.ZGlzdA.cache`، `firestore.rules`، `package.json`، `server.ts`، عدة ملفات تحت `src/`، ملفات نشر Hostinger وPM2، وملفات غير متتبعة منها تقرير تدقيق سابق وسكربت عد بيانات. لم يتم التراجع عن أي منها. أعاد أمر البناء توليد ملفات `dist`، وهو أثر متوقع لأمر القياس الإلزامي.

## 3. Toolchain baseline

| الأداة | الإصدار/الحالة |
|---|---|
| OS | Microsoft Windows NT `10.0.26200.0` |
| Node.js | `v24.16.0` |
| npm | `11.13.0` |
| Firebase CLI | `15.25.1` عبر `npx -y firebase-tools@latest` |
| Vite | `6.4.3` كما ظهر في البناء |

ملفات `package.json` المكتشفة: الجذر، `functions/package.json`، و`libs/node-domexception-mock/package.json`.

Scripts الجذرية: `predev`, `dev`, `build`, `start`, `clean`, `lint`, `sync:auth-claims`, `report:users`, `migrate:org-slugs`, `audit:data`, `cleanup:policy-axes`, `sync:governance`, أوامر TestSprite، وأوامر Electron/Tauri. يحتوي `functions/package.json` على `build` و`deploy`.

ملفات البيئة الموجودة (أسماء ملفات فقط): `.env`, `.env.example`, `.env.local`, `.env.production`, `.env.testsprite`.

## 4. نسخة الحماية وManifest

أُنشئت نسخة حماية خارج مجلد المشروع في:

`C:\Users\NUMBER~1\AppData\Local\Temp\jamal-alkhair-phase00-20260801-220205`

وتحتوي على:

- `working-tree.patch`: Patch ثنائي للتغييرات المتتبعة مقارنة بـHEAD قبل تشغيل اختبارات البناء.
- `manifest.json`: المسار والحجم وSHA-256 للملفات غير الحساسة خارج `.git`, `node_modules`, `dist`, `build`, `.secrets` وملفات البيئة/الاعتمادات المحتملة.
- `critical-configs/`: نسخ من `package.json`, `package-lock.json`, `firebase.json`, `firestore.rules`, `firestore.indexes.json`, `storage.rules`, `vite.config.ts`, `tsconfig.json` وإعدادات `functions`.
- `safe-untracked/`: فقط وثيقة التدقيق السابقة وسكربت العد. أزيلت من النسخة المؤقتة نسخة CSV والتكوين المحلي احتياطًا لاحتمال احتوائهما بيانات حساسة؛ لم تُمس أصولهما.

لم تُنسخ `.env*` أو `.secrets` أو `firebase-credentials.json` أو مفاتيح خاصة إلى النسخة الحرجة أو Manifest.

## 5. Build baseline وقياسات `dist`

| القياس | النتيجة |
|---|---|
| `npm run lint` | نجح، exit 0 (`tsc --noEmit`) |
| `npx tsc --noEmit` | نجح، exit 0 |
| `npm run build` | نجح، exit 0؛ 4580 module؛ Vite ثم esbuild للخادم |
| عدد ملفات `dist` | 68 |
| الحجم الكلي | 11,845,836 bytes (11.30 MiB) |
| `dist/server.cjs` | نحو 52.1 KiB، مع source map نحو 70.2 KiB |

أكبر Chunk برمجي هو `vendor-core-BTMYuujN.js` بحجم 1,580,696 bytes، ثم `vendor-firebase-DVxMIkvY.js` بحجم 664,766 bytes، ثم `vendor-pdf-lnGLa0-n.js` بحجم 545,967 bytes. أصدر Vite تحذير Chunk أكبر من 1200 KiB، وتحذيرًا بأن `NODE_ENV=production` داخل ملف `.env` غير مدعوم بهذه الصورة.

## 6. Dependency audit baseline

شُغل `npm audit --json` دون إصلاح تلقائي. النتيجة: 16 ثغرة إجمالًا: 0 حرجة، 12 عالية، 3 متوسطة، و1 منخفضة. تشمل الحزم المتأثرة مباشرة أو عبرية `electron-builder`, `react-router-dom`, `react-router`, `body-parser`, `postcss`, `protobufjs`, `fast-uri`, `fast-xml-parser`, `tar`, و`brace-expansion`. لم يُستخدم `npm audit fix` أو `--force`.

## 7. Firebase baseline

| البند | النتيجة |
|---|---|
| Firebase Project ID | `gen-lang-client-0227374523` |
| Active CLI project | `gen-lang-client-0227374523` |
| Firestore Database ID المستهدف في التطبيق والخادم | `ai-studio-ff261fcf-6bc2-4eb9-b21d-3a90f76ee9df` |
| نوع القاعدة | `FIRESTORE_NATIVE` |
| Edition | `ENTERPRISE` |
| الموقع | `europe-west2` |
| `(default)` | غير موجودة؛ المشروع يستخدم Named Database |
| Delete protection | معطل |
| Point-in-time recovery | معطل |

كشف أمر القراءة `firestore:databases:list` قاعدتين مسماتين في المشروع: القاعدة المستهدفة أعلاه، وقاعدة أخرى باسم `ai-studio-ed11a71a-1212-4792-962f-79d61d93396d`. تتفق `.env` و`.env.production` وتهيئة الواجهة والخادم على القاعدة المستهدفة. **تصحيح المرحلة 01:** يحتوي `firebase.json` بالفعل على `firestore.database` بالقيمة `ai-studio-ff261fcf-6bc2-4eb9-b21d-3a90f76ee9df`؛ لذا يستهدف نشر Firestore عبر هذا الملف القاعدة الصحيحة. الخطر المتبقي يخص أوامر CLI التي تتطلب تمرير `--database` صراحة، وليس `firebase deploy` المهيأ بهذا الملف.

شُغل `npm run audit:data` للقراءة فقط، وأعلن صراحة المشروع والقاعدة المستهدفين الصحيحين. وجد `users (root): 0` ولم يجد سجلات في مجموعات المؤسسات المحددة داخل السكربت أو مجموعات legacy الأربع التي يفحصها. لذلك: **لم تُكتشف بيانات فعلية ضمن النطاق الذي فحصته الأداة، ولا يمكن الجزم بأن القاعدة خالية كليًا من Collections أو مؤسسات غير مدرجة في السكربت**. لم تُنشأ أو تُعدل بيانات.

## 8. جرد تقني مختصر

### Endpoints المكتشفة نصيًا

تشمل المسارات: `/api/admin/check-national-id`, `/api/admin/users`, `/api/admin/send-board-notice-email`, `/api/admin/send-welcome-email`, `/api/auth/password-reset`, `/api/ocr`, `/api/ai-analyze`، إضافة إلى مجموعات modular مثل `/admin`, `/auth`, `/requests`, `/finance`, `/beneficiaries`, `/budgets`, `/transactions`, `/journal-transactions`, `/audit-logs` ومسارات workflow/authorization/payroll/staff. هذا جرد نصي وليس إثباتًا أن كل المسارات مربوطة بنقطة تشغيل الإنتاج.

### Collections المكتشفة في الكود

`activityLogs`, `ai_admin_rate_limits`, `aidRequests`, `audit_logs`, `authorization_change_requests`, `beneficiaries`, `boardMembers`, `budgets`, `cost_centers`, `counters`, `eligibilityCriteria`, `financial_audit_logs`, `financial_idempotency`, `governance_audit_logs`, `journal_transactions`, `notifications`, `notifications_queue`, `organizations`, `settings`, `staffMembers`, `staffPayments`, `users`, `workflow_history`, `workflow_idempotency`, `workflow_tasks`.

### ملفات الخادم والنشر وFirebase

- نقطة التشغيل الحالية: `server.ts`، مع بنية modular تحت `server/routes`, `server/middleware`, `server/services` و`server/aiAdmin`.
- Firebase: `.firebaserc`, `firebase.json`, `firebase-applet-config.json`, `firebase-blueprint.json`, `firestore.rules`, `firestore.indexes.json`, `storage.rules`, `cors.json`، وملفات اعتماد محتملة الحساسية أدناه.
- النشر: `ecosystem.config.cjs`, `hostinger_deployment.md`, `docs/hostinger-migration-plan.md`, وFirebase Hosting config. لم توجد Workflows تحت `.github/workflows` في الجرد.

## 9. الأسرار المحتملة (دون قيم)

ملفات حساسة أو محتملة الحساسية المتتبعة حاليًا: `.env`, `.env.local`, `.env.production`, `.env.testsprite`, `.secrets/firebase-service-account.json`, `firebase-credentials.json`. كما توجد `.env.example` وملفات شرح داخل `.secrets`، وهي ليست أسرارًا بالضرورة لكن يجب تدقيق محتواها في المرحلة الأولى.

أسماء متغيرات حساسة محتملة المكتشفة فقط: `GEMINI_API_KEY`, `SMTP_PASS`, `SMTP_USER`, `FIREBASE_SERVICE_ACCOUNT_PATH`, `VITE_FIREBASE_API_KEY`، ومجموعة `TESTSPRITE_TOKEN_*`. لم تُسجل قيمها في هذا التقرير.

## 10. الملفات المعدلة بواسطة هذه المرحلة

- `docs/production-readiness/phase-00-baseline.md`: تقرير المرحلة المطلوب.
- `dist/**` و`.firebase/hosting.ZGlzdA.cache`: أعاد أمر البناء الإلزامي توليد/تحديث مخرجات موجودة مسبقًا؛ لم تُجر تعديلات مصدر لمعالجة النتائج.
- `tmp/pdfs/phase-plan/**`: ملفات عرض مؤقتة للتحقق البصري من صفحات PDF المصدر، وتُحذف قبل تسليم المرحلة.

لم تُعدل ملفات التطبيق أو القواعد أو إعداد Firebase يدويًا في هذه المرحلة.

## 11. الأوامر المنفذة

- أوامر Git للفرع وHEAD والحالة وremote والفروع وTags.
- `node --version`, `npm.cmd --version`.
- جرد ملفات المشروع و`package.json` وScripts وملفات البيئة/Firebase/الخادم والنشر.
- إنشاء Patch وManifest ونسخ الإعدادات الحرجة خارج المشروع.
- `npm.cmd run lint`.
- `npx.cmd tsc --noEmit`.
- `npm.cmd run build`.
- `npm.cmd audit --json` (أعيد خارج sandbox بعد فشل الشبكة الأول).
- `npx.cmd -y firebase-tools@latest --version` و`use`.
- `firestore:databases:list` و`firestore:databases:get` للقراءة فقط.
- `npm.cmd run audit:data` للقراءة فقط.

## 12. المخاطر وموانع المرحلة التالية

1. ملفات بيئة وService Account محتملة الحساسية متتبعة في Git؛ يلزم احتواء أمني وفحص history وتدوير يدوي في المرحلة الأولى.
2. 12 ثغرة npm عالية و3 متوسطة ما زالت مفتوحة؛ لم تُصلح ضمن مرحلة baseline.
3. توجد قاعدتا Firestore مسماتان؛ يحدد `firebase.json` القاعدة الصحيحة عبر `firestore.database`. يلزم فقط تمرير `--database` صراحة في أوامر CLI التي لا تعتمد إعداد النشر.
4. Delete Protection وPITR معطلان على القاعدة المستهدفة.
5. أداة عد البيانات محدودة بقائمة مؤسسات وCollections ثابتة؛ لا تكفي لإثبات خلو القاعدة بالكامل.
6. شجرة العمل شديدة الاتساخ، ومخرجات `dist` متتبعة؛ يجب فصل تغييرات المراحل بعناية.
7. إصدار Node الحالي 24 وليس إصدار LTS مثبتًا في وثيقة المشروع، ويجب تحليل التوافق قبل الإنتاج.
8. Chunk أساسي كبير وتحذير Vite متعلق بـ`NODE_ENV`.
9. لا يجوز بدء المرحلة الأولى قبل مراجعة هذا التقرير واعتماده.

## 13. معايير القبول

| المعيار | النتيجة | الدليل |
|---|---|---|
| توثيق الفرع والCommit والحالة | ناجح | قسم Git baseline |
| حفظ Patch أو Backup آمن للتغييرات غير المرفوعة | ناجح | Patch وManifest ونسخ الإعدادات خارج المشروع، مع استبعاد الأسرار |
| قياس lint وTypeScript وbuild وaudit | ناجح | lint/typecheck/build exit 0؛ audit موثق بنتائجه |
| تحديد Project ID وDatabase ID | ناجح | تحقق محلي وFirebase CLI من المشروع والقاعدة المسماة |
| التأكد من عدم تعديل البيانات | ناجح | كل استعلامات Firebase للقراءة فقط؛ لا Migration/Seed/Deploy |
| عدم عرض أو نسخ قيمة أي سر | ناجح | عُرضت أسماء فقط؛ استُبعدت الملفات الحساسة من النسخة الآمنة والتقرير |
| إنشاء تقرير المرحلة | ناجح | هذا الملف |

## قرار المرحلة

تم استيفاء معايير قبول تثبيت خط الأساس، مع بقاء المخاطر أعلاه لتُعالج في مراحلها المخصصة.

`PHASE 00: PASSED`
