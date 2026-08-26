import React, { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Lock as LockIcon,
  PieChart as PieChartIcon,
  Printer,
  Scale,
  Target,
  TrendingDown,
  TrendingUp,
  X
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts';

import { AidRequest, AidStatus, Beneficiary, BudgetEntry, User } from '../../../types';
import { isRequestLinkedBudgetEntry } from '../../budgets/budgetHelpers';
import { cn, formatDate, getRequestTotal, getSafeISODate } from '../../../lib/utils';
import { formatEgpFromPiasters, readAidValuePiasters, readAmountPiasters } from '../../../lib/finance/money';

const COLORS = ['#10b981', '#3b82f6', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899'];

const categoryLabels: { [key: string]: string } = {
  Collection: 'تحصيل',
  Expense: 'مصروفات',
  Payment: 'مدفوعات',
  All: 'كافة البنود'
};
export function BudgetReportModal({ year, onClose, entries, requests, user, beneficiaries, organizationName }: { year: number, onClose: () => void, entries: BudgetEntry[], requests: AidRequest[], user: User, beneficiaries: Beneficiary[], organizationName: string }) {
  const [reportType, setReportType] = useState<'Single' | 'Consolidated' | 'Custom'>('Single');
  const [startDate, setStartDate] = useState<string>(`${year}-01-01`);
  const [endDate, setEndDate] = useState<string>(`${year}-12-31`);
  const [selectedCategory, setSelectedCategory] = useState<'All' | 'Collection' | 'Expense' | 'Payment'>('All');

  const reportData = useMemo(() => {
    if (reportType === 'Single' || reportType === 'Custom') {
      const isCustom = reportType === 'Custom';
      const start = isCustom ? startDate : `${year}-01-01`;
      const end = isCustom ? endDate : `${year}-12-31`;

      const rangeEntries = entries.filter(e => {
        const dateMatch = e.date >= start && e.date <= end;
        const catMatch = selectedCategory === 'All' || e.category === selectedCategory;
        return dateMatch && catMatch;
      });
      const manualRangeEntries = rangeEntries.filter(e => !isRequestLinkedBudgetEntry(e));

      const rangeAid = requests.filter(r => {
        if (r.status !== AidStatus.Paid) return false;
        if (selectedCategory !== 'All' && selectedCategory !== 'Expense' && selectedCategory !== 'Payment') return false;
        
        const dateToUse = r.approvedAt || (r.financeApproval?.timestamp) || r.createdAt;
        const dateStr = getSafeISODate(dateToUse);
        if (!dateStr) return false;
        return dateStr >= start && dateStr <= end;
      });

      const coll = manualRangeEntries.filter(e => e.category === 'Collection').reduce((sum, e) => sum + readAmountPiasters(e), 0);
      const manualExp = manualRangeEntries.filter(e => e.category === 'Expense').reduce((sum, e) => sum + readAmountPiasters(e), 0);
      const manualPay = manualRangeEntries.filter(e => e.category === 'Payment').reduce((sum, e) => sum + readAmountPiasters(e), 0);
      const aidExp = rangeAid.reduce((sum, r) => sum + getRequestTotal(r), 0);
      const totalExp = manualExp + manualPay + aidExp;

      // New Stats: Reserved cases
      const rangeReserved = requests.filter(r => {
        const isReserved = r.status === AidStatus.Reserved;
        if (!isReserved) return false;
        const dateToUse = r.approvedAt || (r.financeApproval?.timestamp) || r.createdAt;
        const dateStr = getSafeISODate(dateToUse);
        if (!dateStr) return false;
        return dateStr >= start && dateStr <= end;
      });
      const reservedCount = rangeReserved.length;
      const reservedTotal = rangeReserved.reduce((sum, r) => sum + getRequestTotal(r), 0);

      const axisBreakdown: { [key: string]: { amount: number, count: number } } = {};
      
      if (selectedCategory === 'All' || selectedCategory === 'Expense' || selectedCategory === 'Payment') {
        manualRangeEntries.filter(e => (e.category === 'Expense' || e.category === 'Payment') && e.programAxis).forEach(e => {
          const axis = e.programAxis!;
          if (!axisBreakdown[axis]) axisBreakdown[axis] = { amount: 0, count: 0 };
          axisBreakdown[axis].amount += readAmountPiasters(e);
          axisBreakdown[axis].count += 1;
        });
        
        rangeAid.forEach(r => {
          const ben = beneficiaries.find(b => b.id === r.beneficiaryId);
          r.aidItems.forEach(item => {
            let axis = item.programAxis || item.type;
            if (ben?.isSecret) {
              axis = 'حالات خاصة';
            }
            const approvedPiasters = readAidValuePiasters(item, 'approved');
            if (axis && approvedPiasters > 0) {
              if (!axisBreakdown[axis]) axisBreakdown[axis] = { amount: 0, count: 0 };
              axisBreakdown[axis].amount += approvedPiasters;
              axisBreakdown[axis].count += 1;
            }
          });
        });
      }

      const catLabel = selectedCategory === 'All' ? '' : ` - تصنيف: ${categoryLabels[selectedCategory]}`;
      const periodLabel = isCustom ? `للفترة من ${startDate} إلى ${endDate}` : `لعام ${year}`;

      return { 
        title: `تقرير الميزانية التقديرية ${periodLabel}${catLabel}`,
        entries: manualRangeEntries.filter(e => e.category !== 'Payment'),
        payments: manualRangeEntries.filter(e => e.category === 'Payment'),
        summary: { coll, exp: totalExp, total: coll - totalExp, reservedTotal, reservedCount },
        axisBreakdown
      };
    } else {
      const activeYears = [2027, 2028, 2029, 2030];
      const summary = activeYears.map(y => {
        const yEntries = entries.filter(e => e.year === y && !isRequestLinkedBudgetEntry(e));
        const yAid = requests.filter(r => {
          if (r.status !== AidStatus.Paid) return false;
          const dateToUse = r.approvedAt || (r.financeApproval?.timestamp) || r.createdAt;
          const dateStr = getSafeISODate(dateToUse);
          if (!dateStr) return false;
          return parseInt(dateStr.split('-')[0]) === y;
        });
        
        const coll = yEntries.filter(e => e.category === 'Collection').reduce((sum, e) => sum + readAmountPiasters(e), 0);
        const mExp = yEntries.filter(e => e.category === 'Expense').reduce((sum, e) => sum + readAmountPiasters(e), 0);
        const mPay = yEntries.filter(e => e.category === 'Payment').reduce((sum, e) => sum + readAmountPiasters(e), 0);
        const aExp = yAid.reduce((sum, r) => sum + getRequestTotal(r), 0);
        const tExp = mExp + mPay + aExp;

        return { year: y, coll, exp: tExp, balance: coll - tExp };
      });

      const globalAxisBreakdown: { [key: string]: { amount: number, count: number } } = {};
      
      entries.filter(e => !isRequestLinkedBudgetEntry(e) && (e.category === 'Expense' || e.category === 'Payment') && e.programAxis).forEach(e => {
        const axis = e.programAxis!;
        if (!globalAxisBreakdown[axis]) globalAxisBreakdown[axis] = { amount: 0, count: 0 };
        globalAxisBreakdown[axis].amount += readAmountPiasters(e);
        globalAxisBreakdown[axis].count += 1;
      });
      
      requests.filter(r => r.status === AidStatus.Paid).forEach(r => {
        const ben = beneficiaries.find(b => b.id === r.beneficiaryId);
        r.aidItems.forEach(item => {
          let axis = item.programAxis || item.type;
          if (ben?.isSecret) {
            axis = 'حالات خاصة';
          }
          const approvedPiasters = readAidValuePiasters(item, 'approved');
          if (axis && approvedPiasters > 0) {
            if (!globalAxisBreakdown[axis]) globalAxisBreakdown[axis] = { amount: 0, count: 0 };
            globalAxisBreakdown[axis].amount += approvedPiasters;
            globalAxisBreakdown[axis].count += 1;
          }
        });
      });

      return {
        title: `التقرير المالي المجمع`,
        summary,
        totalColl: summary.reduce((s, y) => s + y.coll, 0),
        totalExp: summary.reduce((s, y) => s + y.exp, 0),
        globalAxisBreakdown
      };
    }
  }, [startDate, endDate, selectedCategory, entries, requests, reportType, year]);

  const handlePrint = () => {
    const printWindow = window.open('', '_blank');
    if (!printWindow) return;

    const isConsolidated = reportType === 'Consolidated';
    const axisData: Record<string, any> = (isConsolidated ? (reportData as any).globalAxisBreakdown : (reportData as any).axisBreakdown) || {};

    let content = `
      <div class="print-container" style="direction: rtl; font-family: 'Zain', Arial, sans-serif; padding: 15px; color: #1e293b;">
        <div style="text-align: center; border-bottom: 2px solid #0F6A35; padding-bottom: 10px; margin-bottom: 15px;">
          <div style="display: flex; align-items: center; justify-content: center; gap: 15px; margin-bottom: 10px;">
            <img src="/branding/logo-icon.png" alt="Logo" style="width: 100px; height: 100px; object-fit: contain;" />
            <div style="text-align: right;">
              <h1 style="color: #0f172a; margin: 0; font-size: 18px; font-weight: 900;">${organizationName}</h1>
              <p style="color: #0F6A35; font-weight: bold; margin: 0; font-size: 9px;">الميزانية التقديرية والتقارير المالية</p>
            </div>
          </div>
          <p style="color: #475569; font-weight: 900; margin-top: 5px; font-size: 14px;">${reportData.title}</p>
        </div>

        <div style="margin-bottom: 20px; display: grid; grid-template-columns: 1fr 1.5fr; gap: 20px;">
          <div style="background: #f8fafc; padding: 15px; border-radius: 12px; border: 1px solid #e2e8f0;">
            <h2 style="font-size: 11px; border-right: 4px solid #10b981; padding-right: 8px; margin-bottom: 12px; font-weight: 900;">ملخص الملاءة المالية</h2>
            <div style="display: flex; flex-direction: column; gap: 10px;">
               <div style="display: flex; justify-content: space-between; border-bottom: 1px solid #eee; padding-bottom: 5px;">
                 <span style="font-size: 9px; font-weight: bold; color: #64748b;">إجمالي التحصيلات</span>
                 <span style="font-size: 10px; font-weight: 900; color: #0F6A35;">${formatEgpFromPiasters(isConsolidated ? (reportData as any).totalColl : (reportData as any).summary.coll)} ج.م</span>
               </div>
               <div style="display: flex; justify-content: space-between; border-bottom: 1px solid #eee; padding-bottom: 5px;">
                 <span style="font-size: 9px; font-weight: bold; color: #64748b;">إجمالي الإنفاق</span>
                 <span style="font-size: 10px; font-weight: 900; color: #ef4444;">${formatEgpFromPiasters(isConsolidated ? (reportData as any).totalExp : (reportData as any).summary.exp)} ج.م</span>
               </div>
               ${!isConsolidated ? `
               <div style="display: flex; justify-content: space-between; border-bottom: 1px solid #eee; padding-bottom: 5px;">
                 <span style="font-size: 9px; font-weight: bold; color: #64748b;">محجوز (تحت الدراسة)</span>
                 <span style="font-size: 10px; font-weight: 900; color: #f59e0b;">${formatEgpFromPiasters((reportData as any).summary.reservedTotal)} ج.م</span>
               </div>
               <div style="display: flex; justify-content: space-between; border-bottom: 2px solid #cbd5e1; padding-bottom: 6px; margin-top: 8px;">
                 <span style="font-size: 10px; font-weight: 900; color: #0f172a;">الرصيد المتاح</span>
                 <span style="font-size: 12px; font-weight: 900; color: #1e293b;">${formatEgpFromPiasters((reportData as any).summary.coll - (reportData as any).summary.exp - (reportData as any).summary.reservedTotal)} ج.م</span>
               </div>
               ` : ''}
            </div>
          </div>

          <div style="background: #ffffff; padding: 15px; border: 1px solid #e2e8f0; border-radius: 12px;">
            <h2 style="font-size: 11px; border-right: 4px solid #6366f1; padding-right: 8px; margin-bottom: 12px; font-weight: 900;">تحليل المحاور (بيان نسبي)</h2>
            <div style="display: flex; flex-direction: column; gap: 8px;">
              ${Object.entries(axisData).map(([axis, data]: [string, any]) => {
                const total = Object.values(axisData).reduce((s: number, d: any) => s + d.amount, 0);
                const percent = total > 0 ? (data.amount / total) * 100 : 0;
                return `
                  <div style="margin-bottom: 6px;">
                    <div style="display: flex; justify-content: space-between; font-size: 8px; font-weight: bold; margin-bottom: 3px;">
                      <span>${axis}</span>
                      <span>${percent.toFixed(1)}%</span>
                    </div>
                    <div style="width: 100%; height: 8px; background: #f1f5f9; border-radius: 4px; overflow: hidden;">
                      <div style="width: ${percent}%; height: 100%; background: #6366f1;"></div>
                    </div>
                  </div>
                `;
              }).join('')}
            </div>
          </div>
        </div>

          <div style="margin-bottom: 15px;">
             <h2 style="font-size: 13px; border-right: 4px solid #10b981; padding-right: 8px; margin-bottom: 6px; font-weight: 900;">بيان المساعدات حسب المحاور</h2>
             <table style="width: 100%; border-collapse: collapse; font-size: 11px;">
              <tr style="background: #f1f5f9;">
                <th style="border: 1px solid #cbd5e1; padding: 4px; text-align: right;">المحور</th>
                <th style="border: 1px solid #cbd5e1; padding: 4px; text-align: center;">حالات</th>
                <th style="border: 1px solid #cbd5e1; padding: 4px; text-align: left;">المبلغ</th>
              </tr>
              ${Object.entries(axisData).map(([axis, data]: [string, any]) => `
                <tr>
                  <td style="border: 1px solid #e2e8f0; padding: 3px;">${axis}</td>
                  <td style="border: 1px solid #e2e8f0; padding: 3px; text-align: center;">${data.count}</td>
                  <td style="border: 1px solid #e2e8f0; padding: 3px; font-weight: 900;">${formatEgpFromPiasters(data.amount)}</td>
                </tr>
              `).join('')}
            </table>
          </div>
        </div>

        <div style="margin-bottom: 12px;">
          <h2 style="font-size: 13px; border-right: 4px solid #10b981; padding-right: 8px; margin-bottom: 6px; font-weight: 900;">سجل البنود المالية التشغيلية</h2>
          <table style="width: 100%; border-collapse: collapse; font-size: 10px;">
            <tr style="background: #0F6A35; color: white;">
              ${isConsolidated ? `
                <th style="padding: 5px; border: 1px solid #0F6A35;">السنة مالية</th>
                <th style="padding: 5px; border: 1px solid #0F6A35;">التحصيل</th>
                <th style="padding: 5px; border: 1px solid #0F6A35;">المصروفات</th>
                <th style="padding: 5px; border: 1px solid #0F6A35;">الصافي</th>
              ` : `
                <th style="padding: 5px; border: 1px solid #0F6A35;">التاريخ</th>
                <th style="padding: 5px; border: 1px solid #0F6A35;">التصنيف</th>
                <th style="padding: 5px; border: 1px solid #0F6A35;">البند</th>
                <th style="padding: 5px; border: 1px solid #0F6A35;">المبلغ</th>
              `}
            </tr>
            ${isConsolidated ? (reportData as any).summary.map((y: any) => `
              <tr>
                <td style="padding: 4px; border: 1px solid #e2e8f0; text-align: center;">${y.year}</td>
                <td style="padding: 4px; border: 1px solid #e2e8f0; text-align: left;">${formatEgpFromPiasters(y.coll)}</td>
                <td style="padding: 4px; border: 1px solid #e2e8f0; text-align: left;">${formatEgpFromPiasters(y.exp)}</td>
                <td style="padding: 4px; border: 1px solid #e2e8f0; text-align: left; font-weight: 900; color: ${y.balance >= 0 ? '#0F6A35' : '#ef4444'}">${formatEgpFromPiasters(y.balance)}</td>
              </tr>
            `).join('') : (reportData as any).entries.map((e: any) => `
              <tr>
                <td style="padding: 3px; border: 1px solid #e2e8f0; text-align: center;">${e.date}</td>
                <td style="padding: 3px; border: 1px solid #e2e8f0; text-align: center;">${e.category === 'Collection' ? 'تحصيل' : 'تشغيل'}</td>
                <td style="padding: 3px; border: 1px solid #e2e8f0;">${e.type}: ${e.description}</td>
                <td style="padding: 3px; border: 1px solid #e2e8f0; text-align: left; font-weight: 900;">${formatEgpFromPiasters(readAmountPiasters(e))}</td>
              </tr>
            `).join('')}
          </table>
        </div>

        ${!isConsolidated && (reportData as any).payments.length > 0 ? `
          <div style="margin-bottom: 12px;">
            <h2 style="font-size: 13px; border-right: 4px solid #6366f1; padding-right: 8px; margin-bottom: 6px; font-weight: 900;">سجل المدفوعات المستقل والمساعدات</h2>
            <table style="width: 100%; border-collapse: collapse; font-size: 10px;">
              <tr style="background: #6366f1; color: white;">
                <th style="padding: 5px; border: 1px solid #4f46e5;">التاريخ</th>
                <th style="padding: 5px; border: 1px solid #4f46e5;">البند</th>
                <th style="padding: 5px; border: 1px solid #4f46e5;">المحور</th>
                <th style="padding: 5px; border: 1px solid #4f46e5;">المبلغ</th>
              </tr>
              ${(reportData as any).payments.slice(0, 20).map((p: any) => `
                <tr>
                  <td style="padding: 3px; border: 1px solid #e2e8f0; text-align: center;">${p.date}</td>
                  <td style="padding: 3px; border: 1px solid #e2e8f0;">${p.type}: ${p.description}</td>
                  <td style="padding: 3px; border: 1px solid #e2e8f0; text-align: center;">${p.programAxis || 'عام'}</td>
                  <td style="padding: 3px; border: 1px solid #e2e8f0; text-align: left; font-weight: 900;">${formatEgpFromPiasters(readAmountPiasters(p))}</td>
                </tr>
              `).join('')}
              ${(reportData as any).payments.length > 20 ? `<tr><td colspan="4" style="text-align: center; font-size: 8px; color: #94a3b8; padding: 5px;">تظهر أول 20 عملية فقط للمحافظة على تنسيق الصفحة الواحدة</td></tr>` : ''}
            </table>
          </div>
        ` : ''}

        <div style="margin-top: 15px; display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 10px; text-align: center; border-top: 1px solid #e2e8f0; padding-top: 10px;">
          <div>
            <p style="font-weight: 900; font-size: 11px; margin-bottom: 25px;">أمين الصندوق</p>
            <div style="border-bottom: 1px dotted #94a3b8; width: 80%; margin: 0 auto;"></div>
          </div>
          <div>
            <p style="font-weight: 900; font-size: 11px; margin-bottom: 25px;">المدير التنفيذي</p>
            <div style="border-bottom: 1px dotted #94a3b8; width: 80%; margin: 0 auto;"></div>
          </div>
          <div>
            <p style="font-weight: 900; font-size: 11px; margin-bottom: 25px;">رئيس مجلس الإدارة</p>
            <div style="border-bottom: 1px dotted #94a3b8; width: 80%; margin: 0 auto;"></div>
          </div>
        </div>

        <div style="margin-top: 15px; text-align: center; color: #94a3b8; font-size: 8px; border-top: 1px solid #f1f5f9; padding-top: 5px;">
          تم استخراج التقرير في ${formatDate(new Date())} | طبع بواسطة: ${user.name} | التقرير المالي الموحد - صفحة 1 من 1
        </div>
      </div>
    `;

    printWindow.document.write(`
      <html>
        <head>
          <title>تقرير الميزانية - البرنامج</title>
          <link href="https://fonts.googleapis.com/css2?family=Zain:wght@300;400;700;800;900&display=swap" rel="stylesheet">
          <style>
             @media print {
              @page { size: A4; margin: 10mm; }
              body { margin: 0; padding: 0; -webkit-print-color-adjust: exact; print-color-adjust: exact; font-family: 'Zain', sans-serif; }
              .print-container { width: 100%; box-sizing: border-box; }
              table { page-break-inside: auto; border-collapse: collapse; width: 100%; }
              tr { page-break-inside: avoid; page-break-after: auto; }
              h2 { page-break-after: avoid; }
            }
            body { font-family: 'Zain', sans-serif; margin: 0; padding: 0; }
          </style>
        </head>
        <body onload="setTimeout(() => { window.print(); window.close(); }, 700)">
          ${content}
        </body>
      </html>
    `);
    printWindow.document.close();
  };

  return (
    <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-2 sm:p-4 overflow-y-auto">
      <motion.div 
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        className="bg-white rounded-[2.5rem] shadow-2xl w-full max-w-6xl overflow-hidden flex flex-col my-auto max-h-[98vh]"
        dir="rtl"
      >
        <div className="p-8 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
          <div>
            <h2 className="text-2xl font-black text-slate-900">{reportData.title}</h2>
            <p className="text-xs font-bold text-slate-400 mt-1 uppercase tracking-widest">إصدار تقرير مالي رسمي</p>
          </div>
          <div className="flex items-center gap-2">
            <button 
              onClick={handlePrint}
              className="px-6 py-3 bg-emerald-600 text-white rounded-2xl font-black hover:bg-emerald-700 transition-all flex items-center gap-2 shadow-lg"
            >
              <Printer className="w-5 h-5" />
              <span>طباعة التقرير</span>
            </button>
            <button onClick={onClose} className="p-3 hover:bg-white rounded-2xl transition-colors">
              <X className="w-6 h-6 text-slate-400" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-10">
          <div className="flex flex-col gap-8 mb-10 items-center justify-center">
            <div className="flex gap-4">
              <button 
                onClick={() => setReportType('Single')}
                className={cn(
                  "px-8 py-3 rounded-2xl font-black transition-all",
                  reportType === 'Single' ? "bg-slate-900 text-white shadow-xl" : "bg-slate-100 text-slate-500 hover:bg-slate-200"
                )}
              >
                تقرير ميزانية {year}
              </button>
              <button 
                onClick={() => setReportType('Custom')}
                className={cn(
                  "px-8 py-3 rounded-2xl font-black transition-all",
                  reportType === 'Custom' ? "bg-slate-900 text-white shadow-xl" : "bg-slate-100 text-slate-500 hover:bg-slate-200"
                )}
              >
                تقرير مخصص
              </button>
              <button 
                onClick={() => setReportType('Consolidated')}
                className={cn(
                  "px-8 py-3 rounded-2xl font-black transition-all",
                  reportType === 'Consolidated' ? "bg-slate-900 text-white shadow-xl" : "bg-slate-100 text-slate-500 hover:bg-slate-200"
                )}
              >
                تقرير مجمع
              </button>
            </div>

            {reportType === 'Custom' && (
              <div className="flex flex-wrap gap-6 p-8 bg-slate-50 rounded-[2.5rem] border border-slate-100 animate-in fade-in slide-in-from-top-4 duration-300">
                <div className="flex flex-wrap gap-4 items-end">
                  <div className="space-y-1.5">
                    <p className="text-[10px] font-black text-slate-400 mr-2 uppercase tracking-wider">من تاريخ</p>
                    <input 
                      type="date"
                      value={startDate}
                      onChange={(e) => setStartDate(e.target.value)}
                      className="px-4 py-2.5 bg-white border border-slate-200 rounded-2xl font-bold text-slate-700 outline-none focus:ring-2 focus:ring-slate-900 transition-shadow"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <p className="text-[10px] font-black text-slate-400 mr-2 uppercase tracking-wider">إلى تاريخ</p>
                    <input 
                      type="date"
                      value={endDate}
                      onChange={(e) => setEndDate(e.target.value)}
                      className="px-4 py-2.5 bg-white border border-slate-200 rounded-2xl font-bold text-slate-700 outline-none focus:ring-2 focus:ring-slate-900 transition-shadow"
                    />
                  </div>
                </div>

                <div className="h-10 w-px bg-slate-200 self-end hidden lg:block" />

                <div className="space-y-1.5 flex-1">
                  <p className="text-[10px] font-black text-slate-400 mr-2 uppercase tracking-wider">التصنيف المالي</p>
                  <div className="flex flex-wrap gap-2">
                    {(['All', 'Collection', 'Expense', 'Payment'] as const).map(cat => (
                      <button
                        key={cat}
                        onClick={() => setSelectedCategory(cat)}
                        className={cn(
                          "px-5 py-2.5 rounded-2xl text-xs font-black transition-all",
                          selectedCategory === cat ? "bg-slate-900 text-white shadow-lg" : "bg-white border border-slate-200 text-slate-500 hover:border-slate-300"
                        )}
                      >
                        {cat === 'All' ? 'كافة البنود' : categoryLabels[cat]}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="space-y-10">
             {/* Summary section in preview */}
             <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
               {(selectedCategory === 'All' || selectedCategory === 'Collection') && (
                 <div className="bg-emerald-50 p-6 rounded-3xl border border-emerald-100 shadow-sm transition-all hover:shadow-md">
                   <div className="flex items-center gap-3 mb-3">
                     <div className="p-2 bg-emerald-100 rounded-xl text-emerald-600">
                       <TrendingUp className="w-4 h-4" />
                     </div>
                     <p className="text-[10px] font-black text-emerald-600 uppercase tracking-wider">إجمالي التحصيل</p>
                   </div>
                   <p className="text-2xl font-black text-emerald-900">
                     {formatEgpFromPiasters(reportType === 'Consolidated' ? (reportData as any).totalColl : (reportData as any).summary.coll)} <span className="text-xs font-bold text-emerald-600">ج.م</span>
                   </p>
                 </div>
               )}
               {(selectedCategory === 'All' || selectedCategory === 'Expense' || selectedCategory === 'Payment') && (
                 <div className="bg-red-50 p-6 rounded-3xl border border-red-100 shadow-sm transition-all hover:shadow-md">
                   <div className="flex items-center gap-3 mb-3">
                     <div className="p-2 bg-red-100 rounded-xl text-red-600">
                       <TrendingDown className="w-4 h-4" />
                     </div>
                     <p className="text-[10px] font-black text-red-600 uppercase tracking-wider">إجمالي المصروفات</p>
                   </div>
                   <p className="text-2xl font-black text-red-900">
                     {formatEgpFromPiasters(reportType === 'Consolidated' ? (reportData as any).totalExp : (reportData as any).summary.exp)} <span className="text-xs font-bold text-red-600">ج.م</span>
                   </p>
                 </div>
               )}
               {reportType !== 'Consolidated' && (
                 <>
                   <div className="bg-amber-50 p-6 rounded-3xl border border-amber-100 shadow-sm transition-all hover:shadow-md">
                    <div className="flex items-center gap-3 mb-3">
                    <div className="bg-amber-100 rounded-xl text-amber-600 p-2">
                       <LockIcon className="w-4 h-4" />
                    </div>
                      <p className="text-[10px] font-black text-amber-600 uppercase tracking-wider">محجوز (تحت الدراسة)</p>
                    </div>
                    <p className="text-2xl font-black text-amber-900">
                      {formatEgpFromPiasters((reportData as any).summary.reservedTotal)} <span className="text-xs font-bold text-amber-600">ج.م</span>
                    </p>
                    <p className="text-[10px] font-bold text-amber-400 mt-1">عدد {(reportData as any).summary.reservedCount} حالة</p>
                  </div>
                  <div className="bg-indigo-50 p-6 rounded-3xl border border-indigo-100 shadow-sm transition-all hover:shadow-md">
                    <div className="flex items-center gap-3 mb-3">
                      <div className="p-2 bg-indigo-100 rounded-xl text-indigo-600">
                        <Scale className="w-4 h-4" />
                      </div>
                      <p className="text-[10px] font-black text-indigo-600 uppercase tracking-wider">الرصيد المتاح</p>
                    </div>
                    <p className="text-2xl font-black text-indigo-900">
                      {formatEgpFromPiasters((reportData as any).summary.coll - (reportData as any).summary.exp - (reportData as any).summary.reservedTotal)} <span className="text-xs font-bold text-indigo-600">ج.م</span>
                    </p>
                  </div>
                 </>
               )}
             </div>

             <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                {/* Visual Charts */}
                <div className="bg-white rounded-[2.5rem] border border-slate-100 p-8 shadow-sm">
                  <div className="flex items-center justify-between mb-8">
                    <h4 className="text-sm font-black text-slate-900">التمثيل البياني للمحاور</h4>
                    <PieChartIcon className="w-4 h-4 text-emerald-500" />
                  </div>
                  <div className="h-[300px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={Object.entries(reportType === 'Consolidated' ? (reportData as any).globalAxisBreakdown : (reportData as any).axisBreakdown).map(([name, val]: [any, any]) => ({
                            name,
                            value: val.amount
                          }))}
                          cx="50%"
                          cy="50%"
                          innerRadius={60}
                          outerRadius={100}
                          paddingAngle={5}
                          dataKey="value"
                        >
                          {Object.keys(reportType === 'Consolidated' ? (reportData as any).globalAxisBreakdown : (reportData as any).axisBreakdown).map((_, index) => (
                            <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                          ))}
                        </Pie>
                        <Tooltip 
                          contentStyle={{ borderRadius: '1.5rem', border: 'none', boxShadow: '0 20px 25px -5px rgb(0 0 0 / 0.1)', fontFamily: 'Zain' }}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="bg-white rounded-[2.5rem] border border-slate-100 p-8 shadow-sm">
                  <div className="flex items-center justify-between mb-8">
                    <h4 className="text-sm font-black text-slate-900">نسبة التحصيل والإنفاق</h4>
                    <TrendingUp className="w-4 h-4 text-emerald-500" />
                  </div>
                  <div className="h-[300px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={[
                          { name: 'التحصيل', value: reportType === 'Consolidated' ? (reportData as any).totalColl : (reportData as any).summary.coll, color: '#10b981' },
                          { name: 'الإنفاق', value: reportType === 'Consolidated' ? (reportData as any).totalExp : (reportData as any).summary.exp, color: '#ef4444' },
                          ...(reportType !== 'Consolidated' ? [{ name: 'المحجوز', value: (reportData as any).summary.reservedTotal, color: '#f59e0b' }] : [])
                        ]}
                      >
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                        <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: '#64748b', fontWeight: 900, fontFamily: 'Zain' }} />
                        <YAxis hide />
                        <Tooltip 
                          cursor={{ fill: '#f8fafc' }}
                          contentStyle={{ borderRadius: '1.5rem', border: 'none', boxShadow: '0 20px 25px -5px rgb(0 0 0 / 0.1)', fontFamily: 'Zain' }}
                        />
                        <Bar dataKey="value" radius={[12, 12, 0, 0]}>
                          { [0, 1, 2].map((_, index) => (
                            <Cell key={index} fill={['#10b981', '#ef4444', '#f59e0b'][index]} />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
             </div>

             {(selectedCategory === 'All' || selectedCategory === 'Expense' || selectedCategory === 'Payment') && (
               <div className="bg-white rounded-3xl border border-slate-100 overflow-hidden">
                 <div className="p-6 bg-slate-50 border-b border-slate-100 flex items-center justify-between">
                   <h4 className="text-sm font-black text-slate-900">توزيع المصروفات حسب محاور البرنامج</h4>
                   <Target className="w-4 h-4 text-emerald-500" />
                 </div>
                 <div className="p-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                   {Object.entries(reportType === 'Consolidated' ? (reportData as any).globalAxisBreakdown : (reportData as any).axisBreakdown).map(([axis, data]: [string, any]) => (
                     <div key={axis} className="p-4 bg-slate-50/50 rounded-2xl border border-slate-100 transition-hover hover:border-emerald-100 group">
                       <div className="flex items-center justify-between mb-2">
                         <span className="text-xs font-black text-slate-400 group-hover:text-emerald-600 transition-colors">{axis}</span>
                         <span className="text-[10px] font-bold text-slate-400">{data.count} عملية</span>
                       </div>
                       <p className="text-lg font-black text-slate-900">{formatEgpFromPiasters(data.amount)} <span className="text-xs font-bold text-slate-400">ج.م</span></p>
                     </div>
                   ))}
                   {Object.keys(reportType === 'Consolidated' ? (reportData as any).globalAxisBreakdown : (reportData as any).axisBreakdown).length === 0 && (
                     <div className="col-span-full py-8 text-center bg-slate-50 rounded-2xl border border-dashed border-slate-200">
                        <p className="text-xs font-bold text-slate-400">لا توجد مصروفات مسجلة للمحاور في هذه الفترة</p>
                     </div>
                   )}
                 </div>
               </div>
             )}

             {/* Table preview */}
             <div className="bg-white rounded-[2.5rem] border border-slate-100 shadow-sm overflow-hidden">
                <div className="p-6 border-b border-slate-50 bg-slate-50/30">
                  <h4 className="text-sm font-black text-slate-900">سجل البنود التفصيلي</h4>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-right">
                    <thead>
                      <tr className="bg-slate-50">
                        {reportType === 'Consolidated' ? (
                          <>
                            <th className="p-6 text-xs font-black text-slate-400 uppercase tracking-widest">السنة المالية</th>
                            <th className="p-6 text-xs font-black text-slate-400 uppercase tracking-widest">إجمالي التحصيل</th>
                            <th className="p-6 text-xs font-black text-slate-400 uppercase tracking-widest">إجمالي المصروفات</th>
                            <th className="p-6 text-xs font-black text-slate-400 uppercase tracking-widest text-left">الرصيد الصافي</th>
                          </>
                        ) : (
                          <>
                            <th className="p-6 text-xs font-black text-slate-400 uppercase tracking-widest">التاريخ</th>
                            <th className="p-6 text-xs font-black text-slate-400 uppercase tracking-widest">التصنيف</th>
                            <th className="p-6 text-xs font-black text-slate-400 uppercase tracking-widest">نوع البند / الوصف</th>
                            <th className="p-6 text-xs font-black text-slate-400 uppercase tracking-widest text-left">المبلغ (ج.م)</th>
                          </>
                        )}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-50">
                      {reportType === 'Consolidated' ? (reportData as any).summary.map((y: any) => (
                        <tr key={y.year} className="hover:bg-slate-50/50 transition-colors">
                          <td className="p-6 text-sm font-black text-slate-900">{y.year}</td>
                          <td className="p-6 text-sm font-bold text-emerald-600">{formatEgpFromPiasters(y.coll)}</td>
                          <td className="p-6 text-sm font-bold text-red-600">{formatEgpFromPiasters(y.exp)}</td>
                          <td className="p-6 text-sm font-black text-slate-900 text-left">
                             <span className={cn(
                               "px-3 py-1 rounded-full text-xs font-black",
                               y.balance >= 0 ? "bg-emerald-100 text-emerald-700" : "bg-red-100 text-red-700"
                             )}>
                               {formatEgpFromPiasters(y.balance)}
                             </span>
                          </td>
                        </tr>
                      )) : [...(reportData as any).entries, ...(reportData as any).payments].sort((a,b) => a.date.localeCompare(b.date)).map((e: any) => (
                        <tr key={e.id} className="hover:bg-slate-50/50 transition-colors">
                          <td className="p-6 text-xs font-bold text-slate-500">{e.date}</td>
                          <td className="p-6">
                            <span className={cn(
                              "px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider",
                              e.category === 'Collection' ? "bg-emerald-100 text-emerald-700" : 
                              e.category === 'Expense' ? "bg-red-100 text-red-700" : "bg-indigo-100 text-indigo-700"
                            )}>
                              {categoryLabels[e.category] || (e.category === 'Payment' ? 'مساعدة مستقلة' : e.category)}
                            </span>
                          </td>
                          <td className="p-6">
                            <div className="flex flex-col">
                              <span className="text-sm font-black text-slate-900">{e.type}</span>
                              <span className="text-[10px] font-bold text-slate-400 truncate max-w-xs">{e.description}</span>
                            </div>
                          </td>
                          <td className="p-6 text-sm font-black text-slate-900 text-left">{formatEgpFromPiasters(readAmountPiasters(e))}</td>
                        </tr>
                      ))}
                      {(reportType !== 'Consolidated' && (reportData as any).entries.length === 0 && (reportData as any).payments.length === 0) && (
                        <tr>
                          <td colSpan={4} className="py-20 text-center">
                            <p className="text-slate-400 font-bold">لا توجد عمليات مسجلة تطابق هذه الفلاتر</p>
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
             </div>
          </div>
        </div>
      </motion.div>
    </div>
  );
}



