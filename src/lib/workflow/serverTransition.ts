import { auth } from '../../firebase';
import { AidStatus } from '../../types';

export function generateWorkflowIdempotencyKey(): string {
  return crypto.randomUUID();
}

export type ServerTransitionResult = {
  idempotent?: boolean;
  requestId: string;
  status: string;
  fromStatus?: string;
  disbursementSerial?: string | null;
  disbursementHash?: string | null;
  approvalIdempotencyKey?: string | null;
};

export async function postRequestTransition(options: {
  requestId: string;
  targetStatus: AidStatus | string;
  organizationId: string;
  idempotencyKey?: string;
  comments?: string;
}): Promise<ServerTransitionResult> {
  const token = await auth.currentUser?.getIdToken();
  if (!token) throw new Error('يلزم تسجيل الدخول لتنفيذ انتقال الدورة المستندية.');

  const response = await fetch(`/api/requests/${encodeURIComponent(options.requestId)}/transition`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`
    },
    body: JSON.stringify({
      targetStatus: options.targetStatus,
      idempotencyKey: options.idempotencyKey,
      comments: options.comments,
      organizationId: options.organizationId
    })
  });

  const result = (await response.json().catch(() => ({}))) as ServerTransitionResult & { error?: string };
  if (!response.ok) {
    throw new Error(result.error || 'رفض الخادم انتقال الحالة.');
  }
  return result;
}
