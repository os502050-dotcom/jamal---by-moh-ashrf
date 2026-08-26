import { onSnapshot, type FirestoreError, type Query, type DocumentReference } from 'firebase/firestore';

/**
 * onSnapshot with recovery.
 *
 * A Firestore listener is terminated permanently by its first error — the SDK
 * does not re-establish it. The application was relying on listeners that had
 * already died: an "already-exists: Target ID already exists" failure on the
 * watch stream silently stopped the affected screens from ever seeing server
 * changes again, which is why a program created in one browser never appeared
 * in another until the page was reloaded.
 *
 * This re-subscribes on error with a capped backoff, so a stream that breaks
 * repairs itself instead of leaving the screen frozen on stale data.
 */
export type ResilientSnapshotOptions = {
  /** Identifies the stream in logs. */
  readonly label: string;
  /** Delay before the first retry; doubles up to maxDelayMs. */
  readonly baseDelayMs?: number;
  readonly maxDelayMs?: number;
  /** Called on every error, before a retry is scheduled. */
  readonly onError?: (error: FirestoreError, attempt: number) => void;
};

type Source<T> = Query<T> | DocumentReference<T>;

export function subscribeWithRecovery<T>(
  source: Source<T>,
  onNext: (snapshot: any) => void,
  options: ResilientSnapshotOptions
): () => void {
  const baseDelay = options.baseDelayMs ?? 1500;
  const maxDelay = options.maxDelayMs ?? 30_000;

  let disposed = false;
  let attempt = 0;
  let unsubscribe: (() => void) | null = null;
  let retryTimer: ReturnType<typeof setTimeout> | null = null;

  const attach = () => {
    if (disposed) return;
    unsubscribe = onSnapshot(
      source as any,
      (snapshot: any) => {
        // A delivered snapshot means the stream is healthy again.
        attempt = 0;
        onNext(snapshot);
      },
      (error: FirestoreError) => {
        options.onError?.(error, attempt + 1);
        if (!import.meta.env.PROD) {
          console.error(`[${options.label}] snapshot stream failed, reattaching`, error);
        }
        // The failed listener is already dead; drop the handle before retrying
        // so the retry never stacks a second live listener on the same query.
        try { unsubscribe?.(); } catch { /* already torn down by the SDK */ }
        unsubscribe = null;
        if (disposed) return;

        const delay = Math.min(baseDelay * 2 ** attempt, maxDelay);
        attempt += 1;
        retryTimer = setTimeout(attach, delay);
      }
    );
  };

  attach();

  return () => {
    disposed = true;
    if (retryTimer) clearTimeout(retryTimer);
    try { unsubscribe?.(); } catch { /* nothing to release */ }
    unsubscribe = null;
  };
}
