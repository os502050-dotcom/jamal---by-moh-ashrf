# RTL Audit

Arabic/RTL intent is strong: dialogs set `dir="rtl"`, right padding is common, Arabic typography is configured, and many icons are placed for RTL.

## Gaps

- Direction is not expressed as a single root-level invariant in every isolated component/portal.
- Physical utilities (`left/right`, `ml/mr`, `pl/pr`) are pervasive; they should migrate to logical start/end tokens.
- Back/forward, chevron, upload, tree, timeline, and pagination icons need explicit mirroring policy.
- Recharts axes/tooltips/legends and calendar layouts require RTL-specific QA.
- Tables mix Arabic labels with Latin IDs, currency, dates, emails, and phone numbers without a bidi policy.
- Print/PDF templates maintain separate direction styling and can diverge from screen output.

JDL should define logical spacing, bidi isolates for identifiers, Arabic numeral policy, icon mirroring metadata, and RTL visual regression tests.
