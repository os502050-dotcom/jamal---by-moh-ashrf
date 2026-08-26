# UX Audit

## High-priority findings

1. Navigation state is split across pathname, query strings, local `activeTab`, legacy redirects, sidebar sections, and browser history recovery.
2. The main route component accepts a very large prop surface and keeps broad Firestore listeners active for correctness, increasing cognitive and performance cost.
3. Workflows frequently live inside oversized modals with sticky-button CSS heuristics rather than explicit dialog layouts.
4. Search/filter/pagination behavior varies by module; some screens load full collections for trustworthy counts.
5. Permission denial can render an AccessDenied panel, but policy-route authorization is overly broad and route metadata is not centralized.
6. Loading, empty, error, confirmation, and success patterns are not unified; three toast/notification libraries coexist.
7. Destructive actions and multi-step workflows need consistent preview, consequences, and recovery messaging.

## Journey recommendations

Define task-oriented journeys for case intake, aid review, payment, document linking, meeting decision, staff assignment, reporting, and settings. Each needs consistent page hierarchy, breadcrumb, save state, optimistic/pessimistic policy, validation summary, success confirmation, and safe back navigation.

## Preserve

The Arabic domain language, explicit workflow statuses, orphan-request warning, permission-aware visibility, print approvals, and operational-year context are valuable behaviors to carry into JDL.
