import * as React from 'react';
import { useMemo } from 'react';
import { AlertTriangle, Wallet, TrendingUp } from 'lucide-react';
import { User, StaffMember, StaffPayment, BudgetEntry } from '../../../../types';
import { CurrentProgramContext } from '../../hooks/useCurrentProgram';
import { formatEgpFromPiasters, readAmountPiasters, readSalaryPiasters } from '../../../../lib/finance/money';
import { cn } from '../../../../lib/utils';

export interface PayrollBudgetPanelProps {
  programContext: CurrentProgramContext;
  staffMembers: StaffMember[];
  staffPayments: StaffPayment[];
  budgetEntries: BudgetEntry[];
  selectedYear?: number;
}

export function PayrollBudgetPanel({
  programContext,
  staffMembers,
  staffPayments,
  budgetEntries,
  selectedYear = new Date().getFullYear()
}: PayrollBudgetPanelProps) {
  const activeStaff = useMemo(() => staffMembers.filter(s => s.isActive), [staffMembers]);

  const annualPayrollPiasters = useMemo(
    () => activeStaff.reduce((sum, s) => sum + readSalaryPiasters(s) * 12, 0),
    [activeStaff]
  );

  const programBudgetPiasters = useMemo(() => {
    return budgetEntries
      .filter(e => e.year === selectedYear && e.category === 'Expense')
      .reduce((sum, e) => sum + readAmountPiasters(e), 0);
  }, [budgetEntries, selectedYear]);

  const paidYtdPiasters = useMemo(() => {
    return staffPayments
      .filter(p => p.year === selectedYear)
      .reduce((sum, p) => sum + readAmountPiasters(p), 0);
  }, [staffPayments, selectedYear]);

  const remainingPiasters = Math.max(0, programBudgetPiasters - paidYtdPiasters);
  const consumptionPct =
    programBudgetPiasters > 0 ? Math.min(100, Math.round((paidYtdPiasters / programBudgetPiasters) * 100)) : 0;

  const canHireNew =
    programBudgetPiasters === 0 || annualPayrollPiasters <= remainingPiasters + readSalaryPiasters(activeStaff[0] || {});

  return (
    <div className="space-y-5" dir="rtl">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-[10px] font-black text-slate-500">بند الميزانية السنوي — {programContext.program.shortLabelAr}</p>
          <p className="text-2xl font-black text-slate-900 mt-2">{formatEgpFromPiasters(programBudgetPiasters)} ج.م</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-[10px] font-black text-slate-500">المصروف على الرواتب ({selectedYear})</p>
          <p className="text-2xl font-black text-emerald-700 mt-2">{formatEgpFromPiasters(paidYtdPiasters)} ج.م</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-[10px] font-black text-slate-500">المتبقي من البند</p>
          <p className="text-2xl font-black text-slate-900 mt-2">{formatEgpFromPiasters(remainingPiasters)} ج.م</p>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-black text-slate-700 flex items-center gap-1">
            <TrendingUp className="w-4 h-4" /> مؤشر استهلاك البند
          </span>
          <span className="text-sm font-black text-emerald-700">{consumptionPct}%</span>
        </div>
        <div className="h-3 rounded-full bg-slate-100 overflow-hidden">
          <div
            className={cn('h-full rounded-full transition-all', consumptionPct > 90 ? 'bg-red-600' : 'bg-emerald-600')}
            style={{ width: `${consumptionPct}%` }}
          />
        </div>
      </div>

      {!canHireNew && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-black text-amber-900">فحص ميزاني — تعيين موظف جديد مرفوض</p>
            <p className="text-xs font-bold text-amber-800/80 mt-1">
              التكلفة السنوية التقديرية للموظفين ({formatEgpFromPiasters(annualPayrollPiasters)} ج.م) تتجاوز المتبقي من
              بند البرنامج. لا يمكن إضافة موظف قبل تعديل الميزانية.
            </p>
          </div>
        </div>
      )}

      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-100 bg-slate-50 flex items-center gap-2">
          <Wallet className="w-4 h-4 text-slate-500" />
          <span className="text-xs font-black text-slate-700">مسير الرواتب — آخر العمليات</span>
        </div>
        <table className="w-full text-right text-sm">
          <thead className="bg-white text-slate-500 text-xs font-black border-b border-slate-100">
            <tr>
              <th className="px-4 py-3">الموظف</th>
              <th className="px-4 py-3">التاريخ</th>
              <th className="px-4 py-3">المبلغ</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-50">
            {staffPayments.slice(0, 10).map(p => (
              <tr key={p.id} className="hover:bg-slate-50/80">
                <td className="px-4 py-3 font-bold text-slate-800">{p.staffName}</td>
                <td className="px-4 py-3 text-slate-500">{p.paymentDate}</td>
                <td className="px-4 py-3 font-black text-emerald-700">{formatEgpFromPiasters(readAmountPiasters(p))} ج.م</td>
              </tr>
            ))}
            {staffPayments.length === 0 && (
              <tr>
                <td colSpan={3} className="py-8 text-center text-slate-400 font-bold">
                  لا توجد مدفوعات مسجلة في هذا البرنامج
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
