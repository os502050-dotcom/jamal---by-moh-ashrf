/** Normalize Firestore/string dates to YYYY-MM-DD for month filtering. */
export function normalizeToDateOnly(value: unknown): string {
  if (!value) return '';
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) return trimmed.slice(0, 10);
    const parsed = new Date(trimmed);
    return Number.isNaN(parsed.getTime()) ? '' : parsed.toISOString().slice(0, 10);
  }
  if (typeof value === 'object' && value !== null && 'toDate' in value) {
    const dateValue = (value as { toDate: () => Date }).toDate();
    return Number.isNaN(dateValue.getTime()) ? '' : dateValue.toISOString().slice(0, 10);
  }
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? '' : value.toISOString().slice(0, 10);
  }
  return '';
}

export function isDateInCalendarMonth(dateOnly: string, year: number, month: number): boolean {
  if (!dateOnly) return false;
  const expected = `${year}-${String(month).padStart(2, '0')}`;
  return dateOnly.slice(0, 7) === expected;
}

export function monthDateRange(year: number, month: number): { start: string; end: string } {
  const start = `${year}-${String(month).padStart(2, '0')}-01`;
  const lastDay = new Date(year, month, 0).getDate();
  const end = `${year}-${String(month).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
  return { start, end };
}

export function pickAidRequestDate(data: Record<string, unknown>): string {
  const candidates = [
    data.paidAt,
    data.approvedAt,
    (data.financeApproval as Record<string, unknown> | undefined)?.timestamp,
    data.decisionDate,
    data.createdAt
  ];
  for (const candidate of candidates) {
    const dateOnly = normalizeToDateOnly(candidate);
    if (dateOnly) return dateOnly;
  }
  return '';
}

export function resolveOperatingYear(data: Record<string, unknown>, fallbackYear: number): number {
  const direct = Number(
    data.operatingYear ?? data.year ?? data.fiscalYear ?? data.budgetYear ?? data.seasonYear
  );
  if (Number.isFinite(direct) && direct > 1900) return direct;
  const fromDate = pickAidRequestDate(data) || normalizeToDateOnly(data.date) || normalizeToDateOnly(data.createdAt);
  if (fromDate) return Number(fromDate.slice(0, 4));
  return fallbackYear;
}
