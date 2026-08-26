import React, { useState, useMemo, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Calendar, Printer, AlertCircle, FileText, CheckCircle } from 'lucide-react';
import { activeOrgNameModule } from '../lib/tenant/activeOrgName';
import { isRequestLinkedBudgetEntry } from '../modules/budgets/budgetHelpers';
import { formatEgpFromPiasters, readAidValuePiasters, readAmountPiasters } from '../lib/finance/money';
import { formatNumber } from '../lib/locale';
import { useOrganization } from './dashboard/OrganizationContext';
import { useBeneficiariesData } from '../modules/store/useBeneficiariesData';
import { useAidRequestsData } from '../modules/store/useAidRequestsData';

interface CombinedReportModalProps {
  theme?: string;
  onClose: () => void;
  generalBudgetEntries: any[];
  adhaBudgetEntries: any[];
  ramadanBudgetEntries: any[];
  winterBudgetEntries: any[];
  educationBudgetEntries: any[];
  requests?: any[];
  beneficiaries?: any[];
}

export function CombinedReportModal({
  theme = 'emerald',
  onClose,
  generalBudgetEntries = [],
  adhaBudgetEntries = [],
  ramadanBudgetEntries = [],
  winterBudgetEntries = [],
  educationBudgetEntries = [],
  requests = [],
  beneficiaries = []
}: CombinedReportModalProps) {
  const { activeOrgId } = useOrganization();
  useBeneficiariesData(activeOrgId);
  useAidRequestsData(activeOrgId);
  const currentYear = new Date().getFullYear();

  // Pre-load dates for the current year
  const [startDate, setStartDate] = useState(`${currentYear}-01-01`);
  const [endDate, setEndDate] = useState(`${currentYear}-12-31`);
  const [hasInitializedDates, setHasInitializedDates] = useState(false);

  useEffect(() => {
    if (hasInitializedDates) return;
    
    const allEntries = [
      ...(generalBudgetEntries || []),
      ...(adhaBudgetEntries || []),
      ...(ramadanBudgetEntries || []),
      ...(winterBudgetEntries || []),
      ...(educationBudgetEntries || [])
    ];

    if (allEntries.length > 0) {
      const dates = allEntries
        .map(e => e.date)
        .filter(d => d && !isNaN(new Date(d).getTime()))
        .sort((a, b) => new Date(a).getTime() - new Date(b).getTime());

      if (dates.length > 0) {
        const formatDateForInput = (dStr: string) => {
          try {
            const d = new Date(dStr);
            return d.toISOString().split('T')[0];
          } catch {
            return dStr;
          }
        };
        setStartDate(formatDateForInput(dates[0]));
        setEndDate(formatDateForInput(dates[dates.length - 1]));
        setHasInitializedDates(true);
      }
    }
  }, [generalBudgetEntries, adhaBudgetEntries, ramadanBudgetEntries, winterBudgetEntries, educationBudgetEntries, hasInitializedDates]);

  // Section visibility selection (enabled by default)
  const [includeGeneral, setIncludeGeneral] = useState(true);
  const [includeAdha, setIncludeAdha] = useState(true);
  const [includeRamadan, setIncludeRamadan] = useState(true);
  const [includeWinter, setIncludeWinter] = useState(true);
  const [includeEducation, setIncludeEducation] = useState(true);

  const colors: Record<string, { accentBg: string; button: string; ring: string; text: string; bgLight: string; border: string }> = {
    emerald: {
      accentBg: "bg-emerald-600",
      button: "bg-emerald-600 hover:bg-emerald-700 shadow-emerald-100",
      ring: "focus:ring-emerald-500",
      text: "text-emerald-700",
      bgLight: "bg-emerald-50",
      border: "border-emerald-200"
    },
    professional: {
      accentBg: "bg-blue-600",
      button: "bg-blue-600 hover:bg-blue-700 shadow-blue-100",
      ring: "focus:ring-blue-500",
      text: "text-blue-700",
      bgLight: "bg-blue-50",
      border: "border-blue-200"
    },
    warm: {
      accentBg: "bg-amber-600",
      button: "bg-amber-600 hover:bg-amber-700 shadow-amber-100",
      ring: "focus:ring-amber-500",
      text: "text-amber-700",
      bgLight: "bg-amber-50",
      border: "border-amber-200"
    }
  };

  const scheme = colors[theme] || colors.emerald;

  // Filter entries in memory according to the specified period
  const filterByDate = (entries: any[]) => {
    return (entries || []).filter(e => {
      if (!e.date) return false;
      
      try {
        const entryTime = new Date(e.date).getTime();
        if (isNaN(entryTime)) return false;
        
        if (startDate) {
          const startTime = new Date(startDate).getTime();
          if (!isNaN(startTime) && entryTime < startTime) return false;
        }
        
        if (endDate) {
          // Set to end of day to fully capture the date
          const endTime = new Date(`${endDate}T23:59:59`).getTime();
          if (!isNaN(endTime) && entryTime > endTime) return false;
        }
        
        return true;
      } catch (err) {
        console.error("Error parsing date: ", err);
        return false;
      }
    });
  };

  const filteredGeneral = useMemo(() => {
    // 1. Start with manual general budget entries
    const manualAndVirtualGeneral = (generalBudgetEntries || []).filter(entry => !isRequestLinkedBudgetEntry(entry));

    // 2. Compile virtual entries (social aid expenses) from requests, if requests are available
    if (requests && requests.length > 0 && beneficiaries && beneficiaries.length > 0) {
      const getSafeISODateLocal = (dateInput: any) => {
        if (!dateInput) return "";
        try {
          const d = new Date(dateInput);
          if (isNaN(d.getTime())) return "";
          return d.toISOString().split('T')[0];
        } catch {
          return "";
        }
      };

      const generalPaidRequests = requests.filter(r => {
        const isPaid = r.status === 'Paid';
        return isPaid;
      });

      generalPaidRequests.forEach(r => {
        const ben = beneficiaries.find(b => b.id === r.beneficiaryId);
        const dateToUse = r.approvedAt || (r.financeApproval?.timestamp) || r.createdAt;
        const dateStr = getSafeISODateLocal(dateToUse);

        if (r.aidItems && Array.isArray(r.aidItems)) {
          r.aidItems.forEach((item: any, idx: number) => {
            const approvedPiasters = readAidValuePiasters(item, 'approved');
            if (approvedPiasters > 0) {
              manualAndVirtualGeneral.push({
                id: `virtual-${r.id}-${idx}`,
                year: dateStr ? parseInt(dateStr.split('-')[0]) : currentYear,
                category: 'Expense',
                type: 'مساعدة اجتماعية',
                programAxis: item.programAxis || item.type,
                description: ben?.isSecret ? `صرف مساعدة (حالات خاصة) - طلب رقم ${r.id.slice(0,6)}` : `صرف مساعدة (${item.type}) لـ ${ben?.fullName || 'مستفيد'} - طلب رقم ${r.id.slice(0,6)}`,
                amountPiasters: approvedPiasters,
                date: dateStr,
                uploadedBy: 'system',
                uploadedByName: 'نظام المساعدات',
                isVirtual: true
              });
            }
          });
        }
      });
    }

    return filterByDate(manualAndVirtualGeneral);
  }, [generalBudgetEntries, requests, beneficiaries, startDate, endDate, currentYear]);
  const filteredAdha = useMemo(() => filterByDate(adhaBudgetEntries), [adhaBudgetEntries, startDate, endDate]);
  const filteredRamadan = useMemo(() => filterByDate(ramadanBudgetEntries), [ramadanBudgetEntries, startDate, endDate]);
  const filteredWinter = useMemo(() => filterByDate(winterBudgetEntries), [winterBudgetEntries, startDate, endDate]);
  const filteredEducation = useMemo(() => filterByDate(educationBudgetEntries), [educationBudgetEntries, startDate, endDate]);

  // Aggregate counts
  const stats = useMemo(() => {
    const calculateTotals = (entries: any[]) => {
      let income = 0;
      let outcome = 0;
      entries.forEach(e => {
        const amt = readAmountPiasters(e);
        const cat = String(e.category || '').toLowerCase();
        if (cat === 'collection') {
          income += amt;
        } else if (cat === 'expense' || cat === 'payment') {
          outcome += amt;
        } else {
          // Fallback if there is any other category name structure
          outcome += amt;
        }
      });
      return { income, outcome, balance: income - outcome, count: entries.length };
    };

    const genStats = calculateTotals(includeGeneral ? filteredGeneral : []);
    
    // Seasonal calculations
    const adhaStats = calculateTotals(includeAdha ? filteredAdha : []);
    const ramadanStats = calculateTotals(includeRamadan ? filteredRamadan : []);
    const winterStats = calculateTotals(includeWinter ? filteredWinter : []);
    const eduStats = calculateTotals(includeEducation ? filteredEducation : []);

    const seasonsIncome = adhaStats.income + ramadanStats.income + winterStats.income + eduStats.income;
    const seasonsSpent = adhaStats.outcome + ramadanStats.outcome + winterStats.outcome + eduStats.outcome;
    const seasonsCount = adhaStats.count + ramadanStats.count + winterStats.count + eduStats.count;

    return {
      general: genStats,
      seasons: {
        income: seasonsIncome,
        spent: seasonsSpent,
        balance: seasonsIncome - seasonsSpent,
        count: seasonsCount
      },
      overall: {
        income: genStats.income + seasonsIncome,
        spent: genStats.outcome + seasonsSpent,
        balance: (genStats.income + seasonsIncome) - (genStats.outcome + seasonsSpent),
        count: genStats.count + seasonsCount
      },
      breakdown: {
        adha: adhaStats,
        ramadan: ramadanStats,
        winter: winterStats,
        education: eduStats
      }
    };
  }, [
    filteredGeneral, filteredAdha, filteredRamadan, filteredWinter, filteredEducation,
    includeGeneral, includeAdha, includeRamadan, includeWinter, includeEducation
  ]);

  // Filter requests that are under study/collection in the selected date range
  const filteredUnderStudyRequests = useMemo(() => {
    return (requests || []).filter(r => {
      const isPendingStatus = [
        'Pending',
        'Reserved',
        'Inspection',
        'Finance',
        'Approved'
      ].includes(r.status);
      
      if (!isPendingStatus) return false;
      
      const dateToUse = r.applicationDate || r.createdAt;
      if (!dateToUse) return false;
      
      try {
        const entryTime = new Date(dateToUse).getTime();
        if (isNaN(entryTime)) return false;
        
        if (startDate) {
          const startTime = new Date(startDate).getTime();
          if (!isNaN(startTime) && entryTime < startTime) return false;
        }
        
        if (endDate) {
          const endTime = new Date(`${endDate}T23:59:59`).getTime();
          if (!isNaN(endTime) && entryTime > endTime) return false;
        }
        
        return true;
      } catch {
        return false;
      }
    });
  }, [requests, startDate, endDate]);

  // Aggregate statistics for under-study cases
  const underStudyStats = useMemo(() => {
    let totalAmount = 0;
    const axisAggregation: Record<string, { count: number; amount: number }> = {};
    
    filteredUnderStudyRequests.forEach(r => {
      const items = r.aidItems || [];
      if (items.length > 0) {
        items.forEach((item: any) => {
          const axis = item.programAxis || item.type || r.aidCategory || 'عام غير محدد';
          const amt = readAidValuePiasters(item, 'requested');
          if (amt > 0) {
            totalAmount += amt;
            if (!axisAggregation[axis]) {
              axisAggregation[axis] = { count: 0, amount: 0 };
            }
            axisAggregation[axis].amount += amt;
            axisAggregation[axis].count += 1;
          }
        });
      } else {
        const axis = r.aidCategory || 'عام غير محدد';
        const amt = (r.aidItems || []).reduce((sum: number, item: any) => sum + readAidValuePiasters(item, 'requested'), 0);
        totalAmount += amt;
        if (!axisAggregation[axis]) {
          axisAggregation[axis] = { count: 0, amount: 0 };
        }
        axisAggregation[axis].amount += amt;
        axisAggregation[axis].count += 1;
      }
    });
    
    return {
      totalAmount,
      count: filteredUnderStudyRequests.length,
      axes: axisAggregation
    };
  }, [filteredUnderStudyRequests]);

  // Aggregate general budget entries by axis and category
  const generalBudgetAggregation = useMemo(() => {
    const incomeAgg: Record<string, { count: number; amount: number }> = {};
    const expenseAgg: Record<string, { count: number; amount: number }> = {};
    
    let totalIncome = 0;
    let totalExpense = 0;
    
    filteredGeneral.forEach(entry => {
      const cat = String(entry.category || '').toLowerCase();
      const amt = readAmountPiasters(entry);
      
      if (cat === 'collection') {
        const typeKey = entry.type || 'تبرعات عامة واردة';
        totalIncome += amt;
        if (!incomeAgg[typeKey]) {
          incomeAgg[typeKey] = { count: 0, amount: 0 };
        }
        incomeAgg[typeKey].amount += amt;
        incomeAgg[typeKey].count += 1;
      } else {
        const axisKey = entry.programAxis || entry.type || 'مصروفات تشغيلية وإدارية عامة';
        totalExpense += amt;
        if (!expenseAgg[axisKey]) {
          expenseAgg[axisKey] = { count: 0, amount: 0 };
        }
        expenseAgg[axisKey].amount += amt;
        expenseAgg[axisKey].count += 1;
      }
    });
    
    return {
      income: incomeAgg,
      totalIncome,
      expense: expenseAgg,
      totalExpense,
      balance: totalIncome - totalExpense
    };
  }, [filteredGeneral]);

  const handlePrint = () => {
    const printWindow = window.open('', '_blank');
    if (!printWindow) {
      alert('الرجاء السماح بالنوافذ المنبثقة من المتصفح لتوليد تقرير الطباعة الموحد.');
      return;
    }

    const currentStyle = {
      emerald: { accent: "#047857", bg: "#f0fdf4", border: "#a7f3d0" },
      professional: { accent: "#1d4ed8", bg: "#eff6ff", border: "#bfdbfe" },
      warm: { accent: "#b45309", bg: "#fef3c7", border: "#fde68a" }
    }[theme as 'emerald' | 'professional' | 'warm'] || { accent: "#047857", bg: "#f0fdf4", border: "#a7f3d0" };

    const formattedDate = new Date().toLocaleDateString('ar-EG-u-nu-latn', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      weekday: 'long'
    });

    const formatDocDate = (dStr: string) => {
      try {
        return new Date(dStr).toLocaleDateString('ar-EG-u-nu-latn', { year: 'numeric', month: '2-digit', day: '2-digit' });
      } catch {
        return dStr;
      }
    };

    // Helper to render zebra or formatted table rows chronologically (sorted from oldest to newest)
    const renderTableRows = (entries: any[]) => {
      const sorted = [...entries].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
      
      return sorted.map((entry, index) => {
        const cat = String(entry.category || '').toLowerCase();
        const typeLabel = cat === 'collection' ? 'إيداع وتبرع (+)' : 
                          cat === 'expense' ? 'مصروف تشغيلي (-)' : 
                          'مساعدة مستلمة (-)';
        const amountSign = cat === 'collection' ? '+' : '-';
        const amountColor = cat === 'collection' ? '#15803d' : '#b45309';
        return `
          <tr style="page-break-inside: avoid;">
            <td style="font-weight: 900; background-color: #f1f5f9; border-left: 2px solid #94a3b8; font-size: 14px; text-align: center; white-space: nowrap; padding: 5px 6px; border: 1px solid #1e293b;">${index + 1}</td>
            <td style="font-family: 'Zain', monospace; font-weight: 800; color: #1e293b; font-size: 14px; text-align: center; direction: ltr; white-space: nowrap; padding: 5px 6px; border: 1px solid #1e293b;">${formatDocDate(entry.date)}</td>
            <td style="font-weight: 900; font-size: 14px; text-align: right; padding: 5px 6px; border: 1px solid #1e293b;">
              <span style="color: ${amountColor};">${typeLabel}</span>
              <div style="font-size: 11px; color: #1e293b; margin-top: 1px; font-weight: 900; background: #e2e8f0; display: inline-block; padding: 1px 4px; border-radius: 3px; border: 1px solid #cbd5e1;">${entry.type || entry.programAxis || 'عام'}</div>
            </td>
            <td style="text-align: right; font-weight: 800; color: #000000; padding: 5px 8px; font-size: 14px; line-height: 1.25; border: 1px solid #1e293b;">
              ${entry.description || entry.notes || '<span style="color: #64748b; font-style: italic; font-weight: 500;">لا يوجد بيان تفصيلي</span>'}
            </td>
            <td style="font-weight: 950; color: ${amountColor}; font-size: 15px; text-align: left; padding-left: 10px; direction: ltr; white-space: nowrap; border: 1px solid #1e293b;">
              ${amountSign}${formatEgpFromPiasters(readAmountPiasters(entry))} جم
            </td>
            <td style="font-weight: 800; color: #334155; font-size: 13px; text-align: center; padding: 5px 6px; border: 1px solid #1e293b;">${entry.uploadedByName || 'شؤون الحسابات'}</td>
          </tr>
        `;
      }).join('');
    };

    // Sort sections chronologically and filter those with records
    let contentHtml = '';

    // General Budget Table
    if (includeGeneral && filteredGeneral.length > 0) {
      contentHtml += `
        <h3 class="section-subtitle" style="font-size: 15px; font-weight: 900; color: #000000; margin: 12px 0 6px 0; border-right: 4px solid ${currentStyle.accent}; padding-right: 8px; background-color: ${currentStyle.bg}; padding-top: 3.5px; padding-bottom: 3.5px; display: flex; justify-content: space-between; align-items: center; border-radius: 4px; page-break-inside: avoid;">
          <span>المحور الأول: الميزانية العامة المركزية للبرنامج (ملخص مدمج ومجمع حسب المسار والمصرف)</span>
          <span style="font-size: 12px; font-weight: 800; color: #475569; margin-left: 10px;">(عدد القيود المدمجة: ${filteredGeneral.length})</span>
        </h3>

        <h4 style="font-size: 13.5px; font-weight: 950; color: #991b1b; margin: 8px 0 4px 0; padding-right: 4px; display: flex; justify-content: space-between; page-break-inside: avoid;">
          <span>● مصروفات ونفقات محاور البرنامج العام والمساعدات المعتمدة</span>
          <span style="font-weight: 950; color: #b45309;">إجمالي الصرف: -${formatEgpFromPiasters(generalBudgetAggregation.totalExpense)} جم</span>
        </h4>
        <div class="table-wrapper" style="margin-bottom: 12px; border: 1.5px solid #000000; border-radius: 6px; overflow: visible;">
          <table style="width: 100%; border-collapse: collapse; table-layout: auto;">
            <thead>
              <tr style="background-color: #fef2f2;">
                <th style="width: 8%; text-align: center; color: #000000; font-weight: 950; padding: 4px 6px; border: 1px solid #1e293b; font-size: 12.5px;">م</th>
                <th style="width: 52%; text-align: right; color: #000000; font-weight: 950; padding: 4px 6px; border: 1px solid #1e293b; font-size: 12.5px;">اسم المحور / مسار مصرف النفقات</th>
                <th style="width: 15%; text-align: center; color: #000000; font-weight: 950; padding: 4px 6px; border: 1px solid #1e293b; font-size: 12.5px;">عدد الحركات</th>
                <th style="width: 25%; text-align: left; padding-left: 8px; color: #000000; font-weight: 950; border: 1px solid #1e293b; direction: ltr; font-size: 12.5px;">إجمالي المنصرف</th>
              </tr>
            </thead>
            <tbody>
              ${Object.keys(generalBudgetAggregation.expense).length === 0 ? `
                <tr>
                  <td colspan="4" style="text-align: center; font-style: italic; color: #64748b; padding: 10px;">لا توجد مصروفات مسجلة</td>
                </tr>
              ` : Object.entries(generalBudgetAggregation.expense).map(([axisName, data], idx) => `
                <tr style="page-break-inside: avoid;">
                  <td style="text-align: center; font-weight: 900; background-color: #f8fafc; border: 1px solid #1e293b; padding: 4px; font-size: 13px;">${idx + 1}</td>
                  <td style="text-align: right; font-weight: 900; border: 1px solid #1e293b; padding: 4px 8px; font-size: 13px;">${axisName}</td>
                  <td style="text-align: center; font-weight: 800; color: #475569; border: 1px solid #1e293b; padding: 4px; font-size: 13px;">${data.count} حركة منصرف</td>
                  <td style="text-align: left; padding-left: 8px; font-weight: 950; color: #b45309; direction: ltr; border: 1px solid #1e293b; padding: 4px; font-size: 13.5px;">-${formatEgpFromPiasters(data.amount)} جم</td>
                </tr>
              `).join('')}
              <tr style="background-color: #fef2f2; font-weight: 950; page-break-inside: avoid;">
                <td colspan="2" style="text-align: right; border: 1px solid #1e293b; padding: 6px; font-size: 13.5px; color: #000000;">إجمالي مصروفات ونفقات الميزانية العامة المركزية المعتمدة لجميع المحاور</td>
                <td style="text-align: center; border: 1px solid #1e293b; padding: 6px; font-size: 13px; color: #475569;">
                  ${Object.values(generalBudgetAggregation.expense).reduce((sum, item) => sum + item.count, 0)} حركة
                </td>
                <td style="text-align: left; padding-left: 8px; color: #991b1b; direction: ltr; border: 1px solid #1e293b; padding: 6px; font-size: 14px;">
                  -${formatEgpFromPiasters(generalBudgetAggregation.totalExpense)} جم
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <h4 style="font-size: 13.5px; font-weight: 950; color: #16537e; margin: 10px 0 4px 0; padding-right: 4px; display: flex; justify-content: space-between; page-break-inside: avoid;">
          <span>● إيرادات تبرعات واشتراكات الميزانية العامة المعتمدة المودعة</span>
          <span style="font-weight: 950; color: #15803d;">إجمالي الإيراد الوارد: +${formatEgpFromPiasters(generalBudgetAggregation.totalIncome)} جم</span>
        </h4>
        <div class="table-wrapper" style="margin-bottom: 15px; border: 1.5px solid #000000; border-radius: 6px; overflow: visible;">
          <table style="width: 100%; border-collapse: collapse; table-layout: auto;">
            <thead>
              <tr style="background-color: #f0f9ff;">
                <th style="width: 8%; text-align: center; color: #000000; font-weight: 950; padding: 4px 6px; border: 1px solid #1e293b; font-size: 12.5px;">م</th>
                <th style="width: 52%; text-align: right; color: #000000; font-weight: 950; padding: 4px 6px; border: 1px solid #1e293b; font-size: 12.5px;">نوع الإيراد / مورد التمويل والتبرعات المجلوبة</th>
                <th style="width: 15%; text-align: center; color: #000000; font-weight: 950; padding: 4px 6px; border: 1px solid #1e293b; font-size: 12.5px;">عدد الحركات</th>
                <th style="width: 25%; text-align: left; padding-left: 8px; color: #000000; font-weight: 950; border: 1px solid #1e293b; direction: ltr; font-size: 12.5px;">إجمالي المحصل والوارد</th>
              </tr>
            </thead>
            <tbody>
              ${Object.keys(generalBudgetAggregation.income).length === 0 ? `
                <tr>
                  <td colspan="4" style="text-align: center; font-style: italic; color: #64748b; padding: 10px;">لا توجد موارد إيداع وتبرعات مسجلة</td>
                </tr>
              ` : Object.entries(generalBudgetAggregation.income).map(([typeKey, data], idx) => `
                <tr style="page-break-inside: avoid;">
                  <td style="text-align: center; font-weight: 900; background-color: #f8fafc; border: 1px solid #1e293b; padding: 4px; font-size: 13px;">${idx + 1}</td>
                  <td style="text-align: right; font-weight: 900; border: 1px solid #1e293b; padding: 4px 8px; font-size: 13px;">${typeKey}</td>
                  <td style="text-align: center; font-weight: 800; color: #475569; border: 1px solid #1e293b; padding: 4px; font-size: 13px;">${data.count} حركة إيداع</td>
                  <td style="text-align: left; padding-left: 8px; font-weight: 950; color: #15803d; direction: ltr; border: 1px solid #1e293b; padding: 4px; font-size: 13.5px;">+${formatEgpFromPiasters(data.amount)} جم</td>
                </tr>
              `).join('')}
              <tr style="background-color: #f0f9ff; font-weight: 950; page-break-inside: avoid;">
                <td colspan="2" style="text-align: right; border: 1px solid #1e293b; padding: 6px; font-size: 13.5px; color: #000000;">إجمالي جميع الإيرادات والتبرعات الواردة للبرنامج العام بالمركزي</td>
                <td style="text-align: center; border: 1px solid #1e293b; padding: 6px; font-size: 13px; color: #475569;">
                  ${Object.values(generalBudgetAggregation.income).reduce((sum, item) => sum + item.count, 0)} حركة
                </td>
                <td style="text-align: left; padding-left: 8px; color: #166534; direction: ltr; border: 1px solid #1e293b; padding: 6px; font-size: 14px;">
                  +${formatEgpFromPiasters(generalBudgetAggregation.totalIncome)} جم
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      `;
    }

    // Independent projects grouping
    const activeSeasons = [
      { key: 'adha', name: 'موسم عيد الأضحى المبارك', entries: filteredAdha, isIncluded: includeAdha },
      { key: 'ramadan', name: 'موسم رمضان المبارك وعيد الفطر', entries: filteredRamadan, isIncluded: includeRamadan },
      { key: 'winter', name: 'موسم الشتاء والبرودة (حملة الدفء)', entries: filteredWinter, isIncluded: includeWinter },
      { key: 'education', name: 'برنامج التكافل والتعليم الاجتماعي', entries: filteredEducation, isIncluded: includeEducation }
    ].filter(s => s.isIncluded && s.entries.length > 0);

    if (activeSeasons.length > 0) {
      if (includeGeneral && filteredGeneral.length > 0) {
        contentHtml += `<div style="margin-top: 15px; border-top: 2px dashed #000000; padding-top: 10px;"></div>`;
      }
      contentHtml += `
        <h3 style="font-weight: 900; font-size: 15.5px; margin: 15px 0 10px 0; color: #091e42; border-bottom: 2px solid #091e42; padding-bottom: 3.5px; page-break-inside: avoid;">المحور الثاني: ميزانيات البرامج والمشاريع الموسمية المستقلة (مسارات الإنفاق والإيداع المعين)</h3>
      `;

      activeSeasons.forEach(season => {
        contentHtml += `
          <h4 class="season-table-title" style="font-size: 14px; font-weight: 900; color: #000000; margin: 10px 0 4px 0; border-right: 4px solid ${currentStyle.accent}; padding-right: 6px; background-color: ${currentStyle.bg}; padding-top: 3px; padding-bottom: 3px; display: flex; justify-content: space-between; align-items: center; border-radius: 4px; page-break-inside: avoid;">
            <span>البرنامج الموسمي والمشروع الفرعي: ${season.name}</span>
            <span style="font-size: 11px; font-weight: 800; color: #475569; margin-left: 10px;">(عدد العمليات المعتمدة: ${season.entries.length})</span>
          </h4>
          <div class="table-wrapper" style="margin-bottom: 12px; border: 1.5px solid #000000; border-radius: 6px; overflow: visible;">
            <table style="width: 100%; border-collapse: collapse; table-layout: auto;">
              <thead>
                <tr>
                  <th style="width: 5%; text-align: center; background-color: #f1f5f9; color: #000000; font-weight: 900; padding: 5px 6px; border: 1px solid #1e293b; border-bottom: 3px solid #000000; font-size: 13px;">م</th>
                  <th style="width: 14%; text-align: center; background-color: #f1f5f9; color: #000000; font-weight: 900; padding: 5px 6px; border: 1px solid #1e293b; border-bottom: 3px solid #000000; font-size: 13px;">تاريخ الحركة</th>
                  <th style="width: 23%; text-align: right; background-color: #f1f5f9; color: #000000; font-weight: 900; padding: 5px 6px; border: 1px solid #1e293b; border-bottom: 3px solid #000000; font-size: 13px;">نوع الحركة</th>
                  <th style="width: 38%; text-align: right; background-color: #f1f5f9; color: #000000; font-weight: 900; padding: 5px 6px; border: 1px solid #1e293b; border-bottom: 3px solid #000000; font-size: 13px;">البيان التفصيلي المدون بالقيود</th>
                  <th style="width: 13%; text-align: left; padding-left: 8px; background-color: #f1f5f9; color: #000000; font-weight: 900; border: 1px solid #1e293b; border-bottom: 3px solid #000000; direction: ltr; white-space: nowrap; font-size: 13px;">مبلغ الحركة</th>
                  <th style="width: 7%; text-align: center; background-color: #f1f5f9; color: #000000; font-weight: 900; padding: 5px 6px; border: 1px solid #1e293b; border-bottom: 3px solid #000000; font-size: 13px;">المسؤول</th>
                </tr>
              </thead>
              <tbody>
                ${renderTableRows(season.entries)}
              </tbody>
            </table>
          </div>
        `;
      });
    }

    // Third Section: Under study & collection cases
    if (underStudyStats.count > 0) {
      if ((includeGeneral && filteredGeneral.length > 0) || activeSeasons.length > 0) {
        contentHtml += `<div style="margin-top: 15px; border-top: 2px dashed #000000; padding-top: 10px;"></div>`;
      }
      contentHtml += `
        <h3 class="section-subtitle" style="font-size: 15px; font-weight: 900; color: #000000; margin: 12px 0 6px 0; border-right: 4px solid #d97706; padding-right: 8px; background-color: #fffbeb; padding-top: 3.5px; padding-bottom: 3.5px; display: flex; justify-content: space-between; align-items: center; border-radius: 4px; page-break-inside: avoid; border: 1px solid #fde68a;">
          <span>ثالثاً: المطالبات والطلبات الإغاثية والتشغيلية تحت الدراسة والتحصيل (بانتظار الاعتماد المالي)</span>
          <span style="font-size: 12px; font-weight: 800; color: #b45309; margin-left: 10px;">(عدد الحالات الكلي: ${underStudyStats.count} طلب معلق)</span>
        </h3>
        <div class="table-wrapper" style="margin-bottom: 12px; border: 1.5px solid #d97706; border-radius: 6px; overflow: visible;">
          <table style="width: 100%; border-collapse: collapse; table-layout: auto;">
            <thead>
              <tr style="background-color: #fffbeb;">
                <th style="width: 8%; text-align: center; color: #78350f; font-weight: 950; padding: 4px 6px; border: 1px solid #d97706; font-size: 12.5px;">م</th>
                <th style="width: 52%; text-align: right; color: #78350f; font-weight: 950; padding: 4px 6px; border: 1px solid #d97706; font-size: 12.5px;">محور وتصنيف المعونة المطلوب / نوع الحالات ومسار البحث الاجتماعي قيد المراجعة</th>
                <th style="width: 15%; text-align: center; color: #78350f; font-weight: 950; padding: 4px 6px; border: 1px solid #d97706; font-size: 12.5px;">عدد الطلبات المعلقة</th>
                <th style="width: 25%; text-align: left; padding-left: 8px; color: #78350f; font-weight: 950; border: 1px solid #d97706; direction: ltr; font-size: 12.5px;">إجمالي المبالغ تحت الدراسة والتحصيل</th>
              </tr>
            </thead>
            <tbody>
              ${Object.entries(underStudyStats.axes).map(([axisName, data], idx) => `
                <tr style="page-break-inside: avoid;">
                  <td style="text-align: center; font-weight: 900; background-color: #fffbeb; border: 1px solid #d97706; padding: 4px; font-size: 13px;">${idx + 1}</td>
                  <td style="text-align: right; font-weight: 900; border: 1px solid #d97706; padding: 4px 8px; font-size: 13px;">${axisName}</td>
                  <td style="text-align: center; font-weight: 800; color: #b45309; border: 1px solid #d97706; padding: 4px; font-size: 13px;">${data.count} طلب تشغيلي</td>
                  <td style="text-align: left; padding-left: 8px; font-weight: 950; color: #b45309; direction: ltr; border: 1px solid #d97706; padding: 4px; font-size: 13.5px;">${formatEgpFromPiasters(data.amount)} جم</td>
                </tr>
              `).join('')}
              <tr style="background-color: #fffbeb; font-weight: 950; border-top: 2px solid #d97706; page-break-inside: avoid;">
                <td colspan="2" style="text-align: right; border: 1px solid #d97706; padding: 6px; font-size: 13.5px; color: #78350f;">مجموع المبالغ المقدرة والمخصصات المرصودة للطلبات والحالات تحت الدراسة</td>
                <td style="text-align: center; border: 1px solid #d97706; padding: 6px; font-size: 13px; color: #b45309;">${underStudyStats.count} حالة إجمالية</td>
                <td style="text-align: left; padding-left: 8px; color: #b45309; direction: ltr; border: 1px solid #d97706; padding: 6px; font-size: 14px;">${formatEgpFromPiasters(underStudyStats.totalAmount)} جم</td>
              </tr>
            </tbody>
          </table>
        </div>
      `;
    }

    if (!contentHtml) {
      contentHtml = `
        <div style="text-align: center; padding: 30px; border: 1.5px dashed #cbd5e1; border-radius: 8px; font-weight: 900; color: #475569; font-size: 16px;">
          لا توجد أي معاملات مسجلة تندرج تحت محددات التصفية والفترة المعينة المحددة من ${startDate} إلى ${endDate}.
        </div>
      `;
    }

    const html = `
      <html dir="rtl" lang="ar">
        <head>
          <meta charset="utf-8">
          <title>التقرير المالي الموحد لحسابات ومشاريع الخير</title>
          <style>
            @import url('https://fonts.googleapis.com/css2?family=Zain:wght@200;300;400;700;800;900&display=swap');
            
            @page {
              size: A4 portrait;
              margin: 10mm 12mm;
            }
            
            * {
              box-sizing: border-box;
            }
            
            body {
              font-family: 'Zain', sans-serif;
              color: #000000;
              background-color: #ffffff;
              margin: 0;
              padding: 0;
              font-size: 14px;
              line-height: 1.3;
              -webkit-print-color-adjust: exact !important;
              print-color-adjust: exact !important;
            }
            
            .document-frame {
              border: 3px double #1e293b;
              padding: 15px;
              border-radius: 8px;
              background-color: #ffffff;
            }
            
            .print-container {
              width: 100%;
            }
            
            .doc-header {
              display: grid;
              grid-template-columns: 14% 56% 30%;
              align-items: center;
              border-bottom: 2px solid #000000;
              padding-bottom: 8px;
              margin-bottom: 12px;
            }
            
            .header-logo-box {
              text-align: right;
            }
            
            .header-logo {
              max-height: 70px;
              width: auto;
              object-fit: contain;
              border-radius: 6px;
            }
            
            .header-title-box {
              text-align: center;
              padding: 0 10px;
            }
            
            .header-org {
              font-size: 21px;
              font-weight: 950;
              margin: 0;
              color: #0d1b2a;
              letter-spacing: -0.5px;
            }
            
            .header-subtitle {
              font-size: 15px;
              font-weight: 900;
              margin: 2px 0 0 0;
              color: #1e293b;
            }
            
            .header-left-meta {
              text-align: left;
              font-size: 12.5px;
              color: #1e293b;
              line-height: 1.45;
            }
            
            .section-title {
              font-size: 15.5px;
              font-weight: 950;
              color: #000000;
              background-color: #f1f5f9;
              border-right: 5px solid #1e293b;
              padding: 4px 10px;
              margin: 12px 0 8px 0;
              display: flex;
              justify-content: space-between;
              align-items: center;
              border-radius: 3px;
              page-break-inside: avoid;
            }
            
            .section-title-tag {
              font-size: 11px;
              font-weight: 800;
              color: #334155;
              border: 1px dashed #64748b;
              padding: 1px 6px;
              border-radius: 4px;
            }
            
            .stats-grid {
              display: grid;
              grid-template-columns: repeat(3, 1fr);
              gap: 8px;
              margin-bottom: 12px;
              page-break-inside: avoid;
            }
            
            .stat-box {
              border: 1px solid #1e293b;
              border-radius: 6px;
              padding: 5px 8px;
              background-color: #fcfcfc;
              text-align: center;
            }
            
            .stat-title {
              font-size: 11.5px;
              font-weight: 900;
              color: #475569;
              margin-bottom: 2px;
              display: block;
            }
            
            .stat-value {
              font-size: 17px;
              font-weight: 950;
              color: #000000;
            }
            
            .stat-subtext {
              font-size: 11px;
              color: #64748b;
              margin-top: 1px;
            }
            
            .table-wrapper {
              page-break-inside: auto;
            }
            
            table {
              width: 100%;
              border-collapse: collapse;
            }
            
            tr {
              page-break-inside: avoid;
            }
            
            th {
              border: 1px solid #1e293b;
              padding: 5px 6px;
              font-size: 13px;
              font-weight: 950;
              background-color: #f1f5f9;
            }
            
            td {
              border: 1px solid #1e293b;
              padding: 5px 6px;
              font-size: 13.5px;
              line-height: 1.25;
            }
            
            .footer-row {
              margin-top: 25px;
              border-top: 2.5px solid #000000;
              padding-top: 8px;
              display: grid;
              grid-template-columns: repeat(3, 1fr);
              text-align: center;
              font-size: 12.5px;
              font-weight: 950;
              color: #1e293b;
              page-break-inside: avoid;
              background-color: #fafafa;
              border-radius: 0 0 8px 8px;
            }
            
            .signature-box {
              padding: 5px 0;
            }
            
            .sig-title {
              font-weight: 950;
              color: #000000;
              font-size: 13px;
              margin-bottom: 2px;
            }
            
            .sig-desc {
              font-style: italic;
              color: #475569;
              font-size: 11.5px;
            }
          </style>
        </head>
        <body>
          <div class="document-frame">
            <div class="print-container">
              <!-- Header Section -->
              <div class="doc-header">
                <div class="header-logo-box">
                  <img src="/branding/logo-icon.png" alt="Logo" class="header-logo" onerror="this.onerror=null; this.src='/branding/logo-icon.png'; this.style.display='inline-block';" />
                </div>
                <div class="header-title-box">
                  <h1 class="header-org">${activeOrgNameModule}</h1>
                  <h2 class="header-subtitle">التقرير المالي المدمج الموحد لحركة جميع الحسابات والمشاريع</h2>
                </div>
                <div class="header-left-meta">
                  <div><b>تاريخ التحرير:</b> ${formattedDate}</div>
                  <div><b>فترة التقرير:</b> من ${formatDocDate(startDate)} إلى ${formatDocDate(endDate)}</div>
                  <div><b>إجمالي القيود بالتقرير:</b> <span style="font-weight: 950; color: ${currentStyle.accent};">${stats.overall.count} قيد مالي</span></div>
                </div>
              </div>

              <!-- First Section: Broad Financial Analysis -->
              <div class="section-title">
                <span>أولاً: ملخص المركز المالي الشامل للموازنة الموحدة</span>
                <span class="section-title-tag">الفترة المالية</span>
              </div>
              
              <div class="stats-grid">
                <!-- Card 1: General Central Budget Stats -->
                <div class="stat-box" style="border-right: 4px solid #8b5cf6; background-color: #f5f3ff;">
                  <span class="stat-title">الميزانية العامة المركزية</span>
                  <div class="stat-value" style="color: #6d28d9;">
                    ${formatEgpFromPiasters(stats.general.balance)} جم
                  </div>
                  <div class="stat-subtext" style="color: #5b21b6; font-weight: 800;">
                    الوارد: +${formatEgpFromPiasters(stats.general.income)} | الصرف: -${formatEgpFromPiasters(stats.general.outcome)}
                  </div>
                </div>

                <!-- Card 2: Consolidated Seasonal Projects Stats -->
                <div class="stat-box" style="border-right: 4px solid #3b82f6; background-color: #eff6ff;">
                  <span class="stat-title">مجموع البرامج والمواسم الأربعة</span>
                  <div class="stat-value" style="color: #1d4ed8;">
                    ${formatEgpFromPiasters(stats.seasons.balance)} جم
                  </div>
                  <div class="stat-subtext" style="color: #1e40af; font-weight: 800;">
                    الوارد: +${formatEgpFromPiasters(stats.seasons.income)} | الصرف: -${formatEgpFromPiasters(stats.seasons.spent)}
                  </div>
                </div>

                <!-- Card 3: Grand Combined Stats -->
                <div class="stat-box" style="border-right: 4px solid #10b981; background-color: #f0fdf4;">
                  <span class="stat-title">الرصيد الكلي الإجمالي الموحد</span>
                  <div class="stat-value" style="color: #047857;">
                    ${formatEgpFromPiasters(stats.overall.balance)} جم
                  </div>
                  <div class="stat-subtext" style="color: #065f46; font-weight: 800;">
                    المجموع الوارد: +${formatEgpFromPiasters(stats.overall.income)} | الخارج: -${formatEgpFromPiasters(stats.overall.spent)}
                  </div>
                </div>
              </div>

              <!-- Banner Card: Cases under progress & study (لم تُعتمد ميزانيتها للصرف الفعلي بعد) -->
              <div class="stat-box" style="margin-top: 5px; margin-bottom: 12px; border-right: 4px solid #d97706; background-color: #fffbeb; text-align: right; padding: 6px 12px; display: flex; justify-content: space-between; align-items: center; border: 1px solid #fde68a; border-radius: 6px; page-break-inside: avoid;">
                <div>
                  <span style="font-weight: 950; font-size: 13px; color: #b45309; display: block; margin-bottom: 2px;">● الحالات والطلبات قيد المراجعة وتحت الدراسة والتحصيل (بانتظار الاعتماد المالي)</span>
                  <span style="font-size: 11px; color: #78350f; font-weight: 500;">مجموعة الطلبات والمساعدات الإنسانية والاحتياجات التشغيلية قيد البحث الاجتماعي والتدقيق المالي ولم تُدرج بالمصروفات الفعلية بعد.</span>
                </div>
                <div style="text-align: left; padding-left: 5px; white-space: nowrap;">
                  <span style="font-size: 16px; font-weight: 950; color: #b45309; display: block; direction: ltr;">${formatEgpFromPiasters(underStudyStats.totalAmount)} جم</span>
                  <span style="font-size: 11.5px; font-weight: 850; color: #78350f; display: block;">الحالات: ${underStudyStats.count} حالة قيد الدراسة</span>
                </div>
              </div>

              <!-- Second Section: Consolidated Lists -->
              <div class="section-title" style="margin-top: 15px;">
                <span>ثانياً: دفاتر القيود التفصيلية كشوفات الحركة التفصيلية</span>
                <span class="section-title-tag">حسب المشاريع والمحاور</span>
              </div>

              ${contentHtml}

            </div>

            <!-- Footer Signatures -->
            <div class="footer-row">
              <div class="signature-box" style="border-left: 1px solid #cbd5e1;">
                <div class="sig-title">المسؤول عن الحسابات والمراجعة</div>
                <div class="sig-desc">توقيع المسؤول المالي المختص</div>
                <div style="margin-top: 25px; border-bottom: 1.5px dotted #94a3b8; width: 60%; margin-right: auto; margin-left: auto;"></div>
              </div>
              <div class="signature-box" style="border-left: 1px solid #cbd5e1;">
                <div class="sig-title">أمين صندوق المنصة</div>
                <div class="sig-desc">الاعتماد والتأكيد الرسمي للحركات</div>
                <div style="margin-top: 25px; border-bottom: 1.5px dotted #94a3b8; width: 60%; margin-right: auto; margin-left: auto;"></div>
              </div>
              <div class="signature-box">
                <div class="sig-title">رئيس مجلس الإدارة</div>
                <div class="sig-desc">المراجعة الختامية لـ ${activeOrgNameModule}</div>
                <div style="margin-top: 25px; border-bottom: 1.5px dotted #94a3b8; width: 60%; margin-right: auto; margin-left: auto;"></div>
              </div>
            </div>
          </div>

          <script>
            window.onload = function() {
              setTimeout(function() {
                window.print();
              }, 400);
            };
          </script>
        </body>
      </html>
    `;

    printWindow.document.write(html);
    printWindow.document.close();
  };

  const isInvalid = startDate && endDate && startDate > endDate;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
        {/* Backdrop */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm"
        />

        {/* Modal Container */}
        <motion.div
          initial={{ scale: 0.95, opacity: 0, y: 10 }}
          animate={{ scale: 1, opacity: 1, y: 0 }}
          exit={{ scale: 0.95, opacity: 0, y: 10 }}
          className="bg-white dark:bg-slate-900 w-full max-w-2xl rounded-[2.5rem] shadow-2xl border border-slate-100 dark:border-slate-800 relative z-10 text-right flex flex-col max-h-[90vh] overflow-hidden"
          dir="rtl"
        >
          {/* Header */}
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 p-8 pb-5 flex-shrink-0">
            <div className="flex items-center gap-3">
              <div className={`p-3 rounded-2xl ${scheme.bgLight} ${scheme.text}`}>
                <FileText className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-xl font-black text-slate-900 dark:text-white">توليد تقرير الحسابات الموحد المدمج</h3>
                <p className="text-xs text-slate-400 font-bold mt-1">يجمع موازنة وكشوفات ميزانية البرنامج العام ومشاريع الخير الأربعة المستقلة بمكان واحد</p>
              </div>
            </div>
            <button
              onClick={onClose}
              className="p-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-850 rounded-xl transition"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Scrollable Content Container */}
          <div className="p-8 py-5 overflow-y-auto space-y-6 flex-1 min-h-0 scrollbar-thin scrollbar-thumb-slate-200 dark:scrollbar-thumb-slate-800">
            {/* Date Range Inputs */}
            <div>
              <h4 className="text-xs font-black text-slate-800 dark:text-slate-200 mb-3 flex items-center gap-1.5">
                <Calendar className={`w-4 h-4 ${scheme.text}`} />
                تحديد نطاق مدة وفترة التقرير المطلوب:
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold text-slate-400 block">تاريخ بداية الفترة (من):</label>
                  <input
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className={`w-full p-3 text-sm bg-slate-50 dark:bg-slate-850 border border-slate-200 dark:border-slate-800 rounded-2xl outline-none font-bold text-slate-800 dark:text-white focus:ring-2 ${scheme.ring} transition`}
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold text-slate-400 block">تاريخ نهاية الفترة (إلى):</label>
                  <input
                    type="date"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className={`w-full p-3 text-sm bg-slate-50 dark:bg-slate-850 border border-slate-200 dark:border-slate-800 rounded-2xl outline-none font-bold text-slate-800 dark:text-white focus:ring-2 ${scheme.ring} transition`}
                  />
                </div>
              </div>
              {isInvalid && (
                <div className="flex items-center gap-2 mt-3 p-3 bg-red-50 dark:bg-red-950/20 text-red-600 dark:text-red-400 rounded-xl border border-red-100 dark:border-red-900/30">
                  <AlertCircle className="w-5 h-5 flex-shrink-0" />
                  <span className="text-xs font-bold">خطأ: تاريخ بداية الفترة لا يمكن أن يكون بعد تاريخ نهاية الفترة المحددة.</span>
                </div>
              )}
            </div>

            {/* Inclusions Checkbox Section */}
            <div>
              <h4 className="text-xs font-black text-slate-800 dark:text-slate-200 mb-3 flex items-center gap-1.5">
                <CheckCircle className={`w-4 h-4 ${scheme.text}`} />
                تضمين وتحديد الحسابات والموازنات المدرجة بالتقرير:
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-50 dark:bg-slate-850/50 p-4 rounded-3xl border border-slate-100 dark:border-slate-800/60">
                <label className="flex items-center gap-2.5 p-2 bg-white dark:bg-slate-900 rounded-xl border border-slate-150 dark:border-slate-800 cursor-pointer hover:border-slate-300 dark:hover:border-slate-700 transition">
                  <input
                    type="checkbox"
                    checked={includeGeneral}
                    onChange={(e) => setIncludeGeneral(e.target.checked)}
                    className="rounded text-emerald-600 focus:ring-emerald-500 w-4 h-4"
                  />
                  <div>
                    <span className="text-xs font-black text-slate-800 dark:text-slate-100 block">الميزانية العامة ولجنة الصندوق</span>
                    <span className="text-[10px] text-slate-400 block font-bold">{filteredGeneral.length} معاملة بالمسار</span>
                  </div>
                </label>

                <label className="flex items-center gap-2.5 p-2 bg-white dark:bg-slate-900 rounded-xl border border-slate-150 dark:border-slate-800 cursor-pointer hover:border-slate-300 dark:hover:border-slate-700 transition">
                  <input
                    type="checkbox"
                    checked={includeAdha}
                    onChange={(e) => setIncludeAdha(e.target.checked)}
                    className="rounded text-emerald-600 focus:ring-emerald-555 w-4 h-4"
                  />
                  <div>
                    <span className="text-xs font-black text-slate-800 dark:text-slate-100 block">عيد الأضحى المبارك</span>
                    <span className="text-[10px] text-slate-400 block font-bold">{filteredAdha.length} معاملة بالمسار</span>
                  </div>
                </label>

                <label className="flex items-center gap-2.5 p-2 bg-white dark:bg-slate-900 rounded-xl border border-slate-150 dark:border-slate-800 cursor-pointer hover:border-slate-300 dark:hover:border-slate-700 transition">
                  <input
                    type="checkbox"
                    checked={includeRamadan}
                    onChange={(e) => setIncludeRamadan(e.target.checked)}
                    className="rounded text-emerald-600 focus:ring-emerald-555 w-4 h-4"
                  />
                  <div>
                    <span className="text-xs font-black text-slate-800 dark:text-slate-100 block">رمضان المبارك وعيد الفطر</span>
                    <span className="text-[10px] text-slate-400 block font-bold">{filteredRamadan.length} معاملة بالمسار</span>
                  </div>
                </label>

                <label className="flex items-center gap-2.5 p-2 bg-white dark:bg-slate-900 rounded-xl border border-slate-150 dark:border-slate-800 cursor-pointer hover:border-slate-300 dark:hover:border-slate-700 transition">
                  <input
                    type="checkbox"
                    checked={includeWinter}
                    onChange={(e) => setIncludeWinter(e.target.checked)}
                    className="rounded text-emerald-600 focus:ring-emerald-555 w-4 h-4"
                  />
                  <div>
                    <span className="text-xs font-black text-slate-800 dark:text-slate-100 block">حملة الشتاء والبرودة</span>
                    <span className="text-[10px] text-slate-400 block font-bold">{filteredWinter.length} معاملة بالمسار</span>
                  </div>
                </label>

                <label className="flex items-center gap-2.5 p-2 bg-white dark:bg-slate-900 rounded-xl border border-slate-150 dark:border-slate-800 cursor-pointer hover:border-slate-300 dark:hover:border-slate-700 transition sm:col-span-2">
                  <input
                    type="checkbox"
                    checked={includeEducation}
                    onChange={(e) => setIncludeEducation(e.target.checked)}
                    className="rounded text-emerald-600 focus:ring-emerald-555 w-4 h-4"
                  />
                  <div>
                    <span className="text-xs font-black text-slate-800 dark:text-slate-100 block">برنامج التكافل والتعليم الاجتماعي</span>
                    <span className="text-[10px] text-slate-400 block font-bold">{filteredEducation.length} معاملة بالمسار</span>
                  </div>
                </label>
              </div>
            </div>

            {/* Simple Realtime Preview */}
            <div className="bg-slate-50 dark:bg-slate-850 p-4 rounded-3xl border border-slate-100 dark:border-slate-800/40 text-xs text-slate-500 font-bold grid grid-cols-3 text-center">
              <div>
                <span className="block text-slate-400 mb-0.5">عدد السجلات المشمولة:</span>
                <span className="text-slate-800 dark:text-slate-200 font-black text-sm">{stats.overall.count} قيد مالي</span>
              </div>
              <div className="border-x border-slate-200/50 dark:border-slate-800">
                <span className="block text-slate-400 mb-0.5">وارد التبرعات الكلي:</span>
                <span className="text-emerald-600 dark:text-emerald-400 font-black text-sm">+{formatEgpFromPiasters(stats.overall.income)} جم</span>
              </div>
              <div>
                <span className="block text-slate-400 mb-0.5">منصرف الإنفاق الكلي:</span>
                <span className="text-amber-600 dark:text-amber-400 font-black text-sm">-{formatEgpFromPiasters(stats.overall.spent)} جم</span>
              </div>
            </div>
          </div>

          {/* Dialog Action Buttons */}
          <div className="flex gap-3 border-t border-slate-100 dark:border-slate-800 p-8 pt-5 justify-end flex-shrink-0 bg-slate-50/50 dark:bg-slate-900/50">
            <button
              onClick={onClose}
              className="px-6 py-3 text-sm font-black text-slate-500 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-850 rounded-2xl transition"
            >
              إلغاء المعاينة
            </button>
            <button
              onClick={handlePrint}
              disabled={isInvalid || stats.overall.count === 0}
              className={`flex items-center gap-2 px-8 py-3 text-sm font-black text-white rounded-2xl transition ${scheme.button} disabled:opacity-50 disabled:cursor-not-allowed`}
            >
              <Printer className="w-5 h-5" />
              <span>توليد وطباعة الكشف الموحد</span>
            </button>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
