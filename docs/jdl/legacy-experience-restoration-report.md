# Legacy Experience Restoration + JDL Visual Enhancement

## 1. Executive Summary

اكتملت استعادة التجربة البصرية والتنظيمية المألوفة تحت اتجاه **Legacy Familiarity, Modern Clarity** دون أي rollback تقني. أصبحت Application Shell أكثر كثافة ووضوحًا، وأعيد توازن Dashboard لتعرض المؤشرات والتشغيل والمال والرسوم مباشرة، وأضيفت قوالب مشتركة للقوائم والجداول والنماذج والتفاصيل. بقي Server V2 والجلسة والصلاحيات وعقود البيانات المصدر الوحيد للمسار الجديد.

## 2. Product Owner Design Decision

تم اعتماد المبدأ التالي: استعادة الألفة والترتيب والكثافة من النظام القديم، مع رفض Firebase و`activeTab` والديون البصرية القديمة. وثيقة القرار التفصيلية هي `docs/jdl/legacy-experience-comparison.md`.

## 3. Legacy UI Findings

- Sidebar داكنة ثابتة بأسماء عربية كاملة ومجموعات تشغيلية مألوفة.
- معلومات المؤسسة والمستخدم والإشعارات ظاهرة باستمرار.
- Dashboard تشغيلية كثيفة؛ الأرقام والإجراءات تظهر قبل المحتوى التفسيري.
- نقاط القوة: سرعة الوصول، كثافة مفيدة، مسارات مألوفة، ووضوح السياق الإداري.
- الديون المرفوضة: state تنقل محلي، ألوان وقيم مبعثرة، مكونات غير متسقة، Firebase كمصدر حقيقة، وضعف responsive/accessibility.

## 4. Current UI Findings

النسخة السابقة من JDL كانت سليمة تقنيًا لكنها واسعة الفراغات وتميل إلى Presentation/Landing layout أكثر من لوحة إدارية يومية. كان اسم المستخدم والسياق المؤسسي أقل بروزًا، كما احتاجت الأقسام إلى كثافة أعلى وتسلسل أقرب إلى ذاكرة المستخدم القديمة.

## 5. Design Direction

- Familiar before fashionable.
- Dense but readable.
- Clear Arabic hierarchy.
- Operational actions visible.
- Minimal learning curve.
- Modern accessibility and stable RTL.
- JDL semantic tokens فقط، دون raw hex أو inline styling جديد.

## 6. Shell Changes

- تعزيز كتلة الهوية باسم «جمال الخير» والاسم المؤسسي الوصفي.
- الإبقاء على Route Metadata وPermission-aware navigation وترتيب المجموعات الرسمي.
- Sidebar هادئة داكنة مع gold accent مقيد للحالة النشطة، ودعم expanded/collapsed.
- Header أقل ازدحامًا مع المؤسسة والبحث والإشعارات واسم المستخدم/الصفة.
- توسيع مساحة المحتوى وتقليل الفراغات.
- إصلاح placement صريح لـSidebar وWorkspace داخل CSS Grid؛ كشفته المراجعة البصرية ولم يكن ظاهرًا في اختبارات DOM.

## 7. Dashboard Changes

- أربع بطاقات KPI في العرض المكتبي، مع stacking تدريجي 2→1.
- خمس خلايا مالية في العرض الواسع، وثلاث/اثنتان/واحدة حسب breakpoint.
- توزيع تشغيلي ورسوم في عمودين مكتبيًا مع انتقال آمن لعمود واحد.
- تقليل أحجام العناوين والفجوات والظلال مع إبقاء الإجراءات ظاهرة.
- الحفاظ على Refresh، date filters، loading/error/empty، formatter المالي، والجداول القابلة للوصول للرسوم.
- partial chart failure لم يعد مجهولًا: يحتفظ adapter الآن بـ`chartType` ويعرض اسم الرسم الفاشل داخل التنبيه، دون كشف خطأ Server داخلي أو تغيير Backend. معاينة التصميم الرسمية حمّلت الرسوم السبعة بنجاح؛ التنبيه يظهر فقط عند رفض endpoint فعلي.

## 8. Identity Improvements

تم استخدام teal/green الأساسي، gold accent مقيد، surfaces محايدة، وألوان semantic للحالات. لا gradients ولا glassmorphism ولا زخرفة تسويقية.

## 9. Preserved Legacy Patterns

- القائمة العربية والمجموعات المألوفة.
- الحضور الدائم للمؤسسة والمستخدم والإشعارات والبحث.
- عرض مؤشرات التشغيل والمال مبكرًا.
- كثافة البطاقات والإجراءات السريعة.
- طي القائمة على Desktop وتحويلها إلى Drawer على الأجهزة الأصغر.

## 10. Rejected Legacy Debt

لم تتم استعادة Firebase/Firestore أو Legacy Auth كمصدر حقيقة، ولم تتم استعادة `activeTab` أو الحساب المحلي لـKPI أو القيم البصرية العشوائية أو المكونات القديمة.

## 11. Server V2 Preservation

لم تتغير API calls أو DTO contracts أو Backend. Dashboard ما زالت تحصل على summary والرسوم من Server V2 عبر adapter والجلسة المعتمدة، ولا تعيد حساب أي KPI داخل الواجهة.

## 12. Permissions Preservation

لم تتغير Effective Permissions أو route requirements. يبني الـShell التنقل وفق الصلاحيات، وتُطلب وتُعرض الرسوم والأقسام والإجراءات المسموح بها فقط.

## 13. RTL

الـShell والقوالب والـDashboard تستخدم logical CSS واتجاه `rtl`. تم توثيق صفحة RTL كاملة، والحفاظ على bidi isolation للأرقام والقيم المالية والمعرفات.

## 14. Accessibility

تم الحفاظ على landmarks، skip link، heading hierarchy، `aria-current`، keyboard navigation، focus primitives، touch targets، حالات status/alert، وجداول البيانات المرافقة للرسوم. لا يعتمد المعنى على اللون وحده.

## 15. Responsive

تم التحقق بصريًا عند 1440 و1280 و1024 و768 و390. Sidebar تبقى مألوفة على Desktop وتختفي لصالح Drawer في Tablet/Mobile؛ البطاقات والتخطيطات تتحول تدريجيًا دون اعتماد قيم بيانات مختصرة أو تغيير منطق.

## 16. Tests

- Focused App Shell + Dashboard + Design System + Auth Session: **20 files / 113 tests PASSED**.
- Frontend regression: **20 files / 113 tests PASSED**.
- تغطية القوالب الجديدة: list/table وform/details regions.
- تغطية partial charts أصبحت تتحقق من اسم الرسم الفاشل لا من وجود alert فقط.

## 17. Build Verification

| Command | Result |
| --- | --- |
| `npm run typecheck` | PASSED |
| `npm run lint` | PASSED |
| `npx vitest run src/app-shell src/features/dashboard src/design-system src/auth-session` | PASSED — 113/113 |
| `npm run test:frontend` | PASSED — 113/113 |
| `npm run build` | PASSED — 4662 modules transformed |

التحذيرات المتبقية تخص حجم chunk وقراءة `NODE_ENV` الحالية، وليست regression ناتجًا عن هذه المهمة.

## 18. UI Previews

تم توليد جميع الصور الأربع عشرة المطلوبة بصيغة PNG داخل `docs/ui-previews/legacy-modern-dashboard/`. يحتوي `preview-index.md` على المقاس والحالة وطريقة التوليد. يوجد سكربت قابل لإعادة التشغيل: `scripts/legacy-modern-dashboard-preview.mjs`.

## 19. Before/After Comparison

يوثق `docs/jdl/legacy-experience-comparison.md` الفروق والقرارات. النتيجة الحالية تستعيد كثافة وترتيب ووضوح النظام القديم، لكن عبر JDL وApplication Shell وServer V2 بدل إعادة الكود القديم.

## 20. Template Strategy for Future Screens

- `SharedPageTemplate`: عنوان/إجراءات/محتوى/footer.
- `SharedListPageTemplate`: filters + toolbar + table/list + pagination.
- `SharedFormDetailsPageTemplate`: مساحة رئيسية + aside اختياري + footer.

هذه القوالب هي المرجع البصري لترحيل الشاشات التالية دون تنفيذ أي Product Screen في هذه المرحلة.

## 21. Remaining Observations

- يجب إجراء اعتماد مالك المنتج على الصور قبل بدء ترحيل Users أو Beneficiaries.
- حالة partial chart التقنية أصبحت قابلة للتشخيص بالاسم؛ إذا ظهر رفض في البيئة الحية، يعرض التنبيه الرسم المحدد بينما يبقى أصل الرفض ومسار إصلاحه مسؤولية Server V2/الصلاحيات، وليس التصميم.
- لم تتم إضافة بيانات جديدة للعرض؛ استُخدمت fixtures الرسمية الموجودة مسبقًا للمعاينة فقط.

## 22. Final Decision

`LEGACY EXPERIENCE RESTORATION: APPROVED`
