# جرد وخريطة دمج قسم الإدارة (Admin Module Inventory)

> **الحالة:** مكتمل — مسار `/admin` هو الوضع الافتراضي الوحيد  
> **تاريخ الإغلاق:** 2026-06-28

## الهدف (محقق)

دمج مداخل الإدارة المشتتة في مسار واحد (`/admin`) مع تبويبات عبر Query Parameters (`?tab=`)، مع تحويل تلقائي للمسارات القديمة.

## المسار الموحد

| المسار | الوصف |
|---|---|
| `/admin` | الإدارة والموارد — عنصر واحد في الشريط الجانبي |
| `/admin?tab=overview` | لوحة عامة |
| `/admin?tab=structure` | الهيكل الإداري |
| `/admin?tab=messages` | المراسلات |
| `/admin?tab=board` | مجلس الإدارة |
| `/admin?tab=board&boardSection=meetings` | قسم فرعي داخل المجلس |

## تحويلات المسارات القديمة (دائمة)

| المسار القديم | التحويل |
|---|---|
| `admin-apparatus` | `/admin?tab=overview` |
| `admin-resources` | `/admin?tab=overview` |
| `admin-structure` | `/admin?tab=structure` |
| `admin-messages` | `/admin?tab=messages` |
| `admin-board` | `/admin?tab=board` |

## سجل المراحل

| المرحلة | الإجراء | الحالة |
|---|---|---|
| 1–2 | جرد + مسار موحد + تحويلات آمنة | **مكتمل** |
| 3 | `UnifiedAdminRoute` + deep links + نقل المراسلات/المجلس | **مكتمل** |
| 4 | تفكيك `board/` إلى مكونات فرعية + `board.types.ts` | **مكتمل** |
| 5 | إلغاء `VITE_USE_UNIFIED_ADMIN` — `/admin` افتراضي دائماً | **مكتمل** |

## البنية النهائية

```
src/modules/admin/
├── UnifiedAdminRoute.tsx
├── AdministrativeResourcesModule.tsx
├── messages/InternalMessagesWindow.tsx
├── board/
│   ├── board.types.ts
│   ├── board.constants.ts
│   ├── board.utils.ts
│   ├── boardTheme.ts
│   ├── BoardManagementHub.tsx
│   ├── BoardPanel.tsx
│   ├── BoardFormation.tsx
│   ├── BoardDecisionsPanel.tsx
│   └── … (modals, MeetingCalendar, InfoRow)
└── index.ts

src/config/adminModule.ts   ← buildAdminRoute, LEGACY_ADMIN_ROUTE_REDIRECTS
```

## ملاحظات

- **`AdminApparatus.tsx`**: حُذف — الوظائف مغطاة بـ `UnifiedAdminRoute`.
- **التنقل البرمجي**: استخدم `resolveAdminNavigationPath()` أو `buildAdminRoute()` من `adminModule.ts`.
- **RBAC**: صلاحيات الإدارة ما زالت تُربط بـ `admin-apparatus` عبر `resolveAdminPermissionTab()`.
