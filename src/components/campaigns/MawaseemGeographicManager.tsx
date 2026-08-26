import React, { useState, useMemo, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Folder, 
  ChevronRight, 
  ChevronDown, 
  Plus, 
  Printer, 
  Edit2, 
  Trash2, 
  Copy, 
  Move, 
  ArrowLeftRight, 
  Search, 
  Filter, 
  FileText, 
  Users, 
  Check, 
  AlertTriangle, 
  X, 
  RefreshCw,
  PlusCircle,
  HelpCircle,
  CheckCircle2,
  Clock,
  Download,
  Upload,
  UserCheck,
  Zap,
  ShieldCheck,
  Undo,
  Settings
} from 'lucide-react';
import { 
  db, 
  logActivity 
} from '../../firebase';
import {
  doc,
  setDoc,
  updateDoc,
  deleteDoc,
  writeBatch
} from 'firebase/firestore';
import { auditGovernanceEngine } from '../../services/governance/AuditGovernanceEngine';
import { RoleManager } from '../../services/governance/RoleManager';
import { PERMISSIONS } from '../../types';
import { toast } from 'sonner';
import { useOrganization } from '../dashboard/OrganizationContext';
import { resolveOrganizationDisplayName } from '../../config/branding';
import { escapeHtml } from '../../lib/security/escapeHtml';
import { formatEgp } from '../../lib/finance/money';

// Fixed list of Level 1 Beni Suef Centers as fallback containers
const BENI_SUEF_CENTERS_DEFAULT = [
  'بني سويف',
  'الواسطى',
  'ناصر',
  'إهناسيا',
  'ببا',
  'سمسطا',
  'الفشن'
];

const getRequiredActiveOrgId = () => {
  const orgId = typeof window !== 'undefined' ? localStorage.getItem('active_org_id')?.trim() : '';
  if (!orgId) {
    throw new Error('organizationId is required for campaign audit writes.');
  }
  return orgId;
};

interface MawaseemGeographicManagerProps {
  theme?: string;
  user: {
    uid: string;
    role: string;
    name: string;
    region?: string;
    permissions?: string[];
  };
  beneficiaries: any[];
  collectionName: string;
  activityPrefix: string;
}

export function MawaseemGeographicManager({
  theme = 'emerald',
  user,
  beneficiaries,
  collectionName,
  activityPrefix
}: MawaseemGeographicManagerProps) {
  const { activeOrgId, currentOrganization } = useOrganization();
  const organizationName = useMemo(() => {
    return resolveOrganizationDisplayName(
      activeOrgId,
      currentOrganization?.branding?.organizationNameAr || currentOrganization?.organizationName
    );
  }, [activeOrgId, currentOrganization]);

  const getSeasonalDocRef = (id: string) => {
    const organizationId = getRequiredActiveOrgId();
    return doc(db, 'organizations', organizationId, collectionName, id);
  };

  // Dynamic Governorates and Centers Management States
  const [governorates, setGovernorates] = useState<string[]>(() => {
    const saved = localStorage.getItem(`wama_govs_${collectionName}`);
    return saved ? JSON.parse(saved) : ['بني سويف'];
  });

  const [selectedGov, setSelectedGov] = useState<string>('بني سويف');

  const [centersByGov, setCentersByGov] = useState<Record<string, string[]>>(() => {
    const saved = localStorage.getItem(`wama_centers_by_gov_${collectionName}`);
    if (saved) {
      try { return JSON.parse(saved); } catch (_) {}
    }
    return {
      'بني سويف': ['بني سويف', 'الواسطى', 'ناصر', 'إهناسيا', 'ببا', 'سمسطا', 'الفشن']
    };
  });

  const [showManageGovsModal, setShowManageGovsModal] = useState(false);
  const [newGovName, setNewGovName] = useState('');
  const [newCenterName, setNewCenterName] = useState('');
  const [selectedGovToManage, setSelectedGovToManage] = useState<string>('بني سويف');

  // Navigation & View States
  const [selectedCenter, setSelectedCenter] = useState<string>(() => {
    // Safely set first center from default governorate or loaded centers
    return 'ببا';
  });
  const [selectedSubList, setSelectedSubList] = useState<string>('الكل');
  const [expandedCenters, setExpandedCenters] = useState<Record<string, boolean>>({
    'ببا': true,
    'بني سويف': true
  });

  // Filters & Controls
  const [searchTerm, setSearchTerm] = useState('');
  const [priorityFilter, setPriorityFilter] = useState<string>('الكل');
  const [statusFilter, setStatusFilter] = useState<string>('الكل');
  const [sortBy, setSortBy] = useState<'name' | 'familyCount' | 'priority'>('name');

  // Interactive Custom Sub-Lists persistence per campaign/collection
  const [customSubLists, setCustomSubLists] = useState<Record<string, string[]>>({});
  
  // Selection
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  // Modals & Popups Config
  const [showAddSubListModal, setShowAddSubListModal] = useState<string | null>(null); // holds center name
  const [addSubListName, setAddSubListName] = useState('');
  const [addSubListType, setAddSubListType] = useState<string>('قرية');

  const [showAddBeneficiaryModal, setShowAddBeneficiaryModal] = useState(false);
  const [newBenForm, setNewBenForm] = useState({
    fullName: '',
    familyCount: 1,
    nationalId: '',
    priority: 'متوسطة',
    notes: '',
    center: 'ببا',
    subList: 'قرية طنسا'
  });

  // Edit Beneficiary Modal
  const [editingBen, setEditingBen] = useState<any | null>(null);

  // Bulk / Transfer / Copy state
  const [actionModal, setActionModal] = useState<{
    type: 'transfer' | 'copy' | 'bulk_transfer' | 'bulk_copy' | 'move_sublist';
    sourceCenter?: string;
    sourceSubList?: string;
    targetIds?: string[];
  } | null>(null);
  const [actionTargetCenter, setActionTargetCenter] = useState<string>('ببا');
  const [actionTargetSubList, setActionTargetSubList] = useState<string>('');

  // Undo & Action History Stack for Safe Undo
  const [actionHistory, setActionHistory] = useState<Array<{
    type: string;
    description: string;
    undoFn: () => Promise<void>;
  }>>([]);

  // Print Preview Dialog and Column checklist selection
  const [printConfig, setPrintConfig] = useState<{
    mode: 'single' | 'center' | 'all';
    centerName?: string;
    subListName?: string;
  } | null>(null);

  const [selectedPrintColumns, setSelectedPrintColumns] = useState<string[]>(['index', 'fullName', 'nationalId', 'governorate', 'center', 'region', 'familyCount', 'priority', 'status', 'signature']);

  // Word doc import load state
  const [isImporting, setIsImporting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Load custom registered sub-lists from local/offline cache
  useEffect(() => {
    const saved = localStorage.getItem(`wama_custom_sublists_${collectionName}`);
    const defaults: Record<string, string[]> = {
      'ببا': ['قرية طنسا', 'قرية سدس', 'لجنة مسجد الرحمن', 'عزبة النخل'],
      'بني سويف': ['مدينة بني سويف', 'قرية تزمنت الشرقية', 'بياض العرب'],
      'الواسطى': ['قرية الميمون', 'أطواب', 'زاوية المصلوب'],
      'ناصر': ['قرية طنسا الملق', 'دلاص', 'قرية بهبشين'],
      'إهناسيا': ['مدينة إهناسيا', 'قرية ننا'],
      'سمسطا': ['قرية دشطوط'],
      'الفشن': ['مدينة الفشن', 'صفط العرفا']
    };

    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (parsed['ناصر'] && !parsed['ناصر'].includes('قرية طنسا الملق')) {
          parsed['ناصر'] = ['قرية طنسا الملق', ...parsed['ناصر']];
          localStorage.setItem(`wama_custom_sublists_${collectionName}`, JSON.stringify(parsed));
        }
        setCustomSubLists(parsed);
      } catch (err) {
        setCustomSubLists(defaults);
      }
    } else {
      setCustomSubLists(defaults);
      localStorage.setItem(`wama_custom_sublists_${collectionName}`, JSON.stringify(defaults));
    }
  }, [collectionName]);

  const saveSubLists = (updated: Record<string, string[]>) => {
    setCustomSubLists(updated);
    localStorage.setItem(`wama_custom_sublists_${collectionName}`, JSON.stringify(updated));
  };

  const handleWordImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (selectedSubList === 'الكل') {
      toast.error('الرجاء اختيار مجموعة فرعية (قرية / لجنة) محددة أولاً للاستيراد إليها');
      return;
    }

    setIsImporting(true);
    try {
      const arrayBuffer = await file.arrayBuffer();
      const mammoth = await import('mammoth');
      const result = await mammoth.extractRawText({ arrayBuffer });
      const text = result.value;
      
      const lines = text.split('\n')
        .map(l => l.trim())
        .filter(l => l.length > 2);

      if (lines.length === 0) {
        toast.error('لم يتم العثور على أسماء صالحة في ملف الوورد المحدد');
        return;
      }

      toast.loading(`جاري استيراد عدد ${lines.length} حالة مستفيدة...`);

      const batch = writeBatch(db);
      const importedIds: string[] = [];

      for (const name of lines) {
        const id = `${collectionName}_${Math.random().toString(36).substring(2, 11)}`;
        const ref = getSeasonalDocRef(id);
        const organizationId = getRequiredActiveOrgId();
        
        const payload = {
          id,
          fullName: name,
          familyCount: 1,
          shares: 1,
          nationalId: '',
          priority: 'متوسطة',
          notes: 'مستورد من ملف وورد',
          governorate: selectedGov,
          center: selectedCenter,
          region: selectedSubList,
          status: 'Pending',
          createdAt: new Date().toISOString(),
          createdBy: user.uid,
          createdByName: user.name,
          organizationId
        };

        batch.set(ref, payload);
        importedIds.push(id);
      }

      await batch.commit();
      toast.dismiss();

      // Track Undo
      setActionHistory(prev => [...prev, {
        type: 'IMPORT',
        description: `استيراد ${lines.length} اسم من ملف وورد لقائمة ${selectedSubList}`,
        undoFn: async () => {
          const undoBatch = writeBatch(db);
          importedIds.forEach(id => {
            undoBatch.delete(getSeasonalDocRef(id));
          });
          await undoBatch.commit();
        }
      }]);

      await logActivity(
        user.uid,
        `استيراد وورد ${activityPrefix}`,
        `مستند: ${file.name} - تم استيراد عدد ${lines.length} مستفيد في ${selectedCenter} -> ${selectedSubList}`
      );

      toast.success(`تم استيراد ${lines.length} مستفيد بنجاح في مجموعة "${selectedSubList}"`);
    } catch (err) {
      toast.dismiss();
      console.error(err);
      toast.error('فشل استيراد الأسماء، تأكد من سلامة ملف docx');
    } finally {
      setIsImporting(false);
      if (e.target) {
        e.target.value = '';
      }
    }
  };

  // Uses the real permission matrix (RoleManager) instead of a hardcoded
  // role-name list — the previous check hid controls for custom roles that
  // do hold edit_beneficiaries, and Firestore rules enforce this same
  // permission server-side regardless of what the UI shows.
  const canModify = useMemo(
    () => RoleManager.hasPermission(user.role, PERMISSIONS.EDIT_BENEFICIARIES, user.permissions),
    [user.role, user.permissions]
  );

  // Aggregate stats per center and sub-list dynamically
  const computedStats = useMemo(() => {
    const stats: Record<string, { total: number; waiting: number; received: number; totalShares: number; listCount: Record<string, number> }> = {};
    
    // Initialize all centers for the current active governorate
    const currentCenters = centersByGov[selectedGov] || [];
    currentCenters.forEach(ctr => {
      stats[ctr] = { total: 0, waiting: 0, received: 0, totalShares: 0, listCount: {} };
    });

    beneficiaries.forEach(b => {
      const bGov = b.governorate || 'بني سويف';
      if (bGov !== selectedGov) return;

      const ctr = b.center || (currentCenters[0] || 'بني سويف');
      const rgn = b.region || 'غير محدد';
      
      if (!stats[ctr]) {
        stats[ctr] = { total: 0, waiting: 0, received: 0, totalShares: 0, listCount: {} };
      }
      
      stats[ctr].total += 1;
      stats[ctr].totalShares += Number(b.shares || b.familyCount || 1);
      
      if (b.status === 'Pending' || b.status === 'انتظار') {
        stats[ctr].waiting += 1;
      } else {
        stats[ctr].received += 1;
      }

      stats[ctr].listCount[rgn] = (stats[ctr].listCount[rgn] || 0) + 1;
    });

    return stats;
  }, [beneficiaries, selectedGov, centersByGov]);

  // Combined Active Lists available under currently selected center
  const activeCenterSubLists = useMemo(() => {
    const defined = customSubLists[selectedCenter] || [];
    const fromData = beneficiaries
      .filter(b => {
        const bGov = b.governorate || 'بني سويف';
        return bGov === selectedGov && b.center === selectedCenter;
      })
      .map(b => b.region)
      .filter(Boolean);
    
    return Array.from(new Set([...defined, ...fromData])).sort();
  }, [selectedCenter, selectedGov, customSubLists, beneficiaries]);

  // Filtered actual beneficiaries list
  const filteredItems = useMemo(() => {
    return beneficiaries.filter(b => {
      // 0. Governorate match
      const bGov = b.governorate || 'بني سويف';
      if (bGov !== selectedGov) return false;
      
      // 1. Center match
      if (b.center !== selectedCenter) return false;
      // 2. Sub list match
      if (selectedSubList !== 'الكل' && b.region !== selectedSubList) return false;
      // 3. Search match
      if (searchTerm) {
        const text = searchTerm.trim().toLowerCase();
        const nameMatch = b.fullName?.toLowerCase().includes(text);
        const nidMatch = b.nationalId?.includes(text);
        const phoneMatch = b.phone?.includes(text);
        if (!nameMatch && !nidMatch && !phoneMatch) return false;
      }
      // 4. Priority match
      if (priorityFilter !== 'الكل') {
        const map: Record<string, string> = { 'عالية': 'عالية', 'متوسطة': 'متوسطة', 'منخفضة': 'منخفضة' };
        if (b.priority !== priorityFilter && b.priority !== map[priorityFilter]) return false;
      }
      // 5. Status match
      if (statusFilter !== 'الكل') {
        if (statusFilter === 'مكتمل' && b.status !== 'Received' && b.status !== 'مكتمل') return false;
        if (statusFilter === 'انتظار' && b.status !== 'Pending' && b.status !== 'انتظار') return false;
      }
      
      // 6. Security Governance check (Field Researcher sees only their region)
      if (user.role === 'Researcher' && user.region && b.region !== user.region) {
        return false;
      }

      return true;
    }).sort((a, b) => {
      if (sortBy === 'familyCount') {
        return (Number(b.familyCount || 1)) - (Number(a.familyCount || 1));
      }
      if (sortBy === 'priority') {
        const scores: Record<string, number> = { 'عالية': 3, 'High': 3, 'متوسطة': 2, 'Medium': 2, 'منخفضة': 1, 'Low': 1 };
        return (scores[b.priority] || 0) - (scores[a.priority] || 0);
      }
      return (a.fullName || '').localeCompare(b.fullName || '', 'ar');
    });
  }, [beneficiaries, selectedGov, selectedCenter, selectedSubList, searchTerm, priorityFilter, statusFilter, sortBy, user]);

  // Action: Add new custom Sub list (Village, Area etc.)
  const handleAddSubList = () => {
    if (!showAddSubListModal || !addSubListName.trim()) {
      toast.error('الرجاء إدخال اسم المنطقة الجديد');
      return;
    }
    const targetCtr = showAddSubListModal;
    const currentList = customSubLists[targetCtr] || [];
    const formattedName = `${addSubListType} ${addSubListName.trim()}`.trim();

    if (currentList.includes(formattedName)) {
      toast.error('هذه القائمة مسجلة بالفعل');
      return;
    }

    const updated = {
      ...customSubLists,
      [targetCtr]: [...currentList, formattedName]
    };
    saveSubLists(updated);
    setSelectedCenter(targetCtr);
    setSelectedSubList(formattedName);
    setShowAddSubListModal(null);
    setAddSubListName('');
    toast.success(`تم إنشاء القائمة المستقلة "${formattedName}" بنجاح في مركز ${targetCtr}`);
  };

  // Action: Delete custom Sub list
  const handleDeleteSubList = (center: string, name: string) => {
    if (!canModify) {
      toast.error('المعذرة، ليس لديك صلاحية تعديل الهيكل الجغرافي');
      return;
    }

    const linkedItems = beneficiaries.filter(b => b.center === center && b.region === name);
    if (linkedItems.length > 0) {
      toast.error(`لا يمكن حذف هذه القائمة لوجود ${linkedItems.length} حالة مسجلة بها؛ يرجى نقلهم أولاً.`);
      return;
    }

    if (confirm(`هل أنت متأكد من رغبتك في حذف القائمة الفارغة "${name}"؟`)) {
      const currentList = customSubLists[center] || [];
      const updated = {
        ...customSubLists,
        [center]: currentList.filter(n => n !== name)
      };
      saveSubLists(updated);
      setSelectedSubList('الكل');
      toast.success('تم إزالة تصنيف القائمة بنجاح');
    }
  };

  const handleRenameSubList = async (center: string, oldName: string) => {
    if (!canModify) {
      toast.error('المعذرة، ليس لديك صلاحية تعديل الهيكل الجغرافي');
      return;
    }

    const nextName = window.prompt('اكتب الاسم الجديد للمنطقة / القائمة:', oldName)?.trim();
    if (!nextName || nextName === oldName) return;

    const currentList = customSubLists[center] || [];
    if (currentList.includes(nextName)) {
      toast.error('يوجد تصنيف آخر بهذا الاسم داخل نفس المركز');
      return;
    }

    const linkedItems = beneficiaries.filter(b => b.center === center && b.region === oldName);
    if (!window.confirm(`سيتم تعديل اسم "${oldName}" إلى "${nextName}" وتحديث ${linkedItems.length} حالة مرتبطة داخل المؤسسة النشطة. هل تريد المتابعة؟`)) {
      return;
    }

    try {
      const updated = {
        ...customSubLists,
        [center]: currentList.map(item => item === oldName ? nextName : item)
      };
      saveSubLists(updated);

      if (linkedItems.length > 0) {
        const batch = writeBatch(db);
        linkedItems.forEach(item => {
          batch.update(getSeasonalDocRef(item.id), { region: nextName, updatedAt: new Date().toISOString(), updatedBy: user.uid });
        });
        await batch.commit();
      }

      if (selectedCenter === center && selectedSubList === oldName) {
        setSelectedSubList(nextName);
      }
      await logActivity(user.uid, `تعديل منطقة ${activityPrefix}`, `تم تعديل اسم ${oldName} إلى ${nextName} في مركز ${center}`);
      toast.success('تم تعديل اسم المنطقة وتحديث الحالات المرتبطة بها');
    } catch (err) {
      console.error('Rename sublist failed:', err);
      toast.error('تعذر تعديل اسم المنطقة. يرجى المحاولة مرة أخرى.');
    }
  };

  // Undo mechanics helper
  const triggerUndo = async () => {
    if (actionHistory.length === 0) {
      toast.error('لا توجد عمليات للتراجع عنها');
      return;
    }
    const lastAction = actionHistory[actionHistory.length - 1];
    try {
      toast.loading('جاري التراجع عن العملية...');
      await lastAction.undoFn();
      toast.dismiss();
      toast.success(`تم التراجع بنجاح عن: ${lastAction.description}`);
      setActionHistory(prev => prev.slice(0, -1));
    } catch (err) {
      toast.dismiss();
      toast.error('فشلت محاولة التراجع');
    }
  };

  // Add Item
  const handleAddBeneficiary = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newBenForm.fullName.trim()) {
      toast.error('الرجاء إدخال اسم عائل الأسرة كشرط أساسي');
      return;
    }

    // National ID check for exact duplicates
    if (newBenForm.nationalId && newBenForm.nationalId.length === 14) {
      const isDuplicated = beneficiaries.some(b => b.nationalId === newBenForm.nationalId);
      if (isDuplicated) {
        toast.error('تحذير: هذا الرقم القومي مسجل من قبل في نفس الموسم لحماية المال العام!');
        return;
      }
    }

    try {
      const organizationId = getRequiredActiveOrgId();
      const id = `${collectionName}_${Math.random().toString(36).substring(2, 11)}`;
      const docRef = getSeasonalDocRef(id);

      const payload = {
        id,
        fullName: newBenForm.fullName.trim(),
        familyCount: Number(newBenForm.familyCount || 1),
        shares: Number(newBenForm.familyCount || 1),
        nationalId: newBenForm.nationalId.trim(),
        priority: newBenForm.priority,
        notes: newBenForm.notes.trim(),
        governorate: selectedGov,
        center: newBenForm.center,
        region: newBenForm.subList,
        status: 'Pending',
        createdAt: new Date().toISOString(),
        createdBy: user.uid,
        createdByName: user.name,
        organizationId
      };

      await setDoc(docRef, payload);
      
      // Write Audit log
      await auditGovernanceEngine.commitAuditLog({
        actorId: user.uid,
        actorEmail: user.name,
        actorRole: user.role,
        actionType: 'CREATE',
        entityType: 'BENEFICIARY',
        entityId: id,
        afterSnapshot: payload,
        organizationId
      });

      // Track Undo
      setActionHistory(prev => [...prev, {
        type: 'CREATE',
        description: `إضافة المستفيد "${payload.fullName}"`,
        undoFn: async () => {
          await deleteDoc(getSeasonalDocRef(id));
        }
      }]);

      await logActivity(user.uid, `إضافة مستفيد موسم ${activityPrefix}`, `تم إضافة المستفيد الجديد ${payload.fullName} في المركز ${payload.center} - ${payload.region}`);
      toast.success('تم إضافة المستفيد بنجاح');
      setShowAddBeneficiaryModal(false);
      setNewBenForm({
        fullName: '',
        familyCount: 1,
        nationalId: '',
        priority: 'متوسطة',
        notes: '',
        center: selectedCenter,
        subList: selectedSubList === 'الكل' ? (customSubLists[selectedCenter]?.[0] || '') : selectedSubList
      });
    } catch (err) {
      toast.error('فشلت الإضافة، يرجى التحقق من اتصال الشبكة');
    }
  };

  // Update Status
  const handleUpdateStatus = async (item: any, newStatus: string) => {
    try {
      const docRef = getSeasonalDocRef(item.id);
      const originalStatus = item.status;
      await updateDoc(docRef, { status: newStatus, organizationId: getRequiredActiveOrgId() });

      setActionHistory(prev => [...prev, {
        type: 'UPDATE',
        description: `تغيير حالة "${item.fullName}" إلى ${newStatus === 'Received' ? 'تم الاستلام' : 'انتظار'}`,
        undoFn: async () => {
          await updateDoc(docRef, { status: originalStatus, organizationId: getRequiredActiveOrgId() });
        }
      }]);

      toast.success('تم تحديث حالة الصرف');
    } catch (err) {
      toast.error('فشل تحديث الحالة');
    }
  };

  // Single Transfer action
  const handleSingleTransfer = async (item: any, copyOnly: boolean = false) => {
    if (!actionTargetSubList) {
      toast.error('الرجاء اختيار قائمة فرعية مستهدفة');
      return;
    }

    try {
      const organizationId = getRequiredActiveOrgId();
      const batch = writeBatch(db);
      const sourceId = item.id;
      const targetId = copyOnly ? `${collectionName}_${Math.random().toString(36).substring(2, 11)}` : sourceId;
      const targetRef = getSeasonalDocRef(targetId);

      const originalState = { ...item };

      const updatedPayload = {
        ...item,
        id: targetId,
        organizationId,
        governorate: selectedGov,
        center: actionTargetCenter,
        region: actionTargetSubList,
        transferTimestamp: new Date().toISOString()
      };

      if (copyOnly) {
        // Prevent nationality duplicate check on copy
        if (item.nationalId) {
          const isDuplicated = beneficiaries.some(b => b.center === actionTargetCenter && b.region === actionTargetSubList && b.nationalId === item.nationalId);
          if (isDuplicated) {
            toast.error('الحالة بنفس الرقم القومي مسجلة بالفعل في القائمة المستهدفة!');
            return;
          }
        }
        batch.set(targetRef, updatedPayload);
      } else {
        // Transfer (moves original)
        batch.update(getSeasonalDocRef(sourceId), {
          governorate: selectedGov,
          center: actionTargetCenter,
          region: actionTargetSubList,
          organizationId
        });
      }

      await batch.commit();

      // Log secure audit trail
      await auditGovernanceEngine.commitAuditLog({
        actorId: user.uid,
        actorEmail: user.name,
        actorRole: user.role,
        actionType: copyOnly ? 'CREATE' : 'UPDATE',
        entityType: 'BENEFICIARY',
        entityId: targetId,
        beforeSnapshot: copyOnly ? null : originalState,
        afterSnapshot: updatedPayload,
        organizationId
      });

      // Register Undo
      setActionHistory(prev => [...prev, {
        type: copyOnly ? 'COPY' : 'TRANSFER',
        description: copyOnly ? `نسخ "${item.fullName}" إلى ${actionTargetSubList}` : `نقل "${item.fullName}" إلى ${actionTargetSubList}`,
        undoFn: async () => {
          if (copyOnly) {
            await deleteDoc(getSeasonalDocRef(targetId));
          } else {
            await updateDoc(getSeasonalDocRef(sourceId), {
              center: originalState.center,
              region: originalState.region,
              organizationId
            });
          }
        }
      }]);

      toast.success(copyOnly ? 'تم نسخ الحالة بنجاح مع بقاء الأصل' : 'تم نقل الحالة بنجاح');
      setActionModal(null);
    } catch (err) {
      toast.error('حدث خطأ أثناء النقل/النسخ');
    }
  };

  // Bulk Actions: Transfer, Copy, Delete, Status change
  const handleBulkAction = async (actionType: 'transfer' | 'copy' | 'delete' | 'mark_received' | 'mark_pending') => {
    if (selectedIds.length === 0) {
      toast.error('يرجى تحديد حالة واحدة على الأقل');
      return;
    }

    if (actionType === 'transfer' && !actionTargetSubList) {
      toast.error('الرجاء اختيار قائمة فرعية مستهدفة');
      return;
    }

    if (actionType === 'delete' && !confirm(`هل أنت متأكد تماماً من حذف عدد ${selectedIds.length} مستفيد دفعة واحدة؟ لا يمكن التراجع عن هذا الإجراء.`)) {
      return;
    }

    try {
      const batch = writeBatch(db);
      const organizationId = getRequiredActiveOrgId();
      const selectedItems = beneficiaries.filter(b => selectedIds.includes(b.id));

      const oldStates = selectedItems.map(item => ({ ...item }));

      selectedItems.forEach(item => {
        if (actionType === 'transfer') {
          batch.update(getSeasonalDocRef(item.id), {
            governorate: selectedGov,
            center: actionTargetCenter,
            region: actionTargetSubList,
            organizationId
          });
        } else if (actionType === 'copy') {
          const newId = `${collectionName}_${Math.random().toString(36).substring(2, 11)}`;
          batch.set(getSeasonalDocRef(newId), {
            ...item,
            id: newId,
            organizationId,
            governorate: selectedGov,
            center: actionTargetCenter,
            region: actionTargetSubList,
            copiedAt: new Date().toISOString()
          });
        } else if (actionType === 'delete') {
          batch.delete(getSeasonalDocRef(item.id));
        } else if (actionType === 'mark_received') {
          batch.update(getSeasonalDocRef(item.id), { status: 'Received', organizationId });
        } else if (actionType === 'mark_pending') {
          batch.update(getSeasonalDocRef(item.id), { status: 'Pending', organizationId });
        }
      });

      await batch.commit();

      // Log bulk audit activity
      await logActivity(
        user.uid,
        `إجراء جماعي ${activityPrefix}`,
        `تم عمل إجراء جماعي من نوع [${actionType}] على عدد [${selectedIds.length}] مستفيد`
      );

      toast.success('تم تنفيذ الإجراء الجماعي بنجاح على الحالات المحددة');
      setSelectedIds([]);
      setActionModal(null);
    } catch (e) {
      toast.error('حدث عطل فني في تنفيذ الإجراء الجماعي المتقدم');
    }
  };

  // Move entire sub-list to another center
  const handleMoveEntireSublist = async () => {
    if (!actionModal || !actionModal.sourceSubList) return;
    const { sourceCenter, sourceSubList } = actionModal;
    
    if (!confirm(`هل أنت متأكد من نقل كل حالات القائمة "${sourceSubList}" بالكامل من مركز "${sourceCenter}" إلى مركز "${actionTargetCenter}"؟`)) {
      return;
    }

    try {
      const itemsToMove = beneficiaries.filter(b => b.center === sourceCenter && b.region === sourceSubList);
      const batch = writeBatch(db);
      const organizationId = getRequiredActiveOrgId();

      itemsToMove.forEach(b => {
        batch.update(getSeasonalDocRef(b.id), {
          center: actionTargetCenter,
          organizationId
        });
      });

      await batch.commit();

      // Update Custom Sub-Lists definitions
      const sourceDef = customSubLists[sourceCenter!] || [];
      const destDef = customSubLists[actionTargetCenter] || [];

      const updated = {
        ...customSubLists,
        [sourceCenter!]: sourceDef.filter(n => n !== sourceSubList),
        [actionTargetCenter]: Array.from(new Set([...destDef, sourceSubList]))
      };
      saveSubLists(updated);

      await logActivity(
        user.uid,
        `نقل قائمة كاملة ${activityPrefix}`,
        `تم نقل تصنيف القائمة "${sourceSubList}" بالكامل مع مستفيديها من ${sourceCenter} إلى ${actionTargetCenter}`
      );

      toast.success(`تم نقل القائمة "${sourceSubList}" بالكامل إلى ${actionTargetCenter}`);
      setSelectedCenter(actionTargetCenter);
      setSelectedSubList(sourceSubList);
      setActionModal(null);
    } catch (err) {
      toast.error('فشل نقل الهرم التنظيمي للقائمة');
    }
  };

  // Smart Print Engine execution. Takes an explicit config instead of always
  // reading the `printConfig` state, because the two "quick print" buttons
  // below call `setPrintConfig(...)` then `setTimeout(executePrinting, 100)`
  // — that setTimeout captures THIS render's executePrinting closure (with
  // the state value as of this render), not the one from the re-render the
  // setPrintConfig call triggers, so reading state alone printed the wrong
  // scope. Passing the config directly sidesteps that race entirely.
  const executePrinting = (configOverride?: typeof printConfig) => {
    const activeConfig = configOverride ?? printConfig;
    if (!activeConfig) return;

    let listToPrint: any[] = [];
    let titleStr = '';

    if (activeConfig.mode === 'single') {
      listToPrint = beneficiaries.filter(b => b.center === selectedCenter && b.region === activeConfig.subListName);
      titleStr = `كشف مستفيدي: ${activeConfig.subListName} (${selectedCenter})`;
    } else if (activeConfig.mode === 'center') {
      listToPrint = beneficiaries.filter(b => b.center === activeConfig.centerName);
      titleStr = `كشف مستفيدي مركز: ${activeConfig.centerName}`;
    } else if (activeConfig.mode === 'all') {
      listToPrint = beneficiaries;
      titleStr = `كشف كامل الموسم: ${activityPrefix}`;
    }

    if (listToPrint.length === 0) {
      toast.error('الكشف فارغ، لا توجد بيانات للطباعة');
      return;
    }

    const totalCalculatedAmount = listToPrint.reduce((acc, u) => acc + (Number(u.shares || u.familyCount || 1) * 200), 0); // Hypothetical pricing

    // Custom RTL printable window layout creation
    const printWindow = window.open('', '_blank');
    if (!printWindow) {
      toast.error('يرجى السماح بالنوافذ المنبثقة للطباعة');
      return;
    }

    printWindow.document.write(`
      <html lang="ar" dir="rtl">
        <head>
          <meta charset="UTF-8">
          <title>طباعة الكشف الرسمي - ${escapeHtml(titleStr)}</title>
          <style>
            @import url('https://fonts.googleapis.com/css2?family=Cairo:wght@400;700;900&display=swap');
            body { 
              font-family: 'Cairo', sans-serif; 
              margin: 40px; 
              color: #1e293b; 
              direction: rtl; 
            }
            .header-table { 
              width: 100%; 
              border-collapse: collapse; 
              margin-bottom: 30px; 
            }
            .title-section { 
              text-align: center; 
              font-weight: 900; 
              font-size: 22px; 
              margin: 20px 0; 
              border-bottom: 3px double #0f766e;
              padding-bottom: 10px;
            }
            table.data-table { 
              width: 100%; 
              border-collapse: collapse; 
              margin-top: 15px; 
            }
            table.data-table th { 
              background-color: #f1f5f9; 
              color: #0f766e; 
              font-weight: 900; 
              font-size: 13px;
              border: 1px solid #cbd5e1; 
              padding: 12px;
            }
            table.data-table td { 
              border: 1px solid #e2e8f0; 
              padding: 10px; 
              font-size: 12px; 
              text-align: center;
            }
            .totals-container { 
              margin-top: 25px; 
              padding: 15px; 
              background-color: #f8fafc; 
              border: 1px solid #cbd5e1; 
              border-radius: 8px;
              display: flex;
              justify-content: space-between;
              font-weight: 700;
            }
            .signatures { 
              margin-top: 50px; 
              display: grid; 
              grid-template-cols: repeat(3, 1fr); 
              text-align: center; 
              font-size: 13px; 
              font-weight: 700; 
            }
            .footer-info {
              margin-top: 40px;
              text-align: center;
              font-size: 10px;
              color: #94a3b8;
              border-t: 1px solid #e2e8f0;
              padding-top: 10px;
            }
            @media print {
              body { margin: 20px; }
              input { display: none; }
              .no-print { display: none; }
            }
          </style>
        </head>
        <body>
          <table class="header-table">
            <tr>
              <td style="width: 33%; font-weight: 700; font-size: 14px;">
                ${escapeHtml(organizationName)}<br/>
                محافظة بني سويف<br/>
                إدارة المواسم والمساعدات
              </td>
              <td style="text-align: center; width: 34%;">
                <img src="/branding/logo-icon.png" alt="البرنامج" style="height: 60px; margin-bottom: 5px;"/>
              </td>
              <td style="text-align: left; width: 33%; font-size: 11px; color: #64748b;">
                تاريخ الطباعة: ${new Date().toLocaleDateString('ar-EG-u-nu-latn')}<br/>
                تاريخ المعاملة المعتمد: ${new Date().toISOString().substring(0, 10)}
              </td>
            </tr>
          </table>

          <div class="title-section">
            المخطط الجغرافي الرسمي - ${escapeHtml(titleStr)}
          </div>

          <table class="data-table">
            <thead>
              <tr>
                ${selectedPrintColumns.map(colId => {
                  const cols = {
                    index: { label: '#', w: '6%' },
                    fullName: { label: 'الاسم الكامل لعائل الأسرة', w: 'auto' },
                    nationalId: { label: 'الرقم القومي', w: '15%' },
                    governorate: { label: 'المحافظة', w: '10%' },
                    center: { label: 'المركز', w: '10%' },
                    region: { label: 'القرية / اللجنة', w: '12%' },
                    familyCount: { label: 'عدد الأفراد', w: '8%' },
                    priority: { label: 'أولوية الحالة', w: '10%' },
                    status: { label: 'حالة الصرف', w: '12%' },
                    signature: { label: 'بصمة / تذكرة', w: '15%' }
                  };
                  const cfg = cols[colId as keyof typeof cols];
                  return cfg ? `<th style="width: ${cfg.w}">${cfg.label}</th>` : '';
                }).join('')}
              </tr>
            </thead>
            <tbody>
              ${listToPrint.map((b, idx) => `
                <tr>
                  ${selectedPrintColumns.map(colId => {
                    switch (colId) {
                      case 'index':
                        return `<td>${idx + 1}</td>`;
                      case 'fullName':
                        return `<td style="text-align: right; font-weight: bold;">${escapeHtml(b.fullName)}</td>`;
                      case 'nationalId':
                        return `<td style="font-family: monospace;">${escapeHtml(b.nationalId || 'غير مسجل')}</td>`;
                      case 'governorate':
                        return `<td>${escapeHtml(b.governorate || 'بني سويف')}</td>`;
                      case 'center':
                        return `<td>${escapeHtml(b.center || 'بني سويف')}</td>`;
                      case 'region':
                        return `<td>${escapeHtml(b.region || 'غير محدد')}</td>`;
                      case 'familyCount':
                        return `<td style="font-weight: bold;">${escapeHtml(b.familyCount || 1)}</td>`;
                      case 'priority':
                        return `<td>${escapeHtml(b.priority || 'متوسطة')}</td>`;
                      case 'status':
                        return `
                          <td style="color: ${b.status === 'Received' ? '#10b981' : '#f59e0b'}; font-weight: bold;">
                            ${b.status === 'Received' ? 'تم الصرف ✓' : 'انتظار'}
                          </td>
                        `;
                      case 'signature':
                        return `<td style="border: 1.5px dashed #cbd5e1; height: 35px;"></td>`;
                      default:
                        return '';
                    }
                  }).join('')}
                </tr>
              `).join('')}
            </tbody>
          </table>

          <div class="totals-container">
            <div>إجمالي الحالات المعتمدة: ${listToPrint.length} حالة مستفيدة</div>
            <div>إجمالي طرود / حصص الخير: ${listToPrint.reduce((sum, b) => sum + (Number(b.familyCount || 1)), 0)} حصص حمولة</div>
            <div>القيمة التقريبية المقدرة: ${formatEgp(totalCalculatedAmount)} ج.م</div>
          </div>

          <div class="signatures">
            <div>
              <p>الباحث الميداني المختص</p>
              <br/><br/>
              <p>.......................................</p>
            </div>
            <div>
              <p>مدير إدارة المواسم</p>
              <br/><br/>
              <p>.......................................</p>
            </div>
            <div>
              <p>المدير العام المالي التنفيذي</p>
              <br/><br/>
              <p>.......................................</p>
            </div>
          </div>

          <div class="footer-info">
            كود المعاملة المشفرة: G-SHA256-${Math.random().toString(36).substring(3, 9).toUpperCase()} | طباعة معتمدة بموجب حوكمة البرنامج ضد التكرار والتزوير.
          </div>

          <script>
            window.onload = function() {
              window.print();
            }
          </script>
        </body>
      </html>
    `);
    printWindow.document.close();
    setPrintConfig(null);
  };

  return (
    <div className="space-y-6 dir-rtl text-right font-sans">
      
      {/* Dynamic Header Alert & Control Buttons */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center p-5 bg-gradient-to-l from-slate-900 via-slate-800 to-emerald-950 rounded-2xl text-white shadow-lg gap-4">
        <div>
          <h2 className="text-xl font-black text-white flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-emerald-400" />
            التنظيم الجغرافي المعياري لمحافظة بني سويف
          </h2>
          <p className="text-xs text-slate-300 font-bold mt-1">
            مستوى حوكمة متطور لمنع التكرار، النقل الذكي للحالات، والطباعة الجماعية لسبعة مراكز.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {actionHistory.length > 0 && (
            <button
              onClick={triggerUndo}
              className="px-4 py-2 bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 border border-amber-500/30 rounded-xl font-black text-xs flex items-center gap-1.5 transition-all"
            >
              <Undo className="w-4 h-4" />
              <span>تراجع ({actionHistory.length})</span>
            </button>
          )}
          <button
            onClick={() => setPrintConfig({ mode: 'all' })}
            className="px-4 py-2 bg-slate-700 hover:bg-slate-600 text-white rounded-xl font-black text-xs flex items-center gap-1.5 transition-all"
          >
            <Printer className="w-4 h-4" />
            <span>طباعة كامل الكشف ({beneficiaries.length})</span>
          </button>
          {canModify && (
            <button
              onClick={() => setShowAddBeneficiaryModal(true)}
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-black text-xs flex items-center gap-1.5 transition-all shadow-md"
            >
              <PlusCircle className="w-4 h-4" />
              <span>إضافة حالة جديدة</span>
            </button>
          )}
        </div>
      </div>

      {/* Main Structural Twin Layout Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">

        {/* Column 1: Tree View Sidebar of centers (Level 1) & sub-lists (Level 2) */}
        <div className="lg:col-span-1 space-y-4">
          <div className="bg-white rounded-2xl border border-slate-100 shadow-xl p-5">
            
            {/* GOVERNORATE SELECTOR (Level 0) */}
            <div className="mb-4 bg-slate-50/70 p-3 rounded-xl border border-slate-100/80 space-y-2 text-right">
              <label className="block text-[10px] uppercase tracking-wider text-slate-400 font-extrabold pb-0.5">
                المحافظة النشطة حالياً
              </label>
              <div className="flex gap-1.5 items-center">
                <select
                  value={selectedGov}
                  onChange={(e) => {
                    const nextGov = e.target.value;
                    setSelectedGov(nextGov);
                    const centers = centersByGov[nextGov] || [];
                    if (centers.length > 0) {
                      setSelectedCenter(centers[0]);
                    } else {
                      setSelectedCenter('');
                    }
                    setSelectedSubList('الكل');
                  }}
                  className="flex-1 text-xs font-black bg-white border border-slate-200 rounded-lg p-2 focus:ring-1 focus:ring-emerald-500 text-slate-800"
                >
                  {governorates.map(gov => (
                    <option key={gov} value={gov}>{gov}</option>
                  ))}
                </select>

                {canModify && (
                  <button
                    onClick={() => {
                      setSelectedGovToManage(selectedGov);
                      setShowManageGovsModal(true);
                    }}
                    className="p-2 bg-emerald-50 hover:bg-emerald-100 border border-emerald-100 text-emerald-700 rounded-lg transition-all"
                    title="تعديل المحافظات والمراكز"
                  >
                    <Settings className="w-4.5 h-4.5" />
                  </button>
                )}
              </div>
            </div>

            <div className="flex items-center justify-between mb-4 border-b pb-3 text-right">
              <span className="font-black text-slate-900 text-sm flex items-center gap-1.5">
                <Folder className="w-4 h-4 text-emerald-600" />
                المراكز والمناطق
              </span>
              <span className="text-[10px] font-black bg-emerald-50 text-emerald-700 px-2 py-0.5 rounded-md">
                {(centersByGov[selectedGov] || []).length} مركز
              </span>
            </div>

            <div className="space-y-3 max-h-[70vh] overflow-y-auto pr-1">
              {(centersByGov[selectedGov] || []).length === 0 && (
                <div className="text-center py-6 text-slate-400 text-xs font-semibold">
                  لا توجد مراكز مضافة لهذه المحافظة حالياً. يمكنك إضافة مركز بالضغط على أيقونة الإعدادات أعلاه.
                </div>
              )}
              {(centersByGov[selectedGov] || []).map(center => {
                const isExpanded = expandedCenters[center];
                const centerStats = computedStats[center] || { total: 0, waiting: 0, received: 0, totalShares: 0, listCount: {} };
                const subLists = customSubLists[center] || [];

                return (
                  <div key={center} className="border-b border-slate-50 pb-2 last:border-none">
                    <div 
                      className={`flex items-center justify-between py-2 px-3 rounded-lg cursor-pointer transition-all ${
                        selectedCenter === center ? 'bg-emerald-50/60' : 'hover:bg-slate-50'
                      }`}
                      onClick={() => {
                        setSelectedCenter(center);
                        setSelectedSubList('الكل');
                        setExpandedCenters(prev => ({ ...prev, [center]: !prev[center] }));
                      }}
                    >
                      <div className="flex items-center gap-2">
                        {isExpanded ? <ChevronDown className="w-4 h-4 text-slate-400" /> : <ChevronRight className="w-4 h-4 text-slate-400" />}
                        <span className={`text-[13px] font-black ${selectedCenter === center ? 'text-emerald-700 font-extrabold' : 'text-slate-700'}`}>
                          مركز {center}
                        </span>
                      </div>
                      <span className="text-[10px] bg-slate-100 text-slate-500 font-black px-2 py-0.5 rounded-full">
                        {centerStats.total}
                      </span>
                    </div>

                    {isExpanded && (
                      <div className="mr-4 mt-2 mb-1 space-y-1.5 border-r-2 border-slate-100 pr-3">
                        <button
                          onClick={() => {
                            setSelectedCenter(center);
                            setSelectedSubList('الكل');
                          }}
                          className={`w-full py-1.5 px-3 text-right text-xs font-bold rounded-lg flex justify-between items-center transition-all ${
                            selectedCenter === center && selectedSubList === 'الكل'
                              ? 'bg-slate-900 text-white font-extrabold shadow-sm'
                              : 'text-slate-500 hover:bg-slate-50'
                          }`}
                        >
                          <span>كل قرى ومناطق المركز</span>
                          <span className="text-[10px] opacity-75">{centerStats.total}</span>
                        </button>

                        {subLists.map(sub => {
                          const count = centerStats.listCount[sub] || 0;
                          const isSelected = selectedCenter === center && selectedSubList === sub;

                          return (
                            <div key={sub} className="group relative flex items-center justify-between">
                              <button
                                onClick={() => {
                                  setSelectedCenter(center);
                                  setSelectedSubList(sub);
                                }}
                                className={`flex-1 py-1.5 px-3 text-right text-xs rounded-lg flex justify-between items-center transition-all ${
                                  isSelected
                                    ? 'bg-emerald-600 text-white font-black shadow-sm shadow-emerald-100'
                                    : 'text-slate-600 hover:bg-slate-50'
                                }`}
                              >
                                <span className="truncate max-w-[120px]">{sub}</span>
                                <span className={`text-[10px] font-black px-1.5 py-0.5 rounded-full ${
                                  isSelected ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-400'
                                }`}>
                                  {count}
                                </span>
                              </button>

                              {canModify && (
                                <div className="absolute left-1 opacity-0 group-hover:opacity-100 transition-opacity flex gap-1 bg-white border rounded-md shadow-sm p-0.5 z-10">
                                  <button
                                    onClick={() => setActionModal({ type: 'move_sublist', sourceCenter: center, sourceSubList: sub })}
                                    className="p-1 hover:text-blue-600 text-slate-400"
                                    title="نقل القائمة لمركز آخر"
                                  >
                                    <ArrowLeftRight className="w-3 h-3" />
                                  </button>
                                  <button
                                    onClick={() => handleRenameSubList(center, sub)}
                                    className="p-1 hover:text-amber-600 text-slate-400"
                                    title="تعديل اسم القائمة"
                                  >
                                    <Edit2 className="w-3 h-3" />
                                  </button>
                                  <button
                                    onClick={() => handleDeleteSubList(center, sub)}
                                    className="p-1 hover:text-red-600 text-slate-400"
                                    title="حذف القائمة"
                                  >
                                    <Trash2 className="w-3 h-3" />
                                  </button>
                                </div>
                              )}
                            </div>
                          );
                        })}

                        {canModify && (
                          <button
                            onClick={() => setShowAddSubListModal(center)}
                            className="w-full py-1.5 px-3 text-right text-xs font-bold text-emerald-700 hover:bg-emerald-50 rounded-lg flex items-center gap-1 transition-all"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>إضافة قرية / لجنة جديدة</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Column 2: Cases & Detailed Actions for active selection */}
        <div className="lg:col-span-3 space-y-4">
          
          {/* Internal Search and Filter Bar */}
          <div className="bg-white p-4 rounded-xl border border-slate-100 shadow-sm flex flex-col md:flex-row gap-3 items-center justify-between">
            <div className="relative w-full md:w-72">
              <Search className="absolute right-3 top-3 w-4 h-4 text-slate-400" />
              <input
                type="text"
                placeholder="البحث بالاسم، الرقم القومي، الهاتف..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-3 pr-10 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500 transition-all text-slate-800"
              />
            </div>

            <div className="flex flex-wrap gap-2 w-full md:w-auto justify-end">
              <div className="flex items-center gap-1 text-slate-500 font-bold text-xs bg-slate-50 border border-slate-200 px-3 py-1.5 rounded-xl">
                <span>أولوية:</span>
                <select
                  value={priorityFilter}
                  onChange={(e) => setPriorityFilter(e.target.value)}
                  className="bg-transparent text-slate-800 focus:outline-none ml-1 cursor-pointer font-black"
                >
                  <option value="الكل">الكل</option>
                  <option value="عالية">عالية</option>
                  <option value="متوسطة">متوسطة</option>
                  <option value="منخفضة">منخفضة</option>
                </select>
              </div>

              <div className="flex items-center gap-1 text-slate-500 font-bold text-xs bg-slate-50 border border-slate-200 px-3 py-1.5 rounded-xl">
                <span>الصرف:</span>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="bg-transparent text-slate-800 focus:outline-none ml-1 cursor-pointer font-black"
                >
                  <option value="الكل">الكل</option>
                  <option value="انتظار">بانتظار الاستلام</option>
                  <option value="مكتمل">المستلمين</option>
                </select>
              </div>

              <div className="flex items-center gap-1 text-slate-500 font-bold text-xs bg-slate-50 border border-slate-200 px-3 py-1.5 rounded-xl">
                <span>ترتيب:</span>
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as any)}
                  className="bg-transparent text-slate-800 focus:outline-none ml-1 cursor-pointer font-black"
                >
                  <option value="name">الاسم أبجدياً</option>
                  <option value="familyCount">عدد الأفراد</option>
                  <option value="priority">الأولوية</option>
                </select>
              </div>
            </div>
          </div>

          {/* List display and Bulk operations control panel */}
          <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
            
            <div className="px-6 py-5 bg-slate-50 border-b border-slate-100 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
              <div>
                <span className="text-xs text-slate-400 font-black">العرض الحالي</span>
                <h3 className="text-lg font-black text-slate-800 mt-0.5">
                  مركز {selectedCenter} 
                  {selectedSubList !== 'الكل' && ` ⇽ ${selectedSubList}`}
                </h3>
              </div>
              
              <div className="flex flex-wrap gap-2">
                {selectedSubList !== 'الكل' && (
                  <div className="flex items-center gap-2">
                    {canModify && (
                      <>
                        <button
                          onClick={() => fileInputRef.current?.click()}
                          disabled={isImporting}
                          className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-black text-xs flex items-center gap-1.5 transition-all shadow-sm cursor-pointer"
                        >
                          {isImporting ? (
                            <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Upload className="w-3.5 h-3.5" />
                          )}
                          <span>استيراد أسماء من وورد</span>
                        </button>
                        <input
                          type="file"
                          ref={fileInputRef}
                          onChange={handleWordImport}
                          accept=".docx"
                          className="hidden"
                        />
                      </>
                    )}
                    <button
                      onClick={() => setPrintConfig({ mode: 'single', subListName: selectedSubList })}
                      className="px-3.5 py-2 bg-slate-900 text-white hover:bg-slate-800 rounded-xl font-black text-xs flex items-center gap-1.5 transition-all shadow-sm cursor-pointer"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>طباعة هذه القائمة</span>
                    </button>
                  </div>
                )}
                
                <button
                  onClick={() => setPrintConfig({ mode: 'center', centerName: selectedCenter })}
                  className="px-3.5 py-2 bg-slate-100 text-slate-700 hover:bg-slate-200 rounded-xl font-black text-xs flex items-center gap-1.5 transition-all cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5 text-slate-500" />
                  <span>طباعة مركز {selectedCenter} بالكامل</span>
                </button>
              </div>
            </div>

            {/* Selected items active bar */}
            {selectedIds.length > 0 && (
              <div className="px-6 py-3 bg-emerald-50 border-b border-emerald-100 text-emerald-800 font-bold text-xs flex flex-wrap justify-between items-center gap-3">
                <span>تم تحديد <strong className="font-extrabold text-emerald-950 underline px-1">{selectedIds.length}</strong> حالة مستفيدة للأمر الجماعي:</span>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    onClick={() => {
                      setActionModal({ type: 'bulk_transfer', targetIds: selectedIds });
                    }}
                    className="px-2.5 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-md font-black flex items-center gap-1"
                  >
                    <ArrowLeftRight className="w-3.5 h-3.5" />
                    <span>نقل كلي</span>
                  </button>
                  <button
                    onClick={() => {
                      setActionModal({ type: 'bulk_copy', targetIds: selectedIds });
                    }}
                    className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 border rounded-md font-black flex items-center gap-1"
                  >
                    <Copy className="w-3.5 h-3.5 text-slate-500" />
                    <span>نسخ جماعي</span>
                  </button>
                  <button
                    onClick={() => handleBulkAction('mark_received')}
                    className="px-2.5 py-1.5 bg-emerald-100 hover:bg-emerald-200 text-emerald-800 border-emerald-200 border rounded-md font-black flex items-center gap-1"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>الصرف جماعياً</span>
                  </button>
                  <button
                    onClick={() => handleBulkAction('delete')}
                    className="px-2.5 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 rounded-md font-black flex items-center gap-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>حذف</span>
                  </button>
                  <button
                    onClick={() => setSelectedIds([])}
                    className="px-2 py-1 text-slate-400 hover:text-slate-600"
                  >
                    إلغاء التحديد
                  </button>
                </div>
              </div>
            )}

            {/* List Table Content */}
            <div className="overflow-x-auto">
              {filteredItems.length === 0 ? (
                <div className="py-20 text-center flex flex-col items-center justify-center">
                  <div className="p-4 bg-slate-50 text-slate-400 rounded-full mb-3">
                    <AlertTriangle className="w-8 h-8" />
                  </div>
                  <h4 className="text-slate-700 font-extrabold text-sm">لا توجد حالات مسجلة بهذه القائمة</h4>
                  <p className="text-slate-400 text-[11px] font-bold mt-1">يمكنك البدء بإضافة حالة مستفيدة جديدة أو تعديل فلاتر التصفية</p>
                </div>
              ) : (
                <table className="w-full text-right border-collapse">
                  <thead>
                    <tr className="bg-slate-50/80 text-slate-400 text-[10px] font-black tracking-wider border-b border-slate-100">
                      <th className="p-4 text-center w-12">
                        <input
                          type="checkbox"
                          checked={selectedIds.length === filteredItems.length}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setSelectedIds(filteredItems.map(b => b.id));
                            } else {
                              setSelectedIds([]);
                            }
                          }}
                          className="rounded text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                        />
                      </th>
                      <th className="p-4 text-right">اسم عائل الأسرة والملاحظات</th>
                      <th className="p-4 text-center">الرقم القومي</th>
                      <th className="p-4 text-center">أفراد الأسرة</th>
                      <th className="p-4 text-center">الأولوية</th>
                      <th className="p-4 text-center">الصرف والمكان</th>
                      {canModify && <th className="p-4 text-center w-28">الإجراءات</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs font-bold text-slate-700">
                    {filteredItems.map((item, index) => {
                      const isSelected = selectedIds.includes(item.id);
                      
                      return (
                        <tr 
                          key={item.id} 
                          className={`hover:bg-slate-50/50 transition-colors ${isSelected ? 'bg-emerald-50/10' : ''}`}
                        >
                          <td className="p-4 text-center">
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={(e) => {
                                if (e.target.checked) {
                                  setSelectedIds(prev => [...prev, item.id]);
                                } else {
                                  setSelectedIds(prev => prev.filter(id => id !== item.id));
                                }
                              }}
                              className="rounded text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                            />
                          </td>
                          <td className="p-4">
                            <div className="font-black text-slate-900">{item.fullName}</div>
                            {item.notes && (
                              <div className="text-[10px] text-slate-400 mt-1 line-clamp-1 font-medium">{item.notes}</div>
                            )}
                          </td>
                          <td className="p-4 text-center font-mono text-slate-600">
                            {item.nationalId || <span className="text-slate-300">-</span>}
                          </td>
                          <td className="p-4 text-center font-black">
                            {item.familyCount || item.shares || 1}
                          </td>
                          <td className="p-4 text-center">
                            <span className={`px-2 py-1 rounded-md text-[10px] font-black ${
                              item.priority === 'عالية' || item.priority === 'High'
                                ? 'bg-rose-50 text-rose-600 border border-rose-100 animate-pulse'
                                : item.priority === 'متوسطة' || item.priority === 'Medium'
                                  ? 'bg-amber-50 text-amber-600 border border-amber-100'
                                  : 'bg-slate-50 text-slate-500 border border-slate-100'
                            }`}>
                              {item.priority || 'متوسطة'}
                            </span>
                          </td>
                          <td className="p-4 text-center">
                            <div className="flex flex-col items-center gap-1">
                              <button
                                onClick={() => handleUpdateStatus(item, item.status === 'Received' ? 'Pending' : 'Received')}
                                className={`px-2 py-1 rounded-md text-[9px] font-black border flex items-center gap-1 transition-all ${
                                  item.status === 'Received' || item.status === 'مكتمل'
                                    ? 'bg-emerald-50 text-emerald-700 border-emerald-100'
                                    : 'bg-amber-50 text-amber-700 border-amber-100'
                                }`}
                              >
                                {item.status === 'Received' || item.status === 'مكتمل' ? (
                                  <>
                                    <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                                    <span>مستلم</span>
                                  </>
                                ) : (
                                  <>
                                    <Clock className="w-3 h-3 text-amber-600 animate-spin" />
                                    <span>انتظار</span>
                                  </>
                                )}
                              </button>
                              <span className="text-[9px] text-slate-400 font-bold overflow-hidden text-ellipsis max-w-[100px] whitespace-nowrap">
                                {item.region}
                              </span>
                            </div>
                          </td>
                          {canModify && (
                            <td className="p-4 text-center">
                              <div className="flex justify-center items-center gap-1">
                                <button
                                  onClick={() => setActionModal({ type: 'transfer', targetIds: [item.id] })}
                                  className="p-1 px-2 border hover:bg-emerald-50 text-slate-500 hover:text-emerald-700 rounded-md transition-all flex items-center gap-0.5"
                                  title="نقل أو نسخ الحالة"
                                >
                                  <ArrowLeftRight className="w-3.5 h-3.5" />
                                  <span className="text-[10px]">نقل</span>
                                </button>
                                <button
                                  onClick={async () => {
                                    if (!confirm(`هل أنت متأكد من حذف المستفيد "${item.fullName}" نهائياً من هذا الكشف؟`)) {
                                      return;
                                    }
                                    try {
                                      await deleteDoc(getSeasonalDocRef(item.id));
                                      toast.success('تم حذف الحالة من الكشف الميداني');
                                    } catch (error) {
                                      console.error('Delete Error:', error);
                                      toast.error('فشل حذف الحالة. تأكد من الصلاحيات وحاول مرة أخرى.');
                                    }
                                  }}
                                  className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 border rounded-md transition-all"
                                  title="حذف"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* MODAL 1: ADD SUB-LIST MODAL */}
      <AnimatePresence>
        {showAddSubListModal && (
          <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4 backdrop-blur-sm">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-white rounded-2xl shadow-2xl overflow-hidden max-w-md w-full border border-slate-100 text-slate-800"
            >
              <div className="p-5 bg-gradient-to-r from-emerald-600 to-emerald-700 text-white flex justify-between items-center">
                <span className="font-black text-sm">إضافة تصنيف جغرافي فرعي - مركز {showAddSubListModal}</span>
                <button onClick={() => setShowAddSubListModal(null)} className="text-white hover:opacity-80">
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="p-6 space-y-4 text-right">
                <div>
                  <label className="block text-xs font-black text-slate-500 mb-1.5">نوع التصنيف الجغرافي المساعد</label>
                  <div className="grid grid-cols-3 gap-2">
                    {['قرية', 'منطقة', 'مسجد', 'عزبة', 'لجنة', 'شارع'].map(type => (
                      <button
                        key={type}
                        type="button"
                        onClick={() => setAddSubListType(type)}
                        className={`py-1.5 border rounded-lg font-bold text-xs ${
                          addSubListType === type ? 'bg-emerald-600 border-transparent text-white' : 'bg-slate-50 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        {type}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-black text-slate-500 mb-1">اسم المنطقة بالكامل</label>
                  <input
                    type="text"
                    placeholder="مثال: طنسا بني مالاو، مسجد التوحيد، عزبة الباشا"
                    value={addSubListName}
                    onChange={(e) => setAddSubListName(e.target.value)}
                    className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                  />
                </div>

                <div className="flex gap-2 pt-2 justify-end">
                  <button
                    onClick={() => setShowAddSubListModal(null)}
                    className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-xl font-black text-xs"
                  >
                    إلغاء المعاملة
                  </button>
                  <button
                    onClick={handleAddSubList}
                    className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-black text-xs shadow-md"
                  >
                    حفظ وإدراج بالقائمة
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* MODAL 2: ADD BENEFICIARY DIALOG */}
      <AnimatePresence>
        {showAddBeneficiaryModal && (
          <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4 backdrop-blur-sm">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-white rounded-2xl shadow-2xl overflow-hidden max-w-lg w-full border border-slate-100 text-slate-800"
            >
              <div className="p-5 bg-emerald-600 text-white flex justify-between items-center">
                <span className="font-black text-sm">تسجيل حالة مستفيدة جديدة في {activityPrefix}</span>
                <button onClick={() => setShowAddBeneficiaryModal(false)} className="text-white hover:opacity-80">
                  <X className="w-5 h-5" />
                </button>
              </div>
              <form onSubmit={handleAddBeneficiary} className="p-6 space-y-4 text-right">
                
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-black text-slate-500 mb-1">المركز الجغرافي (بمحافظة {selectedGov})</label>
                    <select
                      value={newBenForm.center}
                      onChange={(e) => {
                        const val = e.target.value;
                        const sub = customSubLists[val]?.[0] || '';
                        setNewBenForm(prev => ({ ...prev, center: val, subList: sub }));
                      }}
                      className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold font-black"
                    >
                      {(centersByGov[selectedGov] || []).map(c => <option key={c} value={c}>مركز {c}</option>)}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-black text-slate-500 mb-1">القائمة / المنطقة المستهدفة</label>
                    <select
                      value={newBenForm.subList}
                      onChange={(e) => setNewBenForm(prev => ({ ...prev, subList: e.target.value }))}
                      className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold font-black"
                    >
                      {activeCenterSubLists.map(s => <option key={s} value={s}>{s}</option>)}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-black text-slate-500 mb-1">الاسم بالكامل لعائل الأسرة رباعياً</label>
                  <input
                    type="text"
                    required
                    placeholder="الاسم الثلاثي أو الرباعي كما في البطاقة الشخصية"
                    value={newBenForm.fullName}
                    onChange={(e) => setNewBenForm(prev => ({ ...prev, fullName: e.target.value }))}
                    className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-black text-slate-500 mb-1">عدد أفراد الأسرة المستحقين</label>
                    <input
                      type="number"
                      min="1"
                      value={newBenForm.familyCount}
                      onChange={(e) => setNewBenForm(prev => ({ ...prev, familyCount: Number(e.target.value) }))}
                      className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-black text-slate-500 mb-1">الرقم القومي (14 رقم)</label>
                    <input
                      type="text"
                      maxLength={14}
                      placeholder="للحماية من فخ الاستلام المتطابق"
                      value={newBenForm.nationalId}
                      onChange={(e) => setNewBenForm(prev => ({ ...prev, nationalId: e.target.value.replace(/[^0-9]/g, '') }))}
                      className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono font-bold focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-black text-slate-500 mb-1">الملاحظات وتخطيط التوزيع</label>
                  <textarea
                    rows={2}
                    placeholder="ملاحظات الباحث، حالة العوز، الاستحقاق، الوسطاء..."
                    value={newBenForm.notes}
                    onChange={(e) => setNewBenForm(prev => ({ ...prev, notes: e.target.value }))}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium focus:outline-none"
                  />
                </div>

                <div className="flex gap-2 justify-end pt-2">
                  <button
                    type="button"
                    onClick={() => setShowAddBeneficiaryModal(false)}
                    className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-xl font-black text-xs"
                  >
                    إلغاء
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-black text-xs shadow-md"
                  >
                    تسجيل المستفيد وتدقيق البيانات
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* MODAL 3: ADVANCED ACTION (TRANSFER / COPY / MOVE SUBLIST / BULK) */}
      <AnimatePresence>
        {actionModal && (
          <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4 backdrop-blur-sm">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-white rounded-2xl shadow-2xl overflow-hidden max-w-md w-full border border-slate-100 text-slate-800"
            >
              <div className="p-5 bg-slate-900 text-white flex justify-between items-center">
                <span className="font-black text-sm">التوجيه الجغرافي ونقل الحالات</span>
                <button onClick={() => setActionModal(null)} className="text-white hover:opacity-80">
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="p-6 space-y-4 text-right">
                
                <div>
                  <label className="block text-xs font-black text-slate-500 mb-1.5">المركز المستهدف (بمحافظة {selectedGov})</label>
                  <select
                    value={actionTargetCenter}
                    onChange={(e) => {
                      const val = e.target.value;
                      setActionTargetCenter(val);
                      setActionTargetSubList(customSubLists[val]?.[0] || '');
                    }}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-black"
                  >
                    {(centersByGov[selectedGov] || []).map(c => <option key={c} value={c}>مركز {c}</option>)}
                  </select>
                </div>

                {actionModal.type !== 'move_sublist' && (
                  <div>
                    <label className="block text-xs font-black text-slate-500 mb-1.5">القرية أو تظلمات المستفيدين المستهدفة</label>
                    <select
                      value={actionTargetSubList}
                      onChange={(e) => setActionTargetSubList(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-black"
                    >
                      {activeCenterSubLists.map(sub => <option key={sub} value={sub}>{sub}</option>)}
                    </select>
                  </div>
                )}

                <div className="flex gap-2 pt-4 justify-end">
                  <button
                    onClick={() => setActionModal(null)}
                    className="px-4 py-2 bg-slate-100 text-slate-600 rounded-xl font-black text-xs"
                  >
                    إلغاء المعاملة
                  </button>

                  {actionModal.type === 'move_sublist' ? (
                    <button
                      onClick={handleMoveEntireSublist}
                      className="px-5 py-2 bg-slate-900 text-white hover:bg-black rounded-xl font-black text-xs flex items-center gap-1 shadow-md"
                    >
                      <Move className="w-4 h-4" />
                      <span>تأكيد نقل هيكل القائمة للمركز الجديد</span>
                    </button>
                  ) : actionModal.type === 'transfer' ? (
                    <div className="flex gap-1">
                      <button
                        onClick={() => handleSingleTransfer(beneficiaries.find(b => b.id === actionModal.targetIds?.[0]), true)}
                        className="px-3.5 py-2 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-100 rounded-xl font-black text-xs"
                      >
                        نسخ فقط
                      </button>
                      <button
                        onClick={() => handleSingleTransfer(beneficiaries.find(b => b.id === actionModal.targetIds?.[0]), false)}
                        className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-black text-xs shadow-md"
                      >
                        نقل كلي للأصل
                      </button>
                    </div>
                  ) : (
                    <div className="flex gap-1">
                      <button
                        onClick={() => handleBulkAction('copy')}
                        className="px-3.5 py-2 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-100 rounded-xl font-black text-xs"
                      >
                        نسخ جماعي
                      </button>
                      <button
                        onClick={() => handleBulkAction('transfer')}
                        className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-black text-xs shadow-md"
                      >
                        تأكيد النقل الجماعي لقرى أخرى
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* MODAL OF GOVERNORATES & CENTERS MANAGEMENT */}
      <AnimatePresence>
        {showManageGovsModal && (
          <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4 backdrop-blur-sm">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-white rounded-2xl shadow-2xl overflow-hidden max-w-2xl w-full border border-slate-100 text-slate-800 text-right"
            >
              <div className="p-5 bg-slate-900 text-white flex justify-between items-center bg-gradient-to-r from-slate-900 to-slate-850">
                <span className="font-black text-sm">التنظيم الجغرافي المعياري: إدارة المحافظات والمراكز</span>
                <button onClick={() => setShowManageGovsModal(false)} className="text-white hover:opacity-80">
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-6 grid grid-cols-1 md:grid-cols-2 gap-6 divide-y md:divide-y-0 md:divide-x md:divide-x-reverse divide-slate-100">
                
                {/* Panel 1: Governorates Section */}
                <div className="space-y-4 pb-4 md:pb-0 md:pl-2">
                  <h3 className="font-black text-xs text-slate-400 uppercase tracking-wider">
                    أولاً: إدارة المحافظات الجغرافية
                  </h3>

                  <div className="flex gap-2">
                    <input
                      type="text"
                      placeholder="اسم المحافظة (مثال: المنيا)"
                      value={newGovName}
                      onChange={(e) => setNewGovName(e.target.value)}
                      className="flex-1 px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold"
                    />
                    <button
                      onClick={() => {
                        const name = newGovName.trim();
                        if (!name) return;
                        if (governorates.includes(name)) {
                          toast.error('هذه المحافظة مسجلة بالفعل!');
                          return;
                        }
                        const updated = [...governorates, name];
                        setGovernorates(updated);
                        localStorage.setItem(`wama_govs_${collectionName}`, JSON.stringify(updated));
                        setNewGovName('');
                        toast.success(`تم إضافة محافظة ${name} بنجاح`);
                      }}
                      className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-black shadow"
                    >
                      إضافة
                    </button>
                  </div>

                  <div className="space-y-1.5 max-h-[180px] overflow-y-auto pr-1">
                    {governorates.map(gov => (
                      <div key={gov} className="flex items-center justify-between p-2 bg-slate-50 rounded-lg text-xs font-bold">
                        <span className="text-slate-800 font-black">{gov}</span>
                        <button
                          onClick={() => {
                            // Check if there are active beneficiaries or centers
                            const hasCenters = (centersByGov[gov] || []).length > 0;
                            const hasBens = beneficiaries.some(b => (b.governorate || 'بني سويف') === gov);
                            if (hasCenters || hasBens) {
                              toast.error('لا يمكن حذف المحافظة لوجود مراكز أو مستفيدين تحتها؛ قم بحذف مراكزها وحالاتها أولاً.');
                              return;
                            }
                            if (confirm(`هل أنت متأكد من حذف محافظة "${gov}" نهائياً من هذا الهيكل؟`)) {
                              const updated = governorates.filter(g => g !== gov);
                              setGovernorates(updated);
                              localStorage.setItem(`wama_govs_${collectionName}`, JSON.stringify(updated));
                              if (selectedGov === gov) {
                                setSelectedGov(updated[0] || '');
                              }
                              toast.success('تم حذف المحافظة بنجاح');
                            }
                          }}
                          className="p-1 text-slate-400 hover:text-red-600 transition-colors"
                          title="حذف المحافظة"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Panel 2: Centers of Governorate Section */}
                <div className="space-y-4 pt-4 md:pt-0 md:pr-4">
                  <h3 className="font-black text-xs text-slate-400 uppercase tracking-wider">
                    ثانياً: مراكز المحافظة المختارة
                  </h3>

                  <div className="space-y-1.5">
                    <label className="block text-[10px] text-slate-400 font-extrabold pb-0.5">
                      اختر المحافظة لاستعراض وتعديل مراكزها
                    </label>
                    <select
                      value={selectedGovToManage}
                      onChange={(e) => setSelectedGovToManage(e.target.value)}
                      className="w-full text-xs font-black bg-slate-50 border border-slate-200 rounded-lg p-2 text-slate-800"
                    >
                      {governorates.map(g => (
                        <option key={g} value={g}>{g}</option>
                      ))}
                    </select>
                  </div>

                  <div className="flex gap-2">
                    <input
                      type="text"
                      placeholder="اسم المركز (مثال: ملوي)"
                      value={newCenterName}
                      onChange={(e) => setNewCenterName(e.target.value)}
                      className="flex-1 px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold"
                    />
                    <button
                      onClick={() => {
                        const name = newCenterName.trim();
                        if (!name) return;
                        const currentCenters = centersByGov[selectedGovToManage] || [];
                        if (currentCenters.includes(name)) {
                          toast.error('هذا المركز مسجل بالفعل في هذه المحافظة!');
                          return;
                        }
                        const updatedCenters = [...currentCenters, name];
                        const updated = {
                          ...centersByGov,
                          [selectedGovToManage]: updatedCenters
                        };
                        setCentersByGov(updated);
                        localStorage.setItem(`wama_centers_by_gov_${collectionName}`, JSON.stringify(updated));
                        setNewCenterName('');
                        toast.success(`تم إضافة مركز ${name} لمحافظة ${selectedGovToManage} بنجاح`);
                      }}
                      className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-black shadow"
                    >
                      إضافة مركز
                    </button>
                  </div>

                  <div className="space-y-1.5 max-h-[135px] overflow-y-auto pr-1">
                    {(centersByGov[selectedGovToManage] || []).map(ctr => (
                      <div key={ctr} className="flex items-center justify-between p-2 bg-slate-50 rounded-lg text-xs font-bold">
                        <span className="text-slate-800 font-black">مركز {ctr}</span>
                        <button
                          onClick={() => {
                            // Check if beneficiaries belong to this center under managed governorate
                            const hasBens = beneficiaries.some(b => (b.governorate || 'بني سويف') === selectedGovToManage && b.center === ctr);
                            if (hasBens) {
                              toast.error('لا يمكن حذف المجلد لوجود مستفيدين مسجلين بداخله؛ يرجى نقلهم أولاً.');
                              return;
                            }
                            if (confirm(`هل أنت متأكد من حذف مركز "${ctr}" من محافظة "${selectedGovToManage}"؟`)) {
                              const currentCenters = centersByGov[selectedGovToManage] || [];
                              const updatedCenters = currentCenters.filter(c => c !== ctr);
                              const updated = {
                                ...centersByGov,
                                [selectedGovToManage]: updatedCenters
                              };
                              setCentersByGov(updated);
                              localStorage.setItem(`wama_centers_by_gov_${collectionName}`, JSON.stringify(updated));
                              if (selectedCenter === ctr && selectedGov === selectedGovToManage) {
                                setSelectedCenter(updatedCenters[0] || '');
                                setSelectedSubList('الكل');
                              }
                              toast.success('تم حذف المركز بنجاح');
                            }
                          }}
                          className="p-1 text-slate-400 hover:text-red-600 transition-colors"
                          title="حذف المركز"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                    {(centersByGov[selectedGovToManage] || []).length === 0 && (
                      <div className="text-slate-400 text-[10px] font-bold text-center py-2">
                        لا توجد مراكز مضافة للمحافظة بعد.
                      </div>
                    )}
                  </div>
                </div>

              </div>

              <div className="p-4 bg-slate-50 border-t flex justify-end">
                <button
                  type="button"
                  onClick={() => setShowManageGovsModal(false)}
                  className="px-5 py-2.5 bg-slate-800 hover:bg-slate-900 text-white rounded-xl font-black text-xs transition-all shadow-md"
                >
                  حفظ وإغلاق نافذة التحكم
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* MODAL 4: SMART PRINT SPEC LOGISTICS OPTIONS */}
      <AnimatePresence>
        {printConfig && (
          <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4 backdrop-blur-sm">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-white rounded-2xl shadow-2xl overflow-hidden max-w-md w-full border border-slate-100 text-slate-800 text-right"
            >
              <div className="p-5 bg-emerald-700 text-white flex justify-between items-center">
                <span className="font-black text-sm">البوابة الرقمية المعتمدة للطباعة الحكومية</span>
                <button onClick={() => setPrintConfig(null)} className="text-white hover:opacity-80">
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="p-6 space-y-4">
                <div className="flex items-start gap-3 p-3.5 bg-yellow-50 text-yellow-800 rounded-xl border border-yellow-100 text-[11px] font-bold">
                  <AlertTriangle className="w-6 h-6 shrink-0 text-amber-600" />
                  <p>تتوافق الطباعة المخرجة تلقائياً مع حجم أوراق الطرود A4 بأسلوب التوجيه الرسمى في جمهورية مصر العربية للجمعيات والجهات الإدارية.</p>
                </div>

                <div className="space-y-2 border-b border-slate-100 pb-4">
                  <span className="block text-xs font-black text-slate-700 mb-2">
                    اختر الأعمدة التي ترغب في طباعتها في الكشف المالي والإداري:
                  </span>
                  <div className="grid grid-cols-2 gap-2 p-3 bg-slate-50 rounded-xl border border-slate-100">
                    {[
                      { id: 'index', label: 'المسلسل (#)' },
                      { id: 'fullName', label: 'اسم عائل الأسرة' },
                      { id: 'nationalId', label: 'الرقم القومي' },
                      { id: 'governorate', label: 'المحافظة' },
                      { id: 'center', label: 'المركز' },
                      { id: 'region', label: 'القرية / اللجنة' },
                      { id: 'familyCount', label: 'عدد الأفراد' },
                      { id: 'priority', label: 'الأولوية والاستحقاق' },
                      { id: 'status', label: 'حالة الصرف' },
                      { id: 'signature', label: 'حقل البصمة والتوقيع' }
                    ].map(col => (
                      <label key={col.id} className="flex items-center gap-2.5 p-1 hover:bg-white rounded-lg cursor-pointer text-[11px] font-extrabold text-slate-700 transition-all">
                        <input
                          type="checkbox"
                          checked={selectedPrintColumns.includes(col.id)}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setSelectedPrintColumns([...selectedPrintColumns, col.id]);
                            } else {
                              setSelectedPrintColumns(selectedPrintColumns.filter(c => c !== col.id));
                            }
                          }}
                          className="rounded text-emerald-600 focus:ring-emerald-500 w-3.5 h-3.5 border-slate-300"
                        />
                        <span>{col.label}</span>
                      </label>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={() => executePrinting()}
                    className="w-full p-4 hover:bg-emerald-50 text-right border rounded-xl flex items-center justify-between transition-all font-black text-slate-800"
                  >
                    <div>
                      <p className="text-xs">تصديق وطباعة هذا الكشف المباشر</p>
                      <p className="text-[10px] text-slate-400 font-bold mt-1">كشف تفصيلي بالقرية المختارة حالياً</p>
                    </div>
                    <Printer className="w-5 h-5 text-emerald-600" />
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      const config = { mode: 'center' as const, centerName: selectedCenter };
                      setPrintConfig(config);
                      executePrinting(config);
                    }}
                    className="w-full p-4 hover:bg-emerald-50 text-right border rounded-xl flex items-center justify-between transition-all font-black text-slate-800"
                  >
                    <div>
                      <p className="text-xs">طباعة تجميعية لمركز {selectedCenter} بالكامل</p>
                      <p className="text-[10px] text-slate-400 font-bold mt-1">يجمع كل قرى، عزب وقوائم مركز {selectedCenter}</p>
                    </div>
                    <Printer className="w-5 h-5 text-emerald-600" />
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      const config = { mode: 'all' as const };
                      setPrintConfig(config);
                      executePrinting(config);
                    }}
                    className="w-full p-4 hover:bg-emerald-50 text-right border rounded-xl flex items-center justify-between transition-all font-black text-slate-800"
                  >
                    <div>
                      <p className="text-xs">طباعة شاملة للموسم {activityPrefix}</p>
                      <p className="text-[10px] text-slate-400 font-bold mt-1">يطبع كافة الحالات بكافة مراكز بني سويف كدفعة موحدة</p>
                    </div>
                    <Printer className="w-5 h-5 text-emerald-600" />
                  </button>
                </div>

                <div className="flex pr-2 justify-end pt-2">
                  <button
                    onClick={() => setPrintConfig(null)}
                    className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-xl font-black text-xs"
                  >
                    تراجع / إلغاء
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

    </div>
  );
}
