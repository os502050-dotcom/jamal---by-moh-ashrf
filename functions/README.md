# Firebase Callable — `aiAdminQuery`

This package bundles the shared AI admin orchestrator into a Firebase Callable Function.

## Primary runtime (local / Express)

The main app already exposes the same logic at:

`POST /api/ai-admin-query`

Use this endpoint during development (`npm run dev`).

## Build callable for Firebase

```bash
cd functions
npm install
npm run build
firebase deploy --only functions:aiAdminQuery
```

Required secrets / env:

- `GEMINI_API_KEY`
- `GEMINI_ADMIN_MODEL` (optional, default `gemini-2.5-flash`)

## Security

- Requires Firebase Authentication (`request.auth`)
- Enforces admin/report/finance permissions via custom claims
- Gemini never queries Firestore directly — only predefined tools in `shared/ai-admin/toolDefinitions.ts`
