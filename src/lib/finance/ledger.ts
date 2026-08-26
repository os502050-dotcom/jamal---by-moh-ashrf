import { JournalTransaction, LedgerEntry } from './types';
import { getAccountByCode } from './accounts';

/**
 * Validates that a journal entry represents a balanced double-entry accounting transaction.
 * Basic Invariant: Sum of Debits MUST precisely equal Sum of Credits.
 */
export function validateBalancedTransaction(entries: LedgerEntry[]): {
  balanced: boolean;
  debitSumPiasters: number;
  creditSumPiasters: number;
  error?: string;
} {
  if (!entries || entries.length < 2) {
    return {
      balanced: false,
      debitSumPiasters: 0,
      creditSumPiasters: 0,
      error: 'العملية المحاسبية يجب أن تحتوي على قيدين على الأقل (Debit & Credit)'
    };
  }

  let debitSumPiasters = 0;
  let creditSumPiasters = 0;

  for (const entry of entries) {
    // 1. Check account presence in COA
    const account = getAccountByCode(entry.accountId);
    if (!account) {
      return {
        balanced: false,
        debitSumPiasters: 0,
        creditSumPiasters: 0,
        error: `رقم الحساب المحاسبي غير معرف في دليل الحسابات المعتمد (${entry.accountId})`
      };
    }

    if (!account.isActive) {
      return {
        balanced: false,
        debitSumPiasters: 0,
        creditSumPiasters: 0,
        error: `الحساب المحاسبي (${entry.accountId}) معطل حالياً ولا يمكن الصرف أو الإيداع منه`
      };
    }

    // 2. Validate bounds
    if (!Number.isSafeInteger(entry.amountPiasters) || entry.amountPiasters <= 0) {
      return {
        balanced: false,
        debitSumPiasters: 0,
        creditSumPiasters: 0,
        error: `القيمة المالية للسطر الحسابي يجب أن تكون موجبة تماماً وأكبر من الصفر لحساب (${entry.accountId})`
      };
    }

    // Accumulate
    if (entry.type === 'debit') {
      debitSumPiasters += entry.amountPiasters;
    } else {
      creditSumPiasters += entry.amountPiasters;
    }
    if (!Number.isSafeInteger(debitSumPiasters) || !Number.isSafeInteger(creditSumPiasters)) {
      return { balanced: false, debitSumPiasters: 0, creditSumPiasters: 0, error: 'إجمالي القيد يتجاوز نطاق الأعداد الصحيحة الآمنة' };
    }
  }

  const discrepancy = Math.abs(debitSumPiasters - creditSumPiasters);
  const balanced = discrepancy === 0;

  return {
    balanced,
    debitSumPiasters,
    creditSumPiasters,
    error: balanced 
      ? undefined 
      : `قيد اليومية غير متزن محاسبياً. إجمالي المدين: ${debitSumPiasters} قرش - إجمالي الدائن: ${creditSumPiasters} قرش (الفارق: ${discrepancy})`
  };
}

/**
 * Validates state transition locks for posting or modifying ledger lines
 */
export function lockFinancialRecord(transaction: JournalTransaction): {
  isLocked: boolean;
  reason?: string;
} {
  if (transaction.workflowState === 'posted') {
    return { isLocked: true, reason: 'هذا القيد المحاسبي تم ترحيله بصفة نهائية لدفتر الأستاذ العام ولا يمكن تعديله أو حذفه' };
  }
  if (transaction.workflowState === 'reconciled') {
    return { isLocked: true, reason: 'تمت مطابقة هذا القيد وتسويته بنجاح مع الكشوفات البنكية. السجل محمي كلياً من أي تعديلات قانونية' };
  }
  if (transaction.workflowState === 'voided') {
    return { isLocked: true, reason: 'هذا القيد ملغى بالكامل (Voided). لا يمكن إجراء تعديلات إضافية عليه' };
  }

  return { isLocked: false };
}
