import * as React from 'react';
import { Button, Input, Card } from '../../ui/DesignSystem';
import { OcrService } from '../../../services/ocr/OcrService';
import { SpeechService } from '../../../services/speech/SpeechService';
import { offlineStorage } from '../../../services/OfflineStorage';
import { 
  Building2, 
  User, 
  Files, 
  Mic, 
  MicOff, 
  Camera, 
  Check, 
  Plus, 
  Trash2, 
  Award,
  Printer
} from 'lucide-react';
import { toast } from 'sonner';
import { getBrandedOrganizationName } from '../../../config/branding';
import { printGovernmentBeneficiaryForm } from './governmentBeneficiaryFormPrint';

interface GovernmentBeneficiaryFormProps {
  user: any;
  onSave: (data: any) => void;
  onCancel: () => void;
  activeOrgId: string;
}

export const GovernmentBeneficiaryForm: React.FC<GovernmentBeneficiaryFormProps> = ({
  user,
  onSave,
  onCancel,
  activeOrgId
}) => {
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [isListening, setIsListening] = React.useState(false);
  const [speechRecognizer, setSpeechRecognizer] = React.useState<any>(null);

  // Form states matching Government Specs
  const [formData, setFormData] = React.useState<Record<string, any>>({
    // 1. Field officer details
    submitDate: '',
    registeredBy: '',
    broker: '',

    // 2. Beneficiary identity details
    fullName: '',
    nationalId: '',
    birthDate: '',
    age: '',
    gender: '',
    maritalStatus: '',
    profession: '',
    workplace: '',
    province: '',
    center: '',
    village: '',
    phone: '',

    // 3. Family structures
    familyPosition: '',
    familySize: '',
    childrenCount: '',

    // 4. Case studies & text metrics
    caseDescription: '',
    severityScore: '',
    totalFamilyIncome: '',
    rentValue: '',
    debts: '',
    healthStatus: ''
  });

  const [documentFiles, setDocumentFiles] = React.useState<{ name: string; size: string; type: string; preview?: string }[]>([]);
  const fileUploadRef = React.useRef<HTMLInputElement>(null);
  const cameraUploadRef = React.useRef<HTMLInputElement>(null);

  const appendDocumentFile = (file: File, typeLabel?: string) => {
    const reader = new FileReader();
    reader.onload = () => {
      setDocumentFiles(prev => [...prev, {
        name: file.name,
        size: `${(file.size / 1024 / 1024).toFixed(1)} MB`,
        type: typeLabel || file.type || 'مستند',
        preview: typeof reader.result === 'string' ? reader.result : undefined
      }]);
      toast.success(`تم إرفاق الملف: ${file.name}`);
    };
    reader.onerror = () => toast.error('تعذر قراءة الملف.');
    reader.readAsDataURL(file);
  };

  const handleDocumentInput = (e: React.ChangeEvent<HTMLInputElement>, typeLabel?: string) => {
    const files = Array.from(e.target.files || []);
    files.forEach(file => appendDocumentFile(file, typeLabel));
    e.target.value = '';
  };

  // Auto-fill metadata calculations
  React.useEffect(() => {
    if (formData.nationalId.length === 14) {
      // Calculate age/birth from Egyptian 14-digit national ID (e.g. 2920412...)
      try {
        const century = formData.nationalId[0] === '3' ? 2000 : 1900;
        const year = parseInt(formData.nationalId.substring(1, 3));
        const month = parseInt(formData.nationalId.substring(3, 5));
        const day = parseInt(formData.nationalId.substring(5, 7));
        
        const birthDateString = `${century + year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
        const computedAge = new Date().getFullYear() - (century + year);
        const genderCode = parseInt(formData.nationalId[12]);
        const genderVal = genderCode % 2 === 0 ? 'أنثى' : 'ذكر';

        setFormData(prev => ({
          ...prev,
          birthDate: birthDateString,
          age: computedAge,
          gender: genderVal as any
        }));
      } catch (err) {
        // Fallback safely
      }
    }
  }, [formData.nationalId]);

  // Loading drafts auto-saved matching Field research specs
  React.useEffect(() => {
    offlineStorage.getDraft('government-beneficiary-draft').then((draft) => {
      if (draft) {
        setFormData(draft);
        toast.info("تم استرجاع نموذج التسجيل المحفوظ تلقائياً للباحث الميداني.");
      }
    });
  }, []);

  // Clean up any remaining active microphone lock on component unmount
  React.useEffect(() => {
    return () => {
      SpeechService.stopLastDictation();
    };
  }, []);

  // Save drafts debounced
  const triggerAutoSaveDraft = (updated: typeof formData) => {
    offlineStorage.saveDraft('government-beneficiary-draft', updated);
  };

  const handleInputChange = (field: keyof typeof formData, value: any) => {
    const updated = { ...formData, [field]: value };
    setFormData(updated);
    triggerAutoSaveDraft(updated);
  };

  // OCR auto filling helper
  const handleOcrTrigger = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
        toast.error('صيغة الصورة غير مدعومة. استخدم JPG أو PNG أو WebP.');
        e.target.value = '';
        return;
      }
      if (file.size > 7 * 1024 * 1024) {
        toast.error('حجم صورة البطاقة كبير جداً. يرجى اختيار صورة أقل من 7 ميجابايت.');
        e.target.value = '';
        return;
      }

      const reader = new FileReader();
      reader.onload = async () => {
        const base64Data = reader.result as string;
        try {
          const res = await OcrService.parseNationalIdPhoto(base64Data, activeOrgId);
          
          const updated = {
            ...formData,
            fullName: res.fullName,
            nationalId: res.nationalId,
            birthDate: res.birthDate,
            age: res.age,
            gender: res.gender,
            province: res.province,
            village: res.village
          };
          setFormData(updated);
          triggerAutoSaveDraft(updated);
          
          // Store photo in document files
          setDocumentFiles(prev => [...prev, { name: file.name, size: `${(file.size / (1024 * 1024)).toFixed(2)} MB`, type: 'صورة هوية', preview: base64Data }]);
        } catch (error) {
          console.error("OCR analysis failed:", error);
        } finally {
          e.target.value = '';
        }
      };
      reader.onerror = () => {
        toast.error('تعذر قراءة ملف الصورة. يرجى اختيار صورة أخرى.');
        e.target.value = '';
      };
      reader.readAsDataURL(file);
    }
  };

  // Speech Recognition dictation trigger with auto-fallback for blockages
  const handleDictationToggle = async () => {
    if (isListening) {
      SpeechService.stopLastDictation();
      setIsListening(false);
      toast.info("تم إيقاف التسجيل الصوتي وتطبيق النص.");
    } else {
      const checkStatus = await SpeechService.canStartSpeech();
      if (!checkStatus.eligible) {
        toast.dismiss();
        toast.warning(checkStatus.message || "الإملاء الصوتي غير متاح حالياً.");
        return;
      }

      setIsListening(true);
      const originalText = formData.caseDescription || '';

      const rec = SpeechService.startDictation(
        (text) => {
          const newDesc = originalText 
            ? `${originalText.trim()} ${text}` 
            : text;
          handleInputChange('caseDescription', newDesc);
        },
        (listening) => {
          setIsListening(listening);
        },
        (error) => {
          setIsListening(false);
        }
      );

      setSpeechRecognizer(rec);
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      Array.from(e.dataTransfer.files).forEach(file => appendDocumentFile(file));
    }
  };

  const handleFormSubmission = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!formData.fullName || formData.nationalId.length !== 14) {
      toast.error("يرجى التأكد من ملء الاسم الرباعي وبطاقة الرقم القومي (14 رقماً) بشكل سليم.");
      return;
    }

    setIsSubmitting(true);
    try {
      await offlineStorage.removeDraft('government-beneficiary-draft');
      const payload = {
        ...formData,
        submitDate: formData.submitDate || new Date().toISOString().split('T')[0],
        registeredBy: formData.registeredBy || user?.name || '',
        attachments: documentFiles.map(file => ({
          name: file.name,
          url: file.preview || '',
          category: file.type,
          pendingUpload: true,
          uploadError: 'metadata_only_storage_not_uploaded'
        }))
      };
      await Promise.resolve(onSave(payload));
    } catch (err) {
      toast.error("حدث خطأ أثناء حفظ بيانات استمارة البحث الميداني.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handlePrintForm = () => {
    try {
      printGovernmentBeneficiaryForm(formData, getBrandedOrganizationName(activeOrgId));
    } catch {
      toast.error('يرجى السماح بالنوافذ المنبثقة من المتصفح للطباعة.');
    }
  };

  return (
    <form onSubmit={handleFormSubmission} className="space-y-6 md:space-y-8" dir="rtl" onDragOver={handleDragOver} onDrop={handleDrop}>
      {/* SECTION 1: Field officer details block */}
      <Card className="border-emerald-500/20 shadow-lg relative overflow-hidden bg-slate-900/10">
        <div className="absolute top-0 right-0 left-0 h-1 bg-emerald-500" />
        <div className="flex items-center gap-2 mb-4 border-b pb-4 border-slate-200 dark:border-slate-800">
          <Building2 className="w-5 h-5 text-emerald-600" />
          <h3 className="text-xs font-black text-slate-900 dark:text-white leading-none">
            أولاً: بيانات مُدخل وباحث الحالة الميداني
          </h3>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 md:gap-6">
          <Input 
            label="تاريخ الاستبيان المباشر"
            type="date"
            value={formData.submitDate}
            onChange={(e) => handleInputChange('submitDate', e.target.value)}
          />
          <Input 
            label="المستشار الميداني المختص"
            placeholder="اسم الباحث الميداني"
            value={formData.registeredBy}
            onChange={(e) => handleInputChange('registeredBy', e.target.value)}
          />
          <Input 
            label="الوسيط / الجهة المُرشِحة للطلب"
            placeholder="اسم الوسيط أو الجهة المرشّحة"
            value={formData.broker}
            onChange={(e) => handleInputChange('broker', e.target.value)}
          />
        </div>
      </Card>

      {/* SECTION 2: Beneficiary personal stats with OCR */}
      <Card className="border-slate-200/50 shadow-lg relative overflow-hidden">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-5 border-b pb-4 border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2 min-w-0">
            <User className="w-5 h-5 text-emerald-600 shrink-0" />
            <h3 className="text-xs font-black text-slate-900 dark:text-white leading-snug">
              ثانياً: البيانات الرسمية للمستفيد (البطاقة الشخصية)
            </h3>
          </div>

          <label className="flex items-center justify-center gap-2 min-h-[44px] px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black rounded-xl cursor-pointer shadow transition-all active:scale-95 shrink-0">
            <Camera className="w-4 h-4" />
            <span>مسح البطاقة الذكي (OCR)</span>
            <input 
              type="file" 
              accept="image/jpeg,image/png,image/webp" 
              onChange={handleOcrTrigger} 
              className="hidden" 
            />
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 md:gap-6">
          <div className="sm:col-span-2 min-w-0">
            <Input 
              label="الاسم الرباعي كما هو مثبت بالبطاقة"
              placeholder="الاسم الرباعي كاملاً بدون ألقاب"
              value={formData.fullName}
              onChange={(e) => handleInputChange('fullName', e.target.value)}
              required
            />
          </div>
          <div className="sm:col-span-2 min-w-0">
            <Input 
              label="الرقم القومي البطاقة الشخصية (14 خانة)"
              placeholder="14 رقمًا"
              maxLength={14}
              value={formData.nationalId}
              onChange={(e) => handleInputChange('nationalId', e.target.value)}
              required
            />
          </div>

          <Input 
            label="تاريخ الميلاد"
            type="date"
            value={formData.birthDate}
            onChange={(e) => handleInputChange('birthDate', e.target.value)}
          />
          <Input 
            label="العمر الفعلي"
            type="number"
            value={formData.age || ''}
            onChange={(e) => handleInputChange('age', parseInt(e.target.value))}
            disabled
          />
          
          <div className="space-y-2 min-w-0">
            <label className="block text-xs font-black text-slate-700 dark:text-slate-300">
              الجنس
            </label>
            <select 
              className="w-full min-h-[44px] text-sm font-medium px-4 py-3 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
              value={formData.gender}
              onChange={(e) => handleInputChange('gender', e.target.value)}
            >
              <option value="">اختر الجنس</option>
              <option value="ذكر">ذكر</option>
              <option value="أنثى">أنثى</option>
            </select>
          </div>

          <div className="space-y-2 min-w-0">
            <label className="block text-xs font-black text-slate-700 dark:text-slate-300">
              الحالة الاجتماعية
            </label>
            <select 
              className="w-full min-h-[44px] text-sm font-medium px-4 py-3 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
              value={formData.maritalStatus}
              onChange={(e) => handleInputChange('maritalStatus', e.target.value)}
            >
              <option value="">اختر الحالة الاجتماعية</option>
              <option value="متزوج">متزوج / متزوجة</option>
              <option value="أعزب">أعزب / عزباء</option>
              <option value="مطلق">مطلق / مطلقة</option>
              <option value="أرمل">أرمل / أرملة</option>
            </select>
          </div>

          <Input 
            label="المهنة الرسمية"
            placeholder="المهنة"
            value={formData.profession}
            onChange={(e) => handleInputChange('profession', e.target.value)}
          />
          <Input 
            label="جهة العمل ومصدر الرزق"
            placeholder="جهة العمل"
            value={formData.workplace}
            onChange={(e) => handleInputChange('workplace', e.target.value)}
          />

          <Input 
            label="رقم الهاتف للتواصل وسند الصرف"
            placeholder=""
            value={formData.phone}
            onChange={(e) => handleInputChange('phone', e.target.value)}
          />
          <Input 
            label="المحافظة"
            value={formData.province}
            onChange={(e) => handleInputChange('province', e.target.value)}
          />
          <Input 
            label="المركز / الحي"
            value={formData.center}
            onChange={(e) => handleInputChange('center', e.target.value)}
          />
          <Input 
            label="القرية / الشارع"
            placeholder="القرية أو الشارع"
            value={formData.village}
            onChange={(e) => handleInputChange('village', e.target.value)}
          />
        </div>
      </Card>

      {/* SECTION 3: FAMILY BREAKDOWN */}
      <Card className="border-slate-200/50 shadow-lg">
        <div className="flex items-center gap-2 mb-4 border-b pb-4 border-slate-200 dark:border-slate-800">
          <Award className="w-5 h-5 text-emerald-600" />
          <h3 className="text-xs font-black text-slate-900 dark:text-white leading-none">
            ثالثاً: بيانات أسرة المستفيد
          </h3>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 md:gap-6">
          <div className="space-y-2 min-w-0">
            <label className="block text-xs font-black text-slate-700 dark:text-slate-300">
              الدور العائلي للمستفيد
            </label>
            <select 
              className="w-full min-h-[44px] text-sm font-medium px-4 py-3 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
              value={formData.familyPosition}
              onChange={(e) => handleInputChange('familyPosition', e.target.value)}
            >
              <option value="">اختر الدور العائلي</option>
              <option value="رب الأسرة">رب الأسرة المعول</option>
              <option value="زوج">زوج / زوجة</option>
              <option value="ابن">ابن / ابنة</option>
              <option value="وصي">وصي / كفيل شرعي</option>
            </select>
          </div>

          <Input 
            label="إجمالي عدد أفراد الأسرة بالمنزل"
            type="number"
            value={formData.familySize || ''}
            onChange={(e) => handleInputChange('familySize', e.target.value ? parseInt(e.target.value) : '')}
          />

          <Input 
            label="عدد الأطفال / الأبناء تحت السن"
            type="number"
            value={formData.childrenCount || ''}
            onChange={(e) => handleInputChange('childrenCount', e.target.value ? parseInt(e.target.value) : '')}
          />
        </div>
      </Card>

      {/* SECTION 4: Narrative speech inputs & attachments with compressions */}
      <Card className="border-slate-200/50 shadow-lg">
        <div className="flex items-center justify-between mb-4 border-b pb-4 border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <Files className="w-5 h-5 text-emerald-600" />
            <h3 className="text-xs font-black text-slate-900 dark:text-white leading-none">
              رابعاً: تقرير وصف الحالة الاجتماعي والمستندات الثبوتية:
            </h3>
          </div>

          <button 
            type="button"
            onClick={handleDictationToggle}
            disabled={!SpeechService.isSpeechRecognitionAvailable() && !isListening}
            title={!SpeechService.isSpeechRecognitionAvailable() ? "الإملاء الصوتي غير متاح حالياً على هذا الجهاز أو الشبكة" : "إملاء صوتي"}
            className={`flex items-center gap-1.5 px-3.5 py-2 font-black text-[10px] rounded-xl border transition-all active:scale-95 ${
              !SpeechService.isSpeechRecognitionAvailable() && !isListening
                ? 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed opacity-60'
                : isListening 
                  ? 'bg-red-50 text-red-600 border-red-200 animate-pulse' 
                  : 'bg-emerald-50 text-emerald-600 border-emerald-200 hover:bg-emerald-100'
            }`}
          >
            {isListening ? (
              <>
                <MicOff className="w-4 h-4" />
                <span>إيقاف الإملاء</span>
              </>
            ) : !SpeechService.isSpeechRecognitionAvailable() ? (
              <>
                <MicOff className="w-4 h-4 text-slate-400" />
                <span>الإملاء الصوتي غير متاح</span>
              </>
            ) : (
              <>
                <Mic className="w-4 h-4" />
                <span>إملاء صوتي عربي</span>
              </>
            )}
          </button>
        </div>

        <div className="space-y-4 md:space-y-5">
          <div className="space-y-2">
            <label className="block text-xs font-black text-slate-700 dark:text-slate-300">
              الوصف التفصيلي الاجتماعي
            </label>
            <textarea 
              rows={4}
              className="w-full text-sm font-medium p-4 min-h-[7rem] bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/10 text-slate-900 dark:text-white"
              placeholder="اكتب هنا أو اضغط على الإملاء الصوتي لتلخيص الحالة..."
              value={formData.caseDescription}
              onChange={(e) => handleInputChange('caseDescription', e.target.value)}
            />
          </div>

          {/* Explicit file/camera upload with previews */}
          <div 
            className="border border-slate-200 dark:border-slate-700 rounded-2xl p-6 text-center bg-slate-50/50 dark:bg-slate-800/40"
          >
            <Files className="w-8 h-8 mx-auto text-slate-400 mb-2" />
            <p className="text-xs font-bold text-slate-600 dark:text-slate-300">
              أرفق صور المستندات الثبوتية، وستظهر معاينة مصغرة قبل الحفظ.
            </p>
            <div className="mt-4 flex flex-col sm:flex-row justify-center gap-3">
              <button type="button" onClick={() => fileUploadRef.current?.click()} className="px-5 py-3 rounded-xl bg-emerald-600 text-white text-xs font-black">رفع من الجهاز</button>
              <button type="button" onClick={() => cameraUploadRef.current?.click()} className="px-5 py-3 rounded-xl bg-slate-900 text-white text-xs font-black">التقاط بالكاميرا</button>
            </div>
            <input ref={fileUploadRef} type="file" multiple accept="image/*,.pdf" className="hidden" onChange={(e) => handleDocumentInput(e)} />
            <input ref={cameraUploadRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => handleDocumentInput(e, 'صورة ملتقطة بالكاميرا')} />
          </div>

          {/* Attachments preview grid */}
          {documentFiles.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 md:gap-4 mt-3">
              {documentFiles.map((doc, i) => (
                <div key={i} className="p-3 bg-slate-50 dark:bg-slate-800/50 rounded-xl flex items-center justify-between gap-3 border border-slate-200 dark:border-slate-700 min-w-0">
                  <div className="flex items-center gap-2">
                    {doc.preview?.startsWith('data:image') ? (
                      <img src={doc.preview} alt={doc.name} className="w-12 h-12 rounded-lg object-cover border border-slate-200" />
                    ) : (
                      <Check className="w-4 h-4 text-emerald-500" />
                    )}
                    <div>
                      <span className="text-xs font-bold text-slate-800 dark:text-slate-200 block">{doc.name}</span>
                      <span className="text-[10px] text-slate-400">{doc.type} • {doc.size}</span>
                    </div>
                  </div>
                  <button 
                    type="button"
                    onClick={() => {
                      setDocumentFiles(prev => prev.filter((_, idx) => idx !== i));
                      toast.success("تم إزالة الملف.");
                    }}
                    className="p-1 text-red-500 hover:bg-red-50 rounded-lg cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </Card>

      {/* Button Submissions */}
      <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-3 mt-6 pt-2">
        <Button 
          type="button" 
          variant="secondary" 
          onClick={onCancel}
        >
          إلغاء الأمر
        </Button>
        <Button
          type="button"
          variant="secondary"
          onClick={handlePrintForm}
          className="inline-flex items-center gap-2"
        >
          <Printer className="w-4 h-4" />
          طباعة الاستمارة (A4)
        </Button>
        <Button 
          type="submit" 
          variant="primary" 
          isLoading={isSubmitting}
        >
          اعتماد وحفظ المستند الميداني
        </Button>
      </div>
    </form>
  );
};
