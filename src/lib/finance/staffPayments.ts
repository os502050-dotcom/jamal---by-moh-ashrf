import type { CreateStaffPaymentBody, StaffPaymentStatus, StaffPaymentType } from '../../../shared/api-types';
import { auth } from '../../firebase';

async function authorizedJsonRequest(path: string, init: RequestInit): Promise<Record<string, unknown>> {
  const token = await auth.currentUser?.getIdToken();
  if (!token) throw new Error('يلزم تسجيل الدخول لتنفيذ العملية.');
  const response = await fetch(path, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      ...(init.headers || {})
    }
  });
  const result = await response.json().catch(() => ({})) as Record<string, unknown>;
  if (!response.ok) throw new Error(String(result.error || 'فشلت العملية.'));
  return result;
}

export async function createStaffPayment(input: CreateStaffPaymentBody): Promise<{ paymentId: string; budgetId: string }> {
  const result = await authorizedJsonRequest('/api/finance/staff-payments', {
    method: 'POST',
    body: JSON.stringify(input)
  });
  return {
    paymentId: String(result.paymentId || ''),
    budgetId: String(result.budgetId || '')
  };
}

export async function terminateStaffViaApi(staffId: string): Promise<{
  removedPayments: number;
  removedBudgetEntries: number;
  photoStoragePath: string | null;
}> {
  const result = await authorizedJsonRequest(`/api/admin/staff/${encodeURIComponent(staffId)}/terminate`, {
    method: 'POST',
    body: JSON.stringify({})
  });
  return {
    removedPayments: Number(result.removedPayments || 0),
    removedBudgetEntries: Number(result.removedBudgetEntries || 0),
    photoStoragePath: typeof result.photoStoragePath === 'string' ? result.photoStoragePath : null
  };
}
