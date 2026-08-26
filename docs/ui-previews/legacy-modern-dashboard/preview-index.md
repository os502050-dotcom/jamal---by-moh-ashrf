# Legacy Modern Dashboard — Preview Index

تم توليد هذه المعاينات من `preview-dashboard.html` عبر Chromium Headless وببيانات المعاينة الرسمية الموجودة في المشروع. جميع اللقطات تعمل في اتجاه `rtl`، ولا تستخدم Firebase أو بيانات وهمية أضيفت لهذه المهمة.

| الصورة | المقاس/الحالة | الوصف |
| --- | --- | --- |
| `01-desktop-1440.png` | viewport 1440×1000، full page | العرض المكتبي الكامل مع Sidebar موسعة وكثافة المعلومات المؤسسية. |
| `02-desktop-1280.png` | viewport 1280×900، full page | سطح مكتب متوسط مع الحفاظ على ترتيب الأقسام والإجراءات. |
| `03-laptop-1024.png` | viewport 1024×768، full page | حد الانتقال بين سطح المكتب وتجربة الأجهزة الأصغر. |
| `04-tablet-768.png` | viewport 768×1024، full page | تخطيط Tablet مع إخفاء Sidebar المكتبية وإتاحة Drawer. |
| `05-mobile-390.png` | viewport 390×844، full page | تخطيط Mobile أحادي العمود مع بطاقات وأرقام قابلة للقراءة. |
| `06-sidebar-expanded.png` | viewport 1440×1000، full page | القائمة العربية الموسعة، مجموعات التنقل، الهوية، والحالة النشطة. |
| `07-sidebar-collapsed.png` | viewport 1440×1000، full page | القائمة المصغرة بعد تفعيل زر الطي، مع بقاء مساحة العمل سليمة. |
| `08-dashboard-top.png` | 1440×1000 | أعلى Dashboard: Header، هوية المؤسسة، الفترة، حالة Server V2، والتحديث. |
| `09-dashboard-kpis.png` | section capture | قسم أهم المؤشرات بتوزيع أربع بطاقات في الصف المكتبي. |
| `10-dashboard-financial.png` | section capture | الملخص المالي بتنسيق الأرقام المالية من الاستجابة دون إعادة حساب. |
| `11-dashboard-operational.png` | section capture | النظرة التشغيلية والطوابير والحوكمة والتنبيهات. |
| `12-dashboard-charts.png` | section capture | الرسوم وتحليل الاتجاهات مع legends وجداول البيانات القابلة للوصول. |
| `13-dashboard-activity.png` | section capture | النشاط الأخير بترتيب زمني وبيانات actor الآمنة. |
| `14-rtl-full-page.png` | viewport 1440×1000، full page | توثيق الصفحة الكاملة بعد التحقق من أن اتجاه المستند المحسوب `rtl`. |

## طريقة التوليد

1. تشغيل `npm run dashboard:preview` لتوفير Vite ومعاينة Server V2 المحلية.
2. تشغيل `node scripts/legacy-modern-dashboard-preview.mjs`.
3. يضبط السكربت viewport لكل breakpoint، ينتظر ظهور عنوان Dashboard، ويلتقط PNG أصلية باستخدام Chrome DevTools Protocol.
4. يتم التقاط حالات Sidebar الموسعة والمصغرة والأقسام بمحدداتها الفعلية، ثم التحقق من اتجاه المستند.

