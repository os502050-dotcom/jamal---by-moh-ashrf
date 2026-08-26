# Dashboard Redesign + Server V2 Integration Report

## 1. Executive Summary

اكتملت إعادة بناء Dashboard وتشغيلها فعليًا على المسار الإنتاجي `/dashboard` داخل Application Shell وباستخدام React Design System وJDL. تعتمد الشاشة حصريًا على جلسة Server V2 الموحدة وDashboard APIs، ولا تستخدم Firebase أو Firestore أو realtime listeners أو mock KPI data في مسارها البرمجي.

تمت إزالة عائق Auth/CSRF السابق: يحصل التكامل الآن على المستخدم الحالي والمؤسسة والصلاحيات الفعلية من `AuthSessionProvider`، ويستخدم `AuthClient` الموحد للطلبات المصادق عليها. نجحت جميع اختبارات Dashboard والواجهة ونظام التصميم، إضافة إلى TypeScript وLint والبناء الكامل، ولم يظهر Regression.

## 2. Previous Blockers Resolution

- لم تعد Dashboard تحتاج Firebase token أو legacy session.
- يستخدم `ServerV2Dashboard` حالة جلسة Server V2 الفعلية، بما فيها restore/logout والـeffective permissions.
- يستخدم API client عقد cookies/CSRF المصحح في Server V2؛ لا يُنشئ التكامل عقد Auth أو CSRF موازيًا.
- أزيل الحكم السابق `BLOCKED BY SERVER V2 AUTH SESSION` بعد تركيب الشاشة على route الإنتاجي والتحقق منها.

## 3. Legacy Dashboard Analysis

تمت مقارنة `AppDashboard` وملخصاتها القديمة مع تقارير Dashboard وEnterprise Integration وServer Integration وUI/route inventories. النسخة القديمة كانت تعتمد على Firestore-shaped collections وحسابات محلية وlegacy permission semantics ومكونات ورسوم غير موحدة.

بقيت النسخة القديمة داخل حزمة `MainApp` المتوافقة للشاشات غير المهاجرة فقط. مسار `/dashboard` يُعترض قبل تحميل `MainApp` ويعرض Dashboard الجديدة، ولذلك لا تُستخدم legacy Dashboard ولا legacy providers في هذا المسار.

## 4. New Dashboard Architecture

- `mapper.ts`: حد ثقة يحول DTO غير موثوق إلى ViewModel آمن، ويهمل الحقول غير المعروفة.
- `composition.ts`: تركيب charts والتنبيهات والإجراءات السريعة حسب الصلاحيات وroute metadata الرسمية.
- `dashboard-integration.tsx`: Adapter خاص بجلسة Server V2، دون تفاصيل API داخل المكونات.
- `useDashboard.ts`: تحميل summary أولًا، ثم charts، مع الإلغاء وإعادة المحاولة ودعم partial failures.
- `DashboardPage.tsx`: عرض declarative فقط باستخدام Design System.
- `dashboard.css`: شبكات RTL/responsive/print باستخدام semantic tokens وlogical properties.
- `App.tsx`: production cutover للمسار `/dashboard` مع lazy loading للمسار القديم.

## 5. Server V2 Integration

تستخدم Dashboard:

- `GET /api/v2/dashboard/summary`
- `GET /api/v2/dashboard/charts/:chartType`

يمرر الـadapter الفترة فقط، ولا يرسل `organizationId` أو أي tenant identifier من الواجهة. يستخرج Server V2 المؤسسة من الجلسة المصادق عليها. تُطلب الرسوم المسموح بها فقط، وتُعزل أخطاء chart منفردة عبر `Promise.allSettled` حتى لا تسقط الشاشة بالكامل.

## 6. Session and Authorization Integration

- `AuthSessionProvider` هو مصدر المستخدم والمؤسسة والصلاحيات.
- غياب الجلسة يعرض حالة Unauthenticated مغلقة.
- غياب `view_dashboard` يعرض Forbidden دون تنفيذ استدعاءات Dashboard.
- التنقل والإجراءات السريعة والأقسام والرسوم تُركب من effective permissions، مع دعم wildcard الإداري.
- زر الإشعارات في Application Shell لا يظهر دون `view_notifications`.
- تسجيل الخروج يمر عبر Session Provider وليس Firebase.

## 7. Executive Summary

تعرض الشاشة مؤشرات المستفيدين وطلبات المساعدة والوثائق والاجتماعات وقرارات المجلس والإشعارات عندما يعيدها الخادم وتسمح بها الصلاحيات. القيم الغائبة تُعامل بأمان ولا ينتج عنها `NaN` أو بيانات مصطنعة.

## 8. Financial Overview

تعرض `FinancialSummaryCard` قيم الميزانية والوارد والمنصرف والمتبقي ونسبة الصرف الواردة من Server V2 فقط. المبالغ تبقى decimal strings وتنسق بخوارزمية string/BigInt؛ لا تتحول إلى JavaScript `Number`، وبذلك لا يحدث فقد دقة للمبالغ الكبيرة.

## 9. Operational Overview

يغطي العرض الطلبات المسندة والمتأخرة والوثائق والمؤشرات التشغيلية المتاحة. لا توجد عمليات حساب أعمال داخل المكونات؛ تقتصر الواجهة على mapping وتنسيق العرض.

## 10. Aid Requests Overview

يظهر الإجمالي وحالات المراجعة والاعتماد والرفض والدفع والمراجعة المالية حسب DTO والصلاحيات. لا تُعرض تفاصيل الطلبات أو بيانات المستفيدين.

## 11. Beneficiaries Overview

يظهر الإجمالي والنشط وغير النشط والجديد حسب DTO. لا تُعرض بيانات شخصية أو `nationalId` أو profile.

## 12. Budget Overview

يعرض ملخصًا تجميعيًا فقط دون Budget Lines أو transactions أو ledger details. الرسوم المالية لا تُطلب ولا تُعرض دون `view_financial_reports`.

## 13. Reports Summary

توفر الشاشة وصولًا سريعًا إلى التقارير عبر route metadata الفعلية عندما يملك المستخدم الصلاحية المطلوبة، بدل hardcoded navigation أو role-name checks.

## 14. Board & Meetings Summary

فُصلت صلاحيات Board عن Meetings: لا يؤدي السماح بأحدهما إلى كشف بيانات الآخر. تعرض الشاشة counts/status summaries فقط ولا تعرض تفاصيل قرار أو اجتماع.

## 15. Notifications Summary

تعرض unread/critical counts والتنبيهات المسموح بها فقط. لا تعرض payload داخليًا، وتختفي entry الخاصة بالإشعارات من shell دون صلاحيتها.

## 16. Recent Activity

تُعرض activity DTO المحدودة عبر `ActivityFeed`. التاريخ المرئي محلي، بينما يحتفظ عنصر `<time>` بقيمة ISO في `dateTime`. لا تعرض raw audit payload أو حقولًا غير معروفة.

## 17. Charts & Trend Analysis

يدعم allowlist الخادم: aid requests monthly/status، beneficiary growth، spending monthly، budget status، decisions status، وmeetings monthly. كل chart يحتوي عنوانًا وlegend وجدول بيانات مرئيًا وقابلًا للوصول؛ الرسوم العددية تستخدم progress primitives، والمالية تعرض decimal strings بدقة. لا تُنشأ trends محليًا عند غياب البيانات.

## 18. Quick Actions

تُشتق الإجراءات من catalog الخاص بـApplication Shell، مع route وpermission وServer V2 data-source checks. لا تظهر روابط legacy/Firebase ضمن الإجراءات السريعة الجديدة.

## 19. Permission-Aware Rendering

التطبيق يستخدم دفاعًا متعدد الطبقات: Server V2 يصفي summary، والـadapter لا يطلب charts غير المسموحة، وطبقة composition والمكونات تعيد التحقق قبل العرض. هذا يمنع كشف قيم مالية أو Board/Meetings/Notifications حتى لو وصل DTO زائد عن المتوقع.

## 20. Loading, Empty, Error, Partial Failure

- Loading عام أثناء summary.
- Empty state عندما لا توجد مؤشرات أو رسوم مسموحة.
- Error state آمن مع Retry، دون Prisma/stack/internal messages.
- تحميل مستقل للرسوم بعد ظهور summary.
- Warning محدود عند فشل بعض الرسوم، مع استمرار بقية Dashboard.
- إلغاء requests القديمة عند تغير الفترة أو unmount.

## 21. Accessibility

تستخدم الشاشة landmarks وheadings وnative buttons و`aria-pressed` لمحدد الفترة وحالات status/alert المناسبة. الرسوم لها tables نصية فعلية وليست hidden-only، وعناصر الوقت لها machine-readable ISO values. اختبارات الواجهة تغطي focusable actions والـlabels والحالات المقيدة بالصلاحيات.

## 22. RTL and Responsive

Dashboard عربية وRTL، وتستخدم logical CSS و`BidiIsolate` للقيم الرقمية. الشبكات fluid عبر `auto-fit/minmax` وتتحول عند breakpoint دلالي، مع حماية `min-inline-size: 0` للبطاقات والرسوم. يدعم العقد شاشات 360 و768 و1024 و1440 و1920 دون fixed dashboard widths، ويحتوي print contract واضح. لم تُستخدم inline styles أو hardcoded visual colors/shadows/radii.

## 23. Tests Added and Updated

التغطية تشمل:

- mapping كامل وجزئي، قيم صفرية، DTO unknown-field rejection، وعدم إنتاج `NaN`.
- exact large decimal money rendering دون precision loss.
- صلاحيات الأقسام والرسوم والتنبيهات والإجراءات السريعة.
- requests المسموح بها فقط وpartial chart failure.
- loading/empty/error/retry/partial loading والفترات.
- accessible chart tables وactivity timestamps وRTL.
- session restore failure وUnauthenticated وForbidden.
- route cutover ومنع Firebase/Firestore/realtime/legacy imports في Dashboard source.
- Application Shell permission-aware notifications entry.
- Design System وAuth/Application Shell regression.

## 24. Verification Results

| Command | Result |
| --- | --- |
| `npm run typecheck` | PASSED |
| `npm run lint` | PASSED |
| `npx vitest run src/features/dashboard src/auth-session src/app-shell src/design-system --reporter=dot` | PASSED — 19 files / 110 tests |
| `npm run test:design-system -- --reporter=dot` | PASSED — 9 files / 33 tests |
| `npm run test:frontend -- --reporter=dot` | PASSED — 19 files / 110 tests |
| `npm run build` | PASSED — Vite client, PWA service worker, and server bundle |
| `git diff --check` | PASSED — no whitespace errors; repository line-ending warnings only |

البناء أنتج `MainApp` كـlazy chunk منفصل عن entry. قد يشير Rollup entry إلى Firebase vendor في dependency/preload graph الخاص بالمسار القديم، لكن فحوص المصدر والاختبارات تثبت عدم وجود Firebase import أو runtime Firebase dependency داخل Dashboard feature أو Server V2 adapter. بقي تحذيرا Vite المعروفان حول `NODE_ENV` وحجم بعض chunks دون فشل.

## 25. Files Changed

- `src/App.tsx`
- `src/providers/AppProviders.tsx`
- `src/auth-session/dashboard-integration.tsx`
- `src/auth-session/integration.test.tsx`
- `src/features/dashboard/types.ts`
- `src/features/dashboard/mapper.ts`
- `src/features/dashboard/composition.ts`
- `src/features/dashboard/adapter.ts`
- `src/features/dashboard/useDashboard.ts`
- `src/features/dashboard/DashboardPage.tsx`
- `src/features/dashboard/dashboard.css`
- `src/features/dashboard/index.ts`
- `src/features/dashboard/dashboard.test.tsx`
- `src/features/dashboard/dashboard-mapper.test.ts`
- `src/features/dashboard/dashboard-integrity.test.ts`
- `src/app-shell/route-metadata/catalog.ts`
- `src/app-shell/components/GlobalHeader.tsx`
- `src/app-shell/testing/shell-components.test.tsx`
- `src/design-system/components/enterprise/Workflow.tsx`
- `docs/jdl/dashboard-redesign-server-v2-report.md`

لم يُعدّل Server V2 أو Firebase أو أي Product Screen أخرى.

## 26. Remaining Migration Work

لا يوجد Blocker خاص بـDashboard. تبقى الشاشات القديمة داخل compatibility path إلى أن تُهاجر رأسيًا في مراحلها اللاحقة. يمكن في مرحلة Firebase Retirement حذف legacy providers/vendor graph بعد اكتمال هجرة جميع الشاشات، وليس ضمن هذه المهمة.

## 27. Final Decision

`DASHBOARD REDESIGN + SERVER V2 INTEGRATION: COMPLETED`
