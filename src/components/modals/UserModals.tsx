import * as React from 'react';
import { useState } from 'react';
import { X, UserPlus, Save, UserCheck, ShieldAlert } from 'lucide-react';
import { logActivity, handleFirestoreError, OperationType, updateUserAuthorization, db } from '../../firebase';
import { fetchBackendJson } from '../../lib/api/backendApi';
import { useOrganization } from '../dashboard/OrganizationContext';
import { User, UserRole, UserStatus, PERMISSIONS } from '../../types';
import { BRANDING } from '../../config/branding';
import { hasPermission } from '../../lib/rbac/uiPermissions';
import { cn } from '../../lib/utils';
import { toast } from 'sonner';
import { UserRoleSelect } from '../shared/UserRoleSelect';
import { maybeSyncUserToGovernance } from '../../lib/admin/userRoleGovernance';

export function AddUserModal({ onClose, currentUser }: { onClose: () => void, currentUser: User }) {
  const { activeOrgId } = useOrganization();
  const [formData, setFormData] = useState({
    name: '',
    username: '',
    email: '',
    role: 'DataEntry' as UserRole,
    permissions: [] as string[]
  });
  const [loading, setLoading] = useState(false);

  const PERMISSION_LABELS: { [key: string]: string } = {
    [PERMISSIONS.MANAGE_USERS]: 'إدارة المستخدمين',
    [PERMISSIONS.VIEW_BENEFICIARIES]: 'عرض المستفيدين',
    [PERMISSIONS.EDIT_BENEFICIARIES]: 'إضافة وتعديل المستفيدين',
    [PERMISSIONS.DELETE_BENEFICIARIES]: 'حذف المستفيدين',
    [PERMISSIONS.CREATE_AID_REQUESTS]: 'تقديم طلبات المساعدة',
    [PERMISSIONS.APPROVE_INSPECTION]: 'اعتماد مرحلة البحث الاجتماعي',
    [PERMISSIONS.APPROVE_FINANCE]: 'اعتماد مرحلة الصرف المالي',
    [PERMISSIONS.MANAGE_BUDGET]: 'إدارة الميزانية والمصروفات',
    [PERMISSIONS.VIEW_REPORTS]: 'عرض التقارير المالية',
    [PERMISSIONS.MANAGE_DOCUMENTS]: 'إدارة الملفات والوثائق',
    [PERMISSIONS.MANAGE_MEETINGS]: 'إدارة الاجتماعات',
    [PERMISSIONS.SEND_MESSAGES]: 'إرسال المراسلات الرسمية'
  };

  const togglePermission = (perm: string) => {
    setFormData(prev => ({
      ...prev,
      permissions: prev.permissions.includes(perm)
        ? prev.permissions.filter(p => p !== perm)
        : [...prev.permissions, perm]
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name || !formData.email) return;
    if (!activeOrgId) {
      toast.error('تعذر تحديد المؤسسة النشطة. أعد تحميل الصفحة ثم حاول مرة أخرى.');
      return;
    }
    setLoading(true);

    try {
      const result = await fetchBackendJson<{ pendingApproval?: boolean; error?: string }>(
        '/api/admin/users',
        {
          method: 'POST',
          body: JSON.stringify({
            name: formData.name,
            username: formData.username.trim() || formData.email.split('@')[0],
            email: formData.email.toLowerCase().trim(),
            role: formData.role,
            permissions: formData.permissions,
            organizationId: activeOrgId,
            branchId: 'main_branch'
          })
        },
        { forceRefresh: true }
      );

      await logActivity(currentUser.uid, 'إضافة مستخدم جديد', `تمت إضافة مستخدم جديد: ${formData.name} (${formData.email}) بدور ${formData.role} وصلاحيات مخصصة`);
      toast.success('تم إنشاء المستخدم في Firebase Auth وFirestore. استخدم رابط إعادة تعيين كلمة المرور المرسل/المسجل لإعداد كلمة المرور.');
      if (result.pendingApproval) {
        toast.info(
          'الصلاحيات الحساسة اللي حددتها (زي إدارة الشؤون المالية أو اعتماد الصرف) محتاجة موافقة مسؤول آخر قبل ما تتفعّل — هتلاقيها في قائمة "طلبات بانتظار الاعتماد".'
        );
      }
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'فشل إنشاء المستخدم');
      handleFirestoreError(err, OperationType.CREATE, 'users');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-2 sm:p-4 overflow-y-auto" id="addUserModalOverlay">
      <div className="bg-white rounded-3xl shadow-2xl w-full max-w-2xl overflow-hidden my-auto max-h-[98vh] flex flex-col" id="addUserModalContainer">
        <div className="p-6 border-b border-slate-100 flex items-center justify-between bg-slate-50">
          <h3 className="text-2xl font-black text-slate-900">إضافة مستخدم جديد</h3>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600 focus:outline-none"><X className="w-6 h-6" /></button>
        </div>
        <form onSubmit={handleSubmit} className="p-8 space-y-6 overflow-y-auto">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-4">
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-500">الاسم الكامل</label>
                <input 
                  type="text" 
                  required
                  className="w-full px-4 py-3 bg-slate-50 rounded-xl border-none focus:ring-2 focus:ring-emerald-500"
                  value={formData.name}
                  onChange={e => setFormData({...formData, name: e.target.value})}
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-500">اسم المستخدم</label>
                <input 
                  type="text" 
                  className="w-full px-4 py-3 bg-slate-50 rounded-xl border-none focus:ring-2 focus:ring-emerald-500"
                  value={formData.username}
                  onChange={e => setFormData({...formData, username: e.target.value})}
                  placeholder="سيتم استنتاجه من البريد إذا تركته فارغاً"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-500">البريد الإلكتروني</label>
                <input 
                  type="email" 
                  required
                  className="w-full px-4 py-3 bg-slate-50 rounded-xl border-none focus:ring-2 focus:ring-emerald-500"
                  value={formData.email}
                  onChange={e => setFormData({...formData, email: e.target.value})}
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-500">الدور الأساسي</label>
                <UserRoleSelect
                  className="w-full px-4 py-3 bg-slate-50 rounded-xl border-none focus:ring-2 focus:ring-emerald-500"
                  value={formData.role}
                  showEnglishHint
                  onChange={role => setFormData({ ...formData, role: role as UserRole })}
                />
              </div>
            </div>

            <div className="space-y-3">
              <label className="text-xs font-bold text-slate-500 block">الصلاحيات المخصصة</label>
              <div className="space-y-2 max-h-[300px] overflow-y-auto p-2 bg-slate-50 rounded-xl border border-slate-100">
                {Object.entries(PERMISSION_LABELS).map(([key, label]) => (
                  <label key={key} className="flex items-center gap-3 p-2 hover:bg-white rounded-lg cursor-pointer transition-colors border border-transparent hover:border-slate-200">
                    <input 
                      type="checkbox"
                      checked={formData.permissions.includes(key)}
                      onChange={() => togglePermission(key)}
                      className="w-4 h-4 text-emerald-600 rounded focus:ring-emerald-500"
                    />
                    <span className="text-sm font-bold text-slate-700">{label}</span>
                  </label>
                ))}
              </div>
            </div>
          </div>

          <div className="pt-4">
            <button 
              type="submit" 
              disabled={loading}
              className="w-full bg-emerald-600 text-white py-4 rounded-xl font-bold hover:bg-emerald-700 transition-all shadow-lg shadow-emerald-100 disabled:opacity-50 flex items-center justify-center gap-2"
            >
              <UserPlus className="w-5 h-5" />
              <span>{loading ? 'جاري الإضافة...' : 'إضافة المستخدم'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

const USER_STATUS_LABELS: Record<UserStatus, string> = {
  Pending: 'بانتظار الموافقة',
  Approved: 'نشط (معتمد)',
  Rejected: 'معطل / مرفوض'
};

export function EditUserModal({ user, onClose, currentUser }: { user: User, onClose: () => void, currentUser: User }) {
  const { activeOrgId } = useOrganization();
  const initialStatus: UserStatus = user.status === 'Approved' || user.status === 'Rejected' ? user.status : 'Pending';
  const [formData, setFormData] = useState({
    name: user.name,
    username: user.username || '',
    email: user.email,
    role: user.role,
    permissions: user.permissions || [],
    status: initialStatus
  });
  const [loading, setLoading] = useState(false);
  const canManageUsers = hasPermission(currentUser, PERMISSIONS.MANAGE_USERS);
  const originallyPending = initialStatus === 'Pending';

  const PERMISSION_LABELS: { [key: string]: string } = {
    [PERMISSIONS.MANAGE_USERS]: 'إدارة المستخدمين',
    [PERMISSIONS.VIEW_BENEFICIARIES]: 'عرض المستفيدين',
    [PERMISSIONS.EDIT_BENEFICIARIES]: 'إضافة وتعديل المستفيدين',
    [PERMISSIONS.DELETE_BENEFICIARIES]: 'حذف المستفيدين',
    [PERMISSIONS.CREATE_AID_REQUESTS]: 'تقديم طلبات المساعدة',
    [PERMISSIONS.APPROVE_INSPECTION]: 'اعتماد مرحلة البحث الاجتماعي',
    [PERMISSIONS.APPROVE_FINANCE]: 'اعتماد مرحلة الصرف المالي',
    [PERMISSIONS.MANAGE_BUDGET]: 'إدارة الميزانية والمصروفات',
    [PERMISSIONS.VIEW_REPORTS]: 'عرض التقارير المالية',
    [PERMISSIONS.MANAGE_DOCUMENTS]: 'إدارة الملفات والوثائق',
    [PERMISSIONS.MANAGE_MEETINGS]: 'إدارة الاجتماعات',
    [PERMISSIONS.SEND_MESSAGES]: 'إرسال المراسلات الرسمية'
  };

  const togglePermission = (perm: string) => {
    setFormData(prev => ({
      ...prev,
      permissions: prev.permissions.includes(perm)
        ? prev.permissions.filter(p => p !== perm)
        : [...prev.permissions, perm]
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      const resolvedOrganizationId = user.organizationId || activeOrgId || BRANDING.legacyOrgId;
      const authResult = await updateUserAuthorization(user.uid, {
        name: formData.name,
        username: formData.username,
        email: formData.email.toLowerCase().trim(),
        role: formData.role,
        permissions: formData.permissions,
        organizationId: resolvedOrganizationId,
        status: formData.status
      });

      if (formData.status === 'Approved') {
        try {
          await maybeSyncUserToGovernance(
            {
              uid: user.uid,
              name: formData.name,
              email: formData.email.toLowerCase().trim(),
              phone: user.phone,
              role: formData.role,
              status: formData.status,
              createdAt: user.createdAt,
              organizationId: resolvedOrganizationId || user.organizationId
            },
            db
          );
        } catch (syncErr) {
          console.error('Governance sync failed:', syncErr);
          toast.warning('تم حفظ المستخدم لكن فشلت المزامنة مع الهيكل الإداري');
        }
      }

      const statusChanged = formData.status !== initialStatus;
      const activityLabel = statusChanged
        ? formData.status === 'Approved'
          ? 'اعتماد مستخدم'
          : formData.status === 'Rejected'
            ? 'رفض مستخدم'
            : 'تعديل بيانات مستخدم'
        : 'تعديل بيانات مستخدم';
      const activityDetail = statusChanged
        ? `تم ${formData.status === 'Approved' ? 'اعتماد' : formData.status === 'Rejected' ? 'رفض' : 'تحديث حالة'} حساب المستخدم: ${formData.name} (${formData.email})`
        : `تم تعديل بيانات وصلاحيات المستخدم: ${formData.name} (${formData.email})`;
      await logActivity(currentUser.uid, activityLabel, activityDetail);
      toast.success(
        statusChanged && formData.status === 'Approved'
          ? 'تم اعتماد المستخدم وتفعيل حسابه'
          : statusChanged && formData.status === 'Rejected'
            ? 'تم رفض حساب المستخدم'
            : 'تم حفظ التعديلات بنجاح'
      );
      if (authResult.pendingApproval) {
        toast.info(
          'الصلاحيات الحساسة اللي حددتها (زي إدارة الشؤون المالية أو اعتماد الصرف) محتاجة موافقة مسؤول آخر قبل ما تتفعّل — هتلاقيها في قائمة "طلبات بانتظار الاعتماد".'
        );
      }
      onClose();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, 'users');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-2 sm:p-4 overflow-y-auto" id="editUserModalOverlay">
      <div className="bg-white rounded-3xl shadow-2xl w-full max-w-2xl overflow-hidden my-auto max-h-[98vh] flex flex-col" id="editUserModalContainer">
        <div className="p-6 border-b border-slate-100 flex items-center justify-between bg-slate-50">
          <h3 className="text-2xl font-black text-slate-900">تعديل بيانات وصلاحيات المستخدم</h3>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600 focus:outline-none"><X className="w-6 h-6" /></button>
        </div>
        <form onSubmit={handleSubmit} className="p-8 space-y-6 overflow-y-auto">
          {canManageUsers && user.uid !== currentUser.uid && (
            <div className={cn(
              "rounded-2xl border p-5 space-y-4",
              originallyPending ? "border-amber-200 bg-amber-50" : "border-slate-200 bg-slate-50"
            )}>
              <div className="flex items-start gap-3">
                <div className={cn(
                  "p-2 rounded-xl shrink-0",
                  originallyPending ? "bg-amber-100 text-amber-700" : "bg-slate-200 text-slate-600"
                )}>
                  {originallyPending ? <UserCheck className="w-5 h-5" /> : <ShieldAlert className="w-5 h-5" />}
                </div>
                <div className="flex-1 space-y-3">
                  <div>
                    <p className="font-black text-slate-900">
                      {originallyPending ? 'حساب بانتظار الموافقة' : 'حالة الحساب'}
                    </p>
                    <p className="text-xs font-bold text-slate-500 mt-1">
                      {originallyPending
                        ? 'يمكنك اعتماد المستخدم أو رفض طلب الانضمام قبل حفظ باقي التعديلات.'
                        : 'يمكنك تغيير حالة تفعيل الحساب من القائمة أدناه.'}
                    </p>
                  </div>
                  {originallyPending ? (
                    formData.status === 'Pending' ? (
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => setFormData(prev => ({ ...prev, status: 'Approved' }))}
                          className="bg-emerald-600 text-white px-5 py-2.5 rounded-xl font-bold hover:bg-emerald-700 transition-all"
                        >
                          اعتماد / الموافقة
                        </button>
                        <button
                          type="button"
                          onClick={() => setFormData(prev => ({ ...prev, status: 'Rejected' }))}
                          className="px-5 py-2.5 text-red-600 font-bold hover:bg-red-50 rounded-xl transition-colors border border-red-100"
                        >
                          رفض الطلب
                        </button>
                      </div>
                    ) : (
                      <div className="space-y-2">
                        <p className="text-xs font-bold text-emerald-700">
                          {formData.status === 'Approved'
                            ? 'سيتم اعتماد الحساب عند حفظ التعديلات.'
                            : 'سيتم رفض الحساب عند حفظ التعديلات.'}
                        </p>
                        <button
                          type="button"
                          onClick={() => setFormData(prev => ({ ...prev, status: 'Pending' }))}
                          className="text-xs font-bold text-slate-500 hover:text-slate-700 underline"
                        >
                          إلغاء القرار
                        </button>
                      </div>
                    )
                  ) : (
                    <select
                      className="w-full max-w-xs px-4 py-3 bg-white rounded-xl border border-slate-200 focus:ring-2 focus:ring-emerald-500 text-sm font-bold"
                      value={formData.status}
                      onChange={e => setFormData(prev => ({ ...prev, status: e.target.value as UserStatus }))}
                    >
                      {(Object.entries(USER_STATUS_LABELS) as [UserStatus, string][]).map(([value, label]) => (
                        <option key={value} value={value}>{label}</option>
                      ))}
                    </select>
                  )}
                </div>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-4">
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-500">الاسم الكامل</label>
                <input 
                  type="text" 
                  required
                  className="w-full px-4 py-3 bg-slate-50 rounded-xl border-none focus:ring-2 focus:ring-emerald-500"
                  value={formData.name}
                  onChange={e => setFormData({...formData, name: e.target.value})}
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-500">اسم المستخدم</label>
                <input 
                  type="text" 
                  className="w-full px-4 py-3 bg-slate-50 rounded-xl border-none focus:ring-2 focus:ring-emerald-500"
                  value={formData.username}
                  onChange={e => setFormData({...formData, username: e.target.value})}
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-500">البريد الإلكتروني</label>
                <input 
                  type="email" 
                  required
                  className="w-full px-4 py-3 bg-slate-50 rounded-xl border-none focus:ring-2 focus:ring-emerald-500"
                  value={formData.email}
                  onChange={e => setFormData({...formData, email: e.target.value})}
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-500">الدور الأساسي (تلقائي الصلاحيات)</label>
                <UserRoleSelect
                  className="w-full px-4 py-3 bg-slate-50 rounded-xl border-none focus:ring-2 focus:ring-emerald-500"
                  value={formData.role}
                  showEnglishHint
                  onChange={role => setFormData({ ...formData, role: role as UserRole })}
                />
              </div>
            </div>

            <div className="space-y-3">
              <label className="text-xs font-bold text-slate-500 block">الصلاحيات المخصصة (إضافية على الدور)</label>
              <div className="space-y-2 max-h-[300px] overflow-y-auto p-2 bg-slate-50 rounded-xl border border-slate-100">
                {Object.entries(PERMISSION_LABELS).map(([key, label]) => (
                  <label key={key} className="flex items-center gap-3 p-2 hover:bg-white rounded-lg cursor-pointer transition-colors border border-transparent hover:border-slate-200">
                    <input 
                      type="checkbox"
                      checked={formData.permissions.includes(key)}
                      onChange={() => togglePermission(key)}
                      className="w-4 h-4 text-emerald-600 rounded focus:ring-emerald-500"
                    />
                    <span className="text-sm font-bold text-slate-700">{label}</span>
                  </label>
                ))}
              </div>
              <p className="text-[10px] text-slate-400 font-bold leading-relaxed px-1">
                * ملاحظة: الصلاحيات المختارة هنا يتم إضافتها إلى الصلاحيات الافتراضية للدور المختار. مدير النظام يمتلك كافة الصلاحيات دائماً.
              </p>
            </div>
          </div>

          <div className="pt-4">
            <button 
              type="submit" 
              disabled={loading}
              className="w-full bg-emerald-600 text-white py-4 rounded-xl font-bold hover:bg-emerald-700 transition-all shadow-lg shadow-emerald-100 disabled:opacity-50 flex items-center justify-center gap-2"
            >
              <Save className="w-5 h-5" />
              <span>{loading ? 'جاري الحفظ...' : 'حفظ التعديلات'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
