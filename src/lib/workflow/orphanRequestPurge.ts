import { auth } from '../../firebase';

export async function purgeOrphanAidRequest(
  requestId: string,
  organizationId: string
): Promise<{ removedBudgetEntries: number }> {
  const token = await auth.currentUser?.getIdToken();
  if (!token) throw new Error('يلزم تسجيل الدخول لتنفيذ الحذف.');

  const query = new URLSearchParams({ organizationId });
  const response = await fetch(`/api/requests/${encodeURIComponent(requestId)}?${query}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` }
  });

  const payload = (await response.json().catch(() => ({}))) as {
    error?: string;
    removedBudgetEntries?: number;
  };

  if (!response.ok) {
    throw new Error(payload.error || 'تعذر حذف السجل اليتيم.');
  }

  return { removedBudgetEntries: Number(payload.removedBudgetEntries || 0) };
}
