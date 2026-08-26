import type { Firestore, Query } from 'firebase-admin/firestore';
import { Timestamp } from 'firebase-admin/firestore';
import { isCreatedAtWithinRange, parseIsoDateOnly } from '../../shared/ai-admin/aidCaseDateRange';

/** Page size for Firestore pagination. */
export const ORG_COLLECTION_PAGE_SIZE = 500;

/** Safety cap per collection — prevents runaway reads on misconfigured tenants. */
export const ORG_COLLECTION_MAX_DOCS = 15_000;

export interface OrgCollectionScanResult {
  docs: FirebaseFirestore.QueryDocumentSnapshot[];
  totalFetched: number;
  /** True when more documents may exist beyond ORG_COLLECTION_MAX_DOCS. */
  capped: boolean;
}

function orgCollection(db: Firestore, organizationId: string, name: string) {
  return db.collection('organizations').doc(organizationId).collection(name);
}

/**
 * Fetch all documents in an org subcollection using cursor pagination.
 * Falls back to a single bounded read if orderBy index is unavailable.
 */
export async function fetchAllOrgCollectionDocs(
  db: Firestore,
  organizationId: string,
  collectionName: string,
  options?: { orderByField?: string; maxDocs?: number }
): Promise<OrgCollectionScanResult> {
  const maxDocs = options?.maxDocs ?? ORG_COLLECTION_MAX_DOCS;
  const orderByField = options?.orderByField ?? 'createdAt';
  const docs: FirebaseFirestore.QueryDocumentSnapshot[] = [];

  const paginate = async (field: string): Promise<boolean> => {
    let lastDoc: FirebaseFirestore.QueryDocumentSnapshot | undefined;
    let capped = false;

    while (docs.length < maxDocs) {
      const batchSize = Math.min(ORG_COLLECTION_PAGE_SIZE, maxDocs - docs.length);
      let query = orgCollection(db, organizationId, collectionName)
        .orderBy(field, 'desc')
        .limit(batchSize);
      if (lastDoc) {
        query = query.startAfter(lastDoc);
      }

      const snapshot = await query.get();
      if (snapshot.empty) break;

      docs.push(...snapshot.docs);
      if (snapshot.size < batchSize) break;

      lastDoc = snapshot.docs[snapshot.docs.length - 1];
      if (docs.length >= maxDocs) {
        capped = true;
        break;
      }
    }

    return capped;
  };

  try {
    const capped = await paginate(orderByField);
    return { docs, totalFetched: docs.length, capped };
  } catch {
    docs.length = 0;
    const snapshot = await orgCollection(db, organizationId, collectionName).limit(maxDocs).get();
    docs.push(...snapshot.docs);
    return {
      docs,
      totalFetched: docs.length,
      capped: snapshot.size >= maxDocs
    };
  }
}

export function buildFullScanNote(params: {
  beneficiariesScanned: number;
  aidRequestsScanned?: number;
  beneficiariesCapped: boolean;
  aidRequestsCapped?: boolean;
}): string | undefined {
  const parts: string[] = [];
  parts.push(`تم فحص ${params.beneficiariesScanned} مستفيد`);
  if (typeof params.aidRequestsScanned === 'number') {
    parts.push(`${params.aidRequestsScanned} طلب مساعدة`);
  }

  const capped =
    params.beneficiariesCapped || (params.aidRequestsCapped ?? false);
  if (capped) {
    return `${parts.join(' و ')} (بلغ الحد الأقصى ${ORG_COLLECTION_MAX_DOCS.toLocaleString('ar-EG-u-nu-latn')} سجل لكل مجموعة — قد توجد سجلات إضافية).`;
  }

  return `${parts.join(' و ')} — فحص كامل لقاعدة البيانات ضمن المؤسسة النشطة.`;
}

export interface OrgCollectionDateRangeOptions {
  startDate?: string;
  endDate?: string;
  maxDocs?: number;
  orderByField?: string;
}

/**
 * Fetch org subcollection documents within an optional createdAt ISO date range.
 * Uses Firestore range filters when possible; falls back to in-memory filtering.
 */
export async function fetchOrgCollectionDocsInDateRange(
  db: Firestore,
  organizationId: string,
  collectionName: string,
  range: OrgCollectionDateRangeOptions
): Promise<OrgCollectionScanResult & { usedDateFilter: boolean }> {
  const startDate = range.startDate ? parseIsoDateOnly(range.startDate) : null;
  const endDate = range.endDate ? parseIsoDateOnly(range.endDate) : null;

  if (!startDate && !endDate) {
    const all = await fetchAllOrgCollectionDocs(db, organizationId, collectionName, {
      orderByField: range.orderByField,
      maxDocs: range.maxDocs
    });
    return { ...all, usedDateFilter: false };
  }

  const maxDocs = range.maxDocs ?? ORG_COLLECTION_MAX_DOCS;
  const orderByField = range.orderByField ?? 'createdAt';
  const startBound = startDate ? Timestamp.fromDate(new Date(`${startDate}T00:00:00`)) : null;
  const endBound = endDate ? Timestamp.fromDate(new Date(`${endDate}T23:59:59.999`)) : null;
  const docs: FirebaseFirestore.QueryDocumentSnapshot[] = [];

  const paginateFiltered = async (): Promise<boolean> => {
    let lastDoc: FirebaseFirestore.QueryDocumentSnapshot | undefined;
    let capped = false;

    while (docs.length < maxDocs) {
      const batchSize = Math.min(ORG_COLLECTION_PAGE_SIZE, maxDocs - docs.length);
      let query: Query = orgCollection(db, organizationId, collectionName);

      if (startBound) query = query.where('createdAt', '>=', startBound);
      if (endBound) query = query.where('createdAt', '<=', endBound);
      query = query.orderBy(orderByField, 'desc').limit(batchSize);
      if (lastDoc) query = query.startAfter(lastDoc);

      const snapshot = await query.get();
      if (snapshot.empty) break;

      docs.push(...snapshot.docs);
      if (snapshot.size < batchSize) break;

      lastDoc = snapshot.docs[snapshot.docs.length - 1];
      if (docs.length >= maxDocs) {
        capped = true;
        break;
      }
    }

    return capped;
  };

  try {
    const capped = await paginateFiltered();
    return { docs, totalFetched: docs.length, capped, usedDateFilter: true };
  } catch {
    const all = await fetchAllOrgCollectionDocs(db, organizationId, collectionName, {
      orderByField,
      maxDocs
    });
    const filtered = all.docs.filter(doc =>
      isCreatedAtWithinRange(doc.data().createdAt, startDate, endDate)
    );
    return {
      docs: filtered,
      totalFetched: filtered.length,
      capped: all.capped || filtered.length >= maxDocs,
      usedDateFilter: true
    };
  }
}

export function buildDateRangeScanNote(params: {
  startDate: string | null;
  endDate: string | null;
  requestsScanned: number;
  capped: boolean;
}): string {
  const rangeLabel =
    params.startDate && params.endDate
      ? `من ${params.startDate} إلى ${params.endDate}`
      : params.startDate
        ? `من ${params.startDate}`
        : params.endDate
          ? `حتى ${params.endDate}`
          : '';

  const cappedSuffix = params.capped
    ? ` (بلغ الحد الأقصى ${ORG_COLLECTION_MAX_DOCS.toLocaleString('ar-EG-u-nu-latn')} سجل).`
    : '.';

  return `تم فحص ${params.requestsScanned} طلب مساعدة ${rangeLabel}${cappedSuffix}`;
}
