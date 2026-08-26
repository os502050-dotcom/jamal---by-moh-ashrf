# Current Architecture

## Frontend

React 18 + TypeScript + Vite. `main.tsx` mounts providers; `App.tsx` and `MainApp.tsx` compose authentication, tenant context, navigation, dashboards, domain modules, offline services, and UI components. Firebase client SDK is the persistence/auth boundary. IndexedDB stores offline uploads/queue; localStorage stores UI, tenant, and recovery state.

## Backend

Express is started by `server.ts`/`server/bootstrap/startServer.ts`. Routes are split by domain, protected by Firebase Admin ID-token verification and permission middleware. Firebase Admin Firestore is the repository/database layer. Nodemailer handles email, Gemini handles OCR/AI, and Vite dev middleware/WebSocket supports development only.

## Flows

```mermaid
flowchart LR
  U[React client] --> A[Firebase Auth]
  U --> C[Client Firestore listeners]
  U --> S[Firebase Storage]
  U -->|Bearer ID token| E[Express API]
  E --> V[verifyIdToken + RBAC]
  V --> F[Firebase Admin Firestore]
  E --> G[Gemini OCR/AI]
  E --> M[Nodemailer SMTP]
  U --> I[IndexedDB/localStorage offline state]
```

Strengths: centralized client facade, tenant-scoped paths, server-side token verification, explicit pending approval, modular routes, audit/logging concepts, offline recovery, and security headers. Weaknesses: Firebase is deeply coupled across UI/server/scripts/rules; client and Admin SDK access coexist; tenant scope relies on path/claims discipline; local storage contains operational state; generated functions/dist duplicate runtime; migration cannot be a simple adapter swap.

Desktop architecture: `electron-main.cjs` packages the Vite app for Electron; `src-tauri/` packages the same UI through Rust/Tauri. Both must consume the future REST/JWT boundary, never database credentials. Authentication uses the same browser flow, with OS keychain-backed refresh storage where available. Electron auto-update uses signed artifacts; Tauri uses signed release bundles and staged channels. Desktop distribution requires separate CI artifacts, code signing, rollback to the prior bundle, and compatibility tests against each API version.
