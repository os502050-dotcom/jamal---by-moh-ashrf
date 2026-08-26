# Primary System Administrator Login & Account Migration Fix

## 1. Executive Summary

تم إثبات السبب الجذري قبل التعديل. شاشة الدخول التي عرضت رسالة «طلبك قيد المراجعة» هي شاشة Firebase Legacy، وليست Server V2. حساب Firebase Auth للبريد `os502050@gmail.com` موجود ومفعّل وموثّق، واسمه `D. Osama salah`، لكن مستند `users/{uid}` المقابل غير موجود في Firestore. مسار Legacy يبني عندئذ مستخدمًا مؤقتًا بحالة `Pending` ويفشل مغلقًا، ولذلك ظهرت الرسالة رغم وجود claims إدارية في Firebase Auth.

أضيفت أداة Server V2 رسمية idempotent وtenant-safe لتثبيت/ترحيل المدير الأساسي، ومسار Login رسمي لـServer V2 داخل الواجهة. لم تُضف whitelist، ولم يحدث bypass للحالة أو الصلاحيات، ولم تُعدّل كلمة مرور موجودة. اكتمل الكود والاختبار والبناء، لكن التصحيح الحي لسجل PostgreSQL وتسجيل الدخول الحي لم يكونا ممكنين لأن PostgreSQL غير متاح في البيئة الحالية؛ لذلك لا يجوز إعلان الاكتمال الحي.

## 2. Root Cause Evidence

- `src/app/auth/useAuthFlow.ts` ينفذ `signInWithEmailAndPassword` ويقرأ ملف Firestore ثم يحوّل الملف الغائب/غير المعتمد إلى `Pending`.
- `src/app/auth/AuthGateScreen.tsx` هو مصدر النص العربي الظاهر.
- لم يحدث Server V2 login من الشاشة القديمة؛ Provider كان يستطيع restore فقط، ولم تكن هناك شاشة Login موصولة به.
- فحص Firebase Auth الحي أثبت: UID موجود، disabled=false، emailVerified=true، displayName=`D. Osama salah`، claims تتضمن `role=Admin` و`organizationId=jamal-khair-main` و`isSuperAdmin=true` و`status=Approved`.
- فحص Firestore Enterprise database `ai-studio-ff261fcf-6bc2-4eb9-b21d-3a90f76ee9df` أثبت عدم وجود مستند بنفس UID وعدم وجود مستند آخر ببريد normalized مطابق.
- لم تظهر سجلات إدارية في مجموعة Firestore `users`; هذا لا يثبت عدم وجود مدراء في PostgreSQL لأن قاعدة Server V2 غير متاحة.

## 3. Identity and Status Policy

هوية Server V2 هي الهوية التشغيلية للشاشات الجديدة. الحالة القابلة للمصادقة في عقد Server V2 الحالي هي `APPROVED` (وليست `ACTIVE`)؛ لذا تضبط أداة التثبيت الحساب إلى `APPROVED`, `deletedAt=null`, `isSuperAdmin=true` ودور `super_admin`. لا تغيّر الأداة حالات المستخدمين العاديين ولا تمنح صلاحية بناءً على البريد.

## 4. Controlled Bootstrap / Migration

الأمر الجديد:

```powershell
npm run admin:bootstrap -- --dry-run --email=os502050@gmail.com --organization=jamal-khair-main "--full-name=D. Osama salah"
```

خصائصه:

- normalization للبريد (`trim + lowercase`).
- بحث case-insensitive عبر كل المؤسسات قبل أي كتابة.
- رفض `PRIMARY_ADMIN_DUPLICATE_IDENTITY` عند تعدد السجلات.
- رفض `PRIMARY_ADMIN_TENANT_CONFLICT` إذا كان البريد تابعًا لمؤسسة أخرى.
- dry-run بلا كتابة.
- transaction واحدة لتحديث الهوية، ودور `super_admin`، وصلاحيات الكتالوج، وAudit.
- يحافظ على password hash للسجل الموجود ولا ينفذ password reset.
- عند غياب سجل Server V2 فقط، يتطلب `PRIMARY_ADMIN_PASSWORD` صراحة لإنشاء hash Server V2؛ يجب أن تكون القيمة كلمة المرور الحالية التي يقدمها المالك عبر secret environment، وليست كلمة مرور مولدة أو reset.
- Audit باسم `PRIMARY_SYSTEM_ADMIN_BOOTSTRAPPED` ولا يسجل password أو token أو claims خام.

## 5. Frontend Cutover Behavior

- أضيف `/login` لمسار Server V2 بعقد organization/email/password الرسمي.
- نجاح الجلسة يستدعي `/auth/me` ثم ينقل إلى `/dashboard`.
- إذا استعيدت جلسة Server V2 على `/` أو `/login` فهي تفوز وتنتقل إلى Dashboard.
- Firebase Legacy باقٍ للشاشات القديمة ويمكن الرجوع إليه؛ المستخدمون Pending العاديون لم تتغير سياستهم.
- لا يوجد بريد ثابت أو role shortcut داخل شاشة Server V2.

## 6. Security Controls

- لا Mass Assignment ولا organizationId من claims أو body غير عقد login الرسمي.
- لا تعديل JWT أو Auth API أو Prisma schema أو migration.
- Effective permissions تبقى من `/auth/me` ومن resolver المعتمد.
- دور `super_admin` يرتبط فعليًا بكل permission في catalog؛ `isSuperAdmin` وحده ليس bypass للصلاحيات.
- اختبارات Users القائمة تؤكد حماية آخر مدير عند disable/delete/demotion.
- لا تُعرض بيانات اعتماد أو password hashes في output الأداة.

## 7. Tests

- Primary admin bootstrap: 6/6 passed (normalization، create plan، idempotency، pending→approved، dry-run، tenant/duplicate conflict، password preservation).
- Auth/Users/Permissions focused: 30/30 passed، وتشمل login contract و`auth/me` وحماية آخر مدير.
- Frontend auth focused: 14/14 passed.
- Login/static safety after final change: 4/4 passed.
- Frontend regression: 111/111 passed عبر 20 files.
- Server V2 full regression: 608/608 passed؛ integration واحد skipped لأن PostgreSQL غير متاح.

## 8. Verification Results

| Command | Result |
| --- | --- |
| Firebase database inventory | PASSED — قاعدتا Enterprise Native ظاهرتان |
| Firebase Auth/Firestore targeted read | PASSED — Auth موجود وFirestore profile غائب |
| `npm run prisma:validate` | PASSED |
| `npm run prisma:generate` | PASSED بعد التشغيل خارج sandbox (قفل Windows مؤقت على generated client) |
| Server V2 `typecheck` / `lint` / `build` | PASSED |
| Frontend `typecheck` / `lint` / `build` | PASSED |
| Focused and full tests | PASSED بالأعداد أعلاه |
| Controlled PostgreSQL dry-run | BLOCKED — `Can't reach database server at localhost:5433` |
| Live Server V2 account correction | NOT EXECUTED — لا اتصال PostgreSQL |
| Live login + `/auth/me` + Dashboard | NOT EXECUTED — لا سجل حي قابل للتثبيت ولا يجوز تغيير كلمة المرور |

Docker غير مثبت في البيئة الحالية، والمنفذان المحليان المستخدمان لـPostgreSQL غير متاحين. هذا عائق بيئي حقيقي وليس فشلًا في الاختبارات أو البناء.

## 9. Files Changed

- `server-v2/src/operations/primary-admin-bootstrap.ts`
- `server-v2/src/cli/primary-system-admin.ts`
- `server-v2/tests/primary-system-admin.test.ts`
- `server-v2/package.json`
- `src/auth-session/login-screen.tsx`
- `src/auth-session/login-screen.test.tsx`
- `src/auth-session/static-safety.test.ts`
- `src/App.tsx`
- `src/app/auth/AuthGateScreen.tsx`
- `.env.example`

## 10. Required Live Completion

بعد توفير `DATABASE_URL` لقاعدة Server V2 الصحيحة:

```powershell
$env:PRIMARY_ADMIN_EMAIL='os502050@gmail.com'
$env:PRIMARY_ADMIN_ORGANIZATION='jamal-khair-main'
$env:PRIMARY_ADMIN_FULL_NAME='D. Osama salah'
npm run admin:bootstrap -- --dry-run
npm run admin:bootstrap
```

إذا أظهر dry-run أن action=`create`، يجب تزويد `PRIMARY_ADMIN_PASSWORD` عبر secret environment بالقيمة الحالية قبل أمر apply. بعد ذلك يلزم login حي من `#/login` ثم التحقق من `/auth/me` وDashboard. لا يجوز إعلان النجاح قبل هذه الخطوات.

## 11. Final Decision

`PRIMARY SYSTEM ADMIN LOGIN & ACCOUNT MIGRATION: BLOCKED BY ENVIRONMENT`
