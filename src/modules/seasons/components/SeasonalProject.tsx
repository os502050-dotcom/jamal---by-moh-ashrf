import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { toast } from 'sonner';
import {
  AlertCircle,
  ArrowUpDown,
  CheckCircle2,
  CheckSquare,
  Clock,
  Dna,
  Edit2,
  Hash,
  Leaf,
  Loader2,
  MapPin,
  Plus,
  PlusCircle,
  Printer,
  Search,
  SearchX,
  Trash2,
  Upload,
  UserCheck,
  Wallet,
  Users
} from 'lucide-react';

import {
  collection as firestoreCollection,
  db,
  deleteDoc,
  doc as firestoreDoc,
  handleFirestoreError,
  logActivity,
  OperationType,
  updateDoc,
  writeBatch
} from '../../../firebase';
import { useOrganization } from '../../../components/dashboard/OrganizationContext';
import { MawaseemGeographicManager } from '../../../components/campaigns/MawaseemGeographicManager';
import { cn } from '../../../lib/utils';
import { formatEgpFromPiasters, readAmountPiasters } from '../../../lib/finance/money';
import { PERMISSIONS, User } from '../../../types';
import { RoleManager } from '../../../services/governance/RoleManager';
import {
  AddAdhaBeneficiaryModal,
  AddAdhaBudgetModal,
  AdhaFinancialReportModal,
  EditAdhaBeneficiaryModal,
  EditAdhaBudgetModal,
  MoveProjectModal,
  PromptModal,
  SEASONAL_PROJECT_NAMES
} from './SeasonModals';
import { AdhaBudgetSection } from './AdhaBudgetSection';

type ConfirmModalProps = {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  isDanger?: boolean;
};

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

const canEditSeasonBeneficiaries = (user: User) => RoleManager.hasPermission(user.role, PERMISSIONS.EDIT_BENEFICIARIES, user.permissions);
const canDeleteSeasonBeneficiaries = (user: User) => RoleManager.hasPermission(user.role, PERMISSIONS.DELETE_BENEFICIARIES, user.permissions);
const canManageSeasonBudget = (user: User) => RoleManager.hasPermission(user.role, PERMISSIONS.MANAGE_BUDGET, user.permissions);

export function SeasonalProject({ 
  theme = 'emerald',
  user, 
  beneficiaries,
  budgetEntries,
  title,
  subtitle,
  collectionName,
  budgetCollectionName,
  activityPrefix,
  mainBeneficiaries = [],
  organizationName,
  selectedYear,
  ConfirmModal,
  PrintOptionsModal
}: { 
  theme?: string,
  user: User, 
  beneficiaries: any[],
  budgetEntries: any[],
  title: string,
  subtitle: string,
  collectionName: string,
  budgetCollectionName: string,
  activityPrefix: string,
  mainBeneficiaries?: any[],
  organizationName: string,
  selectedYear?: number,
  ConfirmModal: React.ComponentType<ConfirmModalProps>,
  PrintOptionsModal: React.ComponentType<PrintOptionsModalProps>
}) {
  const { activeOrgId } = useOrganization();
  const [activeSection, setActiveSection] = useState<'beneficiaries' | 'budget'>('beneficiaries');
  const [subTabMode, setSubTabMode] = useState<'standard' | 'geographic'>('geographic');
  const [activeRegion, setActiveRegion] = useState<string>('الكل');
  const [showAddModal, setShowAddModal] = useState(false);
  const [showAddBudgetModal, setShowAddBudgetModal] = useState<{ category: 'Collection' | 'Expense' | 'Payment', year: number } | null>(null);
  const [budgetYear, setBudgetYear] = useState(selectedYear || new Date().getFullYear());
  const [searchTerm, setSearchTerm] = useState('');
  const [isImporting, setIsImporting] = useState(false);
  const [printingData, setPrintingData] = useState<any[] | null>(null);
  const [printingBudget, setPrintingBudget] = useState<any[] | null>(null);
  const [showFinancialReport, setShowFinancialReport] = useState<boolean>(false);
  const [customRegions, setCustomRegions] = useState<string[]>([]);
  const [selectedBenIds, setSelectedBenIds] = useState<string[]>([]);

  const [confirmConfig, setConfirmConfig] = useState<{
    title: string;
    message: string;
    onConfirm: () => void;
  } | null>(null);

  const [promptConfig, setPromptConfig] = useState<{
    title: string;
    description: string;
    defaultValue: string;
    onConfirm: (val: string) => void;
  } | null>(null);

  const [moveModalConfig, setMoveModalConfig] = useState<{
    mode: 'selected' | 'region';
    targetIds?: string[];
    regionName?: string;
  } | null>(null);

  useEffect(() => {
    if (subTabMode !== 'geographic') {
      setSubTabMode('geographic');
    }
  }, [subTabMode]);

  useEffect(() => {
    if (selectedYear && selectedYear !== budgetYear) {
      setBudgetYear(selectedYear);
    }
  }, [budgetYear, selectedYear]);

  const showCustomConfirm = (config: { title: string; message: string; onConfirm: () => void }) => {
    setConfirmConfig(config);
  };

  const showCustomPrompt = (config: { title: string; description: string; defaultValue: string; onConfirm: (val: string) => void }) => {
    setPromptConfig(config);
  };

  const handleCopyOrMoveBeneficiaries = async (targetCollections: string[], operation: 'copy' | 'move') => {
    if (!moveModalConfig) return;
    if (!canEditSeasonBeneficiaries(user) || (operation === 'move' && !canDeleteSeasonBeneficiaries(user))) {
      toast.error('ليس لديك صلاحية نقل أو نسخ مستفيدي الموسم');
      return;
    }

    const { mode, targetIds } = moveModalConfig;
    
    setIsImporting(true);
    try {
      let itemsToProcess: any[] = [];
      if (mode === 'selected') {
        itemsToProcess = beneficiaries.filter(b => targetIds?.includes(b.id));
      } else if (mode === 'region') {
        itemsToProcess = filteredBeneficiaries;
      }

      if (itemsToProcess.length === 0) {
        toast.error('لا توجد حالات للمعالجة');
        return;
      }

      if (targetCollections.length === 0) {
        toast.error('الرجاء اختيار قسم وجهة واحد على الأقل');
        return;
      }

      // Process in batches
      const chunkSize = 200;
      for (let i = 0; i < itemsToProcess.length; i += chunkSize) {
        const chunk = itemsToProcess.slice(i, i + chunkSize);
        const batch = writeBatch(db);
        const organizationId = requireOrganizationId(activeOrgId);
        
        chunk.forEach(item => {
          const { id, ...dataToSave } = item;
          
          targetCollections.forEach(targetCollection => {
            const targetDocRef = firestoreDoc(db, 'organizations', organizationId, targetCollection, id);
            batch.set(targetDocRef, {
              ...dataToSave,
              organizationId,
              status: operation === 'copy' ? 'Pending' : (dataToSave.status || 'Pending'),
              copiedOrMovedAt: new Date().toISOString(),
              operationType: operation,
              copiedOrMovedFrom: collectionName
            });
          });

          if (operation === 'move') {
            const sourceDocRef = firestoreDoc(db, 'organizations', organizationId, collectionName, id);
            batch.delete(sourceDocRef);
          }
        });

        await batch.commit();
      }

      const destNames = targetCollections.map(tc => SEASONAL_PROJECT_NAMES[tc] || tc).join(' ، ');
      const sourceName = SEASONAL_PROJECT_NAMES[collectionName] || activityPrefix;
      const countString = itemsToProcess.length === 1 ? `المستفيد "${itemsToProcess[0].fullName}"` : `عدد ${itemsToProcess.length} مستفيد`;
      const opArabicName = operation === 'copy' ? 'نسخ' : 'نقل';

      await logActivity(
        user.uid,
        `${opArabicName} حالات ${activityPrefix}`,
        `تم ${opArabicName} ${countString} من قسم [${sourceName}] إلى قسم/أقسام [${destNames}]`
      );

      toast.success(`تم ${opArabicName} ${itemsToProcess.length} من المستفيدين بنجاح إلى [${destNames}]`);
      
      setSelectedBenIds([]);
      setMoveModalConfig(null);
    } catch (error) {
      console.error("Error copy/moving beneficiaries:", error);
      toast.error('حدث خطأ أثناء تنفيذ عملية النسخ/النقل.');
    } finally {
      setIsImporting(false);
    }
  };

  useEffect(() => {
    setSelectedBenIds([]);
  }, [activeRegion, searchTerm]);

  const handleDeleteRegionList = async () => {
    if (activeRegion === 'الكل') return;
    if (!canDeleteSeasonBeneficiaries(user)) {
      toast.error('ليس لديك صلاحية حذف مستفيدي الموسم');
      return;
    }

    const regionName = activeRegion;
    const count = filteredBeneficiaries.length;
    
    showCustomConfirm({
      title: "حذف قائمة المستفيدين",
      message: `هل أنت متأكد تماماً من حذف جميع المستفيدين المسجلين في قائمة "${regionName}"؟ سيتم حذف ${count} مستفيد بشكل نهائي ولا يمكن التراجع عن هذا الإجراء.`,
      onConfirm: async () => {
        setIsImporting(true);
        try {
          const batch = writeBatch(db);
          const organizationId = requireOrganizationId(activeOrgId);
          filteredBeneficiaries.forEach(b => {
            batch.delete(firestoreDoc(db, 'organizations', organizationId, collectionName, b.id));
          });
          await batch.commit();
          
          await logActivity(user.uid, `حذف قائمة ${activityPrefix}`, `تم حذف قائمة المستفيدين بالكامل لمنطقة "${regionName}" (عدد ${count})`);
          toast.success(`تم حذف قائمة "${regionName}" بالكامل بنجاح`);
          
          setCustomRegions(prev => prev.filter(r => r !== regionName));
          setActiveRegion('الكل');
        } catch (error) {
          console.error("Error deleting region list:", error);
          toast.error('حدث خطأ أثناء حذف القائمة. تأكد من الصلاحيات.');
        } finally {
          setIsImporting(false);
        }
      }
    });
  };

  const handleRenameRegionList = async () => {
    if (activeRegion === 'الكل') return;
    const currentName = activeRegion;
    
    showCustomPrompt({
      title: "تعديل اسم القائمة",
      description: `تعديل اسم القائمة "${currentName}" إلى:`,
      defaultValue: currentName,
      onConfirm: async (newName) => {
        if (!newName || !newName.trim() || newName.trim() === currentName) return;
        
        const trimmed = newName.trim();
        setIsImporting(true);
        try {
          const batch = writeBatch(db);
          const organizationId = requireOrganizationId(activeOrgId);
          filteredBeneficiaries.forEach(b => {
            batch.update(firestoreDoc(db, 'organizations', organizationId, collectionName, b.id), { region: trimmed, organizationId });
          });
          await batch.commit();
          
          await logActivity(user.uid, `تعديل اسم قائمة ${activityPrefix}`, `تم تغيير اسم قائمة منطقة "${currentName}" إلى "${trimmed}"`);
          toast.success(`تم تغيير اسم القائمة بنجاح إلى "${trimmed}"`);
          
          setCustomRegions(prev => prev.map(r => r === currentName ? trimmed : r).concat(trimmed));
          setActiveRegion(trimmed);
        } catch (error) {
          console.error("Error renaming region list:", error);
          toast.error('حدث خطأ أثناء تعديل اسم القائمة.');
        } finally {
          setIsImporting(false);
        }
      }
    });
  };

  const budgetStats = useMemo(() => {
    const yearEntries = budgetEntries.filter(e => e.year === budgetYear);
    const collections = yearEntries.filter(e => e.category === 'Collection').reduce((sum, e) => sum + readAmountPiasters(e), 0);
    const payments = yearEntries.filter(e => e.category === 'Payment').reduce((sum, e) => sum + readAmountPiasters(e), 0);
    const expenses = yearEntries.filter(e => e.category === 'Expense').reduce((sum, e) => sum + readAmountPiasters(e), 0);
    return {
      collections,
      payments,
      expenses,
      total: collections,
      spent: payments + expenses,
      remaining: collections - (payments + expenses)
    };
  }, [budgetEntries, budgetYear]);

  const regions = useMemo(() => {
    const r = new Set([...beneficiaries.map(b => b.region), ...customRegions]);
    return ['الكل', ...Array.from(r).filter(Boolean)].sort();
  }, [beneficiaries, customRegions]);

  const filteredBeneficiaries = useMemo(() => {
    return beneficiaries.filter(b => {
      const matchesRegion = activeRegion === 'الكل' || b.region === activeRegion;
      const matchesSearch = b.fullName.includes(searchTerm) || (b.phone?.includes(searchTerm));
      return matchesRegion && matchesSearch;
    });
  }, [beneficiaries, activeRegion, searchTerm]);

  const stats = useMemo(() => {
    return {
      total: beneficiaries.length,
      totalShares: beneficiaries.reduce((sum, b) => sum + (b.shares || 1), 0),
      byRegion: beneficiaries.reduce((acc, b) => {
        acc[b.region] = (acc[b.region] || 0) + 1;
        return acc;
      }, {} as Record<string, number>),
      waiting: beneficiaries.filter(b => b.status === 'Pending').length,
      received: beneficiaries.filter(b => b.status === 'Received').length
    };
  }, [beneficiaries]);

  const seasonComparison = useMemo(() => {
    const years = Array.from(new Set([
      ...budgetEntries.map(entry => Number(entry.year)).filter(Boolean),
      new Date().getFullYear()
    ])).sort((a, b) => b - a).slice(0, 4);

    return years.map(year => {
      const yearEntries = budgetEntries.filter(entry => Number(entry.year) === year);
      const collections = yearEntries.filter(entry => entry.category === 'Collection').reduce((sum, entry) => sum + readAmountPiasters(entry), 0);
      const spent = yearEntries.filter(entry => entry.category !== 'Collection').reduce((sum, entry) => sum + readAmountPiasters(entry), 0);
      const receivedCount = beneficiaries.filter(item => {
        const itemYear = item.createdAt ? new Date(item.createdAt).getFullYear() : year;
        return itemYear === year && item.status === 'Received';
      }).length;
      const totalCount = beneficiaries.filter(item => {
        const itemYear = item.createdAt ? new Date(item.createdAt).getFullYear() : year;
        return itemYear === year;
      }).length;
      return {
        year,
        beneficiaries: totalCount,
        spent,
        collections,
        averageCost: totalCount > 0 ? spent / totalCount : 0,
        completionRate: totalCount > 0 ? (receivedCount / totalCount) * 100 : 0,
        budgetSpendRate: collections > 0 ? (spent / collections) * 100 : 0,
        incomplete: Math.max(totalCount - receivedCount, 0)
      };
    });
  }, [budgetEntries, beneficiaries]);

  const handleWordImport = async (e: React.ChangeEvent<HTMLInputElement>, region: string) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!canEditSeasonBeneficiaries(user)) {
      toast.error('ليس لديك صلاحية استيراد مستفيدي الموسم');
      e.target.value = '';
      return;
    }

    setIsImporting(true);
    try {
      const fileNameRegion = file.name.replace(/\.docx$/i, '').trim();
      const finalRegion = region === 'الكل' || region === 'غير محدد' ? fileNameRegion : region;

      const arrayBuffer = await file.arrayBuffer();
      const mammoth = await import('mammoth');
      const result = await mammoth.extractRawText({ arrayBuffer });
      const text = result.value;
      const lines = text.split('\n').map(l => l.trim()).filter(l => l.length > 2);
      
      const batch = writeBatch(db);
      const organizationId = requireOrganizationId(activeOrgId);
      for (const name of lines) {
        const id = firestoreDoc(firestoreCollection(db, 'organizations', organizationId, collectionName)).id;
        const newBen = {
          id,
          organizationId,
          fullName: name,
          region: finalRegion,
          shares: 1,
          status: 'Pending' as const,
          createdAt: new Date().toISOString(),
          createdBy: user.uid,
          createdByName: user.name
        };
        batch.set(firestoreDoc(db, 'organizations', organizationId, collectionName, id), newBen);
      }
      
      await batch.commit();
      
      if (!customRegions.includes(finalRegion)) {
        setCustomRegions(prev => [...prev, finalRegion]);
      }
      setActiveRegion(finalRegion);

      await logActivity(user.uid, `استيراد مستفيدي ${activityPrefix}`, `تم استيراد ${lines.length} أسم لمنطقة ${finalRegion}`);
      toast.success(`تم استيراد ${lines.length} أسم بنجاح لتصنيف/قائمة: ${finalRegion}`);
    } catch (error) {
      console.error(error);
      toast.error('حدث خطأ أثناء استيراد الملف. تأكد أنه ملف Word صالح.');
    } finally {
      setIsImporting(false);
      e.target.value = '';
    }
  };

  const handleStatusChange = async (id: string, newStatus: string, name: string) => {
    if (!canEditSeasonBeneficiaries(user)) {
      toast.error('ليس لديك صلاحية تحديث حالة مستفيدي الموسم');
      return;
    }

    try {
      const organizationId = requireOrganizationId(activeOrgId);
      await updateDoc(firestoreDoc(db, 'organizations', organizationId, collectionName, id), { status: newStatus, organizationId });
      await logActivity(user.uid, `تحديث حالة مستفيد ${activityPrefix}`, `تم تغيير حالة ${name} إلى ${newStatus}`);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, collectionName);
    }
  };

  const [editingBeneficiary, setEditingBeneficiary] = useState<any | null>(null);
  const [editingBudgetEntry, setEditingBudgetEntry] = useState<any | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<{ id: string, name: string } | null>(null);
  const [confirmDeleteBudget, setConfirmDeleteBudget] = useState<{ id: string, description: string } | null>(null);

  const handleDelete = async (id: string, name: string) => {
    if (!canDeleteSeasonBeneficiaries(user)) {
      toast.error('ليس لديك صلاحية حذف مستفيدي الموسم');
      return;
    }

    try {
      const organizationId = requireOrganizationId(activeOrgId);
      await deleteDoc(firestoreDoc(db, 'organizations', organizationId, collectionName, id));
      await logActivity(user.uid, `حذف مستفيد ${activityPrefix}`, `تم حذف المستفيد ${name} نهائياً`);
      toast.success('تم الحذف بنجاح');
      setConfirmDelete(null);
    } catch (error: any) {
      console.error("Delete Error:", error);
      if (error.code === 'permission-denied') {
        toast.error('ليس لديك صلاحية لحذف المستفيدين');
      } else {
        toast.error('حدث خطأ أثناء الحذف');
      }
    }
  };

  const handleDeleteBudgetEntry = async (id: string) => {
    if (!canManageSeasonBudget(user)) {
      toast.error('ليس لديك صلاحية إدارة ميزانية الموسم');
      return;
    }

    try {
      const organizationId = requireOrganizationId(activeOrgId);
      await deleteDoc(firestoreDoc(db, 'organizations', organizationId, budgetCollectionName, id));
      await logActivity(user.uid, `حذف بند ميزانية ${activityPrefix}`, `تم حذف بند من ميزانية ${activityPrefix}`);
      toast.success('تم الحذف بنجاح');
      setConfirmDeleteBudget(null);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, budgetCollectionName);
    }
  };

  const styles = {
    emerald: "from-emerald-600 to-teal-700",
    professional: "from-blue-700 to-slate-900",
    warm: "from-amber-700 to-amber-900"
  };

  const currentGrad = styles[theme as keyof typeof styles] || styles.emerald;

  return (
    <>
    <motion.div 
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="space-y-8 pb-20"
      dir="rtl"
    >
      <div className={cn("p-10 rounded-[3rem] text-white shadow-2xl relative overflow-hidden bg-gradient-to-br", currentGrad)}>
        <div className="absolute top-0 right-0 w-64 h-64 bg-white/10 rounded-full -translate-y-1/2 translate-x-1/2 blur-3xl" />
        
        <div className="relative z-10 flex flex-col lg:flex-row justify-between items-start lg:items-center gap-8">
          <div className="space-y-4">
            <div className="flex items-center gap-4">
              <div className="p-4 bg-white/20 rounded-3xl backdrop-blur-xl border border-white/20 shadow-inner">
                <Leaf className="w-10 h-10 text-white" />
              </div>
              <div>
                <h1 className="text-4xl font-black tracking-tight">{title}</h1>
                <p className="text-white/80 font-bold mt-1 text-lg">{subtitle}</p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-4">
            <button 
              onClick={() => setShowAddModal(true)}
              className="px-8 py-4 bg-white text-emerald-700 rounded-2xl font-black flex items-center gap-3 shadow-xl hover:scale-105 transition-all"
            >
              <PlusCircle className="w-6 h-6" />
              <span>إضافة مستفيد</span>
            </button>
            <div className="relative group">
              <input 
                type="file" 
                accept=".docx"
                onChange={(e) => handleWordImport(e, activeRegion === 'الكل' ? 'غير محدد' : activeRegion)}
                className="hidden" 
                id="word-import"
                disabled={isImporting}
              />
              <label 
                htmlFor="word-import"
                className={cn(
                  "px-8 py-4 bg-black/20 hover:bg-black/30 text-white border border-white/20 rounded-2xl font-black flex items-center gap-3 backdrop-blur-md cursor-pointer transition-all",
                  isImporting && "opacity-50 cursor-wait"
                )}
              >
                {isImporting ? <Loader2 className="w-6 h-6 animate-spin" /> : <Upload className="w-6 h-6" />}
                <span>استيراد ملف Word</span>
              </label>
              {activeRegion === 'الكل' && (
                <div className="absolute top-full right-0 mt-2 p-2 bg-yellow-50 text-yellow-800 text-[10px] font-bold rounded-lg opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap z-50 shadow-lg border border-yellow-200">
                  سيتم الاستبدال بمنطقة "غير محدد" لأنك تعرض الكل
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 mt-12 relative z-10">
          <motion.div 
            whileHover={{ y: -5 }}
            className="bg-white/10 backdrop-blur-md p-7 rounded-[2.5rem] border border-white/20 shadow-xl"
          >
            <div className="flex justify-between items-start mb-4">
              <div className="p-3 bg-white/20 rounded-2xl">
                <Users className="w-6 h-6" />
              </div>
              <span className="text-[10px] font-black bg-white/20 px-2 py-1 rounded-lg uppercase">إجمالي</span>
            </div>
            <p className="text-white/60 font-bold mb-1 text-sm">إجمالي المستفيدين</p>
            <p className="text-4xl font-black leading-none tracking-tight">{stats.total}</p>
          </motion.div>

          <motion.div 
            whileHover={{ y: -5 }}
            className="bg-white/10 backdrop-blur-md p-7 rounded-[2.5rem] border border-white/20 shadow-xl"
          >
            <div className="flex justify-between items-start mb-4">
              <div className="p-3 bg-white/20 rounded-2xl">
                <Dna className="w-6 h-6" />
              </div>
              <span className="text-[10px] font-black bg-white/20 px-2 py-1 rounded-lg uppercase">حصص</span>
            </div>
            <p className="text-white/60 font-bold mb-1 text-sm">إجمالي الحصص</p>
            <p className="text-4xl font-black leading-none tracking-tight">{stats.totalShares}</p>
          </motion.div>

          <motion.div 
            whileHover={{ y: -5 }}
            className="bg-white/20 backdrop-blur-md p-7 rounded-[2.5rem] border border-white/20 shadow-xl border-amber-400/30"
          >
            <div className="flex justify-between items-start mb-4">
              <div className="p-3 bg-amber-400/20 rounded-2xl">
                <Clock className="w-6 h-6 text-amber-300" />
              </div>
              <span className="text-[10px] font-black bg-amber-400/20 text-amber-200 px-2 py-1 rounded-lg uppercase">انتظار</span>
            </div>
            <p className="text-white/60 font-bold mb-1 text-sm">بانتظار الاستلام</p>
            <p className="text-4xl font-black leading-none text-amber-300 tracking-tight">{stats.waiting}</p>
          </motion.div>

          <motion.div 
            whileHover={{ y: -5 }}
            className="bg-white/20 backdrop-blur-md p-7 rounded-[2.5rem] border border-white/20 shadow-xl border-emerald-400/30"
          >
            <div className="flex justify-between items-start mb-4">
              <div className="p-3 bg-emerald-400/20 rounded-2xl">
                <CheckCircle2 className="w-6 h-6 text-emerald-300" />
              </div>
              <span className="text-[10px] font-black bg-emerald-400/20 text-emerald-200 px-2 py-1 rounded-lg uppercase">مكتمل</span>
            </div>
            <p className="text-white/60 font-bold mb-1 text-sm">تم الاستلام بنجاح</p>
            <p className="text-4xl font-black leading-none text-emerald-300 tracking-tight">{stats.received}</p>
          </motion.div>
        </div>
      </div>

      <div className="bg-white rounded-[2.5rem] border border-slate-100 shadow-sm p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-5">
          <div>
            <h3 className="text-xl font-black text-slate-900">مقارنة المواسم ومؤشرات الأداء</h3>
            <p className="text-xs font-bold text-slate-400 mt-1">مقارنة سنوية اعتماداً على بيانات المستفيدين والميزانية داخل نفس المؤسسة.</p>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-center">
            <div className="rounded-2xl bg-emerald-50 p-3"><p className="text-[10px] font-black text-emerald-700">متوسط التكلفة</p><p className="font-black text-slate-900">{stats.total > 0 ? formatEgpFromPiasters(Math.round(budgetStats.spent / stats.total)) : 0}</p></div>
            <div className="rounded-2xl bg-blue-50 p-3"><p className="text-[10px] font-black text-blue-700">نسبة الإنجاز</p><p className="font-black text-slate-900">{stats.total > 0 ? Math.round((stats.received / stats.total) * 100) : 0}%</p></div>
            <div className="rounded-2xl bg-amber-50 p-3"><p className="text-[10px] font-black text-amber-700">الصرف للميزانية</p><p className="font-black text-slate-900">{budgetStats.total > 0 ? Math.round((budgetStats.spent / budgetStats.total) * 100) : 0}%</p></div>
            <div className="rounded-2xl bg-rose-50 p-3"><p className="text-[10px] font-black text-rose-700">غير مكتملة</p><p className="font-black text-slate-900">{stats.waiting}</p></div>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-right">
            <thead>
              <tr className="text-xs font-black text-slate-400 border-b border-slate-100">
                <th className="py-3 px-4">السنة</th>
                <th className="py-3 px-4">عدد المستفيدين</th>
                <th className="py-3 px-4">إجمالي التكلفة</th>
                <th className="py-3 px-4">متوسط تكلفة المستفيد</th>
                <th className="py-3 px-4">نسبة الإنجاز</th>
                <th className="py-3 px-4">الصرف إلى الميزانية</th>
                <th className="py-3 px-4">حالات غير مكتملة</th>
              </tr>
            </thead>
            <tbody>
              {seasonComparison.map(row => (
                <tr key={row.year} className="border-b border-slate-50 text-sm font-bold">
                  <td className="py-3 px-4 text-slate-900">{row.year}</td>
                  <td className="py-3 px-4">{row.beneficiaries}</td>
                  <td className="py-3 px-4">{formatEgpFromPiasters(row.spent)} ج.م</td>
                  <td className="py-3 px-4">{formatEgpFromPiasters(Math.round(row.averageCost))} ج.م</td>
                  <td className="py-3 px-4">{row.completionRate.toFixed(1)}%</td>
                  <td className="py-3 px-4">{row.budgetSpendRate.toFixed(1)}%</td>
                  <td className="py-3 px-4">{row.incomplete}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="flex bg-white p-2 rounded-[2.5rem] border border-slate-100 shadow-xl w-fit mx-auto lg:mx-0 sticky top-4 z-40 backdrop-blur-md bg-white/90">
        <button 
          onClick={() => setActiveSection('beneficiaries')}
          className={cn(
            "px-10 py-4 rounded-[1.8rem] font-black transition-all flex items-center gap-3",
            activeSection === 'beneficiaries' ? "bg-emerald-600 text-white shadow-xl shadow-emerald-100 scale-105" : "text-slate-500 hover:bg-slate-50"
          )}
        >
          <Users className="w-6 h-6" />
          <span className="text-lg">نظام المستفيدين</span>
        </button>
        <button 
          onClick={() => setActiveSection('budget')}
          className={cn(
            "px-10 py-4 rounded-[1.8rem] font-black transition-all flex items-center gap-3",
            activeSection === 'budget' ? "bg-emerald-600 text-white shadow-xl shadow-emerald-100 scale-105" : "text-slate-500 hover:bg-slate-50"
          )}
        >
          <Wallet className="w-6 h-6" />
          <span className="text-lg">نظام الميزانية</span>
        </button>
      </div>

      {activeSection === 'beneficiaries' && (
        <div className="flex bg-slate-100 p-1.5 rounded-2xl w-fit gap-1 ml-auto">
          <button
            onClick={() => setSubTabMode('geographic')}
            className={cn(
              "px-5 py-2.5 rounded-xl font-black text-xs transition-all flex items-center gap-1.5",
              subTabMode === 'geographic'
                ? "bg-white text-slate-900 shadow-sm"
                : "text-slate-500 hover:text-slate-700"
            )}
            id="geo-mode-btn"
          >
            <MapPin className="w-4 h-4 text-emerald-600" />
            <span>التقسيم الجغرافي المطور (بني سويف)</span>
          </button>
        </div>
      )}

      {activeSection === 'beneficiaries' ? (
        subTabMode === 'geographic' ? (
          <MawaseemGeographicManager
            theme={theme}
            user={{
              uid: user.uid,
              role: user.role,
              name: user.name,
              region: (user as any).region
            }}
            beneficiaries={beneficiaries}
            collectionName={collectionName}
            activityPrefix={activityPrefix}
          />
        ) : (
          <div className="flex flex-col lg:flex-row gap-10">
            {/* Enhanced Regions Sidebar */}
            <div className="w-full lg:w-80 space-y-6">
              <div className="bg-white p-8 rounded-[3rem] border border-slate-100 shadow-xl sticky top-28">
              <div className="flex items-center justify-between mb-8">
                <h3 className="text-xl font-black text-slate-900 flex items-center gap-2">
                  <MapPin className="w-6 h-6 text-emerald-600" />
                  المناطق
                </h3>
                <span className="px-3 py-1 bg-slate-100 text-slate-500 rounded-lg text-[10px] font-black uppercase">التصنيف</span>
              </div>
              
              <button
                type="button"
                onClick={() => {
                  showCustomPrompt({
                    title: "إضافة قائمة جديدة",
                    description: "الرجاء إدخال اسم القائمة / المنطقة الجديدة:",
                    defaultValue: "",
                    onConfirm: (name) => {
                      if (name && name.trim()) {
                        const trimmed = name.trim();
                        if (regions.includes(trimmed)) {
                          toast.error('هذه القائمة موجودة بالفعل');
                        } else {
                          setCustomRegions(prev => [...prev, trimmed]);
                          setActiveRegion(trimmed);
                          toast.success(`تم إنشاء القائمة "${trimmed}" بنجاح. يمكنك الآن استيراد الأسماء أو إضافة مستفيدين إليها.`);
                        }
                      }
                    }
                  });
                }}
                className="w-full mb-6 py-4 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 rounded-2xl font-black flex items-center justify-center gap-2 border border-emerald-100 transition-all text-sm shadow-sm"
              >
                <Plus className="w-4 h-4" />
                <span>إضافة قائمة جديدة</span>
              </button>
              
              <div className="space-y-3 max-h-[60vh] overflow-y-auto pr-2 custom-scrollbar">
                {regions.map(r => (
                  <button
                    key={r}
                    onClick={() => setActiveRegion(r)}
                    className={cn(
                      "w-full px-6 py-5 rounded-[2rem] font-bold flex items-center justify-between transition-all group",
                      activeRegion === r 
                        ? "bg-emerald-600 text-white shadow-2xl shadow-emerald-200 translate-x-2" 
                        : "bg-slate-50 text-slate-600 hover:bg-emerald-50 hover:text-emerald-700 border border-transparent"
                    )}
                  >
                    <div className="flex items-center gap-3">
                      <div className={cn(
                        "w-2 h-2 rounded-full",
                        activeRegion === r ? "bg-white" : "bg-emerald-400"
                      )} />
                      <span className="truncate max-w-[120px] text-lg font-black">{r}</span>
                    </div>
                    <div className={cn(
                      "px-3 py-1 rounded-xl text-xs font-black",
                      activeRegion === r ? "bg-white/20 text-white shadow-inner" : "bg-white text-slate-400 group-hover:bg-emerald-100"
                    )}>
                      {r === 'الكل' ? stats.total : (stats.byRegion[r] || 0)}
                    </div>
                  </button>
                ))}
              </div>

              {activeRegion !== 'الكل' && (
                <div className="mt-8 space-y-3 pt-6 border-t border-slate-100">
                  <button 
                    onClick={() => setPrintingData(filteredBeneficiaries)}
                    className="w-full py-5 bg-slate-900 text-white rounded-2xl font-black flex items-center justify-center gap-3 hover:bg-black transition-all shadow-xl"
                  >
                    <Printer className="w-5 h-5" /> طباعة الكشف
                  </button>
                  <label className="w-full py-5 bg-emerald-100 text-emerald-700 rounded-2xl font-black flex items-center justify-center gap-3 hover:bg-emerald-200 transition-all cursor-pointer border-2 border-dashed border-emerald-300">
                    <Upload className="w-5 h-5" /> استيراد Word
                    <input 
                      type="file" 
                      className="hidden" 
                      accept=".docx"
                      onChange={(e) => handleWordImport(e, activeRegion)}
                    />
                  </label>
                </div>
              )}
            </div>
          </div>

          {/* Redesigned Beneficiaries List */}
          <div className="flex-1 space-y-8">
            <div className="flex flex-col md:flex-row justify-between items-end gap-6">
              <div>
                <div className="flex items-center gap-3">
                  <h2 className="text-3xl font-black text-slate-900 tracking-tight">مستفيدي منطقة {activeRegion}</h2>
                  {activeRegion !== 'الكل' && (
                    <div className="flex items-center gap-2">
                      <button
                        onClick={handleRenameRegionList}
                        className="p-2 bg-slate-100 hover:bg-emerald-50 hover:text-emerald-700 text-slate-500 rounded-xl transition-all border border-transparent hover:border-emerald-100"
                        title="تعديل اسم هذه القائمة"
                      >
                        <Edit2 className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => {
                          setMoveModalConfig({
                            mode: 'region',
                            regionName: activeRegion
                          });
                        }}
                        className="p-2 bg-blue-50 hover:bg-blue-500 hover:text-white text-blue-600 rounded-xl transition-all border border-blue-100 hover:border-transparent"
                        title="نقل هذه القائمة بالكامل لقسم آخر"
                      >
                        <ArrowUpDown className="w-4 h-4 animate-pulse" />
                      </button>
                      <button
                        onClick={handleDeleteRegionList}
                        className="p-2 bg-red-50 hover:bg-red-500 hover:text-white text-red-600 rounded-xl transition-all border border-red-100 hover:border-transparent"
                        title="حذف هذه القائمة بالكامل"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </div>
                <div className="flex items-center gap-4 mt-2">
                   <div className="flex items-center gap-1.5 px-3 py-1 bg-emerald-50 text-emerald-700 rounded-lg text-xs font-black">
                      <UserCheck className="w-4 h-4" />
                      <span>{filteredBeneficiaries.length} مستفيد مسجل</span>
                   </div>
                   <div className="flex items-center gap-1.5 px-3 py-1 bg-blue-50 text-blue-700 rounded-lg text-xs font-black">
                      <Hash className="w-4 h-4" />
                      <span>{filteredBeneficiaries.reduce((s, b) => s + (b.shares || 1), 0)} حصة إجمالية</span>
                   </div>
                </div>
              </div>
              
              <div className="relative w-full md:w-96 group">
                <Search className="absolute right-5 top-1/2 -translate-y-1/2 w-6 h-6 text-slate-400 group-focus-within:text-emerald-500 transition-colors" />
                <input 
                  type="text"
                  placeholder="ابحث بالاسم، الهاتف أو كود..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full pl-5 pr-14 py-5 bg-white border-2 border-slate-100 rounded-[2rem] font-bold text-lg focus:border-emerald-600 focus:ring-0 transition-all shadow-xl shadow-slate-100/50"
                />
              </div>
            </div>

            {selectedBenIds.length > 0 && (
              <motion.div 
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                className="bg-emerald-600 text-white p-5 rounded-[2rem] shadow-xl flex flex-col sm:flex-row items-center justify-between gap-4"
              >
                <div className="flex items-center gap-3">
                  <div className="bg-white/20 p-2.5 rounded-xl">
                    <CheckSquare className="w-5 h-5 text-white" />
                  </div>
                  <span className="font-black text-lg">تم تحديد {selectedBenIds.length} مستفيد</span>
                </div>
                
                <div className="flex flex-wrap gap-3">
                  <button
                    onClick={() => {
                      showCustomConfirm({
                        title: "تحديث حالة الاستلام جماعياً",
                        message: `هل أنت متأكد من تغيير حالة الاستلام لـ ${selectedBenIds.length} مستفيد إلى "تم الاستلام"؟`,
                        onConfirm: async () => {
                          setIsImporting(true);
                          try {
                            const organizationId = requireOrganizationId(activeOrgId);
                            const batch = writeBatch(db);
                            selectedBenIds.forEach(id => {
                              batch.update(firestoreDoc(db, 'organizations', organizationId, collectionName, id), { status: 'Received', organizationId });
                            });
                            await batch.commit();
                            toast.success('تم تحديث الحالات بنجاح');
                            setSelectedBenIds([]);
                          } catch (err) {
                            console.error(err);
                            toast.error('حدث خطأ أثناء التحديث الجماعي');
                          } finally {
                            setIsImporting(false);
                          }
                        }
                      });
                    }}
                    className="px-5 py-2.5 bg-white text-emerald-700 hover:bg-emerald-50 rounded-xl font-bold text-sm tracking-wide transition-all shadow"
                  >
                    تغيير لـ "تم الاستلام"
                  </button>
                  <button
                    onClick={() => {
                      showCustomConfirm({
                        title: "تحديث حالة الاستلام جماعياً",
                        message: `هل أنت متأكد من تغيير حالة الاستلام لـ ${selectedBenIds.length} مستفيد إلى "بانتظار الاستلام"؟`,
                        onConfirm: async () => {
                          setIsImporting(true);
                          try {
                            const organizationId = requireOrganizationId(activeOrgId);
                            const batch = writeBatch(db);
                            selectedBenIds.forEach(id => {
                              batch.update(firestoreDoc(db, 'organizations', organizationId, collectionName, id), { status: 'Pending', organizationId });
                            });
                            await batch.commit();
                            toast.success('تم تحديث الحالات بنجاح');
                            setSelectedBenIds([]);
                          } catch (err) {
                            console.error(err);
                            toast.error('حدث خطأ أثناء التحديث الجماعي');
                          } finally {
                            setIsImporting(false);
                          }
                        }
                      });
                    }}
                    className="px-5 py-2.5 bg-white text-amber-700 hover:bg-amber-50 rounded-xl font-bold text-sm tracking-wide transition-all shadow"
                  >
                    تغيير لـ "بانتظار الاستلام"
                  </button>
                  <button
                    onClick={() => {
                      setMoveModalConfig({
                        mode: 'selected',
                        targetIds: selectedBenIds
                      });
                    }}
                    className="px-5 py-2.5 bg-blue-100/20 text-white hover:bg-blue-100/30 border border-blue-400/30 rounded-xl font-bold text-sm tracking-wide transition-all shadow"
                  >
                    نسخ أو نقل لقسم آخر 🔄
                  </button>
                  <button
                    onClick={() => {
                      showCustomConfirm({
                        title: "حذف جماعي للمستفيدين المحددين",
                        message: `هل أنت متأكد من حذف ${selectedBenIds.length} مستفيد نهائياً؟ لا يمكن التراجع عن هذا الإجراء بعد التنفيذ.`,
                        onConfirm: async () => {
                          setIsImporting(true);
                          try {
                            const organizationId = requireOrganizationId(activeOrgId);
                            const batch = writeBatch(db);
                            selectedBenIds.forEach(id => {
                              batch.delete(firestoreDoc(db, 'organizations', organizationId, collectionName, id));
                            });
                            await batch.commit();
                            await logActivity(user.uid, `حذف جماعي لمستفيدي ${activityPrefix}`, `تم حذف عدد ${selectedBenIds.length} مستفيد من ${activityPrefix}`);
                            toast.success(`تم حذف ${selectedBenIds.length} مستفيد بنجاح`);
                            setSelectedBenIds([]);
                          } catch (err) {
                            console.error(err);
                            toast.error('حدث خطأ أثناء الحذف الجماعي');
                          } finally {
                            setIsImporting(false);
                          }
                        }
                      });
                    }}
                    className="px-5 py-2.5 bg-red-600 hover:bg-red-700 text-white border border-red-500 rounded-xl font-bold text-sm tracking-wide transition-all shadow"
                  >
                    حذف المحددين نهائياً
                  </button>
                </div>
              </motion.div>
            )}

            <div className="bg-white rounded-[2.5rem] border border-slate-100 shadow-xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-right border-collapse">
                  <thead>
                    <tr className="bg-slate-50 text-slate-500 text-xs font-black uppercase tracking-widest border-b border-slate-100">
                      <th className="px-6 py-4 text-center w-12">
                        <input 
                          type="checkbox"
                          className="rounded text-emerald-600 focus:ring-emerald-500 w-4 h-4 cursor-pointer"
                          checked={filteredBeneficiaries.length > 0 && selectedBenIds.length === filteredBeneficiaries.length}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setSelectedBenIds(filteredBeneficiaries.map(b => b.id));
                            } else {
                              setSelectedBenIds([]);
                            }
                          }}
                        />
                      </th>
                      <th className="px-6 py-4 text-center w-16">م</th>
                      <th className="px-6 py-4">اسم المستفيد</th>
                      <th className="px-6 py-4 text-center">الحصص</th>
                      <th className="px-6 py-4">المنطقة</th>
                      <th className="px-6 py-4">الحالة التشغيلية</th>
                      <th className="px-6 py-4 text-left">الإجراءات</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-50">
                    <AnimatePresence mode="popLayout">
                      {filteredBeneficiaries.map((ben, idx) => (
                        <motion.tr
                          key={ben.id}
                          layout
                          initial={{ opacity: 0 }}
                          animate={{ opacity: 1 }}
                          exit={{ opacity: 0 }}
                          className={cn(
                            "hover:bg-emerald-50/30 transition-colors group",
                            selectedBenIds.includes(ben.id) ? "bg-emerald-50/40" : ""
                          )}
                        >
                          <td className="px-6 py-4 text-center">
                            <input 
                              type="checkbox"
                              className="rounded text-emerald-600 focus:ring-emerald-500 w-4 h-4 cursor-pointer"
                              checked={selectedBenIds.includes(ben.id)}
                              onChange={(e) => {
                                if (e.target.checked) {
                                  setSelectedBenIds(prev => [...prev, ben.id]);
                                } else {
                                  setSelectedBenIds(prev => prev.filter(id => id !== ben.id));
                                }
                              }}
                            />
                          </td>
                          <td className="px-6 py-4 text-center font-mono text-xs text-slate-400">
                            {(idx + 1).toString().padStart(2, '0')}
                          </td>
                          <td className="px-6 py-4">
                            <div className="flex items-center gap-3">
                              <div className={cn(
                                "w-8 h-8 rounded-lg flex items-center justify-center text-xs font-black",
                                ben.status === 'Received' ? "bg-emerald-100 text-emerald-600" : "bg-slate-100 text-slate-400"
                              )}>
                                {ben.fullName.charAt(0)}
                              </div>
                              <div>
                                <p className="font-black text-slate-900 group-hover:text-emerald-700 transition-colors">{ben.fullName}</p>
                                <p className="text-[10px] text-slate-400 font-bold">{ben.phone || "بدون هاتف"}</p>
                              </div>
                            </div>
                          </td>
                          <td className="px-6 py-4 text-center">
                            <span className="inline-block w-8 h-8 leading-8 bg-slate-900 text-white rounded-lg font-black text-sm">
                              {ben.shares}
                            </span>
                          </td>
                          <td className="px-6 py-4">
                            <span className="text-xs font-bold text-slate-500">{ben.region}</span>
                          </td>
                          <td className="px-6 py-4">
                            <button
                              onClick={() => handleStatusChange(
                                ben.id, 
                                ben.status === 'Received' ? 'Pending' : 'Received', 
                                ben.fullName
                              )}
                              className={cn(
                                "px-4 py-1.5 rounded-full text-[10px] font-black transition-all flex items-center gap-2",
                                ben.status === 'Received' 
                                  ? "bg-emerald-600 text-white shadow-lg shadow-emerald-100" 
                                  : ben.status === 'Cancelled'
                                  ? "bg-red-100 text-red-600"
                                  : "bg-amber-100 text-amber-700 hover:bg-amber-200"
                              )}
                            >
                              {ben.status === 'Received' ? <CheckCircle2 className="w-3 h-3" /> : <Clock className="w-3 h-3" />}
                              {ben.status === 'Received' ? "تم الاستلام" : ben.status === 'Cancelled' ? "ملغي" : "بانتظار الاستلام"}
                            </button>
                          </td>
                          <td className="px-6 py-4">
                            <div className="flex items-center justify-end gap-2">
                              <button 
                                onClick={() => setEditingBeneficiary(ben)}
                                className="p-2.5 bg-emerald-50 text-emerald-600 hover:bg-emerald-600 hover:text-white rounded-xl transition-all shadow-sm border border-emerald-100"
                                title="تعديل"
                              >
                                <Edit2 className="w-4 h-4" />
                              </button>
                              <button 
                                onClick={() => setConfirmDelete({ id: ben.id, name: ben.fullName })}
                                className="p-2.5 bg-red-50 text-red-600 hover:bg-red-600 hover:text-white rounded-xl transition-all shadow-sm border border-red-100"
                                title="حذف"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </td>
                        </motion.tr>
                      ))}
                    </AnimatePresence>
                  </tbody>
                </table>
              </div>

              {filteredBeneficiaries.length === 0 && (
                <div className="py-32 flex flex-col items-center gap-6">
                  <div className="w-20 h-20 bg-slate-50 rounded-full flex items-center justify-center">
                    <SearchX className="w-10 h-10 text-slate-300" />
                  </div>
                  <div className="text-center">
                    <h3 className="text-xl font-black text-slate-900 mb-1">لا توجد بيانات</h3>
                    <p className="text-slate-400 font-bold text-sm">لم نجد أي مطابقات في هذه المنطقة.</p>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
        )
      ) : (
      <AdhaBudgetSection 
          user={user}
          budgetEntries={budgetEntries}
          stats={budgetStats}
          year={budgetYear}
          setYear={setBudgetYear}
          onAddEntry={(category) => setShowAddBudgetModal({ category, year: budgetYear })}
          onEditEntry={(entry) => setEditingBudgetEntry(entry)}
          onDeleteEntry={(id, description) => setConfirmDeleteBudget({ id, description })}
          onPrint={(data) => setPrintingBudget(data)}
          onGenerateReport={() => setShowFinancialReport(true)}
          activityPrefix={activityPrefix}
        />
      )}

    </motion.div>

    <AnimatePresence>
      {showAddModal && (
        <AddAdhaBeneficiaryModal 
          user={user} 
          onClose={() => setShowAddModal(false)} 
          defaultRegion={activeRegion !== 'الكل' ? activeRegion : ''}
          availableRegions={regions.filter(r => r !== 'الكل')}
          collectionName={collectionName}
          activityPrefix={activityPrefix}
        />
      )}

      {editingBeneficiary && (
        <EditAdhaBeneficiaryModal 
          user={user} 
          beneficiary={editingBeneficiary}
          onClose={() => setEditingBeneficiary(null)} 
          availableRegions={regions.filter(r => r !== 'الكل')}
          collectionName={collectionName}
          activityPrefix={activityPrefix}
        />
      )}

      {confirmDelete && (
        <ConfirmModal 
          isOpen={!!confirmDelete}
          onClose={() => setConfirmDelete(null)}
          onConfirm={() => handleDelete(confirmDelete.id, confirmDelete.name)}
          title={`حذف مستفيد من ${activityPrefix}`}
          message={`هل أنت متأكد من حذف المستفيد "${confirmDelete.name}" نهائياً؟ لا يمكن التراجع عن هذا الإجراء.`}
        />
      )}

      {printingData && (
        <PrintOptionsModal 
          title={`كشف توزيع ${activityPrefix} - ${activeRegion}`}
          subtitle={`${title} - ${budgetYear}م`}
          data={printingData}
          availableFields={[
            { id: 'index', label: 'م', selected: true, getValue: (_, i) => i + 1 },
            { id: 'fullName', label: 'الاسم الكامل', selected: true, getValue: b => b.fullName },
            { id: 'region', label: 'المنطقة', selected: true, getValue: b => b.region },
            { id: 'shares', label: 'العدد/الحصة', selected: true, getValue: b => b.shares },
            { id: 'phone', label: 'رقم الهاتف', selected: true, getValue: b => b.phone || '---' },
            { id: 'signature', label: 'التوقيع', selected: true, getValue: () => '________________' },
            { id: 'notes', label: 'ملاحظات', selected: true, getValue: b => b.notes || '---' },
          ]}
          onClose={() => setPrintingData(null)} 
        />
      )}

      {/* {showAddBudgetModal && (
        <AddAdhaBudgetModal 
          user={user} 
          year={showAddBudgetModal.year}
          category={showAddBudgetModal.category}
          onClose={() => setShowAddBudgetModal(null)}
          collectionName={budgetCollectionName}
          activeOrgId={activeOrgId}
          activityPrefix={activityPrefix}
        />
      )} */}

      {editingBudgetEntry && (
        <EditAdhaBudgetModal 
          user={user}
          entry={editingBudgetEntry}
          onClose={() => setEditingBudgetEntry(null)}
          collectionName={budgetCollectionName}
          activeOrgId={activeOrgId}
          activityPrefix={activityPrefix}
        />
      )}

      {confirmDeleteBudget && (
        <ConfirmModal 
          isOpen={!!confirmDeleteBudget}
          onClose={() => setConfirmDeleteBudget(null)}
          onConfirm={() => handleDeleteBudgetEntry(confirmDeleteBudget.id)}
          title={`حذف بند من ميزانية ${activityPrefix}`}
          message={`هل أنت متأكد من حذف البند "${confirmDeleteBudget.description}" نهائياً؟ لا يمكن التراجع عن هذا الإجراء.`}
        />
      )}

      {printingBudget && (
        <PrintOptionsModal 
          title={`كشف ميزانية ${activityPrefix} - سنة ${budgetYear}`}
          data={printingBudget}
          availableFields={[
            { id: 'index', label: 'م', selected: true, getValue: (_, i) => i + 1 },
            { id: 'date', label: 'التاريخ', selected: true, getValue: e => e.date },
            { id: 'category', label: 'التصنيف', selected: true, getValue: e => {
              const labels = { Collection: 'تحصيلات', Expense: 'مصروفات', Payment: 'مدفوعات' };
              return (labels as any)[e.category];
            }},
            { id: 'type', label: 'النوع', selected: true, getValue: e => e.type },
            { id: 'description', label: 'البيان', selected: true, getValue: e => e.description },
            { id: 'amount', label: 'المبلغ', selected: true, getValue: e => `${formatEgpFromPiasters(readAmountPiasters(e))} ج.م` },
          ]}
          onClose={() => setPrintingBudget(null)} 
        />
      )}

      {showFinancialReport && (
        <AdhaFinancialReportModal 
          year={budgetYear}
          stats={budgetStats}
          entries={budgetEntries.filter(e => e.year === budgetYear)}
          onClose={() => setShowFinancialReport(false)}
          title={title}
          organizationName={organizationName}
        />
      )}

      {confirmConfig && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
          <motion.div 
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            className="bg-white rounded-[2rem] w-full max-w-md overflow-hidden shadow-2xl border border-slate-100 text-right p-8 space-y-6"
            dir="rtl"
          >
            <div className="flex items-center gap-4 text-red-600 bg-red-50 p-4 rounded-2xl">
              <div className="bg-red-100 p-2 rounded-xl">
                <AlertCircle className="w-8 h-8 shrink-0" />
              </div>
              <div>
                <h3 className="text-lg font-black text-slate-900">{confirmConfig.title}</h3>
                <p className="text-xs text-red-500 font-bold mt-0.5">عملية تتطلب التأكيد الأمني</p>
              </div>
            </div>
            <p className="text-slate-600 font-bold leading-relaxed text-sm">
              {confirmConfig.message}
            </p>
            <div className="flex gap-4 justify-end">
              <button
                type="button"
                onClick={() => setConfirmConfig(null)}
                className="flex-1 py-3.5 text-slate-500 hover:bg-slate-50 border border-slate-100 rounded-xl font-bold transition-all text-sm"
              >
                إلغاء
              </button>
              <button
                type="button"
                onClick={() => {
                  const callback = confirmConfig.onConfirm;
                  setConfirmConfig(null);
                  callback();
                }}
                className="flex-1 py-3.5 bg-red-600 hover:bg-red-700 text-white rounded-xl font-black transition-all text-sm shadow-lg shadow-red-100 animate-pulse"
              >
                تأكيد العملية
              </button>
            </div>
          </motion.div>
        </div>
      )}

      {/* {promptConfig && (
        <PromptModal 
          title={promptConfig.title}
          description={promptConfig.description}
          defaultValue={promptConfig.defaultValue}
          onConfirm={(val) => {
            const callback = promptConfig.onConfirm;
            setPromptConfig(null);
            callback(val);
          }}
          onClose={() => setPromptConfig(null)}
        />
      )} */}

      {moveModalConfig && (
        <MoveProjectModal 
          mode={moveModalConfig.mode}
          regionName={moveModalConfig.regionName}
          sourcePrefix={activityPrefix}
          count={moveModalConfig.mode === 'region' ? filteredBeneficiaries.length : (moveModalConfig.targetIds?.length || 0)}
          currentCollection={collectionName}
          onClose={() => setMoveModalConfig(null)}
          onConfirm={handleCopyOrMoveBeneficiaries}
        />
      )}
    </AnimatePresence>
    </>
  );
}


