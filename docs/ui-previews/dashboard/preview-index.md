# Dashboard UI Preview Index

## Generation context

- Source: the successful production build in `dist/`.
- Page: `/#/dashboard` rendered inside the real Application Shell.
- Browser: Codex in-app browser using its Playwright-compatible automation API.
- Data: deterministic Dashboard/Auth fixtures derived from the existing frontend tests and served only by an ephemeral local preview server. No application source, component, styling, or logic was changed.
- Session: a fully permitted Server V2 test session for previews 01–11; a beneficiaries-only session for preview 12.
- Direction: RTL, Arabic locale.
- Format: real browser screenshots, stored as PNG.

The full-page output width is the requested viewport width minus the browser scrollbar. Section captures use the browser's 1008 × 1000 rendered capture surface after applying the 1440 × 1000 desktop viewport override.

## Preview files

| File | Description | Requested viewport / capture | PNG dimensions | Generation method |
| --- | --- | --- | --- | --- |
| `01-dashboard-desktop.png` | Full privileged Dashboard on desktop. | 1440 × 1000, full page | 1424 × 5618 | Full-page browser screenshot after successful session restore and Dashboard API loading. |
| `02-dashboard-laptop.png` | Full privileged Dashboard at laptop width. | 1280 × 900, full page | 1264 × 6094 | Viewport override followed by a full-page browser screenshot. |
| `03-dashboard-tablet.png` | Responsive tablet layout. | 768 × 1024, full page | 752 × 8133 | Tablet viewport override followed by a full-page browser screenshot. |
| `04-dashboard-mobile.png` | Responsive mobile layout. | 390 × 844, full page | 374 × 10224 | Mobile viewport override followed by a full-page browser screenshot. |
| `05-dashboard-rtl.png` | Full Arabic RTL Dashboard showing shell and logical layout direction. | 1440 × 1000, full page | 1424 × 5618 | Desktop full-page screenshot with the document and Dashboard rendered in RTL. |
| `06-dashboard-executive-section.png` | Executive KPI summary and the start of financial indicators. | 1440 × 1000, viewport | 1008 × 1000 | Browser scrolled to the executive summary heading, then captured the current viewport. |
| `07-dashboard-financial-section.png` | Financial cards, exact monetary totals, and spending rate. | 1440 × 1000, viewport | 1008 × 1000 | Browser scrolled to the financial section, then captured the current viewport. |
| `08-dashboard-operational-section.png` | Operational indicators and adjacent permitted summaries. | 1440 × 1000, viewport | 1008 × 1000 | Browser scrolled to the operational heading, then captured the current viewport. |
| `09-dashboard-charts.png` | Server V2 chart and trend visualization area with legends, bars, and accessible table. | 1440 × 1000, viewport | 1008 × 1000 | Browser scrolled to the charts section, then captured the current viewport. |
| `10-dashboard-activity.png` | Alerts and recent activity area near the bottom of the Dashboard. | 1440 × 1000, viewport | 1008 × 1000 | Browser scrolled to the recent activity section, then captured the current viewport. |
| `11-dashboard-notifications.png` | Notification summary with unread and critical counts. | 1440 × 1000, viewport | 1008 × 1000 | Browser scrolled to the notification summary, then captured the current viewport. |
| `12-dashboard-restricted-permissions.png` | Permission-aware state for a user with only `view_dashboard` and `view_beneficiaries`; financial, aid-request, governance, and notification sections are absent. | 1440 × 1000, full page | 1424 × 1377 | Full-page browser screenshot using a restricted Server V2 test session; DOM verification confirmed permitted content was present and disallowed sections were absent. |

## Verification notes

- Production build: `npm run build` — PASSED.
- Dashboard route loaded as authenticated, not as Login/Unauthorized.
- Arabic user and organization names rendered correctly.
- Fully permitted state rendered all Dashboard sections and seven chart types.
- Restricted state rendered beneficiaries data and hid financial and aid-request sections, confirming permission-aware composition.
- Files were validated as actual PNG images after capture.
