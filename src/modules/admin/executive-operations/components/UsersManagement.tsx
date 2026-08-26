import { useState } from 'react';
import { UserPlus, Users, Shield, ShieldAlert, Settings, Trash2, Mail } from 'lucide-react';
import { toast } from 'sonner';
import { User, UserRole, PERMISSIONS } from '../../../../types';
import { BRANDING } from '../../../../config/branding';
import { useOrganization } from '../../../../components/dashboard/OrganizationContext';
import { useEnterpriseStore } from '../../../store/useEnterpriseStore';
import {
  updateUserAuthorization,
  deleteUserAccount,
  logActivity,
  handleFirestoreError,
  OperationType,
  db
} from '../../../../firebase';
import { hasPermission } from '../../../../lib/rbac/uiPermissions';
import { cn, formatDate } from '../../../../lib/utils';
import { AddUserModal, EditUserModal } from '../../../../components/modals/UserModals';
import { EmailTemplatesModal } from '../../../../components/modals/EmailTemplatesModal';
import { ConfirmModal } from '../../../../components/shared/ConfirmModal';
import { UserRoleSelect } from '../../../../components/shared/UserRoleSelect';
import { AlertModal } from './AlertModal';
import { PendingAuthorizationRequestsPanel } from './PendingAuthorizationRequestsPanel';
import {
  maybeSyncUserToGovernance
} from '../../../../lib/admin/userRoleGovernance';

export function UsersManagement({ 
  theme = 'emerald',
  users, 
  currentUser 
}: { 
  theme?: string,
  users: User[], 
  currentUser: User | null
}) {
  if (!currentUser) {
    return (
      <div className="rounded-3xl border border-slate-100 bg-white p-8 text-center text-slate-500 font-bold">
        جاري تحميل بيانات المستخدم...
      </div>
    );
  }

  const styles = {
    emerald: {
      accent: "text-emerald-700 bg-emerald-50 ring-emerald-100",
      accentText: "text-emerald-600",
      accentBg: "bg-emerald-600",
      button: "bg-emerald-600 hover:bg-emerald-700 shadow-emerald-100",
      inputFocus: "focus:ring-emerald-500",
      icon: "text-emerald-500"
    },
    professional: {
      accent: "text-blue-700 bg-blue-50 ring-blue-100",
      accentText: "text-blue-600",
      accentBg: "bg-blue-600",
      button: "bg-blue-600 hover:bg-blue-700 shadow-blue-100",
      inputFocus: "focus:ring-blue-500",
      icon: "text-blue-500"
    },
    warm: {
      accent: "text-amber-700 bg-amber-50 ring-amber-100",
      accentText: "text-amber-600",
      accentBg: "bg-amber-600",
      button: "bg-amber-600 hover:bg-amber-700 shadow-amber-100",
      inputFocus: "focus:ring-amber-500",
      icon: "text-amber-600"
    }
  };

  const currentStyle = styles[theme as keyof typeof styles] || styles.emerald;
  const { activeOrgId } = useOrganization();
  const boardDecisions = useEnterpriseStore(state => state.boardDecisions);
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<{ id: string, name: string } | null>(null);
  const [alert, setAlert] = useState<{ title: string, message: string } | null>(null);
  const [emailTemplateUser, setEmailTemplateUser] = useState<User | null>(null);
  const canManageUsers = hasPermission(currentUser, PERMISSIONS.MANAGE_USERS);

  const syncApprovedUser = async (user: User, overrides?: Partial<User>) => {
    const merged = { ...user, ...overrides };
    if (merged.status !== 'Approved') return;
    try {
      const result = await maybeSyncUserToGovernance(merged, db);
      if (result && !result.skipped && result.actions.length > 0) {
        toast.success('تمت مزامنة المستخدم مع الهيكل الإداري / مجلس الإدارة');
      }
    } catch (syncErr) {
      console.error('Governance sync failed:', syncErr);
      toast.warning('تم حفظ المستخدم لكن فشلت المزامنة مع الهيكل الإداري');
    }
  };

  const handleUpdateRole = async (userId: string, newRole: UserRole) => {
    if (!currentUser) {
      setAlert({ title: 'تنبيه', message: 'لم يتم تحميل بيانات المستخدم الحالي بعد' });
      return;
    }
    if (!hasPermission(currentUser, PERMISSIONS.MANAGE_USERS)) {
      setAlert({ title: 'تنبيه', message: 'ليس لديك صلاحية تعديل أدوار المستخدمين' });
      return;
    }
    try {
      const targetUser = users.find(item => item.uid === userId);
      if (!targetUser) throw new Error('المستخدم المستهدف غير موجود.');
      await updateUserAuthorization(userId, {
        role: newRole,
        permissions: targetUser.permissions || [],
        organizationId: targetUser.organizationId || activeOrgId || BRANDING.legacyOrgId,
        status: targetUser.status
      });
      if (targetUser.status === 'Approved') {
        await syncApprovedUser(targetUser, { role: newRole });
      }
      await logActivity(currentUser.uid, 'تحديث دور مستخدم', `تم تغيير دور المستخدم ID: ${userId} إلى ${newRole}`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, 'users');
    }
  };

  const handleDeleteUser = async (userId: string, userName: string) => {
    if (!currentUser) {
      setAlert({ title: 'تنبيه', message: 'لم يتم تحميل بيانات المستخدم الحالي بعد' });
      return;
    }
    if (!hasPermission(currentUser, PERMISSIONS.MANAGE_USERS)) {
      setAlert({ title: 'تنبيه', message: 'ليس لديك صلاحية حذف المستخدمين' });
      return;
    }

    try {
      const linkedDecisionCount = boardDecisions.filter(decision => decision.responsibleUserId === userId).length;
      if (linkedDecisionCount > 0) {
        setAlert({ title: 'تنبيه', message: `لا يمكن حذف المستخدم لأنه مسؤول عن ${linkedDecisionCount} قرارات مجلس إدارة داخل المؤسسة الحالية.` });
        return;
      }
      await deleteUserAccount(userId);
      await logActivity(currentUser.uid, 'حذف مستخدم', `تم حذف المستخدم: ${userName} (ID: ${userId}) من المؤسسة ${activeOrgId || 'غير محدد'}`);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, 'users');
    }
  };

  const handleToggleUserStatus = async (targetUser: User) => {
    if (!currentUser) {
      setAlert({ title: 'تنبيه', message: 'لم يتم تحميل بيانات المستخدم الحالي بعد' });
      return;
    }
    if (!hasPermission(currentUser, PERMISSIONS.MANAGE_USERS)) {
      setAlert({ title: 'تنبيه', message: 'ليس لديك صلاحية تعطيل أو إعادة تفعيل الحسابات' });
      return;
    }
    if (targetUser.uid === currentUser.uid) {
      setAlert({ title: 'تنبيه', message: 'لا يمكنك تعطيل حسابك الحالي.' });
      return;
    }

    const nextStatus = targetUser.status === 'Approved' ? 'Rejected' : 'Approved';
    try {
      await updateUserAuthorization(targetUser.uid, {
        role: targetUser.role,
        permissions: targetUser.permissions || [],
        organizationId: targetUser.organizationId || activeOrgId || BRANDING.legacyOrgId,
        status: nextStatus
      });
      if (nextStatus === 'Approved') {
        await syncApprovedUser(targetUser, { status: 'Approved' });
      }
      await logActivity(
        currentUser.uid,
        nextStatus === 'Approved' ? 'إعادة تفعيل حساب' : 'تعطيل حساب',
        `تم ${nextStatus === 'Approved' ? 'إعادة تفعيل' : 'تعطيل'} حساب المستخدم: ${targetUser.name}`
      );
      toast.success(
        nextStatus === 'Approved'
          ? targetUser.status === 'Pending'
            ? 'تم اعتماد الحساب وتفعيله'
            : 'تمت إعادة تفعيل الحساب'
          : 'تم تعطيل الحساب'
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, 'users');
    }
  };

  return (
    <div className="space-y-6">
      {canManageUsers && <PendingAuthorizationRequestsPanel users={users} currentUser={currentUser} />}

      <div className="flex justify-between items-center bg-white p-6 rounded-3xl shadow-sm border border-slate-100">
        <h2 className="text-xl font-bold text-slate-900">إدارة المستخدمين والصلاحيات</h2>
        <button 
          onClick={() => setShowAddModal(true)}
          className={cn("flex items-center gap-2 text-white px-6 py-3 rounded-2xl font-bold transition-all shadow-lg", currentStyle.button)}
        >
          <UserPlus className="w-5 h-5" />
          <span>إضافة مستخدم جديد</span>
        </button>
      </div>

      <div className="bg-white rounded-3xl shadow-sm border border-slate-100 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-right" dir="rtl">
            <thead>
              <tr className="bg-slate-50 text-slate-500 text-sm font-bold">
                <th className="px-6 py-4 whitespace-nowrap">الموظف</th>
                {currentUser.role === 'Admin' && <th className="px-6 py-4 text-xs whitespace-nowrap">اسم المستخدم</th>}
                <th className="px-6 py-4 whitespace-nowrap">البريد الإلكتروني</th>
                <th className="px-6 py-4 whitespace-nowrap">الدور</th>
                <th className="px-6 py-4 whitespace-nowrap">الحالة / النشاط</th>
                <th className="px-6 py-4 whitespace-nowrap">تاريخ الانضمام</th>
                <th className="px-6 py-4 text-center whitespace-nowrap">الإجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {users.map(u => (
                <tr key={u.uid} className="hover:bg-slate-50 transition-colors">
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-3">
                      <div className={cn("w-8 h-8 rounded-full flex items-center justify-center font-bold text-xs", currentStyle.accent)}>
                        {u.name[0]}
                      </div>
                      <span className="font-bold text-slate-900 whitespace-nowrap">{u.name}</span>
                    </div>
                  </td>
                  {currentUser.role === 'Admin' && (
                    <td className="px-6 py-4">
                      <div className="flex flex-col gap-1 min-w-[140px]">
                        <div className="flex items-center gap-2">
                          <Users className="w-3 h-3 text-slate-400" />
                          <span className={cn("text-xs font-mono font-bold", currentStyle.accentText)}>{u.username || u.email?.split('@')[0] || '---'}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <Shield className="w-3 h-3 text-slate-400" />
                          <span className="text-[9px] text-slate-400 font-bold">تدار كلمة المرور عبر Firebase Auth</span>
                        </div>
                      </div>
                    </td>
                  )}
                  <td className="px-6 py-4 text-sm text-slate-600 lowercase">{u.email}</td>
                <td className="px-6 py-4">
                  <UserRoleSelect
                    disabled={currentUser.role !== 'Admin' || u.uid === currentUser.uid}
                    className="bg-slate-100 border-none rounded-lg text-xs font-bold px-3 py-1 focus:ring-2 focus:ring-emerald-500"
                    value={u.role}
                    onChange={newRole => handleUpdateRole(u.uid, newRole as UserRole)}
                  />
                </td>
              <td className="px-6 py-4 text-sm text-slate-500">
                <div className="flex flex-col gap-1 min-w-[130px]">
                  <span className={cn("w-fit rounded-full px-3 py-1 text-[10px] font-black", u.status === 'Approved' ? "bg-emerald-50 text-emerald-700" : u.status === 'Rejected' ? "bg-red-50 text-red-700" : "bg-amber-50 text-amber-700")}>
                    {u.status === 'Approved' ? 'نشط' : u.status === 'Rejected' ? 'معطل' : 'بانتظار الموافقة'}
                  </span>
                  <span className="text-[10px] font-bold text-slate-400">آخر دخول: {(u as any).lastLoginAt ? formatDate((u as any).lastLoginAt) : 'غير مسجل'}</span>
                </div>
              </td>
              <td className="px-6 py-4 text-sm text-slate-500">
                {u.createdAt ? formatDate(u.createdAt) : '---'}
              </td>
              <td className="px-6 py-4">
                <div className="flex items-center gap-2">
                  <button 
                    onClick={() => setEditingUser(u)}
                    className={cn(
                      "p-2 rounded-lg transition-all",
                      u.status === 'Pending'
                        ? "text-amber-500 hover:text-emerald-600 hover:bg-emerald-50"
                        : "text-slate-400 hover:text-emerald-600 hover:bg-emerald-50"
                    )}
                    title={u.status === 'Pending' ? 'تعديل واعتماد المستخدم' : 'تعديل'}
                  >
                    <Settings className="w-5 h-5" />
                  </button>
                  {u.uid !== currentUser.uid && (
                    <button
                      onClick={() => handleToggleUserStatus(u)}
                      className={cn(
                        "p-2 rounded-lg transition-all",
                        u.status === 'Approved' ? "text-slate-400 hover:text-amber-600 hover:bg-amber-50" : "text-slate-400 hover:text-emerald-600 hover:bg-emerald-50"
                      )}
                      title={
                        u.status === 'Approved'
                          ? 'تعطيل الحساب'
                          : u.status === 'Pending'
                            ? 'اعتماد الحساب'
                            : 'إعادة تفعيل الحساب'
                      }
                    >
                      <ShieldAlert className="w-5 h-5" />
                    </button>
                  )}
                  {u.uid !== currentUser.uid && (
                    <button 
                      onClick={() => {
                        if (u.uid === currentUser.uid) {
                          setAlert({ title: 'تنبيه', message: 'لا يمكنك حذف حسابك الخاص' });
                        } else {
                          setConfirmDelete({ id: u.uid, name: u.name });
                        }
                      }}
                      className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-all"
                      title="حذف"
                    >
                      <Trash2 className="w-5 h-5" />
                    </button>
                  )}
                  {canManageUsers && (
                    <button
                      onClick={() => setEmailTemplateUser(u)}
                      className="p-2 text-slate-400 hover:text-sky-600 hover:bg-sky-50 rounded-lg transition-all"
                      title="إرسال رسالة ترحيب يدوياً"
                    >
                      <Mail className="w-5 h-5" />
                    </button>
                  )}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  </div>

      {showAddModal && (
        <AddUserModal 
          onClose={() => setShowAddModal(false)} 
          currentUser={currentUser}
        />
      )}

      {editingUser && (
        <EditUserModal 
          user={editingUser}
          onClose={() => setEditingUser(null)}
          currentUser={currentUser}
        />
      )}

      {emailTemplateUser && (
        <EmailTemplatesModal
          previewUser={emailTemplateUser}
          onClose={() => setEmailTemplateUser(null)}
        />
      )}

      <ConfirmModal 
        isOpen={!!confirmDelete}
        onClose={() => setConfirmDelete(null)}
        onConfirm={() => confirmDelete && handleDeleteUser(confirmDelete.id, confirmDelete.name)}
        title="تأكيد حذف المستخدم"
        message={`هل أنت متأكد من حذف المستخدم "${confirmDelete?.name}"؟`}
      />

      <AlertModal 
        isOpen={!!alert}
        onClose={() => setAlert(null)}
        title={alert?.title || ''}
        message={alert?.message || ''}
      />
    </div>
  );
}