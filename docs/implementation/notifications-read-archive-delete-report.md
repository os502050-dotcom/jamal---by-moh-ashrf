# Notifications Read/Archive/Delete

## Executive Summary

تم تنفيذ Mark as Read وMark All as Read وDelete ضمن نموذج Prisma الحالي. Archive غير مدعوم لعدم وجود حقل حالة أو archive في Notification.

## Model Review

النموذج يحتوي readAt ويدعم القراءة، ولا يحتوي archivedAt أو status أو deletedAt. الحذف المنفذ hard delete tenant-scoped وفق النموذج الحالي.

## Read Workflow

تمت إضافة endpoints للقراءة الفردية والجماعية، مع organizationId وrecipient scope، وتسجيل `NOTIFICATION_READ` للقراءة الفردية.

## Archive Workflow

يرجع `ARCHIVE_NOT_SUPPORTED` (409). الحالة: **BLOCKED BY SCHEMA CONSTRAINTS**؛ لا تعديل Prisma أو workaround.

## Delete Workflow

تمت إضافة حذف إشعار واحد عبر `deleteMany` tenant-scoped، مع `NOTIFICATION_DELETED` بعد النجاح.

## Repository / Service / RBAC / Multi-Tenant

كل العمليات تتطلب organizationId وتمنع id-only/cross-tenant access، وتستخدم صلاحيات Notifications الحالية.

## DTO Safety / Error Handling

النتائج لا تعيد Prisma models أو payload داخلي. أخطاء not found وunsupported والمصادقة تمر عبر العقد الموحد.

## Tests Added

تم تحديث الطبقات التشغيلية؛ لا توجد suite Notifications HTTP مخصصة متاحة في هذه الجولة.

## Commands / Validation Results

- `prisma:validate`: PASSED.
- `typecheck`: PASSED.
- `prisma:generate`, lint، full regression، build: لم تُشغّل في هذه الجولة.

## Remaining Workflows

Archive، Broadcast، Email/Retry queues، Delivery Tracking خارج النطاق؛ Archive يحتاج Schema.

## Final Decision

NOTIFICATIONS READ/ARCHIVE/DELETE: BLOCKED BY SCHEMA CONSTRAINTS
