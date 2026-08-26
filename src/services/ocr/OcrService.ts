import { toast } from 'sonner';
import { auth } from '../../firebase';

export interface OCRResult {
  fullName: string;
  nationalId: string;
  birthDate: string;
  age: number;
  gender: 'ذكر' | 'أنثى';
  province: string;
  village: string;
}

export const OcrService = {
  // Use real backend Gemini OCR endpoint and fail explicitly when unavailable.
  parseNationalIdPhoto: async (base64Image: string, organizationId?: string): Promise<OCRResult> => {
    toast.loading("جاري معالجة صورة البطاقة ورقمنة البيانات عبر محرك وما OCR (Gemini)...");
    
    try {
      const mimeType = base64Image.match(/^data:(.*?);base64,/)?.[1] || "image/jpeg";
      if (!["image/jpeg", "image/png", "image/webp"].includes(mimeType)) {
        throw new Error("صيغة الصورة غير مدعومة. استخدم JPG أو PNG أو WebP.");
      }

      const cleanBase64 = base64Image.replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/, "");
      if (!cleanBase64 || cleanBase64.length < 100) {
        throw new Error("ملف الصورة غير صالح أو فارغ.");
      }
      if (cleanBase64.length > 9_500_000) {
        throw new Error("حجم صورة البطاقة كبير جداً. يرجى اختيار صورة أقل من 7 ميجابايت تقريباً.");
      }

      const token = await auth.currentUser?.getIdToken();
      if (!token) {
        throw new Error("يجب تسجيل الدخول قبل تشغيل قراءة البطاقة.");
      }

      const response = await fetch('/api/ocr', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          imageBase64: base64Image,
          mimeType,
          organizationId: organizationId || localStorage.getItem('active_org_id') || undefined
        }),
      });

      if (!response.ok) {
        const errorBody = await response.json().catch(() => null);
        throw new Error(errorBody?.error || "فشل استخراج البيانات من الخادم");
      }

      const rawResult = await response.json();
      if (!rawResult.fullName || !/^[0-9]{14}$/.test(rawResult.nationalId || '')) {
        throw new Error("تعذر استخراج بيانات بطاقة صالحة من الصورة.");
      }
      toast.dismiss();
      toast.success("تم استخلاص بيانات بطاقة الرقم القومي الحقيقية عبر Gemini!");

      return {
        fullName: rawResult.fullName,
        nationalId: rawResult.nationalId,
        birthDate: rawResult.birthDate || '',
        age: Number(rawResult.age) || 0,
        gender: rawResult.gender === 'أنثى' ? 'أنثى' : 'ذكر',
        province: extractKnownProvince(rawResult.address || ''),
        village: rawResult.address || ''
      };

    } catch (error: any) {
      toast.dismiss();
      toast.error(error.message || "تعذر استخراج بيانات البطاقة. يرجى المحاولة بصورة أوضح أو الإدخال اليدوي.");
      throw error;
    }
  }
};

function extractKnownProvince(address: string) {
  const provinces = [
    'القاهرة', 'الجيزة', 'القليوبية', 'الإسكندرية', 'البحيرة', 'مطروح', 'دمياط', 'الدقهلية',
    'كفر الشيخ', 'الغربية', 'المنوفية', 'الشرقية', 'بورسعيد', 'الإسماعيلية', 'السويس',
    'شمال سيناء', 'جنوب سيناء', 'بني سويف', 'الفيوم', 'المنيا', 'أسيوط', 'سوهاج',
    'قنا', 'الأقصر', 'أسوان', 'البحر الأحمر', 'الوادي الجديد'
  ];
  return provinces.find(province => address.includes(province)) || '';
}
