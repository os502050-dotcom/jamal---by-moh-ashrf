import React from 'react';
import { Banknote, Edit2, FileText, PiggyBank, Plus, Printer, Receipt, Trash2, TrendingUp, Wallet } from 'lucide-react';

import { AdhaBudgetEntry, PERMISSIONS, User } from '../../../types';
import { cn } from '../../../lib/utils';
import { formatEgpFromPiasters, readAmountPiasters } from '../../../lib/finance/money';
import { RoleManager } from '../../../services/governance/RoleManager';
export function AdhaBudgetSection({ 
  user, 
  budgetEntries, 
  stats, 
  year, 
  setYear, 
  onAddEntry, 
  onEditEntry,
  onDeleteEntry,
  onPrint,
  onGenerateReport,
  activityPrefix
}: { 
  user: User, 
  budgetEntries: any[], 
  stats: any, 
  year: number,
  setYear: (y: number) => void,
  onAddEntry: (cat: 'Collection' | 'Expense' | 'Payment') => void,
  onEditEntry: (entry: any) => void,
  onDeleteEntry: (id: string, desc: string) => void,
  onPrint: (data: any[]) => void,
  onGenerateReport: () => void,
  activityPrefix?: string
}) {
  const filteredEntries = budgetEntries.filter(e => e.year === year);
  const canManage = RoleManager.hasPermission(user.role, PERMISSIONS.MANAGE_BUDGET, user.permissions);
  
  const collections = filteredEntries.filter(e => e.category === 'Collection').sort((a, b) => a.date.localeCompare(b.date));
  const operatingExpenses = filteredEntries.filter(e => e.category === 'Expense').sort((a, b) => a.date.localeCompare(b.date));
  const payments = filteredEntries.filter(e => e.category === 'Payment').sort((a, b) => a.date.localeCompare(b.date));

  const BudgetTable = ({ title, entries, colorClass, emptyMessage }: { title: string, entries: AdhaBudgetEntry[], colorClass: string, emptyMessage: string }) => (
    <div className="bg-white rounded-[2.5rem] border border-slate-100 shadow-sm overflow-hidden mb-8">
      <div className={cn("p-6 border-b flex justify-between items-center", colorClass)}>
         <h3 className="text-lg font-black text-white">{title}</h3>
         <span className="bg-white/20 text-white px-4 py-1 rounded-full text-xs font-black">
           إجمالي: {formatEgpFromPiasters(entries.reduce((sum, e) => sum + readAmountPiasters(e), 0))} ج.م
         </span>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-right border-collapse">
          <thead>
            <tr className="bg-slate-50/50 text-slate-500 text-sm border-b border-slate-50">
              <th className="px-8 py-4 font-black">م</th>
              <th className="px-8 py-4 font-black">التاريخ</th>
              <th className="px-8 py-4 font-black">النوع</th>
              <th className="px-8 py-4 font-black">البيان/الوصف</th>
              <th className="px-8 py-4 font-black text-left">المبلغ</th>
              <th className="px-8 py-4 font-black text-center">الإجراءات</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-50">
            {entries.map((entry, idx) => (
              <tr key={entry.id} className="hover:bg-slate-50/50 transition-colors">
                <td className="px-8 py-4 font-mono text-slate-400 text-sm">{(idx + 1).toString().padStart(2, '0')}</td>
                <td className="px-8 py-4 font-bold text-slate-600 text-sm">{entry.date}</td>
                <td className="px-8 py-4 font-bold text-slate-800 text-sm">{entry.type}</td>
                <td className="px-8 py-4 text-slate-500 font-medium text-sm">{entry.description}</td>
                <td className="px-8 py-4 font-black text-slate-900 text-left text-sm">{formatEgpFromPiasters(readAmountPiasters(entry))} ج.م</td>
                <td className="px-8 py-4">
                  <div className="flex items-center justify-center gap-2">
                    {canManage && (
                      <>
                        <button 
                          onClick={() => onEditEntry(entry)}
                          className="p-2 text-blue-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-all"
                          title="تعديل"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button 
                          onClick={() => onDeleteEntry(entry.id, entry.description)}
                          className="p-2 text-red-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-all"
                          title="حذف"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </>
                    )}
                  </div>
                </td>
              </tr>
            ))}
            {entries.length === 0 && (
               <tr>
                  <td colSpan={6} className="px-8 py-16 text-center text-slate-400 font-bold">{emptyMessage}</td>
               </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );

  return (
    <div className="space-y-8">
      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-6">
        <div className="bg-white p-6 rounded-[2rem] border border-slate-100 shadow-sm">
          <div className="w-12 h-12 bg-emerald-100 text-emerald-600 rounded-2xl flex items-center justify-center mb-4">
            <PiggyBank className="w-6 h-6" />
          </div>
          <p className="text-slate-500 font-bold text-sm">إجمالي التحصيلات</p>
          <p className="text-2xl font-black text-slate-900 mt-1">{formatEgpFromPiasters(stats.collections)} ج.م</p>
        </div>
        <div className="bg-white p-6 rounded-[2rem] border border-slate-100 shadow-sm">
          <div className="w-12 h-12 bg-blue-100 text-blue-600 rounded-2xl flex items-center justify-center mb-4">
            <Banknote className="w-6 h-6" />
          </div>
          <p className="text-slate-500 font-bold text-sm">إجمالي المصروفات العامة</p>
          <p className="text-2xl font-black text-slate-900 mt-1">{formatEgpFromPiasters(stats.payments)} ج.م</p>
        </div>
        <div className="bg-white p-6 rounded-[2rem] border border-slate-100 shadow-sm">
          <div className="w-12 h-12 bg-amber-100 text-amber-600 rounded-2xl flex items-center justify-center mb-4">
            <Receipt className="w-6 h-6" />
          </div>
          <p className="text-slate-500 font-bold text-sm">المصاريف التشغيلية</p>
          <p className="text-2xl font-black text-slate-900 mt-1">{formatEgpFromPiasters(stats.expenses)} ج.م</p>
        </div>
        <div className="bg-emerald-600 p-6 rounded-[2rem] shadow-xl shadow-emerald-100 text-white">
          <div className="w-12 h-12 bg-white/20 rounded-2xl flex items-center justify-center mb-4">
            <TrendingUp className="w-6 h-6" />
          </div>
          <p className="text-white/80 font-bold text-sm">إجمالي الميزانية</p>
          <p className="text-2xl font-black mt-1">{formatEgpFromPiasters(stats.total)} ج.م</p>
        </div>
        <div className="bg-slate-900 p-6 rounded-[2rem] shadow-xl shadow-slate-200 text-white">
          <div className="w-12 h-12 bg-white/20 rounded-2xl flex items-center justify-center mb-4">
            <Wallet className="w-6 h-6" />
          </div>
          <p className="text-white/80 font-bold text-sm">المتبقي</p>
          <p className="text-2xl font-black mt-1">{formatEgpFromPiasters(stats.remaining)} ج.م</p>
        </div>
      </div>

      {/* Action Buttons */}
      <div className="flex flex-wrap gap-4">
        <button 
          onClick={() => onAddEntry('Collection')}
          className="px-6 py-4 bg-white border border-emerald-100 text-emerald-700 rounded-2xl font-black flex items-center gap-2 hover:bg-emerald-50 transition-all shadow-sm"
        >
          <Plus className="w-5 h-5" />
          تسجيل تحصيل
        </button>
        <button 
          onClick={() => onAddEntry('Payment')}
          className="px-6 py-4 bg-white border border-blue-100 text-blue-700 rounded-2xl font-black flex items-center gap-2 hover:bg-blue-50 transition-all shadow-sm"
        >
          <Plus className="w-5 h-5" />
          تسجيل مصروفات
        </button>
        <button 
          onClick={() => onAddEntry('Expense')}
          className="px-6 py-4 bg-white border border-amber-100 text-amber-700 rounded-2xl font-black flex items-center gap-2 hover:bg-amber-50 transition-all shadow-sm"
        >
          <Plus className="w-5 h-5" />
          تسجيل مصاريف تشغيلية
        </button>
        <button 
          onClick={() => onPrint(filteredEntries)}
          className="px-6 py-4 bg-slate-100 text-slate-700 rounded-2xl font-black flex items-center gap-2 hover:bg-slate-200 transition-all shadow-sm"
        >
          <Printer className="w-5 h-5" />
          طباعة الكشف الكامل
        </button>
        <button 
          onClick={onGenerateReport}
          className="px-6 py-4 bg-emerald-50 text-emerald-700 rounded-2xl font-black flex items-center gap-2 hover:bg-emerald-100 transition-all shadow-sm border border-emerald-100"
        >
          <FileText className="w-5 h-5" />
          توليد التقرير المالي
        </button>

        <div className="flex items-center gap-2 mr-auto">
          <label className="text-sm font-black text-slate-500 ml-2">السنة المالية:</label>
          <select 
            value={year}
            onChange={(e) => setYear(parseInt(e.target.value))}
            className="px-4 py-2 bg-white border border-slate-200 rounded-xl font-bold focus:ring-2 focus:ring-emerald-500 outline-none"
          >
            {[...Array(5)].map((_, i) => {
              const y = new Date().getFullYear() - i;
              return <option key={y} value={y}>{y}</option>;
            })}
          </select>
        </div>
      </div>

      <div className="space-y-4">
        <BudgetTable 
          title="سجل التحصيلات (الإيرادات)" 
          entries={collections} 
          colorClass="bg-emerald-600" 
          emptyMessage="لا توجد تحصيلات مسجلة" 
        />
        <BudgetTable 
          title="سجل المصاريف التشغيلية" 
          entries={operatingExpenses} 
          colorClass="bg-amber-600" 
          emptyMessage="لا توجد مصاريف تشغيلية مسجلة" 
        />
        <BudgetTable 
          title="سجل المصروفات والمدفوعات" 
          entries={payments} 
          colorClass="bg-blue-600" 
          emptyMessage="لا توجد مصروفات مسجلة" 
        />
      </div>
    </div>
  );
}


