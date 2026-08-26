import * as React from 'react';
import { useState, useMemo, useEffect } from 'react';
import {
  Users,
  CheckCircle2,
  Clock,
  Wallet,
  Calendar,
  BarChart3,
  Printer,
  LayoutList
} from 'lucide-react';
import { toast } from 'sonner';
import { motion } from 'framer-motion';
import {
  Beneficiary,
  AidRequest,
  User,
  DocAsset,
  AidStatus,
  AID_CATEGORIES,
  AidItem,
  PERMISSIONS
} from '../../types';
import { logActivity } from '../../firebase';
import { useOrganization } from '../dashboard/OrganizationContext';
import { useBeneficiariesData } from '../../modules/store/useBeneficiariesData';
import { useAidRequestsData } from '../../modules/store/useAidRequestsData';
import { BRANDING } from '../../config/branding';
import { formatEgpFromPiasters, readAidValuePiasters } from '../../lib/finance/money';
import { hasPermission } from '../../lib/rbac/uiPermissions';
import { DocumentsManager } from '../../modules/documents/DocumentsManager';
import { PrintOptionsModal } from '../modals/PrintOptionsModal';
import { getMappedAxis, getRequestTotal, formatDate } from '../../lib/utils';
import {
  shouldAutoExcludePolicyAxis
} from '../../constants/deprecatedPolicyAxes';
import {
  customAxesStorageKey,
  hiddenAxesStorageKey,
  readStoredCustomAxes,
  readStoredHiddenAxes
} from '../../lib/policy/programAxes';
import { EligibilityManager } from './EligibilityManager';
import { ContactManager } from './ContactManager';
import { TextPromptModal } from '../shared/TextPromptModal';
import { ConfirmModal } from '../shared/ConfirmModal';

type AxisPromptState =
  | { mode: 'add' }
  | { mode: 'edit'; axis: string }
  | null;

type DeleteAxisConfirmState = {
  axis: string;
  mode: 'delete' | 'hide';
} | null;

const AdministrativeStructure = React.lazy(() =>
  import('../AdministrativeStructure').then((m) => ({ default: m.AdministrativeStructure }))
);

export function PolicyContent({ type, beneficiaries, requests, user, documents, theme = 'emerald' }: { type: string, beneficiaries: Beneficiary[], requests: AidRequest[], user: User, documents: DocAsset[], theme?: string }) {
  const { activeOrgId } = useOrganization();
  useBeneficiariesData(activeOrgId);
  useAidRequestsData(activeOrgId);
  const [dateFilter, setDateFilter] = useState({
    start: '',
    end: ''
  });
  const [customAxes, setCustomAxes] = useState<string[]>(() => readStoredCustomAxes(activeOrgId));
  const [hiddenAxes, setHiddenAxes] = useState<string[]>(() => readStoredHiddenAxes(activeOrgId));
  const [axisPrompt, setAxisPrompt] = useState<AxisPromptState>(null);
  const [deleteConfirm, setDeleteConfirm] = useState<DeleteAxisConfirmState>(null);

  useEffect(() => {
    setCustomAxes(readStoredCustomAxes(activeOrgId));
    setHiddenAxes(readStoredHiddenAxes(activeOrgId));
  }, [activeOrgId]);
  const policies: { [key: string]: { title: string, content: string } } = {
    'policy-law': { title: 'قانون البرامج واللوائح الإدارية', content: `هذا القسم يحتوي على اللائحة التنفيذية المنظمة لبرامج ومحاور الرعاية والمساعدات الإنسانية ضمن ${BRANDING.organizationNameAr}.` },
    'policy-statute': { title: 'النظام الأساسي للبرنامج', content: 'النظام الأساسي المعتمد للبرنامج والذي يحدد أهدافه، أغراضه، شروط الانضمام، واختصاصات الكادر التنفيذي والإدارة التنفيذية.' },
    'policy-structure': { title: 'الهيكل التنظيمي والإداري المتكامل والمسار الإجرائي', content: 'يوضح هذا القسم اللائحة التنظيمية المعتمدة للمناصب والوظائف، قنوات التبعية والاتصال، ودورة حياة معالجة الملفات والمساعدات الإنسانية من الميدان حتى الصرف الصندوقي.' },
    'policy-rules': { title: 'قواعد وشروط الاستحقاق للبرنامج', content: 'يعتمد البرنامج معايير دقيقة للاستحقاق تشمل: البحث الاجتماعي الميداني المتقدم، إثبات الدخل الفعلي، الحالة الصحية، وعدد أفراد الأسرة، لضمان وصول الدعم لمستحقيه.' },
    'policy-programs': { 
      title: 'برامج ومحاور الدعم والتمكين', 
      content: `يعمل البرنامج من خلال المحاور والبرامج التنفيذية التالية:
1. التعليم: دعم الطلاب والمصروفات الدراسية.
2. العلاج والحالات الصحية: توفير الأدوية والعمليات الجراحية.
3. دعم الزواج: دعم المقبلين على الزواج.
4. تهيئة المسكن: ترميم المنازل والأسقف والمياه.
5. المشاريع الصغيرة: تمويل المشاريع المتناهية الصغر.
6. الغارمين والغارمات: سداد ديون الغارمين.
7. الدخل الثابت: كفالات نقدية ودعم معيشي للأسر.
8. المساعدات الموسمية: لحوم موسم عيد الأضحى، وإعانات الشتاء.` 
    },
    'policy-minutes': { title: 'محاضر اجتماعات وقرارات إدارة البرنامج', content: 'سجل كامل لقرارات لجان الإدارة والمتابعة والاجتماعات الدورية للبرنامج، موثقة ومعتمدة بالكامل.' },
    'policy-contact': { title: 'المقر ومعلومات التواصل', content: '' }
  };
  const policy = policies[type] || { title: 'غير موجود', content: 'المحتوى غير متوفر حالياً.' };
  const axes = useMemo(() => {
    const axesSet = new Set<string>();
    AID_CATEGORIES.forEach(cat => axesSet.add(getMappedAxis(cat)));
    customAxes.forEach(axis => axesSet.add(getMappedAxis(axis)));
    requests.forEach(r => {
      if (r.aidItems && r.aidItems.length > 0) {
        r.aidItems.forEach(item => {
          if (item.programAxis || item.type) {
            axesSet.add(getMappedAxis(item.programAxis || item.type || ''));
          }
        });
      } else if (r.aidCategory) {
        if (r.aidCategory.includes(' - ')) {
          r.aidCategory.split(' - ').forEach(part => axesSet.add(getMappedAxis(part)));
        } else {
          axesSet.add(getMappedAxis(r.aidCategory));
        }
      }
    });
    return Array.from(axesSet)
      .filter((axis) => !shouldAutoExcludePolicyAxis(axis, customAxes))
      .filter((axis) => !hiddenAxes.some((hidden) => getMappedAxis(hidden) === getMappedAxis(axis)))
      .sort((a, b) => a.localeCompare(b, 'ar'));
  }, [requests, customAxes, hiddenAxes]);
  const saveCustomAxes = (nextAxes: string[]) => {
    const normalizedAxes = Array.from(new Set(nextAxes.map((axis) => axis.trim()).filter(Boolean)));
    setCustomAxes(normalizedAxes);
    if (typeof window !== 'undefined') {
      localStorage.setItem(customAxesStorageKey(activeOrgId), JSON.stringify(normalizedAxes));
    }
  };
  const saveHiddenAxes = (nextAxes: string[]) => {
    const normalizedAxes = Array.from(
      new Set(nextAxes.map((axis) => getMappedAxis(axis)).filter(Boolean))
    );
    setHiddenAxes(normalizedAxes);
    if (typeof window !== 'undefined') {
      localStorage.setItem(hiddenAxesStorageKey(activeOrgId), JSON.stringify(normalizedAxes));
    }
  };
  const isCustomAxis = (axis: string) =>
    customAxes.some((item) => getMappedAxis(item) === getMappedAxis(axis));
  const resolveCustomAxisLabel = (axis: string) => {
    const mappedAxis = getMappedAxis(axis);
    return customAxes.find((item) => getMappedAxis(item) === mappedAxis) ?? axis;
  };
  const isAxisUsedInRequests = (mappedAxis: string) =>
    requests.some((request) => {
      const categoryParts = (request.aidCategory || '').includes(' - ')
        ? (request.aidCategory || '').split(' - ')
        : [request.aidCategory || ''];
      if (categoryParts.some((part) => getMappedAxis(part) === mappedAxis)) return true;
      return (request.aidItems || []).some(
        (item) => getMappedAxis(item.programAxis || item.type || '') === mappedAxis
      );
    });
  const getAxisDeleteMode = (axis: string): 'delete' | 'hide' => {
    const mappedAxis = getMappedAxis(axis);
    const isCustom = customAxes.some((item) => getMappedAxis(item) === mappedAxis);
    return isCustom && !isAxisUsedInRequests(mappedAxis) ? 'delete' : 'hide';
  };
  const submitAddAxis = (axis: string): boolean => {
    if (axes.some(item => getMappedAxis(item) === getMappedAxis(axis))) {
      toast.error('هذا البرنامج/المحور موجود بالفعل في القائمة');
      return false;
    }
    const mappedAxis = getMappedAxis(axis);
    if (hiddenAxes.some((hidden) => getMappedAxis(hidden) === mappedAxis)) {
      saveHiddenAxes(hiddenAxes.filter((hidden) => getMappedAxis(hidden) !== mappedAxis));
    }
    saveCustomAxes([...customAxes, axis]);
    logActivity(user.uid, 'إضافة برنامج/محور', `تمت إضافة محور مخصص: ${axis}`).catch(console.error);
    toast.success('تمت إضافة البرنامج/المحور');
    return true;
  };
  const submitEditAxis = (axis: string, next: string): boolean => {
    if (next === axis) return true;
    const mappedAxis = getMappedAxis(axis);
    const existingCustomIndex = customAxes.findIndex(item => getMappedAxis(item) === mappedAxis);
    if (existingCustomIndex === -1) {
      toast.warning('لا يمكن تعديل المحاور المستخدمة فعلياً من الطلبات هنا. أضف محوراً مخصصاً أو عدّل مصدر الطلب.');
      return false;
    }
    if (axes.some(item => getMappedAxis(item) !== mappedAxis && getMappedAxis(item) === getMappedAxis(next))) {
      toast.error('هذا البرنامج/المحور موجود بالفعل في القائمة');
      return false;
    }
    const updated = [...customAxes];
    updated[existingCustomIndex] = next;
    saveCustomAxes(updated);
    logActivity(user.uid, 'تعديل برنامج/محور', `تم تعديل محور ${axis} إلى ${next}`).catch(console.error);
    toast.success('تم تعديل البرنامج/المحور');
    return true;
  };
  const handleAddAxis = () => {
    setAxisPrompt({ mode: 'add' });
  };
  const handleEditAxis = (axis: string) => {
    if (!isCustomAxis(axis)) {
      toast.info('لا يمكن تعديل اسم المحاور الأساسية أو المستخدمة في الطلبات من هنا. أضف محوراً مخصصاً أو عدّل الطلب مباشرة.');
      return;
    }
    setAxisPrompt({ mode: 'edit', axis: resolveCustomAxisLabel(axis) });
  };
  const handleAxisPromptConfirm = (value: string) => {
    const trimmed = value.trim();
    if (!trimmed) {
      toast.error('يرجى إدخال اسم البرنامج/المحور');
      return;
    }
    const success = axisPrompt?.mode === 'edit'
      ? submitEditAxis(axisPrompt.axis, trimmed)
      : submitAddAxis(trimmed);
    if (success) {
      setAxisPrompt(null);
    }
  };
  const handleDeleteAxis = (axis: string) => {
    setDeleteConfirm({ axis, mode: getAxisDeleteMode(axis) });
  };
  const confirmDeleteAxis = () => {
    if (!deleteConfirm) return;
    const { axis, mode } = deleteConfirm;
    const mappedAxis = getMappedAxis(axis);
    const isCustom = customAxes.some((item) => getMappedAxis(item) === mappedAxis);

    if (mode === 'delete') {
      saveCustomAxes(customAxes.filter((item) => getMappedAxis(item) !== mappedAxis));
      logActivity(user.uid, 'حذف برنامج/محور', `تم حذف محور مخصص: ${axis}`).catch(console.error);
      toast.success('تم حذف البرنامج/المحور');
      return;
    }

    saveHiddenAxes([...hiddenAxes, mappedAxis]);
    if (isCustom) {
      saveCustomAxes(customAxes.filter((item) => getMappedAxis(item) !== mappedAxis));
    }
    logActivity(user.uid, 'إخفاء برنامج/محور', `تم إخفاء محور من شاشة البرامج: ${axis}`).catch(console.error);
    toast.success('تم إخفاء البرنامج/المحور من الشاشة');
  };
  const filterByDate = (req: AidRequest) => {
    const reqDate = req.decisionDate || req.createdAt.split('T')[0];
    if (dateFilter.start && reqDate < dateFilter.start) return false;
    if (dateFilter.end && reqDate > dateFilter.end) return false;
    return true;
  };
  const [printingAxis, setPrintingAxis] = useState<{ axisName: string, items: any[] } | null>(null);
  const handlePrintAxis = (axisName: string) => {
    // Collect all items from all requests that belong to this axis
    const axisItems: { request: AidRequest, item: AidItem, beneficiary: Beneficiary | undefined }[] = [];
    
    requests.forEach(r => {
      if ((r.status === AidStatus.Approved || r.status === AidStatus.Paid) && filterByDate(r)) {
        if (r.aidItems && r.aidItems.length > 0) {
          r.aidItems.forEach(item => {
            const itemAxis = getMappedAxis(item.programAxis || item.type || '');
            const targetAxis = getMappedAxis(axisName);
            if (itemAxis === targetAxis && readAidValuePiasters(item, 'approved') > 0) {
              axisItems.push({
                request: r,
                item,
                beneficiary: beneficiaries.find(b => b.id === r.beneficiaryId)
              });
            }
          });
        } else {
          // Fallback to aidCategory
          const rawAxis = r.aidCategory || 'بدون محور محدد';
          const parts = rawAxis.includes(' - ') ? rawAxis.split(' - ') : [rawAxis];
          parts.forEach(part => {
            if (getMappedAxis(part) === getMappedAxis(axisName)) {
              axisItems.push({
                request: r,
                item: { type: part, requestedValuePiasters: 0, caseDescription: '', approvedValuePiasters: 0 },
                beneficiary: beneficiaries.find(b => b.id === r.beneficiaryId)
              });
            }
          });
        }
      }
    });
    setPrintingAxis({ axisName, items: axisItems });
  };
  const showDocs = ['policy-law', 'policy-statute', 'policy-minutes'].includes(type);
  return (
    <motion.div 
      initial={{ opacity: 0, x: 20 }}
      animate={{ opacity: 1, x: 0 }}
      className="space-y-8 max-w-6xl mx-auto"
    >
      <div className="bg-white p-10 rounded-3xl shadow-sm border border-slate-100">
        <h3 className="text-2xl font-bold text-slate-900 mb-6 border-b pb-4">{policy.title}</h3>
        <div className="prose prose-slate max-w-none text-slate-600 leading-relaxed whitespace-pre-wrap mb-10">
          {policy.content}
        </div>
        {type === 'policy-structure' && (
          <div className="pt-8 border-t border-slate-100">
            <React.Suspense fallback={<div className="p-4 text-center text-slate-500">جاري التحميل...</div>}>
              <AdministrativeStructure theme={theme} />
            </React.Suspense>
          </div>
        )}
        {type === 'policy-rules' && (
          <div className="pt-8 border-t border-slate-100">
            <EligibilityManager user={user} />
          </div>
        )}
        {type === 'policy-contact' && (
          <div className="pt-8 border-t border-slate-100">
            <ContactManager user={user} />
          </div>
        )}
        {showDocs && (
          <div className="pt-8 border-t border-slate-100">
            <DocumentsManager type={type} user={user} documents={documents} />
          </div>
        )}
        {type === 'policy-programs' && (
          <div className="space-y-10 mt-10">
            {/* Summary Stats Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
              <div className="bg-emerald-600 p-6 rounded-3xl text-white shadow-lg shadow-emerald-100">
                <div className="flex justify-between items-start mb-4">
                  <div className="p-2 bg-white/20 rounded-xl"><Users className="w-6 h-6" /></div>
                  <span className="text-[10px] font-black bg-white/30 px-2 py-0.5 rounded-full uppercase">إحصائيات عامة</span>
                </div>
                <p className="text-3xl font-black mb-1">{new Set(requests.map(r => r.beneficiaryId)).size}</p>
                <p className="text-xs font-bold opacity-80">إجمالي الحالات المسجلة بجميع المحاور</p>
              </div>
              <div className="bg-blue-600 p-6 rounded-3xl text-white shadow-lg shadow-blue-100">
                <div className="flex justify-between items-start mb-4">
                  <div className="p-2 bg-white/20 rounded-xl"><CheckCircle2 className="w-6 h-6" /></div>
                  <span className="text-[10px] font-black bg-white/30 px-2 py-0.5 rounded-full uppercase">مساعدات منتهية</span>
                </div>
                <p className="text-3xl font-black mb-1">{requests.filter(r => r.status === AidStatus.Paid).length}</p>
                <p className="text-xs font-bold opacity-80">إجمالي الطلبات المنفذة</p>
              </div>
              <div className="bg-amber-500 p-6 rounded-3xl text-white shadow-lg shadow-amber-100">
                <div className="flex justify-between items-start mb-4">
                  <div className="p-2 bg-white/20 rounded-xl"><Clock className="w-6 h-6" /></div>
                  <span className="text-[10px] font-black bg-white/30 px-2 py-0.5 rounded-full uppercase">قيد التنفيذ</span>
                </div>
                <p className="text-3xl font-black mb-1">{requests.filter(r => [AidStatus.Pending, AidStatus.Inspection, AidStatus.Finance, AidStatus.Approved].includes(r.status)).length}</p>
                <p className="text-xs font-bold opacity-80">طلبات جارية حالياً</p>
              </div>
              <div className="bg-slate-800 p-6 rounded-3xl text-white shadow-lg shadow-slate-100">
                <div className="flex justify-between items-start mb-4">
                  <div className="p-2 bg-white/20 rounded-xl"><Wallet className="w-6 h-6" /></div>
                  <span className="text-[10px] font-black bg-white/30 px-2 py-0.5 rounded-full uppercase">المبالغ المصروفة</span>
                </div>
                <p className="text-2xl font-black mb-1">
                  {formatEgpFromPiasters(requests.filter(r => r.status === AidStatus.Paid).reduce((acc, r) => acc + getRequestTotal(r), 0))} ج.م
                </p>
                <p className="text-xs font-bold opacity-80">إجمالي الدعم المادي المقدم</p>
              </div>
            </div>
            {/* Filter UI */}
            <div className="bg-slate-50 p-6 rounded-3xl border border-slate-200 flex flex-wrap gap-6 items-center">
              <div className="flex items-center gap-3">
                <Calendar className="w-6 h-6 text-slate-400" />
                <span className="font-black text-slate-700">تصفية الجدول الزمني للحالات:</span>
              </div>
              <div className="flex flex-wrap gap-4 items-center flex-1">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-bold text-slate-500">من:</span>
                  <input 
                    type="date"
                    value={dateFilter.start}
                    onChange={(e) => setDateFilter(prev => ({ ...prev, start: e.target.value }))}
                    className="bg-white border border-slate-200 rounded-xl px-4 py-2 font-bold text-slate-700 outline-none focus:ring-2 ring-emerald-500"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-bold text-slate-500">إلى:</span>
                  <input 
                    type="date"
                    value={dateFilter.end}
                    onChange={(e) => setDateFilter(prev => ({ ...prev, end: e.target.value }))}
                    className="bg-white border border-slate-200 rounded-xl px-4 py-2 font-bold text-slate-700 outline-none focus:ring-2 ring-emerald-500"
                  />
                </div>
                {(dateFilter.start || dateFilter.end) && (
                  <button 
                    onClick={() => setDateFilter({ start: '', end: '' })}
                    className="text-red-600 hover:text-red-700 font-bold text-sm bg-red-50 px-4 py-2 rounded-xl transition-colors"
                  >
                    إلغاء التحديد
                  </button>
                )}
              </div>
            </div>
            <div className="rounded-3xl border border-emerald-100 bg-emerald-50 p-5">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div>
                  <h4 className="text-sm font-black text-emerald-900">إدارة البرامج والمحاور</h4>
                  <p className="mt-1 text-xs font-bold text-emerald-700">تعرض هذه الشاشة المحاور الأساسية والمحاور المستخدمة فعلياً في الطلبات، مع إمكانية إدارة محاور مخصصة للمؤسسة الحالية.</p>
                </div>
                {hasPermission(user, PERMISSIONS.MANAGE_USERS) && (
                  <button type="button" onClick={handleAddAxis} className="rounded-2xl bg-emerald-600 px-5 py-3 text-xs font-black text-white">
                    إضافة برنامج/محور
                  </button>
                )}
              </div>
            </div>
            <div className="space-y-12">
              {axes.map((axis) => {
                const axisRequests = requests.filter(r => {
                  const rAxis = getMappedAxis(r.aidCategory || r.aidItems?.[0]?.programAxis || r.aidItems?.[0]?.type);
                  return rAxis === axis && filterByDate(r);
                });
                const uniqueBeneficiaries = new Set(axisRequests.map(r => r.beneficiaryId));
                const totalAmount = axisRequests.reduce((acc, r) => acc + getRequestTotal(r), 0);
                
                return (
                  <motion.div 
                    key={axis} 
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="bg-white rounded-[2.5rem] overflow-hidden border border-slate-200 shadow-sm hover:shadow-md transition-shadow"
                  >
                    <div className="bg-slate-50 p-8 border-b border-slate-100">
                      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
                        <div className="flex items-center gap-5">
                          <div className="w-14 h-14 bg-emerald-600 rounded-[22px] flex items-center justify-center text-white shadow-lg shadow-emerald-100">
                            <BarChart3 className="w-7 h-7" />
                          </div>
                          <div>
                            <h4 className="text-2xl font-black text-slate-900 leading-tight">{axis}</h4>
                            <div className="flex gap-4 mt-1">
                              <span className="text-xs font-bold text-slate-500 flex items-center gap-1">
                                <Users className="w-3 h-3" />
                                {uniqueBeneficiaries.size} حالة مسجلة
                              </span>
                              <span className="text-xs font-bold text-emerald-600 flex items-center gap-1">
                                <Wallet className="w-3 h-3" />
                                {formatEgpFromPiasters(totalAmount)} ج.م مصروف
                              </span>
                            </div>
                          </div>
                        </div>
                        <div className="flex gap-2 w-full md:w-auto">
                          {hasPermission(user, PERMISSIONS.MANAGE_USERS) && (
                            <>
                              <button
                                type="button"
                                onClick={() => handleEditAxis(axis)}
                                className="flex-1 md:flex-none rounded-2xl border border-amber-100 bg-amber-50 px-4 py-3 text-xs font-black text-amber-700"
                              >
                                تعديل
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteAxis(axis)}
                                className="flex-1 md:flex-none rounded-2xl border border-red-100 bg-red-50 px-4 py-3 text-xs font-black text-red-700"
                              >
                                حذف
                              </button>
                            </>
                          )}
                          <button 
                             onClick={() => handlePrintAxis(axis)}
                            className="flex-1 md:flex-none flex items-center justify-center gap-2 bg-white text-slate-700 px-6 py-3 rounded-2xl font-bold shadow-sm hover:shadow-md transition-all border border-slate-200"
                          >
                            <Printer className="w-4 h-4" />
                            طباعة كشف الحالات
                          </button>
                        </div>
                      </div>
                    </div>
                    <div className="p-0 overflow-x-auto">
                      <table className="w-full text-right border-collapse">
                        <thead>
                          <tr className="bg-slate-50/50 border-b border-slate-100">
                            <th className="px-8 py-5 text-xs font-black text-slate-400 uppercase tracking-widest whitespace-nowrap">م</th>
                            <th className="px-8 py-5 text-xs font-black text-slate-400 uppercase tracking-widest whitespace-nowrap">اسم المستفيد / الحالة</th>
                            <th className="px-8 py-5 text-xs font-black text-slate-400 uppercase tracking-widest whitespace-nowrap">نوع المساعدة</th>
                            <th className="px-8 py-5 text-xs font-black text-slate-400 uppercase tracking-widest whitespace-nowrap">تاريخ التسجيل</th>
                            <th className="px-8 py-5 text-xs font-black text-slate-400 uppercase tracking-widest whitespace-nowrap">حالة الطلب</th>
                            <th className="px-8 py-5 text-xs font-black text-slate-400 uppercase tracking-widest whitespace-nowrap">القيمة المعتمدة</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-50">
                          {axisRequests.length > 0 ? (
                            axisRequests.map((r, index) => {
                              const beneficiary = beneficiaries.find(b => b.id === r.beneficiaryId);
                              const totalApproved = getRequestTotal(r);
                              
                              return (
                                <tr key={r.id} className="hover:bg-slate-50/80 transition-colors group">
                                  <td className="px-8 py-6 text-sm text-slate-400 font-mono">{index + 1}</td>
                                  <td className="px-8 py-6">
                                    <p className="text-sm font-black text-slate-900">{beneficiary?.fullName || 'غير معروف'}</p>
                                    <p className="text-[10px] text-slate-400 font-bold mt-1 uppercase tracking-tighter">{beneficiary?.beneficiaryCode}</p>
                                  </td>
                                  <td className="px-8 py-6">
                                    <div className="flex flex-col gap-1">
                                      {r.aidItems?.map((item, i) => (
                                        <span key={i} className="text-xs font-bold text-slate-600 block bg-slate-100 px-2 py-1 rounded-lg w-fit">
                                          {item.type}
                                        </span>
                                      ))}
                                      {(!r.aidItems || r.aidItems.length === 0) && (
                                        <span className="text-xs font-bold text-slate-600">{r.aidCategory}</span>
                                      )}
                                    </div>
                                  </td>
                                  <td className="px-8 py-6 text-sm text-slate-500 font-medium">{formatDate(r.createdAt)}</td>
                                  <td className="px-8 py-6">
                                    <span className={`px-3 py-1.5 rounded-full text-[10px] font-black uppercase tracking-widest ${
                                      r.status === AidStatus.Paid ? 'bg-emerald-100 text-emerald-700' :
                                      r.status === AidStatus.Approved ? 'bg-blue-100 text-blue-700' :
                                      r.status === AidStatus.Rejected ? 'bg-red-100 text-red-700' :
                                      'bg-slate-100 text-slate-600'
                                    }`}>
                                      {r.status === AidStatus.Paid ? 'منفذ' :
                                       r.status === AidStatus.Approved ? 'معتمد' :
                                       r.status === AidStatus.Rejected ? 'مرفوض' :
                                       r.status === AidStatus.Inspection ? 'قيد البحث' :
                                       r.status === AidStatus.Finance ? 'قيد المراجعة' : 'قيد الانتظار'}
                                    </span>
                                  </td>
                                  <td className="px-8 py-6 text-sm font-black text-emerald-600">
                                    {totalApproved > 0 ? `${formatEgpFromPiasters(totalApproved)} ج.م` : '---'}
                                  </td>
                                </tr>
                              );
                            })
                          ) : (
                            <tr>
                              <td colSpan={6} className="px-8 py-20 text-center">
                                <div className="flex flex-col items-center gap-4 text-slate-300">
                                  <LayoutList className="w-16 h-16 opacity-20" />
                                  <p className="font-bold text-lg">
                                    {dateFilter.start || dateFilter.end 
                                      ? "لا توجد حالات مسجلة في هذه الفترة"
                                      : "لا توجد حالات مسجلة في هذا المحور تلقائياً حتى الآن"}
                                  </p>
                                  <p className="text-sm max-w-xs leading-relaxed text-slate-400">
                                    بمجرد تسجيل طلب مساعدة جديد واختيار هذا المحور، ستظهر الحالة هنا تلقائياً مع تفاصيل الدعم المقدم.
                                  </p>
                                </div>
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </motion.div>
                );
              })}
            </div>
          </div>
        )}
      </div>
      <TextPromptModal
        isOpen={axisPrompt !== null}
        title={axisPrompt?.mode === 'edit' ? 'تعديل اسم البرنامج/المحور' : 'إضافة برنامج/محور'}
        description={
          axisPrompt?.mode === 'edit'
            ? 'عدّل اسم المحور المخصص للمؤسسة الحالية.'
            : 'أدخل اسم البرنامج أو المحور الجديد للمؤسسة الحالية.'
        }
        defaultValue={axisPrompt?.mode === 'edit' ? axisPrompt.axis : ''}
        onConfirm={handleAxisPromptConfirm}
        onClose={() => setAxisPrompt(null)}
      />
      <ConfirmModal
        isOpen={deleteConfirm !== null}
        title={deleteConfirm?.mode === 'delete' ? 'حذف برنامج/محور' : 'إخفاء برنامج/محور'}
        message={
          deleteConfirm?.mode === 'delete'
            ? `هل تريد حذف المحور المخصص «${deleteConfirm?.axis}»؟ لا يمكن التراجع عن هذا الإجراء.`
            : `هل تريد إخفاء المحور «${deleteConfirm?.axis}» من شاشة البرامج؟ سيظل مرتبطاً بالطلبات المسجلة ولن يُحذف من قاعدة البيانات.`
        }
        confirmText={deleteConfirm?.mode === 'delete' ? 'حذف' : 'إخفاء'}
        onConfirm={confirmDeleteAxis}
        onClose={() => setDeleteConfirm(null)}
      />
      {printingAxis && (
        <PrintOptionsModal 
          title={`قائمة مستفيدي محور: ${printingAxis.axisName}`}
          subtitle={dateFilter.start || dateFilter.end ? `الفترة: ${dateFilter.start} إلى ${dateFilter.end}` : 'كل الفترات'}
          data={printingAxis.items}
          availableFields={[
            { id: 'index', label: 'م', selected: true, getValue: (_, i) => i + 1 },
            { id: 'fullName', label: 'اسم المستفيد', selected: true, getValue: (entry) => entry.beneficiary?.fullName || 'غير معروف' },
            { id: 'code', label: 'كود المستفيد', selected: false, getValue: (entry) => entry.beneficiary?.beneficiaryCode || '...' },
            { id: 'familyMembers', label: 'أفراد الأسرة', selected: true, getValue: (entry) => entry.beneficiary?.familyMembers || 0 },
            { id: 'date', label: 'تاريخ الاستفادة', selected: true, getValue: (entry) => formatDate(entry.request.decisionDate || entry.request.createdAt) },
            { id: 'amount', label: 'قيمة المساعدة', selected: true, getValue: (entry) => `${formatEgpFromPiasters(readAidValuePiasters(entry.item, 'approved'))} ج.م` },
            { id: 'notes', label: 'الملاحظات', selected: false, getValue: (entry) => `${entry.item.type}${entry.request.committeeNotes ? ' - ' + entry.request.committeeNotes : ''}` },
            { id: 'nationalId', label: 'الرقم القومي', selected: false, getValue: (entry) => entry.beneficiary?.nationalId || '...' },
            { id: 'phone', label: 'رقم الهاتف', selected: false, getValue: (entry) => entry.beneficiary?.phone || '...' },
          ]}
          onClose={() => setPrintingAxis(null)} 
        />
      )}
    </motion.div>
  );
}
