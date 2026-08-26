import { Router } from 'express';
import { BRANDING } from '../config/branding';
import { MAX_AI_TEXT_CHARS, MAX_OCR_BASE64_CHARS, OCR_MODEL } from '../config/constants';
import { getErrorMessage } from '../config/env';
import { isGeminiQuotaError, toGeminiQuotaMessageAr } from '../aiAdmin/geminiRequest';
import { requireApiAuth, type AuthenticatedRequest } from '../middleware/auth';
import { requireAnyPermission, requireOrganizationAccess, requirePermission } from '../middleware/permissions';
import { aiAdminQueryRateLimit, aiAnalyzeRateLimit, ocrRateLimit } from '../middleware/rateLimit';
import { validateBody, type ValidatedRequest } from '../middleware/validateRequest';
import { getGeminiClient } from '../services/gemini';
import { deriveEgyptianNationalIdData } from '../services/nationalId';
import { parseJsonRecord } from '../utils/json';
import { aiAdminQueryBodySchema, type AiAdminQueryBody } from '../../shared/api-types/aiAdmin';
import { canUseAiAdminAssistant } from '../../shared/ai-admin/accessPolicy';
import { runAiAdminQuery } from '../aiAdmin/orchestrator';

export const aiRouter = Router();

aiRouter.post(
  '/ai-admin-query',
  requireApiAuth,
  requireAnyPermission(
    'admin:view',
    'view_reports',
    'export_reports',
    'manage_finance',
    'access_board_reports',
    'manage_users',
    'reports:view'
  ),
  aiAdminQueryRateLimit,
  validateBody(aiAdminQueryBodySchema),
  async (req, res) => {
    try {
      const user = (req as AuthenticatedRequest).user!;
      if (!canUseAiAdminAssistant(user.permissions, user.isSuperAdmin)) {
        return res.status(403).json({ error: 'ليس لديك صلاحية استخدام المساعد الإداري الذكي.' });
      }

      const body = (req as ValidatedRequest<AiAdminQueryBody>).validatedBody!;
      const organizationId = body.organizationId || user.organizationId;
      requireOrganizationAccess(req, organizationId);

      const result = await runAiAdminQuery({
        message: body.message,
        messages: body.messages,
        history: body.history,
        organizationFullNameAr: BRANDING.organizationFullNameAr,
        ctx: {
          organizationId,
          userId: user.uid,
          userRole: user.role
        }
      });

      return res.status(200).json(result);
    } catch (error: unknown) {
      console.error('AI admin query error:', error);
      const message = getErrorMessage(error, 'Failed to process administrative AI query.');
      if (isGeminiQuotaError(error) || /GEMINI_API_KEY/i.test(message)) {
        if (isGeminiQuotaError(error)) {
          return res.status(429).json({ error: toGeminiQuotaMessageAr() });
        }
        return res.status(503).json({ error: 'خدمة المساعد الإداري غير مفعلة. يلزم ضبط GEMINI_API_KEY على الخادم.' });
      }
      return res.status(500).json({ error: message });
    }
  }
);

aiRouter.post('/ocr', requireApiAuth, requirePermission('view_beneficiaries'), ocrRateLimit, async (req, res) => {
  try {
    const { imageBase64, mimeType } = req.body;
    const allowedMimeTypes = new Set(['image/jpeg', 'image/png', 'image/webp']);

    if (!process.env.GEMINI_API_KEY?.trim()) {
      return res.status(503).json({ error: 'خدمة OCR غير مفعلة حالياً. يلزم ضبط GEMINI_API_KEY على الخادم.' });
    }

    if (typeof imageBase64 !== 'string' || !imageBase64) {
      return res.status(400).json({ error: 'Image base64 is required' });
    }

    const resolvedMimeType = String(mimeType || imageBase64.match(/^data:(.*?);base64,/)?.[1] || 'image/jpeg');
    if (!allowedMimeTypes.has(resolvedMimeType)) {
      return res.status(415).json({ error: 'Unsupported image type. Use JPEG, PNG, or WebP.' });
    }

    const cleanBase64 = imageBase64.replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/, '');
    if (!/^[A-Za-z0-9+/=]+$/.test(cleanBase64) || cleanBase64.length < 100) {
      return res.status(400).json({ error: 'Invalid OCR image payload.' });
    }
    if (cleanBase64.length > MAX_OCR_BASE64_CHARS) {
      return res.status(413).json({ error: 'OCR image payload is too large.' });
    }

    const ai = getGeminiClient();
    const response = await ai.models.generateContent({
      model: OCR_MODEL,
      contents: [
        {
          inlineData: {
            mimeType: resolvedMimeType,
            data: cleanBase64
          }
        },
        "ملف الصورة المرفق هو لبطاقة الرقم القومي (بطاقة الهوية الشخصية). قم بقراءة واستخراج البيانات المكتوبة عليها بدقة بالغة باللغة العربية. استنتج تاريخ الميلاد والسن والنوع من الرقم القومي إذا لم يكن واضحاً مباشرة بالصورة. أرجع النتيجة بصيغة JSON متوافقة تماماً مع هذا الهيكل وبدون أي شروحات خارجية أو كود ماركداون:\n{\n  \"fullName\": \"الاسم بالكامل كما هو مكتوب في البطاقة\",\n  \"nationalId\": \"الرقم القومي المكون من 14 رقم بالكامل بدون مسافات، فقط أرقام إنجليزية\",\n  \"birthDate\": \"تاريخ الميلاد بصيغة YYYY-MM-DD\",\n  \"age\": الرقم التقريبي للسن حالياً، عدد صحيح,\n  \"gender\": \"ذكر\" أو \"أنثى\",\n  \"address\": \"العنوان المكتوب في البطاقة بالتفصيل إن وجد\"\n}"
      ],
      config: {
        responseMimeType: 'application/json'
      }
    });

    let resultText = response.text || '{}';
    if (resultText.includes('```json')) {
      resultText = resultText.substring(resultText.indexOf('```json') + 7);
      resultText = resultText.substring(0, resultText.lastIndexOf('```'));
    } else if (resultText.includes('```')) {
      resultText = resultText.substring(resultText.indexOf('```') + 3);
      resultText = resultText.substring(0, resultText.lastIndexOf('```'));
    }

    let data: Record<string, unknown>;
    try {
      data = parseJsonRecord(resultText.trim());
    } catch (parseError) {
      console.error('OCR JSON parse error:', parseError, { resultText });
      return res.status(502).json({ error: 'تعذر قراءة استجابة OCR من الخادم. يرجى المحاولة بصورة أوضح.' });
    }

    const nationalId = String(data?.nationalId || '').replace(/\D/g, '');
    const fullName = String(data?.fullName || '').trim();
    if (!fullName || !/^[0-9]{14}$/.test(nationalId)) {
      return res.status(422).json({ error: 'تعذر استخراج اسم ورقم قومي صالحين من الصورة. يرجى استخدام صورة أوضح أو الإدخال اليدوي.' });
    }

    const derived = deriveEgyptianNationalIdData(nationalId);
    res.json({
      fullName,
      nationalId,
      birthDate: String(data.birthDate || derived.birthDate || ''),
      age: Number(data.age) || derived.age || 0,
      gender: data.gender === 'أنثى' ? 'أنثى' : derived.gender || 'ذكر',
      address: String(data.address || '').trim()
    });
  } catch (error: unknown) {
    console.error('OCR API error in server:', error);
    const message = getErrorMessage(error, '');
    if (/API key|GEMINI_API_KEY|permission|quota|model|not found|not supported/i.test(message)) {
      return res.status(502).json({ error: 'تعذر تشغيل خدمة OCR على الخادم. تحقق من GEMINI_API_KEY واسم نموذج Gemini.' });
    }
    res.status(500).json({ error: 'تعذر استخراج بيانات البطاقة. يرجى المحاولة بصورة أوضح أو الإدخال اليدوي.' });
  }
});

aiRouter.post('/ai-analyze', requireApiAuth, requirePermission('view_beneficiaries'), aiAnalyzeRateLimit, async (req, res) => {
  try {
    const caseData = req.body;
    if (!caseData || typeof caseData.fullName !== 'string' || typeof caseData.nationalId !== 'string') {
      return res.status(400).json({ error: 'FullName and NationalID are required for analysis.' });
    }
    if (!/^[0-9]{14}$/.test(caseData.nationalId)) {
      return res.status(400).json({ error: 'NationalID must be exactly 14 digits.' });
    }
    const totalTextSize = JSON.stringify(caseData).length;
    if (totalTextSize > MAX_AI_TEXT_CHARS) {
      return res.status(413).json({ error: 'AI analysis payload is too large.' });
    }

    const prompt = `
أنت خبير ومستشار حوكمة وضابط جودة ذكي يعمل لصالح منصة "${BRANDING.organizationNameAr}" لإدارة أعمال التنمية المستدامة والتكافل الاجتماعي بجمهورية مصر العربية.
مهمتك هي إجراء تحليل تدقيق استراتيجي وتقييم اجتماعي متكامل (Social Case Intelligence Audit) للحالة المذكورة تالياً:

اسم المستفيد: ${caseData.fullName}
الرقم القومي: ${caseData.nationalId}
المنطقة/القرية: ${caseData.village || 'غير محددة'} ${caseData.province || ''}
عدد أفراد الأسرة: ${caseData.familyMembers || 1}
تقرير المشاهدة الميدانية ووصف الحالة: ${caseData.caseDescription || ''}
المنسق الميداني: ${caseData.registeredBy || 'باحث المنصة'}

بناءً على المعطيات السابقة، قم بتقييم هذه الحالة وإعطاء استنتاجات واقعية ودقيقة.
التحقق من صحة الرقم القومي المصري (طوله 14 رقماً، يبدأ بـ 2 أو 3، ويتوافق مع تاريخ الميلاد المذكور):
- حدد مستوى الفقر الملائم لهذه المعاملة.
- وفر تقييماً كاملاً لنسبة درجة الاحتياج (من 0 إلى 100).
- اقترح قيمة المساعدة المالية الملائمة ج.م شهرياً أو عاجلة بناءً على حجم الأسرة والظروف.
- اختر محور التنمية الفعال الأنسب لهذه المعاملة.
- قيم خطر الازدواجية والتلاعب في البيانات أو تضارب التقارير.
- قدم ملخصاً تنفيذياً بليغاً للحالة الميدانية واذكر توصيات تدبيرية كقائمة نقاط لمدير المؤسسة.

قم بإرجاع النتيجة بصيغة JSON نظيفة وصحيحة تماماً ومطابقة للهيكل التالي وبدون أي كود ماركداون أو مقدمات أو شروحات إضافية:
{
  "povertyCategory": "فقر حرج للغاية" أو "عالية الاحتياج" أو "متوسطة الاحتياج" أو "مستقر مؤقتاً",
  "needScore": 92,
  "recommendedAidValue": 3500,
  "suggestedAidAxis": "الغذاء والكساء" أو "الصحة والعلاج" أو "ترميم السكن" أو "المساعدات الدورية للايتام" أو "التمكين الاقتصادي" أو "التعليم والتعليم المهني",
  "duplicateRisk": "منخفض" أو "متوسط" أو "مرتفع جداً (اشتباه تكرار)",
  "fraudRiskLevel": "آمن تماماً" أو "تحذير (تضارب بالمستندات)" أو "خطر مرتفع جداً",
  "caseSummary": "اكتب هنا ملخصاً بليغاً باللغة العربية بأسلوب مهني...",
  "documentMismatchAlert": "اكتب أي تنبيه أو تنويه بخصوص الرقم القومي أو البيانات المتضاربة إن وجدت، وإلا اتركه فارغاً",
  "recommendations": [
    "التوصية الأولى مثلاً: سداد ديون معيشية عاجلة بقيمة...",
    "التوصية الثانية مثلاً: ربط الأسرة بكفالة غذائية دورية",
    "التوصية الثالثة..."
  ]
}
    `;

    const ai = getGeminiClient();
    const response = await ai.models.generateContent({
      model: 'gemini-3.5-flash',
      contents: prompt,
      config: {
        responseMimeType: 'application/json'
      }
    });

    const resultText = response.text || '{}';
    const data = parseJsonRecord(resultText);
    res.json(data);
  } catch (error: unknown) {
    console.error('AI Analysis API error:', error);
    res.status(500).json({ error: getErrorMessage(error, 'Failed to analyze social case using AI') });
  }
});
