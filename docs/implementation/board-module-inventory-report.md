# Board Module — Inventory

## 1. Executive Summary

وحدة Board ليست Scaffold فارغًا: يوجد تنفيذ فعلي ومركب لـBoard Decisions (Create, Details, Update, List/Search) ووحدة Meetings مستقلة (Create, Details, Update, List/Search). المقابل أن Board Members غير منفذة تشغيليًا، ولا يوجد Decision approval/rejection/archive lifecycle أو Voting/Quorum/Attendance/Minutes/Committees/Terms/History. يوجد تعارض جوهري مع Aid Requests: حالة `BOARD_APPROVAL` وصلاحية `board_review_aid_requests` موجودتان، لكن مسار Financial Review الحالي يستطيع نقل الطلب مباشرة إلى `APPROVED` دون BoardDecision أو اجتماع أو قرار مجلس.

الجرد اكتمل دون تعديل الكود التشغيلي. بسبب فجوات Data Model وWorkflow/Audit التي يجب حسمها قبل التوسع، الحكم هو **PASSED WITH REQUIRED FOUNDATION CORRECTIONS**.

## 2. Prisma Models & Enums

### RecordStatus

القيم: `ACTIVE`, `INACTIVE`, `PENDING`, `APPROVED`, `REJECTED`, `CANCELLED`, `EXPIRED`. يستخدمها Meeting وBoardDecision، لكنها enum عامة وليست state machine خاصة بالقرار.

### Meeting

- الحقول: `id`, `organizationId`, `title`, `startsAt`, `status`.
- العلاقة: `decisions: BoardDecision[]`.
- Index: `(organizationId, startsAt)`.
- لا unique constraints.
- Tenant isolation: scalar `organizationId` وفلاتر التطبيق فقط؛ لا توجد علاقة Organization/foreign key معلنة.
- لا `createdAt`, `updatedAt`, `deletedAt`, `createdBy`, `updatedBy`, endsAt, location, agenda, minutes, attendance أو quorum.

### BoardMember

- الحقول: `id`, `organizationId`, `userId?`, `name`, `role`, `active`.
- Index: `(organizationId, active)`.
- لا unique constraints.
- `userId` scalar فقط بلا علاقة User أو FK؛ لا يمنع التكرار أو cross-tenant user references على مستوى DB.
- لا Board model، position enum، membership term، startedAt/endedAt، created/updated/deleted timestamps أو soft delete.

### BoardDecision

- الحقول: `id`, `organizationId`, `meetingId?`, `decision`, `status`, `decidedAt?`.
- العلاقة: Meeting اختيارية، `onDelete: SetNull`.
- Index: `(organizationId, decidedAt)`.
- لا unique constraints أو decision number.
- Tenant isolation: scalar `organizationId` وفلاتر التطبيق. العلاقة إلى Meeting لا تفرض تساوي organizationId على مستوى DB؛ Service يفحصها قبل create/update.
- لا `createdAt`, `updatedAt`, `deletedAt`, `createdBy`, `updatedBy`, approvedBy, rejectedBy، version أو history.
- لا علاقة AidRequest أو FinancialTransaction أو Audit.

### Models/relations الغائبة

لا توجد: `Board`, `MeetingAttendance`, `Vote`, `DecisionVote`, `Committee`, membership terms/positions، quorum، agenda items، minutes، resolutions، assignments، BoardDecision history، AidRequest↔BoardDecision relation، أو Board-specific audit relation. يلزم Migration مستقبلية لمعظم هذه القدرات، لكن لم تُقترح أو تُنفذ Migration في هذه المرحلة.

## 3. Current File Structure

### Board

`types.ts`, `schemas.ts`, `repository.ts`, `service.ts`, `controller.ts`, `routes.ts`, `security.ts`, `errors.ts`, `index.ts` موجودة. التنفيذ الفعلي يخص BoardDecision فقط. `findMember` يعيد `null` دائمًا، وBoard member schemas/contracts موجودة بلا service/controller/route.

### Meetings

نفس الطبقات موجودة ومنفذة جزئيًا لـMeeting CRUD/list. Attendance method موجود كـfail-closed stub (`ATTENDANCE_NOT_SUPPORTED`) بلا route.

### Wiring

- Board router mounted في `src/routes/index.ts` تحت `/board`.
- Meetings router mounted تحت `/meetings`.
- App mounts root router تحت `/api/v2`.
- لا يوجد `board-members` أو `board-decisions` module مستقل.
- Audit module نفسه placeholder (`repository/service` interfaces فارغة وroutes tuple فارغة). Services تعتمد optional `req.app.locals.audit`، ولم يوجد production assignment له أثناء البحث.
- التقارير القديمة التي تصف الوحدتين كـscaffolds غير mounted أصبحت stale؛ التقارير المرحلية الأحدث تصف التنفيذ الجزئي بصورة أدق.

## 4. Existing Endpoints

| Method | Path | Controller → Service → Repository | Schema | Auth / Permission | Tenant source | Audit | Tests |
|---|---|---|---|---|---|---|---|
| POST | `/api/v2/board/decisions` | decisionCreate → createDecision → createDecision | strict body | authenticate / `manage_board_decisions` | `req.auth.organizationId` | `BOARD_DECISION_CREATED` optional | Service + controller mock coverage |
| GET | `/api/v2/board/decisions` | decisionsList → listDecisions → listDecisions | page/pageSize/search/status/sort | authenticate / `view_board_decisions` | auth context | none | Service mock only |
| GET | `/api/v2/board/decisions/:id` | decisionDetails → getDecision → findDecision | UUID param | authenticate / `view_board_decisions` | auth context | none | indirect/mock only |
| PATCH | `/api/v2/board/decisions/:id` | decisionUpdate → updateDecision → updateDecision | partial strict body | authenticate / `manage_board_decisions` | auth context | `BOARD_DECISION_UPDATED` optional | Service + controller mock coverage |
| POST | `/api/v2/meetings` | meetingCreate → createMeeting → createMeeting | strict body | authenticate / `manage_meetings` | auth context | `MEETING_CREATED` optional | Service + controller mock coverage |
| GET | `/api/v2/meetings` | meetingsList → listMeetings → listMeetings | pagination/search/status/date/sort | authenticate / `view_meetings` | auth context | none | Service mock only |
| GET | `/api/v2/meetings/:id` | meetingDetails → getMeeting → findMeeting | UUID param | authenticate / `view_meetings` | auth context | none | Service mock only |
| PATCH | `/api/v2/meetings/:id` | meetingUpdate → updateMeeting → updateMeeting | partial strict body | authenticate / `manage_meetings` | auth context | `MEETING_UPDATED` optional | Service + controller mock coverage |

جميع responses تستخدم `{data, meta:{requestId}, error:null}`. Cross-tenant details تعود 404 بسبب `organizationId + id`. لا توجد endpoints للأعضاء، approval/rejection/archive، voting/quorum، history/timeline أو AidRequest linking.

## 5. Current Workflow

- BoardDecision ينشأ دائمًا `PENDING` من Prisma default.
- التطبيق لا يعرّف transition matrix للقرار ولا يغير status/decidedAt إطلاقًا.
- `PATCH` يسمح بتعديل `decision` و`meetingId` بغض النظر عن status؛ لذلك يمكن نظريًا تعديل نص قرار APPROVED/REJECTED موجود في DB.
- لا يوجد approver أو chairman أو collective approval، voting، quorum أو separation of duties.
- لا approve/reject/cancel/archive/delete/restore/history endpoints.
- `castVote()` يفشل صراحة بـ`VOTING_NOT_SUPPORTED` لكنه غير reachable من route.
- Meeting status أيضًا لا يملك lifecycle تشغيليًا؛ create/update لا يغيرانه.
- Audit يوجد فقط للإنشاء والتحديث، وليس لأي انتقال حالة لأنه غير منفذ.

## 6. Aid Requests Integration

- لا يحتوي AidRequest على `boardDecisionId`، ولا BoardDecision على `aidRequestId`؛ لا توجد cardinality معرفة.
- AidRequest enum يتضمن `BOARD_APPROVAL`، ويوجد `board_review_aid_requests` وواجهة `boardReview` معلنة، لكن لا repository/service/controller/route implementation فعلي لـboard review.
- `performFinancialReview` ينقل `APPROVED_FINANCIALLY` مباشرة من `FINANCIAL_REVIEW` إلى `APPROVED`.
- `approveAidRequest` يقبل فقط `FINANCIAL_REVIEW` وينقل مباشرة إلى `APPROVED`؛ لا يطلب BoardDecision أو quorum.
- Payment يتطلب `APPROVED` وapprovedAmount، لكنه لا يستطيع إثبات Board approval؛ بالتالي Board approval قابل للتجاوز قبل الدفع.
- لا consistency rule بين AidRequest status وBoardDecision status، ولا cross-tenant relation check لأن العلاقة غير موجودة.
- لا transaction boundary تجمع قرار المجلس مع انتقال AidRequest أو history/audit. رفض الطلب مسجل في WorkflowHistory، بينما approval لا يسجل history مماثلًا.

هذا **Workflow Integrity + Financial Integrity gap عالي/حرج** ويحتاج أولًا قرار model/cardinality ثم transaction-safe integration.

## 7. Meetings Integration

- BoardDecision قد يرتبط باجتماع أو ينشأ دونه (`meetingId` optional).
- Meeting يحتفظ بعلاقة decisions.
- Service يتحقق أن meetingId ينتمي لنفس organization قبل create/update؛ cross-tenant يعود كـ404.
- لا DB constraint مركب يفرض tenant equality، لذا الكتابة خارج هذا Service قد تنشئ relation متعارضة.
- لا agenda, attendance, quorum, minutes أو shared lifecycle.
- قرار بلا اجتماع مسموح حاليًا ولا توجد policy تمنعه.

الحدود الموصى بها: إبقاء `meetings` module مستقلًا و`board` مالكًا للقرارات/الأعضاء، مع عقد integration صريح وtenant-safe. لا يُنصح بدمجهما في module واحد لأن CRUD والصلاحيات مختلفة، لكن يلزم transaction/application boundary واضح عند ربط القرار بالاجتماع.

## 8. RBAC

### معرفة ومستخدمة

- `view_board_decisions`: GET list/details.
- `manage_board_decisions`: POST/PATCH.
- `view_meetings`: GET list/details.
- `manage_meetings`: POST/PATCH.

### معرفة وغير مستخدمة تشغيليًا

- `view_board`, `manage_board`.
- `view_board_members`, `manage_board_members`.
- `approve_board_decisions` (critical, dual approval).
- `manage_attendance`, `manage_minutes`.
- `board_review_aid_requests` (critical, dual approval).

لا endpoint Board بلا permission. لكن `manage_board_decisions` يسمح بالإنشاء والتعديل، ولا يوجد approval endpoint يستخدم الصلاحية المنفصلة؛ separation of duties غير منفذة. لا role-name checks داخل الوحدة، والقرار يعتمد على effective permissions. self-approval غير قابل للاختبار لأنه لا يوجد approver/creator أو approval workflow.

## 9. Tenant Isolation

| Area | Classification | Evidence / Gap |
|---|---|---|
| BoardDecision find/list/create/update | SAFE | كل Prisma predicate/data يحتوي organizationId؛ update يستخدم updateMany scoped |
| Meeting find/list/create/update | SAFE | organizationId صريح؛ updateMany scoped |
| Decision→Meeting service check | SAFE | `meetingBelongsToOrganization(org, meetingId)` قبل mutation |
| Decision→Meeting DB integrity | GAP | FK على meetingId فقط ولا composite tenant constraint |
| BoardMember repository | NOT IMPLEMENTED | `findMember` يعيد null ولا CRUD |
| BoardMember.userId relation | GAP | scalar بلا User relation/tenant check/unique policy |
| Body/query organization injection | SAFE | strict schemas لا تقبل organizationId، controller يستخدم auth context |
| Board repository tests | NEEDS TEST COVERAGE | لا اختبارات تفحص Prisma arguments الفعلية لكل method |
| Meeting repository tests | NEEDS TEST COVERAGE | الاختبارات الحالية service mocks ولا تفحص Prisma delegates |
| AidRequest↔Decision tenant relation | NOT IMPLEMENTED | لا علاقة أصلًا |
| Audit persistence queries | NOT IMPLEMENTED | Audit module غير موصول |
| Attachments | NOT IMPLEMENTED | لا relation/model |

## 10. Audit

الأحداث الفعلية التي تصدرها services:

- `BOARD_DECISION_CREATED`
- `BOARD_DECISION_UPDATED`
- `MEETING_CREATED`
- `MEETING_UPDATED`

الأحداث `BOARD_CREATED` و`BOARD_UPDATED` معرفة في constants لكن لا workflow يصدرها. لا توجد أحداث BoardMember created/updated/removed أو decision approved/rejected/archived أو vote recorded/meeting linked.

الـpayload الحالي يحمل organizationId وentityId، لكنه يضع actorId داخل `details` بدل `AuditEvent.actorId`. Audit يسجل بعد mutation، لكن logger optional، ولا يوجد wiring إنتاجي مثبت لـ`app.locals.audit`؛ لذلك persistence غير مضمونة. لا Audit عند فشل العملية لأن الاستدعاء بعد repository success. Decision text غير مسجل، وهو جيد لتقليل الحساسية؛ update يسجل أسماء الحقول فقط.

## 11. Tests

نتيجة focused الحالية: **5 files, 22 tests, كلها PASSED**.

| Layer | Coverage | Notes |
|---|---|---|
| Schemas/contracts | PARTIAL | strict fields, UUID/date/status unions؛ لا lifecycle schemas |
| Repository | MISSING | لا Prisma delegate/query-argument tests حقيقية لـBoard/Meetings |
| Service | MOCK-ONLY / PARTIAL | create/details/update/list وcross-tenant meeting check |
| Controller | MOCK-ONLY / PARTIAL | يثبت forwarding لـAudit في mutations فقط |
| HTTP/routes | MISSING | لا Supertest لـ401/403/404/mounted routes |
| RBAC | PARTIAL | catalog bindings فقط، لا real route authorization tests |
| Tenant isolation | PARTIAL | service relation check؛ لا repository/DB integration |
| Lifecycle | MISSING | لا workflow موجود أصلًا |
| AidRequest integration | MISSING | لا Board approval integration tests |
| Meeting integration | PARTIAL | meeting ownership mock tests فقط |
| Audit | MOCK-ONLY | invocation/constants؛ لا persistence أو failure policy |
| Prisma integration | MISSING | لا PostgreSQL tests للوحدة |

## 12. Confirmed Gaps

1. BoardMember operational implementation غائب رغم وجود model/contracts.
2. Decision lifecycle/approval/rejection/archive/history غائب.
3. AidRequest Board approval قابل للتجاوز ولا توجد relation مع BoardDecision.
4. `approve_board_decisions` و`board_review_aid_requests` غير مستخدمتين.
5. لا separation of duties أو creator/approver identity.
6. Approved decisions قابلة للتعديل عبر generic PATCH لغياب state guard.
7. لا Board model أو membership terms/positions/uniqueness.
8. BoardMember.userId بلا FK/tenant integrity.
9. Decision↔Meeting tenant equality غير مفروضة في DB.
10. Audit optional وغير موصول إلى persistence، actor field غير موحد.
11. لا HTTP/repository/Prisma integration tests.
12. Attendance/Voting/Quorum/Minutes/Committees/Attachments غير ممثلة.
13. Foundation constants تحتوي events/permissions غير مستخدمة، و`BoardIdentifier`/`MeetingIdentifier` غير مستخدمين.

## 13. Risk Classification

| Category | Gap / Impact | Severity | Fix phase | Migration | Backward compatible |
|---|---|---|---|---|---|
| Workflow + Financial Integrity | AidRequest يصبح APPROVED/PAID بلا قرار مجلس | Critical | Aid Requests integration + Decision lifecycle | غالبًا نعم للعلاقة | يمكن إضافة enforcement تدريجيًا، وقد يغير workflow الحالي |
| RBAC | approval permissions غير مستخدمة ولا separation of duties | Critical | Security/Approval | يحتاج actor fields غالبًا | endpoint additions نعم؛ tightening قد يغير callers |
| Workflow Integrity | تعديل قرار معتمد/مرفوض ممكن | High | Decision lifecycle | لا للحارس؛ نعم للتاريخ/actor | guard قد يقيد سلوكًا حاليًا غير آمن |
| Data Model | لا Board model/terms/positions | High | Foundation/Data model | نعم | additive غالبًا |
| Tenant Isolation | BoardMember.userId بلا FK/tenant enforcement | High | Members Foundation | نعم | additive مع data cleanup |
| Tenant Isolation | Meeting relation لا تضمن نفس tenant في DB | High | Foundation/Data model | نعم إن استخدم composite relation | يحتاج migration/data verification |
| Audit | logger optional وغير موصول وactor داخل details | High | Audit foundation | لا أو ربط model موجود | نعم غالبًا |
| Testing | لا HTTP/repository/DB integration | High | Module test suite | لا | نعم |
| Validation/API | PATCH decision بلا state-aware contract | Medium | Decision update/lifecycle | لا | tightening مقصود |
| Data Model | لا timestamps/soft delete/history | Medium/High | Foundation | نعم | additive غالبًا |
| Missing Implementation | Members/Voting/Quorum/Minutes | Medium إلى High حسب policy | مراحل مستقلة | نعم لمعظمها | additive |
| Dead Code | findMember stub، unused identifiers/events/permissions | Low | Foundation cleanup | لا | نعم بعد فحص consumers |
| Environment Dependency | PostgreSQL integration غير منفذ | Medium | Live validation | لا | نعم |

## 14. Recommended Module Boundaries

- `board`: Board governance aggregate، members، decisions، lifecycle، approval policy.
- `meetings`: meeting scheduling/details/list، ثم attendance/quorum/minutes عند توفر model.
- `aid-requests`: يحتفظ بحالة الطلب، لكنه يستدعي Board decision integration contract ولا يقرر Board approval داخليًا منفردًا.
- `audit`: adapter مشترك ملموس، غير optional للعمليات الحاكمة.
- علاقات BoardDecision↔Meeting وBoardDecision↔AidRequest يجب أن تُدار عبر tenant-safe integration services ومعاملات واضحة، دون دمج الوحدات بالكامل.

## 15. Proposed Execution Plan

1. **Board Foundation Corrections:** حسم Board aggregate، member identity/terms، Decision-specific statuses، actor/timestamps/history، Audit adapter، tenant constraints، وإزالة/تثبيت stubs.
2. **Board Members:** Create/Details/List/Update/Deactivate مع uniqueness وUser tenant checks.
3. **Decision Core:** Create/Details/List/Update قبل القرار النهائي، مع repository/HTTP tests حقيقية.
4. **Decision Lifecycle + Approval/Rejection:** transition matrix، immutable final states، dual approval/separation of duties، concurrency/history/audit.
5. **Aid Requests Integration:** relation/cardinality، `BOARD_APPROVAL` enforcement، atomic Decision + AidRequest transition، payment precondition.
6. **Meetings Integration:** decision linking policy، agenda boundary، منع cross-tenant على مستوى التطبيق وDB.
7. **Attendance + Quorum + Voting:** مرحلة واحدة مترابطة بعد Migration المعتمدة، لا قبلها.
8. **Minutes/Assignments/Attachments:** حسب توفر Models ووحدة Documents.
9. **Security & Audit Hardening:** fail-closed audit policy، actor normalization، RBAC/SoD regression.
10. **Module Test Suite + PostgreSQL Integration:** repository/HTTP/concurrency/transaction tests.
11. **Independent Review.**

## 16. Verification Results

| Command | Result |
|---|---|
| `npx vitest run tests/board-meetings-foundation.test.ts tests/board-meetings-security-hardening.test.ts tests/board-meetings-final-review.test.ts tests/board-meetings-controller-wiring.test.ts tests/meetings-attendance.test.ts` | PASSED — 5 files, 22/22 tests |
| `npm run typecheck` | PASSED |
| `npm run lint` | PASSED |
| `npm run prisma:validate` | PASSED — schema valid |

لم يُشغّل build أو full suite لأن Inventory طلب الفحوص المناسبة فقط، ولم يتغير أي كود تشغيلي. لم تُجر أي إصلاحات أو migrations.

## 17. Final Decision

الجرد كامل وقابل للبناء عليه، لكن Foundation التالية يجب أن تعالج على الأقل: Board/AidRequest approval integrity، Decision lifecycle/immutability، BoardMember identity/tenant model، persistent Audit wiring، واختبارات Repository/HTTP حقيقية قبل اعتبار Board module إنتاجية.

BOARD MODULE INVENTORY: PASSED WITH REQUIRED FOUNDATION CORRECTIONS
