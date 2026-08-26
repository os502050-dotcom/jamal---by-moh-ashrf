# Legacy Retirement & Server V2 Cutover Report

## Executive Summary

تم إجراء Dependency Audit فعلي لمسار تشغيل الواجهة، ونقطة الدخول، والمزوّدات، والمسارات، وحزم الإنتاج. أثبت التدقيق أن تنفيذ Cutover آمن وكامل غير ممكن في الحالة الحالية: الـDashboard تستخدم Server V2، لكن بقية شاشات المنتج ما زالت تُشغّل عبر `LegacyMainApp` و`LegacyApplicationProviders` وتعتمد على Firebase وخدمات Legacy أثناء Runtime.

لم يُحذف أي ملف لأن ذلك كان سيحذف شاشات مستخدمة فعليًا ويخالف شرط عدم حذف كود ما زال مستخدمًا. نجاح TypeScript وLint والاختبارات وBuild يثبت سلامة الحالة الحالية، لكنه لا يثبت اكتمال Legacy Retirement؛ حزمة الإنتاج نفسها ما زالت تحتوي Firebase وLegacy chunks.

## Dependency Audit

### Still Referenced

- `src/App.tsx` يحمّل `src/app/MainApp.tsx` لكل المسارات غير Dashboard، ويلفها بـ`LegacyApplicationProviders`.
- `src/providers/AppProviders.tsx` ما زال يعرّف `LegacyApplicationProviders` باستخدام `OrganizationProvider` و`SyncProvider`.
- شاشة تسجيل الدخول Server V2 ما زالت تعرض مسار الرجوع إلى النظام القديم عبر `onLegacy`.
- `src/App.tsx` ما زال يشغّل migration helper عند تفعيل `VITE_ENABLE_LEGACY_MIGRATION`.
- Route catalog يحتوي 23 مدخلًا: مدخل Server V2 واحد فقط، و10 مداخل `firebase-legacy`، و9 مداخل `hybrid`، و3 مداخل `static`.
- لا توجد شاشات Server V2 بديلة داخل `src/features` سوى Dashboard؛ لذلك حذف Users أو Beneficiaries أو Aid Requests أو Documents أو Reports أو Board أو Meetings أو Notifications القديمة سيزيل الوظائف الحالية بدل تحويلها.
- الفحص الساكن وجد 96 ملف مصدر يحتوي إشارات Firebase أو `onSnapshot`، ومن بينها ملفات Runtime واضحة مثل `src/firebase.ts`، و`src/context/SyncContext.tsx`، وملفات الشاشات والخدمات القديمة.
- `firebase` و`firebase-admin` ما زالتا ضمن dependencies، وVite ما زال يعرّف Firebase vendor chunk.

### Migration Helpers

- `src/lib/migration.ts` ما زال مرتبطًا بنقطة الدخول من خلال feature flag؛ لا يمكن حذفه قبل إلغاء المسار المستهلك له واعتماد سياسة أرشفة بيانات Legacy.
- أدوات migration/synchronization المرتبطة بالبيئة القديمة يجب أن تبقى أدوات تشغيلية غير Runtime إلى أن تنتهي هجرة كل Vertical وتوثق صلاحية أرشفتها.

### Test Only

- اختبارات compatibility وFirebase الحالية ما زالت تتحقق من سلوك الشاشات القديمة الفعلية، وليست مجرد ملفات يتيمة.
- يمكن حذفها فقط بعد توفير بدائل Server V2 لكل الشاشات وتحديث regression coverage، وليس قبل ذلك.

### Documentation Only

- توجد مراجع تاريخية لـFirebase وLegacy داخل تقارير ووثائق التنفيذ. تبقى كسجل تاريخي، ويجب تمييزها كوثائق أرشيفية بعد اكتمال Cutover بدل حذفها عشوائيًا.

### Safe to Delete

لم يثبت التدقيق وجود مجموعة Runtime يمكن حذفها الآن بصورة تحقق الهدف دون كسر مسارات مستخدمة. أي تنظيف صغير لملف منفرد لن يزيل اعتماد النظام على Legacy، وقد يخفي الاعتماد بدل حله.

## Deletions and Code Cleanup

- الملفات المحذوفة: 0.
- الأسطر المحذوفة: 0.
- الحجم المنظف: 0 bytes.

هذا قرار أمان متعمد: الحذف المطلوب مشروط بعدم الاستخدام، بينما الأدلة تثبت الاستخدام الفعلي.

## Static Scan Results

- ملفات مصدر تحتوي `firebase` أو `Firestore` أو `storage` أو `onSnapshot`: 96.
- ملفات مصنفة كاعتماد Runtime مباشر أو محتمل بعد مراجعة المسارات: 87.
- حزمة الإنتاج الناتجة تضمنت:
  - `vendor-firebase-A3Orn4zv.js`: 664,766 bytes.
  - `MainApp-BKpISQ7l.js`: 123,123 bytes.
  - `BeneficiariesList-DAB4n-Jx.js`: 139,247 bytes.
  - `RequestsList-d7m_5-BW.js`: 36,766 bytes.
  - `SettingsPanel-CYKyuRdv.js`: 23,239 bytes.

وجود `vendor-firebase` و`MainApp` في Build production دليل مباشر على أن شرط «لا يوجد Runtime يعتمد على Firebase» غير متحقق.

## Verification Results

| Verification | Result | Evidence |
| --- | --- | --- |
| Frontend TypeScript | PASSED | `npm run typecheck` |
| Frontend Lint | PASSED | `npm run lint` |
| Frontend Tests | PASSED | 20 files، 113 tests |
| Frontend Build | PASSED | 4662 modules، مع بقاء Firebase/Legacy chunks |
| Server V2 TypeScript | PASSED | `npm run typecheck` داخل `server-v2` |
| Server V2 Build | PASSED | `npm run build` داخل `server-v2` |
| Server V2 Tests | PASSED WITH ONE SKIP | 127 files passed و1 skipped؛ 613 tests passed و1 skipped |

الاختبار المتجاوز هو Database auth integration test. لا توجد Regression جديدة، لكن هذا لا يزيل عائق اعتماد الواجهة على Legacy.

## Remaining Cutover Work

يلزم قبل إعادة محاولة Retirement:

1. تنفيذ Vertical Migration فعلية لشاشات المنتج المتبقية إلى Server V2؛ لا تكفي Dashboard وحدها.
2. استبدال مسارات `firebase-legacy` و`hybrid` بمسارات Server V2 بعد وجود الشاشات البديلة واختبارها.
3. إزالة fallback إلى `LegacyMainApp` وخيار `onLegacy` من Login بعد اكتمال البدائل.
4. استبدال `OrganizationProvider` و`SyncProvider` وأي session/context قديم بطبقة Server V2 الوحيدة.
5. استبدال Firestore/Storage listeners والخدمات في كل Vertical بـServer V2 APIs أو عقود تخزين معتمدة.
6. إزالة compatibility exports وmigration runtime flag بعد انتهاء الاستهلاك الفعلي.
7. تحديث اختبارات regression، ثم إزالة Firebase packages وVite Firebase chunk configuration.
8. إعادة الفحص الساكن وبناء production وإثبات غياب Firebase وLegacy chunks قبل إعلان Cutover.

## Final Verification Assessment

- لا يوجد Runtime يعتمد على Firebase: **غير متحقق**.
- لا يوجد Login قديم أو redirect إليه: **غير متحقق**.
- لا توجد Session/Providers قديمة: **غير متحقق**.
- لا توجد API أو خدمات قديمة: **غير متحقق**.
- لا توجد Routes قديمة: **غير متحقق**.
- جميع الشاشات الحالية تعمل عبر Server V2 فقط: **غير متحقق**.

الحجب ناتج عن نقص Vertical Migration للواجهة، وليس عن خطأ Build أو عائق بيئي. حذف Legacy الآن سيكسر الشاشات الحالية، لذلك لم تُنفذ عملية حذف غير آمنة.

## Final Decision

`LEGACY RETIREMENT: BLOCKED`
