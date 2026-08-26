# Dashboard V2 Live Preview Index

## Generation method

Generated from the live command `npm run dashboard:preview` using Edge/Chromium Headless through the Chrome DevTools Protocol. The browser loaded `http://127.0.0.1:3000/#/dashboard`, used the preview-only Server V2 fixture through Vite's `/api/v2` proxy, remained connected for 60 seconds, reloaded successfully, and then captured PNG files with `Page.captureScreenshot`.

No Browser pane, DOM mutation, static HTML renderer, or application code mock was used. The preview API exists only in `scripts/dashboard-preview-api.mjs` and is activated only by `dashboard:preview`.

| File | Viewport | PNG dimensions | Description |
| --- | --- | --- | --- |
| `01-dashboard-v2-desktop.png` | 1440 × 1000 | 1425 × 6324 | Full Dashboard V2 desktop page with Application Shell, KPIs, financial summary, operational sections, charts, alerts, activity, and quick actions. |
| `02-dashboard-v2-tablet.png` | 768 × 1024 | 753 × 9331 | Full responsive tablet rendering. |
| `03-dashboard-v2-mobile.png` | 390 × 844 | 390 × 11056 | Full responsive mobile rendering. |

## Live verification result

- Dashboard rendered: PASSED.
- Blank screen: NO.
- React root children after reload: 1.
- Stability window: 60 seconds.
- Vite HMR WebSocket: opened and remained connected.
- CSP or React preamble errors: 0.
- Runtime exceptions: 0.
- `ERR_CONNECTION_REFUSED`: 0.
- `/icon-192.png`: HTTP 200, `image/png`.
