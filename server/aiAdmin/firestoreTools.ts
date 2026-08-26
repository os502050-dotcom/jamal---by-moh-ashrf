import type { Firestore } from 'firebase-admin/firestore';
import { AI_ADMIN_MAX_QUERY_LIMIT, AI_ADMIN_REPORT_MAX_ROWS } from '../../shared/ai-admin/toolDefinitions';
import type {
  AiAdminExecutionContext,
  AiAdminToolName,
  AidCaseReportRow,
  AidCasesQueryResult,
  AidCasesRawQueryResult,
  BeneficiaryReportRow,
  BudgetMonthLineRow,
  BudgetMonthReportResult,
  DonationAggregateResult,
  DonorSummaryRow,
  TransactionReportRow
} from '../../shared/ai-admin/types';
import {
  extractCommitteeNotes,
  extractRejectionReason
} from '../../shared/ai-admin/aidCaseFields';
import { parseIsoDateOnly } from '../../shared/ai-admin/aidCaseDateRange';
import {
  extractRequestAxes,
  matchesAidAxisFilter,
  matchesArabicContains
} from '../../shared/ai-admin/textUtils';
import {
  isDateInCalendarMonth,
  monthDateRange,
  normalizeToDateOnly,
  pickAidRequestDate,
  resolveOperatingYear
} from '../../shared/ai-admin/dateUtils';
import { serializeFirestoreTimestamp } from '../utils/firestore';
import {
  buildDateRangeScanNote,
  buildFullScanNote,
  fetchAllOrgCollectionDocs,
  fetchOrgCollectionDocsInDateRange
} from './orgCollectionScan';

const INFLOW_TYPES = new Set(['DONATION_INFLOW']);
const OUTFLOW_TYPES = new Set(['AID_PAYOUT', 'PAYROLL_DISBURSEMENT', 'ADMIN_EXPENSE', 'BUDGET_TRANSFER']);
const BUDGET_REPORT_SCAN_LIMIT = 400;
const LATEST_AID_CASES_RAW_LIMIT = 50;

type BeneficiaryLite = {
  name: string;
  code: string | null;
  nationalId: string | null;
  registeredBy: string;
  referredBy: string;
  region: string;
};

const EMPTY_BENEFICIARY_LITE: BeneficiaryLite = {
  name: '',
  code: null,
  nationalId: null,
  registeredBy: '',
  referredBy: '',
  region: ''
};

function toBeneficiaryLite(data: FirebaseFirestore.DocumentData): BeneficiaryLite {
  return {
    name: String(data.fullName || ''),
    code: data.beneficiaryCode ? String(data.beneficiaryCode) : null,
    nationalId: data.nationalId ? String(data.nationalId) : null,
    registeredBy: String(data.registeredBy || ''),
    referredBy: String(data.referredBy || ''),
    region: buildBeneficiaryRegion(data)
  };
}

function buildAidCaseReportRow(
  data: FirebaseFirestore.DocumentData,
  beneficiary: BeneficiaryLite
): AidCaseReportRow {
  const allAxes = extractRequestAxes(data);
  const primaryAxis = allAxes[0] || String(data.aidCategory || '');
  const requestStatus = String(data.status || '');
  const aidItems = Array.isArray(data.aidItems) ? data.aidItems : [];
  const requestedPiasters =
    sumAidItemsPiasters(aidItems, 'requested') || Number(data.requestedAmount || 0);
  const approvedPiasters = sumAidItemsPiasters(aidItems, 'approved');
  const description =
    typeof data.description === 'string' && data.description.trim()
      ? data.description.trim()
      : aidItems
          .map(item =>
            item && typeof item === 'object'
              ? String((item as Record<string, unknown>).caseDescription || '')
              : ''
          )
          .find(Boolean) || null;

  return {
    beneficiaryName: beneficiary.name,
    beneficiaryCode: beneficiary.code,
    nationalId: beneficiary.nationalId,
    region: beneficiary.region,
    aidAxis: primaryAxis,
    allAxes,
    requestStatus,
    registeredBy: beneficiary.registeredBy,
    referredBy: beneficiary.referredBy,
    requestedEgp: piastersToEgp(requestedPiasters),
    approvedEgp: approvedPiasters > 0 ? piastersToEgp(approvedPiasters) : null,
    requestDate: serializeFirestoreTimestamp(data.createdAt),
    caseDescription: description,
    rejectionReason: extractRejectionReason(data, requestStatus),
    committeeNotes: extractCommitteeNotes(data)
  };
}

function clampLimit(value: unknown, fallback = 25, maxCap = AI_ADMIN_MAX_QUERY_LIMIT): number {
  const parsed = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(parsed)) return Math.min(fallback, maxCap);
  return Math.min(maxCap, Math.max(1, Math.floor(parsed)));
}

function resolveQueryLimit(value: unknown, fallback = 25): number {
  const parsed = typeof value === 'number' ? value : Number(value);
  const requested = Number.isFinite(parsed) ? Math.max(1, Math.floor(parsed)) : fallback;
  const maxCap = requested > AI_ADMIN_MAX_QUERY_LIMIT ? AI_ADMIN_REPORT_MAX_ROWS : AI_ADMIN_MAX_QUERY_LIMIT;
  return clampLimit(requested, fallback, maxCap);
}

function piastersToEgp(piasters: number): number {
  return Math.round((piasters / 100) * 100) / 100;
}

function readAidValuePiasters(item: Record<string, unknown>, field: 'requested' | 'approved'): number {
  if (field === 'approved') {
    if (typeof item.approvedValuePiasters === 'number') return item.approvedValuePiasters;
    if (typeof item.approvedValue === 'number') return Math.round(item.approvedValue * 100);
    return 0;
  }
  if (typeof item.requestedValuePiasters === 'number') return item.requestedValuePiasters;
  if (typeof item.requestedValue === 'number') return Math.round(item.requestedValue * 100);
  return 0;
}

function sumAidItemsPiasters(aidItems: unknown[], field: 'requested' | 'approved'): number {
  if (!Array.isArray(aidItems)) return 0;
  return aidItems.reduce<number>((sum, rawItem) => {
    if (!rawItem || typeof rawItem !== 'object') return sum;
    return sum + readAidValuePiasters(rawItem as Record<string, unknown>, field);
  }, 0);
}

function buildBeneficiaryRegion(data: FirebaseFirestore.DocumentData): string {
  const province = String(data.province || '');
  const city = String(data.city || '');
  const neighborhood = String(data.neighborhood || '');
  return [province, city, neighborhood].filter(Boolean).join(' — ') || province || city;
}

function parseIsoDate(value: unknown): Date | null {
  if (typeof value !== 'string' || !value.trim()) return null;
  const date = new Date(`${value.trim()}T00:00:00`);
  return Number.isNaN(date.getTime()) ? null : date;
}

function inDateRange(isoDate: string | null, start: Date | null, end: Date | null): boolean {
  if (!isoDate) return !start && !end;
  const dateOnly = normalizeToDateOnly(isoDate);
  if (!dateOnly) return false;
  const current = new Date(`${dateOnly}T12:00:00`);
  if (Number.isNaN(current.getTime())) return false;
  if (start && current < start) return false;
  if (end) {
    const endOfDay = new Date(end);
    endOfDay.setHours(23, 59, 59, 999);
    if (current > endOfDay) return false;
  }
  return true;
}

function orgCollection(db: Firestore, organizationId: string, name: string) {
  return db.collection('organizations').doc(organizationId).collection(name);
}

async function fetchBeneficiaries(
  db: Firestore,
  ctx: AiAdminExecutionContext,
  args: Record<string, unknown>
): Promise<{
  items: BeneficiaryReportRow[];
  truncated: boolean;
  limit: number;
  totalMatched: number;
  scanNote?: string;
}> {
  const limit = resolveQueryLimit(args.limit);
  const region = typeof args.region === 'string' ? args.region.trim().toLowerCase() : '';
  const status = typeof args.status === 'string' ? args.status.trim() : '';
  const registeredBy = typeof args.registeredBy === 'string' ? args.registeredBy.trim() : '';
  const referredBy = typeof args.referredBy === 'string' ? args.referredBy.trim() : '';

  const beneficiaryScan = await fetchAllOrgCollectionDocs(db, ctx.organizationId, 'beneficiaries');

  let items = beneficiaryScan.docs.map(docSnap => {
    const data = docSnap.data();
    return {
      id: docSnap.id,
      name: String(data.fullName || ''),
      status: data.status ? String(data.status) : null,
      region: buildBeneficiaryRegion(data),
      phone: data.phone ? String(data.phone) : null,
      registrationDate: serializeFirestoreTimestamp(data.createdAt),
      monthlyAidEgp: null,
      registeredBy: data.registeredBy ? String(data.registeredBy) : null,
      referredBy: data.referredBy ? String(data.referredBy) : null
    } satisfies BeneficiaryReportRow;
  });

  if (region) {
    items = items.filter(row => row.region.toLowerCase().includes(region));
  }
  if (status) {
    items = items.filter(row => (row.status || '').includes(status));
  }
  if (registeredBy) {
    items = items.filter(row => matchesArabicContains(row.registeredBy || '', registeredBy));
  }
  if (referredBy) {
    items = items.filter(row => matchesArabicContains(row.referredBy || '', referredBy));
  }

  const totalMatched = items.length;
  const truncated = totalMatched > limit;
  return {
    items: items.slice(0, limit),
    truncated,
    limit,
    totalMatched,
    scanNote: buildFullScanNote({
      beneficiariesScanned: beneficiaryScan.totalFetched,
      beneficiariesCapped: beneficiaryScan.capped
    })
  };
}

async function fetchAidCases(
  db: Firestore,
  ctx: AiAdminExecutionContext,
  args: Record<string, unknown>
): Promise<AidCasesQueryResult> {
  const limit = resolveQueryLimit(args.limit);
  const aidAxis = typeof args.aidAxis === 'string' ? args.aidAxis.trim() : '';
  const registeredBy = typeof args.registeredBy === 'string' ? args.registeredBy.trim() : '';
  const referredBy = typeof args.referredBy === 'string' ? args.referredBy.trim() : '';
  const status = typeof args.status === 'string' ? args.status.trim() : '';
  const startDate = parseIsoDateOnly(args.startDate);
  const endDate = parseIsoDateOnly(args.endDate);

  const [beneficiaryScan, requestScan] = await Promise.all([
    fetchAllOrgCollectionDocs(db, ctx.organizationId, 'beneficiaries'),
    fetchOrgCollectionDocsInDateRange(db, ctx.organizationId, 'aidRequests', {
      ...(startDate ? { startDate } : {}),
      ...(endDate ? { endDate } : {})
    })
  ]);

  const beneficiaries = new Map<string, BeneficiaryLite>();
  const matchingBeneficiaryIds = new Set<string>();

  for (const docSnap of beneficiaryScan.docs) {
    const data = docSnap.data();
    const registeredByName = String(data.registeredBy || '');
    const referredByName = String(data.referredBy || '');
    beneficiaries.set(docSnap.id, toBeneficiaryLite(data));

    const passesRegisteredBy =
      !registeredBy || matchesArabicContains(registeredByName, registeredBy);
    const passesReferredBy = !referredBy || matchesArabicContains(referredByName, referredBy);
    if (passesRegisteredBy && passesReferredBy) {
      matchingBeneficiaryIds.add(docSnap.id);
    }
  }

  const matched: AidCaseReportRow[] = [];

  for (const docSnap of requestScan.docs) {
    const data = docSnap.data();
    const beneficiaryId = String(data.beneficiaryId || '');
    if (!beneficiaryId) continue;

    if ((registeredBy || referredBy) && !matchingBeneficiaryIds.has(beneficiaryId)) continue;

    const beneficiary = beneficiaries.get(beneficiaryId);
    if (!beneficiary) continue;

    const allAxes = extractRequestAxes(data);
    if (aidAxis && !matchesAidAxisFilter(allAxes, aidAxis)) continue;

    const requestStatus = String(data.status || '');
    if (status && !requestStatus.includes(status)) continue;

    matched.push(buildAidCaseReportRow(data, beneficiary));
  }

  matched.sort((a, b) => (b.requestDate || '').localeCompare(a.requestDate || ''));

  const totalMatched = matched.length;
  const truncated = totalMatched > limit;

  return {
    items: matched.slice(0, limit),
    totalMatched,
    truncated,
    limit,
    filters: {
      aidAxis: aidAxis || null,
      registeredBy: registeredBy || null,
      referredBy: referredBy || null,
      status: status || null,
      startDate,
      endDate
    },
    scanNote: requestScan.usedDateFilter
      ? `${buildDateRangeScanNote({
          startDate,
          endDate,
          requestsScanned: requestScan.totalFetched,
          capped: requestScan.capped
        })} ${buildFullScanNote({
          beneficiariesScanned: beneficiaryScan.totalFetched,
          beneficiariesCapped: beneficiaryScan.capped
        })}`
      : buildFullScanNote({
          beneficiariesScanned: beneficiaryScan.totalFetched,
          aidRequestsScanned: requestScan.totalFetched,
          beneficiariesCapped: beneficiaryScan.capped,
          aidRequestsCapped: requestScan.capped
        })
  };
}

async function fetchLatestAidCasesRaw(
  db: Firestore,
  ctx: AiAdminExecutionContext
): Promise<AidCasesRawQueryResult> {
  let requestDocs: FirebaseFirestore.QueryDocumentSnapshot[] = [];

  try {
    const snapshot = await orgCollection(db, ctx.organizationId, 'aidRequests')
      .orderBy('createdAt', 'desc')
      .limit(LATEST_AID_CASES_RAW_LIMIT)
      .get();
    requestDocs = snapshot.docs;
  } catch {
    const fallback = await orgCollection(db, ctx.organizationId, 'aidRequests')
      .limit(LATEST_AID_CASES_RAW_LIMIT * 4)
      .get();
    requestDocs = fallback.docs
      .sort((a, b) =>
        serializeFirestoreTimestamp(b.data().createdAt).localeCompare(
          serializeFirestoreTimestamp(a.data().createdAt)
        )
      )
      .slice(0, LATEST_AID_CASES_RAW_LIMIT);
  }

  const beneficiaryIds = [
    ...new Set(
      requestDocs.map(doc => String(doc.data().beneficiaryId || '')).filter(Boolean)
    )
  ];

  const beneficiaries = new Map<string, BeneficiaryLite>();
  if (beneficiaryIds.length) {
    const refs = beneficiaryIds.map(id =>
      orgCollection(db, ctx.organizationId, 'beneficiaries').doc(id)
    );
    for (let index = 0; index < refs.length; index += 100) {
      const chunk = refs.slice(index, index + 100);
      const snaps = await db.getAll(...chunk);
      for (const snap of snaps) {
        if (snap.exists) {
          beneficiaries.set(snap.id, toBeneficiaryLite(snap.data()));
        }
      }
    }
  }

  const items = requestDocs.map(docSnap => {
    const data = docSnap.data();
    const beneficiaryId = String(data.beneficiaryId || '');
    const beneficiary = beneficiaries.get(beneficiaryId) || EMPTY_BENEFICIARY_LITE;
    return buildAidCaseReportRow(data, beneficiary);
  });

  return {
    items,
    count: items.length,
    limit: LATEST_AID_CASES_RAW_LIMIT,
    scanNote: `تم جلب آخر ${items.length} طلب مساعدة (استكشاف إداري — بدون فلاتر).`
  };
}

async function loadBudgetDocsForYear(
  db: Firestore,
  organizationId: string,
  year: number
): Promise<FirebaseFirestore.QueryDocumentSnapshot[]> {
  try {
    const snapshot = await orgCollection(db, organizationId, 'budgets')
      .where('year', '==', year)
      .limit(BUDGET_REPORT_SCAN_LIMIT)
      .get();
    return snapshot.docs;
  } catch {
    const snapshot = await orgCollection(db, organizationId, 'budgets')
      .limit(BUDGET_REPORT_SCAN_LIMIT)
      .get();
    return snapshot.docs.filter(doc => resolveOperatingYear(doc.data(), year) === year);
  }
}

function monthRange(year: number, month: number): { start: Date; end: Date } {
  const start = new Date(year, month - 1, 1);
  const end = new Date(year, month, 0, 23, 59, 59, 999);
  return { start, end };
}

async function fetchBudgetMonthReport(
  db: Firestore,
  ctx: AiAdminExecutionContext,
  args: Record<string, unknown>
): Promise<BudgetMonthReportResult> {
  const now = new Date();
  const yearRaw = typeof args.year === 'number' ? args.year : Number(args.year);
  const monthRaw = typeof args.month === 'number' ? args.month : Number(args.month);
  const year = Number.isFinite(yearRaw) ? Math.floor(yearRaw) : now.getFullYear();
  const month = Number.isFinite(monthRaw)
    ? Math.min(12, Math.max(1, Math.floor(monthRaw)))
    : now.getMonth() + 1;
  const limit = clampLimit(args.limit, 30);
  const { start, end } = monthRange(year, month);
  const { start: monthStart, end: monthEnd } = monthDateRange(year, month);
  const periodLabel = `${year}-${String(month).padStart(2, '0')}`;

  const [budgetDocs, estimateSnap, costCenterSnap, journalSnap, requestScan, beneficiaryScan] =
    await Promise.all([
      loadBudgetDocsForYear(db, ctx.organizationId, year),
      orgCollection(db, ctx.organizationId, 'budgetEstimates').limit(BUDGET_REPORT_SCAN_LIMIT).get(),
      orgCollection(db, ctx.organizationId, 'cost_centers').limit(100).get(),
      orgCollection(db, ctx.organizationId, 'journal_transactions')
        .orderBy('createdAt', 'desc')
        .limit(BUDGET_REPORT_SCAN_LIMIT)
        .get(),
      fetchAllOrgCollectionDocs(db, ctx.organizationId, 'aidRequests'),
      fetchAllOrgCollectionDocs(db, ctx.organizationId, 'beneficiaries')
    ]);

  const beneficiaryNames = new Map<string, string>();
  for (const docSnap of beneficiaryScan.docs) {
    beneficiaryNames.set(docSnap.id, String(docSnap.data().fullName || ''));
  }

  const syncedRequestIds = new Set<string>();
  for (const docSnap of budgetDocs) {
    const requestId = docSnap.data().requestId;
    if (requestId) syncedRequestIds.add(String(requestId));
  }

  let collectionsPiasters = 0;
  let expensesPiasters = 0;
  let paymentsPiasters = 0;
  let reservedPiasters = 0;
  const lineItems: BudgetMonthLineRow[] = [];
  let budgetsInYearOutsideMonth = 0;

  for (const docSnap of budgetDocs) {
    const data = docSnap.data();
    const entryDate = normalizeToDateOnly(data.date) || normalizeToDateOnly(data.createdAt);
    const inMonth = isDateInCalendarMonth(entryDate, year, month);

    if (!inMonth) {
      if (resolveOperatingYear(data, year) === year) budgetsInYearOutsideMonth += 1;
      continue;
    }

    const category = String(data.category || '');
    const amountPiasters = Number(
      data.amountPiasters || Math.round(Number(data.amount || 0) * 100)
    );
    if (data.isReserved === true) reservedPiasters += amountPiasters;

    if (category === 'Collection') collectionsPiasters += amountPiasters;
    else if (category === 'Expense') expensesPiasters += amountPiasters;
    else if (category === 'Payment') paymentsPiasters += amountPiasters;

    lineItems.push({
      category,
      type: String(data.type || ''),
      description: String(data.description || ''),
      amountEgp: piastersToEgp(amountPiasters),
      date: entryDate || null,
      programAxis: data.programAxis ? String(data.programAxis) : null
    });
  }

  lineItems.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  const truncated = lineItems.length > limit;

  let estimateCollectionsPiasters = 0;
  let estimateExpensesPiasters = 0;
  let estimateCount = 0;

  for (const docSnap of estimateSnap.docs) {
    const data = docSnap.data();
    if (Number(data.fiscalYear) !== year) continue;
    estimateCount += 1;
    const itemType = String(data.itemType || '');
    const amountPiasters = Number.isFinite(Number(data.amountPiasters))
      ? Number(data.amountPiasters)
      : Math.round(Number(data.amount || 0) * 100);
    if (itemType === 'Collection') estimateCollectionsPiasters += amountPiasters;
    else estimateExpensesPiasters += amountPiasters;
  }

  const costCenters = costCenterSnap.docs.map(docSnap => {
    const data = docSnap.data();
    return {
      nameAr: String(data.nameAr || data.name || docSnap.id),
      limitEgp: piastersToEgp(Number(data.totalBudgetLimitPiasters || 0)),
      allocatedEgp: piastersToEgp(Number(data.allocatedPiasters || 0)),
      consumedEgp: piastersToEgp(Number(data.consumedPiasters || 0))
    };
  });

  let inflowPiasters = 0;
  let outflowPiasters = 0;
  let inflowCount = 0;
  let outflowCount = 0;

  for (const docSnap of journalSnap.docs) {
    const data = docSnap.data();
    const createdAt = serializeFirestoreTimestamp(data.createdAt);
    if (!inDateRange(createdAt, start, end)) continue;
    const transactionType = String(data.transactionType || '');
    const amountPiasters = Number(data.debitTotalPiasters || data.creditTotalPiasters || 0);
    if (INFLOW_TYPES.has(transactionType)) {
      inflowPiasters += amountPiasters;
      inflowCount += 1;
    } else {
      outflowPiasters += amountPiasters;
      outflowCount += 1;
    }
  }

  let aidDisbursementPiasters = 0;
  let paidAidInMonth = 0;
  const aidItems: BudgetMonthReportResult['aidDisbursements']['items'] = [];

  for (const docSnap of requestScan.docs) {
    const data = docSnap.data();
    if (String(data.status || '') !== 'Paid') continue;
    if (syncedRequestIds.has(docSnap.id)) continue;

    const paymentDate = pickAidRequestDate(data);
    if (!paymentDate || paymentDate < monthStart || paymentDate > monthEnd) continue;

    const aidItemsRaw = Array.isArray(data.aidItems) ? data.aidItems : [];
    const amountPiasters =
      sumAidItemsPiasters(aidItemsRaw, 'approved') || Number(data.requestedAmount || 0);
    if (amountPiasters <= 0) continue;

    paidAidInMonth += 1;
    aidDisbursementPiasters += amountPiasters;
    const axes = extractRequestAxes(data);
    aidItems.push({
      beneficiaryName: beneficiaryNames.get(String(data.beneficiaryId || '')) || 'مستفيد',
      aidAxis: axes[0] || String(data.aidCategory || ''),
      amountEgp: piastersToEgp(amountPiasters),
      paymentDate,
      status: 'Paid'
    });
  }

  aidItems.sort((a, b) => (b.paymentDate || '').localeCompare(a.paymentDate || ''));

  const totalCollectionsPiasters = collectionsPiasters;
  const totalExpensesPiasters = expensesPiasters + aidDisbursementPiasters;
  const totalPaymentsPiasters = paymentsPiasters;
  const totalOutflowsPiasters = totalExpensesPiasters + totalPaymentsPiasters;

  const scanTruncated =
    budgetDocs.length >= BUDGET_REPORT_SCAN_LIMIT ||
    journalSnap.size >= BUDGET_REPORT_SCAN_LIMIT ||
    requestScan.capped ||
    beneficiaryScan.capped;

  const notes: string[] = [];
  if (scanTruncated) {
    notes.push(
      `تم فحص الميزانية/الحركات حتى ${BUDGET_REPORT_SCAN_LIMIT} سجل، أو بلغ حد الفحص الكامل للمستفيدين/الطلبات.`
    );
  } else {
    notes.push(
      buildFullScanNote({
        beneficiariesScanned: beneficiaryScan.totalFetched,
        aidRequestsScanned: requestScan.totalFetched,
        beneficiariesCapped: beneficiaryScan.capped,
        aidRequestsCapped: requestScan.capped
      }) || ''
    );
  }
  if (budgetsInYearOutsideMonth > 0 && lineItems.length === 0) {
    notes.push(
      `يوجد ${budgetsInYearOutsideMonth} بند ميزانية في عام ${year} بتواريخ خارج ${periodLabel}.`
    );
  }
  if (
    lineItems.length === 0 &&
    paidAidInMonth === 0 &&
    inflowCount === 0 &&
    outflowCount === 0 &&
    estimateCount === 0
  ) {
    notes.push('لا توجد حركات مسجلة لهذا الشهر في المؤسسة النشطة — تحقق من سنة التشغيل والبرنامج المختار.');
  }

  return {
    periodLabel,
    year,
    month,
    budgetEntries: {
      collectionsEgp: piastersToEgp(collectionsPiasters),
      expensesEgp: piastersToEgp(expensesPiasters),
      paymentsEgp: piastersToEgp(paymentsPiasters),
      reservedEgp: piastersToEgp(reservedPiasters),
      lineCount: lineItems.length,
      items: lineItems.slice(0, limit)
    },
    estimates: {
      collectionsEgp: piastersToEgp(estimateCollectionsPiasters),
      expensesEgp: piastersToEgp(estimateExpensesPiasters),
      lineCount: estimateCount
    },
    costCenters,
    journal: {
      totalIncomingEgp: piastersToEgp(inflowPiasters),
      totalOutgoingEgp: piastersToEgp(outflowPiasters),
      netEgp: piastersToEgp(inflowPiasters - outflowPiasters),
      inflowCount,
      outflowCount
    },
    aidDisbursements: {
      totalEgp: piastersToEgp(aidDisbursementPiasters),
      requestCount: paidAidInMonth,
      items: aidItems.slice(0, limit)
    },
    combinedTotals: {
      totalCollectionsEgp: piastersToEgp(totalCollectionsPiasters),
      totalExpensesEgp: piastersToEgp(totalExpensesPiasters),
      totalPaymentsEgp: piastersToEgp(totalPaymentsPiasters),
      totalOutflowsEgp: piastersToEgp(totalOutflowsPiasters),
      netBudgetMovementEgp: piastersToEgp(totalCollectionsPiasters - totalOutflowsPiasters)
    },
    diagnostics: {
      budgetsScanned: budgetDocs.length,
      budgetsInMonth: lineItems.length,
      aidRequestsScanned: requestScan.totalFetched,
      paidAidInMonth,
      estimatesInYear: estimateCount,
      journalEntriesInMonth: inflowCount + outflowCount
    },
    truncated,
    scanNote: notes.filter(Boolean).length ? notes.filter(Boolean).join(' ') : undefined
  };
}

function mapTransactionRow(
  id: string,
  data: FirebaseFirestore.DocumentData
): TransactionReportRow {
  const transactionType = String(data.transactionType || '');
  const type: 'in' | 'out' = INFLOW_TYPES.has(transactionType) ? 'in' : 'out';
  const amountPiasters = Number(data.debitTotalPiasters || data.creditTotalPiasters || 0);
  return {
    id,
    date: serializeFirestoreTimestamp(data.createdAt),
    type,
    category: transactionType,
    amountEgp: piastersToEgp(amountPiasters),
    description: String(data.descriptionAr || '')
  };
}

async function fetchTransactions(
  db: Firestore,
  ctx: AiAdminExecutionContext,
  args: Record<string, unknown>
): Promise<{ items: TransactionReportRow[]; truncated: boolean; limit: number }> {
  const limit = resolveQueryLimit(args.limit);
  const flowType = args.type === 'in' || args.type === 'out' ? args.type : undefined;
  const category = typeof args.category === 'string' ? args.category.trim().toUpperCase() : '';
  const startDate = parseIsoDate(args.startDate);
  const endDate = parseIsoDate(args.endDate);

  const snapshot = await orgCollection(db, ctx.organizationId, 'journal_transactions')
    .orderBy('createdAt', 'desc')
    .limit(AI_ADMIN_MAX_QUERY_LIMIT)
    .get();

  let items = snapshot.docs.map(docSnap => mapTransactionRow(docSnap.id, docSnap.data()));

  if (flowType === 'in') {
    items = items.filter(row => row.type === 'in');
  } else if (flowType === 'out') {
    items = items.filter(row => row.type === 'out');
  }
  if (category) {
    items = items.filter(row => row.category.toUpperCase().includes(category));
  }
  items = items.filter(row => inDateRange(row.date, startDate, endDate));

  const truncated = items.length > limit;
  return { items: items.slice(0, limit), truncated, limit };
}

async function aggregateDonationInflows(
  db: Firestore,
  ctx: AiAdminExecutionContext,
  args: Record<string, unknown>
): Promise<DonationAggregateResult> {
  const now = new Date();
  const yearRaw = typeof args.year === 'number' ? args.year : Number(args.year);
  const monthRaw = typeof args.month === 'number' ? args.month : Number(args.month);
  const year = Number.isFinite(yearRaw) ? Math.floor(yearRaw) : now.getFullYear();
  const month = Number.isFinite(monthRaw)
    ? Math.min(12, Math.max(1, Math.floor(monthRaw)))
    : now.getMonth() + 1;
  const start = new Date(year, month - 1, 1);
  const end = new Date(year, month, 0, 23, 59, 59, 999);

  const snapshot = await orgCollection(db, ctx.organizationId, 'journal_transactions')
    .orderBy('createdAt', 'desc')
    .limit(AI_ADMIN_MAX_QUERY_LIMIT)
    .get();

  let totalPiasters = 0;
  let count = 0;
  for (const docSnap of snapshot.docs) {
    const data = docSnap.data();
    if (String(data.transactionType || '') !== 'DONATION_INFLOW') continue;
    const createdAt = serializeFirestoreTimestamp(data.createdAt);
    if (!inDateRange(createdAt, start, end)) continue;
    totalPiasters += Number(data.debitTotalPiasters || data.creditTotalPiasters || 0);
    count += 1;
  }

  return {
    periodLabel: `${year}-${String(month).padStart(2, '0')}`,
    totalIncomingEgp: piastersToEgp(totalPiasters),
    transactionCount: count,
    currency: 'EGP'
  };
}

function extractDonorName(description: string): string {
  const trimmed = description.trim();
  if (!trimmed) return 'متبرع غير محدد';
  const fromMatch = trimmed.match(/(?:من|donor|المتبرع)\s*[:\-]?\s*(.+)$/i);
  return (fromMatch?.[1] || trimmed).slice(0, 120);
}

async function fetchDonorSummary(
  db: Firestore,
  ctx: AiAdminExecutionContext,
  args: Record<string, unknown>
): Promise<{ items: DonorSummaryRow[]; truncated: boolean; limit: number }> {
  const limit = clampLimit(args.limit, 20);
  const startDate = parseIsoDate(args.startDate);
  const endDate = parseIsoDate(args.endDate);

  const snapshot = await orgCollection(db, ctx.organizationId, 'journal_transactions')
    .orderBy('createdAt', 'desc')
    .limit(AI_ADMIN_MAX_QUERY_LIMIT)
    .get();

  const donors = new Map<
    string,
    { donorName: string; totalPiasters: number; donationCount: number; lastDonationDate: string | null }
  >();

  for (const docSnap of snapshot.docs) {
    const data = docSnap.data();
    if (String(data.transactionType || '') !== 'DONATION_INFLOW') continue;
    const createdAt = serializeFirestoreTimestamp(data.createdAt);
    if (!inDateRange(createdAt, startDate, endDate)) continue;

    const description = String(data.descriptionAr || '');
    const donorName = extractDonorName(description);
    const amountPiasters = Number(data.debitTotalPiasters || data.creditTotalPiasters || 0);
    const existing = donors.get(donorName) || {
      donorName,
      totalPiasters: 0,
      donationCount: 0,
      lastDonationDate: null
    };
    existing.totalPiasters += amountPiasters;
    existing.donationCount += 1;
    if (!existing.lastDonationDate || (createdAt && createdAt > existing.lastDonationDate)) {
      existing.lastDonationDate = createdAt;
    }
    donors.set(donorName, existing);
  }

  const sorted = [...donors.values()]
    .map(row => ({
      donorName: row.donorName,
      totalDonationsEgp: piastersToEgp(row.totalPiasters),
      donationCount: row.donationCount,
      lastDonationDate: row.lastDonationDate
    }))
    .sort((a, b) => b.totalDonationsEgp - a.totalDonationsEgp);
  const truncated = sorted.length > limit;
  return { items: sorted.slice(0, limit), truncated, limit };
}

export async function executeAiAdminTool(
  db: Firestore,
  ctx: AiAdminExecutionContext,
  toolName: AiAdminToolName,
  args: Record<string, unknown>
): Promise<unknown> {
  switch (toolName) {
    case 'fetch_beneficiaries':
      return fetchBeneficiaries(db, ctx, args);
    case 'fetch_aid_cases':
      return fetchAidCases(db, ctx, args);
    case 'fetch_latest_aid_cases_raw':
      return fetchLatestAidCasesRaw(db, ctx);
    case 'fetch_budget_month_report':
      return fetchBudgetMonthReport(db, ctx, args);
    case 'fetch_transactions':
      return fetchTransactions(db, ctx, args);
    case 'aggregate_donation_inflows':
      return aggregateDonationInflows(db, ctx, args);
    case 'fetch_donor_summary':
      return fetchDonorSummary(db, ctx, args);
    default:
      throw new Error(`Unsupported AI admin tool: ${toolName}`);
  }
}
