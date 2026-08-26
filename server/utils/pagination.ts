import type {
  CollectionReference,
  DocumentSnapshot,
  Query,
  QueryDocumentSnapshot
} from 'firebase-admin/firestore';
import type { PaginatedResult } from '../../shared/api-types/pagination';

export async function paginateOrderedQuery<T>(
  orderedQuery: Query,
  collectionRef: CollectionReference,
  options: {
    limit: number;
    startAfter?: string;
    mapDocument: (snapshot: QueryDocumentSnapshot) => T;
  }
): Promise<PaginatedResult<T>> {
  const { limit, startAfter, mapDocument } = options;
  let query = orderedQuery.limit(limit + 1);

  if (startAfter) {
    const cursorSnap: DocumentSnapshot = await collectionRef.doc(startAfter).get();
    if (cursorSnap.exists) {
      query = orderedQuery.startAfter(cursorSnap).limit(limit + 1);
    }
  }

  const snapshot = await query.get();
  const docs = snapshot.docs;
  const hasMore = docs.length > limit;
  const pageDocs = hasMore ? docs.slice(0, limit) : docs;
  const nextStartAfter = hasMore ? pageDocs[pageDocs.length - 1]?.id ?? null : null;

  return {
    items: pageDocs.map(mapDocument),
    page: {
      limit,
      nextStartAfter,
      nextCursor: nextStartAfter,
      hasMore,
      count: pageDocs.length
    }
  };
}

export function sliceArrayPage<T>(items: T[], limit: number, offset = 0): PaginatedResult<T> {
  const slice = items.slice(offset, offset + limit);
  const hasMore = offset + limit < items.length;
  const nextStartAfter = hasMore ? String(offset + limit) : null;
  return {
    items: slice,
    page: {
      limit,
      nextStartAfter,
      nextCursor: nextStartAfter,
      hasMore,
      count: slice.length
    }
  };
}
