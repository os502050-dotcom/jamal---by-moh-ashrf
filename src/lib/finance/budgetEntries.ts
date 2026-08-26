import type {
  StaffPaymentStatus,
  StaffPaymentType,
  BudgetCategory,
  CreateStaffPaymentBody,
  BudgetEntryPayload,
  CostCenterInput
} from '../../../shared/api-types';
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
  if (!response.ok) throw new Error(String(result.error || 'فشلت العملية المالية.'));
  return result;
}

export type { BudgetCategory, BudgetEntryPayload, CostCenterInput, CreateStaffPaymentBody, StaffPaymentStatus, StaffPaymentType };

export async function createBudgetEntry(
  input: BudgetEntryPayload & { costCenter?: CostCenterInput }
): Promise<{
  id: string;
  costCenterId?: string;
}> {
  const result = await authorizedJsonRequest('/api/finance/budgets', {
    method: 'POST',
    body: JSON.stringify(input)
  });
  return {
    id: String(result.id || ''),
    costCenterId: typeof result.costCenterId === 'string' ? result.costCenterId : undefined
  };
}

export async function updateBudgetEntry(
  budgetId: string,
  input: Partial<BudgetEntryPayload>
): Promise<{ id: string }> {
  const result = await authorizedJsonRequest(`/api/finance/budgets/${encodeURIComponent(budgetId)}`, {
    method: 'PATCH',
    body: JSON.stringify(input)
  });
  return { id: String(result.id || budgetId) };
}

export async function deleteBudgetEntry(budgetId: string): Promise<void> {
  await authorizedJsonRequest(`/api/finance/budgets/${encodeURIComponent(budgetId)}`, {
    method: 'DELETE'
  });
}

export async function syncRequestBudgetEntry(input: {
  requestId: string;
  requestData: Record<string, unknown>;
  beneficiaryName: string;
  organizationId?: string;
}): Promise<{ action: 'created' | 'updated' | 'deleted' | 'unchanged'; budgetId?: string }> {
  const result = await authorizedJsonRequest('/api/finance/budgets/sync-request', {
    method: 'POST',
    body: JSON.stringify(input)
  });
  return {
    action: (result.action as 'created' | 'updated' | 'deleted' | 'unchanged') || 'unchanged',
    budgetId: typeof result.budgetId === 'string' ? result.budgetId : undefined
  };
}

export async function deleteBudgetEntriesByRequestId(requestId: string, organizationId?: string): Promise<{ removed: number }> {
  const query = organizationId ? `?organizationId=${encodeURIComponent(organizationId)}` : '';
  const result = await authorizedJsonRequest(
    `/api/finance/budgets/by-request/${encodeURIComponent(requestId)}${query}`,
    { method: 'DELETE' }
  );
  return { removed: Number(result.removed || 0) };
}
