export type AiAdminQueryIntent = 'data' | 'workflow' | 'conversational' | 'mixed';

const DATA_SIGNALS: RegExp[] = [
  /تقرير/i,
  /كم\s*(عدد|مجموع|إجمالي|total)/i,
  /إجمالي/i,
  /aggregate/i,
  /fetch/i,
  /مستفيد/i,
  /مستفيدين/i,
  /تبرع/i,
  /متبرع/i,
  /معامل/i,
  /صرف/i,
  /حركات/i,
  /journal/i,
  /firestore/i,
  /قائمة\s*ب/i,
  /اعرض/i,
  /أعرض/i,
  /لخص/i,
  /إحصائ/i,
  /بيانات/i,
  /حالات\s*مقد/i,
  /محور\s*الدخل/i,
  /ميزان/i,
  /مصروف/i,
  /إيراد/i,
  /تحصيل/i,
  /مركز\s*تكلف/i,
  /cost.?center/i,
  /تأكد\s*من/i,
  /اعطني\s*تقرير/i,
  /مايو|يونيو|يوليو|أغسط|سبتمبر|أكتوبر|نوفمبر|ديسمبر|يناير|فبراير|مارس|أبريل/i
];

const WORKFLOW_SIGNALS: RegExp[] = [
  /كيف\s*(أ|ا)/i,
  /أين\s*(أ|ا)/i,
  /اين\s*(أ|ا)/i,
  /خطوات/i,
  /صلاح/i,
  /دور\s/i,
  /مدير/i,
  /سقف/i,
  /120[\s,]*000/i,
  /اعتماد/i,
  /تسجيل/i,
  /واجه/i,
  /قائمة\s*جانب/i,
  /تبويب/i,
  /من\s*يستطيع/i,
  /من\s*يمكن/i,
  /workflow/i,
  /how\s*to/i,
  /register\s+(a|an)?\s*(user|beneficiary|staff)/i,
  /دليل/i,
  /استخدام\s*المنص/i,
  /maker.?checker/i
];

const CONVERSATIONAL_SIGNALS: RegExp[] = [
  /^(مرحب|اهلا|أهلا|hello|hi|السلام)/i,
  /^(شكر|thanks|thank you)/i,
  /^(صباح|مساء)\s*الخير/i,
  /^(تمام|حسنا|ok|okay)$/i,
  /^(من\s*انت|من\s*أنت|who\s*are\s*you)/i
];

function countMatches(text: string, patterns: RegExp[]): number {
  return patterns.reduce((count, pattern) => (pattern.test(text) ? count + 1 : count), 0);
}

/** Classify user intent to steer tool usage vs app-guide answers. */
export function classifyAiAdminQuery(message: string, hasPriorTurns = false): AiAdminQueryIntent {
  const text = message.trim();
  if (!text) return 'conversational';

  const dataScore = countMatches(text, DATA_SIGNALS);
  const workflowScore = countMatches(text, WORKFLOW_SIGNALS);
  const conversationalScore = countMatches(text, CONVERSATIONAL_SIGNALS);

  if (conversationalScore > 0 && dataScore === 0 && workflowScore === 0 && text.length < 80) {
    return 'conversational';
  }

  if (dataScore > 0 && workflowScore > 0) return 'mixed';
  if (dataScore > 0) return 'data';
  if (workflowScore > 0) return 'workflow';

  // Follow-ups like «وماذا عن الشهر الماضي؟» lean on memory + prior data context
  if (hasPriorTurns && /^(و|also|ايض|أيض|ماذا\s*عن|what\s*about)/i.test(text)) {
    return 'mixed';
  }

  if (hasPriorTurns) return 'mixed';
  return 'workflow';
}

export function shouldEnableDataTools(intent: AiAdminQueryIntent): boolean {
  return intent === 'data' || intent === 'mixed';
}
