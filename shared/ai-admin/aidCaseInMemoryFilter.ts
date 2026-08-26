import { isCreatedAtWithinRange } from './aidCaseDateRange';
import {
  extractAidCaseMemoryFilters,
  hasAidCaseMemoryFilters,
  type AidCaseMemoryFilters
} from './aidCaseQueryHints';
import { matchesAidAxisFilter, matchesArabicContains } from './textUtils';
import type { AidCaseReportRow } from './types';

export type { AidCaseMemoryFilters };

export function filterAidCaseRows(
  items: AidCaseReportRow[],
  filters: AidCaseMemoryFilters
): AidCaseReportRow[] {
  return items.filter(item => {
    if (filters.aidAxis && !matchesAidAxisFilter(item.allAxes, filters.aidAxis)) return false;
    if (filters.referredBy && !matchesArabicContains(item.referredBy, filters.referredBy)) return false;
    if (filters.registeredBy && !matchesArabicContains(item.registeredBy, filters.registeredBy)) {
      return false;
    }
    if (filters.status && !String(item.requestStatus || '').includes(filters.status)) return false;
    if (
      (filters.startDate || filters.endDate) &&
      !isCreatedAtWithinRange(item.requestDate, filters.startDate, filters.endDate)
    ) {
      return false;
    }
    return true;
  });
}

/** Apply user-requested filters in memory on raw aid-case tool output (Exploration Mode). */
export function applyInMemoryAidCaseFiltering(output: unknown, combinedText: string): unknown {
  if (!output || typeof output !== 'object') return output;
  const record = output as Record<string, unknown>;
  if (!Array.isArray(record.items)) return output;

  const memoryFilters = extractAidCaseMemoryFilters(combinedText);
  if (!hasAidCaseMemoryFilters(memoryFilters)) return output;

  const sourceItems = record.items as AidCaseReportRow[];
  const filtered = filterAidCaseRows(sourceItems, memoryFilters);
  const rawLimit = typeof record.limit === 'number' ? record.limit : sourceItems.length;

  return {
    ...record,
    items: filtered,
    count: filtered.length,
    totalMatched: filtered.length,
    memoryFilters,
    scanNote: [
      typeof record.scanNote === 'string' ? record.scanNote : '',
      `فلترة في الذاكرة على ${rawLimit} حالة خام — ${filtered.length} مطابقة للمعايير المذكورة في الطلب.`
    ]
      .filter(Boolean)
      .join(' ')
  };
}
