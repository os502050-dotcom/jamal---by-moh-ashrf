import { getSafeISODate } from './utils';

export {
  buildTenantScope,
  filterTenantRecords,
  scopeTenantCollections,
  collectOrganizationYears,
  type TenantScopeInput,
  type TenantScopedData
} from './dashboard/tenantScope';

export {
  getOperatingYear,
  getAidRequestYear,
  getEntityYear,
  getYearFromDateLike,
  matchesOperatingYear,
  matchesOrganizationId,
  scopeRecord,
  budgetEntryMatchesYear,
  type ScopedQueryOptions
} from './operatingYear';

/** تاريخ تشغيل الطلب المعتمد للفلترة الزمنية */
export function resolveRequestOperatingDate(request: {
  approvedAt?: string;
  createdAt?: string;
  financeApproval?: { timestamp?: string };
  paymentDate?: string;
  decisionDate?: string;
}): string {
  const raw = request as Record<string, unknown>;
  return (
    getSafeISODate(raw.paymentDate as string) ||
    getSafeISODate(request.approvedAt) ||
    getSafeISODate(request.financeApproval?.timestamp) ||
    getSafeISODate(raw.decisionDate as string) ||
    getSafeISODate(request.createdAt)
  );
}

export function isRecordInDateRange(dateIso: string, startDate: string, endDate: string): boolean {
  if (!dateIso) return false;
  return dateIso >= startDate && dateIso <= endDate;
}
