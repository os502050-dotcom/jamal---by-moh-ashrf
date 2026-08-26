import { useEffect, useState } from 'react';
import { Users } from 'lucide-react';
import {
  auth,
  collection as firestoreCollection,
  db,
  getDocs,
  logActivity,
  updateUserAuthorization
} from '../../../../firebase';
import { User, PERMISSIONS } from '../../../../types';
import { BRANDING, normalizeBrandText } from '../../../../config/branding';
import { hasPermission } from '../../../../lib/rbac/uiPermissions';
import { toast } from 'sonner';
import {
  handleFirestoreError,
  OperationType
} from '../../../../firebase';
import { maybeSyncUserToGovernance } from '../../../../lib/admin/userRoleGovernance';
import { useOrganization } from '../../../../components/dashboard/OrganizationContext';

export function UserApprovalPanel({ users }: { users: User[] }) {
  const { activeOrgId } = useOrganization();
  const pendingUsers = users.filter(u => u.status === 'Pending' || !u.status);
  const [orgNames, setOrgNames] = useState<Record<string, string>>({
    [BRANDING.legacyOrgId]: BRANDING.organizationNameAr
  });

  useEffect(() => {
    const fetchOrgs = async () => {
      try {
        const querySnapshot = await getDocs(firestoreCollection(db, 'organizations'));
        const namesMap: Record<string, string> = {};
        querySnapshot.docs.forEach(doc => {
          const data = doc.data();
          const name = data.organizationName || data.branding?.organizationNameAr || doc.id;
          namesMap[doc.id] = normalizeBrandText(name);
        });
        setOrgNames(prev => ({ ...prev, ...namesMap }));
      } catch (err) {
        console.error("Failed to load organizations for approval display:", err);
      }
    };
    fetchOrgs();
  }, []);

  const handleApprove = async (userId: string) => {
    const currentUser = users.find(item => item.uid === auth.currentUser?.uid);
    if (!currentUser || !hasPermission(currentUser, PERMISSIONS.MANAGE_USERS)) {
      toast.error('ليس لديك صلاحية اعتماد المستخدمين');
      return;
    }

    try {
      const targetUser = users.find(item => item.uid === userId);
      if (!targetUser) throw new Error('المستخدم المستهدف غير موجود.');
      await updateUserAuthorization(userId, {
        role: targetUser.role,
        permissions: targetUser.permissions || [],
        organizationId: targetUser.organizationId || activeOrgId || BRANDING.legacyOrgId,
        status: 'Approved'
      });
      try {
        await maybeSyncUserToGovernance({ ...targetUser, status: 'Approved' }, db);
        toast.success('تم اعتماد المستخدم ومزامنته مع الهيكل الإداري');
      } catch (syncErr) {
        console.error('Governance sync failed:', syncErr);
        toast.warning('تم اعتماد المستخدم لكن فشلت المزامنة مع الهيكل الإداري');
      }
      await logActivity(auth.currentUser?.uid || '', 'موافقة مستخدم', `تم تفعيل حساب المستخدم ${userId}`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, 'users');
    }
  };

  const handleReject = async (userId: string) => {
    const currentUser = users.find(item => item.uid === auth.currentUser?.uid);
    if (!currentUser || !hasPermission(currentUser, PERMISSIONS.MANAGE_USERS)) {
      toast.error('ليس لديك صلاحية رفض المستخدمين');
      return;
    }

    try {
      const targetUser = users.find(item => item.uid === userId);
      if (!targetUser) throw new Error('المستخدم المستهدف غير موجود.');
      await updateUserAuthorization(userId, {
        role: targetUser.role,
        permissions: targetUser.permissions || [],
        organizationId: targetUser.organizationId || activeOrgId || BRANDING.legacyOrgId,
        status: 'Rejected'
      });
      await logActivity(auth.currentUser?.uid || '', 'رفض مستخدم', `تم رفض حساب المستخدم ${userId}`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, 'users');
    }
  };

  if (pendingUsers.length === 0) {
    return (
      <div className="bg-white p-8 rounded-3xl border border-slate-100 shadow-sm text-center">
        <div className="w-16 h-16 bg-slate-50 text-slate-300 rounded-full flex items-center justify-center mx-auto mb-4">
          <Users className="w-8 h-8" />
        </div>
        <p className="text-slate-500 font-bold">لا يوجد طلبات انضمام قيد الانتظار حالياً</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {pendingUsers.map(u => (
        <div key={u.uid} className="bg-white p-6 rounded-3xl border border-slate-100 shadow-sm flex items-center justify-between">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 bg-slate-100 rounded-xl flex items-center justify-center text-slate-400 font-bold">
              {u.name.substring(0, 1)}
            </div>
            <div>
              <p className="font-bold text-slate-900">{u.name}</p>
              <div className="flex flex-col gap-1 text-xs text-slate-500 mt-1">
                <div className="flex gap-2">
                  <span className="bg-slate-50 px-2 py-0.5 rounded-full font-bold">{u.role}</span>
                  <span>{u.username || u.email}</span>
                </div>
                {u.organizationId && (
                  <div className="flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400 font-black mt-1">
                    <span className="bg-emerald-50 dark:bg-emerald-950/40 px-2 py-0.5 rounded-full text-[10px]">
                      الجهة المطلوبة: {orgNames[u.organizationId] || u.organizationId}
                    </span>
                  </div>
                )}
              </div>
            </div>
          </div>
          <div className="flex gap-2">
            <button 
              onClick={() => handleReject(u.uid)}
              className="px-4 py-2 text-red-600 font-bold hover:bg-red-50 rounded-xl transition-colors"
            >
              رفض
            </button>
            <button 
              onClick={() => handleApprove(u.uid)}
              className="bg-emerald-600 text-white px-6 py-2 rounded-xl font-bold hover:bg-emerald-700 transition-all"
            >
              موافقة وتفعيل
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}