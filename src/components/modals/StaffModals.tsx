import * as React from 'react';
import { useState, useEffect } from 'react';
import { X, UserPlus, Edit2, DollarSign } from 'lucide-react';
import { createStaffPayment } from '../../lib/finance/staffPayments';
import { generateFinancialIdempotencyKey } from '../../lib/finance/transactions';
import { db, doc, collection, setDoc, updateDoc, logActivity, handleFirestoreError, OperationType } from '../../firebase';
import { StaffMember, User, PERMISSIONS } from '../../types';
import { toast } from 'sonner';
import { hasPermission } from '../../lib/rbac/uiPermissions';
import { ProfilePhotoField } from '../shared/ProfilePhotoField';
import { deleteProfilePhoto, uploadProfilePhoto } from '../../lib/storage/profilePhotoUpload';
import {
  egpInputFromPiasters,
  formatEgpFromPiasters,
  MONEY_INPUT_STEP,
  parseEgpInputToPiasters,
  readSalaryPiasters
} from '../../lib/finance/money';
import { StaffPositionSelect } from '../shared/StaffPositionSelect';
import { normalizeStaffJobTitle } from '../../constants/staffJobTitles';

const getActiveOrgId = () => {
  const orgId = typeof window !== 'undefined' ? localStorage.getItem('active_org_id')?.trim() : '';
  if (!orgId) {
    throw new Error('organizationId is required for staff writes.');
  }
  return orgId;
};

const getOrgDoc = (collName: string, docId?: string) => {
  const orgId = getActiveOrgId();
  if (docId) {
    return doc(db, 'organizations', orgId, collName, docId);
  }
  return doc(collection(db, 'organizations', orgId, collName));
};

const getOrgCollection = (collName: string) => {
  const orgId = getActiveOrgId();
  return collection(db, 'organizations', orgId, collName);
};

const canManageUsers = (user: User) => hasPermission(user, PERMISSIONS.MANAGE_USERS);
const canManageBudget = (user: User) =>
  hasPermission(user, PERMISSIONS.MANAGE_BUDGET) || hasPermission(user, PERMISSIONS.MANAGE_PAYROLL);

export function AddStaffModal({ onClose, user }: { onClose: () => void, user: User }) {
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [formData, setFormData] = useState({
    name: '',
    position: '',
    nationalId: '',
    phone: '',
    salaryEgp: ''
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageUsers(user)) {
      toast.error('ليس لديك صلاحية إضافة الموظفين');
      return;
    }

    let salaryPiasters = 0;
    try {
      salaryPiasters = parseEgpInputToPiasters(formData.salaryEgp, { allowZero: true });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'الراتب الأساسي غير صالح.');
      return;
    }

    if (!formData.position.trim()) {
      toast.error('يرجى اختيار المسمى الوظيفي');
      return;
    }
    const position = normalizeStaffJobTitle(formData.position) ?? formData.position.trim();

    try {
      const staffRef = getOrgDoc('staffMembers');
      const staffId = staffRef.id;
      let photoUrl = '';
      let photoStoragePath = '';
      if (photoFile) {
        const organizationId = getActiveOrgId();
        const uploaded = await uploadProfilePhoto({
          organizationId,
          collection: 'staffMembers',
          recordId: staffId,
          file: photoFile
        });
        photoUrl = uploaded.photoUrl;
        photoStoragePath = uploaded.photoStoragePath;
      }
      const newStaff: StaffMember = {
        id: staffId,
        name: formData.name,
        position,
        nationalId: formData.nationalId,
        phone: formData.phone,
        salaryPiasters,
        isActive: true,
        createdAt: new Date().toISOString(),
        photoUrl,
        photoStoragePath
      };
      await setDoc(staffRef, newStaff);
      
      await logActivity(user.uid, 'إضافة موظف جديد', `تم إضافة الموظف: ${formData.name}`);
      toast.success('تم إضافة الموظف بنجاح');
      onClose();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'staffMembers');
    }
  };

  return (
    <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4 sm:p-6 overflow-y-auto" dir="rtl">
      <div className="bg-white rounded-[2.5rem] w-full max-w-lg shadow-2xl relative overflow-hidden my-auto max-h-[95vh] flex flex-col">
        <div className="p-8 border-b border-slate-50 bg-slate-50/50 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <UserPlus className="w-6 h-6 text-emerald-600" />
            <h3 className="text-xl font-black text-slate-900">إضافة موظف جديد</h3>
          </div>
          <button onClick={onClose} className="p-3 text-slate-400 hover:bg-slate-100 rounded-2xl transition-all">
            <X className="w-5 h-5" />
          </button>
        </div>
        <form onSubmit={handleSubmit} className="p-8 space-y-6 overflow-y-auto">
          <ProfilePhotoField name={formData.name} onFileSelect={setPhotoFile} />
          <div className="space-y-4">
            <div className="space-y-2">
              <label className="text-sm font-black text-slate-700">اسم الموظف</label>
              <input 
                required
                type="text" 
                value={formData.name}
                onChange={e => setFormData(p => ({ ...p, name: e.target.value }))}
                className="w-full px-5 py-4 bg-slate-50 border border-slate-100 rounded-2xl font-bold focus:ring-2 focus:ring-emerald-500 outline-none transition-all"
                placeholder="أدخل الاسم الرباعي"
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-black text-slate-700">المسمى الوظيفي</label>
              <StaffPositionSelect
                required
                value={formData.position}
                onChange={position => setFormData(p => ({ ...p, position }))}
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="text-sm font-black text-slate-700">الرقم القومي</label>
                <input 
                  required
                  type="text" 
                  maxLength={14}
                  value={formData.nationalId}
                  onChange={e => setFormData(p => ({ ...p, nationalId: e.target.value }))}
                  className="w-full px-5 py-4 bg-slate-50 border border-slate-100 rounded-2xl font-bold focus:ring-2 focus:ring-emerald-500 outline-none transition-all"
                />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-black text-slate-700">رقم الهاتف</label>
                <input 
                  required
                  type="tel" 
                  value={formData.phone}
                  onChange={e => setFormData(p => ({ ...p, phone: e.target.value }))}
                  className="w-full px-5 py-4 bg-slate-50 border border-slate-100 rounded-2xl font-bold focus:ring-2 focus:ring-emerald-500 outline-none transition-all"
                />
              </div>
            </div>
            <div className="space-y-2">
              <label className="text-sm font-black text-slate-700">الراتب الأساسي (ج.م) (اختياري — للمتطوعين)</label>
              <input 
                type="number"
                min="0"
                step={MONEY_INPUT_STEP}
                value={formData.salaryEgp}
                onChange={e => setFormData(p => ({ ...p, salaryEgp: e.target.value }))}
                className="w-full px-5 py-4 bg-slate-50 border border-slate-100 rounded-2xl font-bold focus:ring-2 focus:ring-emerald-500 outline-none transition-all"
                placeholder="اتركه فارغاً للمتطوعين"
              />
            </div>
          </div>
          <div className="flex gap-4 pt-4">
            <button
              type="submit"
              className="flex-1 bg-emerald-600 text-white py-4 rounded-2xl font-black hover:bg-emerald-700 transition-all shadow-lg shadow-emerald-100"
            >
              حفظ الموظف
            </button>
            <button
              type="button"
              onClick={onClose}
              className="flex-1 bg-slate-100 text-slate-600 py-4 rounded-2xl font-black hover:bg-slate-200 transition-all"
            >
              إلغاء
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function EditStaffModal({ staff, onClose, user }: { staff: StaffMember, onClose: () => void, user: User }) {
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [formData, setFormData] = useState({
    name: staff.name,
    position: staff.position,
    nationalId: staff.nationalId,
    phone: staff.phone,
    salaryEgp: egpInputFromPiasters(readSalaryPiasters(staff)),
    isActive: staff.isActive
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageUsers(user)) {
      toast.error('ليس لديك صلاحية تعديل بيانات الموظفين');
      return;
    }

    let salaryPiasters = 0;
    try {
      salaryPiasters = parseEgpInputToPiasters(formData.salaryEgp, { allowZero: true });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'الراتب الأساسي غير صالح.');
      return;
    }

    if (!formData.position.trim()) {
      toast.error('يرجى اختيار المسمى الوظيفي');
      return;
    }
    const position = normalizeStaffJobTitle(formData.position) ?? formData.position.trim();

    try {
      let photoUrl = staff.photoUrl || '';
      let photoStoragePath = staff.photoStoragePath || '';
      if (photoFile) {
        const organizationId = getActiveOrgId();
        if (staff.photoStoragePath) {
          await deleteProfilePhoto(staff.photoStoragePath);
        }
        const uploaded = await uploadProfilePhoto({
          organizationId,
          collection: 'staffMembers',
          recordId: staff.id,
          file: photoFile
        });
        photoUrl = uploaded.photoUrl;
        photoStoragePath = uploaded.photoStoragePath;
      }
      await updateDoc(getOrgDoc('staffMembers', staff.id), {
        name: formData.name,
        position,
        nationalId: formData.nationalId,
        phone: formData.phone,
        salaryPiasters,
        isActive: formData.isActive,
        photoUrl,
        photoStoragePath
      });
      await logActivity(user.uid, 'تعديل بيانات موظف', `تم تعديل بيانات الموظف: ${formData.name}`);
      toast.success('تم تحديث البيانات بنجاح');
      onClose();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'staffMembers');
    }
  };

  return (
    <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4 sm:p-6 overflow-y-auto" dir="rtl">
      <div className="bg-white rounded-[2.5rem] w-full max-w-lg shadow-2xl relative overflow-hidden my-auto max-h-[95vh] flex flex-col">
        <div className="p-8 border-b border-slate-50 bg-slate-50/50 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <Edit2 className="w-6 h-6 text-emerald-600" />
            <h3 className="text-xl font-black text-slate-900">تعديل بيانات الموظف</h3>
          </div>
          <button onClick={onClose} className="p-3 text-slate-400 hover:bg-slate-100 rounded-2xl transition-all">
            <X className="w-5 h-5" />
          </button>
        </div>
        <form onSubmit={handleSubmit} className="p-8 space-y-6 overflow-y-auto">
          <ProfilePhotoField name={formData.name} photoUrl={staff.photoUrl} onFileSelect={setPhotoFile} />
          <div className="space-y-4">
            <div className="space-y-2">
              <label className="text-sm font-black text-slate-700">اسم الموظف</label>
              <input 
                required
                type="text" 
                value={formData.name}
                onChange={e => setFormData(p => ({ ...p, name: e.target.value }))}
                className="w-full px-5 py-4 bg-slate-50 border border-slate-100 rounded-2xl font-bold focus:ring-2 focus:ring-emerald-500 outline-none transition-all"
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-black text-slate-700">المسمى الوظيفي</label>
              <StaffPositionSelect
                required
                value={formData.position}
                onChange={position => setFormData(p => ({ ...p, position }))}
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="text-sm font-black text-slate-700">الرقم القومي</label>
                <input 
                  required
                  type="text" 
                  maxLength={14}
                  value={formData.nationalId}
                  onChange={e => setFormData(p => ({ ...p, nationalId: e.target.value }))}
                  className="w-full px-5 py-4 bg-slate-50 border border-slate-100 rounded-2xl font-bold focus:ring-2 focus:ring-emerald-500 outline-none transition-all"
                />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-black text-slate-700">رقم الهاتف</label>
                <input 
                  required
                  type="tel" 
                  value={formData.phone}
                  onChange={e => setFormData(p => ({ ...p, phone: e.target.value }))}
                  className="w-full px-5 py-4 bg-slate-50 border border-slate-100 rounded-2xl font-bold focus:ring-2 focus:ring-emerald-500 outline-none transition-all"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="text-sm font-black text-slate-700">الراتب الأساسي (ج.م) (اختياري — للمتطوعين)</label>
                <input 
                  type="number"
                  min="0"
                  step={MONEY_INPUT_STEP}
                  value={formData.salaryEgp}
                  onChange={e => setFormData(p => ({ ...p, salaryEgp: e.target.value }))}
                  className="w-full px-5 py-4 bg-slate-50 border border-slate-100 rounded-2xl font-bold focus:ring-2 focus:ring-emerald-500 outline-none transition-all"
                  placeholder="اتركه فارغاً للمتطوعين"
                />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-black text-slate-700">الحالة</label>
                <select 
                  value={formData.isActive ? 'active' : 'inactive'}
                  onChange={e => setFormData(p => ({ ...p, isActive: e.target.value === 'active' }))}
                  className="w-full px-5 py-4 bg-slate-50 border border-slate-100 rounded-2xl font-bold focus:ring-2 focus:ring-emerald-500 outline-none transition-all"
                >
                  <option value="active">نشط</option>
                  <option value="inactive">غير نشط</option>
                </select>
              </div>
            </div>
          </div>
          <div className="flex gap-4 pt-4">
            <button
              type="submit"
              className="flex-1 bg-emerald-600 text-white py-4 rounded-2xl font-black hover:bg-emerald-700 transition-all shadow-lg shadow-emerald-100"
            >
              تحديث البيانات
            </button>
            <button
              type="button"
              onClick={onClose}
              className="flex-1 bg-slate-100 text-slate-600 py-4 rounded-2xl font-black hover:bg-slate-200 transition-all"
            >
              إلغاء
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function AddStaffPaymentModal({ staffMembers, onClose, user }: { staffMembers: StaffMember[], onClose: () => void, user: User }) {
  const [formData, setFormData] = useState({
    staffId: '',
    amountEgp: '',
    month: new Date().getMonth() + 1,
    year: new Date().getFullYear(),
    type: 'Salary' as 'Salary' | 'Bonus' | 'Reward' | 'Other',
    notes: ''
  });
  // Generated once per modal instance so a retried submission after a
  // failed/uncertain attempt reuses the same key instead of creating a
  // duplicate payment.
  const [idempotencyKey] = useState(() => generateFinancialIdempotencyKey());

  const selectedStaff = staffMembers.find(s => s.id === formData.staffId);
  
  useEffect(() => {
    if (selectedStaff && !formData.amountEgp) {
      setFormData(p => ({ ...p, amountEgp: egpInputFromPiasters(readSalaryPiasters(selectedStaff)) }));
    }
  }, [formData.staffId, selectedStaff, formData.amountEgp]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageBudget(user)) {
      toast.error('ليس لديك صلاحية تسجيل الرواتب والمكافآت');
      return;
    }

    if (!formData.staffId) {
      toast.error('يرجى اختيار الموظف');
      return;
    }

    let amountPiasters = 0;
    try {
      amountPiasters = parseEgpInputToPiasters(formData.amountEgp);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'المبلغ غير صالح.');
      return;
    }

    try {
      await createStaffPayment({
        staffId: formData.staffId,
        staffName: selectedStaff?.name || '',
        amountPiasters,
        month: formData.month,
        year: formData.year,
        type: formData.type,
        notes: formData.notes,
        createdByName: user.name,
        idempotencyKey
      });

      await logActivity(
        user.uid,
        'تسجيل مدفوعات موظفين',
        `تم تسجيل ${formData.type} للموظف: ${selectedStaff?.name || ''} بمبلغ ${formatEgpFromPiasters(amountPiasters)} ج.م`
      );
      toast.success('تم تسجيل العملية وإضافتها للميزانية بنجاح');
      onClose();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'staffPayments');
    }
  };

  return (
    <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4 sm:p-6 overflow-y-auto" dir="rtl">
      <div className="bg-white rounded-[2.5rem] w-full max-w-lg shadow-2xl relative overflow-hidden my-auto max-h-[95vh] flex flex-col">
        <div className="p-8 border-b border-slate-50 bg-slate-50/50 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <DollarSign className="w-6 h-6 text-emerald-600" />
            <h3 className="text-xl font-black text-slate-900">تسجيل استحقاق جديد</h3>
          </div>
          <button onClick={onClose} className="p-3 text-slate-400 hover:bg-slate-100 rounded-2xl transition-all">
            <X className="w-5 h-5" />
          </button>
        </div>
        <form onSubmit={handleSubmit} className="p-8 space-y-6 overflow-y-auto">
          <div className="space-y-4">
            <div className="space-y-2">
              <label className="text-sm font-black text-slate-700">اختر الموظف</label>
              <select 
                required
                value={formData.staffId}
                onChange={e => setFormData(p => ({ ...p, staffId: e.target.value, amountEgp: '' }))}
                className="w-full px-5 py-4 bg-slate-50 border border-slate-100 rounded-2xl font-bold focus:ring-2 focus:ring-emerald-500 outline-none transition-all"
              >
                <option value="">-- اختر الموظف --</option>
                {staffMembers.map(s => (
                  <option key={s.id} value={s.id}>{s.name} ({s.position})</option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="text-sm font-black text-slate-700">المبلغ (ج.م)</label>
                <input 
                  required
                  type="number"
                  min="0.01"
                  step={MONEY_INPUT_STEP}
                  value={formData.amountEgp}
                  onChange={e => setFormData(p => ({ ...p, amountEgp: e.target.value }))}
                  className="w-full px-5 py-4 bg-slate-50 border border-slate-100 rounded-2xl font-bold focus:ring-2 focus:ring-emerald-500 outline-none transition-all"
                />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-black text-slate-700">نوع الاستحقاق</label>
                <select 
                  required
                  value={formData.type}
                  onChange={e => setFormData(p => ({ ...p, type: e.target.value as 'Salary' | 'Bonus' | 'Reward' | 'Other' }))}
                  className="w-full px-5 py-4 bg-slate-50 border border-slate-100 rounded-2xl font-bold focus:ring-2 focus:ring-emerald-500 outline-none transition-all"
                >
                  <option value="Salary">راتب أساسي</option>
                  <option value="Bonus">مكافأة</option>
                  <option value="Reward">حافز/بدل</option>
                  <option value="Other">أخرى</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="text-sm font-black text-slate-700">الشهر</label>
                <select 
                  value={formData.month}
                  onChange={e => setFormData(p => ({ ...p, month: parseInt(e.target.value) }))}
                  className="w-full px-5 py-4 bg-slate-50 border border-slate-100 rounded-2xl font-bold focus:ring-2 focus:ring-emerald-500 outline-none transition-all"
                >
                  {Array.from({ length: 12 }, (_, i) => i + 1).map(m => (
                    <option key={m} value={m}>{m}</option>
                  ))}
                </select>
              </div>
              <div className="space-y-2">
                <label className="text-sm font-black text-slate-700">السنة</label>
                <select 
                  value={formData.year}
                  onChange={e => setFormData(p => ({ ...p, year: parseInt(e.target.value) }))}
                  className="w-full px-5 py-4 bg-slate-50 border border-slate-100 rounded-2xl font-bold focus:ring-2 focus:ring-emerald-500 outline-none transition-all"
                >
                  {[2024, 2025, 2026, 2027, 2028, 2029, 2030].map(y => (
                    <option key={y} value={y}>{y}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-sm font-black text-slate-700">ملاحظات إضافية</label>
              <textarea 
                value={formData.notes}
                onChange={e => setFormData(p => ({ ...p, notes: e.target.value }))}
                className="w-full px-5 py-4 bg-slate-50 border border-slate-100 rounded-2xl font-bold focus:ring-2 focus:ring-emerald-500 outline-none transition-all resize-none"
                rows={3}
                placeholder="تفاصيل التعديلات أو البدلات إن وجدت"
              />
            </div>
          </div>
          <div className="flex gap-4 pt-4">
            <button
              type="submit"
              className="flex-1 bg-emerald-600 text-white py-4 rounded-2xl font-black hover:bg-emerald-700 transition-all shadow-lg shadow-emerald-100"
            >
              تسجيل الصرف
            </button>
            <button
              type="button"
              onClick={onClose}
              className="flex-1 bg-slate-100 text-slate-600 py-4 rounded-2xl font-black hover:bg-slate-200 transition-all"
            >
              إلغاء
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
