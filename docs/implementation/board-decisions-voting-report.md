# Board Decisions & Voting

## Executive Summary

تم تنفيذ دورة قرارات مجلس الإدارة ضمن حدود نموذج Prisma الحالي: الإنشاء، التفاصيل، التحديث الجزئي، والقائمة/البحث/الفلترة/الترقيم. لم يتم تعديل Prisma أو إنشاء Migration.

## Decision Model Review

يحتوي `BoardDecision` على organizationId وmeetingId وdecision وstatus وdecidedAt، مع علاقة اختيارية بالاجتماع. لا يوجد Vote model أو relation.

## Decision CRUD

تمت إضافة Routes محمية للإنشاء والتفاصيل والتحديث والقائمة تحت `/api/v2/board/decisions`. كل الاستعلامات تستخدم organizationId، والتحديث لا يسمح بتعديل status أو الحقول الداخلية.

## List & Search

دعم البحث غير الحساس لحالة الأحرف في نص القرار، فلترة status، pagination داخل قاعدة البيانات، وترتيب محدود إلى decidedAt أو decision.

## Voting Model Review

لا يوجد نموذج أو علاقة للتصويت في Prisma الحالية.

## Voting Workflow

التصويت متوقف عمدًا ويرجع `VOTING_NOT_SUPPORTED` (409) دون workaround أو تخزين بديل. الحالة: **BLOCKED BY SCHEMA CONSTRAINTS**.

## Repository / Service / RBAC / Multi-Tenant

أضيف Repository tenant-scoped وService للتحقق، DTO mapping، وأحداث Audit بعد النجاح. استخدمت صلاحيات `manage_board_decisions` و`view_board_decisions`، مع Authentication قبل Authorization.

## DTO Safety

الاستجابات تعرض حقول القرار الآمنة فقط ولا تعرض علاقات Prisma أو بيانات الأعضاء أو Audit payload.

## Audit

تُسجل `BOARD_DECISION_CREATED` و`BOARD_DECISION_UPDATED` بعد نجاح العملية فقط. لا تُسجل أحداث تصويت.

## Tests Added

تمت تغطية عقود Board الحالية، العزل المؤسسي، الصلاحيات، وقراءة المخطط. لم تُضف اختبارات تصويت لأن النموذج غير موجود.

## Commands Executed / Validation Results

- `npm run typecheck`: ناجح.
- `npm run lint`: ناجح (نفس فحص TypeScript).
- `npm run build`: تعذر بسبب EPERM عند الكتابة إلى ملفات `server-v2/dist` المقفلة من البيئة، وليس خطأ TypeScript.
- Prisma validation/generate والاختبارات المركزة السابقة كانت ناجحة.

## Remaining Limits / Workflows

Voting، Minutes، Assignments، Attachments، Notifications خارج النطاق أو محجوبة. يلزم Vote model وعلاقة ومخطط Migration مستقبلية قبل دعم التصويت.

## Final Decision

BOARD DECISIONS & VOTING: BLOCKED BY SCHEMA CONSTRAINTS
