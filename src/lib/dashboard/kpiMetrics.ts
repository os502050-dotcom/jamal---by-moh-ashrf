import { AidRequest, AidStatus, Beneficiary, BudgetEntry, User, PERMISSIONS } from '../../types';
import { getRequestTotal, getRequestRequestedTotal, getSafeISODate } from '../utils';
import { readAmountPiasters } from '../finance/money';
import { hasPermission } from '../rbac/uiPermissions';
import { scopeRecord, ScopedQueryOptions } from '../operatingYear';
import { buildTenantScope } from './tenantScope';
import { resolveRequestOperatingDate } from '../tenantScope';
import { isRequestLinkedBudgetEntry } from '../../modules/budgets/budgetHelpers';

const TERMINAL_STATUSES = new Set<AidStatus>([AidStatus.Paid, AidStatus.Rejected]);

/** طلب ما زال في مسار المعالجة ولم يُصرف أو يُرفض نهائياً */
export function isOpenPipelineRequest(request: AidRequest): boolean {
  return !TERMINAL_STATUSES.has(request.status);
}

/** طلب مُفحص ومُدقق بالكامل ولم يُصرف بعد — للتوافق مع التقارير القديمة */
export function isAuditedNotDisbursed(request: AidRequest): boolean {
  return (
    request.status === AidStatus.Approved &&
    Boolean(request.inspectionApproval) &&
    Boolean(request.financeApproval)
  );
}

/** المبلغ المستحق/المحجوز للطلب — معتمد إن وُجد وإلا المطلوب */
export function getRequestOutstandingAmount(request: AidRequest): number {
  const approved = getRequestTotal(request);
  if (approved > 0) return approved;
  const requested = getRequestRequestedTotal(request);
  return requested > 0 ? requested : approved;
}

export function filterVisibleRequests(
  requests: AidRequest[],
  beneficiaries: Beneficiary[],
  user: User
): AidRequest[] {
  return requests.filter(request => {
    const beneficiary = beneficiaries.find(b => b.id === request.beneficiaryId);
    if (!beneficiary) return false;
    if (beneficiary.isSecret) return hasPermission(user, PERMISSIONS.VIEW_SECRET_CASES);
    return true;
  });
}

export interface DashboardKpiOptions {
  selectedYear?: number;
  organizationId?: string | null;
  calendarYear?: number;
}

export interface DashboardKpiResult {
  paidBeneficiariesCount: number;
  pendingAuditedCount: number;
  approvedReservedTotal: number;
  totalDisbursed: number;
  totalBudget: number;
  totalRequests: number;
  budgetProgress: number;
  auditedNotDisbursedRequests: AidRequest[];
  openPipelineRequests: AidRequest[];
}

export interface BudgetTotalsResult {
  collection: number;
  manualExpense: number;
  aidDisbursement: number;
  expense: number;
  payment: number;
  reserved: number;
  balance: number;
  totalOutflow: number;
}

function buildScope(options: DashboardKpiOptions): ScopedQueryOptions {
  const calendarYear = options.calendarYear ?? new Date().getFullYear();
  return buildTenantScope(options.organizationId, options.selectedYear ?? calendarYear, calendarYear);
}

function scopeRequests(requests: AidRequest[], scope: ScopedQueryOptions): AidRequest[] {
  return requests.filter(r => scopeRecord(r as unknown as Record<string, unknown>, scope));
}

function scopeBudgetEntries(entries: BudgetEntry[], scope: ScopedQueryOptions): BudgetEntry[] {
  return entries.filter(e => scopeRecord(e as unknown as Record<string, unknown>, scope));
}

export function computeDashboardKpis(
  beneficiaries: Beneficiary[],
  requests: AidRequest[],
  budgetEntries: BudgetEntry[],
  user: User,
  options: DashboardKpiOptions = {}
): DashboardKpiResult {
  const scope = buildScope(options);
  const scopedRequests = scopeRequests(requests, scope);
  const visibleRequests = filterVisibleRequests(scopedRequests, beneficiaries, user);

  const paidRequests = visibleRequests.filter(request => {
    const amount = getRequestTotal(request);
    return request.status === AidStatus.Paid && amount > 0;
  });

  const paidBeneficiariesCount = new Set(
    paidRequests.map(request => request.beneficiaryId).filter(Boolean)
  ).size;

  const openPipelineRequests = visibleRequests.filter(isOpenPipelineRequest);
  const pendingAuditedCount = openPipelineRequests.length;
  const approvedReservedTotal = openPipelineRequests.reduce(
    (sum, request) => sum + getRequestOutstandingAmount(request),
    0
  );

  const budgetTotals = computeBudgetTotals(budgetEntries, requests, options);
  const totalDisbursed = budgetTotals.totalOutflow;

  const scopedBudget = scopeBudgetEntries(budgetEntries, scope);
  const totalBudget = scopedBudget
    .filter(entry => entry.category === 'Collection')
    .reduce((sum, entry) => sum + readAmountPiasters(entry), 0);

  const budgetProgress = totalBudget > 0 ? (totalDisbursed / totalBudget) * 100 : 0;

  return {
    paidBeneficiariesCount,
    pendingAuditedCount,
    approvedReservedTotal,
    totalDisbursed,
    totalBudget,
    totalRequests: visibleRequests.length,
    budgetProgress,
    auditedNotDisbursedRequests: openPipelineRequests,
    openPipelineRequests
  };
}

/** حساب موحّد لبطاقات الميزانية — بدون ازدواجية مساعدات + قيود يدوية */
export function computeBudgetTotals(
  entries: BudgetEntry[],
  requests: AidRequest[],
  options: DashboardKpiOptions & {
    startDate?: string;
    endDate?: string;
    axisFilter?: string;
    reservedFundsPiasters?: number;
  } = {}
): BudgetTotalsResult {
  const scope = buildScope(options);
  const scopedEntries = scopeBudgetEntries(entries, scope);
  const scopedRequests = scopeRequests(requests, scope);

  const startDate = options.startDate ?? `${scope.activeYear}-01-01`;
  const endDate = options.endDate ?? `${scope.activeYear}-12-31`;
  const axisFilter = options.axisFilter ?? 'All';

  const inPeriod = (entry: BudgetEntry) => {
    const date = getSafeISODate(entry.date);
    return Boolean(date && date >= startDate && date <= endDate);
  };

  const matchesAxis = (entry: BudgetEntry) => {
    if (axisFilter === 'All') return !entry.isIndependent;
    return entry.programAxis === axisFilter;
  };

  const syncedBudgetRequestIds = new Set(
    scopedEntries.map(entry => (entry as { requestId?: string }).requestId).filter(Boolean)
  );

  const periodAidRequests = scopedRequests.filter(request => {
    if (syncedBudgetRequestIds.has(request.id)) return false;
    if (request.status !== AidStatus.Paid || getRequestTotal(request) <= 0) return false;
    const date = resolveRequestOperatingDate(request);
    if (!date || date < startDate || date > endDate) return false;
    return true;
  });

  const aidDisbursement = periodAidRequests.reduce((sum, r) => sum + getRequestTotal(r), 0);

  const periodManualEntries = scopedEntries.filter(
    entry => inPeriod(entry) && matchesAxis(entry) && !(entry as { isVirtual?: boolean }).isVirtual
  );

  const collection = periodManualEntries
    .filter(entry => entry.category === 'Collection')
    .reduce((sum, entry) => sum + readAmountPiasters(entry), 0);

  const manualExpense = periodManualEntries
    .filter(
      entry =>
        entry.category === 'Expense' &&
        !isRequestLinkedBudgetEntry(entry)
    )
    .reduce((sum, entry) => sum + readAmountPiasters(entry), 0);

  const payment = periodManualEntries
    .filter(entry => entry.category === 'Payment')
    .reduce((sum, entry) => sum + readAmountPiasters(entry), 0);

  const manualReserved = scopedEntries
    .filter(entry => {
      if (isRequestLinkedBudgetEntry(entry)) return false;
      const axisMatch = axisFilter === 'All' ? !entry.isIndependent : entry.programAxis === axisFilter;
      return axisMatch && entry.isReserved;
    })
    .reduce((sum, entry) => sum + readAmountPiasters(entry), 0);

  const expense = manualExpense + aidDisbursement;
  const reserved = (options.reservedFundsPiasters ?? 0) + manualReserved;
  const totalOutflow = expense + payment;
  const balance = collection - totalOutflow;

  return {
    collection,
    manualExpense,
    aidDisbursement,
    expense,
    payment,
    reserved,
    balance,
    totalOutflow
  };
}

/** متوسط قيمة المساعدة = إجمالي المصروفات المفلترة ÷ عدد الطلبات المفلترة */
export function computeFilteredAverageAidAmount(
  totalOutflowPiasters: number,
  filteredRequestCount: number
): number {
  if (filteredRequestCount > 0) {
    return totalOutflowPiasters / filteredRequestCount;
  }
  return totalOutflowPiasters > 0 ? totalOutflowPiasters : 0;
}
