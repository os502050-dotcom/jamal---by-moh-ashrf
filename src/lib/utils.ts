import { clsx, type ClassValue } from 'clsx';
import { readAidValuePiasters, readAmountPiasters, sumAidItemsPiasters } from './finance/money';
import { WorkflowEngine } from '../services/workflow/WorkflowEngine';
import { twMerge } from 'tailwind-merge';
import { User, PERMISSIONS, AidRequest, AID_CATEGORIES, REMOVED_PROGRAM_AXES, AidStatus, Beneficiary, BudgetEntry, RequestTimelineEvent } from '../types';

export {
  APP_LOCALE,
  formatNumber,
  formatLocaleDate,
  formatLocaleTime,
  formatLocaleDateTime
} from './locale';

export {
  formatEgp,
  formatEgpFromPiasters,
  WHOLE_EGP_FORMAT
} from './finance/money';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export const getSafeISODate = (dateInput: string | number | Date | null | undefined) => {
  if (!dateInput) return "";
  try {
    const d = new Date(dateInput);
    if (isNaN(d.getTime())) return "";
    return d.toISOString().split('T')[0];
  } catch {
    return "";
  }
};

/** Latin numerals (0-9) are used app-wide; name kept for backward compatibility. */
export const toArabicDigits = (str: string | number) => str.toString();

export const formatDate = (dateInput: string | number | Date | undefined | null) => {
  if (!dateInput) return '';
  try {
    const date = (typeof dateInput === 'string' || typeof dateInput === 'number') ? new Date(dateInput) : dateInput;
    if (isNaN(date.getTime())) return dateInput.toString();
    const day = date.getDate().toString().padStart(2, '0');
    const month = (date.getMonth() + 1).toString().padStart(2, '0');
    const year = date.getFullYear().toString();
    return `\u200E${year}/${month}/${day}`;
  } catch (e) {
    return dateInput.toString();
  }
};

export const formatTime = (dateInput: string | number | Date | undefined | null) => {
  if (!dateInput) return '';
  try {
    const date = (typeof dateInput === 'string' || typeof dateInput === 'number') ? new Date(dateInput) : dateInput;
    if (isNaN(date.getTime())) return dateInput.toString();
    const hours = date.getHours().toString().padStart(2, '0');
    const minutes = date.getMinutes().toString().padStart(2, '0');
    return `\u200E${hours}:${minutes}`;
  } catch (e) {
    return dateInput.toString();
  }
};

export const formatDateTime = (dateString: string | number | undefined | null) => {
  if (!dateString) return '';
  return `${formatDate(dateString)} ${formatTime(dateString)}`;
};

export const parseNationalId = (id: string) => {
  if (id.length !== 14 || !/^[23][0-9]{13}$/.test(id)) return null;
  
  const century = id[0] === '2' ? '19' : '20';
  const year = century + id.substring(1, 3);
  const month = id.substring(3, 5);
  const day = id.substring(5, 7);
  const birthDate = `${year}-${month}-${day}`;
  
  const birth = new Date(birthDate);
  if (isNaN(birth.getTime())) return null;

  const now = new Date();
  let age = now.getFullYear() - birth.getFullYear();
  const m = now.getMonth() - birth.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < birth.getDate())) {
      age--;
  }
  
  const genderDigit = parseInt(id[12]);
  const gender = genderDigit % 2 === 0 ? 'أنثى' : 'ذكر';
  
  return { birthDate, age, gender };
};

export const fileToBase64 = (file: File): Promise<string> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = () => {
      const result = reader.result as string;
      resolve(result.split(',')[1]);
    };
    reader.onerror = error => reject(error);
  });
};

export const normalizeString = (str: string) => {
  if (!str) return '';
  return str
    .trim()
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/\s+/g, ' ');
};

export const isRemovedProgramAxis = (category: string | undefined): boolean => {
  if (!category) return false;
  const norm = normalizeString(category);
  if (/تعليم|رمضان|فطر|اضحى|شتاء/.test(norm)) return true;
  return REMOVED_PROGRAM_AXES.some(
    removed => norm === normalizeString(removed) || norm.includes(normalizeString(removed))
  );
};

export const getMappedAxis = (category: string | undefined): string => {
  if (!category) return 'محور عام';
  const norm = normalizeString(category);
  
  if (norm.includes('تعليم')) return 'التعليم';
  if (norm.includes('علاج') || norm.includes('صحي')) return 'العلاج والحالات الصحية';
  if (norm.includes('مشاريع') || norm.includes('تمكين')) return 'المشاريع الصغيرة';
  if (norm.includes('مسكن') || norm.includes('تعمير') || norm.includes('تهئيه')) return 'تهيئة المسكن';
  if (norm.includes('غارم')) return 'الغارمين والغارمات';
  if (norm.includes('زواج')) return 'دعم الزواج';
  if (norm.includes('دخل ثابت') || norm.includes('تكافل') || norm.includes('دعم اجتماعي')) return 'الدخل الثابت';
  
  const found = AID_CATEGORIES.find(cat => normalizeString(cat).includes(norm) || norm.includes(normalizeString(cat)));
  return found || category;
};

export const getRequestTotal = (req: AidRequest) =>
  (req.aidItems || []).reduce((sum, item) => sum + readAidValuePiasters(item, 'approved'), 0);
export const getRequestRequestedTotal = (req: AidRequest) =>
  (req.aidItems || []).reduce((sum, item) => sum + readAidValuePiasters(item, 'requested'), 0);

export type EligibilityLevel = 'مستحق جداً' | 'مستحق' | 'متوسط الاحتياج' | 'غير مستحق';

export interface EligibilityScoreResult {
  score: number;
  level: EligibilityLevel;
  reasons: string[];
}

export function scoreBeneficiaryEligibility(beneficiary: Partial<Beneficiary> & Record<string, any>): EligibilityScoreResult {
  const familyMembers = Math.max(Number(beneficiary.familyMembers ?? beneficiary.familySize ?? 1) || 1, 1);
  const monthlyIncome = Math.max(Number(beneficiary.totalFamilyIncome ?? beneficiary.monthlyIncome ?? 0) || 0, 0);
  const rentValue = Math.max(Number(beneficiary.rentValue ?? 0) || 0, 0);
  const debts = Math.max(Number(beneficiary.debts ?? beneficiary.liabilities ?? beneficiary.obligations ?? 0) || 0, 0);
  const healthText = normalizeString([
    beneficiary.healthStatus,
    beneficiary.medicalCondition,
    beneficiary.caseDescription,
    beneficiary.notes,
    beneficiary.housingCondition
  ].filter(Boolean).join(' '));
  const perCapitaIncome = monthlyIncome / familyMembers;
  const reasons: string[] = [];
  let score = 0;

  if (familyMembers >= 7) {
    score += 25;
    reasons.push('عدد أفراد الأسرة كبير');
  } else if (familyMembers >= 4) {
    score += 15;
    reasons.push('عدد أفراد الأسرة متوسط إلى مرتفع');
  } else {
    score += 6;
  }

  if (perCapitaIncome <= 500) {
    score += 30;
    reasons.push('دخل الفرد داخل الأسرة منخفض جداً');
  } else if (perCapitaIncome <= 1000) {
    score += 22;
    reasons.push('دخل الفرد داخل الأسرة منخفض');
  } else if (perCapitaIncome <= 1800) {
    score += 12;
    reasons.push('دخل الفرد داخل الأسرة متوسط الاحتياج');
  }

  if (rentValue > 0) {
    const rentPressure = monthlyIncome > 0 ? rentValue / monthlyIncome : 1;
    if (rentPressure >= 0.5) {
      score += 18;
      reasons.push('عبء الإيجار مرتفع مقارنة بالدخل');
    } else if (rentPressure >= 0.3) {
      score += 10;
      reasons.push('يوجد عبء إيجار مؤثر');
    }
  }

  if (debts > 0) {
    score += debts >= monthlyIncome ? 16 : 8;
    reasons.push('توجد ديون أو التزامات مالية');
  }

  if (/مرض|علاج|اعاق|إعاق|عجز|سرطان|غسيل|كلى|قلب|مزمن|عملية|دواء|صحي/.test(healthText)) {
    score += 18;
    reasons.push('توجد مؤشرات صحية أو علاجية مؤثرة');
  }

  if (beneficiary.needsRestoration || /سيئ|سقف|ترميم|متهالك|غير آمن/.test(healthText)) {
    score += 10;
    reasons.push('حالة السكن تحتاج تدخل أو ترميم');
  }

  score = Math.min(100, Math.max(0, Math.round(score)));
  const level: EligibilityLevel = score >= 75
    ? 'مستحق جداً'
    : score >= 55
    ? 'مستحق'
    : score >= 35
    ? 'متوسط الاحتياج'
    : 'غير مستحق';

  return { score, level, reasons };
}

export function getEligibilityVisual(level: EligibilityLevel) {
  switch (level) {
    case 'مستحق جداً':
      return { className: 'bg-rose-50 text-rose-700 border-rose-100', bar: 'bg-rose-500' };
    case 'مستحق':
      return { className: 'bg-emerald-50 text-emerald-700 border-emerald-100', bar: 'bg-emerald-500' };
    case 'متوسط الاحتياج':
      return { className: 'bg-amber-50 text-amber-700 border-amber-100', bar: 'bg-amber-500' };
    default:
      return { className: 'bg-slate-50 text-slate-600 border-slate-100', bar: 'bg-slate-400' };
  }
}

export function findPotentialDuplicateBeneficiaries(candidate: Partial<Beneficiary>, beneficiaries: Beneficiary[], currentId?: string) {
  const nationalId = String(candidate.nationalId || '').replace(/\D/g, '');
  const name = normalizeString(String(candidate.fullName || ''));
  const phone = String(candidate.phone || '').replace(/\D/g, '');

  return beneficiaries
    .filter(item => item.id !== currentId)
    .map(item => {
      let score = 0;
      const reasons: string[] = [];
      if (nationalId && item.nationalId === nationalId) {
        score += 100;
        reasons.push('تطابق الرقم القومي');
      }
      const itemName = normalizeString(item.fullName || '');
      if (name && itemName) {
        const nameTokens = name.split(' ').filter(Boolean);
        const sharedTokens = nameTokens.filter(token => itemName.includes(token)).length;
        const ratio = nameTokens.length > 0 ? sharedTokens / nameTokens.length : 0;
        if (ratio >= 0.75) {
          score += 45;
          reasons.push('تشابه قوي في الاسم');
        } else if (ratio >= 0.5) {
          score += 25;
          reasons.push('تشابه جزئي في الاسم');
        }
      }
      const itemPhone = String(item.phone || '').replace(/\D/g, '');
      if (phone && itemPhone && phone === itemPhone) {
        score += 25;
        reasons.push('تطابق رقم الهاتف');
      }
      return { beneficiary: item, score, reasons };
    })
    .filter(item => item.score >= 25)
    .sort((a, b) => b.score - a.score);
}

export const AID_STATUS_LABELS: Record<AidStatus, string> = {
  [AidStatus.New]: 'طلب جديد',
  [AidStatus.Draft]: 'مسودة',
  [AidStatus.Pending]: 'طلب جديد',
  [AidStatus.DataReview]: 'مراجعة بيانات',
  [AidStatus.UnderReview]: 'تحت المراجعة',
  [AidStatus.FieldVisit]: 'زيارة ميدانية',
  [AidStatus.Inspection]: 'زيارة ميدانية',
  [AidStatus.AdminApproval]: 'اعتماد إداري',
  [AidStatus.FinancialApproval]: 'اعتماد مالي',
  [AidStatus.Finance]: 'مرحلة الاعتماد المالي',
  [AidStatus.Approved]: 'معتمد',
  [AidStatus.Disbursement]: 'أمر صرف',
  [AidStatus.Paid]: 'صرف',
  [AidStatus.Closed]: 'إغلاق',
  [AidStatus.Rejected]: 'مرفوض',
  [AidStatus.Reserved]: 'محجوز / تحت الدراسة'
};

export function getAidStatusLabel(status: AidStatus | string) {
  return AID_STATUS_LABELS[status as AidStatus] || String(status || 'غير محدد');
}

export function canMoveAidRequest(request: AidRequest, nextStatus: AidStatus, user: User): { allowed: boolean; reason?: string } {
  const amount =
    request.requestedAmount ||
    sumAidItemsPiasters(request.aidItems || [], 'requested');
  return WorkflowEngine.canTransition(user, request.status, nextStatus, amount);
}

export function createRequestTimelineEvent(request: AidRequest, nextStatus: AidStatus, user: User, notes = ''): RequestTimelineEvent {
  const now = new Date().toISOString();
  return {
    id: `tl_${Date.now()}`,
    requestId: request.id,
    fromStatus: request.status,
    toStatus: nextStatus,
    action: `نقل الطلب إلى ${getAidStatusLabel(nextStatus)}`,
    actorId: user.uid,
    actorName: user.name,
    actorRole: user.role,
    notes,
    timestamp: now
  };
}

export function summarizeBudgetEstimates(entries: BudgetEntry[]) {
  const actualByType = new Map<string, number>();
  const estimatedByType = new Map<string, number>();
  entries.forEach(entry => {
    const key = entry.programAxis || entry.type || entry.category;
    actualByType.set(key, (actualByType.get(key) || 0) + readAmountPiasters(entry));
    if (entry.estimatedAmountPiasters || entry.estimatedAmount) {
      const estimatedPiasters = Number.isSafeInteger(entry.estimatedAmountPiasters)
        ? Number(entry.estimatedAmountPiasters)
        : readAmountPiasters({ amount: entry.estimatedAmount });
      estimatedByType.set(key, Math.max(estimatedByType.get(key) || 0, estimatedPiasters));
    }
  });

  return Array.from(new Set([...actualByType.keys(), ...estimatedByType.keys()])).map(key => {
    const actual = actualByType.get(key) || 0;
    const estimated = estimatedByType.get(key) || 0;
    const variance = actual - estimated;
    const percent = estimated > 0 ? (actual / estimated) * 100 : 0;
    return {
      key,
      actual,
      estimated,
      variance,
      percent,
      warningLevel: estimated > 0 && percent >= 100 ? 'exceeded' : estimated > 0 && percent >= 80 ? 'near_limit' : 'none'
    };
  });
}
