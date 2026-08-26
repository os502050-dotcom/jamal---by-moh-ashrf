# Responsive Audit

The shell includes mobile sidebar state and many `sm/md/lg/xl` utilities, but responsiveness is local rather than governed.

## Risks

- Tables are globally forced to `min-width: max-content`, producing horizontal scroll rather than responsive information hierarchy.
- Large modal bodies, print previews, calendars, charts, board panels, budget grids, and admin tables are high-risk below laptop widths.
- Sidebar behavior is complex and duplicated between desktop/mobile section rendering.
- Dense KPI grids and filter bars have inconsistent breakpoints.
- Fixed pixel/minimum widths, custom radii, and long Arabic labels can overflow.
- Mobile forms often retain desktop multi-column assumptions.

## Required test matrix

Use 360/390 mobile, 768 tablet, 1024 laptop, 1440 desktop, and 1920 wide. Test sidebar, every table, modal, chart, filter bar, long Arabic text, zoom 200%, and touch targets. Adopt card/column alternatives for priority tables instead of relying solely on horizontal scroll.
