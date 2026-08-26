import { useCallback, useEffect, useRef, useState } from 'react';
import {
  db,
  collection,
  query,
  orderBy,
  limit,
  startAfter,
  getDocs,
  type QueryDocumentSnapshot,
  type DocumentData
} from '../../firebase';
import { Beneficiary } from '../../types';
import { offlineStorage } from '../../services/OfflineStorage';

const PAGE_SIZE = 50;

/**
 * Paginated, cursor-based browsing of the beneficiaries collection —
 * replaces reading the full collection from the global store for the
 * default list view. Filters isSecret client-side (not via a Firestore
 * `where`) so legacy documents missing the field aren't silently dropped
 * from the normal (non-secret) view; the trade-off is that "secret cases"
 * pages can come back sparse since secret records are rare within any
 * given page — acceptable for this smaller, permission-gated view.
 */
export function usePaginatedBeneficiaries(activeOrgId: string | null | undefined, isSecretMode: boolean) {
  const [items, setItems] = useState<Beneficiary[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const cursorRef = useRef<QueryDocumentSnapshot<DocumentData> | null>(null);
  const seenIdsRef = useRef<Set<string>>(new Set());
  const requestSeqRef = useRef(0);

  const loadPage = useCallback(
    async (isFirstPage: boolean) => {
      if (!activeOrgId) return;
      const seq = ++requestSeqRef.current;
      if (isFirstPage) setLoading(true);
      else setLoadingMore(true);
      setError(null);
      try {
        const baseCollection = collection(db, 'organizations', activeOrgId, 'beneficiaries');
        const constraints = isFirstPage || !cursorRef.current
          ? [orderBy('fullName'), limit(PAGE_SIZE)]
          : [orderBy('fullName'), startAfter(cursorRef.current), limit(PAGE_SIZE)];
        const snap = await getDocs(query(baseCollection, ...constraints));
        if (seq !== requestSeqRef.current) return; // a newer request superseded this one

        const rawDocs = snap.docs.map(d => ({ id: d.id, ...d.data() } as Beneficiary));
        cursorRef.current = snap.docs.length > 0 ? snap.docs[snap.docs.length - 1] : cursorRef.current;
        setHasMore(snap.docs.length === PAGE_SIZE);

        const visible = rawDocs.filter(b => Boolean(b.isSecret) === isSecretMode);
        setItems(prev => {
          const merged = isFirstPage ? [] : [...prev];
          for (const b of visible) {
            if (!seenIdsRef.current.has(b.id)) {
              seenIdsRef.current.add(b.id);
              merged.push(b);
            }
          }
          return merged;
        });

        if (rawDocs.length > 0) offlineStorage.saveBeneficiariesBatch(rawDocs);
      } catch (err) {
        if (seq === requestSeqRef.current) {
          setError(err instanceof Error ? err.message : 'فشل تحميل قائمة المستفيدين.');
        }
      } finally {
        if (seq === requestSeqRef.current) {
          setLoading(false);
          setLoadingMore(false);
        }
      }
    },
    [activeOrgId, isSecretMode]
  );

  useEffect(() => {
    cursorRef.current = null;
    seenIdsRef.current = new Set();
    setItems([]);
    setHasMore(true);
    if (activeOrgId) loadPage(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeOrgId, isSecretMode]);

  const loadMore = useCallback(() => {
    if (!loading && !loadingMore && hasMore) loadPage(false);
  }, [loading, loadingMore, hasMore, loadPage]);

  return { items, loading, loadingMore, hasMore, error, loadMore };
}

/**
 * On-demand full (or bounded) org-scoped fetch — used for actions that
 * genuinely need more than the current page: switching to a grouped view
 * (area/axis/referrer), batch printing, CSV export, and the free-text
 * search fallback (Firestore can't do substring search). Pass `maxCount`
 * for the bounded search fallback; omit it for a true full fetch.
 */
export async function fetchBeneficiariesBounded(
  activeOrgId: string,
  isSecretMode: boolean,
  maxCount?: number
): Promise<Beneficiary[]> {
  const baseCollection = collection(db, 'organizations', activeOrgId, 'beneficiaries');
  const constraints = maxCount ? [orderBy('fullName'), limit(maxCount)] : [orderBy('fullName')];
  const snap = await getDocs(query(baseCollection, ...constraints));
  const all = snap.docs.map(d => ({ id: d.id, ...d.data() } as Beneficiary));
  if (all.length > 0) offlineStorage.saveBeneficiariesBatch(all);
  return all.filter(b => Boolean(b.isSecret) === isSecretMode);
}
