import { collection, getDocs, query, where } from 'firebase/firestore';
import { fetchBackendJson } from '../../lib/api/backendApi';
import { db } from '../../firebase';
import { JournalTransaction, LedgerEntry } from './types';
import { validateBalancedTransaction } from './ledger';
import { User } from '../../types/rbac';

export function generateFinancialIdempotencyKey(): string {
  return crypto.randomUUID();
}

async function authorizedJsonRequest(path: string, init: RequestInit): Promise<Record<string, unknown>> {
  return fetchBackendJson<Record<string, unknown>>(path, init);
}

export async function createJournalEntry(options: {
  idempotencyKey: string;
  referenceId: string;
  referenceCollection: JournalTransaction['referenceCollection'];
  transactionType: JournalTransaction['transactionType'];
  descriptionAr: string;
  entries: LedgerEntry[];
  currency?: string;
  costCenterId?: string;
  budgetImpactPiasters?: number;
}): Promise<{ success: boolean; error?: string; id?: string; idempotent?: boolean }> {
  try {
    if (!/^[A-Za-z0-9_-]{16,128}$/.test(options.idempotencyKey)) {
      return { success: false, error: 'مفتاح منع التكرار غير صالح.' };
    }
    const validation = validateBalancedTransaction(options.entries);
    if (!validation.balanced) return { success: false, error: validation.error };

    const result = await authorizedJsonRequest('/api/finance/transactions', {
      method: 'POST',
      body: JSON.stringify({
        ...options,
        currency: options.currency || 'EGP',
        budgetImpactPiasters: options.budgetImpactPiasters || 0
      })
    });
    return {
      success: true,
      id: String(result.id),
      idempotent: result.idempotent === true
    };
  } catch (error) {
    return { success: false, error: error instanceof Error ? error.message : String(error) };
  }
}

export async function detectDuplicatePayment(options: {
  organizationId: string;
  referenceId?: string;
  beneficiaryId?: string;
  costCenterId?: string;
  amountPiasters: number;
}): Promise<{ duplicate: boolean; matchedTransactionId?: string }> {
  const { organizationId, referenceId, beneficiaryId, costCenterId, amountPiasters } = options;
  if (!Number.isSafeInteger(amountPiasters) || amountPiasters <= 0) {
    throw new Error('قيمة الدفعة يجب أن تكون عدداً صحيحاً موجباً بوحدة القرش.');
  }
  const transactionsRef = collection(db, 'organizations', organizationId, 'journal_transactions');
  if (referenceId) {
    const snapshot = await getDocs(query(transactionsRef, where('referenceId', '==', referenceId)));
    const match = snapshot.docs.find(item => ['posted', 'reconciled'].includes(String(item.data().workflowState)));
    if (match) return { duplicate: true, matchedTransactionId: match.id };
  }
  if (beneficiaryId && costCenterId) {
    const snapshot = await getDocs(query(
      transactionsRef,
      where('referenceId', '==', beneficiaryId),
      where('debitTotalPiasters', '==', amountPiasters)
    ));
    const match = snapshot.docs.find(item => {
      const transaction = item.data() as JournalTransaction;
      return transaction.entries.some(entry => entry.costCenterId === costCenterId);
    });
    if (match) return { duplicate: true, matchedTransactionId: match.id };
  }
  return { duplicate: false };
}

export async function reconcileAccounts(
  transactionId: string,
  _user: User
): Promise<{ success: boolean; error?: string }> {
  try {
    await authorizedJsonRequest(`/api/finance/transactions/${encodeURIComponent(transactionId)}/reconcile`, {
      method: 'POST'
    });
    return { success: true };
  } catch (error) {
    return { success: false, error: error instanceof Error ? error.message : String(error) };
  }
}
