import { APP_LOCALE, formatNumber } from '../locale';

const INVALID_AMOUNT_AR = 'القيمة المالية غير صالحة.';

/** UI display policy: whole Egyptian pounds only (no piasters/decimals). Rounding uses Math.round. */
export const WHOLE_EGP_FORMAT: Intl.NumberFormatOptions = {
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
};

export function egpToPiasters(egp: number): number {
  if (!Number.isFinite(egp)) {
    throw new Error(INVALID_AMOUNT_AR);
  }
  const piasters = Math.round(egp * 100);
  if (!Number.isSafeInteger(piasters)) {
    throw new Error('القيمة المالية تتجاوز نطاق الأعداد الصحيحة الآمنة.');
  }
  return piasters;
}

export function tryEgpToPiasters(egp: number): { ok: true; piasters: number } | { ok: false; error: string } {
  try {
    const piasters = egpToPiasters(egp);
    if (piasters <= 0) {
      return { ok: false, error: 'يجب أن تكون القيمة المالية أكبر من الصفر.' };
    }
    return { ok: true, piasters };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : INVALID_AMOUNT_AR };
  }
}

export function parseEgpInputToPiasters(
  value: string | number,
  options?: { allowZero?: boolean }
): number {
  const raw = typeof value === 'number' ? String(value) : String(value).trim().replace(/,/g, '');
  if (options?.allowZero && raw === '') {
    return 0;
  }
  const egp = typeof value === 'number' ? value : Number(raw);
  if (options?.allowZero && egp === 0) {
    return 0;
  }
  const parsed = tryEgpToPiasters(egp);
  if (parsed.ok === false) throw new Error(parsed.error);
  return parsed.piasters;
}

export function piastersToEgp(piasters: number): number {
  if (!Number.isSafeInteger(piasters)) return 0;
  return piasters / 100;
}

export function readAmountPiasters(record: {
  amountPiasters?: unknown;
  amount?: unknown;
}): number {
  if (Number.isSafeInteger(record.amountPiasters)) {
    return record.amountPiasters as number;
  }
  const legacyAmount = Number(record.amount);
  if (Number.isFinite(legacyAmount) && legacyAmount !== 0) {
    return egpToPiasters(legacyAmount);
  }
  return 0;
}

export function readSalaryPiasters(staff: {
  salaryPiasters?: unknown;
  salary?: unknown;
}): number {
  if (Number.isSafeInteger(staff.salaryPiasters)) {
    return staff.salaryPiasters as number;
  }
  const legacySalary = Number(staff.salary);
  if (Number.isFinite(legacySalary) && legacySalary !== 0) {
    return egpToPiasters(legacySalary);
  }
  return 0;
}

export function readAidValuePiasters(record: {
  approvedValuePiasters?: unknown;
  requestedValuePiasters?: unknown;
  approvedValue?: unknown;
  requestedValue?: unknown;
}, field: 'approved' | 'requested' = 'approved'): number {
  const piastersField = field === 'approved' ? record.approvedValuePiasters : record.requestedValuePiasters;
  if (Number.isSafeInteger(piastersField)) {
    return piastersField as number;
  }
  const legacyField = field === 'approved' ? record.approvedValue : record.requestedValue;
  const legacyValue = Number(legacyField);
  if (Number.isFinite(legacyValue) && legacyValue !== 0) {
    return egpToPiasters(legacyValue);
  }
  return 0;
}

/** Format an EGP amount for UI display (whole pounds, Latin numerals, ar-EG grouping). */
export function formatEgp(
  egp: number,
  locale = APP_LOCALE,
  options: Intl.NumberFormatOptions = WHOLE_EGP_FORMAT
): string {
  if (!Number.isFinite(egp)) return formatNumber(0, options);
  return formatNumber(Math.round(egp), options);
}

/** Format stored piasters for UI display as whole pounds (see WHOLE_EGP_FORMAT). */
export function formatEgpFromPiasters(
  piasters: number,
  locale = APP_LOCALE,
  options: Intl.NumberFormatOptions = WHOLE_EGP_FORMAT
): string {
  return formatEgp(piastersToEgp(Number.isFinite(piasters) ? piasters : 0), locale, options);
}

export function egpInputFromPiasters(piasters: number): string {
  if (!Number.isSafeInteger(piasters) || piasters <= 0) return '';
  return String(Math.round(piastersToEgp(piasters)));
}

export const MONEY_INPUT_STEP = '1';

export type AidItemFormFields = {
  type: string;
  caseDescription: string;
  programAxis?: string;
  requestedValueEgp: string;
  approvedValueEgp?: string;
};

export function createEmptyAidItemFormFields(): AidItemFormFields {
  return {
    type: '',
    caseDescription: '',
    programAxis: '',
    requestedValueEgp: '',
    approvedValueEgp: ''
  };
}

export function aidItemToFormFields(item: {
  type?: string;
  caseDescription?: string;
  programAxis?: string;
  requestedValuePiasters?: unknown;
  approvedValuePiasters?: unknown;
  requestedValue?: unknown;
  approvedValue?: unknown;
}): AidItemFormFields {
  return {
    type: item.type || '',
    caseDescription: item.caseDescription || '',
    programAxis: item.programAxis || item.type || '',
    requestedValueEgp: egpInputFromPiasters(readAidValuePiasters(item, 'requested')),
    approvedValueEgp: egpInputFromPiasters(readAidValuePiasters(item, 'approved'))
  };
}

export function persistAidItemFromForm(
  fields: AidItemFormFields,
  options?: { includeApproved?: boolean; allowEmptyRequested?: boolean }
): {
  type: string;
  caseDescription: string;
  programAxis: string;
  requestedValuePiasters: number;
  approvedValuePiasters?: number;
} {
  const requestedValuePiasters = fields.requestedValueEgp.trim()
    ? parseEgpInputToPiasters(fields.requestedValueEgp)
    : options?.allowEmptyRequested
    ? 0
    : parseEgpInputToPiasters(fields.requestedValueEgp || '0');

  const persisted: {
    type: string;
    caseDescription: string;
    programAxis: string;
    requestedValuePiasters: number;
    approvedValuePiasters?: number;
  } = {
    type: fields.type,
    caseDescription: fields.caseDescription,
    programAxis: fields.programAxis || fields.type,
    requestedValuePiasters
  };

  if (options?.includeApproved) {
    const approvedRaw = fields.approvedValueEgp?.trim() || '';
    persisted.approvedValuePiasters = approvedRaw
      ? parseEgpInputToPiasters(approvedRaw)
      : 0;
  }

  return persisted;
}

export function sumAidItemsPiasters(
  items: Array<{
    requestedValuePiasters?: unknown;
    approvedValuePiasters?: unknown;
    requestedValue?: unknown;
    approvedValue?: unknown;
  }>,
  field: 'approved' | 'requested'
): number {
  return items.reduce((sum, item) => sum + readAidValuePiasters(item, field), 0);
}
