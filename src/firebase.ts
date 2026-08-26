import { getApp, getApps, initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  getAuth,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut
} from 'firebase/auth';
import {
  addDoc,
  and,
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  enableNetwork,
  getDoc,
  getDocs,
  getFirestore,
  initializeFirestore,
  increment,
  limit,
  onSnapshot,
  or,
  orderBy,
  persistentLocalCache,
  persistentMultipleTabManager,
  query,
  serverTimestamp,
  setDoc,
  startAfter,
  updateDoc,
  where,
  writeBatch
} from 'firebase/firestore';
import { getDownloadURL, getStorage, ref, uploadBytes } from 'firebase/storage';
import { toast } from 'sonner';

const REQUIRED_FIREBASE_ENV_VARS = [
  'VITE_FIREBASE_API_KEY',
  'VITE_FIREBASE_AUTH_DOMAIN',
  'VITE_FIREBASE_PROJECT_ID',
  'VITE_FIREBASE_STORAGE_BUCKET',
  'VITE_FIREBASE_MESSAGING_SENDER_ID',
  'VITE_FIREBASE_APP_ID',
  'VITE_FIREBASE_DATABASE_ID'
] as const;

export type FirebaseClientConfig = {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
  databaseId: string;
};

function readRequiredEnvVar(name: (typeof REQUIRED_FIREBASE_ENV_VARS)[number]): string {
  const value = import.meta.env[name];
  if (typeof value !== 'string' || !value.trim()) {
    throw new Error(`خطأ في الإعدادات: المتغير ${name} غير موجود في ملف الـ .env`);
  }
  return value.trim();
}

/** يرفض التشغيل فوراً إذا نقص أي متغير Firebase مطلوب في بيئة Vite. */
export function assertFirebaseConfig(): FirebaseClientConfig {
  for (const envVar of REQUIRED_FIREBASE_ENV_VARS) {
    const value = import.meta.env[envVar];
    if (typeof value !== 'string' || !value.trim()) {
      throw new Error(`خطأ في الإعدادات: المتغير ${envVar} غير موجود في ملف الـ .env`);
    }
  }

  return {
    apiKey: readRequiredEnvVar('VITE_FIREBASE_API_KEY'),
    authDomain: readRequiredEnvVar('VITE_FIREBASE_AUTH_DOMAIN'),
    projectId: readRequiredEnvVar('VITE_FIREBASE_PROJECT_ID'),
    storageBucket: readRequiredEnvVar('VITE_FIREBASE_STORAGE_BUCKET'),
    messagingSenderId: readRequiredEnvVar('VITE_FIREBASE_MESSAGING_SENDER_ID'),
    appId: readRequiredEnvVar('VITE_FIREBASE_APP_ID'),
    databaseId: readRequiredEnvVar('VITE_FIREBASE_DATABASE_ID')
  };
}

const { databaseId, ...firebaseConfig } = assertFirebaseConfig();
const app = getApps().length ? getApp() : initializeApp(firebaseConfig);

export const auth = getAuth(app);

function initFirestoreDb() {
  try {
    return initializeFirestore(
      app,
      {
        localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
      },
      databaseId
    );
  } catch {
    return getFirestore(app, databaseId);
  }
}

export const db = initFirestoreDb();
export const storage = getStorage(app);
export const googleProvider = new GoogleAuthProvider();

/** Restore Firestore network after offline periods (safe no-op when already online). */
export async function ensureFirestoreNetwork(): Promise<void> {
  try {
    await enableNetwork(db);
  } catch {
    // Firestore may already be online.
  }
}

export const STORAGE_UPLOAD_ERROR_MESSAGE = 'تعذر رفع المرفق إلى التخزين السحابي.';
export const STORAGE_OPTIONAL_WARNING_MESSAGE = 'تم حفظ البيانات، لكن تعذر رفع بعض المرفقات. أعد المحاولة من قائمة المزامنة.';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write'
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId: string | undefined;
    email: string | null | undefined;
    emailVerified: boolean | undefined;
    isAnonymous: boolean | undefined;
    tenantId: string | null | undefined;
    providerInfo: Array<{
      providerId: string;
      displayName: string | null;
      email: string | null;
      photoUrl: string | null;
    }>;
  };
}

let lastPermissionDeniedToastAt = 0;

export function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null): void {
  const message = error instanceof Error ? error.message : String(error);
  const code = typeof error === 'object' && error !== null && 'code' in error
    ? String((error as { code?: string }).code || '')
    : '';
  const isPermissionDenied =
    code === 'permission-denied' ||
    /permission-denied|insufficient permissions/i.test(message);

  if (isPermissionDenied) {
    const now = Date.now();
    if (import.meta.env.PROD && now - lastPermissionDeniedToastAt > 30_000) {
      lastPermissionDeniedToastAt = now;
      toast.warning('تعذر تحميل بعض البيانات — صلاحيات Firestore', {
        description:
          'البيانات قد لا تكون محذوفة. تحقق من حالة حسابك (Approved)، organizationId، ونشر firestore.rules.',
        duration: 12_000,
      });
    }
    if (import.meta.env.PROD) {
      return;
    }
  }

  const currentUser = auth.currentUser;
  console.error('Firestore operation failed', {
    error: error instanceof Error ? error.message : String(error),
    operationType,
    path,
    authInfo: {
      userId: currentUser?.uid,
      email: currentUser?.email,
      emailVerified: currentUser?.emailVerified,
      isAnonymous: currentUser?.isAnonymous,
      tenantId: currentUser?.tenantId,
      providerInfo: currentUser?.providerData || []
    }
  });
}

function activeOrganizationId(): string {
  const organizationId = localStorage.getItem('active_org_id')?.trim();
  if (!organizationId) throw new Error('لا توجد مؤسسة نشطة لتسجيل العملية.');
  return organizationId;
}

export async function logActivity(
  userId: string,
  action: string,
  details: string,
  oldValue?: unknown,
  newValue?: unknown
): Promise<void> {
  const organizationId = activeOrganizationId();
  await addDoc(collection(db, 'organizations', organizationId, 'activityLogs'), {
    organizationId,
    userId,
    action,
    details,
    oldValue: oldValue ?? null,
    newValue: newValue ?? null,
    timestamp: serverTimestamp()
  });
}

export async function sendNotification(payload: Record<string, unknown>): Promise<void> {
  const organizationId = String(payload.organizationId || activeOrganizationId());
  await addDoc(collection(db, 'organizations', organizationId, 'notifications'), {
    ...payload,
    organizationId,
    readBy: Array.isArray(payload.readBy) ? payload.readBy : [],
    createdAt: new Date().toISOString(),
  });
}

import { fetchBackendJson, fetchBackendVoid } from './lib/api/backendApi';

async function authenticatedApiRequest(
  path: string,
  init: RequestInit,
  options?: { forceRefresh?: boolean }
): Promise<void> {
  await fetchBackendVoid(path, init, options);
}

export async function refreshAuthClaimsIfCurrentUser(uid: string): Promise<void> {
  if (auth.currentUser?.uid === uid) {
    await auth.currentUser.getIdToken(true);
  }
}

export type UpdateUserAuthorizationResult = {
  success: true;
  /** True when a sensitive permission (manage_finance, approve_finance, manage_budget,
   * manage_payroll) in this update was NOT applied and is waiting for a second
   * manage_users holder's approval instead — see authorization_change_requests. */
  pendingApproval?: boolean;
  requestId?: string;
  pendingSensitivePermissions?: string[];
};

export async function updateUserAuthorization(uid: string, payload: {
  role: string;
  permissions: string[];
  organizationId: string;
  status: 'Pending' | 'Approved' | 'Rejected';
  name?: string;
  username?: string;
  email?: string;
}): Promise<UpdateUserAuthorizationResult> {
  const result = await fetchBackendJson<UpdateUserAuthorizationResult>(
    `/api/admin/users/${encodeURIComponent(uid)}/authorization`,
    {
      method: 'PATCH',
      body: JSON.stringify(payload)
    },
    { forceRefresh: true }
  );
  await refreshAuthClaimsIfCurrentUser(uid);
  return result;
}

export async function deleteUserAccount(uid: string): Promise<void> {
  await authenticatedApiRequest(`/api/admin/users/${encodeURIComponent(uid)}`, { method: 'DELETE' });
}

export type ApproveAuthorizationRequestResult = {
  success: true;
  targetUid: string;
  grantedPermissions: string[];
};

/** Approves a pending sensitive-permission grant. Must be called by a manage_users
 * holder who is neither the original requester nor the target user. */
export async function approveAuthorizationRequest(requestId: string): Promise<ApproveAuthorizationRequestResult> {
  const result = await fetchBackendJson<ApproveAuthorizationRequestResult>(
    `/api/admin/authorization-requests/${encodeURIComponent(requestId)}/approve`,
    { method: 'POST' },
    { forceRefresh: true }
  );
  await refreshAuthClaimsIfCurrentUser(result.targetUid);
  return result;
}

export async function rejectAuthorizationRequest(requestId: string): Promise<void> {
  await fetchBackendVoid(
    `/api/admin/authorization-requests/${encodeURIComponent(requestId)}/reject`,
    { method: 'POST' },
    { forceRefresh: true }
  );
}

export {
  addDoc,
  and,
  arrayUnion,
  collection,
  createUserWithEmailAndPassword,
  deleteDoc,
  doc,
  enableNetwork,
  getDoc,
  getDocs,
  getDownloadURL,
  increment,
  limit,
  onAuthStateChanged,
  onSnapshot,
  or,
  orderBy,
  query,
  ref,
  sendPasswordResetEmail,
  serverTimestamp,
  setDoc,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  startAfter,
  updateDoc,
  uploadBytes,
  where,
  writeBatch
};

export type {
  DocumentData,
  DocumentReference,
  Firestore,
  Query,
  QueryConstraint,
  QueryDocumentSnapshot,
  Unsubscribe
} from 'firebase/firestore';
export type { StorageReference, UploadMetadata } from 'firebase/storage';
