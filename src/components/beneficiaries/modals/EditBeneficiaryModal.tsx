import * as React from 'react';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import {
  AlertTriangle, Check, ExternalLink, File, Loader2, Paperclip, Trash2, Upload, X
} from 'lucide-react';
import {
  auth, db, storage, doc as firestoreDoc, setDoc,
  logActivity, ref as fbRef, uploadBytes, getDownloadURL,
  STORAGE_OPTIONAL_WARNING_MESSAGE, STORAGE_UPLOAD_ERROR_MESSAGE
} from '../../../firebase';
import { Beneficiary, PERMISSIONS, User } from '../../../types';
import {
  cn,
  findPotentialDuplicateBeneficiaries,
} from '../../../lib/utils';
import { compressImage } from '../../../lib/imageUtils';
import { useOrganization } from '../../dashboard/OrganizationContext';
import {
  createPendingAttachment,
  fileToDataUrl,
  hasPermission,
  requireOrganizationId,
} from './shared';

export function EditBeneficiaryModal({ beneficiary, onClose, user, beneficiaries }: { beneficiary: Beneficiary, onClose: () => void, user: User, beneficiaries: Beneficiary[] }) {
  const { activeOrgId } = useOrganization();
  const [formData, setFormData] = useState({ ...beneficiary });
  const [selectedFiles, setSelectedFiles] = useState<{ file: File, category: string }[]>([]);
  const [isUploading, setIsUploading] = useState(false);
  const [isCompressing, setIsCompressing] = useState(false);
  const [error, setError] = useState('');
  const [idWarning, setIdWarning] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const matches = findPotentialDuplicateBeneficiaries(formData, beneficiaries, beneficiary.id);
    if (matches.length > 0) {
      setIdWarning(`توجد ${matches.length} حالة محتملة التكرار. أقرب تطابق: ${matches[0].beneficiary.fullName}`);
    } else {
      setIdWarning('');
    }
  }, [formData, beneficiaries, beneficiary.id]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hasPermission(user, PERMISSIONS.EDIT_BENEFICIARIES)) {
      toast.error('ليس لديك صلاحية تعديل المستفيدين');
      return;
    }

    setIsUploading(true);
    setError('');
    let attachmentUploadSkipped = false;
    
    const savePromise = async () => {
      try {
        const organizationId = requireOrganizationId(activeOrgId);
        const normalizedNationalId = String(formData.nationalId || '').trim();
        const exactLocalDuplicate = beneficiaries.find(item =>
          item.id !== beneficiary.id &&
          String(item.nationalId || '').trim() === normalizedNationalId
        );
        if (exactLocalDuplicate) {
          throw new Error(`لا يمكن حفظ التعديل لأن الرقم القومي مسجل بالفعل للحالة: ${exactLocalDuplicate.fullName}`);
        }
        const duplicateMatches = findPotentialDuplicateBeneficiaries(formData, beneficiaries, beneficiary.id);
        if (duplicateMatches.length > 0) {
          const confirmed = window.confirm(`توجد ${duplicateMatches.length} حالة محتملة التكرار. هل تريد حفظ التعديل مع تسجيل تجاوز التحذير؟`);
          if (!confirmed) {
            throw new Error('تم إيقاف الحفظ لمراجعة الحالات المحتملة التكرار.');
          }
          await logActivity(user.uid, 'تجاوز تحذير تكرار مستفيد', `تم تجاوز تحذير تكرار عند تعديل: ${formData.fullName}. أقرب تطابق: ${duplicateMatches[0].beneficiary.fullName}`);
        }
        // Upload new files in parallel
        const uploadPromises = selectedFiles.map(async ({ file, category }) => {
          const safeCategory = category.replace(/\s/g, '_');
          const storagePath = beneficiary.beneficiaryCode
            ? `organizations/${organizationId}/beneficiaries/${beneficiary.beneficiaryCode}`
            : `organizations/${organizationId}/beneficiaries/${beneficiary.id}`;
          const attachmentPath = `${storagePath}/attachments/${safeCategory}/${Date.now()}_${file.name}`;
          try {
            const fileRef = fbRef(storage, attachmentPath);
            const snapshot = await uploadBytes(fileRef, file);
            const url = await getDownloadURL(snapshot.ref);
            return { name: file.name, url, category };
          } catch (uploadErr) {
            console.error("File upload failed in edit:", file.name, uploadErr);
            attachmentUploadSkipped = true;
            return createPendingAttachment(file, category, attachmentPath, 'beneficiary', beneficiary.id, organizationId, 'attachments');
          }
        });
        const uploadedNewAttachments = await Promise.all(uploadPromises);
        const newAttachments = [...(formData.attachments || []), ...uploadedNewAttachments];

        // Prepare data for save
        const { id, ...dataToSave } = formData;

        await setDoc(firestoreDoc(db, 'organizations', organizationId, 'beneficiaries', beneficiary.id), {
          ...dataToSave,
          attachments: newAttachments,
          organizationId,
          updatedAt: new Date().toISOString(),
          updatedBy: user.uid,
          updatedByName: user.name
        }, { merge: true });

        // Log activity in background
        logActivity(user.uid, 'تعديل مستفيد', `تم تعديل بيانات المستفيد: ${formData.fullName}`, beneficiary, formData).catch(console.error);
      } catch (err) {
        console.error("Edit operation failed:", err);
        throw err;
      }
    };

    toast.promise(savePromise(), {
      loading: 'جاري ضغط الملفات الجديدة، الرفع، وتحديث البيانات... يرجى الانتظار',
      success: () => {
        setIsUploading(false);
        onClose();
        if (attachmentUploadSkipped) {
          toast.warning(STORAGE_OPTIONAL_WARNING_MESSAGE);
        }
        return 'تم تحديث بيانات المستفيد بنجاح الكترونياً';
      },
      error: (err) => {
        setIsUploading(false);
        const errorMessage = err instanceof Error ? err.message : String(err);
        setError(errorMessage);
        if (errorMessage === STORAGE_UPLOAD_ERROR_MESSAGE) {
          return STORAGE_UPLOAD_ERROR_MESSAGE;
        }
        if (errorMessage.includes('Insufficient permissions')) {
          return 'عذراً، لا تمتلك الصلاحيات الكافية لهذه العملية.';
        }
        return 'عذراً، حدث خطأ أثناء الحفظ. يرجى المحاولة مرة أخرى.';
      }
    });
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-2 sm:p-4 bg-slate-900/50 backdrop-blur-sm overflow-y-auto">
      <div className="bg-white w-full max-w-6xl rounded-3xl shadow-2xl overflow-hidden max-h-[98vh] flex flex-col my-auto">
        <div className="p-6 border-b border-slate-100 flex justify-between items-center bg-slate-50">
          <h3 className="text-xl font-bold text-slate-900">تعديل بيانات المستفيد</h3>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600"><X /></button>
        </div>
        <form onSubmit={handleSubmit} className="p-8 space-y-8 overflow-y-auto">
          {error && <div className="p-4 bg-red-50 text-red-600 rounded-2xl text-sm font-bold">{error}</div>}
          
          {/* Section 1: Registration Data */}
          <section className="space-y-4">
            <h4 className="font-bold text-emerald-600 border-b pb-2">أولاً: بيانات تسجيل الحالة</h4>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-500">رقم الحالة</label>
                <input disabled type="text" className="w-full px-4 py-2.5 bg-slate-100 rounded-xl border-none text-slate-500" value={formData.beneficiaryCode || ''} />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-500">تاريخ تقديم الطلب</label>
                <input type="date" className="w-full px-4 py-2.5 bg-slate-50 rounded-xl border-none focus:ring-2 focus:ring-emerald-500" value={formData.applicationDate || ''} onChange={e => setFormData({...formData, applicationDate: e.target.value})} />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-500">أسم الموظف/المتطوع الذي سجل الحالة</label>
                <input type="text" className="w-full px-4 py-2.5 bg-slate-50 rounded-xl border-none focus:ring-2 focus:ring-emerald-500" value={formData.registeredBy || ''} onChange={e => setFormData({...formData, registeredBy: e.target.value})} />
              </div>
              <div className="space-y-1 md:col-span-3">
                <label className="text-xs font-bold text-slate-700">الوسيط / الشخص الذي أحضر الحالة (الجهة المعرّفة) <span className="text-red-500 font-bold">*</span></label>
                <input 
                  required 
                  type="text" 
                  placeholder="مثال: الشيخ أحمد، الأستاذ محمد، جهة وسيطة، المندوب محمود..." 
                  className="w-full px-4 py-2.5 bg-slate-50 rounded-xl border-none focus:ring-2 focus:ring-emerald-500 font-bold text-slate-800"
                  value={formData.referredBy || ''} 
                  onChange={e => setFormData({...formData, referredBy: e.target.value})} 
                />
                <p className="text-[10px] text-slate-400 font-bold">هذا الحقل يسمح لك بتصنيف المستفيدين بناءً على الشخص الذي أحضرهم لفرزهم وطباعة كشوفات مخصصة بأسماء الحالات التابعة لكل شخص.</p>
              </div>
            </div>
          </section>

          {/* Section 2: Personal Data */}
          <section className="space-y-4">
            <h4 className="font-bold text-emerald-600 border-b pb-2">ثانياً: البيانات الشخصية للمستفيد</h4>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-500">الاسم الرباعي</label>
                <input required type="text" className="w-full px-4 py-2.5 bg-slate-50 rounded-xl border-none focus:ring-2 focus:ring-emerald-500" value={formData.fullName || ''} onChange={e => setFormData({...formData, fullName: e.target.value})} />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-500">الرقم القومي</label>
                <input 
                  required 
                  type="text" 
                  maxLength={14} 
                  className={cn(
                    "w-full px-4 py-2.5 bg-slate-50 rounded-xl border-none focus:ring-2 transition-all",
                    idWarning ? "ring-2 ring-amber-500 bg-amber-50" : "focus:ring-emerald-500"
                  )} 
                  value={formData.nationalId || ''} 
                  onChange={e => setFormData({...formData, nationalId: e.target.value})} 
                />
                {idWarning && <p className="text-[10px] font-bold text-amber-600 mt-1">{idWarning}</p>}
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-500">تاريخ الميلاد</label>
                <input type="date" className="w-full px-4 py-2.5 bg-slate-50 rounded-xl border-none focus:ring-2 focus:ring-emerald-500" value={formData.birthDate || ''} onChange={e => setFormData({...formData, birthDate: e.target.value})} />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-500">السن</label>
                <input type="number" className="w-full px-4 py-2.5 bg-slate-50 rounded-xl border-none focus:ring-2 focus:ring-emerald-500" value={formData.age || 0} onChange={e => setFormData({...formData, age: parseInt(e.target.value) || 0})} />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-500">النوع</label>
                <select className="w-full px-4 py-2.5 bg-slate-50 rounded-xl border-none focus:ring-2 focus:ring-emerald-500" value={formData.gender || ''} onChange={e => setFormData({...formData, gender: e.target.value as any})}>
                  <option value="" disabled hidden>اختر...</option>
                  <option value="ذكر">ذكر</option>
                  <option value="أنثى">أنثى</option>
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-500">الحالة الاجتماعية</label>
                <select className="w-full px-4 py-2.5 bg-slate-50 rounded-xl border-none focus:ring-2 focus:ring-emerald-500" value={formData.maritalStatus || ''} onChange={e => setFormData({...formData, maritalStatus: e.target.value})}>
                  <option value="" disabled hidden>اختر...</option>
                  <option value="أعزب">أعزب</option>
                  <option value="متزوج">متزوج</option>
                  <option value="مطلق">مطلق</option>
                  <option value="أرمل">أرمل</option>
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-500">المؤهل الدراسي</label>
                <input type="text" className="w-full px-4 py-2.5 bg-slate-50 rounded-xl border-none focus:ring-2 focus:ring-emerald-500" value={formData.qualification || ''} onChange={e => setFormData({...formData, qualification: e.target.value})} />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-500">المهنة</label>
                <input type="text" className="w-full px-4 py-2.5 bg-slate-50 rounded-xl border-none focus:ring-2 focus:ring-emerald-500" value={formData.profession || ''} onChange={e => setFormData({...formData, profession: e.target.value})} />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-500">جهة العمل</label>
                <input type="text" className="w-full px-4 py-2.5 bg-slate-50 rounded-xl border-none focus:ring-2 focus:ring-emerald-500" value={formData.workplace || ''} onChange={e => setFormData({...formData, workplace: e.target.value})} />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-500">رقم الهاتف</label>
                <input required type="text" className="w-full px-4 py-2.5 bg-slate-50 rounded-xl border-none focus:ring-2 focus:ring-emerald-500" value={formData.phone || ''} onChange={e => setFormData({...formData, phone: e.target.value})} />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-500">المحافظة</label>
                <input type="text" className="w-full px-4 py-2.5 bg-slate-50 rounded-xl border-none focus:ring-2 focus:ring-emerald-500" value={formData.province || ''} onChange={e => setFormData({...formData, province: e.target.value})} />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-500">المركز/المدينة</label>
                <input type="text" className="w-full px-4 py-2.5 bg-slate-50 rounded-xl border-none focus:ring-2 focus:ring-emerald-500" value={formData.city || ''} onChange={e => setFormData({...formData, city: e.target.value})} />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-500">القرية/الحي</label>
                <input type="text" className="w-full px-4 py-2.5 bg-slate-50 rounded-xl border-none focus:ring-2 focus:ring-emerald-500" value={formData.neighborhood || ''} onChange={e => setFormData({...formData, neighborhood: e.target.value})} />
              </div>
            </div>
          </section>

          {/* Section 3: Family Data */}
          <section className="space-y-4">
            <h4 className="font-bold text-emerald-600 border-b pb-2">ثالثاً: بيانات الأسرة</h4>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-500">موقع المستفيد في الأسرة</label>
                <input type="text" className="w-full px-4 py-2.5 bg-slate-50 rounded-xl border-none focus:ring-2 focus:ring-emerald-500" value={formData.familyPosition || ''} onChange={e => setFormData({...formData, familyPosition: e.target.value})} placeholder="مثال: الأب، الأم، الابن الأكبر" />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-500">عدد أفراد الأسرة</label>
                <input type="number" className="w-full px-4 py-2.5 bg-slate-50 rounded-xl border-none focus:ring-2 focus:ring-emerald-500" value={formData.familyMembers || 0} onChange={e => setFormData({...formData, familyMembers: parseInt(e.target.value) || 0})} />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-500">عدد الأبناء</label>
                <input type="number" className="w-full px-4 py-2.5 bg-slate-50 rounded-xl border-none focus:ring-2 focus:ring-emerald-500" value={formData.childrenCount || 0} onChange={e => setFormData({...formData, childrenCount: parseInt(e.target.value) || 0})} />
              </div>
            </div>
          </section>

          {/* Section 4: Housing Data */}
          <section className="space-y-4">
            <h4 className="font-bold text-emerald-600 border-b pb-2">رابعاً: بيانات المسكن</h4>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-500">نوع السكن</label>
                <select className="w-full px-4 py-2.5 bg-slate-50 rounded-xl border-none focus:ring-2 focus:ring-emerald-500" value={formData.housingType || ''} onChange={e => setFormData({...formData, housingType: e.target.value as any})}>
                  <option value="" disabled hidden>اختر...</option>
                  <option value="ملك">ملك</option>
                  <option value="إيجار">إيجار</option>
                  <option value="سكن مشترك">سكن مشترك</option>
                  <option value="أخرى">أخرى</option>
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-500">عدد الغرف</label>
                <input type="number" className="w-full px-4 py-2.5 bg-slate-50 rounded-xl border-none focus:ring-2 focus:ring-emerald-500" value={formData.roomsCount || 0} onChange={e => setFormData({...formData, roomsCount: parseInt(e.target.value) || 0})} />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-500">حالة المسكن</label>
                <select className="w-full px-4 py-2.5 bg-slate-50 rounded-xl border-none focus:ring-2 focus:ring-emerald-500" value={formData.housingCondition || ''} onChange={e => setFormData({...formData, housingCondition: e.target.value})}>
                  <option value="" disabled hidden>اختر...</option>
                  <option value="جيدة">جيدة</option>
                  <option value="متوسطة">متوسطة</option>
                  <option value="سيئة">سيئة</option>
                </select>
              </div>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" className="w-5 h-5 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500" checked={formData.hasElectricity} onChange={e => setFormData({...formData, hasElectricity: e.target.checked})} />
                <span className="text-sm font-bold text-slate-700">كهرباء</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" className="w-5 h-5 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500" checked={formData.hasWater} onChange={e => setFormData({...formData, hasWater: e.target.checked})} />
                <span className="text-sm font-bold text-slate-700">مياه</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" className="w-5 h-5 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500" checked={formData.hasSewage} onChange={e => setFormData({...formData, hasSewage: e.target.checked})} />
                <span className="text-sm font-bold text-slate-700">صرف صحي</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" className="w-5 h-5 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500" checked={formData.needsRestoration} onChange={e => setFormData({...formData, needsRestoration: e.target.checked})} />
                <span className="text-sm font-bold text-slate-700">يحتاج ترميم/سقف</span>
              </label>
            </div>
          </section>

          <div className="space-y-6">
            <div className="flex items-center justify-between border-b pb-2">
              <h4 className="font-bold text-emerald-600 flex items-center gap-2">
                <Paperclip className="w-5 h-5" />
                المرفقات والمستندات
              </h4>
            </div>
            
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
              <div className="space-y-4">
                <label className="text-sm font-bold text-slate-700">الوصف التفصيلي الاجتماعي</label>
                <textarea 
                  className="w-full px-4 py-3 bg-slate-50 rounded-2xl border-none focus:ring-2 focus:ring-emerald-500 h-40 font-bold text-lg" 
                  value={formData.notes} 
                  onChange={e => setFormData({...formData, notes: e.target.value})}
                  placeholder="اكتب الوصف الاجتماعي والصحي للحالة..."
                 ></textarea>
              </div>

              <div className="space-y-4">
                <label className="text-sm font-bold text-slate-700">المستندات المرفقة</label>
                
                {/* Existing Attachments */}
                {formData.attachments && formData.attachments.length > 0 && (
                  <div className="grid grid-cols-1 gap-2 mb-4 max-h-[150px] overflow-y-auto pr-2">
                    {formData.attachments.map((file, idx) => (
                      <div key={idx} className="flex items-center justify-between p-3 bg-emerald-50 border border-emerald-100 rounded-xl">
                        <div className="flex flex-col overflow-hidden">
                          <div className="flex items-center gap-2">
                            <File className="w-4 h-4 text-emerald-600 shrink-0" />
                            <span className="text-xs font-bold text-emerald-700 truncate">{file.name}</span>
                          </div>
                          {file.category && <span className="text-[9px] font-bold text-emerald-500/70 mr-6 tracking-tight overflow-hidden text-ellipsis whitespace-nowrap">{file.category}</span>}
                        </div>
                        <div className="flex items-center gap-2">
                          {file.url ? (
                            <a href={file.url} target="_blank" rel="noopener noreferrer" className="p-1.5 text-emerald-400 hover:text-emerald-700 transition-colors">
                              <ExternalLink className="w-4 h-4" />
                            </a>
                          ) : (
                            <span className="text-[9px] font-black text-amber-600 bg-amber-100 px-2 py-1 rounded-lg">بانتظار الرفع</span>
                          )}
                          <button 
                            type="button"
                            onClick={() => {
                              const updated = formData.attachments?.filter((_, i) => i !== idx);
                              setFormData({ ...formData, attachments: updated });
                            }}
                            className="p-1.5 text-emerald-400 hover:text-red-500 transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {/* Upload New */}
                <div 
                  onClick={() => fileInputRef.current?.click()}
                  className="border-2 border-dashed border-slate-200 rounded-2xl p-6 hover:bg-slate-50 transition-colors cursor-pointer flex flex-col items-center justify-center gap-2 group bg-white shadow-sm hover:border-emerald-300"
                >
                  <input 
                    type="file" 
                    ref={fileInputRef} 
                    className="hidden" 
                    multiple 
                    onChange={async e => {
                      if (e.target.files) {
                        const filesArr = Array.from(e.target.files);
                        setIsCompressing(true);
                        try {
                          const processedFiles = await Promise.all(
                            filesArr.map(async file => {
                              if (file.type.startsWith('image/')) {
                                try {
                                  return (await compressImage(file)) as File;
                                } catch (err) {
                                  console.error("Compression failed", err);
                                  return file;
                                }
                              }
                              return file;
                            })
                          );
                          const withCategory = processedFiles.map(f => ({ file: f, category: 'عام' }));
                          setSelectedFiles(prev => [...prev, ...withCategory]);
                        } finally {
                          setIsCompressing(false);
                        }
                      }
                    }} 
                  />
                  <div className="w-12 h-12 rounded-full bg-slate-100 flex items-center justify-center text-slate-400 group-hover:bg-emerald-50 group-hover:text-emerald-500 transition-colors">
                    <Upload className="w-6 h-6" />
                  </div>
                  <p className="text-xs font-bold text-slate-400 group-hover:text-emerald-600 text-center">
                    اضغط لرفع مرفقات جديدة
                  </p>
                </div>

                {selectedFiles.length > 0 && (
                  <div className="mt-4 space-y-2">
                    <p className="text-[10px] font-bold text-emerald-600 px-2 uppercase tracking-wider">ملفات بانتظار الحفظ ({selectedFiles.length})</p>
                    {selectedFiles.map((item, idx) => (
                      <div key={idx} className="bg-slate-50 p-3 rounded-xl border border-slate-200 animate-in slide-in-from-right-4 duration-300" style={{ animationDelay: `${idx * 50}ms` }}>
                        <div className="flex items-center justify-between mb-2">
                          <div className="flex items-center gap-2 overflow-hidden">
                            <Paperclip className="w-4 h-4 text-slate-400 shrink-0" />
                            <span className="text-xs font-bold text-slate-600 truncate">{item.file.name}</span>
                          </div>
                          <button 
                            type="button" 
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedFiles(prev => prev.filter((_, i) => i !== idx));
                            }}
                            className="text-slate-300 hover:text-red-500 transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                        <div className="flex items-center gap-2 mt-2 pt-2 border-t border-slate-100">
                          <span className="text-[10px] font-bold text-slate-400 whitespace-nowrap">مجلد الحفظ:</span>
                          <select
                            value={item.category}
                            onChange={(e) => {
                              const newFiles = [...selectedFiles];
                              newFiles[idx].category = e.target.value;
                              setSelectedFiles(newFiles);
                            }}
                            className="w-full text-[10px] font-bold bg-white border-none rounded-lg focus:ring-0 text-emerald-600 px-2 py-1"
                          >
                            <option value="عام">عام</option>
                            <option value="بطاقة الرقم القومي">بطاقة الرقم القومي</option>
                            <option value="تقارير طبية">تقارير طبية</option>
                            <option value="بحث اجتماعي">بحث اجتماعي</option>
                            <option value="شهادة ميلاد">شهادة ميلاد</option>
                            <option value="مستندات الراتب">مستندات الراتب</option>
                            <option value="أخرى">أخرى</option>
                          </select>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          <button 
            type="submit" 
            disabled={isUploading || isCompressing}
            className="w-full bg-slate-900 text-white py-4 rounded-2xl font-bold hover:bg-slate-800 transition-all shadow-lg flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isUploading ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" />
                جاري الحفظ والمزامنة...
              </>
            ) : isCompressing ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" />
                جاري تقليل حجم الصور لسرعة الرفع...
              </>
            ) : (
              <>
                <Check className="w-5 h-5" />
                تحديث بيانات المستفيد
              </>
            )}
          </button>
        </form>
      </div>
    </div>
  );
}
