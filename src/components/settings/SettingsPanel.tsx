import { useState, useMemo, useCallback } from 'react';
import {
  UserCheck,
  MapPin,
  X,
  PlusCircle,
  Activity,
  RefreshCw,
  CheckCircle2,
  Download
} from 'lucide-react';
import { toast } from 'sonner';
import { User, Beneficiary } from '../../types';
import { useOrganization } from '../dashboard/OrganizationContext';
import { useBeneficiariesData } from '../../modules/store/useBeneficiariesData';
import {
  db,
  doc as firestoreDoc,
  updateDoc,
  OperationType,
  handleFirestoreError,
  logActivity
} from '../../firebase';
import { UserApprovalPanel } from '../../modules/admin/executive-operations/components/UserApprovalPanel';
import { requireOrganizationId } from '../../lib/security/organizationScope';
import { cn } from '../../lib/utils';
import { PersonalSignatureCapture, type PersonalSignatureCaptureValue } from '../shared/PersonalSignatureCapture';
import { SignatureDisplay } from '../shared/SignatureDisplay';
import { savePersonalSignature, formatSignatureSaveError } from '../../lib/signature/savePersonalSignature';

export function SettingsPanel({ 
  user, 
  users,
  deferredPrompt,
  onInstall,
  beneficiaries,
  onUserUpdated
}: { 
  user: User, 
  users: User[],
  deferredPrompt: any,
  onInstall: () => void,
  beneficiaries: Beneficiary[],
  onUserUpdated?: (user: User) => void
}) {
  const { activeOrgId } = useOrganization();
  useBeneficiariesData(activeOrgId);
  const [captureValue, setCaptureValue] = useState<PersonalSignatureCaptureValue | null>(null);
  const handleCaptureChange = useCallback((value: PersonalSignatureCaptureValue) => {
    setCaptureValue(value);
  }, []);
  const [isSaving, setIsSaving] = useState(false);
  // States for bulk operations
  const [bulkProgress, setBulkProgress] = useState<number | null>(null);
  const [bulkMessage, setBulkMessage] = useState<string>('');
  
  const [customBulkArea, setCustomBulkArea] = useState<string>('');
  const [customBulkReferrer, setCustomBulkReferrer] = useState<string>('');
  const [customBulkProgress, setCustomBulkProgress] = useState<number | null>(null);
  const [customBulkMessage, setCustomBulkMessage] = useState<string>('');
  const getFashnSafatCases = () => {
    return beneficiaries.filter(b => {
      const city = (b.city || '').trim();
      const neighborhood = (b.neighborhood || '').trim();
      const address = (b.address || '').trim();
      
      const val = (city + ' ' + neighborhood + ' ' + address).replace(/\s+/g, '');
      const normVal = val.replace(/أ|إ|آ/g, 'ا').replace(/ة/g, 'ه');
      
      const containsFashn = normVal.includes('الفشن');
      const containsSafat = normVal.includes('صفط');
      
      return containsFashn && containsSafat;
    });
  };
  const fashnCases = getFashnSafatCases();
  const casesToUpdate = fashnCases.filter(b => (b.referredBy || '').trim() !== 'محمود صلاح');
  const handleFashnSafatUpdate = async () => {
    if (casesToUpdate.length === 0) {
      toast.info('جميع حالات منطقة الفشن صفط العرفا محدثة بالفعل!');
      return;
    }
    
    setBulkProgress(0);
    setBulkMessage('جاري بدء تحديث البيانات...');
    let successCount = 0;
    
    for (let i = 0; i < casesToUpdate.length; i++) {
      const b = casesToUpdate[i];
      try {
        const organizationId = requireOrganizationId(activeOrgId);
        await updateDoc(firestoreDoc(db, 'organizations', organizationId, 'beneficiaries', b.id), {
          referredBy: 'محمود صلاح',
          organizationId,
          updatedAt: new Date().toISOString(),
          updatedBy: user.uid,
          updatedByName: user.name || 'المشرف'
        });
        successCount++;
        const p = Math.round(((i + 1) / casesToUpdate.length) * 100);
        setBulkProgress(p);
        setBulkMessage(`جاري تحديث الحالة (${i + 1} من ${casesToUpdate.length}): ${b.fullName}`);
      } catch (err) {
        console.error('Error updating beneficiary:', b.fullName, err);
      }
    }
    
    await logActivity(user.uid, 'تحديث جماعي للوسطاء', `تم تعيين محمود صلاح كوسيط لـ ${successCount} حالة في الفشن صفط العرفا`);
    toast.success(`تم تحديث ${successCount} حالة بنجاح!`);
    setBulkProgress(null);
    setBulkMessage('');
  };
  const uniqueAreas = useMemo(() => {
    const set = new Set<string>();
    beneficiaries.forEach(b => {
      let area = '';
      if (b.city && b.neighborhood) area = `${b.city} - ${b.neighborhood}`;
      else area = b.city || b.neighborhood || 'غير محدد';
      if (area && area !== 'غير محدد') set.add(area);
    });
    return Array.from(set).sort();
  }, [beneficiaries]);
  const customMatchingCases = useMemo(() => {
    if (!customBulkArea) return [];
    return beneficiaries.filter(b => {
      let area = '';
      if (b.city && b.neighborhood) area = `${b.city} - ${b.neighborhood}`;
      else area = b.city || b.neighborhood || 'غير محدد';
      return area === customBulkArea && (b.referredBy || '') !== customBulkReferrer.trim();
    });
  }, [beneficiaries, customBulkArea, customBulkReferrer]);
  const handleCustomBulkUpdate = async () => {
    if (!customBulkArea) {
      toast.error('الرجاء اختيار المنطقة المستهدفة.');
      return;
    }
    if (!customBulkReferrer.trim()) {
      toast.error('الرجاء كتابة اسم الوسيط الجديد.');
      return;
    }
    if (customMatchingCases.length === 0) {
      toast.info('جميع حالات هذه المنطقة محدثة بالفعل بالاسم المختار!');
      return;
    }
    setCustomBulkProgress(0);
    setCustomBulkMessage('جاري بدء تحديث البيانات...');
    let successCount = 0;
    for (let i = 0; i < customMatchingCases.length; i++) {
      const b = customMatchingCases[i];
      try {
        const organizationId = requireOrganizationId(activeOrgId);
        await updateDoc(firestoreDoc(db, 'organizations', organizationId, 'beneficiaries', b.id), {
          referredBy: customBulkReferrer.trim(),
          organizationId,
          updatedAt: new Date().toISOString(),
          updatedBy: user.uid,
          updatedByName: user.name || 'المشرف'
        });
        successCount++;
        const p = Math.round(((i + 1) / customMatchingCases.length) * 100);
        setCustomBulkProgress(p);
        setCustomBulkMessage(`جاري تحديث الحالة (${i + 1} من ${customMatchingCases.length}): ${b.fullName}`);
      } catch (err) {
        console.error('Error updating beneficiary:', b.fullName, err);
      }
    }
    await logActivity(user.uid, 'تحديث جماعي للوسطاء', `تم تعيين ${customBulkReferrer} كوسيط لـ ${successCount} حالة في ${customBulkArea}`);
    toast.success(`تم تحديث ${successCount} حالة بنجاح في منطقة ${customBulkArea}!`);
    setCustomBulkProgress(null);
    setCustomBulkMessage('');
    setCustomBulkReferrer('');
  };
  const handleSaveSignature = async () => {
    if (!captureValue) {
      toast.error('يرجى إعداد التوقيع أولاً.');
      return;
    }
    const hasContent =
      captureValue.signatureType === 'typed'
        ? Boolean(captureValue.personalSignature.trim())
        : captureValue.signatureType === 'drawn'
          ? Boolean(captureValue.personalSignature)
          : Boolean(captureValue.imageFile || captureValue.signatureImageUrl);
    if (!hasContent) {
      toast.error('يرجى إكمال التوقيع قبل الحفظ.');
      return;
    }

    setIsSaving(true);
    try {
      const updated = await savePersonalSignature({
        user,
        organizationId: activeOrgId,
        payload: {
          ...captureValue,
          previousStoragePath: user.signatureStoragePath
        }
      });
      onUserUpdated?.(updated);
      toast.success('تم حفظ التوقيع الشخصي');
    } catch (err) {
      console.error(err);
      handleFirestoreError(err, OperationType.UPDATE, 'users');
      toast.error(formatSignatureSaveError(err));
    } finally {
      setIsSaving(false);
    }
  };
  // mx-auto: a bare max-width block in an RTL layout hugs the right edge and
  // leaves the whole left half of the page empty.
  return (
    <div className="max-w-2xl mx-auto space-y-8">
      {user.role === 'Admin' && (
        <div className="space-y-4">
          <div className="flex items-center gap-3 mb-2 px-2">
            <div className="p-2 bg-amber-100 text-amber-600 rounded-xl">
              <UserCheck className="w-5 h-5" />
            </div>
            <h3 className="text-xl font-bold text-slate-900">طلبات انضمام المستخدمين</h3>
          </div>
          <UserApprovalPanel users={users} />
        </div>
      )}
      <div className="bg-white p-8 rounded-3xl border border-slate-100 shadow-sm">
        <h3 className="text-xl font-bold text-slate-900 mb-8">إعدادات الحساب</h3>
        <div className="space-y-6">
          <div className="space-y-4">
            <label className="text-sm font-bold text-slate-700">التوقيع الشخصي (يظهر في الاعتمادات وسندات الصرف)</label>
            <PersonalSignatureCapture user={user} onChange={handleCaptureChange} />
            <div className="rounded-2xl border border-emerald-100 bg-emerald-50/60 px-4 py-5 min-h-[96px] flex flex-col items-center justify-center gap-2">
              <p className="text-[11px] font-black text-emerald-800">المعاينة الحالية</p>
              <SignatureDisplay source={user} fallbackName={user.name} maxImageHeight={56} />
            </div>
            <button 
              onClick={handleSaveSignature}
              disabled={isSaving}
              className="w-full bg-emerald-600 text-white px-6 py-3 rounded-xl font-bold hover:bg-emerald-700 transition-colors disabled:opacity-50"
            >
              {isSaving ? 'جاري الحفظ...' : 'حفظ التوقيع الشخصي'}
            </button>
          </div>
        </div>
      </div>
      <div className="bg-white p-8 rounded-3xl border border-slate-100 shadow-sm">
        <h3 className="text-xl font-bold text-slate-900 mb-8">إعدادات النظام</h3>
        <div className="space-y-6">
          {user.role === 'Admin' && (
            <>
              <div className="p-6 bg-slate-50 rounded-[2rem] border border-slate-100 space-y-4">
                <div className="flex items-center gap-3 mb-2">
                  <div className="p-2 bg-blue-100 text-blue-600 rounded-xl">
                    <MapPin className="w-5 h-5" />
                  </div>
                  <h4 className="font-bold text-slate-900">إدارة المناطق الجغرافية</h4>
                </div>
                <p className="text-xs text-slate-500 mb-4">تحديد المناطق التي يغطيها البرنامج لتسهيل الفرز والتقارير.</p>
                <div className="flex flex-wrap gap-2">
                  {['منطقة 1', 'منطقة 2', 'منطقة 3'].map(area => (
                    <span key={area} className="px-3 py-1.5 bg-white border border-slate-200 rounded-full text-xs font-bold text-slate-700 flex items-center gap-2">
                      {area}
                      <button className="text-slate-300 hover:text-red-500 transition-colors"><X className="w-3 h-3" /></button>
                    </span>
                  ))}
                  <button className="px-3 py-1.5 bg-blue-600 text-white rounded-full text-xs font-bold hover:bg-blue-700 transition-all flex items-center gap-1">
                    <PlusCircle className="w-3 h-3" />
                    إضافة جديد
                  </button>
                </div>
              </div>
              {/* أدوات التعديل الجماعي والصيانة للمستفيدين */}
              <div className="p-6 bg-slate-50 rounded-[2rem] border border-slate-100 space-y-6">
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-amber-100 text-amber-700 rounded-xl">
                    <Activity className="w-5 h-5" />
                  </div>
                  <h4 className="font-bold text-slate-900">أدوات تعديل البيانات والصيانة الجماعية</h4>
                </div>
                
                {/* 1. أداة تسكين مستفيدي الفشن صفط العرفا لـ محمود صلاح */}
                <div className="bg-white p-5 rounded-2xl border border-slate-150 space-y-3 shadow-sm text-right leading-relaxed">
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse"></span>
                    <h5 className="font-bold text-sm text-slate-800">تحديث مستفيدي (الفشن صفط العرفا) إلى محمود صلاح</h5>
                  </div>
                  
                  <div className="grid grid-cols-2 gap-4 bg-slate-50 p-3.5 rounded-xl border border-slate-100 text-xs text-slate-600">
                    <div>
                      <span className="font-bold text-slate-500 block">إجمالي حالات المنطقة:</span>
                      <span className="text-base font-black text-slate-900">{fashnCases.length} مستفيد</span>
                    </div>
                    <div>
                      <span className="font-bold text-slate-500 block">مستهدفين بالتحديث الباقي:</span>
                      <span className="text-base font-black text-emerald-600">{casesToUpdate.length} مستفيد</span>
                    </div>
                  </div>
                  {bulkProgress !== null ? (
                    <div className="space-y-2 mt-2">
                      <div className="w-full bg-slate-100 rounded-full h-2.5 overflow-hidden">
                        <div className="bg-emerald-600 h-2.5 rounded-full transition-all duration-300" style={{ width: `${bulkProgress}%` }}></div>
                      </div>
                      <p className="text-[10px] font-bold text-emerald-700 text-center animate-pulse">{bulkMessage}</p>
                    </div>
                  ) : (
                    <button
                      onClick={handleFashnSafatUpdate}
                      disabled={casesToUpdate.length === 0}
                      className={cn(
                        "w-full py-2.5 px-4 rounded-xl text-xs font-black transition-all flex items-center justify-center gap-2 shadow-sm",
                        casesToUpdate.length > 0
                          ? "bg-slate-900 text-white hover:bg-black"
                          : "bg-slate-100 text-slate-400 cursor-not-allowed"
                      )}
                    >
                      <RefreshCw className="w-4 h-4" />
                      {casesToUpdate.length === 0 ? 'جميع الحالات محدثة بنجاح ✓' : `تحديث الـ ${casesToUpdate.length} حالة الآن`}
                    </button>
                  )}
                </div>
                {/* 2. أداة التحديث الجماعي الشاملة لأي منطقة */}
                <div className="bg-white p-5 rounded-2xl border border-slate-150 space-y-4 shadow-sm text-right leading-relaxed">
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-blue-500"></span>
                    <h5 className="font-bold text-sm text-slate-800">أداة التحديث الجماعي المخصصة للوسطاء</h5>
                  </div>
                  <div className="space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-slate-600 block">اختر المنطقة الجغرافية في قاعدة البيانات</label>
                        <select
                          className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-bold text-slate-800"
                          value={customBulkArea}
                          onChange={e => setCustomBulkArea(e.target.value)}
                        >
                          <option value="">-- اختر منطقة --</option>
                          {uniqueAreas.map(area => (
                            <option key={area} value={area}>{area}</option>
                          ))}
                        </select>
                      </div>
                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-slate-600 block">اسم الوسيط / جهة التعريف المطلوب تعيينها</label>
                        <input
                          type="text"
                          placeholder="مثال: محمود صلاح"
                          className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-bold text-slate-800"
                          value={customBulkReferrer}
                          onChange={e => setCustomBulkReferrer(e.target.value)}
                        />
                      </div>
                    </div>
                    {customBulkArea && (
                      <div className="text-[11px] font-bold bg-blue-50 text-blue-800 p-2.5 rounded-lg border border-blue-100">
                        وجدنا {beneficiaries.filter(b => {
                          let ar = '';
                          if (b.city && b.neighborhood) ar = `${b.city} - ${b.neighborhood}`;
                          else ar = b.city || b.neighborhood || 'غير محدد';
                          return ar === customBulkArea;
                        }).length} حالة في منطقة "{customBulkArea}"، منها ({customMatchingCases.length}) حالة تطلب تحديث الاسم لـ "{customBulkReferrer || 'لم يحدد بعد'}".
                      </div>
                    )}
                    {customBulkProgress !== null ? (
                      <div className="space-y-2">
                        <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
                          <div className="bg-blue-600 h-2 rounded-full transition-all duration-300" style={{ width: `${customBulkProgress}%` }}></div>
                        </div>
                        <p className="text-[10px] font-bold text-blue-700 text-center animate-pulse">{customBulkMessage}</p>
                      </div>
                    ) : (
                      <button
                        onClick={handleCustomBulkUpdate}
                        disabled={!customBulkArea || !customBulkReferrer.trim() || customMatchingCases.length === 0}
                        className={cn(
                          "w-full py-2.5 px-4 rounded-xl text-xs font-black transition-all flex items-center justify-center gap-2 shadow-sm",
                          customBulkArea && customBulkReferrer.trim() && customMatchingCases.length > 0
                            ? "bg-blue-600 text-white hover:bg-blue-700"
                            : "bg-slate-100 text-slate-400 cursor-not-allowed"
                        )}
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        تطبيق التعديل الجماعي المخصص
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </>
          )}
          <div className="flex items-center justify-between p-4 bg-slate-50 rounded-2xl">
          <div>
            <p className="font-bold text-slate-900">إشعارات النظام</p>
            <p className="text-sm text-slate-500">تفعيل الإشعارات الفورية للطلبات الجديدة</p>
          </div>
          <div className="w-12 h-6 bg-emerald-600 rounded-full relative">
            <div className="absolute left-1 top-1 w-4 h-4 bg-white rounded-full"></div>
          </div>
        </div>
        <div className="flex items-center justify-between p-4 bg-slate-50 rounded-2xl">
          <div>
            <p className="font-bold text-slate-900">النسخ الاحتياطي</p>
            <p className="text-sm text-slate-500">آخر نسخة احتياطية: منذ ساعتين</p>
          </div>
          <button className="bg-slate-900 text-white px-4 py-2 rounded-xl text-sm font-bold">نسخ الآن</button>
        </div>
      </div>
    </div>
    <div className="bg-white p-8 rounded-3xl border border-slate-100 shadow-sm">
      <h3 className="text-xl font-bold text-slate-900 mb-8">تطبيق النظام</h3>
        <div className="space-y-6">
          <div className="p-6 bg-slate-50 rounded-[2rem] border border-slate-200 border-dashed text-center space-y-4">
            <div className="w-24 h-24 flex items-center justify-center mx-auto mb-4">
              <img src="/branding/logo-icon.png" alt="Logo" className="w-full h-full object-contain mix-blend-multiply" />
            </div>
            <h4 className="font-bold text-slate-900">تثبيت النظام على جهازك</h4>
            <p className="text-sm text-slate-500 mb-6">احصل على وصول أسرع وتجربة أفضل من خلال تثبيت النظام كتطبيق على هاتفك أو جهاز الكمبيوتر.</p>
            
            <div className="flex flex-col gap-3">
              <button 
                onClick={onInstall}
                disabled={!deferredPrompt}
                className={cn(
                  "w-full py-4 rounded-2xl font-bold transition-all flex items-center justify-center gap-2",
                  deferredPrompt 
                    ? "bg-emerald-600 text-white hover:bg-emerald-700 shadow-lg shadow-emerald-200" 
                    : "bg-slate-200 text-slate-500 cursor-not-allowed"
                )}
              >
                <Download className="w-5 h-5" />
                {deferredPrompt ? 'تثبيت التطبيق الآن' : 'التطبيق مثبت بالفعل أو غير مدعوم'}
              </button>
              <button 
                onClick={() => {
                  if (confirm('هل تريد إعادة تحميل النظام بالكامل لمسح الذاكرة المؤقتة؟')) {
                    window.location.reload();
                  }
                }}
                className="w-full py-4 text-slate-500 font-bold hover:bg-slate-100 rounded-2xl transition-all flex items-center justify-center gap-2"
              >
                <RefreshCw className="w-5 h-5" />
                تحديث النظام / مسح الذاكرة المؤقتة
              </button>
            </div>
            
            {!deferredPrompt && (
              <div className="mt-4 p-4 bg-blue-50 text-blue-700 rounded-2xl text-xs font-bold leading-relaxed text-right text-blue-800">
                إذا لم يظهر زر التثبيت، يمكنك استخدام خاصية "إضافة إلى الشاشة الرئيسية" (Add to Home Screen) من إعدادات متصفحك يدوياً.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
