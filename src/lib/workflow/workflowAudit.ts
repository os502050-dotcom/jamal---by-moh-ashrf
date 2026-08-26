import { auth } from '../../firebase';
import { User } from '../../types';
import { UserRole } from '../../constants/roles';

export type WorkflowHistoryEntry = {
  id: string;
  requestId: string;
  fromStatus: string;
  toStatus: string;
  actorId: string;
  actorName: string;
  actorRole: string;
  timestamp: string;
  comments?: string;
  amount: number;
};

export type FinancialAuditLogEntry = {
  id: string;
  action: string;
  requestId?: string;
  disbursementSerial?: string | null;
  disbursementHash?: string | null;
  amountPiasters?: number | null;
  digest?: string | null;
  actorId?: string | null;
  actorName?: string | null;
  actorRole?: string | null;
  idempotencyKey?: string | null;
  appendOnly?: boolean;
  createdAt: string;
};

export type WorkflowAuditResponse = {
  requestId: string;
  organizationId: string;
  currentStatus: string;
  requestedAmountPiasters: number;
  createdAt: string;
  seals: {
    disbursementSerial: string | null;
    disbursementHash: string | null;
    approvalIdempotencyKey: string | null;
  };
  workflowHistory: WorkflowHistoryEntry[];
  workflowHistoryPage?: {
    limit: number;
    nextCursor: string | null;
    hasMore: boolean;
    count: number;
  };
  financialAuditLogs: FinancialAuditLogEntry[];
  financialAuditLogsPage?: {
    limit: number;
    nextStartAfter: string | null;
    nextCursor?: string | null;
    hasMore: boolean;
    count: number;
  };
};

const WORKFLOW_AUDIT_ROLES = new Set<UserRole>([
  UserRole.FinancialDirector,
  UserRole.ExecutiveDirector,
  UserRole.BoardMember
]);

export function canViewWorkflowAudit(user: User | null | undefined): boolean {
  if (!user) return false;
  if (user.isSuperAdmin) return true;
  return WORKFLOW_AUDIT_ROLES.has(user.role);
}

async function authorizedGet(path: string): Promise<WorkflowAuditResponse> {
  const token = await auth.currentUser?.getIdToken();
  if (!token) throw new Error('يلزم تسجيل الدخول لعرض سجل الرقابة.');

  const response = await fetch(path, {
    headers: { Authorization: `Bearer ${token}` }
  });

  const result = (await response.json().catch(() => ({}))) as WorkflowAuditResponse & { error?: string };
  if (!response.ok) {
    throw new Error(result.error || 'تعذر تحميل سجل الدورة المستندية.');
  }
  return result;
}

export async function fetchRequestWorkflowAudit(options: {
  requestId: string;
  organizationId: string;
  limit?: number;
  startAfter?: string;
  /** @deprecated Use startAfter */
  cursor?: string;
  historyLimit?: number;
  historyOffset?: number;
}): Promise<WorkflowAuditResponse> {
  const query = new URLSearchParams({ organizationId: options.organizationId });
  if (options.limit) query.set('limit', String(options.limit));
  const pageCursor = options.startAfter ?? options.cursor;
  if (pageCursor) query.set('startAfter', pageCursor);
  if (options.historyLimit) query.set('historyLimit', String(options.historyLimit));
  if (options.historyOffset) query.set('historyOffset', String(options.historyOffset));
  return authorizedGet(
    `/api/requests/${encodeURIComponent(options.requestId)}/workflow?${query.toString()}`
  );
}
