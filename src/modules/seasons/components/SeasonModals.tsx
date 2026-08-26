import React, { useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { toast } from 'sonner';
import { AlertCircle, FileBarChart, Printer, X } from 'lucide-react';

import {
  collection as firestoreCollection,
  db,
  doc as firestoreDoc,
  handleFirestoreError,
  logActivity,
  OperationType,
  setDoc,
  updateDoc
} from '../../../firebase';
import { useOrganization } from '../../../components/dashboard/OrganizationContext';
import { PERMISSIONS, User } from '../../../types';
import { RoleManager } from '../../../services/governance/RoleManager';
import { formatNumber } from '../../../lib/locale';
import { formatEgpFromPiasters, readAmountPiasters, piastersToEgp, parseEgpInputToPiasters } from '../../../lib/finance/money';

const requireOrganizationId = (...candidates: Array<string | null | undefined>) => {
  const organizationId = candidates.find(Boolean);
  if (!organizationId) {
    throw new Error('activeOrgId is required for organization-scoped writes');
  }
  return organizationId;
};

const canManageBudget = (user: User) => RoleManager.hasPermission(user.role, PERMISSIONS.MANAGE_BUDGET, user.permissions);
const canEditBeneficiaries = (user: User) => RoleManager.hasPermission(user.role, PERMISSIONS.EDIT_BENEFICIARIES, user.permissions);

export function PromptModal({
  title,
  description,
  defaultValue,
  onConfirm,
  onClose
}: {
  title: string,
  description: string,
  defaultValue: string,
  onConfirm: (val: string) => void,
  onClose: () => void
}) {
  const [val, setVal] = useState(defaultValue);
  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.95 }}
        className="bg-white rounded-[2rem] w-full max-w-md overflow-hidden shadow-2xl border border-slate-100 text-right p-8 space-y-6 animate-none"
        dir="rtl"
      >
        <div className="space-y-2">
          <h3 className="text-xl font-black text-slate-900">{title}</h3>
          <p className="text-sm font-bold text-slate-400">{description}</p>
        </div>
        <input
          type="text"
          className="w-full px-5 py-4 bg-slate-50 border-2 border-slate-100 focus:border-emerald-500 rounded-xl font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
          value={val}
          onChange={(e) => setVal(e.target.value)}
          autoFocus
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              onConfirm(val);
            }
          }}
        />
        <div className="flex gap-4 justify-end">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 py-3.5 text-slate-500 hover:bg-slate-50 border border-slate-100 rounded-xl font-bold transition-all text-sm"
          >
            إلغاء
          </button>
          <button
            type="button"
            onClick={() => onConfirm(val)}
            className="flex-1 py-3.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-black transition-all text-sm shadow-lg shadow-emerald-100"
          >
            موافق
          </button>
        </div>
      </motion.div>
    </div>
  );
}
export const SEASONAL_PROJECT_NAMES: Record<string, string> = {
  'adhaBeneficiaries': 'عيد الأضحى المبارك',
  'ramadanBeneficiaries': 'شهر رمضان وعيد الفطر',
  'winterBeneficiaries': 'موسم فصل الشتاء',
  'educationBeneficiaries': 'مشروع التكافل التعليمي'
};

export function MoveProjectModal({
  mode,
  regionName,
  sourcePrefix,
  count,
  currentCollection,
  onClose,
  onConfirm
}: {
  mode: 'selected' | 'region';
  regionName?: string;
  sourcePrefix: string;
  count: number;
  currentCollection: string;
  onClose: () => void;
  onConfirm: (targetCollections: string[], operation: 'copy' | 'move') => Promise<void>;
}) {
  const [operation, setOperation] = useState<'copy' | 'move'>('copy');
  const [selectedTargets, setSelectedTargets] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(false);

  const targets = [
    { id: 'adhaBeneficiaries', name: 'موسم عيد الأضحى المبارك', icon: '🎁', badge: 'أضحى' },
    { id: 'ramadanBeneficiaries', name: 'شهر رمضان وعيد الفطر', icon: '🌙', badge: 'رمضان' },
    { id: 'winterBeneficiaries', name: 'موسم فصل الشتاء', icon: '❄️', badge: 'شتاء' },
    { id: 'educationBeneficiaries', name: 'مشروع التكافل التعليمي', icon: '🎓', badge: 'تعليم' }
  ].filter(t => t.id !== currentCollection);

  const toggleTarget = (targetId: string) => {
    setSelectedTargets(prev => 
      prev.includes(targetId) 
        ? prev.filter(id => id !== targetId) 
        : [...prev, targetId]
    );
  };

  const handleConfirm = async () => {
    if (selectedTargets.length === 0) {
      toast.error('الرجاء اختيار قسم وجهة واحد على الأقل');
      return;
    }
    setIsLoading(true);
    try {
      await onConfirm(selectedTargets, operation);
    } catch (err) {
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-2 sm:p-4 bg-slate-900/60 backdrop-blur-sm">
      <motion.div 
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.95 }}
        className="bg-white rounded-3xl w-full max-w-lg max-h-[92vh] overflow-y-auto text-right p-5 md:p-6 space-y-4 shadow-2xl border border-slate-100 scrollbar-thin scrollbar-thumb-slate-200"
        dir="rtl"
      >
        <div className="flex items-center gap-3 text-emerald-600 bg-emerald-50/70 p-3 rounded-2xl border border-emerald-100/40">
          <div className="bg-emerald-100/80 p-2 rounded-xl text-xl shrink-0">
            🔄
          </div>
          <div>
            <h3 className="text-base md:text-lg font-black text-slate-900 leading-tight">نسخ / نقل الحالات والقوائم</h3>
            <p className="text-[10px] md:text-xs text-emerald-600 font-bold mt-0.5">تبادل البيانات الذكي بين المواسم والمشاريع المستقلة</p>
          </div>
        </div>

        {/* Operation Selection */}
        <div className="space-y-1.5">
          <label className="text-xs font-black text-slate-600 block mr-1">نوع العملية المطلوبة:</label>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setOperation('copy')}
              className={`p-2.5 rounded-xl border-2 transition-all text-center flex flex-col items-center justify-center gap-0.5 ${
                operation === 'copy'
                  ? 'border-emerald-600 bg-emerald-50/40 text-emerald-800 shadow-sm'
                  : 'border-slate-100 bg-white text-slate-500 hover:bg-slate-50'
              }`}
            >
              <span className="text-lg">📋</span>
              <span className="font-black text-xs md:text-sm">نسخ الحالات</span>
              <span className="text-[9px] font-bold text-slate-400">الإبقاء عليها في القسم الحالي</span>
            </button>
            <button
              type="button"
              onClick={() => setOperation('move')}
              className={`p-2.5 rounded-xl border-2 transition-all text-center flex flex-col items-center justify-center gap-0.5 ${
                operation === 'move'
                  ? 'border-blue-600 bg-blue-50/40 text-blue-800 shadow-sm'
                  : 'border-slate-100 bg-white text-slate-500 hover:bg-slate-50'
              }`}
            >
              <span className="text-lg">🏃‍♂️</span>
              <span className="font-black text-xs md:text-sm">نقل الحالات</span>
              <span className="text-[9px] font-bold text-slate-400">ترحيلها وحذفها من القسم الحالي</span>
            </button>
          </div>
        </div>

        {/* Source info check */}
        <div className="space-y-1.5 bg-slate-50/70 p-3 rounded-2xl border border-slate-100/80 text-xs text-slate-700">
          <div className="flex justify-between">
            <span className="text-slate-400 font-bold">القسم الحالي:</span>
            <span className="text-slate-800 font-black">{SEASONAL_PROJECT_NAMES[currentCollection] || sourcePrefix}</span>
          </div>
          {mode === 'region' ? (
            <div className="flex justify-between">
              <span className="text-slate-400 font-bold">القائمة الحالية:</span>
              <span className="text-slate-800 font-black">منطقة {regionName}</span>
            </div>
          ) : null}
          <div className="flex justify-between">
            <span className="text-slate-400 font-bold">عدد الحالات المستهدفة:</span>
            <span className="text-emerald-700 font-black">{count} حالة مستفيدة</span>
          </div>
        </div>

        {/* Destinations selection (Checkboxes for multi-selection) */}
        <div className="space-y-1.5">
          <label className="text-xs font-black text-slate-600 block mr-1">الرجاء تحديد قسم وجهة واحد أو أكثر:</label>
          <div className="grid grid-cols-1 gap-1.5 flex-1 overflow-y-auto max-h-[140px] p-0.5">
            {targets.map(target => {
              const isSelected = selectedTargets.includes(target.id);
              return (
                <button
                  key={target.id}
                  type="button"
                  onClick={() => toggleTarget(target.id)}
                  className={`flex items-center justify-between p-2.5 rounded-xl border-2 transition-all text-right ${
                    isSelected 
                      ? 'border-emerald-600 bg-emerald-50/20 shadow-sm' 
                      : 'border-slate-100 bg-white hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <span className="text-base shrink-0">{target.icon}</span>
                    <div>
                      <span className="font-black text-xs text-slate-800 block">{target.name}</span>
                      <span className="text-[9px] font-bold text-slate-400">استيراد البيانات لهذا المشروع</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="px-1.5 py-0.5 bg-slate-100 text-slate-500 rounded text-[9px] font-black">{target.badge}</span>
                    {isSelected ? (
                      <div className="w-4 h-4 rounded bg-emerald-600 flex items-center justify-center text-white text-[9px] font-bold">✓</div>
                    ) : (
                      <div className="w-4 h-4 rounded border border-slate-300"></div>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex gap-3 pt-2">
          <button
            type="button"
            disabled={isLoading}
            onClick={onClose}
            className="flex-1 py-2.5 text-slate-500 bg-slate-50 hover:bg-slate-100 rounded-xl font-bold transition-all text-xs md:text-sm border border-slate-100"
          >
            إلغاء
          </button>
          <button
            type="button"
            disabled={isLoading || selectedTargets.length === 0}
            onClick={handleConfirm}
            className={`flex-1 py-2.5 text-white rounded-xl font-black transition-all text-xs md:text-sm shadow-md flex items-center justify-center gap-2 ${
              isLoading || selectedTargets.length === 0
                ? 'bg-slate-300 cursor-not-allowed shadow-none'
                : operation === 'copy'
                  ? 'bg-emerald-600 hover:bg-emerald-700 shadow-emerald-100'
                  : 'bg-blue-600 hover:bg-blue-700 shadow-blue-100'
            }`}
          >
            {isLoading 
              ? 'جاري المعالجة...' 
              : operation === 'copy' 
                ? `نسخ (${selectedTargets.length}) من الأقسام الوجهة` 
                : `نقل إلى (${selectedTargets.length}) من الأقسام`
            }
          </button>
        </div>
      </motion.div>
    </div>
  );
}

export function EditAdhaBudgetModal({ user, entry, onClose, collectionName, activeOrgId, activityPrefix }: { user: User, entry: any, onClose: () => void, collectionName: string, activeOrgId?: string | null, activityPrefix: string }) {
  const [formData, setFormData] = useState({
    type: entry.type,
    description: entry.description,
    // entry.amount is undefined for entries created via the newer
    // amountPiasters-only flow — entry.amount.toString() would throw.
    amount: piastersToEgp(readAmountPiasters(entry)).toString(),
    date: entry.date
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageBudget(user)) {
      toast.error('ليس لديك صلاحية إدارة ميزانية الموسم');
      return;
    }

    let amountPiasters: number;
    try {
      amountPiasters = parseEgpInputToPiasters(formData.amount);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'القيمة المالية غير صالحة.');
      return;
    }

    try {
      const organizationId = requireOrganizationId(activeOrgId);
      await updateDoc(firestoreDoc(db, 'organizations', organizationId, collectionName, entry.id), {
        type: formData.type,
        description: formData.description,
        amountPiasters,
        amount: piastersToEgp(amountPiasters),
        date: formData.date,
        organizationId
      });
      await logActivity(user.uid, `تعديل بند ميزانية ${activityPrefix}`, `تم تعديل البند: ${formData.description}`);
      toast.success('تم التحديث بنجاح');
      onClose();
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, collectionName);
    }
  };

  return (
    <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <motion.div 
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        className="bg-white rounded-[3rem] w-full max-w-lg shadow-2xl overflow-hidden"
        dir="rtl"
      >
        <div className="p-8 border-b border-slate-50 flex items-center justify-between bg-slate-50/50">
          <h2 className="text-2xl font-black text-slate-900">تعديل بند الميزانية</h2>
          <button onClick={onClose} className="p-2 hover:bg-slate-100 rounded-full transition-colors">
            <X className="w-6 h-6 text-slate-400" />
          </button>
        </div>
        <form onSubmit={handleSubmit} className="p-8 space-y-6">
          <div className="grid grid-cols-2 gap-6">
            <div className="space-y-2">
              <label className="text-sm font-black text-slate-700 mr-2">نوع البند</label>
              <input 
                required
                type="text" 
                value={formData.type}
                onChange={e => setFormData(p => ({ ...p, type: e.target.value }))}
                className="w-full px-6 py-4 bg-slate-50 border border-slate-100 rounded-2xl font-bold focus:ring-2 focus:ring-blue-500 outline-none"
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-black text-slate-700 mr-2">المبلغ</label>
              <input 
                required
                type="number" 
                step="0.01"
                value={formData.amount}
                onChange={e => setFormData(p => ({ ...p, amount: e.target.value }))}
                className="w-full px-6 py-4 bg-slate-50 border border-slate-100 rounded-2xl font-bold focus:ring-2 focus:ring-blue-500 outline-none"
              />
            </div>
          </div>
          <div className="space-y-2">
            <label className="text-sm font-black text-slate-700 mr-2">التاريخ</label>
            <input 
              required
              type="date" 
              value={formData.date}
              onChange={e => setFormData(p => ({ ...p, date: e.target.value }))}
              className="w-full px-6 py-4 bg-slate-50 border border-slate-100 rounded-2xl font-bold focus:ring-2 focus:ring-blue-500 outline-none"
            />
          </div>
          <div className="space-y-2">
            <label className="text-sm font-black text-slate-700 mr-2">البيان / الوصف</label>
            <textarea 
              required
              rows={3}
              value={formData.description}
              onChange={e => setFormData(p => ({ ...p, description: e.target.value }))}
              className="w-full px-6 py-4 bg-slate-50 border border-slate-100 rounded-2xl font-bold focus:ring-2 focus:ring-blue-500 outline-none resize-none"
            />
          </div>
          <div className="flex gap-4 pt-4">
            <button type="submit" className="flex-1 bg-blue-600 text-white py-5 rounded-3xl font-black shadow-xl hover:bg-blue-700 transition-all">تحديث البيانات</button>
            <button type="button" onClick={onClose} className="flex-1 bg-slate-100 text-slate-600 py-5 rounded-3xl font-black hover:bg-slate-200 transition-all">إلغاء</button>
          </div>
        </form>
      </motion.div>
    </div>
  );
}

export function AddAdhaBudgetModal({ user, year, category, onClose, collectionName, activeOrgId, activityPrefix }: { user: User, year: number, category: 'Collection' | 'Expense' | 'Payment', onClose: () => void, collectionName: string, activeOrgId?: string | null, activityPrefix: string }) {
  const [formData, setFormData] = useState({
    type: '',
    description: '',
    amount: '',
    date: new Date().toISOString().split('T')[0]
  });

  const titles: Record<string, string> = { Collection: 'تسجيل تحصيل جديد', Expense: 'تسجيل مصروف جديد', Payment: 'تسجيل مدفوع جديد' };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageBudget(user)) {
      toast.error('ليس لديك صلاحية إدارة ميزانية الموسم');
      return;
    }

    let amountPiasters: number;
    try {
      amountPiasters = parseEgpInputToPiasters(formData.amount);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'القيمة المالية غير صالحة.');
      return;
    }

    try {
      const organizationId = requireOrganizationId(activeOrgId);
      const id = firestoreDoc(firestoreCollection(db, 'organizations', organizationId, collectionName)).id;
      const entry = {
        id,
        organizationId,
        category,
        year,
        type: formData.type,
        description: formData.description,
        amountPiasters,
        amount: piastersToEgp(amountPiasters),
        date: formData.date,
        uploadedBy: user.uid,
        uploadedByName: user.name
      };
      await setDoc(firestoreDoc(db, 'organizations', organizationId, collectionName, id), entry);
      await logActivity(user.uid, `إضافة بند ميزانية ${activityPrefix}`, `تم إضافة ${titles[category]}: ${formData.description}`);
      toast.success('تم التسجيل بنجاح');
      onClose();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, collectionName);
    }
  };

  return (
    <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <motion.div 
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        className="bg-white rounded-[3rem] w-full max-w-lg shadow-2xl overflow-hidden"
        dir="rtl"
      >
        <div className="p-8 border-b border-slate-50 flex items-center justify-between bg-slate-50/50">
          <h2 className="text-2xl font-black text-slate-900">{titles[category]}</h2>
          <button onClick={onClose} className="p-3 hover:bg-white rounded-2xl transition-colors">
            <X className="w-6 h-6 text-slate-400" />
          </button>
        </div>
        <form onSubmit={handleSubmit} className="p-8 space-y-6">
          <div className="grid grid-cols-2 gap-6">
            <div className="space-y-2">
              <label className="text-sm font-black text-slate-700 mr-2">نوع البند</label>
              <input 
                required
                type="text" 
                value={formData.type}
                onChange={e => setFormData(p => ({ ...p, type: e.target.value }))}
                placeholder="مثلاً: صكوك، تبرع، وقود..."
                className="w-full px-6 py-4 bg-slate-50 border border-slate-100 rounded-2xl font-bold focus:ring-2 focus:ring-emerald-500 outline-none"
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-black text-slate-700 mr-2">المبلغ</label>
              <input 
                required
                type="number" 
                step="0.01"
                value={formData.amount}
                onChange={e => setFormData(p => ({ ...p, amount: e.target.value }))}
                className="w-full px-6 py-4 bg-slate-50 border border-slate-100 rounded-2xl font-bold focus:ring-2 focus:ring-emerald-500 outline-none"
              />
            </div>
          </div>
          <div className="space-y-2">
            <label className="text-sm font-black text-slate-700 mr-2">التاريخ</label>
            <input 
              required
              type="date" 
              value={formData.date}
              onChange={e => setFormData(p => ({ ...p, date: e.target.value }))}
              className="w-full px-6 py-4 bg-slate-50 border border-slate-100 rounded-2xl font-bold focus:ring-2 focus:ring-emerald-500 outline-none"
            />
          </div>
          <div className="space-y-2">
            <label className="text-sm font-black text-slate-700 mr-2">البيان / الوصف</label>
            <textarea 
              required
              rows={3}
              value={formData.description}
              onChange={e => setFormData(p => ({ ...p, description: e.target.value }))}
              placeholder="وصف تفصيلي للعملية..."
              className="w-full px-6 py-4 bg-slate-50 border border-slate-100 rounded-2xl font-bold focus:ring-2 focus:ring-emerald-500 outline-none resize-none"
            />
          </div>
          <div className="flex gap-4 pt-4">
            <button type="submit" className="flex-1 bg-emerald-600 text-white py-5 rounded-3xl font-black shadow-xl hover:bg-emerald-700 transition-all">تأكيد العملية</button>
            <button type="button" onClick={onClose} className="flex-1 bg-slate-100 text-slate-600 py-5 rounded-3xl font-black hover:bg-slate-200 transition-all">إلغاء</button>
          </div>
        </form>
      </motion.div>
    </div>
  );
}

export function AdhaFinancialReportModal({ year, stats, entries, onClose, title, organizationName }: { year: number, stats: any, entries: any[], onClose: () => void, title?: string, organizationName: string }) {
  const printRef = useRef<HTMLDivElement>(null);

  const handlePrint = () => {
    const printContent = printRef.current;
    if (!printContent) return;
    const windowPrint = window.open('', '', 'width=1200,height=900');
    if (!windowPrint) {
      toast.error('يرجى السماح بالنوافذ المنبثقة لطباعة التقرير');
      return;
    }
    
    windowPrint.document.write(`
      <html dir="rtl">
        <head>
          <title>التقرير المالي الختامي - ${title || 'موسم عيد الأضحى'} ${year}</title>
          <style>
            @import url('https://fonts.googleapis.com/css2?family=Amiri:wght@400;700&family=Cairo:wght@400;700;900&display=swap');
            
            body { 
              font-family: 'Cairo', 'Amiri', serif; 
              padding: 30px; 
              color: #1e293b;
              background: white;
              line-height: 1.4;
              font-size: 14px;
              font-weight: 600;
            }

            .outer-border {
              border: 1px solid #1e293b;
              padding: 2px;
              min-height: calc(100vh - 64px);
            }

            .inner-border {
              border: 4px double #1e293b;
              padding: 25px;
              min-height: calc(100vh - 100px);
            }

            .header-info {
              display: flex;
              justify-content: space-between;
              font-size: 13px;
              margin-bottom: 20px;
              border-bottom: 2px solid #1e293b;
              padding-bottom: 8px;
              font-family: 'Cairo', sans-serif;
              font-weight: bold;
            }

            .logo-placeholder {
              width: 80px;
              height: 80px;
              border: 1px solid #e2e8f0;
              margin: 0 auto 15px;
              display: flex;
              align-items: center;
              justify-content: center;
              font-size: 10px;
              color: #94a3b8;
            }

            .report-title-box {
              text-align: center;
              margin-bottom: 25px;
            }

            .report-title-box h1 { 
              font-size: 28px; 
              font-weight: 900; 
              margin: 0; 
              color: #000;
              font-family: 'Cairo', sans-serif;
              text-decoration: underline;
              text-underline-offset: 8px;
            }

            .report-title-box p {
              margin: 10px 0 0;
              font-size: 16px;
              font-weight: bold;
            }

            .financial-summary { 
              display: grid; 
              grid-template-cols: repeat(3, 1fr); 
              gap: 0; 
              margin-bottom: 25px;
              border: 2px solid #000;
            }

            .summary-item { 
              padding: 12px; 
              text-align: center; 
              border-left: 2px solid #000;
            }

            .summary-item:last-child { border-left: none; }

            .summary-item label { 
              display: block;
              font-size: 13px; 
              font-weight: bold;
              margin-bottom: 6px; 
              font-family: 'Cairo', sans-serif;
              color: #475569;
            }

            .summary-item span, .summary-item .text-3xl { 
              font-size: 18px !important; 
              font-weight: 900; 
              font-family: 'Cairo', sans-serif;
            }

            .table-section {
              margin-bottom: 25px;
            }

            .table-section-title, .section-title {
              font-size: 14px !important;
              font-weight: 900;
              margin: 0 0 10px !important;
              padding: 4px 12px !important;
              background: #000 !important;
              color: #fff !important;
              display: inline-block;
              font-family: 'Cairo', sans-serif;
            }

            table { 
              width: 100%; 
              border-collapse: collapse; 
              margin-bottom: 8px; 
              font-size: 13px;
              border: 1px solid #000;
            }

            th { 
              background: #f1f5f9; 
              color: #000;
              padding: 8px; 
              font-weight: bold; 
              text-align: right; 
              font-family: 'Cairo', sans-serif;
              border: 1px solid #000;
            }

            td { 
              border: 1px solid #000; 
              padding: 8px; 
              text-align: right; 
              font-weight: 600;
            }

            .total-row {
              background: #f8fafc;
              font-weight: bold;
            }

            .footer { 
              margin-top: 40px; 
              display: flex; 
              justify-content: space-between;
              font-family: 'Cairo', sans-serif;
            }

            .signature-box { 
              text-align: center; 
              width: 30%;
            }

            .signature-box p {
              margin-bottom: 40px !important;
              font-size: 14px;
            }

            .signature-line { 
              border-top: 2px solid #000; 
              margin-top: 40px; 
              padding-top: 8px; 
              font-weight: bold;
              font-size: 12px;
            }

            @media print {
              @page { 
                size: A4 portrait; 
                margin: 0.4cm !important; 
              }
              body { 
                padding: 0 !important; 
                margin: 0 !important;
                font-size: 12px !important;
                line-height: 1.25 !important;
                font-weight: 700 !important; /* Forces bold clear look on all default text */
                color: #000000 !important;
                -webkit-print-color-adjust: exact !important;
                print-color-adjust: exact !important;
              }
              .outer-border { 
                border: 2px solid #000 !important; 
                padding: 1px !important; 
                min-height: 0 !important;
                height: auto !important;
              }
              .inner-border { 
                border: 4px double #000 !important; 
                padding: 14px !important; 
                min-height: 0 !important;
                height: auto !important;
              }
              .header-info { 
                margin-bottom: 10px !important; 
                padding-bottom: 4px !important; 
                font-size: 11px !important;
                font-weight: 800 !important;
                border-bottom: 2px solid #000000 !important;
              }
              .report-title-box { 
                margin-bottom: 10px !important; 
              }
              .report-title-box h1 { 
                font-size: 21px !important; 
                font-weight: 900 !important;
                text-decoration: underline !important;
                text-underline-offset: 4px !important;
              }
              .report-title-box p, .title-box p { 
                font-size: 13px !important; 
                margin: 2px 0 0 !important;
                font-weight: 800 !important;
              }
              .title-box {
                padding: 4px 14px !important; 
                margin-bottom: 3px !important;
                border-radius: 8px !important;
                border-width: 1.5px !important;
              }
              .financial-summary { 
                margin-bottom: 12px !important; 
                border: 2.5px solid #000000 !important; 
              }
              .summary-item { 
                padding: 6px !important; 
                border-left: 2.5px solid #000000 !important; 
              }
              .summary-item:last-child {
                border-left: none !important;
              }
              .summary-item label { 
                font-size: 10px !important; 
                margin-bottom: 2px !important; 
                font-weight: 800 !important;
                color: #000000 !important;
              }
              .summary-item span, .summary-item .text-3xl { 
                font-size: 14px !important; 
                font-weight: 900 !important;
                color: #000000 !important;
              }
              .table-section { 
                margin-bottom: 10px !important; 
              }
              .table-section-title, .section-title { 
                font-size: 12.5px !important; 
                margin-bottom: 5px !important; 
                padding: 3px 10px !important; 
                border-radius: 4px !important;
                font-weight: 900 !important;
                background: #000000 !important;
                color: #ffffff !important;
              }
              table { 
                font-size: 11.5px !important; /* Increased font size for better legibility */
                margin-bottom: 4px !important; 
                border: 1.5px solid #000000 !important;
              }
              th { 
                padding: 5px 6px !important; 
                font-size: 11.5px !important;
                font-weight: 900 !important;
                border: 1.5px solid #000000 !important;
                background: #e2e8f0 !important;
              }
              td { 
                padding: 5px 6px !important; 
                font-size: 11px !important; /* Legible table entries */
                font-weight: 700 !important; /* Fully bold and crisp */
                border: 1.5px solid #000000 !important;
                color: #000000 !important;
              }
              .total-row td {
                font-weight: 900 !important;
                background: #f1f5f9 !important;
              }
              .footer { 
                margin-top: 15px !important; 
                padding-top: 6px !important; 
                border-top: 1.5px solid #000000 !important;
              }
              .signature-box p {
                margin-bottom: 18px !important;
                font-size: 11.5px !important;
                font-weight: 900 !important;
              }
              .signature-line { 
                margin-top: 18px !important; 
                padding-top: 4px !important; 
                font-size: 10.5px !important;
                font-weight: 900 !important;
                border-top: 1.5px solid #000000 !important;
              }
              .no-print {
                display: none !important;
              }
            }
          </style>
        </head>
        <body>
          <div class="outer-border">
            <div class="inner-border">
              ${printContent.innerHTML}
            </div>
          </div>
          <script>window.print(); setTimeout(() => window.close(), 500);</script>
        </body>
      </html>
    `);
    windowPrint.document.close();
  };

  const collections = entries.filter(e => e.category === 'Collection');
  const operatingExpenses = entries.filter(e => e.category === 'Expense');
  const payments = entries.filter(e => e.category === 'Payment');

  return (
    <div className="fixed inset-0 bg-slate-900/80 backdrop-blur-md z-[100] flex items-center justify-center p-4">
      <motion.div 
        initial={{ opacity: 0, scale: 0.9, y: 30 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.9, y: 30 }}
        className="bg-white rounded-[4rem] w-full max-w-6xl max-h-[92vh] shadow-[0_32px_64px_-12px_rgba(0,0,0,0.3)] flex flex-col overflow-hidden border border-white/20"
        dir="rtl"
      >
        {/* Modal Header */}
        <div className="px-10 py-8 border-b border-slate-100 flex items-center justify-between bg-white relative z-10">
          <div className="flex items-center gap-5">
             <div className="w-16 h-16 bg-emerald-600 text-white rounded-3xl flex items-center justify-center shadow-xl shadow-emerald-100 rotate-3">
                <FileBarChart className="w-8 h-8" />
             </div>
             <div>
                <h2 className="text-3xl font-black text-slate-900 tracking-tight">التقرير المالي الختامي</h2>
                <div className="flex items-center gap-2 mt-1">
                  <span className="px-2 py-0.5 bg-emerald-100 text-emerald-700 rounded-md text-[10px] font-black uppercase tracking-wider">رسمي</span>
                  <p className="text-sm font-bold text-slate-400">{title || "موسم عيد الأضحى المبارك"} لعام {year}</p>
                </div>
             </div>
          </div>
          <div className="flex gap-4">
            <button 
              onClick={handlePrint}
              className="px-10 py-5 bg-emerald-600 text-white rounded-[2rem] font-black text-lg flex items-center gap-3 hover:bg-emerald-700 transition-all shadow-2xl shadow-emerald-200 hover:-translate-y-1 active:scale-95"
            >
              <Printer className="w-6 h-6" /> طباعة وتصدير
            </button>
            <button 
              onClick={onClose} 
              className="p-5 hover:bg-slate-100 text-slate-400 hover:text-slate-900 rounded-[2rem] transition-all"
            >
              <X className="w-8 h-8" />
            </button>
          </div>
        </div>
        
        {/* Modal Content / Preview Area */}
        <div className="flex-1 overflow-y-auto p-12 bg-slate-50/50">
           <div className="max-w-4xl mx-auto">
             <div ref={printRef} className="bg-white p-16 shadow-2xl rounded-[3rem] border border-slate-200 min-h-full professional-report">
                {/* Report Header Decoration */}
                <div className="flex justify-between items-center mb-12 border-b-2 border-slate-900 pb-6 header-info">
                   <div className="text-right">
                      <p className="font-black text-slate-900 text-xl">{organizationName}</p>

                   </div>
                   <div className="text-left font-mono text-xs font-bold text-slate-400">

                      <p>بتاريخ: {new Date().toLocaleDateString('ar-EG-u-nu-latn')}</p>
                   </div>
                </div>

                <div className="report-title-box text-center mb-16 header">
                   <div className="inline-block px-12 py-6 bg-slate-50 rounded-[2.5rem] border-2 border-slate-900 mb-6 title-box">
                      <h1 className="text-4xl font-black text-slate-900 mb-2">تقرير المركز المالي الختامي</h1>
                      <p className="text-xl font-bold text-slate-500">لـ {title || "موسم عيد الأضحى المبارك"} عام {year}م</p>
                   </div>
                </div>

                {/* Financial Dashboard Summary */}
                <div className="grid grid-cols-3 border-4 border-slate-900 mb-16 financial-summary">
                   <div className="p-8 text-center border-l-4 border-slate-900 summary-item">
                      <label className="block text-sm font-black text-slate-500 mb-2 uppercase tracking-widest">إجمالي الإيرادات</label>
                      <span className="text-3xl font-black text-emerald-600">{formatEgpFromPiasters(stats?.collections || 0)} ج.م</span>
                   </div>
                   <div className="p-8 text-center border-l-4 border-slate-900 summary-item">
                      <label className="block text-sm font-black text-slate-500 mb-2 uppercase tracking-widest">إجمالي المصروفات</label>
                      <span className="text-3xl font-black text-red-600">{formatEgpFromPiasters((stats?.payments || 0) + (stats?.expenses || 0))} ج.م</span>
                   </div>
                   <div className="p-8 text-center summary-item">
                      <label className="block text-sm font-black text-slate-500 mb-2 uppercase tracking-widest">صافي الرصيد</label>
                      <span className="text-3xl font-black text-slate-900">{formatEgpFromPiasters(stats?.remaining || 0)} ج.م</span>
                   </div>
                </div>

                {/* Table sections with formal styling */}
                <div className="space-y-12">
                   <section className="table-section text-right">
                      <h3 className="section-title mb-6 inline-block bg-slate-900 text-white px-8 py-3 rounded-xl font-black text-lg">أولاً: بيان التحصيلات (التبرعات والصكوك)</h3>
                      <table className="w-full border-collapse border-2 border-slate-900">
                         <thead>
                            <tr className="bg-slate-100">
                               <th className="border-2 border-slate-900 p-4 font-black">م</th>
                               <th className="border-2 border-slate-900 p-4 font-black">التاريخ</th>
                               <th className="border-2 border-slate-900 p-4 font-black">نوع التحصيل</th>
                               <th className="border-2 border-slate-900 p-4 font-black">البيان والوصـف</th>
                               <th className="border-2 border-slate-900 p-4 font-black text-left">المبلغ</th>
                            </tr>
                         </thead>
                         <tbody>
                            {collections.map((e, i) => (
                               <tr key={e.id} className="hover:bg-slate-50">
                                  <td className="border-2 border-slate-900 p-4 font-bold text-center">{i + 1}</td>
                                  <td className="border-2 border-slate-900 p-4 font-bold">{e.date}</td>
                                  <td className="border-2 border-slate-900 p-4 font-black">{e.type}</td>
                                  <td className="border-2 border-slate-900 p-4 text-slate-600">{e.description}</td>
                                  <td className="border-2 border-slate-900 p-4 font-black text-left">{formatEgpFromPiasters(readAmountPiasters(e))} ج.م</td>
                               </tr>
                            ))}
                            {collections.length === 0 && (
                               <tr><td colSpan={5} className="border-2 border-slate-900 p-12 text-center text-slate-400 font-bold">لا توجد بيانات مسجلة في هذا البند</td></tr>
                            )}
                            <tr className="bg-slate-50 total-row">
                               <td colSpan={4} className="border-2 border-slate-900 p-4 font-black text-left">إجمالي التحصيلات:</td>
                               <td className="border-2 border-slate-900 p-4 font-black text-left text-emerald-700">{formatEgpFromPiasters(stats?.collections || 0)} ج.م</td>
                            </tr>
                         </tbody>
                      </table>
                   </section>

                   <section className="table-section text-right">
                      <h3 className="section-title mb-6 inline-block bg-slate-900 text-white px-8 py-3 rounded-xl font-black text-lg">ثانياً: المصاريف التشغيلية والإدارية</h3>
                      <table className="w-full border-collapse border-2 border-slate-900">
                         <thead>
                            <tr className="bg-slate-100">
                               <th className="border-2 border-slate-900 p-4 font-black">م</th>
                               <th className="border-2 border-slate-900 p-4 font-black">التاريخ</th>
                               <th className="border-2 border-slate-900 p-4 font-black">نوع المصروف</th>
                               <th className="border-2 border-slate-900 p-4 font-black">البيان والوصـف</th>
                               <th className="border-2 border-slate-900 p-4 font-black text-left">المبلغ</th>
                            </tr>
                         </thead>
                         <tbody>
                            {operatingExpenses.map((e, i) => (
                               <tr key={e.id} className="hover:bg-slate-50">
                                  <td className="border-2 border-slate-900 p-4 font-bold text-center">{i + 1}</td>
                                  <td className="border-2 border-slate-900 p-4 font-bold">{e.date}</td>
                                  <td className="border-2 border-slate-900 p-4 font-black">{e.type}</td>
                                  <td className="border-2 border-slate-900 p-4 text-slate-600">{e.description}</td>
                                  <td className="border-2 border-slate-900 p-4 font-black text-left">{formatEgpFromPiasters(readAmountPiasters(e))} ج.م</td>
                               </tr>
                            ))}
                            {operatingExpenses.length === 0 && (
                               <tr><td colSpan={5} className="border-2 border-slate-900 p-12 text-center text-slate-400 font-bold">لا توجد بيانات مسجلة في هذا البند</td></tr>
                            )}
                            <tr className="bg-slate-50 total-row">
                               <td colSpan={4} className="border-2 border-slate-900 p-4 font-black text-left">إجمالي المصاريف التشغيلية:</td>
                               <td className="border-2 border-slate-900 p-4 font-black text-left">{formatEgpFromPiasters(stats?.expenses || 0)} ج.م</td>
                            </tr>
                         </tbody>
                      </table>
                   </section>

                   <section className="table-section text-right">
                      <h3 className="section-title mb-6 inline-block bg-slate-900 text-white px-8 py-3 rounded-xl font-black text-lg">ثالثاً: بنود المصروفات والمدفوعات</h3>
                      <table className="w-full border-collapse border-2 border-slate-900">
                         <thead>
                            <tr className="bg-slate-100">
                               <th className="border-2 border-slate-900 p-4 font-black">م</th>
                               <th className="border-2 border-slate-900 p-4 font-black">التاريخ</th>
                               <th className="border-2 border-slate-900 p-4 font-black">النوع</th>
                               <th className="border-2 border-slate-900 p-4 font-black">البيان والوصـف</th>
                               <th className="border-2 border-slate-900 p-4 font-black text-left">المبلغ</th>
                            </tr>
                         </thead>
                         <tbody>
                            {payments.map((e, i) => (
                               <tr key={e.id} className="hover:bg-slate-50">
                                  <td className="border-2 border-slate-900 p-4 font-bold text-center">{i + 1}</td>
                                  <td className="border-2 border-slate-900 p-4 font-bold">{e.date}</td>
                                  <td className="border-2 border-slate-900 p-4 font-black">{e.type}</td>
                                  <td className="border-2 border-slate-900 p-4 text-slate-600">{e.description}</td>
                                  <td className="border-2 border-slate-900 p-4 font-black text-left">{formatEgpFromPiasters(readAmountPiasters(e))} ج.م</td>
                               </tr>
                            ))}
                            {payments.length === 0 && (
                               <tr><td colSpan={5} className="border-2 border-slate-900 p-12 text-center text-slate-400 font-bold">لا توجد بيانات مسجلة في هذا البند</td></tr>
                            )}
                            <tr className="bg-slate-50 total-row">
                               <td colSpan={4} className="border-2 border-slate-900 p-4 font-black text-left">إجمالي المصروفات العامة:</td>
                               <td className="border-2 border-slate-900 p-4 font-black text-left">{formatEgpFromPiasters(stats?.payments || 0)} ج.م</td>
                            </tr>
                         </tbody>
                      </table>
                   </section>
                </div>

                {/* Report Footer / Signature Area */}
                <div className="mt-24 pt-12 border-t-4 border-slate-900 footer">
                   <div className="signature-box">
                      <p className="font-black text-xl mb-16">المحاسب المالي</p>
                      <div className="border-t-2 border-slate-900 pt-4 signature-line">يعتمد من القسم المالي</div>
                   </div>
                   <div className="signature-box">
                      <p className="font-black text-xl mb-16">المدير المالي التنفيذي</p>
                      <div className="border-t-2 border-slate-900 pt-4 signature-line">توقيع المسؤول المباشر</div>
                   </div>
                   <div className="signature-box">
                      <p className="font-black text-xl mb-16">رئيس مجلس الإدارة</p>
                      <div className="border-t-2 border-slate-900 pt-4 signature-line">الختم الرسمي للبرنامج</div>
                   </div>
                </div>

                <div className="mt-12 text-center text-[10px] font-bold text-slate-400 no-print">
                   تم إنشاء هذا التقرير تلقائياً عبر {organizationName} لإدارة {title || "موسم عيد الأضحى المبارك"}. أي كشط أو تعديل يدوي يلغي التقرير.
                </div>
             </div>
           </div>
        </div>

        {/* Modal Bottom Bar */}
        <div className="px-10 py-6 bg-slate-50 border-t border-slate-100 flex justify-center">
            <button 
              onClick={onClose} 
              className="px-12 py-4 bg-white border border-slate-200 text-slate-600 rounded-2xl font-black hover:bg-slate-100 transition-all shadow-sm"
            >
              إغلاق المعاينة
            </button>
        </div>
      </motion.div>
    </div>
  );
}

export function AddAdhaBeneficiaryModal({ 
  user, 
  onClose, 
  defaultRegion, 
  availableRegions, 
  collectionName, 
  activityPrefix,
  mainBeneficiaries = []
}: { 
  user: User, 
  onClose: () => void, 
  defaultRegion: string, 
  availableRegions: string[], 
  collectionName: string, 
  activityPrefix: string,
  mainBeneficiaries?: any[]
}) {
  const { activeOrgId } = useOrganization();
  const [formData, setFormData] = useState({
    fullName: '',
    phone: '',
    region: defaultRegion || '',
    shares: 1,
    notes: '',
    mainBeneficiaryId: ''
  });
  const [showLookup, setShowLookup] = useState(false);

  // Suggestions based on typing
  const matchedSuggestions = useMemo(() => {
    if (!formData.fullName.trim()) return [];
    return mainBeneficiaries.filter(b => 
      b.fullName.toLowerCase().includes(formData.fullName.toLowerCase())
    ).slice(0, 5);
  }, [formData.fullName, mainBeneficiaries]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEditBeneficiaries(user)) {
      toast.error('ليس لديك صلاحية إضافة مستفيدي الموسم');
      return;
    }

    try {
      const organizationId = requireOrganizationId(activeOrgId);
      const id = firestoreDoc(firestoreCollection(db, 'organizations', organizationId, collectionName)).id;
      const newBen = {
        id,
        organizationId,
        ...formData,
        status: 'Pending' as const,
        createdAt: new Date().toISOString(),
        createdBy: user.uid,
        createdByName: user.name
      };
      await setDoc(firestoreDoc(db, 'organizations', organizationId, collectionName, id), newBen);
      await logActivity(user.uid, `إضافة مستفيد ${activityPrefix}`, `تم إضافة المستفيد الجديد ${formData.fullName} في منطقة ${formData.region}`);
      toast.success('تمت إضافة المستفيد بنجاح');
      onClose();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, collectionName);
    }
  };

  return (
    <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <motion.div 
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        className="bg-white rounded-[3rem] w-full max-w-xl shadow-2xl overflow-hidden"
        dir="rtl"
      >
        <div className="p-8 border-b border-slate-50 flex items-center justify-between bg-slate-50/50">
          <h2 className="text-2xl font-black text-slate-900">إضافة مستفيد جديد ({activityPrefix})</h2>
          <button onClick={onClose} className="p-3 hover:bg-white rounded-2xl transition-colors">
            <X className="w-6 h-6 text-slate-400" />
          </button>
        </div>
        <form onSubmit={handleSubmit} className="p-8 space-y-6">
          <div className="space-y-2 relative">
            <label className="text-sm font-black text-slate-700 mr-2">الاسم بالكامل</label>
            <input 
              required
              type="text" 
              value={formData.fullName}
              onChange={e => {
                setFormData(p => ({ ...p, fullName: e.target.value, mainBeneficiaryId: '' }));
                setShowLookup(true);
              }}
              onFocus={() => setShowLookup(true)}
              placeholder="الاسم الرباعي للمستفيد"
              className="w-full px-6 py-4 bg-slate-50 border border-slate-100 rounded-2xl font-bold focus:ring-2 focus:ring-emerald-500 outline-none"
            />
            {showLookup && matchedSuggestions.length > 0 && (
              <div className="absolute z-50 w-full left-0 right-0 bg-white border border-slate-200 mt-1 rounded-2xl shadow-xl overflow-hidden max-h-60 overflow-y-auto">
                <div className="px-4 py-2 bg-slate-50 text-xs font-black text-slate-400 border-b border-slate-100">
                  مستفيدين مطابقين بالنظام العام (انقر للربط والملء التلقائي):
                </div>
                {matchedSuggestions.map(b => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => {
                      setFormData(p => ({
                        ...p,
                        fullName: b.fullName,
                        phone: b.phone || '',
                        region: b.neighborhood || b.city || b.province || p.region,
                        mainBeneficiaryId: b.id
                      }));
                      setShowLookup(false);
                    }}
                    className="w-full text-right px-6 py-3 hover:bg-emerald-50 hover:text-emerald-700 font-bold transition-all text-sm flex justify-between items-center"
                  >
                    <span>{b.fullName}</span>
                    <span className="text-xs bg-emerald-100 text-emerald-800 px-3 py-1 rounded-full font-black">كود: {b.beneficiaryCode}</span>
                  </button>
                ))}
              </div>
            )}
            {formData.mainBeneficiaryId && (
              <p className="text-xs font-bold text-emerald-600 mr-2 flex items-center gap-1">
                <span>✓</span> تم الربط التلقائي بالمستفيد في النظام العام
              </p>
            )}
          </div>
          <div className="grid grid-cols-2 gap-6">
             <div className="space-y-2">
              <label className="text-sm font-black text-slate-700 mr-2">المنطقة</label>
              <input 
                required
                list="adha-regions"
                type="text" 
                value={formData.region}
                onChange={e => setFormData(p => ({ ...p, region: e.target.value }))}
                placeholder="اسم المنطقة/الحي"
                className="w-full px-6 py-4 bg-slate-50 border border-slate-100 rounded-2xl font-bold focus:ring-2 focus:ring-emerald-500 outline-none"
              />
              <datalist id="adha-regions">
                {availableRegions.map(r => <option key={r} value={r} />)}
              </datalist>
            </div>
            <div className="space-y-2">
              <label className="text-sm font-black text-slate-700 mr-2">عدد الحصص</label>
              <input 
                required
                type="number" 
                min={1}
                value={formData.shares}
                onChange={e => setFormData(p => ({ ...p, shares: parseInt(e.target.value) || 1 }))}
                className="w-full px-6 py-4 bg-slate-50 border border-slate-100 rounded-2xl font-bold focus:ring-2 focus:ring-emerald-500 outline-none"
              />
            </div>
          </div>
          <div className="space-y-2">
            <label className="text-sm font-black text-slate-700 mr-2">رقم الهاتف (اختياري)</label>
            <input 
              type="tel" 
              value={formData.phone}
              onChange={e => setFormData(p => ({ ...p, phone: e.target.value }))}
              className="w-full px-6 py-4 bg-slate-50 border border-slate-100 rounded-2xl font-bold focus:ring-2 focus:ring-emerald-500 outline-none"
            />
          </div>
          <div className="flex gap-4 pt-4">
            <button type="submit" className="flex-1 bg-emerald-600 text-white py-5 rounded-3xl font-black shadow-xl shadow-emerald-100 hover:bg-emerald-700 transition-all">حفظ البيانات</button>
            <button type="button" onClick={onClose} className="flex-1 bg-slate-100 text-slate-600 py-5 rounded-3xl font-black hover:bg-slate-200 transition-all">إلغاء</button>
          </div>
        </form>
      </motion.div>
    </div>
  );
}

export function EditAdhaBeneficiaryModal({ user, beneficiary, onClose, availableRegions, collectionName, activityPrefix }: { user: User, beneficiary: any, onClose: () => void, availableRegions: string[], collectionName: string, activityPrefix: string }) {
  const { activeOrgId } = useOrganization();
  const [formData, setFormData] = useState({
    fullName: beneficiary.fullName,
    phone: beneficiary.phone || '',
    region: beneficiary.region,
    shares: beneficiary.shares || 1,
    notes: beneficiary.notes || ''
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEditBeneficiaries(user)) {
      toast.error('ليس لديك صلاحية تعديل مستفيدي الموسم');
      return;
    }

    try {
      const organizationId = requireOrganizationId(activeOrgId);
      await updateDoc(firestoreDoc(db, 'organizations', organizationId, collectionName, beneficiary.id), {
        ...formData,
        organizationId
      });
      await logActivity(user.uid, `تعديل مستفيد ${activityPrefix}`, `تم تعديل بيانات المستفيد ${formData.fullName}`);
      toast.success('تم تحديث البيانات بنجاح');
      onClose();
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, collectionName);
    }
  };

  return (
    <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <motion.div 
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        className="bg-white rounded-[3rem] w-full max-w-xl shadow-2xl overflow-hidden"
        dir="rtl"
      >
        <div className="p-8 border-b border-slate-50 flex items-center justify-between bg-slate-50/50">
          <h2 className="text-2xl font-black text-slate-900">تعديل بيانات المستفيد</h2>
          <button onClick={onClose} className="p-3 hover:bg-white rounded-2xl transition-colors">
            <X className="w-6 h-6 text-slate-400" />
          </button>
        </div>
        <form onSubmit={handleSubmit} className="p-8 space-y-6">
          <div className="space-y-2">
            <label className="text-sm font-black text-slate-700 mr-2">الاسم بالكامل</label>
            <input 
              required
              type="text" 
              value={formData.fullName}
              onChange={e => setFormData(p => ({ ...p, fullName: e.target.value }))}
              className="w-full px-6 py-4 bg-slate-50 border border-slate-100 rounded-2xl font-bold focus:ring-2 focus:ring-emerald-500 outline-none"
            />
          </div>
          <div className="grid grid-cols-2 gap-6">
             <div className="space-y-2">
              <label className="text-sm font-black text-slate-700 mr-2">المنطقة</label>
              <input 
                required
                list="adha-regions-edit"
                type="text" 
                value={formData.region}
                onChange={e => setFormData(p => ({ ...p, region: e.target.value }))}
                className="w-full px-6 py-4 bg-slate-50 border border-slate-100 rounded-2xl font-bold focus:ring-2 focus:ring-emerald-500 outline-none"
              />
              <datalist id="adha-regions-edit">
                {availableRegions.map(r => <option key={r} value={r} />)}
              </datalist>
            </div>
            <div className="space-y-2">
              <label className="text-sm font-black text-slate-700 mr-2">عدد الحصص</label>
              <input 
                required
                type="number" 
                min={1}
                value={formData.shares}
                onChange={e => setFormData(p => ({ ...p, shares: parseInt(e.target.value) || 1 }))}
                className="w-full px-6 py-4 bg-slate-50 border border-slate-100 rounded-2xl font-bold focus:ring-2 focus:ring-emerald-500 outline-none"
              />
            </div>
          </div>
          <div className="space-y-2">
            <label className="text-sm font-black text-slate-700 mr-2">رقم الهاتف (اختياري)</label>
            <input 
              type="tel" 
              value={formData.phone}
              onChange={e => setFormData(p => ({ ...p, phone: e.target.value }))}
              className="w-full px-6 py-4 bg-slate-50 border border-slate-100 rounded-2xl font-bold focus:ring-2 focus:ring-emerald-500 outline-none"
            />
          </div>
          <div className="flex gap-4 pt-4">
            <button type="submit" className="flex-1 bg-emerald-600 text-white py-5 rounded-3xl font-black shadow-xl shadow-emerald-100 hover:bg-emerald-700 transition-all">حفظ التغييرات</button>
            <button type="button" onClick={onClose} className="flex-1 bg-slate-100 text-slate-600 py-5 rounded-3xl font-black hover:bg-slate-200 transition-all">إلغاء</button>
          </div>
        </form>
      </motion.div>
    </div>
  );
}


