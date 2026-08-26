import { onCall, HttpsError } from 'firebase-functions/v2/https';
import { initializeApp, getApps } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';
import { mergeEffectivePermissions } from '../../shared/rbac';
import { canUseAiAdminAssistant } from '../../shared/ai-admin/accessPolicy';
import { runAiAdminQuery } from '../../server/aiAdmin/orchestrator';

if (!getApps().length) {
  initializeApp();
}

const auth = getAuth();
const db = getFirestore();

// The Express route (/api/ai-admin-query) is rate-limited to 8 req/min per
// server/middleware/rateLimit.ts, but this Callable Function is a second,
// independent entry point to the same (expensive — each tool call can scan
// up to 15,000 docs) AI assistant, reachable directly via the Firebase
// client SDK with no rate limiting of its own. Mirror the same cap here
// using a Firestore-backed counter (no shared in-memory state exists across
// function instances, unlike the Express process).
const AI_ADMIN_CALLABLE_RATE_LIMIT_MAX = 8;
const AI_ADMIN_CALLABLE_RATE_LIMIT_WINDOW_MS = 60_000;

async function enforceAiAdminRateLimit(uid: string): Promise<void> {
  const rateLimitRef = db.collection('ai_admin_rate_limits').doc(uid);
  const now = Date.now();
  await db.runTransaction(async tx => {
    const snap = await tx.get(rateLimitRef);
    const data = snap.exists ? (snap.data() as { windowStart?: number; count?: number }) : undefined;
    const windowExpired =
      !data || !Number.isFinite(data.windowStart) || now - Number(data.windowStart) >= AI_ADMIN_CALLABLE_RATE_LIMIT_WINDOW_MS;

    if (windowExpired) {
      tx.set(rateLimitRef, { windowStart: now, count: 1 });
      return;
    }
    if (Number(data.count) >= AI_ADMIN_CALLABLE_RATE_LIMIT_MAX) {
      throw new HttpsError('resource-exhausted', 'طلبات كثيرة جدًا للمساعد الإداري — يرجى الانتظار لحظة والمحاولة مرة أخرى.');
    }
    tx.update(rateLimitRef, { count: FieldValue.increment(1) });
  });
}

interface AiAdminCallableRequest {
  message?: string;
  messages?: Array<{ role: 'user' | 'assistant'; content: string }>;
  organizationId?: string;
  history?: Array<{ role: 'user' | 'assistant'; content: string }>;
}

export const aiAdminQuery = onCall({ region: 'europe-west1' }, async request => {
  if (!request.auth?.uid) {
    throw new HttpsError('unauthenticated', 'Authentication is required.');
  }

  const userRecord = await auth.getUser(request.auth.uid);
  const claims = userRecord.customClaims || {};
  const role = String(claims.role || claims.roleId || '');
  const organizationId = String(claims.organizationId || '');
  const isSuperAdmin = claims.isSuperAdmin === true;
  const tokenPermissions = Array.isArray(claims.permissions)
    ? claims.permissions.filter((value): value is string => typeof value === 'string')
    : [];
  const permissions = mergeEffectivePermissions(role, tokenPermissions);

  if (!canUseAiAdminAssistant(permissions, isSuperAdmin)) {
    throw new HttpsError('permission-denied', 'Missing administrative AI permissions.');
  }

  await enforceAiAdminRateLimit(request.auth.uid);

  const payload = (request.data || {}) as AiAdminCallableRequest;
  const hasMessages = Boolean(payload.messages?.length);
  const message = String(payload.message || '').trim();
  if (!hasMessages && message.length < 2) {
    throw new HttpsError('invalid-argument', 'message or messages is required.');
  }

  const requestedOrgId = String(payload.organizationId || organizationId);
  if (!requestedOrgId) {
    throw new HttpsError('failed-precondition', 'organizationId claim is missing.');
  }
  if (!isSuperAdmin && requestedOrgId !== organizationId) {
    throw new HttpsError('permission-denied', 'Cross-organization access is forbidden.');
  }

  try {
    return await runAiAdminQuery({
      message: hasMessages ? undefined : message,
      messages: payload.messages,
      history: payload.history,
      organizationFullNameAr: process.env.ORGANIZATION_FULL_NAME_AR,
      ctx: {
        organizationId: requestedOrgId,
        userId: request.auth.uid,
        userRole: role
      }
    });
  } catch (error: unknown) {
    const messageText = error instanceof Error ? error.message : 'AI admin query failed.';
    throw new HttpsError('internal', messageText);
  }
});
