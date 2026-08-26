import type { AiAdminQueryIntent } from './queryRouting';
import { INTEGRITY_MESSAGES } from './integrityProtocol';

export const LOCAL_ENGINE_MODEL = 'local-app-engine';

interface GuideTopic {
  patterns: RegExp[];
  sectionHint: string;
}

const GUIDE_TOPICS: GuideTopic[] = [
  { patterns: [/تسجيل.*مستفيد|register.*beneficiary|إضافة\s*مستفيد/i], sectionHint: '## 3.' },
  { patterns: [/طلب\s*مساعد|aid\s*request|دورة\s*حياة/i], sectionHint: '## 4.' },
  {
    patterns: [/120[\s,]*000|سقف|اعتماد|maker.?checker|صرف|تنفيذي\s*حصر/i],
    sectionHint: '## 5.'
  },
  { patterns: [/ميزان|journal|تبرع|cost.?center|مركز\s*تكلف/i], sectionHint: '## 6.' },
  { patterns: [/قائمة\s*جانب|تبويب|تنقل|أين\s*المساعد|اين\s*المساعد/i], sectionHint: '## 7.' },
  { patterns: [/طباعة|pdf|تصدير|أعمدة|تقرير\s*إدار/i], sectionHint: '## 12.' },
  { patterns: [/صلاح|دور\s|مدير\s*مال|مجلس|مشرف\s*ميد/i], sectionHint: '## 2.' },
  { patterns: [/استثناء\s*إدار|administrative\s*exception/i], sectionHint: '## 14.' },
  {
    patterns: [/تسجيل\s*مستخدم|إضافة\s*مستخدم|create\s*user|register\s*user/i],
    sectionHint: '## 2.'
  }
];

function extractSection(markdown: string, sectionPrefix: string): string | null {
  const start = markdown.indexOf(sectionPrefix);
  if (start === -1) return null;
  const rest = markdown.slice(start);
  const nextHeading = rest.slice(sectionPrefix.length).search(/\n##\s+\d+\./);
  const section = (nextHeading === -1 ? rest : rest.slice(0, sectionPrefix.length + nextHeading)).trim();
  return section || null;
}

function extractFaqAnswer(message: string, markdown: string): string | null {
  const faqBlock = markdown.match(/## 10\.[\s\S]*?(?=\n## 11\.)/);
  if (!faqBlock) return null;

  const pairs = [...faqBlock[0].matchAll(/\*\*س:\s*(.+?)\*\*\s*\n\s*ج:\s*(.+?)(?=\n\n|\*\*س:|$)/gs)];
  const normalized = message.trim().toLowerCase();

  for (const match of pairs) {
    const question = match[1].trim().toLowerCase();
    const keywords = question.split(/\s+/).filter(word => word.length > 3);
    const hitCount = keywords.filter(word => normalized.includes(word)).length;
    if (hitCount >= Math.min(2, keywords.length)) {
      return `**${match[1].trim()}**\n\n${match[2].trim()}`;
    }
  }

  return null;
}

function conversationalReply(message: string): string | null {
  const text = message.trim();
  if (/^(مرحب|اهلا|أهلا|hello|hi|السلام)/i.test(text)) {
    return '**مسؤول البيانات الإدارية — جمال الخير.** حدّد استفساراً تشغيلياً أو طلب تقريراً بمعايير واضحة.';
  }
  if (/^(شكر|thanks|thank you)/i.test(text)) {
    return 'تم.';
  }
  if (/^(من\s*انت|من\s*أنت|who\s*are\s*you)/i.test(text)) {
    return (
      '**واجهة استعلام إدارية** لنظام جمال الخير. ' +
      'البيانات من Firestore فقط؛ الإجراءات من دليل التشغيل (app_guide.md).'
    );
  }
  if (/^(صباح|مساء)\s*الخير/i.test(text)) {
    return 'حدّد الطلب: تقرير بيانات أو استفسار إجرائي موثّق.';
  }
  return null;
}

/** Answer workflow / FAQ / greetings from app_guide without Gemini. Returns null if not documented. */
export function respondFromAppGuide(
  message: string,
  appGuideMarkdown: string,
  intent: AiAdminQueryIntent
): string | null {
  const trimmed = message.trim();
  if (!trimmed) return null;

  if (intent === 'conversational') {
    return conversationalReply(trimmed);
  }

  const faq = extractFaqAnswer(trimmed, appGuideMarkdown);
  if (faq) return faq;

  for (const topic of GUIDE_TOPICS) {
    if (topic.patterns.some(pattern => pattern.test(trimmed))) {
      const section = extractSection(appGuideMarkdown, topic.sectionHint);
      if (section) {
        return section;
      }
    }
  }

  return null;
}

export function isDocumentedInAppGuide(
  message: string,
  appGuideMarkdown: string,
  intent: AiAdminQueryIntent
): boolean {
  return respondFromAppGuide(message, appGuideMarkdown, intent) !== null;
}

export function notDocumentedReply(): string {
  return INTEGRITY_MESSAGES.notDocumented;
}
