const AID_AXIS_LABELS = [
  'المشاريع الصغيرة',
  'الغارمين والغارمات',
  'العلاج والحالات الصحية',
  'الدخل الثابت',
  'دعم الزواج',
  'تهيئة المسكن'
] as const;

const REMOVED_AXIS_PATTERNS = ['تعليم', 'رمضان', 'فطر', 'اضحى', 'شتاء'] as const;

/** Normalize Arabic text for fuzzy matching (names, regions, axes). */
export function normalizeArabicText(value: string): string {
  if (!value) return '';
  return value
    .trim()
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/\s+/g, ' ');
}

export function matchesArabicContains(haystack: string, needle: string): boolean {
  const h = normalizeArabicText(haystack);
  const n = normalizeArabicText(needle);
  if (!n) return true;
  return h.includes(n);
}

export function isRemovedAidAxis(category: string | undefined | null): boolean {
  if (!category) return false;
  const norm = normalizeArabicText(category);
  return REMOVED_AXIS_PATTERNS.some(pattern => norm.includes(pattern));
}

export function mapAidAxisLabel(category: string | undefined | null): string {
  if (!category) return 'محور عام';
  const norm = normalizeArabicText(category);

  if (norm.includes('علاج') || norm.includes('صحي')) return 'العلاج والحالات الصحية';
  if (norm.includes('مشاريع') || norm.includes('تمكين')) return 'المشاريع الصغيرة';
  if (norm.includes('مسكن') || norm.includes('تعمير') || norm.includes('تهئيه')) return 'تهيئة المسكن';
  if (norm.includes('غارم')) return 'الغارمين والغارمات';
  if (norm.includes('زواج')) return 'دعم الزواج';
  if (norm.includes('دخل ثابت') || norm.includes('تكافل') || norm.includes('دعم اجتماعي')) {
    return 'الدخل الثابت';
  }

  const found = AID_AXIS_LABELS.find(
    label => normalizeArabicText(label).includes(norm) || norm.includes(normalizeArabicText(label))
  );
  return found || category.trim();
}

export function extractRequestAxes(data: Record<string, unknown>): string[] {
  const axes = new Set<string>();
  const aidItems = Array.isArray(data.aidItems) ? data.aidItems : [];

  for (const rawItem of aidItems) {
    if (!rawItem || typeof rawItem !== 'object') continue;
    const item = rawItem as Record<string, unknown>;
    if (typeof item.type === 'string' && item.type.trim()) {
      axes.add(mapAidAxisLabel(item.type));
    }
    if (typeof item.programAxis === 'string' && item.programAxis.trim()) {
      axes.add(mapAidAxisLabel(item.programAxis));
    }
  }

  const aidCategory = typeof data.aidCategory === 'string' ? data.aidCategory : '';
  if (aidCategory.trim()) {
    for (const part of aidCategory.split(' - ')) {
      const trimmed = part.trim();
      if (trimmed) axes.add(mapAidAxisLabel(trimmed));
    }
  }

  if (axes.size === 0 && aidCategory.trim()) {
    axes.add(mapAidAxisLabel(aidCategory));
  }

  return [...axes].filter(axis => !isRemovedAidAxis(axis));
}

export function matchesAidAxisFilter(requestAxes: string[], filter: string): boolean {
  const normalizedFilter = mapAidAxisLabel(filter);
  const filterNorm = normalizeArabicText(normalizedFilter);
  return requestAxes.some(axis => {
    const axisNorm = normalizeArabicText(axis);
    return axisNorm.includes(filterNorm) || filterNorm.includes(axisNorm);
  });
}
