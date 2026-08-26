# Legacy Experience Comparison

## Direction

**Legacy Familiarity, Modern Clarity** preserves familiar Arabic navigation, operational density, and visible actions while retaining the Server V2 route, session, permission, accessibility, and token foundations.

| Element | Legacy system | Current JDL system before this phase | New decision | Preserved | Improved | Not restored |
| --- | --- | --- | --- | --- | --- | --- |
| Sidebar | Full Arabic labels, dark persistent rail, grouped operational modules | Cleaner metadata-driven rail with generous spacing | Restore dense dark rail and recognizable group rhythm | Arabic labels, full desktop names, familiar ordering | Token colors, current-route semantics, keyboard focus, mobile drawer | `activeTab`, Firebase source flags, decorative gradients |
| Navigation groups | Operations, seasons, finance, administration, policies, system | Same domains represented through centralized metadata | Keep metadata and permissions; visually emphasize group boundaries | Familiar group names and order | Consistent indentation and gold active accent | Duplicated navigation state and hidden permission bypasses |
| Header | Page title, organization identity, user card, search/notifications | Minimal breadcrumb and icon-only user menu | Keep header compact while restoring visible organization/user context | Search, notifications, organization, user identity | Reduced clutter, semantic landmarks, permission-aware actions | Offline/Firestore sync controls and theme gimmicks |
| Content width | Wide operational canvas | Centered maximum width and larger whitespace | Use full available workspace with restrained gutters | Dense working area | Logical spacing and responsive bounds | Edge-to-edge crowding and arbitrary padding |
| Dashboard hierarchy | Immediate KPIs, finance, queues, charts, activity | Executive presentation with large section gaps | Return to operational ordering and compact section rhythm | KPI-first flow and familiar sections | Accessible charts/tables, semantic states, consistent formatting | Marketing hero treatment and duplicated KPI calculations |
| KPI cards | Several compact cards per row | Large hero cards | Four compact cards on desktop, two on tablet, one on mobile | High scan density | Token accents, icon containers, lighter shadows | Raw hex colors and oversized decoration |
| Financial summary | Dense totals near top | Five cards plus progress, visually spacious | Keep five totals compact and visible before operations | Exact server values and money formatting | Stable bidi isolation and semantic financial tones | Frontend recalculation or inferred balances |
| Operational queues | Multiple data blocks visible together | Responsive auto-fit cards | Two-column desktop operational grid | Requests, beneficiaries, governance, tasks, notifications | Clear headings and compact statistics | Firestore listeners and legacy workflow logic |
| Charts | Visual-first Recharts cards | Accessible JDL chart containers | Keep two-column desktop chart density | Familiar trend/status placement | Data tables, legends, RTL, partial error announcement | Inaccessible canvas-only charts |
| Partial-data alert | Inconsistent or hidden errors | Unified warning alert | Keep it visible and explicit | Failure count and usable remaining content | Semantic status announcement | Concealing backend/chart failures |
| Mobile | Sidebar overlay and compressed pages | Metadata drawer and responsive grids | Retain drawer; stack content predictably | Familiar navigation access | Touch targets, no horizontal overflow, stable RTL | Desktop tables forced into viewport |
| Shared list pages | Dense toolbar + table + pagination | No single shell-level reference template | Establish a reusable list template | Familiar toolbar/table rhythm | Sticky tokenized filters, accessible regions | Migrating product screens in this phase |
| Shared form/details pages | Main form/details with side context and footer actions | No shell-level reference template | Establish a two-column reference that stacks responsively | Visible actions and supporting context | Semantic cards, logical layout, consistent footer | Legacy modal heuristics and business logic |

## Legacy Strengths Preserved

- Familiar Arabic domain language and navigation order.
- Persistent desktop navigation with visible section names.
- High information density suitable for daily administrative work.
- Immediate operational and financial visibility.
- Visible quick actions and compact page headers.

## Legacy Debt Rejected

- Firebase/Firestore as UI source of truth.
- `activeTab` routing and duplicated route state.
- Hardcoded Tailwind colors, gradients, glass effects, and scattered shadows.
- Broad realtime listeners and frontend KPI calculations.
- Inconsistent modals, feedback systems, tables, and physical RTL spacing.
- Hidden or visually suppressed data failures.
