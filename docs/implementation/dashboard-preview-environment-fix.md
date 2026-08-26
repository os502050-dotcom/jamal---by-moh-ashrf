# Dashboard Preview Environment — Root Cause Fix & Live Verification

## 1. Why the previous fix was insufficient

The previous result is reclassified as:

`DASHBOARD PREVIEW ENVIRONMENT: REQUIRED CORRECTIONS`

It corrected individual CSP symptoms but retained the ambiguous development architecture: `npm run dev` still launched `tsx watch server.ts`, Express owned port 3000, and Vite ran as middleware with a manually forwarded WebSocket. The earlier visual check also used an ephemeral server bound to the execution window rather than a documented command a developer could run. Consequently, manually started processes could still serve raw or stale HTML, compete for port 3000, lose the HMR upgrade, or stop and cause icon/API connection failures.

## 2. Exact root causes

1. **Wrong development owner:** Express, not standalone Vite, served port 3000 under the old `dev` script.
2. **Fragile React transform path:** React Refresh depended on Express correctly passing source HTML through Vite middleware. Raw/stale HTML bypassed the guaranteed Vite HTML transformation and led to the missing preamble error.
3. **Competing HMR configuration:** `clientPort: 3000` and manual `upgrade` forwarding duplicated responsibility for the socket. If the Express wrapper stopped or another process owned 3000, the client still attempted `ws://localhost:3000` and failed.
4. **CSP mismatch:** Helmet's response header was applied before Vite. The plugin's development-only inline React Refresh preamble conflicted with `script-src 'self'`.
5. **Inline HTML handler:** the Google Fonts preload used an inline `onload` handler, conflicting with `script-src-attr 'none'`.
6. **Inline PWA registration:** `injectRegister: 'inline'` generated inline Service Worker code in production HTML.
7. **Unstable manual preview process:** no single command owned both a deterministic preview API and Vite, so closing one process produced `ERR_CONNECTION_REFUSED`, including `/icon-192.png`.

## 3. Which process serves each port

### Normal development

- `127.0.0.1:3000`: standalone Vite, started by `npm run dev` or `npm run dev:frontend`.
- `127.0.0.1:4000`: real Server V2, started separately by `npm run dev:server-v2`.
- `/api/v2`: proxied by Vite from 3000 to 4000.
- HMR WebSocket: served directly by Vite on the same host and port as the page.

### Dashboard visual preview

- `127.0.0.1:3000`: standalone Vite.
- `127.0.0.1:4000`: preview-only API fixture derived from Dashboard tests.
- Both are supervised by the single command `npm run dashboard:preview`.

`predashboard:preview` checks and releases ports 3000, 4000, and the legacy HMR port before startup. Vite uses `strictPort`, so an unresolved conflict fails visibly instead of silently selecting another port.

## 4. Vite / Express separation

- `dev` no longer starts `server.ts`.
- Vite serves and transforms `index.html` directly.
- Express no longer embeds Vite middleware or forwards WebSocket upgrades.
- `server.ts` serves only the built `dist` application and remains the production wrapper.
- Server V2 runs independently on port 4000 and is reached through the Vite proxy.

This removes all competition for frontend port 3000.

## 5. React preamble fix

Because standalone Vite owns the HTML response, `@vitejs/plugin-react` always runs `transformIndexHtml` and injects the React Refresh preamble before the page is served. Live HTTP verification confirmed the transformed response contains `@react-refresh`, and live Chromium reported no `@vitejs/plugin-react can't detect preamble` error.

## 6. CSP fix

- Standalone Vite development responses are no longer passed through production Helmet CSP.
- Production Express keeps a strict header with no `unsafe-inline`:
  - `script-src 'self'`
  - `script-src-attr 'none'`
  - `style-src 'self' https:`
  - `style-src-attr 'none'`
- PWA registration is emitted as external `registerSW.js` through `injectRegister: 'script-defer'`.

No meta CSP exists in `index.html`, so there is no header/meta conflict.

## 7. Inline handler removal

The Google Fonts link is now a regular external stylesheet. Static scans found no inline event handlers in HTML. Production `dist/index.html` contains neither `onload=` nor the old inline PWA registration script.

## 8. HMR / WebSocket fix

The Vite HMR configuration no longer hardcodes `host`, `protocol`, or `clientPort`; only the overlay preference remains. Vite derives the WebSocket endpoint from the page's real origin and owns the upgrade itself.

The required 60-second Chromium/CDP run confirmed:

- Vite WebSocket handshake opened successfully.
- The socket remained open through the stability window.
- The page reloaded successfully after 60 seconds.
- No `WebSocket failed to connect` or `closed without opened` message appeared.

## 9. Manifest and icon fix

- `public/icon-192.png` exists.
- `public/icon-512.png` exists.
- The generated manifest references the public icon paths.
- Live `GET /icon-192.png` returned HTTP 200 with `image/png`.
- `<meta name="mobile-web-app-capable" content="yes">` was added while retaining the Apple compatibility tag.
- The ineffective font preload/inline handler was replaced by a normal stylesheet link.

## 10. Exact run commands

### One-command Dashboard preview

```text
npm run dashboard:preview
```

- Frontend: `http://127.0.0.1:3000/#/dashboard`
- Preview API: `http://127.0.0.1:4000/api/v2`
- No database or credentials are required; the command uses deterministic preview-only test fixtures.

### Normal development with real Server V2

Terminal 1:

```text
npm run dev:server-v2
```

Terminal 2:

```text
npm run dev
```

- Frontend: `http://127.0.0.1:3000`
- Server V2: `http://127.0.0.1:4000`
- Optional proxy override: `VITE_SERVER_V2_PROXY_TARGET`.

### Port conflict diagnosis

```text
netstat -ano | findstr ":3000"
netstat -ano | findstr ":4000"
```

`predev` and `predashboard:preview` run `scripts/kill-dev-ports.mjs`. If Windows denies stopping an old elevated process, close its terminal or stop that exact PID from an elevated terminal, then rerun the command.

## 11. Live browser verification

`npm run dashboard:preview:verify` starts Edge/Chromium Headless through CDP, loads the real Vite page, observes Console/Network/WebSocket events, waits 60 seconds, reloads without cache, checks the React root, and captures responsive PNG files.

Final live result:

- Dashboard rendered: **true**.
- Blank screen: **false**.
- React root children after reload: **1**.
- Stability: **60 seconds passed**.
- Reload: **passed**.

## 12. Console result

- CSP blocking errors: **0**.
- React preamble errors: **0**.
- Inline script errors: **0**.
- Inline event handler errors: **0**.
- Uncaught runtime exceptions: **0**.

## 13. Network and WebSocket result

- Frontend `/`: HTTP 200.
- `/api/v2/auth/me` through Vite proxy: HTTP 200.
- `/icon-192.png`: HTTP 200 / `image/png`.
- HMR WebSocket: opened and remained connected.
- `ERR_CONNECTION_REFUSED`: **0** in the successful 60-second run.

An earlier verification attempt intentionally remains documented: the launching shell had a 180-second execution timeout and terminated the preview process during the stability window, causing two refused document requests. The final run used a stable 600-second host window and passed; this distinguished process-lifetime failure from application failure.

## 14. Screenshots generated

Created with Edge/Chromium Headless, not the Browser pane:

- `docs/ui-previews/dashboard-v2/01-dashboard-v2-desktop.png` — 1425 × 6324.
- `docs/ui-previews/dashboard-v2/02-dashboard-v2-tablet.png` — 753 × 9331.
- `docs/ui-previews/dashboard-v2/03-dashboard-v2-mobile.png` — 390 × 11056.
- `docs/ui-previews/dashboard-v2/preview-index.md`.

## 15. Verification matrix

| Check | Result |
| --- | --- |
| `npm run typecheck` | PASSED |
| `npm run lint` | PASSED |
| `npm run test:frontend -- --reporter=dot` | PASSED — 19 files / 110 tests |
| Dashboard focused coverage (included above) | PASSED |
| `npm run build` | PASSED |
| Vite transformed HTML / React preamble | PASSED |
| Static inline handler scan | PASSED |
| Production inline PWA scan | PASSED |
| Vite dev live check | PASSED |
| Chromium Console check | PASSED |
| Network / icon / API proxy check | PASSED |
| 60-second WebSocket stability check | PASSED |
| Reload after stability window | PASSED |

Build still reports the existing non-blocking warnings about `NODE_ENV` in the environment file and large chunks.

## 16. Files changed

- `package.json`
- `vite.config.ts`
- `index.html`
- `server.ts`
- `scripts/kill-dev-ports.mjs`
- `scripts/dashboard-preview.mjs`
- `scripts/dashboard-preview-api.mjs`
- `scripts/dashboard-preview-live-check.mjs`
- `docs/ui-previews/dashboard-v2/*`
- `docs/implementation/dashboard-preview-environment-fix.md`

Dashboard components, Dashboard styling, and Dashboard business logic were not modified.

## 17. Final decision

`DASHBOARD PREVIEW ENVIRONMENT: COMPLETED`
