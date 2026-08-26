import type { AiAdminChatTurn } from './types';
import { buildAidCaseQueryContext } from './aidCaseQueryHints';
import {
  isDedicatedNonAidDataQuery,
  RAW_AID_CASE_REPORT_PLAN,
  shouldUseRawAidCaseFetch,
  type DeterministicToolPlan
} from './reportBypass';
import { isReportRequest } from './reportRouting';
import { AI_ADMIN_REPORT_MAX_ROWS } from './toolDefinitions';

export type { DeterministicToolPlan } from './reportBypass';

const AR_MONTHS: Record<string, number> = {
  يناير: 1,
  january: 1,
  jan: 1,
  فبراير: 2,
  february: 2,
  feb: 2,
  مارس: 3,
  march: 3,
  mar: 3,
  أبريل: 4,
  ابريل: 4,
  april: 4,
  apr: 4,
  مايو: 5,
  may: 5,
  يونيو: 6,
  june: 6,
  jun: 6,
  يوليو: 7,
  july: 7,
  jul: 7,
  أغسطس: 8,
  august: 8,
  aug: 8,
  سبتمبر: 9,
  september: 9,
  sep: 9,
  أكتوبر: 10,
  october: 10,
  oct: 10,
  نوفمبر: 11,
  november: 11,
  nov: 11,
  ديسمبر: 12,
  december: 12,
  dec: 12
};

function parseYearMonth(text: string, fallbackYear?: number): { year: number; month: number } | null {
  const yearMatch = text.match(/\b(20\d{2})\b/);
  const year = yearMatch ? Number(yearMatch[1]) : fallbackYear ?? new Date().getFullYear();

  const lower = text.toLowerCase();
  for (const [name, month] of Object.entries(AR_MONTHS)) {
    if (lower.includes(name.toLowerCase()) || text.includes(name)) {
      return { year, month };
    }
  }

  const numeric = text.match(/(?:شهر|month)\s*(\d{1,2})/i);
  if (numeric) {
    const month = Number(numeric[1]);
    if (month >= 1 && month <= 12) return { year, month };
  }

  return null;
}

function lastUserMessages(turns: readonly AiAdminChatTurn[]): string[] {
  return turns.filter(turn => turn.role === 'user').map(turn => turn.content);
}

function resolveMonthFromConversation(turns: readonly AiAdminChatTurn[]): { year: number; month: number } | null {
  const messages = lastUserMessages(turns).reverse();
  for (const message of messages) {
    const parsed = parseYearMonth(message);
    if (parsed) return parsed;
  }
  return null;
}

function isFollowUpMonthShift(message: string): boolean {
  return /^(و|also|ايض|أيض|ماذا\s*عن|what\s*about)/i.test(message.trim());
}

export function resolveDeterministicToolPlan(
  message: string,
  turns: readonly AiAdminChatTurn[],
  options?: { reportRequested?: boolean }
): DeterministicToolPlan | null {
  const combined = buildAidCaseQueryContext(message, turns);
  const reportRequested = options?.reportRequested ?? isReportRequest(message);

  if (isDedicatedNonAidDataQuery(message, combined)) {
    // Budget month report
    if (/ميزان|budget/i.test(combined) || (reportRequested && /ميزان/i.test(combined))) {
      const period =
        parseYearMonth(message) ||
        parseYearMonth(combined) ||
        (isFollowUpMonthShift(message) ? resolveMonthFromConversation(turns) : null);
      if (period) {
        return {
          name: 'fetch_budget_month_report',
          args: { year: period.year, month: period.month, limit: 30 }
        };
      }
    }

    // Donors
    if (/متبرع|تبرع|donor/i.test(combined) && !/ميزان|budget/i.test(combined)) {
      const period = parseYearMonth(combined);
      return {
        name: 'fetch_donor_summary',
        args: {
          limit: 20,
          ...(period
            ? {
                startDate: `${period.year}-${String(period.month).padStart(2, '0')}-01`,
                endDate: `${period.year}-${String(period.month).padStart(2, '0')}-28`
              }
            : {})
        }
      };
    }

    // Donation aggregate month
    if (/تحصيل|تبرعات\s*شهر|aggregate.*donation/i.test(combined)) {
      const period = parseYearMonth(combined) || resolveMonthFromConversation(turns);
      if (period) {
        return {
          name: 'aggregate_donation_inflows',
          args: { year: period.year, month: period.month }
        };
      }
    }

    // Transactions
    if (/حركات|معامل|journal|صرف\s*اخ/i.test(combined) && !/ميزان/i.test(combined)) {
      return {
        name: 'fetch_transactions',
        args: {
          type: /تحصيل|inflow|واردة/i.test(combined) ? 'in' : 'out',
          limit: 25
        }
      };
    }

    // Beneficiaries registry (no prompt-derived filters — limit only)
    if (/مستفيد/i.test(combined)) {
      return {
        name: 'fetch_beneficiaries',
        args: { limit: reportRequested ? AI_ADMIN_REPORT_MAX_ROWS : 50 }
      };
    }

    if (/كم\s*(عدد)?\s*مستفيد|عدد\s*المستفيد/i.test(message)) {
      return { name: 'fetch_beneficiaries', args: { limit: 50 } };
    }

    return null;
  }

  // Self-Reasoning default: any report/search/analysis → raw aid cases, zero args
  if (shouldUseRawAidCaseFetch(message, combined)) {
    return RAW_AID_CASE_REPORT_PLAN;
  }

  return RAW_AID_CASE_REPORT_PLAN;
}

/** True when Gemini is required (complex / ambiguous). */
export function shouldFallbackToGemini(params: {
  message: string;
  intent: import('./queryRouting').AiAdminQueryIntent;
  reportRequested: boolean;
  hasDeterministicPlan: boolean;
  hasLocalGuideAnswer: boolean;
  turns: readonly AiAdminChatTurn[];
}): boolean {
  if (params.intent === 'mixed') return true;

  if (params.hasLocalGuideAnswer && !params.reportRequested && params.intent !== 'data') {
    return false;
  }

  // Reports with HTML are handled locally; search/analysis needs LLM reasoning
  if (params.reportRequested && params.hasDeterministicPlan) return false;

  if (params.intent === 'conversational') return false;

  if (params.intent === 'workflow' && params.hasLocalGuideAnswer) return false;

  if (params.reportRequested || params.intent === 'data') return true;

  if (params.intent === 'workflow' && !params.hasLocalGuideAnswer) return true;

  if (isFollowUpMonthShift(params.message) && !params.hasDeterministicPlan) return true;

  return false;
}
