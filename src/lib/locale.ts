/** Arabic (Egypt) locale with Western/Latin numerals (0-9) app-wide. */
export const APP_LOCALE = 'ar-EG-u-nu-latn';

/** Format a non-money count or metric. For currency, use formatEgp / formatEgpFromPiasters. */
export function formatNumber(
  value: number,
  options?: Intl.NumberFormatOptions
): string {
  if (!Number.isFinite(value)) return '0';
  return value.toLocaleString(APP_LOCALE, options);
}

function stripRedundantGregorianCalendar(
  options?: Intl.DateTimeFormatOptions
): Intl.DateTimeFormatOptions | undefined {
  if (!options?.calendar || options.calendar !== 'gregorian') return options;
  const { calendar: _removed, ...rest } = options;
  return rest;
}

export function formatLocaleDate(
  dateInput: string | number | Date,
  options?: Intl.DateTimeFormatOptions
): string {
  const date = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (isNaN(date.getTime())) return '';
  return date.toLocaleDateString(APP_LOCALE, stripRedundantGregorianCalendar(options));
}

export function formatLocaleTime(
  dateInput: string | number | Date,
  options?: Intl.DateTimeFormatOptions
): string {
  const date = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (isNaN(date.getTime())) return '';
  return date.toLocaleTimeString(APP_LOCALE, options);
}

export function formatLocaleDateTime(
  dateInput: string | number | Date,
  options?: Intl.DateTimeFormatOptions
): string {
  const date = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (isNaN(date.getTime())) return '';
  return date.toLocaleString(APP_LOCALE, stripRedundantGregorianCalendar(options));
}

/** Hijri (Islamic) calendar date for official print headers — ar-EG with Latin numerals. */
export function formatHijriDate(
  dateInput: string | number | Date = new Date(),
  options?: Intl.DateTimeFormatOptions
): string {
  const date = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (isNaN(date.getTime())) return '';
  return date.toLocaleDateString(APP_LOCALE, {
    calendar: 'islamic',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    ...options,
  });
}
