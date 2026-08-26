import { Beneficiary, AidRequest, BudgetEntry, BudgetEstimate } from '../../types';
import {
  getOperatingYear,
  matchesOrganizationId,
  scopeRecord,
  ScopedQueryOptions
} from '../operatingYear';

export function buildTenantScope(
  organizationId: string | null | undefined,
  activeYear: number,
  calendarYear = new Date().getFullYear()
): ScopedQueryOptions {
  return { organizationId, activeYear, calendarYear };
}

export function filterTenantRecords<T>(
  records: T[],
  scope: ScopedQueryOptions
): T[] {
  return records.filter(record =>
    scopeRecord(record as unknown as Record<string, unknown>, scope)
  );
}

export interface TenantScopeInput {
  beneficiaries: Beneficiary[];
  aidRequests: AidRequest[];
  filteredAidRequests: AidRequest[];
  budgetEntries: BudgetEntry[];
  budgetEstimates: BudgetEstimate[];
  adhaBeneficiaries: Beneficiary[];
  ramadanBeneficiaries: Beneficiary[];
  winterBeneficiaries: Beneficiary[];
  educationBeneficiaries: Beneficiary[];
  adhaBudgetEntries: BudgetEntry[];
  ramadanBudgetEntries: BudgetEntry[];
  winterBudgetEntries: BudgetEntry[];
  educationBudgetEntries: BudgetEntry[];
}

export interface TenantScopedData extends TenantScopeInput {}

function pickScoped<T>(rows: T[], scope: ScopedQueryOptions): T[] {
  return filterTenantRecords(rows, scope);
}

export function scopeTenantCollections(
  input: TenantScopeInput,
  organizationId: string | null | undefined,
  activeYear: number,
  calendarYear = new Date().getFullYear()
): TenantScopedData {
  const scope = buildTenantScope(organizationId, activeYear, calendarYear);

  return {
    beneficiaries: pickScoped(input.beneficiaries, scope),
    aidRequests: pickScoped(input.aidRequests, scope),
    filteredAidRequests: pickScoped(input.filteredAidRequests, scope),
    budgetEntries: pickScoped(input.budgetEntries, scope),
    budgetEstimates: pickScoped(input.budgetEstimates, scope),
    adhaBeneficiaries: pickScoped(input.adhaBeneficiaries as Beneficiary[], scope),
    ramadanBeneficiaries: pickScoped(input.ramadanBeneficiaries as Beneficiary[], scope),
    winterBeneficiaries: pickScoped(input.winterBeneficiaries as Beneficiary[], scope),
    educationBeneficiaries: pickScoped(input.educationBeneficiaries as Beneficiary[], scope),
    adhaBudgetEntries: pickScoped(input.adhaBudgetEntries as BudgetEntry[], scope),
    ramadanBudgetEntries: pickScoped(input.ramadanBudgetEntries as BudgetEntry[], scope),
    winterBudgetEntries: pickScoped(input.winterBudgetEntries as BudgetEntry[], scope),
    educationBudgetEntries: pickScoped(input.educationBudgetEntries as BudgetEntry[], scope)
  };
}

export function collectOrganizationYears(
  lists: Array<Array<unknown>>,
  organizationId: string | null | undefined,
  calendarYear: number,
  seedYears: number[] = []
): number[] {
  const years = new Set<number>(seedYears);
  for (const list of lists) {
    for (const item of list) {
      if (matchesOrganizationId(item as Record<string, unknown>, organizationId)) {
        years.add(getOperatingYear(item as Record<string, unknown>, calendarYear));
      }
    }
  }
  return Array.from(years)
    .filter(year => Number.isFinite(year) && year > 1900)
    .sort((a, b) => b - a);
}
