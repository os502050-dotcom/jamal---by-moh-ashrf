import { useState, useMemo } from 'react';
import {
  UserPlus,
  DollarSign,
  Users2,
  TrendingUp,
  Activity,
  Users,
  Printer,
  Edit2,
  Trash2,
  Clock
} from 'lucide-react';
import { toast } from 'sonner';
import { User, StaffMember, StaffPayment } from '../../types';
import { useOrganization } from '../dashboard/OrganizationContext';
import {
  db,
  doc as firestoreDoc,
  deleteDoc,
  OperationType,
  handleFirestoreError,
  logActivity
} from '../../firebase';
import { formatEgpFromPiasters, readAmountPiasters, readSalaryPiasters } from '../../lib/finance/money';
import { formatDate } from '../../lib/utils';
import { requireOrganizationId } from '../../lib/security/organizationScope';
import { AddStaffModal, EditStaffModal, AddStaffPaymentModal } from '../modals/StaffModals';
import { PrintOptionsModal } from '../modals/PrintOptionsModal';

export function StaffPaymentsPanel({ 
  theme = 'emerald',
  user, 
  staffMembers, 
  payments 
}: { 
  theme?: string,
  user: User, 
  staffMembers: StaffMember[], 
  payments: StaffPayment[] 
}) {
  const { activeOrgId } = useOrganization();
  const [showAddStaffModal, setShowAddStaffModal] = useState(false);
  const [showAddPaymentModal, setShowAddPaymentModal] = useState(false);
  const [selectedStaff, setSelectedStaff] = useState<StaffMember | null>(null);
  const [printingStaff, setPrintingStaff] = useState<StaffMember[] | null>(null);
  const [printingPayments, setPrintingPayments] = useState<StaffPayment[] | null>(null);
  const [staffToDelete, setStaffToDelete] = useState<StaffMember | null>(null);
  const stats = useMemo(() => {
    const sortedPayments = [...payments].sort((a, b) => new Date(b.paymentDate).getTime() - new Date(a.paymentDate).getTime());
    const monthlyTotal = payments.filter(p => {
      const d = new Date(p.paymentDate);
      return d.getMonth() === new Date().getMonth() && d.getFullYear() === new Date().getFullYear();
    }).reduce((sum, p) => sum + readAmountPiasters(p), 0);
    return {
      activeStaffCount: staffMembers.filter(s => s.isActive).length,
      monthlyTotal,
      recentPayments: sortedPayments.slice(0, 5)
    };
  }, [staffMembers, payments]);
  return (
    <div className="space-y-8" dir="rtl">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
        <div>
          <h3 className="text-3xl font-black text-slate-900 mb-2">مدفوعات ومستحقات العاملين</h3>
          <p className="text-slate-500 font-bold">إدارة بيانات الموظفين وسجل الرواتب والمستحقات المالية</p>
        </div>
        <div className="flex flex-wrap gap-4">
          <button 
            onClick={() => setShowAddStaffModal(true)}
            className="flex items-center gap-2 bg-white text-emerald-600 px-6 py-4 rounded-3xl font-black shadow-lg shadow-emerald-100 hover:bg-emerald-50 transition-all border border-emerald-100"
          >
            <UserPlus className="w-5 h-5" />
            <span>إضافة موظف جديد</span>
          </button>
          <button 
            onClick={() => setShowAddPaymentModal(true)}
            className="flex items-center gap-2 bg-emerald-600 text-white px-8 py-4 rounded-3xl font-black shadow-lg shadow-emerald-100 hover:bg-emerald-700 transition-all"
          >
            <DollarSign className="w-5 h-5" />
            <span>تسجيل استحقاق جديد</span>
          </button>
        </div>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="bg-white p-8 rounded-[2.5rem] shadow-sm border border-slate-100 flex items-center gap-6">
          <div className="w-16 h-16 bg-blue-50 text-blue-600 rounded-2xl flex items-center justify-center">
            <Users2 className="w-8 h-8" />
          </div>
          <div>
            <p className="text-slate-500 font-bold mb-1">الموظفين النشطين</p>
            <p className="text-3xl font-black text-slate-900">{stats.activeStaffCount}</p>
          </div>
        </div>
        <div className="bg-white p-8 rounded-[2.5rem] shadow-sm border border-slate-100 flex items-center gap-6">
          <div className="w-16 h-16 bg-emerald-50 text-emerald-600 rounded-2xl flex items-center justify-center">
            <TrendingUp className="w-8 h-8" />
          </div>
          <div>
            <p className="text-slate-500 font-bold mb-1">إجمالي رواتب الشهر</p>
            <p className="text-3xl font-black text-emerald-700">{formatEgpFromPiasters(stats.monthlyTotal)} ج.م</p>
          </div>
        </div>
        <div className="bg-white p-8 rounded-[2.5rem] shadow-sm border border-slate-100 flex items-center gap-6">
          <div className="w-16 h-16 bg-orange-50 text-orange-600 rounded-2xl flex items-center justify-center">
            <Activity className="w-8 h-8" />
          </div>
          <div>
            <p className="text-slate-500 font-bold mb-1">آخر العمليات</p>
            <p className="text-3xl font-black text-orange-700">{payments.length}</p>
          </div>
        </div>
      </div>
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-8">
        <div className="xl:col-span-2 space-y-8">
          <div className="bg-white rounded-[2.5rem] shadow-sm border border-slate-100 overflow-hidden">
            <div className="p-8 border-b border-slate-50 flex items-center justify-between bg-slate-50/50">
              <div className="flex items-center gap-3">
                <Users className="w-6 h-6 text-emerald-600" />
                <h3 className="text-xl font-black text-slate-900">سجل الموظفين</h3>
              </div>
              <button 
                onClick={() => setPrintingStaff(staffMembers)}
                className="p-2 bg-white text-slate-600 rounded-xl hover:bg-emerald-50 hover:text-emerald-600 transition-all border border-slate-100 shadow-sm"
                title="طباعة سجل الموظفين"
              >
                <Printer className="w-5 h-5" />
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-right">
                <thead>
                  <tr className="bg-slate-50 text-slate-500 text-sm">
                    <th className="px-8 py-5 font-bold">الموظف</th>
                    <th className="px-8 py-5 font-bold">المنصب</th>
                    <th className="px-8 py-5 font-bold">الراتب الأساسي</th>
                    <th className="px-8 py-5 font-bold">الحالة</th>
                    <th className="px-8 py-5 font-bold">الإجراءات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-50">
                  {staffMembers.map(staff => (
                    <tr key={staff.id} className="hover:bg-slate-50/50 transition-colors">
                      <td className="px-8 py-6 font-bold text-slate-900">{staff.name}</td>
                      <td className="px-8 py-6 font-bold text-slate-500">{staff.position}</td>
                      <td className="px-8 py-6 font-black text-emerald-600">{formatEgpFromPiasters(readSalaryPiasters(staff))} ج.م</td>
                      <td className="px-8 py-6">
                        {staff.isActive ? (
                          <span className="bg-emerald-100 text-emerald-700 px-3 py-1 rounded-full text-xs font-black">نشط</span>
                        ) : (
                          <span className="bg-slate-100 text-slate-500 px-3 py-1 rounded-full text-xs font-black">غير نشط</span>
                        )}
                      </td>
                      <td className="px-8 py-6">
                        <div className="flex items-center gap-2">
                          <button 
                            onClick={() => setSelectedStaff(staff)}
                            className="p-3 bg-blue-50 text-blue-600 rounded-xl hover:bg-blue-100 transition-colors"
                            title="تعديل بيانات الموظف"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                          <button 
                            onClick={() => setStaffToDelete(staff)}
                            className="p-3 bg-rose-50 text-rose-600 rounded-xl hover:bg-rose-100 dark:hover:bg-rose-950/30 transition-colors"
                            title="حذف الموظف"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {staffMembers.length === 0 && (
                    <tr>
                      <td colSpan={5} className="px-8 py-12 text-center text-slate-400 font-bold">
                        لا يوجد موظفين مسجلين حالياً
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
        <div className="space-y-8">
          <div className="bg-white rounded-[2.5rem] shadow-sm border border-slate-100 overflow-hidden">
            <div className="p-8 border-b border-slate-50 bg-slate-50/50 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <Clock className="w-6 h-6 text-emerald-600" />
                <h3 className="text-xl font-black text-slate-900">أحدث المدفوعات</h3>
              </div>
              <button 
                onClick={() => setPrintingPayments(payments)}
                className="p-2 bg-white text-slate-600 rounded-xl hover:bg-emerald-50 hover:text-emerald-600 transition-all border border-slate-100 shadow-sm"
                title="طباعة سجل المدفوعات"
              >
                <Printer className="w-5 h-5" />
              </button>
            </div>
            <div className="p-8 space-y-6">
              {stats.recentPayments.map(payment => (
                <div key={payment.id} className="flex items-center justify-between p-6 bg-slate-50 rounded-3xl border border-slate-100">
                  <div className="flex items-center gap-4">
                    <div className="w-12 h-12 bg-white rounded-2xl flex items-center justify-center text-emerald-600 font-black shadow-sm">
                      {payment.month}/{payment.year}
                    </div>
                    <div>
                      <p className="font-black text-slate-900">{payment.staffName}</p>
                      <p className="text-xs text-slate-500 font-bold">{payment.type === 'Salary' ? 'راتب شهري' : 'مكافأة/أخرى'}</p>
                    </div>
                  </div>
                  <p className="font-black text-emerald-600">{formatEgpFromPiasters(readAmountPiasters(payment))} ج.م</p>
                </div>
              ))}
              {stats.recentPayments.length === 0 && (
                <div className="text-center py-12 text-slate-400 font-bold">
                  لا توجد مدفوعات حديثة
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
      {showAddStaffModal && <AddStaffModal onClose={() => setShowAddStaffModal(false)} user={user} />}
      {selectedStaff && <EditStaffModal staff={selectedStaff} onClose={() => setSelectedStaff(null)} user={user} />}
      {showAddPaymentModal && <AddStaffPaymentModal staffMembers={staffMembers.filter(s => s.isActive)} onClose={() => setShowAddPaymentModal(false)} user={user} />}
      {printingStaff && (
        <PrintOptionsModal 
          title="سجل الموظفين والرواتب"
          subtitle="كافة العاملين المسجلين"
          data={printingStaff}
          availableFields={[
            { id: 'index', label: 'م', selected: true, getValue: (_, i) => i + 1 },
            { id: 'name', label: 'الاسم الكامل', selected: true, getValue: (s) => s.name },
            { id: 'position', label: 'المنصب', selected: true, getValue: (s) => s.position },
            { id: 'salary', label: 'الراتب الأساسي', selected: true, getValue: (s) => `${formatEgpFromPiasters(readSalaryPiasters(s))} ج.م` },
            { id: 'status', label: 'الحالة', selected: true, getValue: (s) => s.isActive ? 'نشط' : 'غير نشط' },
            { id: 'nationalId', label: 'الرقم القومي', selected: false, getValue: (s) => s.nationalId || '---' },
            { id: 'phone', label: 'رقم الهاتف', selected: false, getValue: (s) => s.phone || '---' },
            { id: 'notes', label: 'ملاحظات', selected: true, getValue: (s) => s.notes || '---' },
          ]}
          onClose={() => setPrintingStaff(null)} 
        />
      )}
      {printingPayments && (
        <PrintOptionsModal 
          title="سجل مدفوعات الموظفين"
          subtitle="كافة العمليات المالية المسجلة"
          data={printingPayments}
          availableFields={[
            { id: 'index', label: 'م', selected: true, getValue: (_, i) => i + 1 },
            { id: 'staffName', label: 'اسم الموظف', selected: true, getValue: (p) => p.staffName },
            { id: 'date', label: 'تاريخ الصرف', selected: true, getValue: (p) => formatDate(p.paymentDate) },
            { id: 'monthYear', label: 'الشهر/السنة', selected: true, getValue: (p) => `${p.month}/${p.year}` },
            { id: 'type', label: 'النوع', selected: true, getValue: (p) => p.type === 'Salary' ? 'راتب' : 'مكافأة' },
            { id: 'amount', label: 'المبلغ', selected: true, getValue: (p) => `${formatEgpFromPiasters(readAmountPiasters(p))} ج.م` },
            { id: 'notes', label: 'ملاحظات', selected: true, getValue: (p) => p.notes || '---' },
          ]}
          onClose={() => setPrintingPayments(null)} 
        />
      )}
      {staffToDelete && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[60] flex items-center justify-center p-4 overflow-y-auto animate-fade-in" dir="rtl">
          <div className="bg-white dark:bg-slate-900 rounded-[2.5rem] w-full max-w-md shadow-2xl p-8 relative overflow-hidden text-center animate-scale-in border border-slate-100 dark:border-slate-800">
            <div className="w-16 h-16 bg-rose-50 dark:bg-rose-950/30 text-rose-600 rounded-full flex items-center justify-center mx-auto mb-6">
              <Trash2 className="w-8 h-8" />
            </div>
            <h3 className="text-xl font-black text-slate-900 dark:text-slate-100 mb-2">تأكيد حذف الموظف</h3>
            <p className="text-slate-500 dark:text-slate-400 text-sm mb-6 leading-relaxed">
              هل أنت متأكد من حذف الموظف <span className="font-bold text-slate-800 dark:text-slate-200">"{staffToDelete.name}"</span> نهائياً؟ لا يمكن التراجع عن هذا الإجراء وسيتم إزالة كافة السجلات الخاصة به لشؤون الموظفين.
            </p>
            <div className="flex gap-4">
              <button
                onClick={async () => {
                  try {
                    const organizationId = requireOrganizationId(activeOrgId);
                    await deleteDoc(firestoreDoc(db, 'organizations', organizationId, 'staffMembers', staffToDelete.id));
                    await logActivity(user.uid, 'حذف موظف', `تم حذف الموظف: ${staffToDelete.name}`);
                    toast.success('تم حذف الموظف بنجاح');
                  } catch (err) {
                    handleFirestoreError(err, OperationType.WRITE, 'staffMembers');
                  } finally {
                    setStaffToDelete(null);
                  }
                }}
                className="flex-1 bg-rose-600 text-white py-3.5 rounded-xl font-black hover:bg-rose-700 transition-all shadow-lg shadow-rose-100 dark:shadow-none"
              >
                نعم، احذف
              </button>
              <button
                onClick={() => setStaffToDelete(null)}
                className="flex-1 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 py-3.5 rounded-xl font-black transition-all"
              >
                إلغاء
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
