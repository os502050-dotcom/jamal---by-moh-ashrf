import * as React from 'react';
import { useEffect, useMemo, useState } from 'react';
import { 
  Calendar, 
  Wallet, 
  TrendingUp, 
  TrendingDown, 
  Plus, 
  Search, 
  Trash2, 
  Edit, 
  Printer, 
  Download, 
  Tag, 
  FileText, 
  CheckCircle2, 
  Moon, 
  Target, 
  Snowflake, 
  GraduationCap, 
  Filter, 
  Clock, 
  ArrowUpRight, 
  ArrowDownLeft, 
  ChevronLeft, 
  ChevronRight, 
  Coins, 
  BarChart3, 
  PieChart as LucidePieChart, 
  Calculator, 
  Percent, 
  Info,
  DollarSign
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  Legend, 
  ResponsiveContainer, 
  PieChart, 
  Pie, 
  Cell 
} from 'recharts';
import { User } from '../types';
import { db } from '../firebase';
import { collection, doc, setDoc, updateDoc, deleteDoc } from 'firebase/firestore';
import { toast } from 'sonner';
import { CombinedReportModal } from './CombinedReportModal';
import { activeOrgNameModule } from '../lib/tenant/activeOrgName';
import { requireOrganizationId } from '../lib/security/organizationScope';
import { useOrganization } from './dashboard/OrganizationContext';
import {
  egpInputFromPiasters,
  formatEgpFromPiasters,
  formatEgp,
  MONEY_INPUT_STEP,
  parseEgpInputToPiasters,
  piastersToEgp,
  readAmountPiasters
} from '../lib/finance/money';

interface SeasonsBudgetProps {
  theme?: string;
  user: User;
  adhaBudgetEntries: any[];
  ramadanBudgetEntries: any[];
  winterBudgetEntries: any[];
  educationBudgetEntries: any[];
  generalBudgetEntries?: any[];
  adhaBeneficiaries: any[];
  ramadanBeneficiaries: any[];
  winterBeneficiaries: any[];
  educationBeneficiaries: any[];
  generalBeneficiaries?: any[];
  requests?: any[];
  selectedYear?: number;
}

export function SeasonsBudget({
  theme = 'emerald',
  user,
  adhaBudgetEntries,
  ramadanBudgetEntries,
  winterBudgetEntries,
  educationBudgetEntries,
  generalBudgetEntries = [],
  adhaBeneficiaries,
  ramadanBeneficiaries,
  winterBeneficiaries,
  educationBeneficiaries,
  generalBeneficiaries = [],
  requests = [],
  selectedYear
}: SeasonsBudgetProps) {
  const { activeOrgId } = useOrganization();
  const [selectedSeasonFilter, setSelectedSeasonFilter] = useState<string>('all');
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState<string>('all');
  const [selectedYearFilter, setSelectedYearFilter] = useState<number>(selectedYear || new Date().getFullYear());
  const [searchText, setSearchText] = useState<string>('');
  const [currentPage, setCurrentPage] = useState<number>(1);
  const itemsPerPage = 8;

  // Modals state
  const [showAddModal, setShowAddModal] = useState<boolean>(false);
  const [showCombinedReportModal, setShowCombinedReportModal] = useState<boolean>(false);
  const [editingEntry, setEditingEntry] = useState<any | null>(null);
  const [deletingEntry, setDeletingEntry] = useState<any | null>(null);

  // Form states
  const [formData, setFormData] = useState({
    season: 'adha',
    category: 'Collection',
    type: '',
    amount: '',
    date: new Date().toISOString().substring(0, 10),
    description: '',
    year: new Date().getFullYear()
  });

  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  useEffect(() => {
    if (selectedYear && selectedYear !== selectedYearFilter) {
      setSelectedYearFilter(selectedYear);
      setFormData(prev => ({ ...prev, year: selectedYear }));
    }
  }, [selectedYear, selectedYearFilter]);

  // Theme palettes based on the selected dashboard style
  const p = useMemo(() => {
    return {
      emerald: {
        primary: 'text-emerald-700',
        primaryBg: 'bg-emerald-50 dark:bg-emerald-950/20',
        accentBg: 'bg-emerald-500',
        accentBorder: 'border-emerald-500',
        gradient: 'from-emerald-600 to-teal-700',
        activeBtn: 'bg-emerald-600 text-white shadow-md shadow-emerald-200 dark:shadow-none',
        cardBorderHover: 'hover:border-emerald-300 dark:hover:border-emerald-800',
        tableHeader: 'bg-emerald-50/80 text-emerald-950 border-emerald-100 dark:bg-emerald-950/40 dark:text-emerald-200 dark:border-emerald-900',
        textMuted: 'text-emerald-600 dark:text-emerald-400',
        statsBox: 'bg-emerald-500/5 border-emerald-500/10'
      },
      professional: {
        primary: 'text-blue-600',
        primaryBg: 'bg-blue-50/50 dark:bg-blue-950/20',
        accentBg: 'bg-blue-600',
        accentBorder: 'border-blue-500',
        gradient: 'from-blue-600 to-sky-700',
        activeBtn: 'bg-blue-600 text-white shadow-md shadow-blue-200 dark:shadow-none',
        cardBorderHover: 'hover:border-blue-300 dark:hover:border-blue-800',
        tableHeader: 'bg-blue-50 text-blue-950 border-blue-100 dark:bg-blue-950/40 dark:text-blue-200 dark:border-blue-900',
        textMuted: 'text-blue-650 dark:text-blue-450',
        statsBox: 'bg-blue-500/5 border-blue-500/10'
      },
      warm: {
        primary: 'text-amber-700',
        primaryBg: 'bg-amber-50/50 dark:bg-amber-950/20',
        accentBg: 'bg-amber-500',
        accentBorder: 'border-amber-500',
        gradient: 'from-amber-600 to-yellow-700',
        activeBtn: 'bg-amber-600 text-white shadow-md shadow-amber-200 dark:shadow-none',
        cardBorderHover: 'hover:border-amber-300 dark:hover:border-amber-800',
        tableHeader: 'bg-amber-50 text-amber-950 border-amber-100 dark:bg-amber-950/40 dark:text-amber-200 dark:border-amber-900',
        textMuted: 'text-amber-650 dark:text-amber-450',
        statsBox: 'bg-amber-500/5 border-amber-500/10'
      }
    }[theme === 'warm' ? 'warm' : theme === 'professional' ? 'professional' : 'emerald'] || {
      primary: 'text-emerald-700',
      primaryBg: 'bg-emerald-50 dark:bg-emerald-950/20',
      accentBg: 'bg-emerald-500',
      accentBorder: 'border-emerald-500',
      gradient: 'from-emerald-600 to-teal-700',
      activeBtn: 'bg-emerald-600 text-white shadow-md',
      cardBorderHover: 'hover:border-emerald-300',
      tableHeader: 'bg-emerald-50/80 text-emerald-950 border-emerald-100',
      textMuted: 'text-emerald-600',
      statsBox: 'bg-emerald-500/5 border-emerald-500/10'
    };
  }, [theme]);

  // Combined/Flattened Season Budgets with season indicator
  const combinedEntries = useMemo(() => {
    const list: any[] = [];
    
    adhaBudgetEntries.forEach(e => list.push({ ...e, seasonKey: 'adha', seasonName: 'موسم عيد الأضحى', collection: 'adhaBudget' }));
    ramadanBudgetEntries.forEach(e => list.push({ ...e, seasonKey: 'ramadan', seasonName: 'رمضان وعيد الفطر', collection: 'ramadanBudget' }));
    winterBudgetEntries.forEach(e => list.push({ ...e, seasonKey: 'winter', seasonName: 'موسم الشتاء والبرودة', collection: 'winterBudget' }));
    educationBudgetEntries.forEach(e => list.push({ ...e, seasonKey: 'education', seasonName: 'التكافل والتعليم الاجتماعي', collection: 'educationBudget' }));

    const seasonOrder: Record<string, number> = {
      adha: 1,
      ramadan: 2,
      winter: 3,
      education: 4
    };

    const categoryOrder: Record<string, number> = {
      Collection: 1, // إيداع وتبرع (+)
      Expense: 2,    // مصروف تشغيلي (-)
      Payment: 3     // مساعدة مستلمة (-)
    };

    // Sort primarily by Date ascending (from oldest to newest - من الأقدم إلى الأحدث)
    return list.sort((a, b) => {
      const timeA = new Date(a.date).getTime();
      const timeB = new Date(b.date).getTime();
      if (timeA !== timeB) return timeA - timeB;

      const seasonA = seasonOrder[a.seasonKey] || 99;
      const seasonB = seasonOrder[b.seasonKey] || 99;
      if (seasonA !== seasonB) return seasonA - seasonB;

      const catA = categoryOrder[a.category] || 99;
      const catB = categoryOrder[b.category] || 99;
      return catA - catB;
    });
  }, [adhaBudgetEntries, ramadanBudgetEntries, winterBudgetEntries, educationBudgetEntries]);

  // Aggregate stats across all seasons for the currently selected year query
  const seasonalAnalysis = useMemo(() => {
    const years = Array.from(new Set(combinedEntries.map(e => e.year))).sort((a, b) => b - a);
    
    // Calculate for the active year filter
    const entriesInYear = combinedEntries.filter(e => e.year === selectedYearFilter);
    
    const adhaInYear = entriesInYear.filter(e => e.seasonKey === 'adha');
    const ramadanInYear = entriesInYear.filter(e => e.seasonKey === 'ramadan');
    const winterInYear = entriesInYear.filter(e => e.seasonKey === 'winter');
    const educationInYear = entriesInYear.filter(e => e.seasonKey === 'education');

    const calculateStats = (entries: any[]) => {
      const income = entries.filter(e => e.category === 'Collection').reduce((accum, e) => accum + readAmountPiasters(e), 0);
      const expenses = entries.filter(e => e.category === 'Expense').reduce((accum, e) => accum + readAmountPiasters(e), 0);
      const payments = entries.filter(e => e.category === 'Payment').reduce((accum, e) => accum + readAmountPiasters(e), 0);
      const balance = income - expenses - payments;
      return { income, expenses, payments, spent: expenses + payments, balance };
    };

    const overall = calculateStats(entriesInYear);
    const adha = calculateStats(adhaInYear);
    const ramadan = calculateStats(ramadanInYear);
    const winter = calculateStats(winterInYear);
    const education = calculateStats(educationInYear);

    return {
      years: years.length ? years : [new Date().getFullYear()],
      overall,
      seasons: {
        adha: { ...adha, beneficiaryCount: adhaBeneficiaries.length },
        ramadan: { ...ramadan, beneficiaryCount: ramadanBeneficiaries.length },
        winter: { ...winter, beneficiaryCount: winterBeneficiaries.length },
        education: { ...education, beneficiaryCount: educationBeneficiaries.length }
      }
    };
  }, [combinedEntries, selectedYearFilter, adhaBeneficiaries, ramadanBeneficiaries, winterBeneficiaries, educationBeneficiaries]);

  // Chart data formatting
  const chartBarData = useMemo(() => {
    return [
      {
        name: 'عيد الأضحى',
        'الإيرادات (تبرعات)': piastersToEgp(seasonalAnalysis.seasons.adha.income),
        'المصروفات والمساعدات': piastersToEgp(seasonalAnalysis.seasons.adha.spent),
      },
      {
        name: 'رمضان والعيد',
        'الإيرادات (تبرعات)': piastersToEgp(seasonalAnalysis.seasons.ramadan.income),
        'المصروفات والمساعدات': piastersToEgp(seasonalAnalysis.seasons.ramadan.spent),
      },
      {
        name: 'موسم الشتاء',
        'الإيرادات (تبرعات)': piastersToEgp(seasonalAnalysis.seasons.winter.income),
        'المصروفات والمساعدات': piastersToEgp(seasonalAnalysis.seasons.winter.spent),
      },
      {
        name: 'التكافل التعليمي',
        'الإيرادات (تبرعات)': piastersToEgp(seasonalAnalysis.seasons.education.income),
        'المصروفات والمساعدات': piastersToEgp(seasonalAnalysis.seasons.education.spent),
      },
    ];
  }, [seasonalAnalysis]);

  const chartPieData = useMemo(() => {
    return [
      { name: 'عيد الأضحى', value: piastersToEgp(seasonalAnalysis.seasons.adha.spent) },
      { name: 'رمضان وعيد الفطر', value: piastersToEgp(seasonalAnalysis.seasons.ramadan.spent) },
      { name: 'موسم الشتاء', value: piastersToEgp(seasonalAnalysis.seasons.winter.spent) },
      { name: 'التكافل التعليمي', value: piastersToEgp(seasonalAnalysis.seasons.education.spent) },
    ].filter(item => item.value > 0);
  }, [seasonalAnalysis]);

  const COLORS = ['#10b981', '#3b82f6', '#f59e0b', '#ec4899'];

  // Filters application
  const filteredEntries = useMemo(() => {
    return combinedEntries.filter(entry => {
      const matchSeason = selectedSeasonFilter === 'all' || entry.seasonKey === selectedSeasonFilter;
      const matchCategory = selectedCategoryFilter === 'all' || entry.category === selectedCategoryFilter;
      const matchYear = entry.year === selectedYearFilter;
      
      const matchSearch = !searchText || 
        (entry.description || '').toLowerCase().includes(searchText.toLowerCase()) ||
        (entry.type || '').toLowerCase().includes(searchText.toLowerCase()) ||
        (entry.uploadedByName || '').toLowerCase().includes(searchText.toLowerCase()) ||
        String(entry.amount).includes(searchText);

      return matchSeason && matchCategory && matchYear && matchSearch;
    });
  }, [combinedEntries, selectedSeasonFilter, selectedCategoryFilter, selectedYearFilter, searchText]);

  // Paginated elements
  const totalPages = Math.ceil(filteredEntries.length / itemsPerPage) || 1;
  const paginatedEntries = useMemo(() => {
    const startIndex = (currentPage - 1) * itemsPerPage;
    return filteredEntries.slice(startIndex, startIndex + itemsPerPage);
  }, [filteredEntries, currentPage]);

  // Direct Form operations
  const handleFormChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: name === 'amount' || name === 'year' ? Number(value) || value : value
    }));
  };

  const handleOpenAddModal = () => {
    setFormData({
      season: 'adha',
      category: 'Collection',
      type: '',
      amount: '',
      date: new Date().toISOString().substring(0, 10),
      description: '',
      year: selectedYearFilter
    });
    setEditingEntry(null);
    setShowAddModal(true);
  };

  const handleOpenEditModal = (entry: any) => {
    setEditingEntry(entry);
    setFormData({
      season: entry.seasonKey,
      category: entry.category,
      type: entry.type,
      amount: egpInputFromPiasters(readAmountPiasters(entry)),
      date: entry.date,
      description: entry.description || '',
      year: entry.year
    });
    setShowAddModal(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    let amountPiasters = 0;
    try {
      amountPiasters = parseEgpInputToPiasters(formData.amount);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'الرجاء إدخال مبلغ صحيح أكبر من الصفر');
      return;
    }
    if (!formData.type) {
      toast.error('الرجاء كتابة نوع المعاملة');
      return;
    }

    setIsSubmitting(true);
    try {
      const actualYear = new Date(formData.date).getFullYear();
      let collectionName = 'adhaBudget';
      if (formData.season === 'ramadan') collectionName = 'ramadanBudget';
      else if (formData.season === 'winter') collectionName = 'winterBudget';
      else if (formData.season === 'education') collectionName = 'educationBudget';
      else if (formData.season === 'general') collectionName = 'budgets';

      const organizationId = requireOrganizationId(activeOrgId);
      const recordId = editingEntry ? editingEntry.id : doc(collection(db, 'organizations', organizationId, collectionName)).id;
      
      const payload = {
        id: recordId,
        organizationId,
        category: formData.category,
        type: formData.type,
        amountPiasters,
        date: formData.date,
        description: formData.description,
        year: actualYear,
        uploadedBy: editingEntry ? editingEntry.uploadedBy : (user?.uid || 'system'),
        uploadedByName: editingEntry ? editingEntry.uploadedByName : (user?.name || user?.email || 'مستخدم غير معروف')
      };

      if (editingEntry) {
        // If the season has changed, we must delete the doc from the old collection and set in the new collection
        if (editingEntry.seasonKey !== formData.season) {
          await deleteDoc(doc(db, 'organizations', organizationId, editingEntry.collection, editingEntry.id));
        }
        await setDoc(doc(db, 'organizations', organizationId, collectionName, recordId), payload);
        toast.success('تم تعديل القيد المالي بنجاح');
      } else {
        await setDoc(doc(db, 'organizations', organizationId, collectionName, recordId), payload);
        toast.success('تم تسجيل القيد المالي الجديد بنجاح في ميزانية الموسم');
      }

      setShowAddModal(false);
      setEditingEntry(null);
    } catch (error) {
      console.error("Error saving seasonal budget entry: ", error);
      toast.error('حدث خطأ أثناء حفظ القيد، حاول مجدداً');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deletingEntry) return;

    try {
      const organizationId = requireOrganizationId(activeOrgId);
      await deleteDoc(doc(db, 'organizations', organizationId, deletingEntry.collection, deletingEntry.id));
      toast.success('تم حذف القيد المالي بنجاح');
      setDeletingEntry(null);
    } catch (error) {
      console.error("Error deleting entry: ", error);
      toast.error('فشل عملية الحذف من قاعدة البيانات');
    }
  };

  const handlePrint = () => {
    const printWindow = window.open('', '_blank');
    if (!printWindow) {
      toast.error('الرجاء السماح بالنوافذ المنبثقة لطباعة الكشف المالي');
      return;
    }

    const currentStyle = {
      emerald: { accent: "#047857", bg: "#f0fdf4", border: "#a7f3d0", shadow: "rgba(4, 120, 87, 0.08)" },
      professional: { accent: "#1d4ed8", bg: "#eff6ff", border: "#bfdbfe", shadow: "rgba(29, 78, 216, 0.08)" },
      warm: { accent: "#b45309", bg: "#fef3c7", border: "#fde68a", shadow: "rgba(180, 83, 9, 0.08)" }
    }[theme as 'emerald' | 'professional' | 'warm'] || { accent: "#047857", bg: "#f0fdf4", border: "#a7f3d0", shadow: "rgba(4, 120, 87, 0.08)" };

    // Format the date dynamically
    const formattedDate = new Date().toLocaleDateString('ar-EG-u-nu-latn', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      weekday: 'long'
    });

    const printEntries = filteredEntries.filter(e => e.seasonKey !== 'general');

    const yearLabel = selectedYearFilter ? `لعام ${selectedYearFilter} م` : '';
    const seasonLabel = selectedSeasonFilter !== 'all' ? 
      `${selectedSeasonFilter === 'adha' ? 'عيد الأضحى المبارك' : 
         selectedSeasonFilter === 'ramadan' ? 'رمضان المبارك وعيد الفطر' : 
         selectedSeasonFilter === 'winter' ? 'حملة دفء الشتاء والبرودة' : 
         selectedSeasonFilter === 'general' ? `${activeOrgNameModule} (الميزانية العامة)` :
         'التكافل والتعليم الاجتماعي'}` : 'جميع البرامج والمشاريع الموسمية الشاملة';

    const totalIncomes = printEntries.filter(e => e.category === 'Collection').reduce((acc, e) => acc + readAmountPiasters(e), 0);
    const totalOutcomes = printEntries.filter(e => e.category !== 'Collection').reduce((acc, e) => acc + readAmountPiasters(e), 0);
    const netBalance = totalIncomes - totalOutcomes;
    const balanceColor = netBalance >= 0 ? '#15803d' : '#b91c1c';

    // Group printEntries by seasonKey
    const groupedSeasons: Record<string, { name: string; entries: any[] }> = {
      adha: { name: 'موسم عيد الأضحى المبارك', entries: [] },
      ramadan: { name: 'موسم رمضان المبارك وعيد الفطر', entries: [] },
      winter: { name: 'موسم الشتاء والبرودة (حملة الدفء)', entries: [] },
      education: { name: 'برنامج التكافل والتعليم الاجتماعي', entries: [] }
    };

    printEntries.forEach(entry => {
      if (groupedSeasons[entry.seasonKey]) {
        groupedSeasons[entry.seasonKey].entries.push(entry);
      }
    });

    // Sort entries chronologically from oldest to newest:
    // "وتكون عناصر الجدول مرتبة زمنيا من الأقدم الى الأحدث"
    Object.keys(groupedSeasons).forEach(key => {
      groupedSeasons[key].entries.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
    });

    // Filter seasons to only those that have entries in the current query
    const activeSeasons = Object.keys(groupedSeasons)
      .map(key => ({ key, ...groupedSeasons[key] }))
      .filter(s => s.entries.length > 0);

    // Optimize margins and sizes to guarantee clean printable layout
    const rowCount = printEntries.length;
    let tablePadding = "6px 8px";
    let fontSizeBody = "15px";
    let spacingAfterElements = "12px";

    if (rowCount > 8) {
      tablePadding = "4px 6px";
      spacingAfterElements = "8px";
    }
    if (rowCount > 15) {
      tablePadding = "2px 4px";
      spacingAfterElements = "4px";
    }

    let tablesHtml = '';
    if (activeSeasons.length === 0) {
      tablesHtml = `
        <div style="text-align: center; padding: 30px; border: 1.5px dashed #cbd5e1; border-radius: 8px; font-weight: 900; color: #475569; font-size: 16px;">
          لا توجد معاملات مسجلة حالياً تندرج تحت محددات الفلترة والشروط المطبقة للمواسم والمشاريع المستقلة لعام ${selectedYearFilter} م.
        </div>
      `;
    } else {
      tablesHtml = activeSeasons.map(season => {
        return `
          <h3 class="season-table-title" style="font-size: 16px; font-weight: 900; color: #000000; margin: 12px 0 6px 0; border-right: 4px solid ${currentStyle.accent}; padding-right: 8px; background-color: ${currentStyle.bg}; padding-top: 4px; padding-bottom: 4px; display: flex; justify-content: space-between; align-items: center; border-radius: 4px;">
            <span>المشروع أو البرنامج الموسمي: ${season.name}</span>
            <span style="font-size: 13px; font-weight: 800; color: #475569; margin-left: 10px;">(عدد العمليات المعتمدة: ${season.entries.length})</span>
          </h3>
          <div class="table-wrapper" style="margin-bottom: 12px; page-break-inside: auto; border: 1.5px solid #000000; border-radius: 6px; overflow: visible;">
            <table style="width: 100%; border-collapse: collapse; table-layout: auto;">
              <thead>
                <tr>
                  <th style="width: 5%; text-align: center; background-color: #f1f5f9; color: #000000; font-weight: 900; padding: 6px 8px; border: 1px solid #1e293b; border-bottom: 3px solid #000000;">م</th>
                  <th style="width: 15%; text-align: center; background-color: #f1f5f9; color: #000000; font-weight: 900; padding: 6px 8px; border: 1px solid #1e293b; border-bottom: 3px solid #000000;">تاريخ الحركة</th>
                  <th style="width: 23%; text-align: right; background-color: #f1f5f9; color: #000000; font-weight: 900; padding: 6px 8px; border: 1px solid #1e293b; border-bottom: 3px solid #000000;">نوع وتصنيف الحركة</th>
                  <th style="width: 37%; text-align: right; background-color: #f1f5f9; color: #000000; font-weight: 900; padding: 6px 8px; border: 1px solid #1e293b; border-bottom: 3px solid #000000;">البيان المدون بالتفصيل</th>
                  <th style="width: 13%; text-align: left; padding-left: 12px; background-color: #f1f5f9; color: #000000; font-weight: 900; border: 1px solid #1e293b; border-bottom: 3px solid #000000; direction: ltr; white-space: nowrap;">مبلغ الحركة</th>
                  <th style="width: 7%; text-align: center; background-color: #f1f5f9; color: #000000; font-weight: 900; padding: 6px 8px; border: 1px solid #1e293b; border-bottom: 3px solid #000000;">المسؤول</th>
                </tr>
              </thead>
              <tbody>
                ${season.entries.map((entry, idx) => {
                  const typeLabel = entry.category === 'Collection' ? 'إيداع وتبرع (+)' : 
                                    entry.category === 'Expense' ? 'مصروف تشغيلي (-)' : 
                                    'مساعدة مستلمة (-)';
                  const amountSign = entry.category === 'Collection' ? '+' : '-';
                  const amountColor = entry.category === 'Collection' ? '#15803d' : '#b45309';
                  return `
                    <tr style="page-break-inside: avoid;">
                      <td style="font-weight: 900; background-color: #f1f5f9; border-left: 2px solid #94a3b8; font-size: 15px; text-align: center; white-space: nowrap; padding: 6px 8px; border: 1px solid #1e293b;">${idx + 1}</td>
                      <td style="font-family: 'Zain', monospace; font-weight: 800; color: #1e293b; font-size: 15px; text-align: center; direction: ltr; white-space: nowrap; padding: 6px 8px; border: 1px solid #1e293b;">${entry.date}</td>
                      <td style="font-weight: 900; font-size: 15px; text-align: right; padding: 6px 8px; border: 1px solid #1e293b;">
                        <span style="color: ${amountColor}; font-weight: 900;">${typeLabel}</span>
                        <div style="font-size: 12px; color: #1e293b; margin-top: 2px; font-weight: 900; background: #e2e8f0; display: inline-block; padding: 2px 6px; border-radius: 4px; border: 1px solid #cbd5e1;">${entry.type}</div>
                      </td>
                      <td style="text-align: right; font-weight: 800; color: #000000; padding: 6px 10px; font-size: 15px; line-height: 1.3; border: 1px solid #1e293b;">
                        ${entry.description || '<span style="color: #64748b; font-style: italic; font-weight: 500;">لا يوجد بيان تفصيلي</span>'}
                      </td>
                      <td style="font-weight: 950; color: ${amountColor}; font-size: 17px; text-align: left; padding-left: 12px; direction: ltr; white-space: nowrap; border: 1px solid #1e293b;">
                        ${amountSign}${formatEgpFromPiasters(readAmountPiasters(entry))} جم
                      </td>
                      <td style="font-weight: 800; color: #334155; font-size: 14px; text-align: center; padding: 6px 8px; border: 1px solid #1e293b;">${entry.uploadedByName || 'شؤون الحسابات'}</td>
                    </tr>
                  `;
                }).join('')}
              </tbody>
            </table>
          </div>
        `;
      }).join('');
    }

    const html = `
      <html dir="rtl" lang="ar">
        <head>
          <meta charset="utf-8">
          <title>كشف ميزانية المواسم والمشاريع الشاملة</title>
          <style>
            @import url('https://fonts.googleapis.com/css2?family=Zain:wght@200;300;400;700;800;900&display=swap');
            
            @page {
              size: A4 portrait;
              margin: 12mm 15mm;
            }
            
            * {
              box-sizing: border-box;
            }
            
            body {
              font-family: 'Zain', sans-serif;
              color: #000000;
              background-color: #ffffff;
              margin: 0;
              padding: 5px;
              font-size: ${fontSizeBody};
              line-height: 1.3;
              -webkit-print-color-adjust: exact !important;
              print-color-adjust: exact !important;
            }
            
            .document-frame {
              border: 4px double ${currentStyle.accent};
              padding: 14px;
              border-radius: 14px;
              min-height: calc(100vh - 15px);
              display: flex;
              flex-direction: column;
              justify-content: flex-start;
              gap: 12px;
              background-color: #ffffff;
            }
            
            .print-container {
              width: 100%;
              max-width: 100%;
            }

            /* Main Header section styled professionally like official letters */
            .main-header {
              display: flex;
              justify-content: space-between;
              align-items: center;
              padding-bottom: 8px;
              border-bottom: 3px solid ${currentStyle.accent};
              margin-bottom: ${spacingAfterElements};
            }
            
            .header-right {
              display: flex;
              align-items: center;
              gap: 12px;
              flex: 1;
            }
            
            .header-logo {
              width: 60px;
              height: 60px;
              object-fit: contain;
              border-radius: 8px;
            }
            
            .header-title-box {
              text-align: right;
            }
            
            .header-org {
              margin: 0;
              font-size: 19px;
              font-weight: 900;
              color: #000000;
              line-height: 1.1;
            }
            
            .header-subtitle {
              margin: 1px 0 0;
              font-size: 13px;
              font-weight: 800;
              color: #1e293b;
            }
            
            .header-tag {
              margin: 1px 0 0;
              font-size: 11px;
              font-weight: 800;
              color: ${currentStyle.accent};
            }

            .header-center-title {
              text-align: center;
              border: 2px solid ${currentStyle.accent};
              background-color: ${currentStyle.bg};
              border-radius: 10px;
              padding: 4px 14px;
              box-shadow: inset 0 0 8px ${currentStyle.shadow};
              flex: 1;
              margin: 0 10px;
            }

            .header-center-title h2 {
              margin: 0;
              font-size: 17px;
              font-weight: 900;
              color: #000000;
            }

            .header-center-title p {
              margin: 1px 0 0;
              font-size: 13px;
              font-weight: 905;
              color: #1e293b;
            }
            
            .header-left-meta {
              text-align: left;
              font-size: 13px;
              color: #000000;
              font-weight: 800;
              line-height: 1.3;
              flex: 1;
            }

            /* Segmented Information Sections */
            .section-title {
              font-size: 15px;
              font-weight: 900;
              color: #000000;
              margin: 6px 0 4px 0;
              padding-right: 8px;
              border-right: 4px solid ${currentStyle.accent};
              background: #f1f5f9;
              padding-top: 2px;
              padding-bottom: 2px;
              display: flex;
              justify-content: space-between;
              align-items: center;
            }

            .section-title-tag {
              font-size: 12px;
              color: #475569;
              font-weight: 800;
              margin-left: 5px;
            }

            /* Highly distinct financial KPI cards */
            .summary-grid {
              display: grid;
              grid-template-columns: repeat(3, 1fr);
              gap: 10px;
              margin-bottom: ${spacingAfterElements};
            }
            
            .card {
              border: 2px solid #cbd5e1;
              border-radius: 10px;
              padding: 6px 12px;
              text-align: right;
              background-color: #ffffff;
            }
            
            .card-income {
              border-color: #8af3c0;
              background-color: #ecfdf5;
            }
            
            .card-expense {
              border-color: #fde68a;
              background-color: #fffbeb;
            }
            
            .card-net {
              border-color: ${currentStyle.border};
              background-color: ${currentStyle.bg};
            }
            
            .card-label {
              font-size: 13px;
              font-weight: 900;
              color: #1e293b;
              margin-bottom: 1px;
            }
            
            .card-value {
              font-size: 18px;
              font-weight: 900;
              color: #000000;
            }

            /* Table Layout */
            .table-wrapper {
              width: 100%;
              overflow: visible;
              border: 1.5px solid #000000;
              border-radius: 8px;
              margin-top: 4px;
            }

            table {
              width: 100%;
              border-collapse: collapse;
              table-layout: auto;
            }
            
            th, td {
              padding: ${tablePadding};
              font-size: ${fontSizeBody};
              line-height: 1.2;
              border: 1px solid #1e293b;
              word-wrap: break-word;
              overflow-wrap: break-word;
              vertical-align: middle;
            }
            
            th {
              background-color: #e2e8f0;
              font-weight: 900;
              color: #000000;
              border-bottom: 3px solid #000000;
              padding-top: 6px;
              padding-bottom: 6px;
            }
            
            tbody tr:nth-child(even) {
              background-color: #f8fafc;
            }

            /* High Quality Print constraints */
            @media print {
              html, body {
                width: 100% !important;
                height: auto !important;
                overflow: visible !important;
                margin: 0 !important;
                padding: 0 !important;
                background-color: #ffffff !important;
              }
              body {
                padding: 0 !important;
                margin: 0 !important;
              }
              .document-frame {
                border: 3px double ${currentStyle.accent} !important;
                border-radius: 12px !important;
                padding: 15px !important;
                margin: 0 !important;
                min-height: 0 !important;
                height: auto !important;
                display: block !important;
                overflow: visible !important;
                box-shadow: none !important;
              }
              .print-container {
                display: block !important;
                width: 100% !important;
                overflow: visible !important;
              }
              .table-wrapper {
                overflow: visible !important;
                border: 1.5px solid #000000 !important;
                border-radius: 6px !important;
              }
              table {
                width: 100% !important;
                max-width: 100% !important;
                table-layout: auto !important;
              }
              tr {
                page-break-inside: avoid !important;
              }
              th {
                -webkit-print-color-adjust: exact !important;
                print-color-adjust: exact !important;
                background-color: #f1f5f9 !important;
                color: #000000 !important;
              }
              .signatures-row {
                page-break-inside: avoid !important;
                margin-top: 30px !important;
              }
            }

            .signatures-row {
              display: flex;
              justify-content: space-between;
              margin-top: 15px;
              padding-top: 8px;
              border-top: 2px dashed #000000;
              font-weight: 900;
              font-size: 14px;
              color: #000000;
            }

            .signatures-col {
              width: 30%;
              text-align: center;
            }
          </style>
        </head>
        <body>
          <div class="document-frame">
            <div class="print-container">
              <!-- Header Section -->
              <div class="main-header">
                <div class="header-right">
                  <img src="/branding/logo-icon.png" alt="Logo" class="header-logo" onerror="this.onerror=null; this.src='/branding/logo-icon.png'; this.style.display='inline-block';" />
                  <div class="header-title-box">
                    <h1 class="header-org">${activeOrgNameModule}</h1>
                  </div>
                </div>

                <div class="header-center-title">
                  <h2>تقرير الميزانية الموحد والمشاريع الشاملة</h2>
                  <p>${seasonLabel} ${yearLabel}</p>
                </div>

                <div class="header-left-meta">
                  <div><b>تاريخ التحرير:</b> ${formattedDate}</div>
                  <div style="margin-top: 1px;"><b>عدد القيود المالية:</b> <span style="font-weight: 950; color: ${currentStyle.accent};">${printEntries.length} قيد معتمد</span></div>
                </div>
              </div>

              <!-- Context Info -->
              <div class="section-title">
                <span>أولاً: مُحددات استخراج كشف الحساب المالي المعتمد</span>
                <span class="section-title-tag">تفاصيل فرز الحسابات</span>
              </div>
              <div style="display: flex; gap: 40px; margin-bottom: 6px; font-size: 13.5px; font-weight: 900; background-color: #f8fafc; border: 1.5px solid #000000; border-radius: 6px; padding: 4px 10px;">
                <div><b>المستهدف:</b> <span style="color: ${currentStyle.accent};">${seasonLabel}</span></div>
                <div><b>السنة المالية:</b> <span style="color: ${currentStyle.accent};">${selectedYearFilter} م</span></div>
                <div><b>قيد الأرشفة:</b> <span>حفظ وتوثيق رقمي وإداري معتمد</span></div>
              </div>

              <!-- Key Financial KPIs Box Section -->
              <div class="section-title">
                <span>ثانياً: الخلاصة الإحصائية والموقف المالي المجمّع دفترياً</span>
                <span class="section-title-tag">الموقف العام للموازنة</span>
              </div>
              <div class="summary-grid">
                <div class="card card-income">
                  <div class="card-label">إجمالي المقبوضات والإيرادات والمتحصلات (+)</div>
                  <div class="card-value" style="color: #15803d; font-family: 'Zain', sans-serif;">${formatEgpFromPiasters(totalIncomes)} <span style="font-size: 13px; font-weight: 900;">جم</span></div>
                </div>
                <div class="card card-expense">
                  <div class="card-label">إجمالي المدفوعات والمنصرفات والمساعدات الفعلية (-)</div>
                  <div class="card-value" style="color: #b45309; font-family: 'Zain', sans-serif;">${formatEgpFromPiasters(totalOutcomes)} <span style="font-size: 13px; font-weight: 900;">جم</span></div>
                </div>
                <div class="card card-net">
                  <div class="card-label">الفائض والصافي المتبقي من الموازنة بالخزينة (=)</div>
                  <div class="card-value" style="color: ${balanceColor}; font-family: 'Zain', sans-serif;">${formatEgpFromPiasters(netBalance)} <span style="font-size: 13px; font-weight: 900;">جم</span></div>
                </div>
              </div>

              <!-- Ledger Table Section -->
              <div class="section-title">
                <span>ثالثاً: كشف حركة الحسابات التفصيلي مسرداً بمشروعات المواسم</span>
                <span class="section-title-tag">المشروعات والمواسم</span>
              </div>
              
              ${tablesHtml}
              
            </div>

            <!-- Signature/Footer row guaranteed to fit on page -->
            <div class="signatures-row">
              <div class="signatures-col">
                <div style="margin-bottom: 2px;">أمين الصندوق المعني:</div>
                <div style="font-size: 12.5px; color: #1e293b;">الاسم والتوقيع: ............................</div>
              </div>
              <div class="signatures-col">
                <div style="margin-bottom: 2px;">المدير التنفيذي للبرنامج:</div>
                <div style="font-size: 12.5px; color: #1e293b;">الاعتماد والختم الرسمي: ........................</div>
              </div>
              <div class="signatures-col">
                <div style="margin-bottom: 2px;">رئيس مجلس الإدارة المعتمد:</div>
                <div style="font-size: 12.5px; color: #1e293b;">الإقرار والموافقة: ............................</div>
              </div>
            </div>
          </div>
          
          <script>
            window.onload = function() {
              setTimeout(function() {
                window.print();
                window.close();
              }, 500);
            };
          </script>
        </body>
      </html>
    `;

    printWindow.document.write(html);
    printWindow.document.close();
  };


  const isDataEntry = user?.role === 'DataEntry';

  return (
    <div className="space-y-6 text-right pb-10" id="comprehensive-seasons-budget">
      {/* Title Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b border-slate-150 dark:border-slate-800 pb-5">
        <div>
          <span className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold ${p.primaryBg} ${p.primary} mb-2`}>
            <Calculator className="w-3.5 h-3.5" />
            المواسم والمشاريع المستقلة
          </span>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight">
            الميزانية الشاملة للمواسم والمشاريع المستقلة
          </h1>
          <p className="text-xs font-bold text-slate-500 mt-0.5">
            البنية المالية والتقارير الموحدة لمواسم عيد الأضحى، رمضان وعيد الفطر، الشتاء، والتعليم
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Year filtering */}
          <div className="flex items-center gap-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 px-3 py-1.5 rounded-xl">
            <span className="text-[10px] sm:text-xs font-bold text-slate-400">السنة المالية:</span>
            <select
              value={selectedYearFilter}
              onChange={(e) => {
                setSelectedYearFilter(Number(e.target.value));
                setCurrentPage(1);
              }}
              className="text-xs sm:text-sm font-black bg-transparent outline-none text-slate-800 dark:text-white cursor-pointer pr-1"
            >
              {seasonalAnalysis.years.map(y => (
                <option key={y} value={y} className="text-slate-800 dark:text-white">سنة {y}</option>
              ))}
            </select>
          </div>

          <button 
            onClick={handlePrint}
            className="flex items-center gap-1.5 px-3 py-2 text-xs font-bold bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-800 hover:bg-slate-50 rounded-xl transition shadow-sm"
          >
            <Printer className="w-4 h-4" />
            <span className="hidden sm:inline">طباعة الكشف</span>
          </button>

          <button 
            onClick={() => setShowCombinedReportModal(true)}
            className="flex items-center gap-1.5 px-3 py-2 text-xs font-black bg-slate-900 hover:bg-slate-800 text-white rounded-xl transition shadow-sm"
          >
            <FileText className="w-4 h-4" />
            <span>التقرير الموحد المدمج</span>
          </button>

          {!isDataEntry && (
            <button
              onClick={handleOpenAddModal}
              className={`flex items-center gap-1.5 px-4 py-2 text-xs font-black rounded-xl transition ${p.activeBtn}`}
            >
              <Plus className="w-4 h-4" />
              <span>إضافة معاملة</span>
            </button>
          )}
        </div>
      </div>

      {/* Stats Cards Dashboard */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Total Income */}
        <div className="bg-white dark:bg-slate-900 border border-slate-150 dark:border-slate-800 p-5 rounded-2xl shadow-sm relative overflow-hidden">
          <div className="absolute top-0 right-0 w-16 h-16 bg-emerald-500/5 rounded-bl-full blur-xl pointer-events-none" />
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-black text-slate-400">إجمالي تبرعات المواسم</span>
            <div className="w-8 h-8 rounded-lg bg-emerald-100 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 flex items-center justify-center font-bold">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>
          <div>
            <span className="text-2xl font-black text-slate-800 dark:text-white">
              {formatEgpFromPiasters(seasonalAnalysis.overall.income || 0)}
            </span>
            <span className="text-[11px] font-black mr-1 text-slate-400">جم</span>
          </div>
          <div className="mt-2 text-[10px] text-slate-500 font-bold">
            سنة {selectedYearFilter} (الإيرادات الإجمالية المحصلة)
          </div>
        </div>

        {/* Total Expenses */}
        <div className="bg-white dark:bg-slate-900 border border-slate-150 dark:border-slate-800 p-5 rounded-2xl shadow-sm relative overflow-hidden">
          <div className="absolute top-0 right-0 w-16 h-16 bg-amber-500/5 rounded-bl-full blur-xl pointer-events-none" />
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-black text-slate-400">تحضيرات ومصروفات تشغيلية</span>
            <div className="w-8 h-8 rounded-lg bg-amber-100 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400 flex items-center justify-center font-bold">
              <TrendingDown className="w-4 h-4" />
            </div>
          </div>
          <div>
            <span className="text-2xl font-black text-slate-800 dark:text-white">
              {formatEgpFromPiasters(seasonalAnalysis.overall.expenses || 0)}
            </span>
            <span className="text-[11px] font-black mr-1 text-slate-400">جم</span>
          </div>
          <div className="mt-2 text-[10px] text-slate-500 font-bold">
            مشتريات، لوجستيات وتكاليف تجهيز الخدمات
          </div>
        </div>

        {/* Total Distributed */}
        <div className="bg-white dark:bg-slate-900 border border-slate-150 dark:border-slate-800 p-5 rounded-2xl shadow-sm relative overflow-hidden">
          <div className="absolute top-0 right-0 w-16 h-16 bg-blue-500/5 rounded-bl-full blur-xl pointer-events-none" />
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-black text-slate-400">مساعدات نقدية وعينية مباشرة</span>
            <div className="w-8 h-8 rounded-lg bg-blue-100 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 flex items-center justify-center font-bold">
              <Coins className="w-4 h-4" />
            </div>
          </div>
          <div>
            <span className="text-2xl font-black text-slate-800 dark:text-white">
              {formatEgpFromPiasters(seasonalAnalysis.overall.payments || 0)}
            </span>
            <span className="text-[11px] font-black mr-1 text-slate-400">جم</span>
          </div>
          <div className="mt-2 text-[10px] text-slate-500 font-bold">
            مساعدات مباشرة تم تسليمها للمستحقين
          </div>
        </div>

        {/* Available Balance */}
        <div className="bg-white dark:bg-slate-900 border border-slate-150 dark:border-slate-800 p-5 rounded-2xl shadow-sm relative overflow-hidden">
          <div className={`absolute top-0 right-0 w-16 h-16 ${seasonalAnalysis.overall.balance >= 0 ? "bg-emerald-500/5" : "bg-red-500/5"} rounded-bl-full blur-xl pointer-events-none`} />
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-black text-slate-400">صافي رصيد المواسم المتبقي</span>
            <div className={`w-8 h-8 rounded-lg ${seasonalAnalysis.overall.balance >= 0 ? "bg-emerald-100 dark:bg-emerald-950/40 text-emerald-600" : "bg-red-100 dark:bg-red-950/40 text-red-500"} flex items-center justify-center font-bold`}>
              <Wallet className="w-4 h-4" />
            </div>
          </div>
          <div>
            <span className={`text-2xl font-black ${seasonalAnalysis.overall.balance >= 0 ? "text-emerald-600 dark:text-emerald-450" : "text-red-500"}`}>
              {formatEgpFromPiasters(seasonalAnalysis.overall.balance || 0)}
            </span>
            <span className="text-[11px] font-black mr-1 text-slate-400">جم</span>
          </div>
          <div className="mt-2 text-[10px] text-slate-500 font-bold">
            {seasonalAnalysis.overall.balance >= 0 ? "فائض مالي متاح للبرامج القادمة" : "عجز مالي يتطلب تغطيته تبرعات إضافية"}
          </div>
        </div>
      </div>

      {/* Graphical Analytics section */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Comparative Bar Chart */}
        <div className="lg:col-span-8 bg-white dark:bg-slate-900 border border-slate-150 dark:border-slate-800 p-5 rounded-3xl shadow-sm">
          <div className="flex items-center gap-1.5 mb-4 border-b border-slate-50 dark:border-slate-800/80 pb-3">
            <BarChart3 className="w-4 h-4 text-slate-500" />
            <h3 className="text-sm font-black text-slate-800 dark:text-white">تحليل مقارنة الإيرادات والنفقات لكل مشروع</h3>
          </div>
          <div className="h-64 sm:h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={chartBarData}
                margin={{ top: 20, right: 10, left: 10, bottom: 5 }}
              >
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                <XAxis dataKey="name" stroke="#64748B" fontSize={11} tickLine={false} />
                <YAxis stroke="#64748B" fontSize={10} tickLine={false} />
                <Tooltip 
                  contentStyle={{ backgroundColor: '#fff', borderRadius: '12px', border: '1px solid #e2e8f0', direction: 'rtl', textAlign: 'right' }} 
                  itemStyle={{ fontSize: '11px' }}
                />
                <Legend iconType="circle" wrapperStyle={{ fontSize: '11px', paddingTop: '10px' }} />
                <Bar dataKey="الإيرادات (تبرعات)" fill="#10b981" radius={[4, 4, 0, 0]} barSize={24} />
                <Bar dataKey="المصروفات والمساعدات" fill="#f59e0b" radius={[4, 4, 0, 0]} barSize={24} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Expenses Distribution */}
        <div className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-150 dark:border-slate-800 p-5 rounded-3xl shadow-sm">
          <div className="flex items-center gap-1.5 mb-4 border-b border-slate-50 dark:border-slate-800/80 pb-3">
            <LucidePieChart className="w-4 h-4 text-slate-500" />
            <h3 className="text-sm font-black text-slate-800 dark:text-white font-sans">توزيع الإنفاق بين المشاريع الموسمية</h3>
          </div>
          {chartPieData.length > 0 ? (
            <div className="flex flex-col items-center">
              <div className="h-52 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={chartPieData}
                      cx="55%"
                      cy="50%"
                      innerRadius={50}
                      outerRadius={80}
                      paddingAngle={4}
                      dataKey="value"
                    >
                      {chartPieData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip 
                      contentStyle={{ backgroundColor: '#fff', borderRadius: '12px', border: '1px solid #e2e8f0', direction: 'rtl', textAlign: 'right' }} 
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="w-full space-y-1 mt-2 text-[11px] font-sans">
                {chartPieData.map((item, index) => {
                  const percent = Math.round((item.value / (seasonalAnalysis.overall.spent || 1)) * 1050); // wait, it was item.value / overall.spent percentage
                  const realPercent = Math.round((item.value / (seasonalAnalysis.overall.spent || 1)) * 100);
                  return (
                    <div key={item.name} className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: COLORS[index % COLORS.length] }} />
                        <span className="text-slate-600 dark:text-slate-350">{item.name}</span>
                      </div>
                      <span className="font-extrabold text-slate-800 dark:text-slate-100">{realPercent}% ({formatEgp(item.value)} جم)</span>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="h-52 flex flex-col items-center justify-center text-slate-400">
              <Calculator className="w-12 h-12 stroke-1 mb-2 text-slate-350" />
              <p className="text-xs">لا تتوفر أي بيانات إنفاق مسجلة لقسم المواسم بالسنة المالية {selectedYearFilter}.</p>
            </div>
          )}
        </div>
      </div>

      {/* Grid of Season Projects Details */}
      <div>
        <h3 className="text-sm font-black text-slate-800 dark:text-white mb-4 flex items-center gap-1.5">
          <Tag className={`w-4 text-emerald-600`} />
          الميزانية التفصيلية والموازنة الشاملة لمواسم ومشاريع الخير الأربعة
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* 1. Eid Al Adha */}
          <div className="bg-white dark:bg-slate-900 border border-slate-150 dark:border-slate-800 p-5 rounded-2xl shadow-sm space-y-4">
            <div className="flex items-center justify-between border-b pb-3 border-slate-50 dark:border-slate-800/80">
              <div className="flex items-center gap-2">
                <div className="p-2 bg-emerald-50 dark:bg-emerald-950/30 rounded-xl text-emerald-600 dark:text-emerald-400">
                  <Target className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="text-xs font-black text-slate-800 dark:text-white">موسم عيد الأضحى</h4>
                  <p className="text-[10px] text-slate-400 font-bold">بند ميزانية الأضاحي</p>
                </div>
              </div>
            </div>
            
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <span className="text-[10px] text-slate-400 block font-bold">الإيرادات:</span>
                <span className="font-black text-slate-800 dark:text-white">{formatEgpFromPiasters(seasonalAnalysis.seasons.adha.income)} جم</span>
              </div>
              <div>
                <span className="text-[10px] text-slate-400 block font-bold">المنصرف الفعلي:</span>
                <span className="font-black text-slate-800 dark:text-white">{formatEgpFromPiasters(seasonalAnalysis.seasons.adha.spent)} جم</span>
              </div>
              <div>
                <span className="text-[10px] text-slate-400 block font-bold">الرصيد المتاح:</span>
                <span className={`font-black ${seasonalAnalysis.seasons.adha.balance >= 0 ? "text-emerald-600 dark:text-emerald-450" : "text-red-500"}`}>
                  {formatEgpFromPiasters(seasonalAnalysis.seasons.adha.balance)} جم
                </span>
              </div>
              <div>
                <span className="text-[10px] text-slate-400 block font-bold">المستفيدين:</span>
                <span className="font-black text-slate-800 dark:text-white">{seasonalAnalysis.seasons.adha.beneficiaryCount} مستفيد</span>
              </div>
            </div>

            <div className="pt-2 border-t border-slate-50 dark:border-slate-800/80">
              <div className="w-full bg-slate-100 dark:bg-slate-800 h-1.5 rounded-full overflow-hidden">
                <div 
                  className="bg-emerald-500 h-full rounded-full" 
                  style={{ width: `${Math.min((seasonalAnalysis.seasons.adha.spent / (seasonalAnalysis.seasons.adha.income || 1)) * 100, 100)}%` }}
                />
              </div>
              <div className="flex justify-between items-center text-[10px] text-slate-400 mt-1.5 font-bold">
                <span>نسبة استهلاك الميزانية:</span>
                <span className="text-slate-700 dark:text-slate-300">
                  {Math.round((seasonalAnalysis.seasons.adha.spent / (seasonalAnalysis.seasons.adha.income || 1)) * 100)}%
                </span>
              </div>
            </div>
          </div>

          {/* 2. Ramadan & Eid Al Fitr */}
          <div className="bg-white dark:bg-slate-900 border border-slate-150 dark:border-slate-800 p-5 rounded-2xl shadow-sm space-y-4">
            <div className="flex items-center justify-between border-b pb-3 border-slate-50 dark:border-slate-800/80">
              <div className="flex items-center gap-2">
                <div className="p-2 bg-blue-50 dark:bg-blue-950/30 rounded-xl text-blue-600 dark:text-blue-400">
                  <Moon className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="text-xs font-black text-slate-800 dark:text-white">رمضان وعيد الفطر</h4>
                  <p className="text-[10px] text-slate-400 font-bold">بند ميزانية معونات الصيام</p>
                </div>
              </div>
            </div>
            
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <span className="text-[10px] text-slate-400 block font-bold">الإيرادات:</span>
                <span className="font-black text-slate-800 dark:text-white">{formatEgpFromPiasters(seasonalAnalysis.seasons.ramadan.income)} جم</span>
              </div>
              <div>
                <span className="text-[10px] text-slate-400 block font-bold">المنصرف الفعلي:</span>
                <span className="font-black text-slate-800 dark:text-white">{formatEgpFromPiasters(seasonalAnalysis.seasons.ramadan.spent)} جم</span>
              </div>
              <div>
                <span className="text-[10px] text-slate-400 block font-bold">الرصيد المتاح:</span>
                <span className={`font-black ${seasonalAnalysis.seasons.ramadan.balance >= 0 ? "text-emerald-600 dark:text-emerald-450" : "text-red-500"}`}>
                  {formatEgpFromPiasters(seasonalAnalysis.seasons.ramadan.balance)} جم
                </span>
              </div>
              <div>
                <span className="text-[10px] text-slate-400 block font-bold">المستفيدين:</span>
                <span className="font-black text-slate-800 dark:text-white">{seasonalAnalysis.seasons.ramadan.beneficiaryCount} مستفيد</span>
              </div>
            </div>

            <div className="pt-2 border-t border-slate-50 dark:border-slate-800/80">
              <div className="w-full bg-slate-100 dark:bg-slate-800 h-1.5 rounded-full overflow-hidden">
                <div 
                  className="bg-blue-500 h-full rounded-full" 
                  style={{ width: `${Math.min((seasonalAnalysis.seasons.ramadan.spent / (seasonalAnalysis.seasons.ramadan.income || 1)) * 100, 100)}%` }}
                />
              </div>
              <div className="flex justify-between items-center text-[10px] text-slate-400 mt-1.5 font-bold">
                <span>نسبة استهلاك الميزانية:</span>
                <span className="text-slate-700 dark:text-slate-300">
                  {Math.round((seasonalAnalysis.seasons.ramadan.spent / (seasonalAnalysis.seasons.ramadan.income || 1)) * 100)}%
                </span>
              </div>
            </div>
          </div>

          {/* 3. Winter Season */}
          <div className="bg-white dark:bg-slate-900 border border-slate-150 dark:border-slate-800 p-5 rounded-2xl shadow-sm space-y-4">
            <div className="flex items-center justify-between border-b pb-3 border-slate-50 dark:border-slate-800/80">
              <div className="flex items-center gap-2">
                <div className="p-2 bg-amber-50 dark:bg-amber-950/30 rounded-xl text-amber-600 dark:text-amber-400">
                  <Snowflake className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="text-xs font-black text-slate-800 dark:text-white">موسم الشتاء والبرودة</h4>
                  <p className="text-[10px] text-slate-400 font-bold">بند البطاطين والدفء</p>
                </div>
              </div>
            </div>
            
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <span className="text-[10px] text-slate-400 block font-bold">الإيرادات:</span>
                <span className="font-black text-slate-800 dark:text-white">{formatEgpFromPiasters(seasonalAnalysis.seasons.winter.income)} جم</span>
              </div>
              <div>
                <span className="text-[10px] text-slate-400 block font-bold">المنصرف الفعلي:</span>
                <span className="font-black text-slate-800 dark:text-white">{formatEgpFromPiasters(seasonalAnalysis.seasons.winter.spent)} جم</span>
              </div>
              <div>
                <span className="text-[10px] text-slate-400 block font-bold">الرصيد المتاح:</span>
                <span className={`font-black ${seasonalAnalysis.seasons.winter.balance >= 0 ? "text-emerald-600 dark:text-emerald-450" : "text-red-500"}`}>
                  {formatEgpFromPiasters(seasonalAnalysis.seasons.winter.balance)} جم
                </span>
              </div>
              <div>
                <span className="text-[10px] text-slate-400 block font-bold">المستفيدين:</span>
                <span className="font-black text-slate-800 dark:text-white">{seasonalAnalysis.seasons.winter.beneficiaryCount} مستفيد</span>
              </div>
            </div>

            <div className="pt-2 border-t border-slate-50 dark:border-slate-800/80">
              <div className="w-full bg-slate-100 dark:bg-slate-800 h-1.5 rounded-full overflow-hidden">
                <div 
                  className="bg-amber-500 h-full rounded-full" 
                  style={{ width: `${Math.min((seasonalAnalysis.seasons.winter.spent / (seasonalAnalysis.seasons.winter.income || 1)) * 100, 100)}%` }}
                />
              </div>
              <div className="flex justify-between items-center text-[10px] text-slate-400 mt-1.5 font-bold">
                <span>نسبة استهلاك الميزانية:</span>
                <span className="text-slate-700 dark:text-slate-300">
                  {Math.round((seasonalAnalysis.seasons.winter.spent / (seasonalAnalysis.seasons.winter.income || 1)) * 100)}%
                </span>
              </div>
            </div>
          </div>

          {/* 4. Educational Takaful */}
          <div className="bg-white dark:bg-slate-900 border border-slate-150 dark:border-slate-800 p-5 rounded-2xl shadow-sm space-y-4">
            <div className="flex items-center justify-between border-b pb-3 border-slate-50 dark:border-slate-800/80">
              <div className="flex items-center gap-2">
                <div className="p-2 bg-pink-50 dark:bg-pink-950/30 rounded-xl text-pink-605 dark:text-pink-400">
                  <GraduationCap className="w-5 h-5 text-pink-500" />
                </div>
                <div>
                  <h4 className="text-xs font-black text-slate-800 dark:text-white">التكافل التعليمي</h4>
                  <p className="text-[10px] text-slate-400 font-bold">مصروفات المدارس وتجهيز الطلاب</p>
                </div>
              </div>
            </div>
            
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <span className="text-[10px] text-slate-400 block font-bold">الإيرادات:</span>
                <span className="font-black text-slate-800 dark:text-white">{formatEgpFromPiasters(seasonalAnalysis.seasons.education.income)} جم</span>
              </div>
              <div>
                <span className="text-[10px] text-slate-400 block font-bold">المنصرف الفعلي:</span>
                <span className="font-black text-slate-800 dark:text-white">{formatEgpFromPiasters(seasonalAnalysis.seasons.education.spent)} جم</span>
              </div>
              <div>
                <span className="text-[10px] text-slate-400 block font-bold">الرصيد المتاح:</span>
                <span className={`font-black ${seasonalAnalysis.seasons.education.balance >= 0 ? "text-emerald-600 dark:text-emerald-450" : "text-red-500"}`}>
                  {formatEgpFromPiasters(seasonalAnalysis.seasons.education.balance)} جم
                </span>
              </div>
              <div>
                <span className="text-[10px] text-slate-400 block font-bold">المستفيدين:</span>
                <span className="font-black text-slate-800 dark:text-white">{seasonalAnalysis.seasons.education.beneficiaryCount} مستفيد</span>
              </div>
            </div>

            <div className="pt-2 border-t border-slate-50 dark:border-slate-800/80">
              <div className="w-full bg-slate-100 dark:bg-slate-800 h-1.5 rounded-full overflow-hidden">
                <div 
                  className="bg-pink-500 h-full rounded-full" 
                  style={{ width: `${Math.min((seasonalAnalysis.seasons.education.spent / (seasonalAnalysis.seasons.education.income || 1)) * 100, 100)}%` }}
                />
              </div>
              <div className="flex justify-between items-center text-[10px] text-slate-400 mt-1.5 font-bold">
                <span>نسبة استهلاك الميزانية:</span>
                <span className="text-slate-700 dark:text-slate-300">
                  {Math.round((seasonalAnalysis.seasons.education.spent / (seasonalAnalysis.seasons.education.income || 1)) * 100)}%
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Main Consolidated Transaction Database Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-150 dark:border-slate-800 rounded-[2rem] p-6 shadow-sm">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-5 mb-5">
          <div className="flex items-center gap-2">
            <div className={`p-2 rounded-xl ${p.primaryBg} ${p.primary}`}>
              <FileText className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-black text-slate-800 dark:text-white">كشف حركة الحسابات التراكمي الموحّد</h3>
              <p className="text-xs text-slate-450 font-bold">جميع القيود المالية المسجلة للمواسم الأربعة للفترة والسنة المحددة</p>
            </div>
          </div>

          {/* Filters controls */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Season switcher */}
            <div className="flex items-center gap-1 bg-slate-50 dark:bg-slate-800/50 p-1.5 rounded-xl border border-slate-150 dark:border-slate-850">
              <span className="text-[10px] text-slate-400 font-bold px-1.5">المهرجان/المشروع:</span>
              <select
                value={selectedSeasonFilter}
                onChange={(e) => {
                  setSelectedSeasonFilter(e.target.value);
                  setCurrentPage(1);
                }}
                className="text-xs font-black bg-transparent outline-none text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                <option value="all">كل البرامج والمشاريع</option>
                <option value="adha">موسم عيد الأضحى</option>
                <option value="ramadan">رمضان وعيد الفطر</option>
                <option value="winter">الشتاء والبرودة</option>
                <option value="education">التكافل التعليمي</option>
              </select>
            </div>

            {/* Category selection */}
            <div className="flex items-center gap-1 bg-slate-50 dark:bg-slate-800/50 p-1.5 rounded-xl border border-slate-150 dark:border-slate-850">
              <span className="text-[10px] text-slate-400 font-bold px-1.5">نوع القيد:</span>
              <select
                value={selectedCategoryFilter}
                onChange={(e) => {
                  setSelectedCategoryFilter(e.target.value);
                  setCurrentPage(1);
                }}
                className="text-xs font-black bg-transparent outline-none text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                <option value="all">كل الفئات</option>
                <option value="Collection">إيرادات وتبرعات</option>
                <option value="Expense">مصروفات تشغيلية</option>
                <option value="Payment">تسليم مساعدات مباشرة</option>
              </select>
            </div>

            {/* Keyword Search */}
            <div className="relative w-full max-w-xs">
              <input
                type="text"
                placeholder="ابحث بالقيمة، النوع، الفاعل..."
                value={searchText}
                onChange={(e) => {
                  setSearchText(e.target.value);
                  setCurrentPage(1);
                }}
                className="w-full text-xs font-bold pl-3 pr-8 py-2 border border-slate-200 dark:border-slate-800 rounded-xl bg-slate-50 dark:bg-slate-850 dark:text-slate-100 outline-none focus:border-slate-350 dark:focus:border-slate-700"
              />
              <Search className="absolute right-2.5 top-2.5 w-4 h-4 text-slate-400" />
            </div>
          </div>
        </div>

        {/* Datatable */}
        <div className="overflow-x-auto rounded-3xl border border-slate-150 dark:border-slate-850">
          <table className="w-full text-right text-xs">
            <thead>
              <tr className={`${p.tableHeader} border-b text-[11px] font-black`}>
                <th className="p-4 rounded-tr-3xl text-right">المشروع الموسمي</th>
                <th className="p-3">تاريخ القيد</th>
                <th className="p-3">نوع الحركة ومصنف الحساب</th>
                <th className="p-3">البيان والتفاصيل</th>
                <th className="p-3 text-center">المبلغ المالي</th>
                <th className="p-3">مسؤول التسجيل</th>
                {!isDataEntry && <th className="p-3 text-center rounded-tl-3xl">الإجراءات</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-850 font-medium">
              {paginatedEntries.length > 0 ? (
                paginatedEntries.map((entry) => {
                  return (
                    <tr key={entry.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-850/40 transition-colors">
                      <td className="p-4 text-right">
                        <div className="flex items-center gap-2">
                          <span className={`w-2 h-2 rounded-full ${
                            entry.seasonKey === 'general' ? "bg-purple-500" :
                            entry.seasonKey === 'adha' ? "bg-emerald-500" :
                            entry.seasonKey === 'ramadan' ? "bg-blue-500" :
                            entry.seasonKey === 'winter' ? "bg-amber-500" : 
                            "bg-pink-500"
                          }`} />
                          <span className="font-black text-slate-800 dark:text-slate-100">{entry.seasonName}</span>
                        </div>
                      </td>
                      <td className="p-3 font-mono text-slate-500 dark:text-slate-400">{entry.date}</td>
                      <td className="p-3">
                        <div className="flex flex-col gap-0.5">
                          <span className={`inline-flex items-center self-start px-2 py-0.5 rounded-full text-[9px] font-black ${
                            entry.category === 'Collection' ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300" :
                            entry.category === 'Expense' ? "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300" :
                            "bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300"
                          }`}>
                            {entry.category === 'Collection' ? 'إيراد / تبرع' : 
                             entry.category === 'Expense' ? 'مصروف تشغيلي' : 
                             'مساعدة للمستفيد'}
                          </span>
                          <span className="text-slate-800 dark:text-slate-200 text-xs font-black mt-1">{entry.type}</span>
                        </div>
                      </td>
                      <td className="p-3 max-w-xs text-xs text-slate-600 dark:text-slate-350 truncate" title={entry.description}>
                        {entry.description || <span className="text-slate-350 italic text-[10px]">بدون بيان</span>}
                      </td>
                      <td className="p-3 font-black text-center text-sm">
                        <span className={
                          entry.category === 'Collection' ? 'text-emerald-600 dark:text-emerald-450' : 
                          entry.category === 'Expense' ? 'text-amber-600 dark:text-amber-450' : 
                          'text-blue-600 dark:text-blue-450'
                        }>
                          {entry.category === 'Collection' ? '+' : '-'}
                          {formatEgpFromPiasters(readAmountPiasters(entry))} جم
                        </span>
                      </td>
                      <td className="p-3 text-slate-500 dark:text-slate-400 font-bold">{entry.uploadedByName}</td>
                      {!isDataEntry && (
                        <td className="p-3 text-center">
                          <div className="flex items-center justify-center gap-1">
                            <button
                              onClick={() => handleOpenEditModal(entry)}
                              className="p-1 px-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 rounded text-blue-600 dark:text-blue-400 transition"
                              title="تعديل القيد المالي"
                            >
                              <Edit className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => setDeletingEntry(entry)}
                              className="p-1 px-1.5 hover:bg-red-50 dark:hover:bg-red-950/20 rounded text-red-650 dark:text-red-400 transition"
                              title="حذف القيد المالي"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={7} className="p-10 text-center text-slate-400 dark:text-slate-500">
                    <Calculator className="w-12 h-12 stroke-1 mx-auto mb-2 opacity-50" />
                    <p className="text-xs">لم نجد أي قيود مالية تفي بضوابط الفرز المحددة للسنة المالية {selectedYearFilter}.</p>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination controls */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-slate-100 dark:border-slate-800 pt-4 mt-4 text-xs font-bold text-slate-500">
            <span>عرض {filteredEntries.length} من أصل {combinedEntries.length} معاملة قيود المواسم</span>
            <div className="flex items-center gap-2">
              <button
                disabled={currentPage === 1}
                onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                className="p-1.5 border rounded-lg bg-slate-50 dark:bg-slate-850 hover:bg-slate-100 disabled:opacity-40 transition-all font-bold"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
              <span>صفحة {currentPage} من {totalPages}</span>
              <button
                disabled={currentPage === totalPages}
                onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                className="p-1.5 border rounded-lg bg-slate-50 dark:bg-slate-850 hover:bg-slate-100 disabled:opacity-40 transition-all font-bold"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Add / Edit Transaction Modal */}
      <AnimatePresence>
        {showAddModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-xs text-right">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 w-full max-w-lg rounded-[2rem] shadow-xl overflow-hidden"
            >
              <div className={`p-5 text-white bg-gradient-to-r ${p.gradient} flex items-center justify-between`}>
                <h3 className="text-sm sm:text-base font-black">
                  {editingEntry ? 'تعديل المعاملة المالية لمشروع موسمي' : 'إدراج معاملة مالية للمشاريع والمواسم'}
                </h3>
                <button
                  type="button"
                  onClick={() => { setShowAddModal(false); setEditingEntry(null); }}
                  className="text-white bg-white/10 hover:bg-white/20 p-1.5 rounded-lg text-xs"
                >
                  إغلاق✖
                </button>
              </div>

              <form onSubmit={handleSubmit} className="p-6 space-y-4 text-xs sm:text-sm font-medium">
                <div className="grid grid-cols-2 gap-4">
                  {/* Season Select */}
                  <div className="space-y-1">
                    <label className="text-slate-500 font-bold block">المشروع المستهدف / الموسم:</label>
                    <select
                      name="season"
                      value={formData.season}
                      onChange={handleFormChange}
                      className="w-full p-2.5 bg-slate-50 dark:bg-slate-850 border border-slate-200 dark:border-slate-800 rounded-xl outline-none"
                    >
                      <option value="adha">موسم عيد الأضحى</option>
                      <option value="ramadan">رمضان وعيد الفطر</option>
                      <option value="winter">موسم الشتاء</option>
                      <option value="education">التكافل التعليمي</option>
                    </select>
                  </div>

                  {/* Category Select */}
                  <div className="space-y-1">
                    <label className="text-slate-500 font-bold block">نوع المعاملة المالية (المصنف):</label>
                    <select
                      name="category"
                      value={formData.category}
                      onChange={handleFormChange}
                      className="w-full p-2.5 bg-slate-50 dark:bg-slate-850 border border-slate-200 dark:border-slate-800 rounded-xl outline-none"
                    >
                      <option value="Collection">إيراد / تبرع مالي محصل (+)</option>
                      <option value="Expense">مصروف تشغيلي / تنظيمي (-)</option>
                      <option value="Payment">تسليم مساعدات عينية أو مالية للمستفيد (-)</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  {/* Amount */}
                  <div className="space-y-1">
                    <label className="text-slate-500 font-bold block">المبلغ المالي (جم):</label>
                    <input
                      type="number"
                      name="amount"
                      required
                      min="0.01"
                      step={MONEY_INPUT_STEP}
                      placeholder="أدخل قيمة القيمة المالية هنا"
                      value={formData.amount}
                      onChange={handleFormChange}
                      className="w-full p-2.5 bg-slate-50 dark:bg-slate-850 border border-slate-200 dark:border-slate-800 rounded-xl outline-none font-mono text-left"
                    />
                  </div>

                  {/* Date Input */}
                  <div className="space-y-1">
                    <label className="text-slate-500 font-bold block">تاريخ العملية:</label>
                    <input
                      type="date"
                      name="date"
                      required
                      value={formData.date}
                      onChange={handleFormChange}
                      className="w-full p-2 px-2.5 bg-slate-50 dark:bg-slate-850 border border-slate-200 dark:border-slate-800 rounded-xl outline-none font-mono"
                    />
                  </div>
                </div>

                {/* Sub-type tag */}
                <div className="space-y-1">
                  <label className="text-slate-500 font-bold block">نوع القيد الفرعي (العنوان، مثلاً: "لحوم أضاحي"، "كرتونة رمضان"):</label>
                  <input
                    type="text"
                    name="type"
                    required
                    placeholder="اكتب تسمية توضيحية لنوع القيد"
                    value={formData.type}
                    onChange={handleFormChange}
                    className="w-full p-2.5 bg-slate-50 dark:bg-slate-850 border border-slate-200 dark:border-slate-800 rounded-xl outline-none"
                  />
                </div>

                {/* Description */}
                <div className="space-y-1">
                  <label className="text-slate-500 font-bold block">البيان والشرح التفصيلي:</label>
                  <textarea
                    name="description"
                    rows={3}
                    placeholder="اكتب بياناً تفصيلياً أو ملحوظات حول هذا القيد المالي إن وجد..."
                    value={formData.description}
                    onChange={handleFormChange}
                    className="w-full p-2.5 bg-slate-50 dark:bg-slate-850 border border-slate-200 dark:border-slate-800 rounded-xl outline-none text-xs"
                  />
                </div>

                {/* Actions */}
                <div className="pt-4 flex items-center justify-end gap-2 border-t border-slate-100 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => { setShowAddModal(false); setEditingEntry(null); }}
                    className="px-4 py-2 text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-350 rounded-xl hover:bg-slate-200 transition"
                  >
                    إلغاء
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className={`px-5 py-2 text-xs font-black rounded-xl transition flex items-center gap-1 ${p.activeBtn} disabled:opacity-50`}
                  >
                    {isSubmitting ? (
                      <>
                        <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                        <span>جاري الحفظ...</span>
                      </>
                    ) : (
                      <span>حفظ البيانات</span>
                    )}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Delete Confirmation Dialog */}
      <AnimatePresence>
        {deletingEntry && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 text-right">
            <motion.div
              initial={{ scale: 0.95 }}
              animate={{ scale: 1 }}
              exit={{ scale: 0.95 }}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 w-full max-w-sm rounded-3xl p-6 shadow-xl"
            >
              <h3 className="text-sm sm:text-base font-black text-rose-650 flex items-center gap-1.5 mb-2">
                <Trash2 className="w-5 h-5 text-red-500" />
                تأكيد حذف القيد المالي للمواسم
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed font-bold mb-5">
                هل أنت متأكد من رغبتك في حذف القيد المالي بقيمة 
                <span className="text-red-500 font-extrabold px-1">{formatEgpFromPiasters(readAmountPiasters(deletingEntry))}جم</span>
                التابع لـ `{deletingEntry.seasonName}`؟ هذه العملية نهائية وتلغي تأثير القيد من محاسبة المشروع فوراً.
              </p>

              <div className="flex items-center justify-end gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => setDeletingEntry(null)}
                  className="px-3 py-2 font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 rounded-xl hover:bg-slate-200"
                >
                  التراجع
                </button>
                <button
                  type="button"
                  onClick={handleDeleteConfirm}
                  className="px-4 py-2 font-black bg-rose-600 hover:bg-rose-700 text-white rounded-xl shadow-sm transition"
                >
                  نعم، احذف القيد
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
      {/* Combined Report Modal */}
      {showCombinedReportModal && (
        <CombinedReportModal
          theme={theme}
          onClose={() => setShowCombinedReportModal(false)}
          generalBudgetEntries={generalBudgetEntries}
          adhaBudgetEntries={adhaBudgetEntries}
          ramadanBudgetEntries={ramadanBudgetEntries}
          winterBudgetEntries={winterBudgetEntries}
          educationBudgetEntries={educationBudgetEntries}
          requests={requests}
          beneficiaries={generalBeneficiaries}
        />
      )}
    </div>
  );
}
