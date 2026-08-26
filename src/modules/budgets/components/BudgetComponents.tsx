import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { toast } from 'sonner';
import {
  ArrowRight,
  Banknote,
  Calendar,
  Clock,
  Edit,
  FileText,
  PiggyBank,
  PlusCircle,
  Printer,
  Save,
  Search,
  SearchX,
  Target,
  Trash2,
  TrendingUp,
  Wallet,
  X
} from 'lucide-react';
import {
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip
} from 'recharts';

import {
  createBudgetEntry,
  deleteBudgetEntry,
  updateBudgetEntry
} from '../../../lib/finance/budgetEntries';
import { generateFinancialIdempotencyKey } from '../../../lib/finance/transactions';
import {
  collection as firestoreCollection,
  db,
  deleteDoc,
  doc as firestoreDoc,
  handleFirestoreError,
  logActivity,
  OperationType,
  setDoc,
  updateDoc
} from '../../../firebase';
import { useOrganization } from '../../../components/dashboard/OrganizationContext';
import { cn, getRequestTotal, getRequestRequestedTotal, getSafeISODate, formatNumber } from '../../../lib/utils';
import { formatEgpFromPiasters, readAidValuePiasters, readAmountPiasters } from '../../../lib/finance/money';
import { AidRequest, AidStatus, Beneficiary, BudgetEntry, BudgetEstimate, PERMISSIONS, User } from '../../../types';
import { buildSelectableProgramAxes } from '../../../lib/policy/programAxes';
import { RoleManager } from '../../../services/governance/RoleManager';
import { isRequestLinkedBudgetEntry } from '../budgetHelpers';
import { BudgetReportModal } from '../../reports/components/BudgetReportModal';
import { CombinedReportModal } from '../../../components/CombinedReportModal';
import { computeBudgetTotals } from '../../../lib/dashboard/kpiMetrics';

type PrintField<T = any> = {
  id: string;
  label: string;
  selected: boolean;
  getValue: (item: T, index: number) => React.ReactNode;
};

type PrintOptionsModalProps = {
  theme?: string;
  title: string;
  subtitle?: string;
  data: any[];
  availableFields: PrintField[];
  onClose: () => void;
};

const requireOrganizationId = (...candidates: Array<string | null | undefined>) => {
  const organizationId = candidates.find(value => typeof value === 'string' && value.trim().length > 0)?.trim();
  if (!organizationId) {
    throw new Error('activeOrgId is required for organization-scoped writes');
  }
  return organizationId;
};

const categoryLabels: { [key: string]: string } = {
  Collection: 'تحصيل',
  Expense: 'مصروفات',
  Payment: 'مدفوعات',
  All: 'كافة البنود'
};

const categoryColors: { [key: string]: string } = {
  Collection: 'emerald',
  Expense: 'red',
  Payment: 'indigo',
  All: 'slate'
};

const canManageBudget = (user: User) => RoleManager.hasPermission(user.role, PERMISSIONS.MANAGE_BUDGET, user.permissions);
const canBudgetPermission = (user: User, permission: string) => RoleManager.hasPermission(user.role, permission, user.permissions) || canManageBudget(user);

export function BudgetManager({ 
  theme = 'emerald',
  entries, 
  budgetEstimates = [],
  user, 
  requests, 
  beneficiaries, 
  projectMode,
  adhaBudgetEntries = [],
  ramadanBudgetEntries = [],
  winterBudgetEntries = [],
  educationBudgetEntries = [],
  organizationName,
  PrintOptionsModal,
  selectedYear
}: { 
  theme?: string,
  entries: BudgetEntry[], 
  budgetEstimates?: BudgetEstimate[],
  user: User, 
  requests: AidRequest[], 
  beneficiaries: Beneficiary[], 
  projectMode?: string,
  adhaBudgetEntries?: any[],
  ramadanBudgetEntries?: any[],
  winterBudgetEntries?: any[],
  educationBudgetEntries?: any[],
  organizationName: string,
  PrintOptionsModal: React.ComponentType<PrintOptionsModalProps>,
  selectedYear?: number
}) {
  const { activeOrgId } = useOrganization();
  const selectableProgramAxes = buildSelectableProgramAxes(activeOrgId);
  const styles = {
    emerald: {
      accent: "text-emerald-700 bg-emerald-50 ring-emerald-100",
      accentText: "text-emerald-600",
      accentBg: "bg-emerald-600",
      button: "bg-emerald-600 hover:bg-emerald-700 shadow-emerald-100",
      inputFocus: "focus:border-emerald-500",
      icon: "text-emerald-500"
    },
    professional: {
      accent: "text-blue-700 bg-blue-50 ring-blue-100",
      accentText: "text-blue-600",
      accentBg: "bg-blue-600",
      button: "bg-blue-600 hover:bg-blue-700 shadow-blue-100",
      inputFocus: "focus:border-blue-500",
      icon: "text-blue-500"
    },
    warm: {
      accent: "text-amber-700 bg-amber-50 ring-amber-100",
      accentText: "text-amber-600",
      accentBg: "bg-amber-600",
      button: "bg-amber-600 hover:bg-amber-700 shadow-amber-100",
      inputFocus: "focus:border-amber-500",
      icon: "text-amber-600"
    }
  };

  const currentStyle = styles[theme as keyof typeof styles] || styles.emerald;
  const [showAddModal, setShowAddModal] = useState(false);
  const [showCombinedReportModal, setShowCombinedReportModal] = useState(false);
  const [showReport, setShowReport] = useState(false);
  const [categoryFilter, setCategoryFilter] = useState<'All' | 'Collection' | 'Expense' | 'Payment'>('All');
  const [axisFilter, setAxisFilter] = useState<string>(projectMode || 'All');
  const [editingEntry, setEditingEntry] = useState<BudgetEntry | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<BudgetEntry | null>(null);
  const [showEstimateModal, setShowEstimateModal] = useState(false);
  const [editingEstimate, setEditingEstimate] = useState<BudgetEstimate | null>(null);

  // Default to current year or full range if needed
  const currentYear = selectedYear || new Date().getFullYear();
  const [dateFilter, setDateFilter] = useState({ 
    start: `${currentYear}-01-01`, 
    end: `${currentYear}-12-31` 
  });

  useEffect(() => {
    setDateFilter({
      start: `${currentYear}-01-01`,
      end: `${currentYear}-12-31`
    });
  }, [currentYear]);

  // Calculate reserved funds (Pending, Inspection, Finance)
  const reservedFunds = useMemo(() => {
    return requests.filter(r => {
      const isPending = r.status === AidStatus.Pending || 
                       r.status === AidStatus.Reserved ||
                       r.status === AidStatus.Inspection || 
                       r.status === AidStatus.Finance;
      if (!isPending) return false;
      
      return true;
    }).reduce((sum, r) => sum + getRequestRequestedTotal(r), 0);
  }, [requests, axisFilter]);

  // Calculate cases under study count
  const pendingCasesCount = useMemo(() => {
    return requests.filter(r => 
      r.status === AidStatus.Pending || 
      r.status === AidStatus.Reserved ||
      r.status === AidStatus.Inspection || 
      r.status === AidStatus.Finance
    ).length;
  }, [requests]);

  // Calculate paid aid requests for selected period
  const periodAidRequests = useMemo(() => {
    const syncedBudgetRequestIds = new Set(
      entries
        .map(entry => (entry as any).requestId)
        .filter(Boolean)
    );

    return requests.filter(r => {
      if (syncedBudgetRequestIds.has(r.id)) return false;

      const isPaid = r.status === AidStatus.Paid;
      const amount = getRequestTotal(r);
      
      const dateToUse = r.approvedAt || (r.financeApproval?.timestamp) || r.createdAt;
      const dateStr = getSafeISODate(dateToUse);
      if (!dateStr) return false;
      
      if (!(isPaid && amount > 0)) return false;
      if (dateFilter.start && dateStr < dateFilter.start) return false;
      if (dateFilter.end && dateStr > dateFilter.end) return false;

      return true;
    });
  }, [requests, entries, dateFilter, axisFilter]);

  const periodEntries = useMemo(() => {
    // Filter manuals: if an entry is independent, only show it if we are filtering for its axis
    const manualCandidates = entries.filter(e => {
      if (axisFilter === 'All') {
        return !e.isIndependent;
      }
      return e.programAxis === axisFilter;
    });
    const seenSyncedRequestIds = new Set<string>();
    const manuals = manualCandidates.filter(e => {
      const requestId = (e as any).requestId;
      if (!requestId) return true;
      if (seenSyncedRequestIds.has(requestId)) return false;
      seenSyncedRequestIds.add(requestId);
      return true;
    });
    
    const virtuals: any[] = [];
    
    periodAidRequests.forEach(r => {
      const ben = beneficiaries.find(b => b.id === r.beneficiaryId);
      const dateToUse = r.approvedAt || (r.financeApproval?.timestamp) || r.createdAt;
      const dateStr = getSafeISODate(dateToUse);
      
      r.aidItems.forEach((item, idx) => {
        const approvedPiasters = readAidValuePiasters(item, 'approved');
        if (approvedPiasters > 0) {
          virtuals.push({
            id: `virtual-${r.id}-${idx}`,
            year: dateStr ? parseInt(dateStr.split('-')[0]) : currentYear,
            category: 'Expense' as const,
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
    });

    const summaries: any[] = [];

    return [...manuals, ...virtuals, ...summaries]
      .filter(e => {
        if (dateFilter.start && e.date < dateFilter.start) return false;
        if (dateFilter.end && e.date > dateFilter.end) return false;
        return true;
      })
      // Entries without a date sort to the end rather than throwing; a single
      // dateless record used to take the whole budget screen down.
      .sort((a, b) => String(a.date ?? '').localeCompare(String(b.date ?? '')));
  }, [entries, dateFilter, periodAidRequests, beneficiaries, currentYear, axisFilter, requests]);

  const filteredEntries = periodEntries.filter(e => {
    const categoryMatch = categoryFilter === 'All' || e.category === categoryFilter;
    const axisMatch = axisFilter === 'All' || e.programAxis === axisFilter;
    return categoryMatch && axisMatch;
  });

  const totals = useMemo(() => {
    const base = computeBudgetTotals(entries, requests, {
      selectedYear: currentYear,
      organizationId: activeOrgId,
      startDate: dateFilter.start,
      endDate: dateFilter.end,
      axisFilter,
      reservedFundsPiasters: reservedFunds
    });

    const summaryCollection = periodEntries
      .filter(e => (e as { isSummary?: boolean }).isSummary && e.category === 'Collection')
      .reduce((sum, e) => sum + readAmountPiasters(e), 0);
    const summaryExpense = periodEntries
      .filter(e => (e as { isSummary?: boolean }).isSummary && e.category === 'Expense')
      .reduce((sum, e) => sum + readAmountPiasters(e), 0);

    const collection = base.collection + summaryCollection;
    const expense = base.expense + summaryExpense;
    const payment = base.payment;

    return {
      collection,
      expense,
      payment,
      balance: collection - expense - payment,
      manualExpense: base.manualExpense,
      aidExpense: base.aidDisbursement,
      reserved: base.reserved,
      totalOutflow: base.totalOutflow
    };
  }, [entries, requests, activeOrgId, currentYear, dateFilter, axisFilter, reservedFunds, periodEntries]);

  const canManage = canManageBudget(user);

  const handleDelete = async (entryId: string) => {
    if (!canManage) {
      toast.error('ليس لديك صلاحية إدارة الميزانية');
      return;
    }

    try {
      requireOrganizationId(activeOrgId);
      await deleteBudgetEntry(entryId);
      await logActivity(user.uid, 'حذف بند ميزانية', `تم حذف بند من الميزانية`);
      toast.success('تم حذف البند بنجاح');
      setConfirmDelete(null);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, 'budgets');
      toast.error('فشل حذف البند. تأكد من الصلاحيات.');
    }
  };

  const handleDeleteEstimate = async (estimate: BudgetEstimate) => {
    if (!canBudgetPermission(user, PERMISSIONS.BUDGET_DELETE)) {
      toast.error('ليس لديك صلاحية حذف الميزانية التقديرية');
      return;
    }
    if (!window.confirm(`هل تريد حذف تقدير بند "${estimate.itemName}"؟`)) return;
    try {
      const organizationId = requireOrganizationId(activeOrgId);
      await deleteDoc(firestoreDoc(db, 'organizations', organizationId, 'budgetEstimates', estimate.id));
      await logActivity(user.uid, 'حذف تقدير ميزانية', `تم حذف تقدير بند "${estimate.itemName}"`, estimate, null);
      toast.success('تم حذف التقدير');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, 'budgetEstimates');
    }
  };

  const handleApproveEstimate = async (estimate: BudgetEstimate) => {
    if (!canBudgetPermission(user, PERMISSIONS.BUDGET_APPROVE)) {
      toast.error('ليس لديك صلاحية اعتماد الميزانية التقديرية');
      return;
    }
    try {
      const organizationId = requireOrganizationId(activeOrgId);
      const now = new Date().toISOString();
      await updateDoc(firestoreDoc(db, 'organizations', organizationId, 'budgetEstimates', estimate.id), {
        status: 'approved',
        approvalDate: now.slice(0, 10),
        approvedAt: now,
        approvedBy: user.uid,
        approvedByName: user.name,
        updatedAt: now,
        updatedBy: user.uid,
        updatedByName: user.name,
        organizationId
      });
      await logActivity(user.uid, 'اعتماد تقدير ميزانية', `تم اعتماد تقدير بند "${estimate.itemName}"`, estimate, { ...estimate, status: 'approved' });
      toast.success('تم اعتماد التقدير');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, 'budgetEstimates');
    }
  };

  const [printingEntries, setPrintingEntries] = useState<any[] | null>(null);

  const chartData = [
    { name: 'التحصيل', value: totals.collection, color: '#10b981' },
    { name: 'المصروفات', value: totals.totalOutflow ?? totals.manualExpense + totals.aidExpense + totals.payment, color: '#ef4444' },
    { name: 'المدفوعات', value: totals.payment, color: '#6366f1' },
  ];
  const estimateSummaries = useMemo(() => {
    const actualByKey = new Map<string, number>();
    periodEntries.forEach((entry: any) => {
      const key = entry.type || entry.programAxis || entry.category;
      actualByKey.set(key, (actualByKey.get(key) || 0) + readAmountPiasters(entry));
    });
    return budgetEstimates
      .filter(estimate => {
        if (estimate.fiscalYear !== currentYear) return false;
        if (axisFilter !== 'All' && estimate.itemName !== axisFilter && estimate.period !== axisFilter) return false;
        return true;
      })
      .map(estimate => {
        const actual = actualByKey.get(estimate.itemName) || 0;
        const estimated = readAmountPiasters({
          amount: estimate.amount,
          amountPiasters: (estimate as BudgetEstimate & { amountPiasters?: number }).amountPiasters,
        });
        const percent = estimated > 0 ? (actual / estimated) * 100 : 0;
        const warningLevel = percent >= 100 ? 'exceeded' : percent >= 80 ? 'near_limit' : 'none';
        return {
          key: estimate.itemName,
          estimate,
          estimated,
          actual,
          variance: actual - estimated,
          percent,
          warningLevel
        };
      });
  }, [budgetEstimates, periodEntries, currentYear, axisFilter]);
  const criticalEstimateSummaries = estimateSummaries.filter(item => item.warningLevel !== 'none');

  return (
    <motion.div 
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="space-y-8"
      dir="rtl"
    >
      {/* Date Filter & Axis Filter UI */}
      <div className="bg-white p-6 rounded-[2.5rem] shadow-sm border border-slate-100 flex flex-wrap gap-6 items-center">
        <div className="flex items-center gap-3">
          <Calendar className="w-6 h-6 text-emerald-600" />
          <span className="font-black text-slate-900">خيارات العرض والفلترة:</span>
        </div>
        <div className="flex flex-wrap gap-4 items-center flex-1">
          <div className="flex items-center gap-2">
            <span className="text-sm font-bold text-slate-600">من:</span>
            <input 
              type="date"
              value={dateFilter.start}
              onChange={(e) => setDateFilter(prev => ({ ...prev, start: e.target.value }))}
              className="bg-slate-50 border border-slate-200 rounded-xl px-4 py-2 font-bold text-slate-700 outline-none focus:ring-2 ring-emerald-500 transition-all text-xs"
            />
          </div>
          <div className="flex items-center gap-2">
            <span className="text-sm font-bold text-slate-600">إلى:</span>
            <input 
              type="date"
              value={dateFilter.end}
              onChange={(e) => setDateFilter(prev => ({ ...prev, end: e.target.value }))}
              className="bg-slate-50 border border-slate-200 rounded-xl px-4 py-2 font-bold text-slate-700 outline-none focus:ring-2 ring-emerald-500 transition-all text-xs"
            />
          </div>
          
          <div className="flex items-center gap-2 pr-4 border-r border-slate-100">
            <Target className="w-5 h-5 text-emerald-600" />
            <select 
              value={axisFilter}
              onChange={(e) => setAxisFilter(e.target.value)}
              className="bg-slate-50 border border-slate-200 rounded-xl px-4 py-2 font-black text-slate-700 outline-none focus:ring-2 ring-emerald-500 transition-all text-xs"
            >
              <option value="All">جميع المحاور والمشاريع</option>
              {selectableProgramAxes.map(axis => <option key={axis} value={axis}>{axis}</option>)}
            </select>
          </div>

          {(dateFilter.start || dateFilter.end || axisFilter !== 'All') && (
            <button 
              onClick={() => {
                setDateFilter({ start: '', end: '' });
                setAxisFilter('All');
              }}
              className="text-red-600 hover:text-red-700 font-bold text-sm bg-red-50 px-4 py-2 rounded-xl transition-colors"
            >
              إعادة تعيين
            </button>
          )}
        </div>
        <div className="flex flex-wrap gap-3">
          <button 
            onClick={() => setShowCombinedReportModal(true)}
            className="flex items-center gap-2 bg-emerald-700 text-white px-6 py-4 rounded-2xl font-black text-sm hover:bg-emerald-800 transition-all shadow-lg animate-pulse hover:animate-none"
          >
            <FileText className="w-6 h-6" />
            <span>التقرير المالي الموحد</span>
          </button>
          <button 
            onClick={() => setPrintingEntries(filteredEntries)}
            className="flex items-center gap-2 bg-slate-900 text-white px-6 py-4 rounded-2xl font-black text-sm hover:bg-slate-800 transition-all shadow-lg"
          >
            <Printer className="w-6 h-6" />
            <span>طباعة الجدول</span>
          </button>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-6">
        <BudgetStatCard 
          title="إجمالي التحصيل" 
          value={totals.collection} 
          icon={<TrendingUp className="w-8 h-8" />} 
          color="emerald" 
          onClick={() => setCategoryFilter('Collection')}
          active={categoryFilter === 'Collection'}
        />
        <BudgetStatCard 
          title="إجمالي المصروفات" 
          value={totals.totalOutflow ?? totals.expense + totals.payment} 
          icon={<Wallet className="w-8 h-8" />} 
          color="red" 
          onClick={() => setCategoryFilter('Expense')}
          active={categoryFilter === 'Expense'}
        />
        <BudgetStatCard 
          title="محجوز (تحت الدراسة)" 
          value={totals.reserved} 
          icon={<Clock className="w-8 h-8" />} 
          color="amber" 
        />
        <BudgetStatCard 
          title="إجمالي المدفوعات" 
          value={totals.payment} 
          icon={<Banknote className="w-8 h-8" />} 
          color="indigo" 
          onClick={() => setCategoryFilter('Payment')}
          active={categoryFilter === 'Payment'}
        />
        <BudgetStatCard 
          title="الرصيد المتاح" 
          value={totals.balance} 
          icon={<PiggyBank className="w-8 h-8" />} 
          color={totals.balance >= 0 ? "blue" : "red"} 
          onClick={() => setCategoryFilter('All')}
          active={categoryFilter === 'All'}
        />
      </div>

      <div className="bg-white rounded-[2.5rem] shadow-sm border border-slate-100 p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-5">
          <div>
            <h3 className="text-lg font-black text-slate-900">الميزانية التقديرية × الفعلية</h3>
            <p className="text-xs font-bold text-slate-400 mt-1">المقارنة مرتبطة مباشرة بتقديرات محفوظة في budgetEstimates.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {criticalEstimateSummaries.length > 0 && (
              <div className="rounded-2xl bg-amber-50 border border-amber-100 px-4 py-3 text-xs font-black text-amber-800">
                {criticalEstimateSummaries.length} بند قريب من التجاوز أو متجاوز
              </div>
            )}
            {canBudgetPermission(user, PERMISSIONS.BUDGET_CREATE) && (
              <button
                type="button"
                onClick={() => { setEditingEstimate(null); setShowEstimateModal(true); }}
                className="rounded-2xl bg-emerald-600 text-white px-4 py-3 text-xs font-black flex items-center gap-2"
              >
                <PlusCircle className="w-4 h-4" />
                إعداد الميزانية التقديرية
              </button>
            )}
          </div>
        </div>
        {estimateSummaries.some(item => item.estimated > 0) ? (
          <div className="overflow-x-auto">
            <table className="w-full text-right min-w-[720px]">
              <thead>
                <tr className="text-xs font-black text-slate-400 border-b border-slate-100">
                  <th className="py-3 px-4 w-10">#</th>
                  <th className="py-3 px-4">البند</th>
                  <th className="py-3 px-4">التقديري</th>
                  <th className="py-3 px-4">الفعلي</th>
                  <th className="py-3 px-4">الانحراف</th>
                  <th className="py-3 px-4">النسبة</th>
                  <th className="py-3 px-4">الحالة</th>
                  <th className="py-3 px-4">إجراءات</th>
                </tr>
              </thead>
              <tbody>
                {estimateSummaries.filter(item => item.estimated > 0).map((item, index) => (
                  <tr key={item.key} className="border-b border-slate-50 text-sm font-bold">
                    <td className="py-3 px-4 text-slate-400">{index + 1}</td>
                    <td className="py-3 px-4 text-slate-900">{item.key}</td>
                    <td className="py-3 px-4 text-slate-600">{formatEgpFromPiasters(item.estimated)} ج.م</td>
                    <td className="py-3 px-4 text-slate-600">{formatEgpFromPiasters(item.actual)} ج.م</td>
                    <td className={cn("py-3 px-4", item.variance > 0 ? "text-red-600" : "text-emerald-600")}>{formatEgpFromPiasters(item.variance)} ج.م</td>
                    <td className="py-3 px-4">{item.percent.toFixed(1)}%</td>
                    <td className="py-3 px-4">
                      <span className={cn(
                        "rounded-full px-3 py-1 text-[11px] font-black",
                        item.warningLevel === 'exceeded' ? "bg-red-50 text-red-700" :
                        item.warningLevel === 'near_limit' ? "bg-amber-50 text-amber-700" :
                        "bg-emerald-50 text-emerald-700"
                      )}>
                        {item.warningLevel === 'exceeded' ? 'تجاوز 100%' : item.warningLevel === 'near_limit' ? 'تجاوز 80%' : 'طبيعي'}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex gap-2">
                        {canBudgetPermission(user, PERMISSIONS.BUDGET_EDIT) && (
                          <button type="button" onClick={() => { setEditingEstimate(item.estimate); setShowEstimateModal(true); }} className="w-8 h-8 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center">
                            <Edit className="w-4 h-4" />
                          </button>
                        )}
                        {canBudgetPermission(user, PERMISSIONS.BUDGET_DELETE) && (
                          <button type="button" onClick={() => handleDeleteEstimate(item.estimate)} className="w-8 h-8 rounded-lg bg-red-50 text-red-600 flex items-center justify-center">
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                        {canBudgetPermission(user, PERMISSIONS.BUDGET_APPROVE) && item.estimate.status !== 'approved' && (
                          <button type="button" onClick={() => handleApproveEstimate(item.estimate)} className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center" title="اعتماد التقدير">
                            <Save className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="rounded-3xl border border-dashed border-slate-200 bg-slate-50 p-8 text-center">
            <p className="text-sm font-black text-slate-500">لم يتم إدخال الميزانية التقديرية بعد</p>
            <p className="text-xs font-bold text-slate-400 mt-1 mb-4">لن تظهر مقارنة تقديرية/فعلية قبل إنشاء تقديرات فعلية من هذا القسم.</p>
            {canBudgetPermission(user, PERMISSIONS.BUDGET_CREATE) && (
              <button
                type="button"
                onClick={() => { setEditingEstimate(null); setShowEstimateModal(true); }}
                className="rounded-2xl bg-emerald-600 text-white px-5 py-3 text-xs font-black"
              >
                إعداد الميزانية التقديرية
              </button>
            )}
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-8">
        {/* Charts & Visuals */}
        <div className="xl:col-span-1 space-y-8">
          <div className="bg-white p-8 rounded-[2.5rem] shadow-sm border border-slate-100">
            <h3 className="text-xl font-black text-slate-900 mb-8 border-b border-slate-50 pb-4">توزيع الميزانية</h3>
            <div className="relative h-64 min-w-0">
              <ResponsiveContainer width="100%" height={256}>
                <PieChart>
                  <Pie
                    data={chartData}
                    cx="50%"
                    cy="50%"
                    innerRadius={60}
                    outerRadius={80}
                    paddingAngle={5}
                    dataKey="value"
                  >
                    {chartData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="space-y-4 mt-6">
              {chartData.map((item) => {
                const categoryMap: { [key: string]: any } = {
                  'التحصيل': 'Collection',
                  'المصروفات': 'Expense',
                  'المدفوعات': 'Payment'
                };
                const category = categoryMap[item.name];
                const isActive = categoryFilter === category;
                
                return (
                  <div 
                    key={item.name} 
                    onClick={() => category && setCategoryFilter(isActive ? 'All' : category)}
                    className={cn(
                      "flex items-center justify-between p-2 rounded-xl transition-all cursor-pointer",
                      isActive ? "bg-slate-50 ring-1 ring-slate-100" : "hover:bg-slate-50/50"
                    )}
                  >
                    <div className="flex items-center gap-2">
                      <div className="w-3 h-3 rounded-full" style={{ backgroundColor: item.color }} />
                      <span className={cn("text-sm font-bold transition-colors", isActive ? "text-slate-900" : "text-slate-600")}>{item.name}</span>
                    </div>
                    <span className="text-sm font-black text-slate-900">{formatEgpFromPiasters(item.value)} ج.م</span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Detailed List */}
        <div className="xl:col-span-2 space-y-6">
          <div className="bg-white rounded-[2.5rem] shadow-sm border border-slate-100 overflow-hidden">
            <div className="p-8 border-b border-slate-50 bg-slate-50/50 flex flex-col md:flex-row md:items-center justify-between gap-6">
              <div className="flex items-center gap-4">
                {categoryFilter !== 'All' && (
                  <button 
                    onClick={() => setCategoryFilter('All')}
                    className="p-2 bg-white rounded-xl shadow-sm border border-slate-200 text-slate-400 hover:text-slate-900 transition-all hover:shadow-md"
                  >
                    <ArrowRight className="w-5 h-5 translate-x-px" />
                  </button>
                )}
                <div>
                  <h4 className="text-xl font-black text-slate-900 leading-none">{categoryLabels[categoryFilter]}</h4>
                  <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mt-1">سجل العمليات والتصنيفات</p>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <button 
                  onClick={() => setShowReport(true)}
                  className="px-6 py-3 bg-white text-slate-900 border border-slate-200 rounded-2xl font-black hover:bg-slate-50 transition-all flex items-center gap-2 shadow-sm"
                >
                  <FileText className={cn("w-5 h-5", currentStyle.icon)} />
                  <span>توليد تقرير</span>
                </button>
                {canManage && (
                  <button 
                    onClick={() => setShowAddModal(true)}
                    className="px-6 py-3 bg-slate-900 text-white rounded-2xl font-black hover:bg-slate-800 transition-all flex items-center gap-2 shadow-xl shadow-slate-200"
                  >
                    <PlusCircle className="w-5 h-5" />
                    <span>إضافة بند</span>
                  </button>
                )}
              </div>
            </div>
            
            <div className="overflow-x-auto">
              <table className="w-full text-right">
                <thead>
                  <tr className="bg-slate-50/50 border-b border-slate-100">
                    <th className="p-4 text-xs font-black text-slate-400 uppercase tracking-widest w-12">#</th>
                    <th className="p-6 text-xs font-black text-slate-400 uppercase tracking-widest">التاريخ</th>
                    <th className="p-6 text-xs font-black text-slate-400 uppercase tracking-widest">التصنيف</th>
                    <th className="p-6 text-xs font-black text-slate-400 uppercase tracking-widest">نوع البند</th>
                    <th className="p-6 text-xs font-black text-slate-400 uppercase tracking-widest">المبلغ</th>
                    <th className="p-6 text-xs font-black text-slate-400 uppercase tracking-widest text-left">الإجراءات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-50">
                  {filteredEntries.map((entry, index) => (
                    <tr key={entry.id} className="hover:bg-slate-50/50 transition-colors group">
                      <td className="p-4 text-center text-xs font-black text-slate-400">{index + 1}</td>
                      <td className="p-6">
                        <div className="flex flex-col">
                          <span className="text-sm font-black text-slate-900">{entry.date}</span>
                          <span className="text-[10px] font-bold text-slate-400">{entry.isVirtual ? 'نظام آلي' : entry.uploadedByName}</span>
                        </div>
                      </td>
                      <td className="p-6">
                        <span className={cn(
                          "px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider",
                          categoryColors[entry.category] === 'emerald' ? "bg-emerald-100 text-emerald-700" :
                          categoryColors[entry.category] === 'red' ? "bg-red-100 text-red-700" :
                          "bg-indigo-100 text-indigo-700"
                        )}>
                          {categoryLabels[entry.category]}
                        </span>
                      </td>
                      <td className="p-6">
                        <div className="flex flex-col">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-black text-slate-900">{entry.type}</span>
                            {entry.isReserved && (
                              <span className="px-2 py-0.5 bg-amber-100 text-amber-700 rounded-md text-[9px] font-black">محجوز</span>
                            )}
                            {entry.isIndependent && (
                              <span className="px-2 py-0.5 bg-blue-100 text-blue-700 rounded-md text-[9px] font-black">مشروع مستقل</span>
                            )}
                            {entry.isSummary && (
                              <span className="px-2 py-0.5 bg-purple-100 text-purple-700 rounded-md text-[9px] font-black">ملخص مجمع</span>
                            )}
                          </div>
                          <span className="text-xs font-bold text-slate-400 truncate max-w-xs">{entry.description}</span>
                          {entry.programAxis && (
                            <div className="flex items-center gap-1 mt-1">
                              <Target className={cn("w-3 h-3", currentStyle.icon)} />
                              <span className={cn("text-[10px] font-black", currentStyle.accentText)}>{entry.programAxis}</span>
                            </div>
                          )}
                        </div>
                      </td>
                      <td className="p-6">
                        <span className="text-lg font-black text-slate-900">{formatEgpFromPiasters(readAmountPiasters(entry))} <span className="text-[10px] text-slate-400">ج.م</span></span>
                      </td>
                      <td className="p-6">
                        {!entry.isVirtual && canManage && (
                          <div className="flex items-center justify-end gap-2">
                             <button 
                               onClick={() => setEditingEntry(entry)}
                               className="p-2.5 bg-blue-50 text-blue-600 hover:bg-blue-600 hover:text-white rounded-xl transition-all shadow-sm border border-blue-100"
                               title="تعديل"
                             >
                               <Edit className="w-4 h-4" />
                             </button>
                             <button 
                               onClick={() => setConfirmDelete(entry)}
                               className="p-2.5 bg-red-50 text-red-600 hover:bg-red-600 hover:text-white rounded-xl transition-all shadow-sm border border-red-100"
                               title="حذف"
                             >
                               <Trash2 className="w-4 h-4" />
                             </button>
                           </div>
                        )}
                        {entry.isSummary && (
                          <div className="flex justify-end">
                            <button 
                              onClick={() => setAxisFilter(entry.programAxis)}
                              className="flex items-center gap-2 px-3 py-1.5 bg-purple-50 text-purple-600 rounded-xl border border-purple-100 hover:bg-purple-100 transition-all text-[10px] font-black"
                            >
                              <Search className="w-3 h-3" />
                              عرض تفاصيل المشروع
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                  {filteredEntries.length === 0 && (
                    <tr>
                      <td colSpan={5} className="py-20 text-center">
                        <div className="w-20 h-20 bg-slate-50 rounded-3xl flex items-center justify-center mx-auto mb-6">
                          <SearchX className="w-10 h-10 text-slate-200" />
                        </div>
                        <p className="text-slate-400 font-bold text-lg">لا توجد بيانات تطابق الفلترة الحالية</p>
                        <p className="text-xs text-slate-300 mt-2 tracking-widest font-black uppercase">جرب تغيير التصنيف أو التاريخ</p>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>

      {showAddModal && (
        <AddBudgetEntryModal 
          year={dateFilter.start ? parseInt(dateFilter.start.split('-')[0]) : new Date().getFullYear()} 
          onClose={() => {
            setShowAddModal(false);
            setEditingEntry(null);
          }} 
          user={user} 
          activeOrgId={activeOrgId}
          initialCategory={categoryFilter !== 'All' ? categoryFilter : undefined}
        />
      )}
      {editingEntry && (
        <EditBudgetEntryModal 
          entry={editingEntry}
          onClose={() => setEditingEntry(null)}
          user={user}
          activeOrgId={activeOrgId}
        />
      )}
      {showEstimateModal && (
        <BudgetEstimateModal
          estimate={editingEstimate}
          defaultYear={dateFilter.start ? parseInt(dateFilter.start.split('-')[0]) : currentYear}
          user={user}
          activeOrgId={activeOrgId}
          onClose={() => {
            setShowEstimateModal(false);
            setEditingEstimate(null);
          }}
        />
      )}
      {confirmDelete && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <motion.div 
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="bg-white rounded-[2.5rem] shadow-2xl p-10 max-w-md w-full text-center"
          >
            <div className="w-20 h-20 bg-red-50 text-red-600 rounded-3xl flex items-center justify-center mx-auto mb-8">
              <Trash2 className="w-10 h-10" />
            </div>
            <h3 className="text-2xl font-black text-slate-900 mb-2">تأكيد حذف البند؟</h3>
            <p className="text-slate-500 font-bold mb-8">هل أنت متأكد من حذف بند "{confirmDelete.description}"؟ لا يمكن التراجع عن هذا الإجراء.</p>
            <div className="flex gap-4">
              <button 
                onClick={() => handleDelete(confirmDelete.id)}
                className="flex-1 bg-red-600 text-white py-4 rounded-2xl font-black hover:bg-red-700 transition-all shadow-lg shadow-red-100"
              >
                نعم، احذف الآن
              </button>
              <button 
                onClick={() => setConfirmDelete(null)}
                className="flex-1 bg-slate-100 text-slate-600 py-4 rounded-2xl font-bold hover:bg-slate-200 transition-all"
              >
                إلغاء الحذف
              </button>
            </div>
          </motion.div>
        </div>
      )}
      {showReport && (
        <BudgetReportModal 
          year={dateFilter.start ? parseInt(dateFilter.start.split('-')[0]) : new Date().getFullYear()} 
          onClose={() => setShowReport(false)} 
          entries={entries} 
          requests={requests}
          user={user}
          beneficiaries={beneficiaries}
          organizationName={organizationName}
        />
      )}

      {printingEntries && (
        <PrintOptionsModal 
          title="سجل بنود الميزانية"
          subtitle={categoryFilter !== 'All' ? `التصنيف: ${categoryLabels[categoryFilter]}` : 'السجل الكامل'}
          data={printingEntries}
          availableFields={[
            { id: 'index', label: 'م', selected: true, getValue: (_, i) => i + 1 },
            { id: 'date', label: 'التاريخ', selected: true, getValue: (e) => e.date },
            { id: 'category', label: 'التصنيف', selected: true, getValue: (e) => categoryLabels[e.category] },
            { id: 'type', label: 'النوع', selected: true, getValue: (e) => e.type },
            { id: 'axis', label: 'المحور', selected: false, getValue: (e) => e.programAxis || '---' },
            { id: 'desc', label: 'الوصف', selected: true, getValue: (e) => e.description },
            { id: 'amount', label: 'المبلغ', selected: true, getValue: (e) => `${formatEgpFromPiasters(readAmountPiasters(e))} ج.م` },
            { id: 'user', label: 'بواسطة', selected: false, getValue: (e) => e.uploadedByName || '---' },
            { id: 'notes', label: 'ملاحظات', selected: true, getValue: (e) => e.notes || '---' },
          ]}
          onClose={() => setPrintingEntries(null)} 
        />
      )}

      {showCombinedReportModal && (
        <React.Suspense fallback={<div className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-900/40 backdrop-blur-xs"><div className="bg-white p-6 rounded-2xl shadow-xl border border-slate-100 animate-pulse text-slate-600">جاري تحميل التقارير المجمعة...</div></div>}>
          <CombinedReportModal
            theme={theme}
            onClose={() => setShowCombinedReportModal(false)}
            generalBudgetEntries={entries}
            adhaBudgetEntries={adhaBudgetEntries}
            ramadanBudgetEntries={ramadanBudgetEntries}
            winterBudgetEntries={winterBudgetEntries}
            educationBudgetEntries={educationBudgetEntries}
            requests={requests}
            beneficiaries={beneficiaries}
          />
        </React.Suspense>
      )}
    </motion.div>
  );
}

function BudgetEstimateModal({ estimate, defaultYear, user, activeOrgId, onClose }: { estimate: BudgetEstimate | null, defaultYear: number, user: User, activeOrgId?: string | null, onClose: () => void }) {
  const [fiscalYear, setFiscalYear] = useState(String(estimate?.fiscalYear || defaultYear));
  const [period, setPeriod] = useState(estimate?.period || `${estimate?.fiscalYear || defaultYear}`);
  const [itemName, setItemName] = useState(estimate?.itemName || '');
  const [itemType, setItemType] = useState<BudgetEstimate['itemType']>(estimate?.itemType || 'Expense');
  const [amount, setAmount] = useState(String(estimate?.amount || ''));
  const [notes, setNotes] = useState(estimate?.notes || '');
  const [approvalDate, setApprovalDate] = useState(estimate?.approvalDate || '');
  const [isApproved, setIsApproved] = useState(estimate?.status === 'approved');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const permission = estimate ? PERMISSIONS.BUDGET_EDIT : PERMISSIONS.BUDGET_CREATE;
    if (!canBudgetPermission(user, permission)) {
      toast.error('ليس لديك صلاحية لتنفيذ هذا الإجراء');
      return;
    }
    if (!itemName.trim() || !amount) {
      toast.error('أدخل بند الميزانية والمبلغ التقديري');
      return;
    }

    setIsSubmitting(true);
    try {
      const organizationId = requireOrganizationId(activeOrgId);
      const id = estimate?.id || firestoreDoc(firestoreCollection(db, 'organizations', organizationId, 'budgetEstimates')).id;
      const now = new Date().toISOString();
      const payload: BudgetEstimate = {
        id,
        organizationId,
        fiscalYear: Number(fiscalYear) || defaultYear,
        period,
        itemName: itemName.trim(),
        itemType,
        amount: Number(amount) || 0,
        notes,
        approvalDate: approvalDate || undefined,
        status: isApproved ? 'approved' : 'draft',
        approvedBy: isApproved ? (estimate?.approvedBy || user.uid) : undefined,
        approvedByName: isApproved ? (estimate?.approvedByName || user.name) : undefined,
        approvedAt: isApproved ? (estimate?.approvedAt || now) : undefined,
        createdAt: estimate?.createdAt || now,
        createdBy: estimate?.createdBy || user.uid,
        createdByName: estimate?.createdByName || user.name,
        updatedAt: now,
        updatedBy: user.uid,
        updatedByName: user.name
      };
      await setDoc(firestoreDoc(db, 'organizations', organizationId, 'budgetEstimates', id), payload, { merge: true });
      await logActivity(user.uid, estimate ? 'تعديل تقدير ميزانية' : 'إنشاء تقدير ميزانية', `تم ${estimate ? 'تعديل' : 'إنشاء'} تقدير بند "${payload.itemName}"`, estimate, payload);
      toast.success(estimate ? 'تم تعديل التقدير' : 'تم إنشاء التقدير');
      onClose();
    } catch (err) {
      handleFirestoreError(err, estimate ? OperationType.UPDATE : OperationType.CREATE, 'budgetEstimates');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-3 sm:p-4">
      <motion.form
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        onSubmit={handleSubmit}
        className="bg-white rounded-[2rem] shadow-2xl w-full max-w-3xl max-h-[92vh] overflow-hidden flex flex-col"
        dir="rtl"
      >
        <div className="p-6 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h2 className="text-2xl font-black text-slate-900">{estimate ? 'تعديل الميزانية التقديرية' : 'إعداد الميزانية التقديرية'}</h2>
            <p className="text-xs font-bold text-slate-400 mt-1">مصدر البيانات الرسمي لجدول التقديري × الفعلي</p>
          </div>
          <button type="button" onClick={onClose} className="p-3 hover:bg-slate-50 rounded-2xl transition-colors">
            <X className="w-6 h-6 text-slate-400" />
          </button>
        </div>
        <div className="p-6 overflow-y-auto space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="space-y-2">
              <label className="text-xs font-black text-slate-400">السنة المالية</label>
              <input type="number" value={fiscalYear} onChange={e => setFiscalYear(e.target.value)} className="w-full px-5 py-4 bg-slate-50 rounded-2xl border-none font-bold" />
            </div>
            <div className="space-y-2">
              <label className="text-xs font-black text-slate-400">الفترة</label>
              <input value={period} onChange={e => setPeriod(e.target.value)} className="w-full px-5 py-4 bg-slate-50 rounded-2xl border-none font-bold" />
            </div>
            <div className="space-y-2">
              <label className="text-xs font-black text-slate-400">نوع البند</label>
              <select value={itemType} onChange={e => setItemType(e.target.value as BudgetEstimate['itemType'])} className="w-full px-5 py-4 bg-slate-50 rounded-2xl border-none font-bold">
                <option value="Collection">إيراد</option>
                <option value="Expense">مصروف</option>
                <option value="Payment">مدفوعات</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <label className="text-xs font-black text-slate-400">بند الميزانية</label>
              <input required value={itemName} onChange={e => setItemName(e.target.value)} className="w-full px-5 py-4 bg-slate-50 rounded-2xl border-none font-bold" placeholder="مثال: علاج، إيجارات، اشتراكات" />
            </div>
            <div className="space-y-2">
              <label className="text-xs font-black text-slate-400">المبلغ التقديري</label>
              <input required type="number" value={amount} onChange={e => setAmount(e.target.value)} className="w-full px-5 py-4 bg-slate-50 rounded-2xl border-none font-black" />
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <label className="text-xs font-black text-slate-400">تاريخ الاعتماد إن وجد</label>
              <input type="date" value={approvalDate} onChange={e => setApprovalDate(e.target.value)} className="w-full px-5 py-4 bg-slate-50 rounded-2xl border-none font-bold" />
            </div>
            <label className="flex items-center gap-3 p-4 bg-emerald-50 rounded-2xl border border-emerald-100 mt-6">
              <input type="checkbox" checked={isApproved} onChange={e => setIsApproved(e.target.checked)} className="w-5 h-5 rounded text-emerald-600" />
              <span className="text-sm font-black text-emerald-800">اعتماد التقدير الآن</span>
            </label>
          </div>
          <div className="space-y-2">
            <label className="text-xs font-black text-slate-400">ملاحظات</label>
            <textarea value={notes} onChange={e => setNotes(e.target.value)} rows={4} className="w-full px-5 py-4 bg-slate-50 rounded-2xl border-none font-bold resize-none" />
          </div>
        </div>
        <div className="sticky bottom-0 p-5 border-t border-slate-100 bg-white flex gap-3">
          <button type="button" onClick={onClose} className="px-6 py-4 bg-slate-100 text-slate-600 rounded-2xl font-bold">إلغاء</button>
          <button type="submit" disabled={isSubmitting} className="flex-1 py-4 bg-emerald-600 text-white rounded-2xl font-black disabled:opacity-50">
            {isSubmitting ? 'جاري الحفظ...' : 'حفظ الميزانية التقديرية'}
          </button>
        </div>
      </motion.form>
    </div>
  );
}

function BudgetStatCard({ title, value, icon, color, onClick, active }: { title: string, value: number, icon: React.ReactNode, color: string, onClick?: () => void, active?: boolean }) {
  const colors: { [key: string]: string } = {
    emerald: 'bg-emerald-50 text-emerald-600 border-emerald-100',
    amber: 'bg-amber-50 text-amber-600 border-amber-100',
    red: 'bg-red-50 text-red-600 border-red-100',
    blue: 'bg-blue-50 text-blue-600 border-blue-100',
    indigo: 'bg-indigo-50 text-indigo-600 border-indigo-100',
  };

  return (
    <div 
      onClick={onClick}
      className={cn(
        "bg-white p-5 md:p-7 rounded-[2rem] shadow-sm border flex items-center gap-4 md:gap-5 transition-all duration-300 min-w-0",
        onClick ? "cursor-pointer hover:shadow-md hover:-translate-y-1 active:scale-95" : "",
        active ? "ring-2 ring-offset-2 ring-slate-900 border-transparent shadow shadow-slate-200" : "border-slate-100",
        onClick ? (active ? "" : "hover:border-" + color + "-200") : ""
      )}
    >
      <div className={cn("w-12 h-12 md:w-14 md:h-14 rounded-2xl flex items-center justify-center shrink-0 border", colors[color])}>
        {icon}
      </div>
      <div className="min-w-0 flex-1">
        <h4 className="text-[11px] md:text-xs font-bold text-slate-400 uppercase leading-5 break-words">{title}</h4>
        <div className="flex flex-wrap items-baseline gap-1 mt-1 min-w-0">
          <span className="text-lg md:text-2xl font-black text-slate-900 leading-tight break-all">{formatEgpFromPiasters(value)}</span>
          <span className="text-[10px] font-black text-slate-400 uppercase">ج.م</span>
        </div>
      </div>
    </div>
  );
}

function AddBudgetEntryModal({ year, onClose, user, activeOrgId, initialCategory }: { year: number, onClose: () => void, user: User, activeOrgId?: string | null, initialCategory?: 'Collection' | 'Expense' | 'Payment' }) {
  const selectableProgramAxes = buildSelectableProgramAxes(activeOrgId);
  const [category, setCategory] = useState<'Collection' | 'Expense' | 'Payment'>(initialCategory || 'Collection');
  const [type, setType] = useState('');
  const [programAxis, setProgramAxis] = useState('');
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(new Date().toISOString().split('T')[0]);
  const [isReserved, setIsReserved] = useState(false);
  const [isIndependent, setIsIndependent] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  // Generated once per modal instance (not per submit) so a retry after a
  // failed/uncertain attempt reuses the same key — the server then treats
  // it as the same operation instead of creating a duplicate budget entry.
  const [idempotencyKey] = useState(() => generateFinancialIdempotencyKey());

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageBudget(user)) {
      toast.error('ليس لديك صلاحية إدارة الميزانية');
      return;
    }

    if (!type || !amount || !date) {
      toast.error('يرجى ملء كافة الحقول الأساسية');
      return;
    }

    setIsSubmitting(true);
    try {
      const organizationId = requireOrganizationId(activeOrgId);
      await createBudgetEntry({
        year,
        category,
        type,
        description,
        amount: parseFloat(amount),
        date,
        isReserved,
        isIndependent,
        programAxis: category === 'Expense' || category === 'Payment' ? programAxis || '' : undefined,
        uploadedByName: user.name,
        idempotencyKey
      });
      await logActivity(user.uid, 'إضافة بند ميزانية', `تم إضافة بند "${type}" في ميزانية عام ${year}`);
      toast.success('تمت الإضافة بنجاح');
      onClose();
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'budgets');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4 overflow-y-auto">
      <motion.div 
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        className="bg-white rounded-[2.5rem] shadow-2xl w-full max-w-2xl overflow-hidden my-auto max-h-[95vh] flex flex-col"
        dir="rtl"
      >
        <div className="p-8 border-b border-slate-100 flex items-center justify-between">
          <h2 className="text-2xl font-black text-slate-900">إضافة بند ميزانية - {year}</h2>
          <button onClick={onClose} className="p-3 hover:bg-slate-50 rounded-2xl transition-colors">
            <X className="w-6 h-6 text-slate-400" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-8 space-y-6 overflow-y-auto">
          <div className="grid grid-cols-2 gap-6">
            <div className="space-y-2">
              <label className="text-xs font-black text-slate-400 uppercase tracking-widest pr-1">التصنيف</label>
              <select 
                value={category}
                onChange={(e) => setCategory(e.target.value as any)}
                className="w-full px-5 py-4 bg-slate-50 border-none rounded-2xl focus:ring-2 focus:ring-emerald-500 font-bold"
              >
                <option value="Collection">تحصيل</option>
                <option value="Expense">مصروفات</option>
                <option value="Payment">مدفوعات</option>
              </select>
            </div>
            <div className="space-y-2">
              <label className="text-xs font-black text-slate-400 uppercase tracking-widest pr-1">التاريخ</label>
              <input 
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full px-5 py-4 bg-slate-50 border-none rounded-2xl focus:ring-2 focus:ring-emerald-500 font-bold"
              />
            </div>
          </div>

          <div className="space-y-2">
            <label className="text-xs font-black text-slate-400 uppercase tracking-widest pr-1">نوع البند (مثال: اشتراكات، إيجار)</label>
            <input 
              type="text"
              value={type}
              onChange={(e) => setType(e.target.value)}
              className="w-full px-5 py-4 bg-slate-50 border-none rounded-2xl focus:ring-2 focus:ring-emerald-500 font-bold"
              placeholder="وصف مختصر للبند"
            />
          </div>

          {(category === 'Expense' || category === 'Payment') && (
            <div className="space-y-2">
              <label className="text-xs font-black text-slate-400 uppercase tracking-widest pr-1">محور البرنامج (اختياري)</label>
              <select 
                value={programAxis}
                onChange={(e) => setProgramAxis(e.target.value)}
                className="w-full px-5 py-4 bg-slate-50 border-none rounded-2xl focus:ring-2 focus:ring-emerald-500 font-bold"
              >
                <option value="">اختر المحور...</option>
                {selectableProgramAxes.map(axis => (
                  <option key={axis} value={axis}>{axis}</option>
                ))}
              </select>
            </div>
          )}

          <div className="space-y-2">
            <label className="text-xs font-black text-slate-400 uppercase tracking-widest pr-1">المبلغ (ج.م)</label>
            <input 
              type="number"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="w-full px-5 py-4 bg-slate-50 border-none rounded-2xl focus:ring-2 focus:ring-emerald-500 font-black text-xl"
              placeholder="0.00"
            />
          </div>

          <div className="space-y-2">
            <label className="text-xs font-black text-slate-400 uppercase tracking-widest pr-1">ملاحظات إضافية</label>
            <textarea 
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={3}
              className="w-full px-5 py-4 bg-slate-50 border-none rounded-2xl focus:ring-2 focus:ring-emerald-500 font-bold resize-none"
              placeholder="تفاصيل إضافية..."
            />
          </div>

          <div className="grid grid-cols-2 gap-6">
            <div className="flex items-center gap-3 p-4 bg-amber-50 rounded-2xl border border-amber-100">
              <input 
                type="checkbox" 
                id="isReservedAdd"
                checked={isReserved}
                onChange={(e) => setIsReserved(e.target.checked)}
                className="w-5 h-5 rounded border-amber-300 text-amber-600 focus:ring-amber-500"
              />
              <label htmlFor="isReservedAdd" className="text-sm font-bold text-amber-800 cursor-pointer">محجوز (تحت الدراسة)</label>
            </div>
            <div className="flex items-center gap-3 p-4 bg-blue-50 rounded-2xl border border-blue-100">
              <input 
                type="checkbox" 
                id="isIndependentAdd"
                checked={isIndependent}
                onChange={(e) => setIsIndependent(e.target.checked)}
                className="w-5 h-5 rounded border-blue-300 text-blue-600 focus:ring-blue-500"
              />
              <label htmlFor="isIndependentAdd" className="text-sm font-bold text-blue-800 cursor-pointer">مشروع/محور مستقل</label>
            </div>
          </div>

          <div className="flex gap-4 pt-4 text-center">
            <button 
              type="submit" 
              disabled={isSubmitting}
              className="flex-1 bg-emerald-600 text-white py-4 rounded-2xl font-black hover:bg-emerald-700 transition-all shadow-lg shadow-emerald-100 disabled:opacity-50 flex items-center justify-center gap-2"
            >
              {isSubmitting ? <div className="w-6 h-6 border-4 border-white/30 border-t-white rounded-full animate-spin" /> : <PlusCircle className="w-6 h-6" />}
              <span>حفظ البيانات</span>
            </button>
            <button 
              type="button"
              onClick={onClose}
              className="px-8 py-4 bg-slate-100 text-slate-600 rounded-2xl font-bold hover:bg-slate-200 transition-all"
            >
              إلغاء
            </button>
          </div>
        </form>
      </motion.div>
    </div>
  );
}

function EditBudgetEntryModal({ entry, onClose, user, activeOrgId }: { entry: BudgetEntry, onClose: () => void, user: User, activeOrgId?: string | null }) {
  const selectableProgramAxes = useMemo(() => {
    const axes = new Set(buildSelectableProgramAxes(activeOrgId));
    const legacyAxis = (entry.programAxis || '').trim();
    if (legacyAxis) axes.add(legacyAxis);
    return Array.from(axes).sort((a, b) => a.localeCompare(b, 'ar'));
  }, [activeOrgId, entry.programAxis]);
  const [category, setCategory] = useState<'Collection' | 'Expense' | 'Payment'>(entry.category);
  const [type, setType] = useState(entry.type);
  const [programAxis, setProgramAxis] = useState(entry.programAxis || '');
  const [description, setDescription] = useState(entry.description);
  const [amount, setAmount] = useState(entry.amount.toString());
  const [date, setDate] = useState(entry.date);
  const [isReserved, setIsReserved] = useState(entry.isReserved || false);
  const [isIndependent, setIsIndependent] = useState(entry.isIndependent || false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageBudget(user)) {
      toast.error('ليس لديك صلاحية إدارة الميزانية');
      return;
    }

    if (!type || !amount || !date) {
      toast.error('يرجى ملء كافة الحقول الأساسية');
      return;
    }

    setIsSubmitting(true);
    try {
      await updateBudgetEntry(entry.id, {
        category,
        type,
        description,
        amount: parseFloat(amount),
        date,
        isReserved,
        isIndependent,
        programAxis: category === 'Expense' || category === 'Payment' ? programAxis || '' : undefined
      });
      await logActivity(user.uid, 'تعديل بند ميزانية', `تم تعديل بند "${type}" في ميزانية عام ${entry.year}`);
      toast.success('تم التحديث بنجاح');
      onClose();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, 'budgets');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-2 sm:p-4 overflow-y-auto">
      <motion.div 
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        className="bg-white rounded-[2.5rem] shadow-2xl w-full max-w-2xl overflow-hidden my-auto max-h-[95vh] flex flex-col"
        dir="rtl"
      >
        <div className="p-8 border-b border-slate-100 flex items-center justify-between">
          <h2 className="text-2xl font-black text-slate-900">تعديل بند ميزانية</h2>
          <button onClick={onClose} className="p-3 hover:bg-slate-50 rounded-2xl transition-colors">
            <X className="w-6 h-6 text-slate-400" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-8 space-y-6 overflow-y-auto">
          <div className="grid grid-cols-2 gap-6">
            <div className="space-y-2">
              <label className="text-xs font-black text-slate-400 uppercase tracking-widest pr-1">التصنيف</label>
              <select 
                value={category}
                onChange={(e) => setCategory(e.target.value as any)}
                className="w-full px-5 py-4 bg-slate-50 border-none rounded-2xl focus:ring-2 focus:ring-emerald-500 font-bold"
              >
                <option value="Collection">تحصيل</option>
                <option value="Expense">مصروفات</option>
                <option value="Payment">مدفوعات</option>
              </select>
            </div>
            <div className="space-y-2">
              <label className="text-xs font-black text-slate-400 uppercase tracking-widest pr-1">التاريخ</label>
              <input 
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full px-5 py-4 bg-slate-50 border-none rounded-2xl focus:ring-2 focus:ring-emerald-500 font-bold"
              />
            </div>
          </div>

          <div className="space-y-2">
            <label className="text-xs font-black text-slate-400 uppercase tracking-widest pr-1">نوع البند</label>
            <input 
              type="text"
              value={type}
              onChange={(e) => setType(e.target.value)}
              className="w-full px-5 py-4 bg-slate-50 border-none rounded-2xl focus:ring-2 focus:ring-emerald-500 font-bold"
            />
          </div>

          {(category === 'Expense' || category === 'Payment') && (
            <div className="space-y-2">
              <label className="text-xs font-black text-slate-400 uppercase tracking-widest pr-1">محور البرنامج (اختياري)</label>
              <select 
                value={programAxis}
                onChange={(e) => setProgramAxis(e.target.value)}
                className="w-full px-5 py-4 bg-slate-50 border-none rounded-2xl focus:ring-2 focus:ring-emerald-500 font-bold"
              >
                <option value="">اختر المحور...</option>
                {selectableProgramAxes.map(axis => (
                  <option key={axis} value={axis}>{axis}</option>
                ))}
              </select>
            </div>
          )}

          <div className="space-y-2">
            <label className="text-xs font-black text-slate-400 uppercase tracking-widest pr-1">المبلغ (ج.م)</label>
            <input 
              type="number"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="w-full px-5 py-4 bg-slate-50 border-none rounded-2xl focus:ring-2 focus:ring-emerald-500 font-black text-xl"
            />
          </div>

          <div className="space-y-2">
            <label className="text-xs font-black text-slate-400 uppercase tracking-widest pr-1">ملاحظات</label>
            <textarea 
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={3}
              className="w-full px-5 py-4 bg-slate-50 border-none rounded-2xl focus:ring-2 focus:ring-emerald-500 font-bold resize-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-6">
            <div className="flex items-center gap-3 p-4 bg-amber-50 rounded-2xl border border-amber-100">
              <input 
                type="checkbox" 
                id="isReservedEdit"
                checked={isReserved}
                onChange={(e) => setIsReserved(e.target.checked)}
                className="w-5 h-5 rounded border-amber-300 text-amber-600 focus:ring-amber-500"
              />
              <label htmlFor="isReservedEdit" className="text-sm font-bold text-amber-800 cursor-pointer">محجوز (تحت الدراسة)</label>
            </div>
            <div className="flex items-center gap-3 p-4 bg-blue-50 rounded-2xl border border-blue-100">
              <input 
                type="checkbox" 
                id="isIndependentEdit"
                checked={isIndependent}
                onChange={(e) => setIsIndependent(e.target.checked)}
                className="w-5 h-5 rounded border-blue-300 text-blue-600 focus:ring-blue-500"
              />
              <label htmlFor="isIndependentEdit" className="text-sm font-bold text-blue-800 cursor-pointer">مشروع/محور مستقل</label>
            </div>
          </div>

          <div className="flex gap-4 pt-4 text-center">
            <button 
              type="submit" 
              disabled={isSubmitting}
              className="flex-1 bg-emerald-600 text-white py-4 rounded-2xl font-black hover:bg-emerald-700 transition-all shadow-lg shadow-emerald-100 disabled:opacity-50 flex items-center justify-center gap-2"
            >
              {isSubmitting ? <div className="w-6 h-6 border-4 border-white/30 border-t-white rounded-full animate-spin" /> : <Save className="w-6 h-6" />}
              <span>حفظ التعديلات</span>
            </button>
            <button 
              type="button"
              onClick={onClose}
              className="px-8 py-4 bg-slate-100 text-slate-600 rounded-2xl font-bold hover:bg-slate-200 transition-all"
            >
              إلغاء
            </button>
          </div>
        </form>
      </motion.div>
    </div>
  );
}


