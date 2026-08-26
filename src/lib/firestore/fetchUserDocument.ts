import {
  doc,
  enableNetwork,
  getDoc,
  getDocFromCache,
  getDocFromServer,
  type DocumentSnapshot,
  type Firestore
} from 'firebase/firestore';
import {
  arabicMessageForFirestoreAuthError,
  classifyFirestoreAuthError,
  type FirestoreAuthErrorKind,
} from '../auth/firestoreAuthErrors';
import { toast } from 'sonner';

const DEFAULT_TIMEOUT_MS = 30000;

export const FETCH_USER_DOCUMENT_FAILURE_MESSAGE =
  'تعذر تحميل بيانات المستخدم من الخادم — سيتم المتابعة بالبيانات المتاحة.';
export const FETCH_USER_DOCUMENT_FAILURE_DESCRIPTION =
  'تحقق من اتصال الإنترنت. تم استخدام الذاكرة المحلية أو صلاحيات الجلسة إن وُجدت.';

export type FetchUserDocumentResult = {
  snapshot: DocumentSnapshot | null;
  source: 'server' | 'cache' | 'none';
  offlineWarning?: boolean;
  fetchFailed?: boolean;
  errorKind?: FirestoreAuthErrorKind;
};

function isOfflineFirestoreError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return (
    /offline/i.test(message) ||
    /client is offline/i.test(message) ||
    message === 'TIMEOUT'
  );
}

/** Best-effort network restore before reads (no-op when already online). */
export async function ensureFirestoreNetwork(db: Firestore): Promise<void> {
  try {
    await enableNetwork(db);
  } catch {
    // Ignore — Firestore may already be online or network unavailable.
  }
}

async function readUserDocFromCache(
  userRef: ReturnType<typeof doc>
): Promise<DocumentSnapshot | null> {
  try {
    return await getDocFromCache(userRef);
  } catch {
    return null;
  }
}

function warnFetchFailure(errorKind?: FirestoreAuthErrorKind): void {
  if (import.meta.env.PROD) return;
  const kind = errorKind ?? 'unknown';
  toast.warning(FETCH_USER_DOCUMENT_FAILURE_MESSAGE, {
    description: arabicMessageForFirestoreAuthError(kind, 'profile-read'),
    duration: 8000,
  });
}

/**
 * Fetch users/{uid} with cache-first reads, timeout, network restore, and graceful failure.
 */
export async function fetchUserDocument(
  db: Firestore,
  uid: string,
  options?: { timeoutMs?: number; preferServer?: boolean }
): Promise<FetchUserDocumentResult> {
  const timeoutMs = options?.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const userRef = doc(db, 'users', uid);

  const [cachedSnapshot] = await Promise.all([
    readUserDocFromCache(userRef),
    ensureFirestoreNetwork(db),
  ]);

  if (options?.preferServer) {
    try {
      const serverSnapshot = await Promise.race([
        getDocFromServer(userRef),
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error('TIMEOUT')), timeoutMs)
        ),
      ]);
      return { snapshot: serverSnapshot, source: 'server' };
    } catch {
      // Fall through to cache/network read below.
    }
  }

  try {
    const snapshot = await Promise.race([
      getDoc(userRef),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('TIMEOUT')), timeoutMs)
      ),
    ]);
    return { snapshot, source: 'server' };
  } catch (error) {
    const errorKind = classifyFirestoreAuthError(error);

    if (!isOfflineFirestoreError(error)) {
      if (cachedSnapshot?.exists()) {
        return {
          snapshot: cachedSnapshot,
          source: 'cache',
          offlineWarning: true,
        };
      }

      try {
        const cached = await getDocFromCache(userRef);
        if (cached.exists()) {
          return {
            snapshot: cached,
            source: 'cache',
            offlineWarning: true,
          };
        }
      } catch {
        // No cache entry — fall through to graceful failure.
      }

      warnFetchFailure(errorKind);
      return {
        snapshot: null,
        source: 'none',
        fetchFailed: true,
        offlineWarning: true,
        errorKind,
      };
    }

    if (cachedSnapshot?.exists()) {
      return {
        snapshot: cachedSnapshot,
        source: 'cache',
        offlineWarning: true,
      };
    }

    try {
      const cached = await getDocFromCache(userRef);
      if (cached.exists()) {
        return {
          snapshot: cached,
          source: 'cache',
          offlineWarning: true,
        };
      }
    } catch {
      // No cache entry — fall through to graceful failure.
    }

    warnFetchFailure(errorKind);
    return {
      snapshot: null,
      source: 'none',
      fetchFailed: true,
      offlineWarning: true,
      errorKind,
    };
  }
}
