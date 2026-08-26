import type { AiAdminToolName } from './types';
import { isAidCaseTopic } from './aidCaseQueryHints';

export interface DeterministicToolPlan {
  name: AiAdminToolName;
  args: Record<string, unknown>;
}

/** Tool argument keys never passed to Firestore for aid-case queries (Self-Reasoning mode). */
export const AID_CASE_TOOL_FILTER_KEYS = [
  'aidAxis',
  'referredBy',
  'registeredBy',
  'status',
  'startDate',
  'endDate',
  'region'
] as const;

export const RAW_AID_CASE_REPORT_PLAN: DeterministicToolPlan = {
  name: 'fetch_latest_aid_cases_raw',
  args: {}
};

/** Budget / donors / transactions-only queries — not redirected to raw aid cases. */
export function isDedicatedNonAidDataQuery(message: string, combined: string): boolean {
  const aidSignals = /حالات|aid\s*case|محور|مساعدة|كشف\s*حالات/i.test(combined);

  if (/ميزان|budget/i.test(combined) && !aidSignals) return true;
  if (/تحصيل|تبرعات\s*شهر|aggregate.*donation/i.test(combined) && !aidSignals) return true;
  if (/متبرع|تبرع|donor/i.test(combined) && !aidSignals) return true;
  if (/حركات|معامل|journal/i.test(combined) && !aidSignals) return true;
  if (
    /^(?:تقرير|كشف|report)\s*(?:المستفيدين|المتبرع|التبرعات|الحركات|المعاملات)/i.test(message.trim()) &&
    !aidSignals
  ) {
    return true;
  }
  if (/كم\s*(عدد)?\s*مستفيد|عدد\s*المستفيد/i.test(message) && !aidSignals) return true;
  if (/مستفيد/i.test(combined) && !aidSignals && !/حالات|aid|محور/i.test(combined)) return true;

  return false;
}

/**
 * Report / search / analysis → always raw aid-case fetch (empty args).
 * Router must not convert user text into tool filter parameters.
 */
export function shouldUseRawAidCaseFetch(message: string, combined: string): boolean {
  if (isDedicatedNonAidDataQuery(message, combined)) return false;

  if (/تقرير|report|كشف|استخرج|استعلام|تحليل|analysis|analyze|search|ابحث|بحث|اعرض|أعرض|لخص|إحصائ|حالات|aid|محور|مساعدة|كم|عدد/i.test(combined)) {
    return true;
  }

  return isAidCaseTopic(combined);
}

/** @deprecated alias */
export function isAidCaseReportBypass(message: string, combined: string): boolean {
  return shouldUseRawAidCaseFetch(message, combined);
}

export function stripAidCaseToolFilterArgs(args: Record<string, unknown>): Record<string, unknown> {
  const sanitized = { ...args };
  for (const key of AID_CASE_TOOL_FILTER_KEYS) {
    delete sanitized[key];
  }
  return sanitized;
}

/** Force raw plan — never attach filters parsed from user text. */
export function applyRawAidCaseDefaultPlan(
  plan: DeterministicToolPlan | null,
  message: string,
  combined: string
): DeterministicToolPlan | null {
  if (!shouldUseRawAidCaseFetch(message, combined)) return plan;
  return RAW_AID_CASE_REPORT_PLAN;
}

/** Sanitize every tool call: aid-case tools always `{}`, never prompt-derived filters. */
export function sanitizeToolCallForSelfReasoning(params: {
  toolName: AiAdminToolName;
  args: Record<string, unknown>;
  message: string;
  combined: string;
}): { toolName: AiAdminToolName; args: Record<string, unknown> } {
  if (params.toolName === 'fetch_aid_cases' || params.toolName === 'fetch_latest_aid_cases_raw') {
    return { toolName: RAW_AID_CASE_REPORT_PLAN.name, args: RAW_AID_CASE_REPORT_PLAN.args };
  }

  if (shouldUseRawAidCaseFetch(params.message, params.combined)) {
    return {
      toolName: params.toolName,
      args: stripAidCaseToolFilterArgs(params.args)
    };
  }

  return { toolName: params.toolName, args: params.args };
}

/** @deprecated — use sanitizeToolCallForSelfReasoning */
export function sanitizeToolCallForReport(params: {
  toolName: AiAdminToolName;
  args: Record<string, unknown>;
  reportRequested: boolean;
  message: string;
  combined: string;
}): { toolName: AiAdminToolName; args: Record<string, unknown> } {
  void params.reportRequested;
  return sanitizeToolCallForSelfReasoning(params);
}
