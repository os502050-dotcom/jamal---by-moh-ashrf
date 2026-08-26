# React Design System — Enterprise Component Reference

All components are exported from `src/design-system`. They require the existing `JdlProvider`, consume semantic JDL tokens, support RTL through logical CSS, inherit reduced-motion/focus foundations, expose native attributes, and forward refs where a stable DOM root is useful. Examples are intentionally isolated; Product screens are not migrated.

## Data Display

| Component | Purpose | Key props | Variants and states | Accessibility / RTL | Example and usage notes |
| --- | --- | --- | --- | --- | --- |
| Card | Coherent record/content surface | `variant`, `size`, `loading`, `error`, `empty` | default/subtle/info/success/warning/danger; async states | preserves content order; logical padding | `<Card loading={busy}>…</Card>`; not a default wrapper for spacing |
| Panel | Edge-aligned grouped workspace | Card props | same as Card; square surface | semantic div; logical edges | `<Panel>…</Panel>` for shell-independent panels |
| Section | Titled content region | `title`, `description`, `actions` | content/action states | native `section`, heading, RTL action flow | `<Section title="التفاصيل">…</Section>` |
| Divider | Semantic content separation | `orientation` | horizontal/vertical | native `hr`, `aria-orientation`; direction-neutral | `<Divider />`; do not use decoratively between every field |
| Badge | Compact categorical/status label | `variant`, `size` | neutral/info/success/warning/danger/pending/archived | text remains mandatory; no color-only meaning | `<Badge variant="success">مكتمل</Badge>` |
| Avatar | Person identity cue | `name`, `src`, `size`, `statusLabel` | image/initials/status | accessible name; decorative image; RTL-neutral | `<Avatar name="أحمد محمد" />`; not identity evidence |
| Statistic | Label/value/trend fact | `label`, `value`, `description`, `trend`, `icon` | sm/md/lg | semantic text hierarchy, tabular numerals | `<Statistic label="الإجمالي" value={12}/>` |
| KPI Card | Dashboard KPI surface | MetricCard props | Card variants plus loading/error/empty | retains labels/units; RTL-safe | `<KpiCard label="الطلبات" value={12}/>` |
| Metric Card | General metric surface | Statistic + Card state props | semantic variants and async states | safe labelled metric | use when KPI hierarchy is not required |
| Financial Summary Card | Formatted monetary summary | `amount`, `currency`, `direction`, `locale` | incoming/outgoing/committed/available | `Intl` formatting and bidi isolation; color plus label | `<FinancialSummaryCard amount={100} currency="EGP" …/>` |
| Chart Container | Accessible chart frame | `title`, `description`, `toolbar`, `legend`, `dataTable`, async states | loading/error/empty/ready | labelled `figure`; data-table alternative slot; RTL narrative | place chart library output only in plot child |
| Chart Toolbar | Chart controls | native div props | inherited disabled/loading controls | `role="toolbar"`; keyboard behavior belongs to children | `<ChartToolbar><Button>الفترة</Button></ChartToolbar>` |
| Chart Legend | Non-color series key | `items` | token series 1–8 | list semantics; labels/values accompany markers | `<ChartLegend items={series}/>` |
| Empty State | No-data/no-results state | `title`, `description`, `action`, `icon` | empty | heading and actionable recovery; RTL centered | distinguish first use from filtered no-results in copy |
| Error State | Recoverable failure state | State props | error | `role="alert"`; no provider/stack leakage | `<ErrorState description="تعذر التحميل" action={retry}/>` |
| Loading State | Region loading state | State props | loading | named `status`, skeleton decoration hidden | retain existing content for background refresh instead |
| Result State | Operation outcome | `result`, State props | success/warning/error/info | status/alert role according to severity | use after confirmed server result |
| Progress | Native progress contract | `label`, `value`, `max`, `showValue`, `size` | bounded; sm/md/lg | native `progress`, visible label, bidi percentage | invalid values clamp safely |
| Linear Progress | Standard linear progress | Progress props | same as Progress | native keyboard-independent status | `<LinearProgress label="الرفع" value={40}/>` |
| Circular Progress | Compact circular progress contract | Progress props | same as Progress | remains native progress; label is visible | use only where space is constrained |
| Status Indicator | Status label with secondary dot cue | Badge props | semantic statuses | text plus shape/color; RTL inline | `<StatusIndicator variant="warning">معلق</StatusIndicator>` |

## Navigation

| Component | Purpose | Key props | Variants and states | Accessibility / RTL | Example and usage notes |
| --- | --- | --- | --- | --- | --- |
| Tabs | Switch related panels | `items`, `value`, `onValueChange`, `size` | active/disabled | tablist/tab/tabpanel, arrows/Home/End; logical ordering | controlled: `<Tabs value={tab} …/>` |
| Breadcrumb | Page hierarchy | `items`, `label` | current/link items | labelled nav, ordered list, `aria-current`; RTL flow | do not mirror hierarchy data manually |
| Pagination | Change data pages | `page`, `totalPages`, `onPageChange`, `disabled` | first/middle/last/disabled | labelled nav/current page; directional icons mirror | server pagination remains authoritative |
| Step Indicator | Show staged progress | `steps` | complete/current/upcoming/error | ordered list and `aria-current="step"`; RTL flow | informational; use WizardNavigation for actions |
| Wizard Navigation | Back/next/cancel action area | callbacks, labels, loading/disabled | loading, first/last, disabled | native buttons and stable logical action order | `<WizardNavigation onNext={next}/>` |
| Section Navigation | Navigate page/admin sections | `items`, `activeId`, `onSelect` | active/disabled | labelled nav and current page; logical start border | use real `href` where navigation is real |
| Page Header | Stable page identity/actions | `title`, `description`, `breadcrumb`, `status`, `actions` | responsive action wrapping | native header/H1; RTL logical layout | one H1 per page template |
| Toolbar | Group related controls | `label` plus children | children own states | labelled toolbar; DOM order is keyboard order | `<Toolbar label="إجراءات السجل">…</Toolbar>` |

## Overlay

| Component | Purpose | Key props | Variants and states | Accessibility / RTL | Example and usage notes |
| --- | --- | --- | --- | --- | --- |
| Modal | Interruptive bounded task | `open`, `onClose`, `title`, `description`, `footer`, `size`, `dismissible` | sm/md/lg/xl; open/closed | dialog/modal labels, Escape, focus trap/restore; RTL portal root | long workflows belong on pages, not Modal |
| Confirm Dialog | Confirm consequential action | Modal props + `message`, `confirmLabel`, `onConfirm`, `danger`, `loading` | normal/danger/loading | explicit consequence and named actions; focus contained | `<ConfirmDialog confirmLabel="حذف" danger …/>` |
| Drawer | Secondary contextual task | Modal props + `edge` | inline-start/end | same focus contract; logical edge | not a substitute for mobile page hierarchy |
| Popover | Small non-modal disclosure | `open`, `onOpenChange`, `trigger`, `label`, `disabled` | open/closed/disabled | labelled region, Escape; logical placement | controlled disclosure; trigger remains named |
| Tooltip | Brief supplementary explanation | `content`, `children` | hover/focus visibility | `role="tooltip"`, described trigger; logical placement | never place required instructions only in tooltip |
| Dropdown Menu | Action menu | `open`, `onOpenChange`, `trigger`, `items`, `label` | open/disabled/danger item | menu/menuitem, arrows, Escape; RTL placement | items are actions, not navigation unless modelled accordingly |
| Context Menu | Secondary pointer/keyboard action surface | Dropdown props + `children` | open/closed | reuses menu keyboard contract; context trigger is supplementary | primary actions must remain discoverable elsewhere |

## Feedback

| Component | Purpose | Key props | Variants and states | Accessibility / RTL | Example and usage notes |
| --- | --- | --- | --- | --- | --- |
| Alert | Prominent contextual message | `variant`, `title`, `action`, `onDismiss`, `size` | info/success/warning/danger; dismissible | danger uses alert, others status; named close; logical grid | `<Alert variant="danger">…</Alert>` |
| Inline Alert | Compact field/section message | Alert props | compact semantic variants | same live-role contract | use for local recoverable context |
| Toast | Transient confirmed result | Alert props + `duration` | short/long/persistent | live status/alert and dismiss; RTL | not a durable notification queue |
| Notification Banner | Page-wide important message | Alert props | semantic/dismissible | visible and announced; direction-safe | place at page/shell boundary later |
| Callout | Supporting guidance/emphasis | Alert props | semantic variants | labelled content, logical emphasis border | not used for errors that block submit |

## Data Entry

| Component | Purpose | Key props | Variants and states | Accessibility / RTL | Example and usage notes |
| --- | --- | --- | --- | --- | --- |
| Search Box | Submit scoped text search | input props, `label`, `onSearch`, `onClear`, `loading`, `inputSize` | loading/disabled/value | search role; Enter and button; RTL input with semantic label | `<SearchBox onSearch={setQuery}/>` |
| Filter Bar | Quick filters and active summary | `activeCount`, `onClear`, `label` | zero/active/disabled children | labelled search region; bidi count; responsive wrap | preserve filter state in route where appropriate |
| Advanced Filter Panel | Expanded filter form/actions | `open`, `onApply`, `onReset`, `onClose`, `loading` | open/closed/loading | labelled section and native actions; RTL footer | filters are validated by consumer schema |
| Date Range Field | From/to date pair | `label`, `value`, `onChange`, `disabled`, `error` | valid/error/disabled | fieldset/legend, linked errors, logical order | consumer validates cross-date rules |
| Money Field | Currency amount entry | `currency`, `value`, `onValueChange`, `label`, `error` | valid/error/disabled | visible currency, LTR numeric input, bidi isolation | values remain strings until validated; no floating calculation |
| File Upload | Native file selection and state | `label`, `hint`, `onFilesChange`, `loading`, `error` | loading/error/disabled | native file input, status, Field descriptions | validation/storage remains outside component |
| Tag Input | Add/remove unique textual tags | `label`, `value`, `onChange`, `disabled`, `maxTags`, `error` | empty/filled/max/error/disabled | labelled input, Enter/comma/Backspace, named remove buttons | preserves order and prevents duplicates |

## Tables

| Component | Purpose | Key props | Variants and states | Accessibility / RTL | Example and usage notes |
| --- | --- | --- | --- | --- | --- |
| Enterprise Data Table | Full governed data grid | `columns`, `rows`, `rowId`, `caption`, sort/selection/actions/pagination props | ready/loading/empty/error/selected/sticky | native table/caption/scope, named selection/actions; logical alignment | aggregation/query stays outside table |
| Responsive Table | Responsive alias of Enterprise table | Enterprise table props | card-like mobile contract | headers become row labels; RTL logical columns | classify tables before using responsive transform |
| Sortable Headers | Sort action contract | `label`, `direction`, `onSort`, `disabled` | none/asc/desc/disabled | named native button and sort state cue | server or client sort is consumer decision |
| Column Visibility | Choose visible columns | `columns`, `visibleIds`, `onChange`, `legend` | checked/unchecked/disabled | fieldset/legend/native checkboxes; RTL | mandatory identity columns should be locked by consumer |
| Column Resize | Keyboard-accessible discrete resize request | `columnId`, `onResize`, `disabled` | grow/shrink/disabled | named group and buttons; logical growth | emits intent; consumer owns persisted width |
| Pagination Integration | Table-scoped Pagination alias | Pagination props | first/middle/last | same nav contract | keep count/page from one query scope |
| Selection | Selection summary | `count`, `onClear` | zero/nonzero | status announcement; bidi-safe copy | show after selection begins |
| Bulk Selection | Alias for selection summary | Selection props | same | same | bulk actions must state scope/consequence |
| Row Actions | Group row controls | `label`, children | child states | labelled action group; logical ordering | avoid hiding every essential action in menus |
| Sticky Header | Tokenized sticky wrapper | native div props | sticky | does not alter semantic table roles | use when vertical dataset is long |
| Loading Table | Geometric loading rows | `rows`, `columns` | loading | skeleton rows hidden from AT; table remains labelled | never fabricate data values |
| Empty Table | Table-specific EmptyState alias | State props | empty | clear state and recovery action | distinguish no records/no filtered results |

## Workflow

| Component | Purpose | Key props | Variants and states | Accessibility / RTL | Example and usage notes |
| --- | --- | --- | --- | --- | --- |
| Approval Timeline | Approval event chronology | `items`, `ordered`, `emptyLabel` | events/empty | ordered list, actor/time, bidi timestamps; RTL rail | server audit order remains source of truth |
| Audit Timeline | Immutable audit chronology | Timeline props | events/empty | same semantic event contract | never expose unsafe audit metadata |
| Activity Feed | Human/system activity stream | Timeline props | events/empty | ordered readable feed | not a substitute for audit evidence |
| Status Timeline | State-change history | Timeline props | events/empty | labels plus semantic marker | states map through adapters |
| Workflow Stepper | Stage overview plus current content | `steps`, `currentContent` | current/complete/error/upcoming | reuses StepIndicator; logical RTL | does not calculate allowed transitions |
| Approval Badge | Approval state label | `state` | pending/approved/rejected/revision | semantic text plus color | `<ApprovalBadge state="approved"/>` |
| Decision Card | Evidence/decision/action surface | `title`, `status`, `evidence`, `actions`, async states | ready/loading/empty/error | titled sections and explicit action region; RTL | business authorization remains server-side |
| Review Panel | Checklist/review surface | `title`, `checks`, `actions`, async states | pass/warning/fail | labelled statuses; logical footer | use before consequential decisions |

## Reports

| Component | Purpose | Key props | Variants and states | Accessibility / RTL | Example and usage notes |
| --- | --- | --- | --- | --- | --- |
| Report Header | Report identity/scope/freshness | `title`, `description`, `scope`, `generatedAt`, `freshness` | available/partial copy | H1 and definition data, bidi timestamp; RTL | scope and freshness are never omitted when relevant |
| Report Filters | Report-scoped FilterBar alias | FilterBar props | active/empty | labelled search/filters | report output reflects visible effective scope |
| Export Toolbar | Export and print actions | `formats`, `onExport`, `onPrint`, loading/disabled | csv/xlsx/pdf/print | labelled toolbar/native buttons; RTL | permission and async generation stay outside component |
| Print Layout Container | Governed report print structure | `organization`, `classification`, `footer` | screen/print | article/header/main/footer; Arabic direction inherited | use independent print QA |
| Summary Blocks | Responsive report statistics | `items` | item/empty consumer handling | labelled Statistic blocks; RTL grid | only aggregated safe values |
| Financial Totals | Currency totals by meaning | `items`, `locale` | incoming/outgoing/committed/available | definition list, Intl/bidi, semantic labels | no ledger/transaction details |

## Shared rules

- `loading`, `empty`, and `error` props represent view state only; data fetching and error mapping remain outside the component layer.
- `disabled` is programmatic and visually tokenized. Tooltip text is not a substitute for disabled-reason content.
- Refs point to the documented root/native control. Generic table refs point to the table container.
- Product permission checks, business validation, Server V2 DTO mapping, Firebase, routing, and workflow transitions are prohibited dependencies.
- Responsive behavior is a CSS contract tested at the Foundation matrix; no component silently removes essential data.
