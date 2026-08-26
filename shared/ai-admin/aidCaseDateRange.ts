const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Validate and normalize YYYY-MM-DD (tool args). */
export function parseIsoDateOnly(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!ISO_DATE.test(trimmed)) return null;
  const parsed = new Date(`${trimmed}T12:00:00`);
  return Number.isNaN(parsed.getTime()) ? null : trimmed;
}

function formatDateOnly(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function rollingMonthsDateRange(months: number, end: Date = new Date()): {
  startDate: string;
  endDate: string;
} {
  const safeMonths = Math.min(36, Math.max(1, Math.floor(months)));
  const start = new Date(end);
  start.setHours(12, 0, 0, 0);
  start.setMonth(start.getMonth() - safeMonths);
  return {
    startDate: formatDateOnly(start),
    endDate: formatDateOnly(end)
  };
}

export function currentCalendarQuarterRange(reference: Date = new Date()): {
  startDate: string;
  endDate: string;
} {
  const year = reference.getFullYear();
  const quarterIndex = Math.floor(reference.getMonth() / 3);
  const start = new Date(year, quarterIndex * 3, 1, 12, 0, 0, 0);
  const end = new Date(year, quarterIndex * 3 + 3, 0, 12, 0, 0, 0);
  return { startDate: formatDateOnly(start), endDate: formatDateOnly(end) };
}

/** Infer start/end from natural-language report requests (local router). */
export function parseAidCasesDateRangeFromMessage(text: string): {
  startDate: string;
  endDate: string;
} | null {
  const isoRange = text.match(/\b(20\d{2}-\d{2}-\d{2})\s*(?:إلى|to|–|-)\s*(20\d{2}-\d{2}-\d{2})\b/);
  if (isoRange) {
    const startDate = parseIsoDateOnly(isoRange[1]);
    const endDate = parseIsoDateOnly(isoRange[2]);
    if (startDate && endDate) return { startDate, endDate };
  }

  if (/آخر\s*3\s*أشهر|last\s*3\s*months|ثلاث\s*أشهر/i.test(text)) {
    return rollingMonthsDateRange(3);
  }

  const lastMonths = text.match(/(?:آخر|last)\s*(\d{1,2})\s*(?:شهر|month|months|أشهر)/i);
  if (lastMonths) {
    const months = Number(lastMonths[1]);
    if (Number.isFinite(months) && months >= 1) {
      return rollingMonthsDateRange(months);
    }
  }

  if (/(?:ربع\s*سنو|quarterly|\bquarter\b)/i.test(text)) {
    return currentCalendarQuarterRange();
  }

  return null;
}

export function isCreatedAtWithinRange(
  createdAt: unknown,
  startDate: string | null,
  endDate: string | null
): boolean {
  if (!startDate && !endDate) return true;
  const normalized =
    typeof createdAt === 'string'
      ? createdAt.slice(0, 10)
      : createdAt && typeof createdAt === 'object' && 'toDate' in createdAt
        ? formatDateOnly((createdAt as { toDate: () => Date }).toDate())
        : '';
  if (!normalized || !ISO_DATE.test(normalized)) return false;
  if (startDate && normalized < startDate) return false;
  if (endDate && normalized > endDate) return false;
  return true;
}
