# Frontend Analysis

Keep: React screens, domain components, design system, routing concepts, tenant UX, validation schemas, accessibility, and most presentation logic. Rewrite: `src/firebase.ts` facade, auth hooks, Firestore queries/listeners, Storage upload helpers, offline sync adapters, and direct Firebase imports. Introduce typed REST client, JWT refresh handling, WebSocket/SSE subscription client, object-storage signed URL client, and server-driven pagination/filtering. Preserve localStorage only for non-sensitive preferences; move session/refresh tokens to secure HttpOnly cookies.
