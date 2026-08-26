import { useEffect, useState } from 'react';
import { ShieldAlert } from 'lucide-react';
import { toast } from 'sonner';
import {
  approveAuthorizationRequest,
  auth,
  collection as firestoreCollection,
  db,
  logActivity,
  onSnapshot,
  orderBy,
  query,
  rejectAuthorizationRequest,
  where
} from '../../../../firebase';
import { User } from '../../../../types';
import { useOrganization } from '../../../../components/dashboard/OrganizationContext';
import { formatPermissionLabelsAr } from '@shared/rbac';

type PendingAuthorizationRequest = {
  id: string;
  targetUid: string;
  requestedBy: string;
  role: string;
  pendingSensitivePermissions: string[];
  createdAt: string | null;
};

/**
 * Maker-checker queue for sensitive permission grants (manage_finance,
 * approve_finance, manage_budget, manage_payroll) staged by
 * PATCH /admin/users/:uid/authorization instead of applied immediately.
 * A different manage_users holder — not the requester, not the target user —
 * must approve here before the permission takes effect.
 */
export function PendingAuthorizationRequestsPanel({
  users,
  currentUser
}: {
  users: User[];
  currentUser: User | null;
}) {
  const { activeOrgId } = useOrganization();
  const [requests, setRequests] = useState<PendingAuthorizationRequest[]>([]);
  const [processingId, setProcessingId] = useState<string | null>(null);

  useEffect(() => {
    if (!activeOrgId) return;
    const requestsQuery = query(
      firestoreCollection(db, 'organizations', activeOrgId, 'authorization_change_requests'),
      where('status', '==', 'PendingApproval'),
      orderBy('createdAt', 'desc')
    );
    const unsubscribe = onSnapshot(
      requestsQuery,
      snapshot => {
        setRequests(
          snapshot.docs.map(docSnap => {
            const data = docSnap.data();
            const createdAt = data.createdAt?.toDate ? data.createdAt.toDate().toISOString() : null;
            return {
              id: docSnap.id,
              targetUid: String(data.targetUid || ''),
              requestedBy: String(data.requestedBy || ''),
              role: String(data.role || ''),
              pendingSensitivePermissions: Array.isArray(data.pendingSensitivePermissions)
                ? data.pendingSensitivePermissions.map(String)
                : [],
              createdAt
            };
          })
        );
      },
      err => console.error('Failed to load pending authorization requests:', err)
    );
    return unsubscribe;
  }, [activeOrgId]);

  if (requests.length === 0) return null;

  const displayName = (uid: string) => users.find(item => item.uid === uid)?.name || uid;

  const handleApprove = async (request: PendingAuthorizationRequest) => {
    setProcessingId(request.id);
    try {
      await approveAuthorizationRequest(request.id);
      await logActivity(
        auth.currentUser?.uid || '',
        'اعتماد صلاحيات حساسة',
        `تم اعتماد منح ${formatPermissionLabelsAr(request.pendingSensitivePermissions).join('، ')} للمستخدم ${displayName(request.targetUid)}`
      );
      toast.success('تم اعتماد الصلاحيات وتفعيلها.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'فشل اعتماد الصلاحيات.');
    } finally {
      setProcessingId(null);
    }
  };

  const handleReject = async (request: PendingAuthorizationRequest) => {
    setProcessingId(request.id);
    try {
      await rejectAuthorizationRequest(request.id);
      await logActivity(
        auth.currentUser?.uid || '',
        'رفض صلاحيات حساسة',
        `تم رفض منح ${formatPermissionLabelsAr(request.pendingSensitivePermissions).join('، ')} للمستخدم ${displayName(request.targetUid)}`
      );
      toast.success('تم رفض الطلب.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'فشل رفض الطلب.');
    } finally {
      setProcessingId(null);
    }
  };

  return (
    <div className="rounded-3xl border border-amber-200 bg-amber-50 p-6 space-y-4">
      <div className="flex items-start gap-3">
        <div className="p-2 rounded-xl bg-amber-100 text-amber-700 shrink-0">
          <ShieldAlert className="w-5 h-5" />
        </div>
        <div>
          <p className="font-black text-slate-900">طلبات صلاحيات حساسة بانتظار اعتماد مسؤول آخر</p>
          <p className="text-xs font-bold text-slate-500 mt-1">
            صلاحيات مثل إدارة الشؤون المالية أو اعتماد الصرف لا تُفعَّل مباشرة — لازم مسؤول غير مُقدِّم الطلب وغير المستفيد منه يعتمدها.
          </p>
        </div>
      </div>

      <div className="space-y-3">
        {requests.map(request => {
          const isSelfInvolved =
            !!currentUser && (currentUser.uid === request.requestedBy || currentUser.uid === request.targetUid);
          return (
            <div
              key={request.id}
              className="bg-white p-5 rounded-2xl border border-amber-100 flex flex-col md:flex-row md:items-center md:justify-between gap-4"
            >
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-bold text-slate-900">{displayName(request.targetUid)}</span>
                  <span className="bg-slate-50 px-2 py-0.5 rounded-full text-[10px] font-black text-slate-500">
                    {request.role}
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {formatPermissionLabelsAr(request.pendingSensitivePermissions).map(label => (
                    <span
                      key={label}
                      className="bg-amber-100 text-amber-800 px-2 py-0.5 rounded-full text-[10px] font-black"
                    >
                      {label}
                    </span>
                  ))}
                </div>
                <p className="text-[10px] font-bold text-slate-400">
                  طالب الصلاحية: {displayName(request.requestedBy)}
                </p>
                {isSelfInvolved && (
                  <p className="text-[10px] font-bold text-red-500">
                    لا يمكنك اعتماد هذا الطلب — أنت الطالب أو المستفيد منه، يلزم مسؤول آخر.
                  </p>
                )}
              </div>
              <div className="flex gap-2 shrink-0">
                <button
                  type="button"
                  disabled={isSelfInvolved || processingId === request.id}
                  onClick={() => handleReject(request)}
                  className="px-4 py-2 text-red-600 font-bold hover:bg-red-50 rounded-xl transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  رفض
                </button>
                <button
                  type="button"
                  disabled={isSelfInvolved || processingId === request.id}
                  onClick={() => handleApprove(request)}
                  className="bg-emerald-600 text-white px-6 py-2 rounded-xl font-bold hover:bg-emerald-700 transition-all disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  {processingId === request.id ? 'جاري التنفيذ...' : 'اعتماد'}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
