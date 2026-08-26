# Project Inventory (A2 discovery)

Read-only inventory captured 2026-08-02. The repository contains approximately 460 files excluding `.git`, `node_modules`, generated `dist`, and tool caches: 227 TypeScript, 124 TSX, 26 Markdown, 20 JSON, 13 MJS, and supporting CSS/assets/Rust/CJS files. Generated output and vendored maps are excluded from architectural conclusions.

| Area / file set | Function | Firebase | Firestore | Storage | Auth | Gemini | IndexedDB | Local storage | REST/Express | WebSocket |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| `src/firebase.ts` | client SDK facade/config | Yes | Yes | Yes | Yes | No | No | Yes | No | No |
| `src/app/**`, `src/components/**`, `src/modules/**` | React screens/components | via facade | Yes | Yes | Yes | indirect | No | Yes | fetch | No |
| `src/context/SyncContext.tsx`, `src/modules/store/**` | synchronization/state | Yes | Yes/listeners | Yes | Yes | No | No | Yes | fetch | No |
| `src/services/OfflineStorage.ts` | offline queue | No | No | No | No | No | Yes | No | No | No |
| `src/services/ocr/**`, `src/modules/ai/**` | OCR/AI UI services | indirect | No | No | Yes | Yes/server API | No | Yes | Yes | No |
| `server.ts`, `server/routes/**` | Express API and route handlers | Admin SDK | Yes | indirect | JWT verification | Yes | No | No | Yes | No |
| `server/middleware/**` | auth, permissions, validation, errors | Admin SDK | No | No | Yes | No | No | No | Express | No |
| `server/services/**`, `server/aiAdmin/**` | domain services, email, AI | Admin SDK | Yes | No | Yes | Yes | No | No | internal | No |
| `scripts/**`, `functions/src/index.ts` | operational/admin jobs and callable function | Admin SDK | Yes | No | Auth claims | some | No | env | HTTP/callable | No |
| `firestore.rules`, `storage.rules`, `firestore.indexes.json` | policy/index configuration | Yes | Yes | Yes | claims | No | No | No | No | No |
| `electron-main.cjs`, `src-tauri/**`, desktop scripts | Electron/Tauri packaging and native shell | indirect | indirect | indirect | browser/JWT | No | platform | platform | REST after migration | No |

Complete file-level evidence is reproducible with `rg --files` and the source-reference matrix in `firebase-dependency-report.md`; file sizes are intentionally not copied from generated artifacts because they are build-dependent.
