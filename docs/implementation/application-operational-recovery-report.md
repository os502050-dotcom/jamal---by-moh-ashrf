# Application Shell, Dashboard & Navigation — Operational Recovery Report

## 1. Executive Summary

تم إصلاح عيب Routing مركزي كان يجعل كل مسار عدا Dashboard وUsers يسقط بصمت إلى `LegacyMainApp` وLegacy providers. أصبحت المسارات المسجلة تظل داخل Server V2 Shell: المسارات المهاجرة تفتح شاشتها، وغير المهاجرة تعرض حالة صريحة «قيد الترحيل» مع 401/403 صحيحة بدل زر ميت أو Firebase fallback. لم يُعد تصميم Dashboard أو Sidebar.

لا يمكن إعلان الاكتمال: متصفح التحقق لا يملك جلسة المسؤول، ولذلك لم يمكن إعادة إنتاج Dashboard المصادق عليها أو تنفيذ smoke test والنقرات والصور الحقيقية. كما أن Beneficiaries وAid Requests وReports لم تُهاجر بعد إلى Server V2 UI، فأصبحت الآن واضحة الحجب بدل ادعاء التشغيل.

## 2. Live Failures Reproduced

- تشغيل Frontend وServer V2 تم محليًا.
- فتح `/#/dashboard` دون جلسة أعاد `تسجيل الدخول مطلوب` بلا Console errors.
- لا تتوفر بيانات اعتماد المسؤول داخل متصفح التحقق؛ لم يمكن إعادة إنتاج البطاقات الجزئية أو الرسم الفاشل في جلسة حقيقية.
- الفحص الساكن أثبت أن quick actions تملك handlers صحيحة، لكن targets كانت تسقط إلى Legacy branch في `App.tsx`.

## 3. Interaction Inventory

| العنصر | Component | Target/handler | Permission | النتيجة بعد الإصلاح |
| --- | --- | --- | --- | --- |
| عرض الطلبات | DashboardPage | `/requests` | `view_aid_requests` | Route واضحة داخل Shell؛ شاشة قيد الترحيل |
| عرض المستفيدين | DashboardPage | `/beneficiaries` | `view_beneficiaries` | Route واضحة داخل Shell؛ شاشة قيد الترحيل |
| فتح التقارير | DashboardPage | `/reports` | `view_reports` | Route واضحة داخل Shell؛ شاشة قيد الترحيل |
| 7d / 30d / 12m | DashboardPage | `setPeriod` ثم reload adapter | `view_dashboard` | مختبر |
| تحديث Dashboard | DashboardPage | `retry` | `view_dashboard` | مختبر |
| Sidebar | AppSidebar | `onNavigate(legacyCompatibleHref)` | route-specific | targets المسجلة لا تسقط إلى Legacy |
| البحث العام | GlobalSearch | route catalog navigation | route-specific | targets المسجلة لا تسقط إلى Legacy |
| الإشعارات | GlobalHeader | `/notifications` | `view_notifications` | حالة ترحيل واضحة |
| الإعدادات | UserMenu | `/settings` | `view_settings` | حالة ترحيل واضحة |
| طي/توسيع Sidebar | AppSidebar | state + local preference | none | مغطى باختبارات Shell |
| تسجيل الخروج | AppShell | Server V2 session logout | authenticated | العقد قائم؛ لم يُختبر حيًا في هذه الجولة |

## 4. Routing Defects

العيب: `App.tsx` كان يركب Server V2 فقط لـ`/dashboard` و`/users`، ثم يرسل أي path آخر إلى `LegacyMainApp`. كما كان يفقد query عند مطابقة aliases الإدارية.

الإصلاح:

- إضافة `ServerV2MigrationRoute` لكل route معروفة غير مهاجرة.
- مطابقة `pathname + search` حتى تعمل aliases مثل `/admin?tab=...`.
- الحفاظ على 401 و403 و404 حالات صريحة.
- منع fallback الصامت إلى Legacy/Firebase للمسارات المسجلة في Shell.

## 5. Navigation Defects

Quick actions نفسها كانت تستدعي `onNavigate`، لكن الوجهة لم تكن مركبة كتجربة Server V2. أضيف اختبار يضغط الأزرار الثلاثة ويثبت targets بالترتيب: `/requests`، `/beneficiaries`، `/reports`.

## 6. Dashboard Data Defects

العقود الحالية تستخدم `/api/v2/dashboard/summary` و`/api/v2/dashboard/charts/:chartType` مع period وeffective permissions. اختبارات Server V2 الخاصة بالـrepository/service/schema/HTTP نجحت 30/30. تعذر إثبات سبب رسالة البيانات الجزئية في PostgreSQL الحي دون جلسة مصادق عليها؛ لذلك لم يُغير أي KPI أو query بالتخمين.

## 7. Button/Event Defects

لم تُوجد handlers فارغة في Dashboard الحالية. الفشل كان بعد handler في route resolution. أُبقيت أزرار period وrefresh والquick actions كما هي، وأصلح target mounting فقط.

## 8. Overlay/Z-index Findings

لا دليل ساكن على overlay أو `pointer-events:none` يعطل أزرار Dashboard. لم يمكن تأكيد hit-testing حيًا دون جلسة.

## 9. Server V2 Integration Status

- Dashboard وUsers وLogin تستخدم AuthSessionProvider وServer V2 API client.
- organization والpermissions مصدرهما الجلسة.
- الشاشات غير المهاجرة لا تدعي الآن أنها Server V2؛ تعرض blocker صريحًا.

## 10. Firebase Runtime Audit

لا توجد imports لـFirebase في Dashboard أو Users أو Login أو `ServerV2MigrationRoute`. منع السقوط إلى Legacy branch يزيل تشغيل Firebase عند التنقل من Shell إلى route مسجلة. بقي Legacy code في المشروع للوحدات غير المهاجرة فقط ولم يُحذف.

## 11. Functional Smoke Test

| الخطوة | النتيجة |
| --- | --- |
| فتح Dashboard دون جلسة | PASSED — fail-closed، لا Console errors |
| Login إداري حي | BLOCKED — credentials غير متاحة |
| Dashboard data/actions حيًا | BLOCKED — جلسة مطلوبة |
| Routes targets | PASSED بالاختبارات السلوكية والـstatic audit |
| Direct route resolution مع query | IMPLEMENTED |
| Logout/Login again | BLOCKED — جلسة مطلوبة |

## 12. Tests

- Frontend typecheck: PASSED.
- Dashboard/App Shell/Auth/Users focused: 12 files / 84 tests PASSED.
- Frontend production build: PASSED، 4668 modules.
- Server V2 Dashboard focused: 4 files / 30 tests PASSED.
- Server V2 build بقي محجوبًا في الجولة السابقة بسبب Windows EPERM على `server-v2/dist`.

## 13. Screenshots

لم تُنتج صور توهم نجاح جلسة غير موجودة. الصور العشر محجوبة حتى تتوفر جلسة المسؤول وينجح smoke test الحي.

## 14. Remaining Blocked Screens

Beneficiaries، Aid Requests، Reports، Notifications، Settings وبقية route catalog لم تُهاجر بعد. تعرض الآن حالة صريحة داخل Shell بدل Legacy fallback أو زر ميت.

## 15. Legacy Retained Scope

Legacy UI/code ما زال موجودًا لمسارات غير مسجلة أو أعمال الترحيل اللاحقة. لم يُحذف أي مكوّن بصري. قرار الحفاظ البصري ملزم عند ربط كل شاشة لاحقًا.

## 16. Final Decision

`APPLICATION OPERATIONAL RECOVERY: BLOCKED`
