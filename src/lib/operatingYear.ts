import { AidRequest, BudgetEntry } from '../types';
import { normalizeOrganizationId } from '../modules/admin/config/programsConfig';
import { getSafeISODate } from './utils';

export function getYearFromDateLike(value: unknown): number | null {
  if (!value) return null;
  const iso = getSafeISODate(value as string | number | Date);
  if (!iso) return null;
  const year = Number(iso.slice(0, 4));
  return Number.isFinite(year) ? year : null;
}

export function getEntityYear(entity: Record<string, unknown>, fallbackYear: number): number {
  const directYear = Number(entity?.year || entity?.fiscalYear || entity?.budgetYear || entity?.seasonYear);
  if (Number.isFinite(directYear) && directYear > 1900) return directYear;
  return (
    getYearFromDateLike(entity?.date) ||
    getYearFromDateLike(entity?.requestDate) ||
    getYearFromDateLike(entity?.paymentDate) ||
    getYearFromDateLike(entity?.decisionDate) ||
    getYearFromDateLike(entity?.approvedAt) ||
    getYearFromDateLike(entity?.applicationDate) ||
    getYearFromDateLike(entity?.createdAt) ||
    fallbackYear
  );
}

export function getAidRequestYear(request: AidRequest, fallbackYear: number): number {
  const raw = request as unknown as Record<string, unknown>;
  const directYear = Number(raw.operatingYear ?? raw.year);
  if (Number.isFinite(directYear) && directYear > 1900) return directYear;
  return (
    getYearFromDateLike(raw.paymentDate) ||
    getYearFromDateLike(request.approvedAt) ||
    getYearFromDateLike(request.financeApproval?.timestamp) ||
    getYearFromDateLike(raw.decisionDate) ||
    getYearFromDateLike(request.createdAt) ||
    fallbackYear
  );
}

export function entityMatchesYear(entity: Record<string, unknown>, year: number, fallbackYear: number): boolean {
  return getOperatingYear(entity, fallbackYear) === year;
}

export function budgetEntryMatchesYear(entry: BudgetEntry, year: number): boolean {
  return getOperatingYear(entry as unknown as Record<string, unknown>, year) === year;
}

/** سنة التشغيل — operatingYear أولاً ثم year/fiscalYear/التواريخ */
export function getOperatingYear(entity: Record<string, unknown>, fallbackYear: number): number {
  const direct = Number(
    entity.operatingYear ?? entity.year ?? entity.fiscalYear ?? entity.budgetYear ?? entity.seasonYear
  );
  if (Number.isFinite(direct) && direct > 1900) return direct;
  return getEntityYear(entity, fallbackYear);
}

export function matchesOperatingYear(
  entity: Record<string, unknown>,
  activeYear: number,
  calendarYear: number
): boolean {
  return getOperatingYear(entity, calendarYear) === activeYear;
}

/** فلترة البرنامج — organizationId يطابق البرنامج النشط */
export function matchesOrganizationId(
  entity: Record<string, unknown> | { organizationId?: string },
  programId: string | null | undefined
): boolean {
  if (!programId) return true;
  const canonical = normalizeOrganizationId(programId);
  if (!canonical) return true;
  const entityOrg = normalizeOrganizationId((entity as { organizationId?: string }).organizationId);
  if (!entityOrg) return true;
  return entityOrg === canonical;
}

export interface ScopedQueryOptions {
  organizationId?: string | null;
  activeYear: number;
  calendarYear?: number;
}

export function scopeRecord<T extends Record<string, unknown>>(
  record: T,
  options: ScopedQueryOptions
): boolean {
  const calendarYear = options.calendarYear ?? new Date().getFullYear();
  return (
    matchesOrganizationId(record, options.organizationId) &&
    matchesOperatingYear(record, options.activeYear, calendarYear)
  );
}
