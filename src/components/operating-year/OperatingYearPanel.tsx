import * as React from 'react';
import { useMemo, useState } from 'react';
import { Calendar, Plus, Trash2, BarChart3, AlertTriangle } from 'lucide-react';
import { toast } from 'sonner';
import {
  AidRequest,
  Beneficiary,
  BudgetEntry,
  BudgetEstimate,
  User,
  AidStatus,
  PERMISSIONS
} from '../../types';
import { cn, formatNumber, getRequestTotal } from '../../lib/utils';
import { formatEgpFromPiasters, readAmountPiasters } from '../../lib/finance/money';
import { scopeRecord } from '../../lib/operatingYear';
import { buildTenantScope } from '../../lib/dashboard/tenantScope';
import { isOpenPipelineRequest, getRequestOutstandingAmount } from '../../lib/dashboard/kpiMetrics';
import { isSystemAdminRole } from '../../constants/roles';
import { hasFinePermission } from '../../lib/rbac/uiPermissions';
import {
  db,
  collection,
  getDocs,
  doc,
  writeBatch,
  logActivity
} from '../../firebase';
import { requireOrganizationId } from '../../lib/security/organizationScope';
import { useBeneficiariesData } from '../../modules/store/useBeneficiariesData';
import { useAidRequestsData } from '../../modules/store/useAidRequestsData';

const YEAR_SCOPED_COLLECTIONS = [
  'beneficiaries',
  'aidRequests',
  'budgets',
  'budgetEstimates',
  'adhaBeneficiaries',
  'adhaBudget',
  'ramadanBeneficiaries',
  'ramadanBudget',
  'winterBeneficiaries',
  'winterBudget',
  'educationBeneficiaries',
  'educationBudget'
] as const;

export interface OperatingYearPanelProps {
  user: User;
  organizationId: string | null;
  organizationName: string;
  selectedYear: number;
  setSelectedYear: (year: number) => void;
  availableYears: number[];
  onCreateYear: () => void;
  beneficiaries: Beneficiary[];
  aidRequests: AidRequest[];
  budgetEntries: BudgetEntry[];
  budgetEstimates: BudgetEstimate[];
}

function computeYearSnapshot(
  year: number,
  organizationId: string | null,
  beneficiaries: Beneficiary[],
  aidRequests: AidRequest[],
  budgetEntries: BudgetEntry[],
  calendarYear: number
) {
  const scope = buildTenantScope(organizationId, year, calendarYear);
  const inScope = <T extends Record<string, unknown>>(record: T) => scopeRecord(record, scope);
  const yearBeneficiaries = beneficiaries.filter(b => inScope(b as unknown as Record<string, unknown>));
  const yearRequests = aidRequests.filter(r => inScope(r as unknown as Record<string, unknown>));
  const paidRequests = yearRequests.filter(r => r.status === AidStatus.Paid && getRequestTotal(r) > 0);
  const paidBeneficiaries = new Set(paidRequests.map(r => r.beneficiaryId).filter(Boolean)).size;
  const disbursed = paidRequests.reduce((sum, r) => sum + getRequestTotal(r), 0);
  const openPipeline = yearRequests.filter(isOpenPipelineRequest);
  const pendingAmount = openPipeline.reduce((sum, r) => sum + getRequestOutstandingAmount(r), 0);
  const collection = budgetEntries
    .filter(e => inScope(e as unknown as Record<string, unknown>))
    .filter(e => e.category === 'Collection')
    .reduce((sum, e) => sum + readAmountPiasters(e), 0);
  const expenses = budgetEntries
    .filter(e => inScope(e as unknown as Record<string, unknown>))
    .filter(e => e.category === 'Expense' || e.category === 'Payment')
    .reduce((sum, e) => sum + readAmountPiasters(e), 0);

  return {
    year,
    beneficiariesRegistered: yearBeneficiaries.length,
    paidBeneficiaries,
    requestCount: yearRequests.length,
    pendingAuditedCount: openPipeline.length,
    pendingAmount,
    collection,
    expenses,
    disbursed,
    balance: collection - expenses - disbursed
  };
}

export function OperatingYearPanel({
  user,
  organizationId,
  organizationName,
  selectedYear,
  setSelectedYear,
  availableYears,
  onCreateYear,
  beneficiaries,
  aidRequests,
  budgetEntries,
  budgetEstimates
}: OperatingYearPanelProps) {
  useBeneficiariesData(organizationId);
  useAidRequestsData(organizationId);
  const calendarYear = new Date().getFullYear();
  const [deleteTargetYear, setDeleteTargetYear] = useState<number>(selectedYear);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deleting, setDeleting] = useState(false);

  const canManageYears =
    isSystemAdminRole(user.role) ||
    user.isSuperAdmin ||
    hasFinePermission(user, PERMISSIONS.MANAGE_BUDGET) ||
    hasFinePermission(user, PERMISSIONS.BUDGET_DELETE);

  const comparisonRows = useMemo(() => {
    const years = [...availableYears].sort((a, b) => b - a).slice(0, 6);
    return years.map(year =>
      computeYearSnapshot(year, organizationId, beneficiaries, aidRequests, budgetEntries, calendarYear)
    );
  }, [availableYears, organizationId, beneficiaries, aidRequests, budgetEntries, calendarYear]);

  const activeSnapshot = useMemo(
    () => computeYearSnapshot(selectedYear, organizationId, beneficiaries, aidRequests, budgetEntries, calendarYear),
    [selectedYear, organizationId, beneficiaries, aidRequests, budgetEntries, calendarYear]
  );

  const handleDeleteYearData = async () => {
    if (!canManageYears) {
      toast.error('ليس لديك صلاحية حذف بيانات سنة التشغيل');
      return;
    }
    if (deleteConfirmText !== String(deleteTargetYear)) {
      toast.error(`اكتب ${deleteTargetYear} للتأكيد`);
      return;
    }
    if (!window.confirm(`تحذير: سيتم حذف جميع سجلات سنة ${deleteTargetYear} نهائياً. هل أنت متأكد؟`)) return;

    const orgId = requireOrganizationId(organizationId);
    setDeleting(true);
    let removed = 0;

    try {
      const deleteScope = buildTenantScope(organizationId, deleteTargetYear, calendarYear);
      for (const coll of YEAR_SCOPED_COLLECTIONS) {
        const snap = await getDocs(collection(db, 'organizations', orgId, coll));
        let batch = writeBatch(db);
        let batchCount = 0;

        for (const docSnap of snap.docs) {
          const data = docSnap.data();
          const matches = scopeRecord(data as Record<string, unknown>, deleteScope);

          if (!matches) continue;
          batch.delete(doc(db, 'organizations', orgId, coll, docSnap.id));
          batchCount += 1;
          removed += 1;

          if (batchCount >= 400) {
            await batch.commit();
            batch = writeBatch(db);
            batchCount = 0;
          }
        }
        if (batchCount > 0) await batch.commit();
      }

      await logActivity(user.uid, 'حذف بيانات سنة تشغيل', `تم حذف ${removed} سجل لسنة ${deleteTargetYear} في ${organizationName}`);
      toast.success(`تم حذف بيانات سنة ${deleteTargetYear} (${removed} سجل)`);
      setDeleteConfirmText('');
      if (selectedYear === deleteTargetYear && availableYears.length > 1) {
        const fallback = availableYears.find(y => y !== deleteTargetYear) || calendarYear;
        setSelectedYear(fallback);
      }
    } catch (error) {
      console.error('Delete year data failed:', error);
      toast.error('تعذر حذف بيانات السنة. راجع الصلاحيات.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6" dir="rtl">
      <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700">
              <Calendar className="h-6 w-6" />
            </div>
            <div>
              <p className="text-[11px] font-black text-slate-400 uppercase tracking-widest">سنة التشغيل</p>
              <h1 className="text-2xl font-black text-slate-900">{selectedYear}</h1>
              <p className="text-xs font-bold text-slate-500 mt-1">{organizationName}</p>
            </div>
          </div>
          <div className="flex flex-col sm:flex-row gap-2">
            <select
              value={selectedYear}
              onChange={e => setSelectedYear(Number(e.target.value))}
              className="h-11 rounded-xl border border-slate-200 bg-slate-50 px-4 text-sm font-black text-slate-800 outline-none focus:ring-2 focus:ring-emerald-500"
              aria-label="اختيار سنة التشغيل النشطة"
            >
              {availableYears.map(year => (
                <option key={year} value={year}>
                  {year}
                </option>
              ))}
            </select>
            {canManageYears && (
              <button
                type="button"
                onClick={onCreateYear}
                className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 text-xs font-black text-white hover:bg-emerald-800"
              >
                <Plus className="h-4 w-4" />
                إنشاء سنة تشغيل جديدة
              </button>
            )}
          </div>
        </div>

        <div className="mt-6 grid grid-cols-2 md:grid-cols-4 gap-3">
          {[
            { label: 'مستفيدون صُرف لهم', value: formatNumber(activeSnapshot.paidBeneficiaries) },
            { label: 'طلبات معلقة', value: formatNumber(activeSnapshot.pendingAuditedCount) },
            { label: 'مبالغ محجوزة', value: `${formatEgpFromPiasters(activeSnapshot.pendingAmount)} ج.م` },
            { label: 'مصروف فعلي', value: `${formatEgpFromPiasters(activeSnapshot.disbursed)} ج.م` }
          ].map(item => (
            <div key={item.label} className="rounded-xl border border-slate-100 bg-slate-50 p-4">
              <p className="text-[10px] font-black text-slate-400">{item.label}</p>
              <p className="mt-1 text-lg font-black text-slate-900">{item.value}</p>
            </div>
          ))}
        </div>
      </div>

      {canManageYears && (
        <div className="rounded-3xl border border-red-100 bg-red-50/50 p-6">
          <div className="flex items-start gap-3">
            <AlertTriangle className="h-5 w-5 text-red-600 shrink-0 mt-0.5" />
            <div className="flex-1 space-y-4">
              <div>
                <h3 className="text-sm font-black text-red-900">حذف بيانات سنة</h3>
                <p className="text-xs font-bold text-red-800/80 mt-1 leading-relaxed">
                  عملية irreversible — تُحذف سجلات السنة المحددة من المستفيدين والطلبات والميزانيات والمواسم.
                </p>
              </div>
              <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-end">
                <div>
                  <label className="text-[10px] font-black text-red-700 block mb-1">السنة المراد حذف بياناتها</label>
                  <select
                    value={deleteTargetYear}
                    onChange={e => setDeleteTargetYear(Number(e.target.value))}
                    className="h-10 rounded-lg border border-red-200 bg-white px-3 text-sm font-bold"
                  >
                    {availableYears.map(year => (
                      <option key={year} value={year}>
                        {year}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex-1 min-w-[180px]">
                  <label className="text-[10px] font-black text-red-700 block mb-1">اكتب رقم السنة للتأكيد</label>
                  <input
                    value={deleteConfirmText}
                    onChange={e => setDeleteConfirmText(e.target.value)}
                    placeholder={String(deleteTargetYear)}
                    className="h-10 w-full rounded-lg border border-red-200 bg-white px-3 text-sm font-bold"
                  />
                </div>
                <button
                  type="button"
                  disabled={deleting}
                  onClick={handleDeleteYearData}
                  className="inline-flex h-10 items-center gap-2 rounded-lg bg-red-600 px-4 text-xs font-black text-white hover:bg-red-700 disabled:opacity-50"
                >
                  <Trash2 className="h-4 w-4" />
                  {deleting ? 'جاري الحذف...' : 'حذف بيانات السنة'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex items-center gap-2 mb-4">
          <BarChart3 className="h-5 w-5 text-indigo-700" />
          <h3 className="text-lg font-black text-slate-900">المقارنة بين السنوات — مالياً وإحصائياً</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-right text-sm">
            <thead className="bg-slate-50 text-xs font-black text-slate-500 border-b border-slate-200">
              <tr>
                <th className="px-4 py-3">#</th>
                <th className="px-4 py-3">السنة</th>
                <th className="px-4 py-3">التحصيل</th>
                <th className="px-4 py-3">المصروفات</th>
                <th className="px-4 py-3">صُرف فعلياً</th>
                <th className="px-4 py-3">محجوز</th>
                <th className="px-4 py-3">مستفيدون (صُرف)</th>
                <th className="px-4 py-3">طلبات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {comparisonRows.map((row, index) => (
                <tr
                  key={row.year}
                  className={cn(row.year === selectedYear && 'bg-emerald-50/60 font-bold')}
                >
                  <td className="px-4 py-3 text-slate-400">{index + 1}</td>
                  <td className="px-4 py-3 font-black text-slate-900">{row.year}</td>
                  <td className="px-4 py-3">{formatEgpFromPiasters(row.collection)} ج.م</td>
                  <td className="px-4 py-3">{formatEgpFromPiasters(row.expenses)} ج.م</td>
                  <td className="px-4 py-3 text-emerald-700">{formatEgpFromPiasters(row.disbursed)} ج.م</td>
                  <td className="px-4 py-3 text-amber-700">{formatEgpFromPiasters(row.pendingAmount)} ج.م</td>
                  <td className="px-4 py-3">{formatNumber(row.paidBeneficiaries)}</td>
                  <td className="px-4 py-3">{formatNumber(row.requestCount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-[10px] font-bold text-slate-400">
          تقديرات الميزانية المسجلة: {budgetEstimates.length} بند · السنة النشطة مميزة باللون الأخضر
        </p>
      </div>
    </div>
  );
}
