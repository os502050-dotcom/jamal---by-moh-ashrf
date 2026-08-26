# Frontend Server V2 Auth Session & API Client Foundation

## 1. Executive Summary

اكتملت طبقة Frontend الخاصة بجلسة Server V2 بعد إزالة عائق CSRF في العقد الخلفي والتحقق من العقد المصحح فعليًا. أصبح التطبيق يملك API Client typed، وAuth Client، وSession Provider مركبًا مرة واحدة في جذر التطبيق، وEffective Permissions، وحماية مسارات، وتكامل Application Shell وDashboard، مع إبقاء Firebase Legacy Auth قائمًا ومعزولًا للشاشات القديمة.

لا تخزن الطبقة access token أو CSRF token في LocalStorage/SessionStorage، ولا تقرأ refresh token، ولا تستنتج الصلاحيات من أسماء الأدوار، ولا تعتمد على Firebase في المسار الجديد. نجحت الاختبارات المركزة والانحدار الكامل وTypeScript وLint وBuild وPWA generation.

## 2. Previous Blocker

كان `jamal_csrf` سابقًا مقيدًا بـ`Path=/api/v2/auth`، ولذلك لم يكن `document.cookie` على `/dashboard` يستطيع قراءته وإرساله في `x-csrf-token`. أصلح Server V2 العقد إلى:

- `jamal_refresh`: ‏HttpOnly، ‏SameSite=Strict، ‏Path=`/api/v2/auth`.
- `jamal_csrf`: قابل للقراءة من JavaScript، ‏SameSite=Strict، ‏Path=`/`.

أثبت اختبار JSDOM أن `jamal_csrf` ذات `Path=/` مرئية من وثيقة `/dashboard`. لم تُجرَ أي تعديلات على Server V2 ضمن هذه المهمة.

## 3. CSRF Fix Verification

- يقرأ Auth Client قيمة `jamal_csrf` مباشرة عند تنفيذ refresh/logout فقط.
- يرسل `x-csrf-token` على `POST /api/v2/auth/refresh` و`POST /api/v2/auth/logout`.
- طلبات GET والطلبات العامة لا تحصل على CSRF header عشوائي.
- جميع الطلبات تستخدم `credentials: include` وفق العقد.
- غياب الكوكي يفشل مغلقًا عبر `AUTH_CSRF_TOKEN_UNAVAILABLE`، بلا fallback أو token مصطنع.
- لا يتم تخزين أو تسجيل CSRF cookie أو access/refresh credentials.

## 4. API Client Final State

يدعم العميل GET/POST/PUT/PATCH/DELETE، وtyped envelopes، وBearer authorization من الذاكرة، وrequest/response interceptors، وtimeout، وAbortSignal cancellation، وstable error mapping مع code/status/requestId، وnetwork error redaction.

عند `AUTH_ACCESS_TOKEN_EXPIRED`:

- يسمح بمحاولة refresh واحدة فقط لطلب GET الآمن.
- يجمع طلبات GET المتزامنة على refresh واحد (single-flight).
- لا يعيد إرسال POST/PUT/PATCH/DELETE بعد refresh.
- لا يدخل في refresh loop إذا ظل الطلب المعاد 401.
- يبقي 403 دون refresh.
- يخطر Session Provider عند session revoked/expired أو access token invalid أو user inactive/deleted.

## 5. Session Provider Final State

يدير `AuthSessionProvider` الحالات loading/authenticated/unauthenticated وعمليات login، restore، refresh، logout، logout-all، وتحميل `/auth/me`. يحتفظ بـCurrent User وOrganization وEffective Permissions وsession expiry، وينقل الحالة إلى unauthenticated عند انتهاء الجلسة أو إلغائها أو تعطيل/حذف المستخدم.

أضيفت حماية سباقات باستخدام operation generation مع serialization مستقل لـrestore وrefresh. النتيجة المتأخرة من restore لا تستطيع إعادة مصادقة التطبيق بعد logout، كما تم منع تكرار auto-restore تحت React StrictMode. أخطاء الشبكة تفشل مغلقًا ولا تترك حالة مصادقة قديمة.

## 6. Effective Permissions

تُحمّل الصلاحيات حصريًا من `/api/v2/auth/me` وتتوفر عبر:

- `useSession()`
- `useCurrentUser()`
- `usePermissions()`
- `useRequirePermission()`
- `useAuthenticatedRequest()`

لا توجد role-name shortcuts أو Product DTOs داخل auth core.

## 7. Shell Integration

تم تركيب `AuthSessionProvider` مرة واحدة داخل `AppProviders` مع استيراد مباشر يمنع اعتماد barrel دائريًا. يحصل `ServerV2ApplicationShell` على المستخدم والمؤسسة والصلاحيات وحالة الجلسة من Server V2، ويدعم loading وunauthenticated fallbacks، user menu، logout، notifications view model، وpermission-aware navigation.

توفر `SessionGuard` و`ProtectedRoute` حالات loading/unauthorized/forbidden وحماية الصلاحيات. لم يتغير Legacy Shell أو Product Screens.

## 8. Dashboard Unblock Proof

أصبح `ServerV2Dashboard` يستخدم `createSessionDashboardAdapter` المبني على Auth Client الموحد بدل مسار fetch مستقل. بذلك تمر طلبات summary والرسوم عبر نفس credentials، وBearer token، و401 recovery، و403/error mapping، وcancellation.

تثبت الاختبارات أن Dashboard تحصل على Current User وOrganization وEffective Permissions، وأن adapter يستدعي summary وسبعة chart endpoints عبر `session.client.request`. لا يوجد Firebase import داخل `src/auth-session`. وبما أن CSRF cookie أصبحت مرئية من `/dashboard`، زال عائق restore/refresh/logout الفعلي.

## 9. Compatibility Layer

تبقي `useCompatibleAuth` جلسة Firebase القديمة متاحة للشاشات القديمة وتحدد المصدر بوضوح (`server-v2` أو `firebase-legacy` أو `none`). الشاشات الجديدة تستخدم Server V2 Provider، بينما لم يُحذف Firebase Auth ولم تتغير عقود Login القديمة أو Product Screens. حماية single-flight وعمليات Provider تمنع login loop وduplicate restore/logout state commits.

## 10. Security Review

- no LocalStorage/SessionStorage token persistence.
- no raw cookie/token/authorization logging.
- no hardcoded auth secrets.
- no direct Firebase imports داخل `src/auth-session`.
- no role-name authorization.
- no refresh token exposure or JSON transport.
- no Product DTO leakage into auth core.
- no duplicate root provider wrapping.
- direct provider import avoids a barrel-induced circular dependency at the application root.
- mutation replay after refresh is disabled.

## 11. Tests

الاختبارات المركزة: **26/26 PASSED** عبر 4 ملفات، وتغطي:

- CSRF Path=/ visibility from `/dashboard`، header على refresh/logout فقط، وcredentials.
- Authorization، interceptors، typed envelopes، requestId، 401/403.
- single-flight refresh، retry once، no refresh loop، وعدم replay لكل mutations.
- revoked/expired/invalid/inactive-deleted session handling.
- network error، timeout، cancellation.
- login، restore، `/me`، user، organization، permissions، logout، logout-all.
- StrictMode restore، race بين restore/logout، authentication-lost subscription.
- loading/unauthenticated/forbidden/permitted guards.
- Shell navigation، user menu، notifications، Dashboard adapter، Firebase compatibility.
- static safety ووجود Provider جذري واحد.

الانحدار الأمامي الكامل: **93/93 PASSED** عبر 18 ملفًا، مقابل baseline سابق 80/80، دون Regression.

## 12. Build Verification

| Command | Result |
| --- | --- |
| `npx vitest run src/auth-session --reporter=dot` | PASSED — 26/26 |
| `npm run test:frontend -- --reporter=dot` | PASSED — 93/93 عبر 18 ملفًا |
| `npm run typecheck` | PASSED |
| `npm run lint` | PASSED |
| `npm run build` | PASSED — 4585 modules transformed، frontend وserver bundle ناجحان |
| PWA generation ضمن `npm run build` | PASSED — service worker و74 precache entries |
| static Firebase/token/provider scan | PASSED |
| bundle/import sanity | PASSED |

تحذير chunk size وتنبيه `NODE_ENV` هما تحذيران غير حاجبين في إعداد Build الحالي، ولم ينتج عنهما فشل أو Regression.

## 13. Files Changed

- `src/auth-session/api-client.ts`
- `src/auth-session/auth-client.ts`
- `src/auth-session/provider.tsx`
- `src/auth-session/dashboard-integration.tsx`
- `src/auth-session/shell-integration.tsx`
- `src/auth-session/api-client.test.ts`
- `src/auth-session/provider.test.tsx`
- `src/auth-session/integration.test.tsx`
- `src/auth-session/static-safety.test.ts`
- `src/providers/AppProviders.tsx`
- `docs/jdl/frontend-server-v2-auth-session-report.md`

لم تُعدّل ملفات Server V2 أو Firebase أو Dashboard business logic أو Product Screens.

## 14. Remaining Migration Work

المتبقي هو مراحل migration اللاحقة فقط: إكمال Dashboard redesign، ونقل Product Screens تدريجيًا، ثم Firebase retirement في مهمة مستقلة. ليست هذه عناصر ناقصة في Auth Session Foundation ولا تحجب Dashboard عن Server V2.

## 15. Final Decision

`FRONTEND SERVER V2 AUTH SESSION & API CLIENT FOUNDATION: COMPLETED`
