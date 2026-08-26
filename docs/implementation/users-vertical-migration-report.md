# Users Vertical Migration Report

## 1. Executive Summary

تم تنفيذ Vertical Migration لشاشة Users على المسار `/users` باستخدام Server V2 Session وEffective Permissions وServer V2 Users API فقط. لم تُحذف أو تُعدّل الشاشة القديمة وظيفيًا، وبقيت متاحة لمسارات Legacy الحالية وفق بوابة الحفاظ البصري.

التنفيذ البرمجي والاختبارات وBuild ناجحة. كشف التحقق اللاحق أن الخطأ الأول الفعلي كان فشل Vite في حل `virtual:pwa-register/react`: أصبح `VitePWA` مسجلًا في Production فقط بينما ظل `MainApp.tsx` يستورد الـvirtual module في جميع الأوضاع. أُعيد تسجيل Plugin في Development مع `devOptions.enabled: false`، وبذلك يبقى الـvirtual module متاحًا دون تشغيل Development Service Worker، وتبقى PWA الإنتاجية كما هي.

نجحت المعاينة الحية لمسار `/users` أمام Server V2 الحقيقي لمدة 60 ثانية بلا `Invalid hook call` أو Console errors، وأظهرت حالة 401 الآمنة `تسجيل الدخول مطلوب`. بقي إكمال المعاينة المصادق عليها والصور محجوبًا لأن متصفح التحقق لا يملك جلسة المسؤول أو كلمة مرور إدارية، ولا يجوز استخدام بيانات fixture وفق هذه المهمة.

## 2. Legacy Analysis

الشاشة القديمة تحافظ على ترتيب مألوف:

- عنوان إدارة المستخدمين وزر الإضافة أعلى الصفحة.
- جدول كثيف يعرض الموظف والبريد والدور والحالة وتاريخ الانضمام.
- إجراءات تعديل، تغيير الحالة، الأدوار والصلاحيات، والحذف على مستوى الصف.
- نوافذ منبثقة للإنشاء والتعديل والتأكيد.

النسخة الجديدة حافظت على هذا التسلسل والكثافة دون إعادة تصميم Workflow. لم تستورد أي Firebase أو Firestore أو Legacy Context أو Legacy Service.

## 3. Server V2 Integration

أضيف Adapter typed مستقل يغطي:

- `GET /api/v2/users` للقائمة والبحث والفلاتر والترتيب والتقسيم.
- `GET /api/v2/users/:userId` للتفاصيل.
- `POST /api/v2/users` للإنشاء.
- `PATCH /api/v2/users/:userId` للتعديل.
- `PATCH /api/v2/users/:userId/status` للتفعيل والتعطيل.
- `PATCH /api/v2/users/:userId/roles-permissions` للدور والصلاحيات.
- `DELETE /api/v2/users/:userId` للحذف المنطقي.

لا تقبل الواجهة `organizationId` ولا ترسله؛ يستمده Server V2 من جلسة المستخدم ويقيد جميع الاستعلامات بالمؤسسة.

## 4. Visual Preservation

- نفس موضع عنوان الشاشة وزر الإضافة.
- نفس شريط البحث/الفلترة قبل الجدول.
- نفس أعمدة المعلومات الأساسية وإجراءات الصف.
- نفس نمط النوافذ للإنشاء والتعديل والتفاصيل والتأكيد.
- تحسين RTL، التركيز، labels، الأسماء الميسرة للأزرار، responsive table، والألوان الدلالية باستخدام JDL tokens.
- لا توجد ألوان inline أو اعتماد بصري على مكونات Legacy.

## 5. Functional Verification

| Capability | Result |
| --- | --- |
| List / Search / Filters | Implemented |
| Details | Implemented |
| Create / Update | Implemented |
| Enable / Disable | Implemented |
| Soft Delete | Implemented |
| Roles / Permissions | Implemented عبر عقد Server V2 |
| Last Admin Protection | Enforced by Server V2 + destructive self-action guards in UI |
| Tenant Isolation | Enforced by authenticated Server V2 organization context |
| Pagination / Sorting | Implemented server-side |

## 6. API Verification

اختبارات Adapter تثبت mapping لجميع العمليات إلى `/api/v2/users` وعدم استخدام Legacy API. Server V2 regression شغّل اختبارات Users الخاصة بالإنشاء والتفاصيل والقائمة والتحديث والحذف والحالة والأدوار والصلاحيات وحماية آخر مدير بنجاح.

## 7. Permissions

- المسار الجديد ظاهر فقط مع `manage_users`.
- `ServerV2Users` يغلق الوصول عند غياب الجلسة أو الصلاحية.
- القائمة وجميع عمليات mutation محمية أيضًا بـ`requireEffectivePermission('manage_users')` في Server V2.
- الحساب الحالي لا يستطيع من الواجهة تعطيل نفسه أو حذف نفسه أو تغيير دوره.

## 8. Screenshots

لم تُنتج صور اعتماد مزيفة. تم مؤقتًا اختبار آلية الالتقاط باستخدام Preview fixture، ثم حُذفت جميع الصور الناتجة فور تأكيد أن المهمة تشترط بيانات Server V2 حقيقية.

الصور العشر المطلوبة ما زالت محجوبة فقط لأن متصفح التحقق لا يملك refresh session حقيقية أو كلمة مرور Primary System Admin. أمام Server V2 الحقيقي ظهرت حالة 401 الصحيحة واستقرت بلا Runtime errors. يلزم تسجيل دخول المسؤول داخل متصفح التحقق، ثم يمكن التقاط الصور دون أي تعديل إضافي في Users.

## 9. Tests

| Command | Result |
| --- | --- |
| `npm run typecheck` | PASSED |
| `npm run lint` | PASSED (`lint` مطابق حاليًا لـTypeScript check) |
| Users focused frontend tests | PASSED — 3/3 |
| `npm run test:frontend` | PASSED — 21 files / 116 tests |
| `npm run build` | PASSED — 4667 modules |
| Server V2 regression | PASSED — 127 files / 613 tests؛ اختبار DB auth integration واحد skipped |
| Vite live runtime | PASSED — 60 seconds، no invalid hook، no Console errors |
| Real Server V2 unauthenticated flow | PASSED — fail-closed `تسجيل الدخول مطلوب` |
| Authenticated live Users flow | NOT EXECUTED — administrative browser session unavailable |
| Screenshot generation | BLOCKED — real authenticated session required; fixture images removed |

المحاولة الأولى لتشغيل Server V2 regression داخل العزل فشلت بـEPERM في `.vite-temp`؛ أُعيد الأمر خارج العزل ونجح بالكامل.

## 10. Remaining Observations

- يلزم تسجيل دخول Primary System Admin داخل متصفح التحقق لإكمال العمليات المصادق عليها والتنقل والصور.
- بعد توفر الجلسة يجب التقاط الصور العشر المطلوبة وإنشاء `preview-index.md`.
- لا يوجد blocker داخل Users API أو Users UI tests أو production Build.
- لم تُضف Features جديدة ولم يُعدّل Backend.

## 11. Legacy Status

`RETAINED PENDING PRODUCT OWNER APPROVAL`

لم تُحذف شاشة Users القديمة ولن تُحذف قبل عرض Screenshots الحقيقية واعتماد مالك المنتج.

## 12. Invalid Hook Call Root Cause

الأدلة الفعلية:

- `npm ls react react-dom zustand --all` أعاد React وReactDOM 18.3.1 فقط، وجميع المستهلكين `deduped`.
- البحث عن `react/package.json` و`react-dom/package.json` وجد نسخة واحدة لكل منهما داخل root `node_modules`.
- Vite debug resolution حل `react` و`react-dom` إلى نفس root.
- Console السابق أظهر Zustand يستورد React من dependency chunk بينما ReactDOM جاء من chunk ذي hash مختلف.
- Vite debug plugins أظهر `vite-plugin-pwa:dev-sw` في Development.
- على origin نظيف وبعد تعطيل PWA في Development اختفى الخطأ بالكامل دون تعديل Users أو Zustand.

السبب الجذري هو Development Service Worker/cache stale مع Vite optimized dependency generations، وليس conditional hook أو provider composition أو استدعاء Component كدالة.

## 13. Fix Applied

- الإبقاء على `resolve.dedupe: ['react', 'react-dom']` كضمان عام.
- تسجيل `VitePWA(...)` في Vite بجميع الأوضاع حتى يوفّر الـvirtual module، مع `devOptions.enabled: false` لمنع Development Service Worker.
- تنظيف Vite generated cache وإعادة تشغيل Vite من جلسة نظيفة.
- لم يتغير Users business logic أو Server V2/Auth contract.
- Production build ما زال يولّد PWA و`sw.js` بنجاح؛ مستوى إنتاج PWA لم يُخفض.

## 14. Live Browser, Console and Network Result

- Frontend Vite الحقيقي: يعمل على localhost.
- Server V2 الحقيقي: `/api/v2/users` أعاد 401 دون مصادقة، ما يثبت أن proxy يصل إلى Server V2 لا fixture.
- فتح `/users` مباشرة: لا blank screen؛ عرض حالة تسجيل الدخول المطلوبة.
- Direct reload: لا `Invalid hook call` بعد الإصلاح.
- مراقبة 60 ثانية: الواجهة مستقرة، Console errors = 0.
- 401: تحقق حيًا.
- 403: مغطى باختبارات Auth/Application Shell وServer V2؛ لم يُختبر حيًا لغياب جلسة مستخدم محدود الصلاحية.
- session restore المصادق، التنقل Dashboard ↔ Users، وطلبات Users الناجحة: متوقفة على جلسة المسؤول الحقيقية.

## 15. Static Safety Results

- Firebase/Firestore/onSnapshot/legacy scan في `src/features/users` و`users-integration.tsx`: `NO_MATCHES`.
- React resolution: نسخة root واحدة، وجميع المستهلكين deduped.
- Focused Users/Auth/Application Shell: 9 files / 57 tests passed.
- Design System: 9 files / 33 tests passed.
- Frontend regression: 21 files / 116 tests passed.
- TypeScript، lint، production build: PASSED.

## 16. Users Runtime Exception Root Cause Verification

تمت إعادة إنتاج شاشة الخطأ على الأصل الفعلي `http://127.0.0.1:3000/#/users`. سجل المتصفح أثبت الرسالة التالية:

- `TypeError: Cannot read properties of null (reading 'useEffect')`.
- موضع الاستدعاء: `App` في `src/App.tsx:75`.
- Component stack: `<App>` في `src/App.tsx:73`.
- React hook حُمّل من `chunk-I322MKHD.js?v=94f6334a` بينما React renderer حُمّل من `chunk-6IWKAZQE.js?v=06b68e51`.

لم توجد نسخة React ثانية في `node_modules`. السبب الحقيقي كان Service Worker قديمًا من `public/sw.js` يعمل بنمط stale-while-revalidate على أصل التطوير، ويخزن ملفات Vite optimizer ذات hashes مختلفة. لذلك مزج المتصفح جيلين من React runtime داخل الصفحة نفسها.

## 17. Minimal Runtime Fix

أضيف إلى `vite.config.ts` Plugin يعمل في `serve` فقط ويحقن ملف JavaScript خارجيًا غير inline. في أول تحميل تطويري يقوم بما يلي:

- إلغاء تسجيل Service Workers القديمة على أصل التطوير.
- حذف Cache Storage القديمة على الأصل نفسه.
- إعادة تحميل واحدة فقط عند العثور على runtime قديم.
- حفظ رقم نسخة التنظيف في `sessionStorage` لمنع reload loop.

لا يعمل هذا Plugin في Production، ولا يغيّر Users أو Auth أو Server V2، ولا يضيف `unsafe-inline`. يبقى PWA الإنتاجي مولدًا من `VitePWA` ونجح Production build في إنشاء `dist/sw.js` و`registerSW.js`.

## 18. Live Re-verification

بعد إعادة تشغيل Vite وفتح نفس الأصل والمسار مباشرة:

- نُفذ تنظيف Service Worker/Cache ثم حدث reload تلقائي واحد.
- اختفت Error Boundary ورسالة `عذراً، حدث خطأ غير متوقع`.
- لم يظهر `Invalid hook call` أو runtime exception في السجل الجديد.
- اكتمل اتصال Vite HMR في الجولة النظيفة.
- المسار أعاد الحالة الآمنة `تسجيل الدخول مطلوب` لأن متصفح التحقق لا يملك جلسة مسؤول حقيقية.
- طلب Server V2 غير المصادق عليه بقي fail-closed بـ401؛ لا يوجد failed Product API جديد يفسر الاستثناء.

السجل يحتفظ بالرسائل القديمة قبل reload كدليل على التشخيص، وتوقيتها يسبق سجل الجولة النظيفة. لم يكن الاستثناء صادرًا من Users component أو API response.

## 19. Verification After Fix

| Verification | Result |
| --- | --- |
| `npm run typecheck` | PASSED |
| `npm run lint` | PASSED |
| Users/Auth/Application Shell focused tests | PASSED — 9 files / 57 tests |
| `npm run build` | PASSED — 4667 modules; production PWA generated |
| Live direct `/users` load | PASSED — no Error Boundary/runtime exception |
| Authenticated Users functions | NOT EXECUTED — no administrative browser session supplied |

تم إصلاح Runtime Exception نفسه والتحقق منه حيًا. يبقى الحكم العام `BLOCKED` فقط لأن معيار Vertical Migration السابق يتطلب ظهور شاشة Users المصادق عليها، التحقق من وظائفها الحية، وتوليد الصور؛ لا يجوز إعلان `COMPLETED` اعتمادًا على حالة 401 أو بيانات وهمية.

## 20. PWA Virtual Module Compile Failure — Definitive Correction

أثبت Console أن العطل الأول في الجولة الأخيرة لم يكن Error Boundary أو Hooks داخل Users، بل:

- `Failed to resolve import: virtual:pwa-register/react` داخل `src/app/MainApp.tsx`.
- ثم `Failed to fetch dynamically imported module: src/app/MainApp.tsx` نتيجة فشل التحويل الأول.

المراجعة أثبتت أن `vite-plugin-pwa@1.2.0` مثبت فعليًا ومعلن في `package.json`. الخلل كان في `vite.config.ts`: التعبير `mode === 'production' && VitePWA(...)` أزال Plugin بالكامل في Development، لذلك لم يعد Vite يعرف الـvirtual module الذي يستورده `MainApp` استيرادًا ثابتًا.

الإصلاح المحافظ:

- إبقاء `VitePWA(...)` مسجلًا في Development وProduction.
- إضافة `devOptions: { enabled: false }`؛ أي أن Plugin يوفر module resolution فقط في Development ولا يسجل Service Worker تطويريًا.
- عدم تغيير `MainApp.tsx` أو Users أو Server V2 أو أي Business Logic.
- عدم تعطيل PWA الإنتاجية؛ `npm run build` ولّد `dist/sw.js` و`registerSW.js` بنجاح.

أدلة التشغيل الحي بعد الإصلاح:

- تحويل `GET /src/app/MainApp.tsx` نجح بـHTTP 200.
- الاستيراد المحول أصبح `/@vite-plugin-pwa/virtual:pwa-register/react`.
- طلب الـvirtual module نفسه نجح بـHTTP 200 و`text/javascript`.
- جلسة متصفح جديدة فتحت `/users` دون `Failed to resolve import` أو `Failed to fetch dynamically imported module` أو أي Console error.
- لم تظهر شاشة الخطأ؛ ظهرت حالة `تسجيل الدخول مطلوب` لأن جلسة المسؤول غير متاحة في متصفح التحقق.
- TypeScript وlint نجحا، والاختبارات المركزة نجحت 57/57، وProduction build نجح عبر 4667 module.

## Unified Server V2 Login and Organization Selector

### Previous state and UI consolidation

كانت شاشة Server V2 منفصلة على `/login` وتحتوي حقل مؤسسة نصيًا وخيار `العودة إلى النظام القديم`، بينما `/` يشغّل Legacy providers و`MainApp`. أصبحت `/` و`/login` تعرضان نموذج Server V2 نفسه مباشرة. حُذف `onLegacy` والرابط المرئي وأي نص يصف نظامًا قديمًا أو جديدًا. الزر الوحيد للإرسال هو `تسجيل الدخول`.

### Organization discovery contract

أضيف `GET /api/v2/auth/organizations` دون جلسة لأنه يسبق المصادقة. يستعلم Repository بشرط `status = ACTIVE` و`deletedAt = null`، بترتيب ثابت وحد أقصى 100، ويعيد فقط `{slug,name}`. لا يعيد id أو settings أو users أو permissions أو counts أو بيانات مالية. يطبق limiter مستقل باسم `organization-discovery` وحده 30 طلبًا في نافذة السياسة العامة، وتبقى الأخطاء عبر error middleware المشترك.

قرار الخصوصية: متطلبات المنتج تنص صراحة على عرض المؤسسات المسجلة والنشطة في قائمة عامة قبل الدخول. لذلك تم اعتماد كشف الاسم العام والـslug فقط، دون أي metadata تشغيلية أو دليل على وجود مستخدم. رسائل فشل الدخول تبقى عامة ولا تكشف إن كان البريد موجودًا.

### Selector and login flow

- القائمة Native Select قابلة للوصول وتدعم keyboard وRTL تلقائيًا.
- Loading وempty وnetwork error وretry ممثلة صراحة.
- المؤسسة الوحيدة تُختار تلقائيًا؛ تعدد المؤسسات يعرض `اختر المؤسسة`.
- القيمة لا يمكن كتابتها يدويًا، ويُرفض الإرسال إن لم تعد موجودة في القائمة المحملة.
- يمكن حفظ slug غير الحساس فقط في `localStorage`، ولا تُحفظ كلمة المرور أو Token.
- Auth Client العام يجلب المؤسسات دون Authorization ثم يرسل `{organization,email,password}` إلى عقد Login الحالي.
- Provider يستدعي `/auth/me` بعد نجاح Login ويحتفظ بسلوك refresh/session restore الحالي.
- أضيف إظهار/إخفاء كلمة المرور دون تغيير عقد المصادقة.

### Route/provider isolation and network evidence

المساران `/` و`/login` أصبحا داخل `ErrorBoundary → AuthSessionProvider → HashRouter → JDL Login` ولا يشغّلان `LegacyApplicationProviders` أو `MainApp`. بقي Legacy مؤقتًا فقط للمسارات غير المهاجرة. المساران `/dashboard` و`/users` يظلان Server V2 فقط.

في التحقق الحي:

- `GET http://127.0.0.1:4000/api/v2/auth/organizations` أعاد 200 من PostgreSQL.
- الاستجابة الحقيقية احتوت مؤسستين نشطتين بالـslugs `jamal-al-khair` و`jamal-khair-main`، والاسم العام `Jamal Al-Khair`، دون حقول إضافية.
- `/` عرض نموذجًا واحدًا وقائمة منسدلة وخيارين حقيقيين، بلا حقل مؤسسة نصي أو رابط Legacy.
- Console errors = 0.
- لم تظهر رسائل أو طلبات إلى Identity Toolkit أو Firestore أو Firebase Installations في مسار الدخول المرصود.
- لم يُنفذ Login حي ناجح لأن بيانات اعتماد Primary Admin غير متاحة لمتصفح التحقق؛ لذلك لم تُتحقق `/auth/me` وDashboard وUsers وsession restore حيًا في هذه الجولة.

### Tests and verification

| Check | Result |
| --- | --- |
| Server V2 typecheck | PASSED |
| Organization/Auth focused tests | PASSED — 3 files / 11 tests |
| Frontend typecheck | PASSED |
| Login/Auth/Users focused tests | PASSED — 4 files / 25 tests |
| Login screen focused rerun | PASSED — 1/1 |
| Frontend lint | PASSED |
| Frontend production build | PASSED — 4667 modules |
| Server V2 build | BLOCKED BY ENVIRONMENT — Windows EPERM writing existing `server-v2/dist` files |
| Live organization discovery | PASSED — PostgreSQL-backed 200 |
| Authenticated live login | NOT EXECUTED — administrative credential unavailable |
| Required screenshots | NOT GENERATED — success Dashboard image requires authenticated session |

اختبار Endpoint يثبت الـsafe projection والحد، واختبار rate limit يثبت 429 بعد الحد. اختبار الواجهة يثبت الاختيار التلقائي للمؤسسة الوحيدة، إرسال slug الصحيح، استدعاء `/auth/me` عبر Provider، وعدم وجود زري Server V2/Legacy السابقين.

### Remaining legacy scope

لم يُحذف `LegacyMainApp` أو Legacy providers لأن وحدات أخرى غير مهاجرة ما زالت تعتمد عليها. لا يوجد مدخل مرئي لها من شاشة الدخول الجديدة. يتطلب الحكم `COMPLETED` تسجيل دخول حقيقي ناجح، فحص Network المصادق، session restore، Dashboard وUsers، الصور الثماني، ونجاح Server V2 build دون قفل `dist`.

## Final Decision

`UNIFIED SERVER V2 LOGIN & ORGANIZATION SELECTOR: BLOCKED`
