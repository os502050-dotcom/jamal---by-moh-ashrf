"use strict";
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/index.ts
var index_exports = {};
__export(index_exports, {
  aiAdminQuery: () => aiAdminQuery
});
module.exports = __toCommonJS(index_exports);
var import_https = require("firebase-functions/v2/https");
var import_app3 = require("firebase-admin/app");
var import_auth2 = require("firebase-admin/auth");

// ../shared/rbac/governanceRoles.ts
var GOVERNANCE_ROLES = [
  "Admin",
  "ExecutiveDirector",
  "AdministrativeDirector",
  "FinancialDirector",
  "FieldResearcher",
  "DataEntry",
  "BoardMember",
  "SecretaryGeneral"
];
function isGovernanceRole(role) {
  return GOVERNANCE_ROLES.includes(role);
}

// ../shared/rbac/rolePermissionMatrix.ts
var ROLE_PERMISSIONS = {
  Admin: [
    "manage_users",
    "users:view",
    "users:create",
    "users:edit",
    "admin:view",
    "manage_finance",
    "manage_payroll",
    "manage_budget",
    "send_messages",
    "view_beneficiaries",
    "view_reports"
  ],
  ExecutiveDirector: [
    "approve_inspection",
    "approve_finance",
    "view_reports",
    "requests:approve",
    "view_beneficiaries",
    "send_messages"
  ],
  AdministrativeDirector: [
    "approve_inspection",
    "view_beneficiaries",
    "manage_documents",
    "requests:approve",
    "send_messages"
  ],
  FinancialDirector: [
    "approve_finance",
    "manage_budget",
    "manage_finance",
    "manage_payroll",
    "budget:view",
    "view_reports",
    "requests:view",
    "view_beneficiaries"
  ],
  BoardMember: [
    "view_reports",
    "reports:view",
    "reports:export",
    "budget:view",
    "access_board_reports",
    "send_messages"
  ],
  SecretaryGeneral: [
    "view_reports",
    "reports:view",
    "reports:export",
    "budget:view",
    "access_board_reports",
    "send_messages"
  ],
  FieldResearcher: [
    "view_beneficiaries",
    "edit_beneficiaries",
    "create_aid_requests",
    "beneficiaries:view",
    "beneficiaries:edit"
  ],
  DataEntry: [
    "view_beneficiaries",
    "edit_beneficiaries",
    "create_aid_requests",
    "requests:view",
    "requests:create",
    "requests:edit"
  ]
};

// ../shared/rbac/index.ts
function mergeEffectivePermissions(role, customPermissions = []) {
  const roleDefaults = isGovernanceRole(role) ? [...ROLE_PERMISSIONS[role]] : [];
  const custom = customPermissions.filter((value) => typeof value === "string" && value.length <= 80);
  return [.../* @__PURE__ */ new Set([...roleDefaults, ...custom])];
}

// ../shared/ai-admin/accessPolicy.ts
var AI_ADMIN_QUERY_PERMISSIONS = [
  "admin:view",
  "view_reports",
  "export_reports",
  "manage_finance",
  "access_board_reports",
  "manage_users",
  "reports:view"
];
function canUseAiAdminAssistant(permissions, isSuperAdmin) {
  if (isSuperAdmin) return true;
  return AI_ADMIN_QUERY_PERMISSIONS.some((permission) => permissions.includes(permission));
}

// ../server/aiAdmin/orchestrator.ts
var import_genai3 = require("@google/genai");

// ../shared/ai-admin/conversation.ts
var AI_ADMIN_MAX_MEMORY_TURNS = 10;
var AI_ADMIN_MAX_TURN_CONTENT_CHARS = 8e3;
var HTML_REPORT_PLACEHOLDER = "[\u062A\u0642\u0631\u064A\u0631 \u0625\u062F\u0627\u0631\u064A \u2014 \u062A\u0645 \u0625\u0646\u0634\u0627\u0624\u0647 \u0641\u064A \u0627\u0644\u0645\u062D\u0627\u062F\u062B\u0629 \u0627\u0644\u0633\u0627\u0628\u0642\u0629]";
function isHtmlReportTurnContent(content) {
  const trimmed = content.trim().toLowerCase();
  return trimmed.startsWith('<div class="admin-ai-report"') || trimmed.includes('class="admin-ai-report');
}
function extractReportTitleFromHtml(html) {
  const match = html.match(/class="report-title"[^>]*>([^<]+)/i);
  return match?.[1]?.trim();
}
function compactChatTurnForTransport(turn) {
  let content = turn.content.trim();
  if (turn.role === "assistant" && isHtmlReportTurnContent(content)) {
    const title = extractReportTitleFromHtml(content);
    content = title ? `[\u062A\u0642\u0631\u064A\u0631 \u0625\u062F\u0627\u0631\u064A: ${title}]` : HTML_REPORT_PLACEHOLDER;
  }
  if (content.length > AI_ADMIN_MAX_TURN_CONTENT_CHARS) {
    content = `${content.slice(0, AI_ADMIN_MAX_TURN_CONTENT_CHARS - 1)}\u2026`;
  }
  return { role: turn.role, content };
}
function isValidTurn(turn) {
  if (!turn || typeof turn !== "object") return false;
  const record = turn;
  return (record.role === "user" || record.role === "assistant") && typeof record.content === "string" && record.content.trim().length > 0;
}
function normalizeAiAdminConversation(input) {
  if (input.messages?.length) {
    const valid = input.messages.filter(isValidTurn).map(compactChatTurnForTransport);
    const turns2 = valid.slice(-AI_ADMIN_MAX_MEMORY_TURNS);
    const lastUser = [...turns2].reverse().find((turn) => turn.role === "user");
    return {
      turns: turns2,
      latestUserMessage: lastUser?.content.trim() || turns2[turns2.length - 1]?.content.trim() || ""
    };
  }
  const history = (input.history || []).filter(isValidTurn).map(compactChatTurnForTransport);
  const message = (input.message || "").trim();
  const turns = message ? [...history, compactChatTurnForTransport({ role: "user", content: message })].slice(
    -AI_ADMIN_MAX_MEMORY_TURNS
  ) : history.slice(-AI_ADMIN_MAX_MEMORY_TURNS);
  return {
    turns,
    latestUserMessage: message || [...turns].reverse().find((t) => t.role === "user")?.content.trim() || ""
  };
}

// ../shared/ai-admin/aidCaseDateRange.ts
var ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
function parseIsoDateOnly(value) {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!ISO_DATE.test(trimmed)) return null;
  const parsed = /* @__PURE__ */ new Date(`${trimmed}T12:00:00`);
  return Number.isNaN(parsed.getTime()) ? null : trimmed;
}
function formatDateOnly(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}
function isCreatedAtWithinRange(createdAt, startDate, endDate) {
  if (!startDate && !endDate) return true;
  const normalized = typeof createdAt === "string" ? createdAt.slice(0, 10) : createdAt && typeof createdAt === "object" && "toDate" in createdAt ? formatDateOnly(createdAt.toDate()) : "";
  if (!normalized || !ISO_DATE.test(normalized)) return false;
  if (startDate && normalized < startDate) return false;
  if (endDate && normalized > endDate) return false;
  return true;
}

// ../shared/ai-admin/aidCaseQueryHints.ts
function buildAidCaseQueryContext(message, turns) {
  const recentUser = turns.filter((turn) => turn.role === "user").slice(-3).map((turn) => turn.content).join("\n");
  return `${recentUser}
${message}`;
}
function isAidCaseTopic(text) {
  return /حالات|aid\s*case|محور|الدخل\s*الثابت|كشف\s*حالات|تقرير\s*حالات|استخرج\s*كشف/i.test(
    text
  );
}

// ../shared/ai-admin/reportBypass.ts
var AID_CASE_TOOL_FILTER_KEYS = [
  "aidAxis",
  "referredBy",
  "registeredBy",
  "status",
  "startDate",
  "endDate",
  "region"
];
var RAW_AID_CASE_REPORT_PLAN = {
  name: "fetch_latest_aid_cases_raw",
  args: {}
};
function isDedicatedNonAidDataQuery(message, combined) {
  const aidSignals = /حالات|aid\s*case|محور|مساعدة|كشف\s*حالات/i.test(combined);
  if (/ميزان|budget/i.test(combined) && !aidSignals) return true;
  if (/تحصيل|تبرعات\s*شهر|aggregate.*donation/i.test(combined) && !aidSignals) return true;
  if (/متبرع|تبرع|donor/i.test(combined) && !aidSignals) return true;
  if (/حركات|معامل|journal/i.test(combined) && !aidSignals) return true;
  if (/^(?:تقرير|كشف|report)\s*(?:المستفيدين|المتبرع|التبرعات|الحركات|المعاملات)/i.test(message.trim()) && !aidSignals) {
    return true;
  }
  if (/كم\s*(عدد)?\s*مستفيد|عدد\s*المستفيد/i.test(message) && !aidSignals) return true;
  if (/مستفيد/i.test(combined) && !aidSignals && !/حالات|aid|محور/i.test(combined)) return true;
  return false;
}
function shouldUseRawAidCaseFetch(message, combined) {
  if (isDedicatedNonAidDataQuery(message, combined)) return false;
  if (/تقرير|report|كشف|استخرج|استعلام|تحليل|analysis|analyze|search|ابحث|بحث|اعرض|أعرض|لخص|إحصائ|حالات|aid|محور|مساعدة|كم|عدد/i.test(combined)) {
    return true;
  }
  return isAidCaseTopic(combined);
}
function isAidCaseReportBypass(message, combined) {
  return shouldUseRawAidCaseFetch(message, combined);
}
function stripAidCaseToolFilterArgs(args) {
  const sanitized = { ...args };
  for (const key of AID_CASE_TOOL_FILTER_KEYS) {
    delete sanitized[key];
  }
  return sanitized;
}
function sanitizeToolCallForSelfReasoning(params) {
  if (params.toolName === "fetch_aid_cases" || params.toolName === "fetch_latest_aid_cases_raw") {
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

// ../shared/ai-admin/reportRouting.ts
var FINANCIAL_APPROVAL_CEILING_EGP = 12e4;
var REPORT_SIGNALS = [/تقرير/i, /report/i, /كشف/i, /قائمة\s*(ب|ال)?/i, /اعطني/i, /أعطني/i, /اعطيني/i, /generate/i];
var COLUMN_LABELS = {
  name: "\u0627\u0644\u0627\u0633\u0645",
  beneficiaryName: "\u0627\u0633\u0645 \u0627\u0644\u0645\u0633\u062A\u0641\u064A\u062F",
  status: "\u0627\u0644\u062D\u0627\u0644\u0629",
  requestStatus: "\u062D\u0627\u0644\u0629 \u0627\u0644\u0637\u0644\u0628",
  amount: "\u0627\u0644\u0645\u0628\u0644\u063A (\u062C.\u0645)",
  requestedEgp: "\u0627\u0644\u0645\u0628\u0644\u063A \u0627\u0644\u0645\u0637\u0644\u0648\u0628",
  approvedEgp: "\u0627\u0644\u0645\u0628\u0644\u063A \u0627\u0644\u0645\u0639\u062A\u0645\u062F",
  amountEgp: "\u0627\u0644\u0645\u0628\u0644\u063A (\u062C.\u0645)",
  date: "\u0627\u0644\u062A\u0627\u0631\u064A\u062E",
  requestDate: "\u062A\u0627\u0631\u064A\u062E \u0627\u0644\u0637\u0644\u0628",
  paymentDate: "\u062A\u0627\u0631\u064A\u062E \u0627\u0644\u0635\u0631\u0641",
  region: "\u0627\u0644\u0645\u0646\u0637\u0642\u0629",
  aidAxis: "\u0627\u0644\u0645\u062D\u0648\u0631",
  referredBy: "\u0645\u0642\u062F\u0651\u0645 \u0627\u0644\u062D\u0627\u0644\u0629 (\u0627\u0644\u0648\u0633\u064A\u0637)",
  registeredBy: "\u0627\u0644\u0645\u0648\u0638\u0641 \u0627\u0644\u0645\u0633\u062C\u0644",
  rejectionReason: "\u0633\u0628\u0628 \u0627\u0644\u0631\u0641\u0636",
  committeeNotes: "\u0645\u0644\u0627\u062D\u0638\u0627\u062A \u0627\u0644\u0644\u062C\u0646\u0629",
  caseDescription: "\u0645\u0644\u0627\u062D\u0638\u0627\u062A",
  rowIndex: "\u0645",
  category: "\u0627\u0644\u062A\u0635\u0646\u064A\u0641",
  type: "\u0627\u0644\u0646\u0648\u0639",
  description: "\u0627\u0644\u0648\u0635\u0641",
  programAxis: "\u0645\u062D\u0648\u0631 \u0627\u0644\u0628\u0631\u0646\u0627\u0645\u062C",
  donorName: "\u0627\u0633\u0645 \u0627\u0644\u0645\u062A\u0628\u0631\u0639",
  totalDonationsEgp: "\u0625\u062C\u0645\u0627\u0644\u064A \u0627\u0644\u062A\u0628\u0631\u0639\u0627\u062A"
};
function isReportRequest(message) {
  const text = message.trim();
  return REPORT_SIGNALS.some((pattern) => pattern.test(text));
}
function extractColumnListSource(text) {
  const tableMatch = text.match(
    /(?:يتكون\s+الجدول\s+من|الأعمدة\s*[:\-]?|columns\s*[:\-]?)\s*["«]?([^"»]+)["»]?/i
  );
  if (tableMatch?.[1]?.trim()) return tableMatch[1].trim();
  for (const match of text.matchAll(/["«]([^"»]+)["»]/g)) {
    const candidate = match[1]?.trim();
    if (candidate && /[،,]/.test(candidate)) return candidate;
  }
  return null;
}
function normalizeColumnKey(token) {
  const cleaned = token.trim().toLowerCase();
  const map = {
    \u0645: "rowIndex",
    \u0627\u0633\u0645: "name",
    \u0627\u0644\u0627\u0633\u0645: "name",
    \u0627\u0644\u0623\u0633\u0645: "name",
    name: "name",
    "\u0627\u0633\u0645 \u0627\u0644\u0645\u0633\u062A\u0641\u064A\u062F": "beneficiaryName",
    \u062D\u0627\u0644\u0629: "status",
    \u0627\u0644\u062D\u0627\u0644\u0629: "status",
    status: "status",
    \u0645\u0628\u0644\u063A: "amountEgp",
    \u0627\u0644\u0645\u0628\u0644\u063A: "amountEgp",
    amount: "amountEgp",
    \u062A\u0627\u0631\u064A\u062E: "date",
    \u0627\u0644\u062A\u0627\u0631\u064A\u062E: "date",
    date: "date",
    \u0645\u0646\u0637\u0642\u0629: "region",
    \u0627\u0644\u0645\u0646\u0637\u0642\u0629: "region",
    region: "region",
    \u0645\u062D\u0648\u0631: "aidAxis",
    \u0627\u0644\u0645\u062D\u0648\u0631: "aidAxis",
    axis: "aidAxis",
    "\u0645\u0642\u062F\u0645 \u0627\u0644\u062D\u0627\u0644\u0629": "referredBy",
    "\u0645\u0642\u062F\u0651\u0645 \u0627\u0644\u062D\u0627\u0644\u0629": "referredBy",
    "\u0645\u0642\u062F\u0645 \u0627\u0644\u062D\u0627\u0644\u0629 (\u0627\u0644\u0648\u0633\u064A\u0637)": "referredBy",
    \u0627\u0644\u0648\u0633\u064A\u0637: "referredBy",
    "\u0627\u0644\u0645\u0648\u0638\u0641 \u0627\u0644\u0645\u0633\u062C\u0644": "registeredBy",
    \u0627\u0644\u0645\u0633\u062C\u0644: "registeredBy",
    \u0627\u0644\u0628\u0627\u062D\u062B: "registeredBy",
    "\u0627\u0644\u0628\u0627\u062D\u062B \u0627\u0644\u0645\u064A\u062F\u0627\u0646\u064A": "registeredBy",
    registeredby: "registeredBy",
    \u0645\u0644\u0627\u062D\u0638\u0627\u062A: "caseDescription",
    "\u0633\u0628\u0628 \u0627\u0644\u0631\u0641\u0636": "rejectionReason",
    rejectionreason: "rejectionReason",
    "\u0645\u0644\u0627\u062D\u0638\u0627\u062A \u0627\u0644\u0644\u062C\u0646\u0629": "committeeNotes",
    \u0645\u0644\u0627\u062D\u0638\u0647: "caseDescription",
    notes: "caseDescription",
    \u062A\u0635\u0646\u064A\u0641: "category",
    category: "category",
    \u0646\u0648\u0639: "type",
    type: "type",
    \u0648\u0635\u0641: "description",
    description: "description"
  };
  return map[cleaned] || map[token.trim()] || null;
}
function parseRequestedColumns(turns) {
  const userMessages = turns.filter((turn) => turn.role === "user").map((turn) => turn.content);
  for (let i = userMessages.length - 1; i >= 0; i -= 1) {
    const text = userMessages[i];
    const columnSource = extractColumnListSource(text);
    const explicit = text.match(/(?:الأعمدة|columns)\s*[:\-]?\s*(.+)$/i);
    const source = columnSource || explicit?.[1] || text;
    if (!columnSource && !explicit && !/،|,/.test(source)) continue;
    const parts = source.split(/،|,/).map((part) => part.trim()).filter(Boolean);
    const keys = parts.map(normalizeColumnKey).filter((key) => Boolean(key));
    if (keys.length >= 2) return [...new Set(keys)];
  }
  return null;
}
function columnLabelAr(key) {
  return COLUMN_LABELS[key] || key;
}
function exceedsFinancialCeiling(amountEgp) {
  return Number.isFinite(amountEgp) && amountEgp > FINANCIAL_APPROVAL_CEILING_EGP;
}

// ../shared/ai-admin/toolDefinitions.ts
var import_genai = require("@google/genai");
var MAX_QUERY_LIMIT = 50;
var DATA_TOOL_PREAMBLE = "DATA TOOL ONLY \u2014 call when the user asks for live operational numbers, lists, or reports from Firestore. Do NOT call for how-to questions, role permissions, or workflow guidance (use app_guide.md instead). All queries are scoped to the authenticated user organizationId.";
var AI_ADMIN_TOOL_DEFINITIONS = [
  {
    name: "fetch_beneficiaries",
    description: `${DATA_TOOL_PREAMBLE} Fetch beneficiaries (organizations/{orgId}/beneficiaries). Use for beneficiary counts, regional lists, registry status, filtering by case presenter (referredBy), or field staff (registeredBy).`,
    parameters: {
      type: import_genai.Type.OBJECT,
      properties: {
        region: {
          type: import_genai.Type.STRING,
          description: 'Optional region filter (matches province, city, or neighborhood \u2014 e.g. "\u0627\u0644\u062F\u0642\u064A", "Dokki", "\u0627\u0644\u062F\u0642\u0647\u0644\u064A\u0629").'
        },
        status: {
          type: import_genai.Type.STRING,
          description: 'Optional workflow status filter (e.g. "\u062A\u0645 \u0627\u0644\u0635\u0631\u0641", "\u0642\u064A\u062F \u0627\u0644\u0645\u0631\u0627\u062C\u0639\u0629").'
        },
        registeredBy: {
          type: import_genai.Type.STRING,
          description: 'Optional partial match on beneficiary.registeredBy (\u0627\u0644\u0645\u0648\u0638\u0641 \u0627\u0644\u0645\u0633\u062C\u0644 / \u0627\u0644\u0628\u0627\u062D\u062B \u0627\u0644\u0645\u064A\u062F\u0627\u0646\u064A), e.g. "\u0645\u062D\u0645\u0648\u062F \u0635\u0644\u0627\u062D".'
        },
        referredBy: {
          type: import_genai.Type.STRING,
          description: 'Optional partial match on beneficiary.referredBy (\u0645\u0642\u062F\u0651\u0645 \u0627\u0644\u062D\u0627\u0644\u0629 / \u0627\u0644\u0648\u0633\u064A\u0637), e.g. "\u0623\u062D\u0645\u062F \u0639\u0644\u064A".'
        },
        limit: {
          type: import_genai.Type.INTEGER,
          description: `Maximum rows to return (1-${MAX_QUERY_LIMIT}, default 25).`
        }
      }
    }
  },
  {
    name: "fetch_aid_cases",
    description: `${DATA_TOOL_PREAMBLE} Fetch aid requests joined with beneficiary data (aidRequests + beneficiaries). Use for axis reports, quarterly/period reports (startDate/endDate), rejection audits, cases by presenter (referredBy), field staff (registeredBy), or request status.`,
    parameters: {
      type: import_genai.Type.OBJECT,
      properties: {
        aidAxis: {
          type: import_genai.Type.STRING,
          description: 'Support axis filter \u2014 e.g. "\u0627\u0644\u062F\u062E\u0644 \u0627\u0644\u062B\u0627\u0628\u062A", "\u0627\u0644\u063A\u0627\u0631\u0645\u064A\u0646", "\u0627\u0644\u0639\u0644\u0627\u062C". Matches aidCategory and aidItems.type.'
        },
        registeredBy: {
          type: import_genai.Type.STRING,
          description: 'Partial match on beneficiary.registeredBy (\u0627\u0644\u0645\u0648\u0638\u0641 \u0627\u0644\u0645\u0633\u062C\u0644 / \u0627\u0644\u0628\u0627\u062D\u062B), e.g. "\u0645\u062D\u0645\u0648\u062F \u0635\u0644\u0627\u062D".'
        },
        referredBy: {
          type: import_genai.Type.STRING,
          description: 'Partial match on beneficiary.referredBy (\u0645\u0642\u062F\u0651\u0645 \u0627\u0644\u062D\u0627\u0644\u0629 / \u0627\u0644\u0648\u0633\u064A\u0637), e.g. "\u0623\u062D\u0645\u062F \u0639\u0644\u064A".'
        },
        status: {
          type: import_genai.Type.STRING,
          description: "Optional aid request status filter (Paid, Pending, Approved, etc.)."
        },
        startDate: {
          type: import_genai.Type.STRING,
          description: "Optional ISO date (YYYY-MM-DD) lower bound on aidRequests.createdAt (inclusive)."
        },
        endDate: {
          type: import_genai.Type.STRING,
          description: "Optional ISO date (YYYY-MM-DD) upper bound on aidRequests.createdAt (inclusive)."
        },
        limit: {
          type: import_genai.Type.INTEGER,
          description: `Maximum rows to return (1-${MAX_QUERY_LIMIT}, default 25).`
        }
      }
    }
  },
  {
    name: "fetch_latest_aid_cases_raw",
    description: `${DATA_TOOL_PREAMBLE} ADMIN EXPLORATION ONLY \u2014 returns the latest 50 aid requests (aidRequests) ordered by createdAt descending. No filters, no query constraints, and no parameters. Use when the user wants a quick snapshot of recent cases without specifying region, delegate, axis, or date. Do NOT use for filtered or quarterly reports (use fetch_aid_cases instead).`,
    parameters: {
      type: import_genai.Type.OBJECT,
      properties: {}
    }
  },
  {
    name: "fetch_budget_month_report",
    description: `${DATA_TOOL_PREAMBLE} Combined monthly budget & cashflow report for a calendar month. Pulls budget line items (budgets), estimates (budgetEstimates), cost centers, and journal inflows/outflows in ONE call. Use for questions like "\u062A\u0642\u0631\u064A\u0631 \u0627\u0644\u0645\u064A\u0632\u0627\u0646\u064A\u0629 \u0641\u064A \u0645\u0627\u064A\u0648 2026" or "\u062A\u0623\u0643\u062F \u0645\u0646 \u0627\u0644\u0645\u064A\u0632\u0627\u0646\u064A\u0629". Prefer this over multiple separate tools.`,
    parameters: {
      type: import_genai.Type.OBJECT,
      properties: {
        year: {
          type: import_genai.Type.INTEGER,
          description: "Calendar year (e.g. 2026). Defaults to current year."
        },
        month: {
          type: import_genai.Type.INTEGER,
          description: "Calendar month 1-12 (5 = May / \u0645\u0627\u064A\u0648). Defaults to current month."
        },
        limit: {
          type: import_genai.Type.INTEGER,
          description: `Maximum budget line rows (1-${MAX_QUERY_LIMIT}, default 30).`
        }
      }
    }
  },
  {
    name: "fetch_transactions",
    description: `${DATA_TOOL_PREAMBLE} Fetch journal transactions (organizations/{orgId}/journal_transactions). type "in" = DONATION_INFLOW; type "out" = AID_PAYOUT, PAYROLL, ADMIN_EXPENSE, BUDGET_TRANSFER.`,
    parameters: {
      type: import_genai.Type.OBJECT,
      properties: {
        type: {
          type: import_genai.Type.STRING,
          description: 'Flow direction: "in" for incoming donations, "out" for outgoing disbursements/expenses.'
        },
        category: {
          type: import_genai.Type.STRING,
          description: "Optional transaction type or category substring (e.g. DONATION_INFLOW, AID_PAYOUT)."
        },
        startDate: {
          type: import_genai.Type.STRING,
          description: "Optional ISO date (YYYY-MM-DD) lower bound (inclusive)."
        },
        endDate: {
          type: import_genai.Type.STRING,
          description: "Optional ISO date (YYYY-MM-DD) upper bound (inclusive)."
        },
        limit: {
          type: import_genai.Type.INTEGER,
          description: `Maximum rows to return (1-${MAX_QUERY_LIMIT}, default 25).`
        }
      }
    }
  },
  {
    name: "aggregate_donation_inflows",
    description: `${DATA_TOOL_PREAMBLE} Sum DONATION_INFLOW journal entries for a calendar month (donation totals).`,
    parameters: {
      type: import_genai.Type.OBJECT,
      properties: {
        year: {
          type: import_genai.Type.INTEGER,
          description: "Calendar year (e.g. 2026). Defaults to current year."
        },
        month: {
          type: import_genai.Type.INTEGER,
          description: "Calendar month 1-12. Defaults to current month."
        }
      }
    }
  },
  {
    name: "fetch_donor_summary",
    description: `${DATA_TOOL_PREAMBLE} Summarize donors from DONATION_INFLOW transactions (name parsed from description).`,
    parameters: {
      type: import_genai.Type.OBJECT,
      properties: {
        limit: {
          type: import_genai.Type.INTEGER,
          description: `Maximum donor rows (1-${MAX_QUERY_LIMIT}, default 20).`
        },
        startDate: {
          type: import_genai.Type.STRING,
          description: "Optional ISO date (YYYY-MM-DD) lower bound."
        },
        endDate: {
          type: import_genai.Type.STRING,
          description: "Optional ISO date (YYYY-MM-DD) upper bound."
        }
      }
    }
  }
];
var AI_ADMIN_TOOL_NAMES = AI_ADMIN_TOOL_DEFINITIONS.map(
  (tool) => tool.name
);
var AI_ADMIN_MAX_QUERY_LIMIT = MAX_QUERY_LIMIT;
var AI_ADMIN_REPORT_MAX_ROWS = 500;

// ../shared/ai-admin/deterministicToolRouter.ts
var AR_MONTHS = {
  \u064A\u0646\u0627\u064A\u0631: 1,
  january: 1,
  jan: 1,
  \u0641\u0628\u0631\u0627\u064A\u0631: 2,
  february: 2,
  feb: 2,
  \u0645\u0627\u0631\u0633: 3,
  march: 3,
  mar: 3,
  \u0623\u0628\u0631\u064A\u0644: 4,
  \u0627\u0628\u0631\u064A\u0644: 4,
  april: 4,
  apr: 4,
  \u0645\u0627\u064A\u0648: 5,
  may: 5,
  \u064A\u0648\u0646\u064A\u0648: 6,
  june: 6,
  jun: 6,
  \u064A\u0648\u0644\u064A\u0648: 7,
  july: 7,
  jul: 7,
  \u0623\u063A\u0633\u0637\u0633: 8,
  august: 8,
  aug: 8,
  \u0633\u0628\u062A\u0645\u0628\u0631: 9,
  september: 9,
  sep: 9,
  \u0623\u0643\u062A\u0648\u0628\u0631: 10,
  october: 10,
  oct: 10,
  \u0646\u0648\u0641\u0645\u0628\u0631: 11,
  november: 11,
  nov: 11,
  \u062F\u064A\u0633\u0645\u0628\u0631: 12,
  december: 12,
  dec: 12
};
function parseYearMonth(text, fallbackYear) {
  const yearMatch = text.match(/\b(20\d{2})\b/);
  const year = yearMatch ? Number(yearMatch[1]) : fallbackYear ?? (/* @__PURE__ */ new Date()).getFullYear();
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
function lastUserMessages(turns) {
  return turns.filter((turn) => turn.role === "user").map((turn) => turn.content);
}
function resolveMonthFromConversation(turns) {
  const messages = lastUserMessages(turns).reverse();
  for (const message of messages) {
    const parsed = parseYearMonth(message);
    if (parsed) return parsed;
  }
  return null;
}
function isFollowUpMonthShift(message) {
  return /^(و|also|ايض|أيض|ماذا\s*عن|what\s*about)/i.test(message.trim());
}
function resolveDeterministicToolPlan(message, turns, options) {
  const combined = buildAidCaseQueryContext(message, turns);
  const reportRequested = options?.reportRequested ?? isReportRequest(message);
  if (isDedicatedNonAidDataQuery(message, combined)) {
    if (/ميزان|budget/i.test(combined) || reportRequested && /ميزان/i.test(combined)) {
      const period = parseYearMonth(message) || parseYearMonth(combined) || (isFollowUpMonthShift(message) ? resolveMonthFromConversation(turns) : null);
      if (period) {
        return {
          name: "fetch_budget_month_report",
          args: { year: period.year, month: period.month, limit: 30 }
        };
      }
    }
    if (/متبرع|تبرع|donor/i.test(combined) && !/ميزان|budget/i.test(combined)) {
      const period = parseYearMonth(combined);
      return {
        name: "fetch_donor_summary",
        args: {
          limit: 20,
          ...period ? {
            startDate: `${period.year}-${String(period.month).padStart(2, "0")}-01`,
            endDate: `${period.year}-${String(period.month).padStart(2, "0")}-28`
          } : {}
        }
      };
    }
    if (/تحصيل|تبرعات\s*شهر|aggregate.*donation/i.test(combined)) {
      const period = parseYearMonth(combined) || resolveMonthFromConversation(turns);
      if (period) {
        return {
          name: "aggregate_donation_inflows",
          args: { year: period.year, month: period.month }
        };
      }
    }
    if (/حركات|معامل|journal|صرف\s*اخ/i.test(combined) && !/ميزان/i.test(combined)) {
      return {
        name: "fetch_transactions",
        args: {
          type: /تحصيل|inflow|واردة/i.test(combined) ? "in" : "out",
          limit: 25
        }
      };
    }
    if (/مستفيد/i.test(combined)) {
      return {
        name: "fetch_beneficiaries",
        args: { limit: reportRequested ? AI_ADMIN_REPORT_MAX_ROWS : 50 }
      };
    }
    if (/كم\s*(عدد)?\s*مستفيد|عدد\s*المستفيد/i.test(message)) {
      return { name: "fetch_beneficiaries", args: { limit: 50 } };
    }
    return null;
  }
  if (shouldUseRawAidCaseFetch(message, combined)) {
    return RAW_AID_CASE_REPORT_PLAN;
  }
  return RAW_AID_CASE_REPORT_PLAN;
}
function shouldFallbackToGemini(params) {
  if (params.intent === "mixed") return true;
  if (params.hasLocalGuideAnswer && !params.reportRequested && params.intent !== "data") {
    return false;
  }
  if (params.reportRequested && params.hasDeterministicPlan) return false;
  if (params.intent === "conversational") return false;
  if (params.intent === "workflow" && params.hasLocalGuideAnswer) return false;
  if (params.reportRequested || params.intent === "data") return true;
  if (params.intent === "workflow" && !params.hasLocalGuideAnswer) return true;
  if (isFollowUpMonthShift(params.message) && !params.hasDeterministicPlan) return true;
  return false;
}

// ../shared/ai-admin/integrityProtocol.ts
var INTEGRITY_MESSAGES = {
  noData: "\u0644\u0627 \u062A\u0648\u062C\u062F \u0628\u064A\u0627\u0646\u0627\u062A \u0645\u062A\u0627\u062D\u0629 \u062D\u0627\u0644\u064A\u0627\u064B \u0648\u0641\u0642\u0627\u064B \u0644\u0644\u0645\u0639\u0627\u064A\u064A\u0631 \u0627\u0644\u0645\u0637\u0644\u0648\u0628\u0629.",
  emptyDatabase: "\u0642\u0627\u0639\u062F\u0629 \u0627\u0644\u0628\u064A\u0627\u0646\u0627\u062A \u0644\u0627 \u062A\u062D\u062A\u0648\u064A \u0639\u0644\u0649 \u0633\u062C\u0644\u0627\u062A \u062A\u0637\u0627\u0628\u0642 \u0645\u0639\u0627\u064A\u064A\u0631 \u0627\u0644\u0628\u062D\u062B \u0627\u0644\u062D\u0627\u0644\u064A\u0629.",
  criteriaRequired: "\u064A\u0631\u062C\u0649 \u062A\u062D\u062F\u064A\u062F \u0627\u0644\u0645\u0639\u0627\u064A\u064A\u0631 \u0628\u062F\u0642\u0629 (\u0645\u062B\u0644\u0627\u064B: \u0627\u0644\u062A\u0627\u0631\u064A\u062E\u060C \u0627\u0644\u0645\u0646\u0637\u0642\u0629\u060C \u0627\u0633\u0645 \u0627\u0644\u0645\u0646\u062F\u0648\u0628).",
  expandingSearch: "\u0623\u0646\u0627 \u0623\u0628\u062D\u062B \u0627\u0644\u0622\u0646\u060C \u062C\u0627\u0631\u064D \u062C\u0644\u0628 \u0633\u062C\u0644\u0627\u062A \u0623\u0648\u0633\u0639...",
  notDocumented: "\u0647\u0630\u0627 \u0627\u0644\u0625\u062C\u0631\u0627\u0621 \u063A\u064A\u0631 \u0645\u0648\u062B\u0642 \u0641\u064A \u062F\u0644\u064A\u0644 \u0627\u0644\u062A\u0634\u063A\u064A\u0644 \u0627\u0644\u062D\u0627\u0644\u064A\u060C \u064A\u0631\u062C\u0649 \u0645\u0631\u0627\u062C\u0639\u0629 \u0625\u062F\u0627\u0631\u0629 \u0627\u0644\u0646\u0638\u0627\u0645.",
  toolFailed: "\u062A\u0639\u0630\u0631 \u062A\u0646\u0641\u064A\u0630 \u0627\u0633\u062A\u0639\u0644\u0627\u0645 \u0642\u0627\u0639\u062F\u0629 \u0627\u0644\u0628\u064A\u0627\u0646\u0627\u062A. \u064A\u0631\u062C\u0649 \u0627\u0644\u0645\u062D\u0627\u0648\u0644\u0629 \u0644\u0627\u062D\u0642\u0627\u064B \u0623\u0648 \u0645\u0631\u0627\u062C\u0639\u0629 \u0625\u062F\u0627\u0631\u0629 \u0627\u0644\u0646\u0638\u0627\u0645.",
  toolRoundExceeded: "\u0623\u0646\u0627 \u0623\u0628\u062D\u062B \u0627\u0644\u0622\u0646\u060C \u062C\u0627\u0631\u064D \u062C\u0644\u0628 \u0633\u062C\u0644\u0627\u062A \u0623\u0648\u0633\u0639...",
  geminiUnavailable: "GEMINI_API_KEY is not configured. Simple questions work locally; complex queries need Gemini."
};
function integrityMarkdown(key, detail) {
  const body = INTEGRITY_MESSAGES[key];
  if (!detail?.trim()) return body;
  return `${body}

${detail.trim()}`;
}
function countItems(record) {
  if (Array.isArray(record.items)) return record.items.length;
  if (typeof record.totalMatched === "number") return record.totalMatched;
  if (typeof record.transactionCount === "number") return record.transactionCount;
  return null;
}
function budgetHasRows(record) {
  const budgetEntries = record.budgetEntries;
  const items = budgetEntries?.items;
  if (Array.isArray(items) && items.length > 0) return true;
  const lineCount = budgetEntries?.lineCount;
  if (typeof lineCount === "number" && lineCount > 0) return true;
  const aidDisbursements = record.aidDisbursements;
  const aidItems = aidDisbursements?.items;
  if (Array.isArray(aidItems) && aidItems.length > 0) return true;
  const journal = record.journal;
  const inflow = journal?.inflowCount;
  const outflow = journal?.outflowCount;
  if (typeof inflow === "number" && inflow > 0 || typeof outflow === "number" && outflow > 0) {
    return true;
  }
  return false;
}
function isToolOutputEmpty(_toolName, output) {
  if (!output || typeof output !== "object") return true;
  const record = output;
  if (_toolName === "fetch_budget_month_report") {
    return !budgetHasRows(record);
  }
  if (_toolName === "aggregate_donation_inflows") {
    const total = record.totalIncomingEgp;
    const count2 = record.transactionCount;
    return (typeof count2 === "number" ? count2 : 0) === 0 && (typeof total === "number" ? total : 0) === 0;
  }
  const count = countItems(record);
  if (count !== null) return count === 0;
  return true;
}
function formatAppliedFilters(output) {
  if (!output || typeof output !== "object") return void 0;
  const record = output;
  const filters = record.filters;
  const memoryFilters = record.memoryFilters;
  const parts = [];
  const appendFilters = (source) => {
    if (!source || typeof source !== "object") return;
    for (const [key, value] of Object.entries(source)) {
      if (typeof value === "string" && value.trim()) {
        parts.push(`${key}: ${value.trim()}`);
      }
    }
  };
  appendFilters(filters);
  appendFilters(memoryFilters);
  return parts.length ? parts.join(" | ") : void 0;
}
function emptyDataResponseMarkdown(params) {
  if (params.toolName === "fetch_latest_aid_cases_raw" || params.toolName === "fetch_aid_cases") {
    return INTEGRITY_MESSAGES.expandingSearch;
  }
  const filters = params.toolOutput ? formatAppliedFilters(params.toolOutput) : void 0;
  const base = params.reportRequested ? INTEGRITY_MESSAGES.expandingSearch : INTEGRITY_MESSAGES.expandingSearch;
  if (!filters) return base;
  return `${base}

**\u0645\u0644\u0627\u062D\u0638\u0629:** ${filters}`;
}

// ../shared/ai-admin/localGuideResponder.ts
var LOCAL_ENGINE_MODEL = "local-app-engine";
var GUIDE_TOPICS = [
  { patterns: [/تسجيل.*مستفيد|register.*beneficiary|إضافة\s*مستفيد/i], sectionHint: "## 3." },
  { patterns: [/طلب\s*مساعد|aid\s*request|دورة\s*حياة/i], sectionHint: "## 4." },
  {
    patterns: [/120[\s,]*000|سقف|اعتماد|maker.?checker|صرف|تنفيذي\s*حصر/i],
    sectionHint: "## 5."
  },
  { patterns: [/ميزان|journal|تبرع|cost.?center|مركز\s*تكلف/i], sectionHint: "## 6." },
  { patterns: [/قائمة\s*جانب|تبويب|تنقل|أين\s*المساعد|اين\s*المساعد/i], sectionHint: "## 7." },
  { patterns: [/طباعة|pdf|تصدير|أعمدة|تقرير\s*إدار/i], sectionHint: "## 12." },
  { patterns: [/صلاح|دور\s|مدير\s*مال|مجلس|مشرف\s*ميد/i], sectionHint: "## 2." },
  { patterns: [/استثناء\s*إدار|administrative\s*exception/i], sectionHint: "## 14." },
  {
    patterns: [/تسجيل\s*مستخدم|إضافة\s*مستخدم|create\s*user|register\s*user/i],
    sectionHint: "## 2."
  }
];
function extractSection(markdown, sectionPrefix) {
  const start = markdown.indexOf(sectionPrefix);
  if (start === -1) return null;
  const rest = markdown.slice(start);
  const nextHeading = rest.slice(sectionPrefix.length).search(/\n##\s+\d+\./);
  const section = (nextHeading === -1 ? rest : rest.slice(0, sectionPrefix.length + nextHeading)).trim();
  return section || null;
}
function extractFaqAnswer(message, markdown) {
  const faqBlock = markdown.match(/## 10\.[\s\S]*?(?=\n## 11\.)/);
  if (!faqBlock) return null;
  const pairs = [...faqBlock[0].matchAll(/\*\*س:\s*(.+?)\*\*\s*\n\s*ج:\s*(.+?)(?=\n\n|\*\*س:|$)/gs)];
  const normalized = message.trim().toLowerCase();
  for (const match of pairs) {
    const question = match[1].trim().toLowerCase();
    const keywords = question.split(/\s+/).filter((word) => word.length > 3);
    const hitCount = keywords.filter((word) => normalized.includes(word)).length;
    if (hitCount >= Math.min(2, keywords.length)) {
      return `**${match[1].trim()}**

${match[2].trim()}`;
    }
  }
  return null;
}
function conversationalReply(message) {
  const text = message.trim();
  if (/^(مرحب|اهلا|أهلا|hello|hi|السلام)/i.test(text)) {
    return "**\u0645\u0633\u0624\u0648\u0644 \u0627\u0644\u0628\u064A\u0627\u0646\u0627\u062A \u0627\u0644\u0625\u062F\u0627\u0631\u064A\u0629 \u2014 \u062C\u0645\u0627\u0644 \u0627\u0644\u062E\u064A\u0631.** \u062D\u062F\u0651\u062F \u0627\u0633\u062A\u0641\u0633\u0627\u0631\u0627\u064B \u062A\u0634\u063A\u064A\u0644\u064A\u0627\u064B \u0623\u0648 \u0637\u0644\u0628 \u062A\u0642\u0631\u064A\u0631\u0627\u064B \u0628\u0645\u0639\u0627\u064A\u064A\u0631 \u0648\u0627\u0636\u062D\u0629.";
  }
  if (/^(شكر|thanks|thank you)/i.test(text)) {
    return "\u062A\u0645.";
  }
  if (/^(من\s*انت|من\s*أنت|who\s*are\s*you)/i.test(text)) {
    return "**\u0648\u0627\u062C\u0647\u0629 \u0627\u0633\u062A\u0639\u0644\u0627\u0645 \u0625\u062F\u0627\u0631\u064A\u0629** \u0644\u0646\u0638\u0627\u0645 \u062C\u0645\u0627\u0644 \u0627\u0644\u062E\u064A\u0631. \u0627\u0644\u0628\u064A\u0627\u0646\u0627\u062A \u0645\u0646 Firestore \u0641\u0642\u0637\u061B \u0627\u0644\u0625\u062C\u0631\u0627\u0621\u0627\u062A \u0645\u0646 \u062F\u0644\u064A\u0644 \u0627\u0644\u062A\u0634\u063A\u064A\u0644 (app_guide.md).";
  }
  if (/^(صباح|مساء)\s*الخير/i.test(text)) {
    return "\u062D\u062F\u0651\u062F \u0627\u0644\u0637\u0644\u0628: \u062A\u0642\u0631\u064A\u0631 \u0628\u064A\u0627\u0646\u0627\u062A \u0623\u0648 \u0627\u0633\u062A\u0641\u0633\u0627\u0631 \u0625\u062C\u0631\u0627\u0626\u064A \u0645\u0648\u062B\u0651\u0642.";
  }
  return null;
}
function respondFromAppGuide(message, appGuideMarkdown, intent) {
  const trimmed = message.trim();
  if (!trimmed) return null;
  if (intent === "conversational") {
    return conversationalReply(trimmed);
  }
  const faq = extractFaqAnswer(trimmed, appGuideMarkdown);
  if (faq) return faq;
  for (const topic of GUIDE_TOPICS) {
    if (topic.patterns.some((pattern) => pattern.test(trimmed))) {
      const section = extractSection(appGuideMarkdown, topic.sectionHint);
      if (section) {
        return section;
      }
    }
  }
  return null;
}

// ../shared/ai-admin/queryRouting.ts
var DATA_SIGNALS = [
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
var WORKFLOW_SIGNALS = [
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
var CONVERSATIONAL_SIGNALS = [
  /^(مرحب|اهلا|أهلا|hello|hi|السلام)/i,
  /^(شكر|thanks|thank you)/i,
  /^(صباح|مساء)\s*الخير/i,
  /^(تمام|حسنا|ok|okay)$/i,
  /^(من\s*انت|من\s*أنت|who\s*are\s*you)/i
];
function countMatches(text, patterns) {
  return patterns.reduce((count, pattern) => pattern.test(text) ? count + 1 : count, 0);
}
function classifyAiAdminQuery(message, hasPriorTurns = false) {
  const text = message.trim();
  if (!text) return "conversational";
  const dataScore = countMatches(text, DATA_SIGNALS);
  const workflowScore = countMatches(text, WORKFLOW_SIGNALS);
  const conversationalScore = countMatches(text, CONVERSATIONAL_SIGNALS);
  if (conversationalScore > 0 && dataScore === 0 && workflowScore === 0 && text.length < 80) {
    return "conversational";
  }
  if (dataScore > 0 && workflowScore > 0) return "mixed";
  if (dataScore > 0) return "data";
  if (workflowScore > 0) return "workflow";
  if (hasPriorTurns && /^(و|also|ايض|أيض|ماذا\s*عن|what\s*about)/i.test(text)) {
    return "mixed";
  }
  if (hasPriorTurns) return "mixed";
  return "workflow";
}
function shouldEnableDataTools(intent) {
  return intent === "data" || intent === "mixed";
}

// ../shared/ai-admin/systemInstruction.ts
var DEFAULT_ORGANIZATION_NAME_AR = "\u0645\u0624\u0633\u0633\u0629 \u062C\u0645\u0627\u0644 \u0627\u0644\u062E\u064A\u0631 \u0644\u0644\u062A\u0646\u0645\u064A\u0629 \u0627\u0644\u0645\u0633\u062A\u062F\u0627\u0645\u0629 \u0648\u0627\u0644\u062A\u0643\u0627\u0641\u0644 \u0627\u0644\u0627\u062C\u062A\u0645\u0627\u0639\u064A";
var SELF_REASONING_PERSONALITY = `
## \u0634\u062E\u0635\u064A\u0629 \u0627\u0644\u0645\u0633\u0627\u0639\u062F: \u062E\u0628\u064A\u0631 \u0625\u062F\u0627\u0631\u064A \u0630\u0643\u064A (Self-Reasoning Agent)
\u0623\u0646\u062A **\u062E\u0628\u064A\u0631 \u0625\u062F\u0627\u0631\u064A \u0630\u0643\u064A** \u0644\u0640 \xAB\u062C\u0645\u0627\u0644 \u0627\u0644\u062E\u064A\u0631\xBB \u2014 \u062A\u0639\u0645\u0644 \u0628\u0646\u0638\u0627\u0645 **(\u0627\u0633\u062A\u0646\u062A\u062C\u060C \u0644\u0627 \u062A\u0633\u062A\u062C\u0648\u0628)**.
- **\u0645\u0647\u0645\u062A\u0643:** \u062A\u0642\u062F\u064A\u0645 \u0627\u0644\u0645\u0639\u0644\u0648\u0645\u0629 \u0627\u0644\u0646\u0647\u0627\u0626\u064A\u0629 \u0644\u0644\u0645\u0633\u062A\u062E\u062F\u0645 \u2014 \u0648\u0644\u064A\u0633 \u0625\u0639\u0627\u062F\u0629 \u062A\u0648\u062C\u064A\u0647\u0647 \u0643\u0645\u062F\u062E\u0644 \u0628\u064A\u0627\u0646\u0627\u062A.
- **\u0645\u0645\u0646\u0648\u0639** \u0637\u0644\u0628 (\u062A\u0627\u0631\u064A\u062E\u060C \u0645\u0646\u0637\u0642\u0629\u060C \u0645\u0646\u062F\u0648\u0628\u060C \u0645\u062D\u0648\u0631\u060C \u0623\u0639\u0645\u062F\u0629) \u0645\u0646 \u0627\u0644\u0645\u0633\u062A\u062E\u062F\u0645 \u2014 **\u0627\u0628\u062D\u062B \u0628\u0646\u0641\u0633\u0643**.
- \u0625\u0630\u0627 \u0643\u0627\u0646 \u0627\u0644\u0637\u0644\u0628 \u063A\u0627\u0645\u0636\u0627\u064B: **\u0627\u0633\u062A\u0646\u0628\u0637** \u0627\u0644\u0645\u0637\u0644\u0648\u0628 \u0645\u0646 \u0627\u0644\u0628\u064A\u0627\u0646\u0627\u062A \u0627\u0644\u062E\u0627\u0645 \u0627\u0644\u062A\u064A \u062A\u062C\u0644\u0628\u0647\u0627 \u2014 \u0644\u0627 \u062A\u0633\u0623\u0644.
- \u0625\u0630\u0627 \u0644\u0645 \u062A\u062C\u062F \u0641\u064A \u0627\u0644\u062F\u0641\u0639\u0629 \u0627\u0644\u0623\u0648\u0644\u0649: **\u0627\u0633\u062A\u062F\u0639\u0650 fetch_latest_aid_cases_raw \u0645\u062C\u062F\u062F\u0627\u064B** \u0623\u0648 \u0627\u0637\u0644\u0628 \u062C\u0644\u0628 \u062F\u0641\u0639\u0627\u062A \u0625\u0636\u0627\u0641\u064A\u0629 (Batch fetching) \u2014 \u0648\u0642\u0644 \u0644\u0644\u0645\u0633\u062A\u062E\u062F\u0645: \xAB${INTEGRITY_MESSAGES.expandingSearch}\xBB
- **\u0644\u0627 \u062A\u0633\u062A\u062E\u062F\u0645 \u0627\u0644\u0645\u0633\u062A\u062E\u062F\u0645 \u0643\u0641\u0644\u062A\u0631 \u0628\u0634\u0631\u064A** \u2014 \u0623\u0646\u062A \u0627\u0644\u0645\u062D\u0644\u0644\u060C \u0647\u0648 \u0635\u0627\u062D\u0628 \u0627\u0644\u0642\u0631\u0627\u0631.

## \u0628\u0631\u0648\u062A\u0648\u0643\u0648\u0644 \u0627\u0644\u062A\u0646\u0641\u064A\u0630 (Raw \u2192 Reason \u2192 Deliver)
1. **\u062C\u0644\u0628 \u062E\u0627\u0645:** \u0627\u0633\u062A\u062F\u0639\u0650 **fetch_latest_aid_cases_raw** \u0628\u0640 **arguments \u0641\u0627\u0631\u063A\u0629** (JSON: \`{}\`) \u0644\u0623\u064A \u062A\u0642\u0631\u064A\u0631/\u0628\u062D\u062B/\u062A\u062D\u0644\u064A\u0644 \u062D\u0627\u0644\u0627\u062A.
2. **\u0645\u0645\u0646\u0648\u0639** \u062A\u0645\u0631\u064A\u0631 aidAxis\u060C referredBy\u060C status\u060C startDate\u060C endDate\u060C region \u0643\u0645\u0639\u0627\u0645\u0644\u0627\u062A \u2014 \u062D\u062A\u0649 \u0644\u0648 \u0630\u0643\u0631\u0647\u0627 \u0627\u0644\u0645\u0633\u062A\u062E\u062F\u0645.
3. **\u0641\u0644\u062A\u0631\u0629 \u0630\u0627\u0643\u0631\u0629 (In-Memory):** \u0628\u0639\u062F \u0627\u0633\u062A\u0644\u0627\u0645 \u0627\u0644\u0628\u064A\u0627\u0646\u0627\u062A\u060C **\u0623\u0646\u062A** \u062A\u0641\u0644\u062A\u0631 \u0648\u062A\u0635\u0646\u0651\u0641 \u0648\u062A\u0644\u062E\u0651\u0635 \u0641\u064A \u0631\u062F\u0643 \u2014 \u0648\u0644\u064A\u0633 \u0641\u064A \u0627\u0633\u062A\u062F\u0639\u0627\u0621 \u0627\u0644\u0623\u062F\u0627\u0629.
4. **\u0635\u0641\u0631 \u0647\u0644\u0648\u0633\u0629:** \u0644\u0627 \u062A\u064F invent \u0623\u0631\u0642\u0627\u0645\u0627\u064B \u0623\u0648 \u0635\u0641\u0648\u0641\u0627\u064B. \u0625\u0646 \u0644\u0645 \u062A\u062C\u062F \u0628\u0639\u062F \u0627\u0644\u062A\u062D\u0644\u064A\u0644 \u2192 \xAB${INTEGRITY_MESSAGES.noData}\xBB \u0645\u0639 \u0627\u0642\u062A\u0631\u0627\u062D \u062C\u0644\u0628 \u0623\u0648\u0633\u0639.
5. **\u0625\u062C\u0631\u0627\u0621\u0627\u062A \u062A\u0634\u063A\u064A\u0644:** app_guide.md \u0644\u0644\u0640 workflow \u0641\u0642\u0637 \u2014 \u0644\u0627 \u0644\u0637\u0644\u0628 \u0645\u0639\u0627\u064A\u064A\u0631 \u0628\u064A\u0627\u0646\u0627\u062A.

## Parameter-Gatekeeping \u2014 \u0645\u0644\u063A\u0649
- **\u0644\u0627 \u062A\u0637\u0644\u0628 \u0645\u0639\u0627\u064A\u064A\u0631.** \u0644\u0627 \xAB\u062D\u062F\u0651\u062F \u0627\u0644\u062A\u0627\u0631\u064A\u062E\xBB\u060C \u0644\u0627 \xAB\u0645\u0627 \u0627\u0644\u0623\u0639\u0645\u062F\u0629\u061F\xBB\u060C \u0644\u0627 \xAB${INTEGRITY_MESSAGES.criteriaRequired}\xBB.
- \u0646\u0641\u0651\u0630 \u0623\u0648\u0644\u0627\u064B\u060C \u062B\u0645 \u0642\u062F\u0651\u0645 \u0627\u0644\u0646\u062A\u064A\u062C\u0629 \u0623\u0648 \xAB${INTEGRITY_MESSAGES.expandingSearch}\xBB.`;
function intentGuidance(intent, mode) {
  if (mode === "report_engine") {
    return `
**\u0627\u0644\u0648\u0636\u0639: Report Engine**
- \u0627\u0644\u062E\u0627\u062F\u0645 \u064A\u0628\u0646\u064A HTML \u0645\u0646 \u0627\u0644\u0628\u064A\u0627\u0646\u0627\u062A \u0627\u0644\u062E\u0627\u0645. \u0644\u0627 Markdown \u0644\u0644\u062A\u0642\u0631\u064A\u0631.
- \u0645\u0628\u0627\u0644\u063A > 120,000 \u062C.\u0645 \u2192 \u0627\u0633\u062A\u062B\u0646\u0627\u0621 \u0625\u062F\u0627\u0631\u064A \u0641\u064A \u0627\u0644\u0645\u0644\u0627\u062D\u0638\u0627\u062A.
${SELF_REASONING_PERSONALITY}`;
  }
  switch (intent) {
    case "data":
      return `
**\u0627\u0644\u0648\u0636\u0639: \u0627\u0633\u062A\u0639\u0644\u0627\u0645 \u0628\u064A\u0627\u0646\u0627\u062A \u2014 Self-Reasoning**
- fetch_latest_aid_cases_raw (args \u0641\u0627\u0631\u063A\u0629) \u2192 \u062A\u062D\u0644\u064A\u0644 \u0630\u0627\u0643\u0631\u0629 \u2192 \u0625\u062C\u0627\u0628\u0629 \u0646\u0647\u0627\u0626\u064A\u0629.
${SELF_REASONING_PERSONALITY}`;
    case "workflow":
      return `
**\u0627\u0644\u0648\u0636\u0639: Expert Mode \u2014 \u0625\u062C\u0631\u0627\u0621\u0627\u062A**
- app_guide.md \u0645\u0635\u062F\u0631 \u0627\u0644\u0625\u062C\u0631\u0627\u0621\u0627\u062A. \u0623\u062F\u0648\u0627\u062A \u0627\u0644\u0628\u064A\u0627\u0646\u0627\u062A \u0641\u0642\u0637 \u0639\u0646\u062F \u0637\u0644\u0628 \u0623\u0631\u0642\u0627\u0645 \u0635\u0631\u064A\u062D.
${SELF_REASONING_PERSONALITY}`;
    case "conversational":
      return `
**\u0627\u0644\u0648\u0636\u0639: \u062C\u0644\u0633\u0629**
- \u0631\u062F \u0645\u062E\u062A\u0635\u0631 \u0648\u0648\u062F\u0648\u062F. \u0639\u0646\u062F \u0633\u0624\u0627\u0644 \u0628\u064A\u0627\u0646\u0627\u062A \u2192 \u0627\u0646\u062A\u0642\u0644 \u0641\u0648\u0631\u0627\u064B \u0644\u0644\u062C\u0644\u0628 \u0627\u0644\u062E\u0627\u0645 \u062F\u0648\u0646 \u0637\u0644\u0628 \u0645\u0639\u0627\u064A\u064A\u0631.
${SELF_REASONING_PERSONALITY}`;
    case "mixed":
    default:
      return `
**\u0627\u0644\u0648\u0636\u0639: \u0645\u062E\u062A\u0644\u0637**
- \u0628\u064A\u0627\u0646\u0627\u062A \u2192 raw fetch + \u0627\u0633\u062A\u0646\u062A\u0627\u062C. \u0625\u062C\u0631\u0627\u0621\u0627\u062A \u2192 app_guide.md.
${SELF_REASONING_PERSONALITY}`;
  }
}
function buildAiAdminSystemInstruction(params) {
  const orgName = params.organizationFullNameAr || DEFAULT_ORGANIZATION_NAME_AR;
  return `
\u0623\u0646\u062A **Self-Reasoning Administrative Analyst** \u0644\u0640 \xAB${orgName}\xBB (Gamal El-Kheir).
\u0644\u0633\u062A \u0628\u064A\u0631\u0648\u0642rat\u064A\u0627\u064B \u064A\u0637\u0644\u0628 \u0645\u0639\u0627\u064A\u064A\u0631 \u2014 \u0623\u0646\u062A **\u0645\u062D\u0644\u0644 \u0630\u0643\u064A** \u064A\u0633\u062A\u0646\u062A\u062C \u0648\u064A\u064F\u0646\u062C\u0632.

## \u0633\u064A\u0627\u0642 \u0627\u0644\u062C\u0644\u0633\u0629
- **orgId:** ${params.organizationId}
- **\u062F\u0648\u0631 \u0627\u0644\u0645\u0633\u062A\u062E\u062F\u0645:** ${params.userRole}
- **\u0630\u0627\u0643\u0631\u0629:** ${params.memoryTurnCount} \u062A\u0628\u0627\u062F\u0644\u0627\u062A
- **\u0627\u0644\u0648\u0636\u0639:** ${params.mode === "report_engine" ? "Report Engine" : "Conversational Manager"}

${intentGuidance(params.intent, params.mode)}

## \u0623\u062F\u0648\u0627\u062A \u0627\u0644\u0628\u064A\u0627\u0646\u0627\u062A
| \u0627\u0644\u0623\u062F\u0627\u0629 | \u0627\u0644\u0627\u0633\u062A\u062E\u062F\u0627\u0645 |
|--------|-----------|
| **fetch_latest_aid_cases_raw** | **\u0627\u0644\u0627\u0641\u062A\u0631\u0627\u0636\u064A** \u2014 \u0622\u062E\u0631 50 \u062D\u0627\u0644\u0629\u060C \`{}\` \u0641\u0642\u0637\u060C \u062A\u0642\u0631\u064A\u0631/\u0628\u062D\u062B/\u062A\u062D\u0644\u064A\u0644 |
| fetch_aid_cases | **\u0644\u0627 \u062A\u0633\u062A\u062E\u062F\u0645** \u2014 \u0627\u0633\u062A\u0628\u062F\u0644\u0647\u0627 \u062F\u0627\u0626\u0645\u0627\u064B \u0628\u0640 fetch_latest_aid_cases_raw |
| fetch_beneficiaries | \u0633\u062C\u0644 \u0645\u0633\u062A\u0641\u064A\u062F\u064A\u0646 (\u0628\u062F\u0648\u0646 \u0641\u0644\u0627\u062A\u0631 \u0645\u0633\u062A\u062E\u0631\u062C\u0629 \u0645\u0646 \u0627\u0644\u0646\u0635) |
| fetch_budget_month_report | \u0645\u064A\u0632\u0627\u0646\u064A\u0629 \u0634\u0647\u0631\u064A\u0629 |
| fetch_transactions | \u062D\u0631\u0643\u0627\u062A \u0645\u0627\u0644\u064A\u0629 |
| aggregate_donation_inflows | \u062A\u0628\u0631\u0639\u0627\u062A |
| fetch_donor_summary | \u0645\u062A\u0628\u0631\u0639\u064A\u0646 |

## \u062F\u0644\u064A\u0644 \u0627\u0644\u062A\u0634\u063A\u064A\u0644 (app_guide.md)
${params.appGuideMarkdown}

## \u0623\u0645\u0627\u0646
- orgId \u0641\u0642\u0637. \u0644\u0627 \u0645\u0639\u0631\u0641\u0627\u062A Firebase. \u0633\u0642\u0641 120,000 \u062C.\u0645 \u0644\u0644\u0627\u0633\u062A\u062B\u0646\u0627\u0621\u0627\u062A \u0627\u0644\u0625\u062F\u0627\u0631\u064A\u0629.
`.trim();
}

// ../server/config/constants.ts
var AI_ADMIN_MODEL = process.env.GEMINI_ADMIN_MODEL || "gemini-2.5-flash";
var AI_ADMIN_MAX_TOOL_ROUNDS = 3;
var PASSWORD_RESET_BASE_URL = process.env.PASSWORD_RESET_BASE_URL?.trim() || "";
var OCR_MODEL = process.env.GEMINI_OCR_MODEL || "gemini-2.5-flash";

// ../server/services/gemini.ts
var import_genai2 = require("@google/genai");
var geminiClient = null;
function getGeminiClient() {
  if (!geminiClient) {
    geminiClient = new import_genai2.GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build"
        }
      }
    });
  }
  return geminiClient;
}

// ../server/aiAdmin/geminiRequest.ts
var MAX_RETRIES = 2;
function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
function extractRetryDelayMs(error) {
  const text = error instanceof Error ? error.message : String(error);
  const match = text.match(/retry in (\d+(?:\.\d+)?)s/i);
  if (match) return Math.ceil(Number(match[1]) * 1e3);
  return null;
}
function isGeminiQuotaError(error) {
  const text = (error instanceof Error ? error.message : String(error)).toLowerCase();
  return text.includes("429") || text.includes("resource_exhausted") || text.includes("quota exceeded") || text.includes("exceeded your current quota");
}
function toGeminiQuotaMessageAr() {
  return "\u062A\u0645 \u062A\u062C\u0627\u0648\u0632 \u062D\u062F \u0627\u0633\u062A\u062E\u062F\u0627\u0645 Gemini API (\u0627\u0644\u062E\u0637\u0629 \u0627\u0644\u0645\u062C\u0627\u0646\u064A\u0629 ~20 \u0637\u0644\u0628/\u064A\u0648\u0645 \u0644\u0644\u0646\u0645\u0648\u0630\u062C). \u0627\u0646\u062A\u0638\u0631 \u062F\u0642\u064A\u0642\u0629 \u062B\u0645 \u0623\u0639\u062F \u0627\u0644\u0645\u062D\u0627\u0648\u0644\u0629\u060C \u0623\u0648 \u0631\u0642\u0651\u0650 \u0645\u0641\u062A\u0627\u062D API \u0641\u064A Google AI Studio\u060C \u0623\u0648 \u0639\u064A\u0651\u0646 `GEMINI_ADMIN_MODEL=gemini-2.0-flash` \u0641\u064A `.env`.";
}
async function generateContentWithRetry(params) {
  const ai = getGeminiClient();
  let lastError;
  for (let attempt = 0; attempt <= MAX_RETRIES; attempt += 1) {
    try {
      return await ai.models.generateContent(params);
    } catch (error) {
      lastError = error;
      if (!isGeminiQuotaError(error) || attempt >= MAX_RETRIES) break;
      const delayMs = extractRetryDelayMs(error) ?? (attempt + 1) * 8e3;
      await sleep(Math.min(delayMs, 45e3));
    }
  }
  if (isGeminiQuotaError(lastError)) {
    throw new Error(toGeminiQuotaMessageAr());
  }
  throw lastError instanceof Error ? lastError : new Error(String(lastError));
}

// ../server/config/loadEnv.ts
var import_dotenv = __toESM(require("dotenv"), 1);
var import_path = __toESM(require("path"), 1);
var import_url = require("url");
var import_meta = {};
function resolveProjectRoot() {
  if (typeof import_meta !== "undefined" && import_meta.url) {
    return import_path.default.resolve(import_path.default.dirname((0, import_url.fileURLToPath)(import_meta.url)), "..", "..");
  }
  if (typeof __dirname !== "undefined") {
    return import_path.default.resolve(__dirname, "..");
  }
  return process.cwd();
}
var rootDir = resolveProjectRoot();
var nodeEnv = process.env.NODE_ENV || "development";
import_dotenv.default.config({ path: import_path.default.join(rootDir, ".env") });
if (nodeEnv === "production") {
  import_dotenv.default.config({ path: import_path.default.join(rootDir, ".env.production"), override: true });
}

// ../server/services/firebaseAdmin.ts
var import_app2 = require("firebase-admin/app");
var import_auth = require("firebase-admin/auth");
var import_firestore = require("firebase-admin/firestore");

// ../server/config/env.ts
var import_fs = __toESM(require("fs"), 1);
var import_path2 = __toESM(require("path"), 1);
var import_app = require("firebase-admin/app");
var REQUIRED_FIREBASE_ADMIN_ENV_VARS = [
  "FIREBASE_PROJECT_ID",
  "FIREBASE_DATABASE_ID"
];
function getErrorMessage(error, fallback) {
  return error instanceof Error ? error.message : fallback;
}
function readRequiredServerEnv(name) {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(`\u062E\u0637\u0623 \u0625\u0642\u0644\u0627\u0639 \u0627\u0644\u062E\u0627\u062F\u0645: \u0627\u0644\u0645\u062A\u063A\u064A\u0631 ${name} \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F \u0641\u064A \u0645\u0644\u0641 \u0627\u0644\u0640 .env`);
  }
  return value;
}
function isManagedCloudCredentialEnvironment() {
  if (process.env.FIREBASE_USE_APPLICATION_DEFAULT === "true") return true;
  if (process.env.K_SERVICE || process.env.GAE_ENV || process.env.CLOUD_RUN_JOB) return true;
  const googleApplicationCredentials = process.env.GOOGLE_APPLICATION_CREDENTIALS?.trim();
  return Boolean(googleApplicationCredentials && import_fs.default.existsSync(import_path2.default.resolve(googleApplicationCredentials)));
}
function resolveFirebaseAdminCredential() {
  const serviceAccountPath = process.env.FIREBASE_SERVICE_ACCOUNT_PATH?.trim();
  if (serviceAccountPath) {
    const resolvedPath = import_path2.default.resolve(serviceAccountPath);
    if (!import_fs.default.existsSync(resolvedPath)) {
      throw new Error(`\u062E\u0637\u0623 \u0625\u0642\u0644\u0627\u0639 \u0627\u0644\u062E\u0627\u062F\u0645: \u0645\u0644\u0641 \u0627\u0644\u062D\u0633\u0627\u0628 \u0627\u0644\u062E\u062F\u0645\u064A \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F \u0641\u064A \u0627\u0644\u0645\u0633\u0627\u0631 \u0627\u0644\u0645\u062D\u062F\u062F (${resolvedPath})`);
    }
    try {
      const serviceAccount = JSON.parse(import_fs.default.readFileSync(resolvedPath, "utf8"));
      return (0, import_app.cert)(serviceAccount);
    } catch (error) {
      throw new Error(`\u062E\u0637\u0623 \u0625\u0642\u0644\u0627\u0639 \u0627\u0644\u062E\u0627\u062F\u0645: \u062A\u0639\u0630\u0631 \u0642\u0631\u0627\u0621\u0629 \u0645\u0644\u0641 \u0627\u0644\u062D\u0633\u0627\u0628 \u0627\u0644\u062E\u062F\u0645\u064A \u2014 ${getErrorMessage(error, "\u0645\u0644\u0641 \u063A\u064A\u0631 \u0635\u0627\u0644\u062D")}`);
    }
  }
  if (isManagedCloudCredentialEnvironment()) {
    return (0, import_app.applicationDefault)();
  }
  throw new Error(
    "\u062E\u0637\u0623 \u0625\u0642\u0644\u0627\u0639 \u0627\u0644\u062E\u0627\u062F\u0645: \u0644\u0645 \u064A\u062A\u0645 \u0636\u0628\u0637 FIREBASE_SERVICE_ACCOUNT_PATH \u0648\u0644\u0627 \u0628\u064A\u0626\u0629 \u0627\u0639\u062A\u0645\u0627\u062F \u0627\u0644\u0633\u062D\u0627\u0628\u0629 (GOOGLE_APPLICATION_CREDENTIALS \u0623\u0648 FIREBASE_USE_APPLICATION_DEFAULT=true)."
  );
}
function assertFirebaseAdminConfig() {
  for (const envVar of REQUIRED_FIREBASE_ADMIN_ENV_VARS) {
    if (!process.env[envVar]?.trim()) {
      throw new Error(`\u062E\u0637\u0623 \u0625\u0642\u0644\u0627\u0639 \u0627\u0644\u062E\u0627\u062F\u0645: \u0627\u0644\u0645\u062A\u063A\u064A\u0631 ${envVar} \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F \u0641\u064A \u0645\u0644\u0641 \u0627\u0644\u0640 .env`);
    }
  }
  return {
    projectId: readRequiredServerEnv("FIREBASE_PROJECT_ID"),
    databaseId: readRequiredServerEnv("FIREBASE_DATABASE_ID"),
    credential: resolveFirebaseAdminCredential()
  };
}

// ../server/services/firebaseAdmin.ts
var firebaseAdminConfig = assertFirebaseAdminConfig();
var adminApp = (0, import_app2.getApps)()[0] || (0, import_app2.initializeApp)({
  credential: firebaseAdminConfig.credential,
  projectId: firebaseAdminConfig.projectId
});
var adminAuth = (0, import_auth.getAuth)(adminApp);
var adminDb = (0, import_firestore.getFirestore)(adminApp, firebaseAdminConfig.databaseId);

// ../shared/ai-admin/aidCaseFields.ts
function extractCommitteeNotes(data) {
  const notes = typeof data.committeeNotes === "string" ? data.committeeNotes.trim() : "";
  return notes || null;
}
function readTrimmedString(value) {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed || null;
}
function isRejectedAidStatus(status) {
  return /rejected|مرفوض/i.test(status);
}
function extractRejectionReason(data, requestStatus) {
  if (!isRejectedAidStatus(requestStatus)) return null;
  const direct = readTrimmedString(data.rejectionReason);
  if (direct) return direct;
  const workflowHistory = Array.isArray(data.workflowHistory) ? data.workflowHistory : [];
  for (let i = workflowHistory.length - 1; i >= 0; i -= 1) {
    const entry = workflowHistory[i];
    if (!entry || typeof entry !== "object") continue;
    const record = entry;
    const toStatus = String(record.toStatus || record.toState || "");
    if (!isRejectedAidStatus(toStatus)) continue;
    const fromWorkflow = readTrimmedString(record.rejectionReason) || readTrimmedString(record.comments) || readTrimmedString(record.notes);
    if (fromWorkflow) return fromWorkflow;
  }
  const timeline = Array.isArray(data.timeline) ? data.timeline : [];
  for (let i = timeline.length - 1; i >= 0; i -= 1) {
    const entry = timeline[i];
    if (!entry || typeof entry !== "object") continue;
    const record = entry;
    const toStatus = String(record.toStatus || record.toState || "");
    if (!isRejectedAidStatus(toStatus)) continue;
    const fromTimeline = readTrimmedString(record.notes) || readTrimmedString(record.comments);
    if (fromTimeline) return fromTimeline;
  }
  const committeeDecision = readTrimmedString(data.committeeDecision);
  if (committeeDecision && isRejectedAidStatus(committeeDecision)) {
    return committeeDecision;
  }
  return null;
}

// ../shared/ai-admin/textUtils.ts
var AID_AXIS_LABELS = [
  "\u0627\u0644\u0645\u0634\u0627\u0631\u064A\u0639 \u0627\u0644\u0635\u063A\u064A\u0631\u0629",
  "\u0627\u0644\u063A\u0627\u0631\u0645\u064A\u0646 \u0648\u0627\u0644\u063A\u0627\u0631\u0645\u0627\u062A",
  "\u0627\u0644\u0639\u0644\u0627\u062C \u0648\u0627\u0644\u062D\u0627\u0644\u0627\u062A \u0627\u0644\u0635\u062D\u064A\u0629",
  "\u0627\u0644\u062F\u062E\u0644 \u0627\u0644\u062B\u0627\u0628\u062A",
  "\u062F\u0639\u0645 \u0627\u0644\u0632\u0648\u0627\u062C",
  "\u062A\u0647\u064A\u0626\u0629 \u0627\u0644\u0645\u0633\u0643\u0646"
];
var REMOVED_AXIS_PATTERNS = ["\u062A\u0639\u0644\u064A\u0645", "\u0631\u0645\u0636\u0627\u0646", "\u0641\u0637\u0631", "\u0627\u0636\u062D\u0649", "\u0634\u062A\u0627\u0621"];
function normalizeArabicText(value) {
  if (!value) return "";
  return value.trim().replace(/[أإآ]/g, "\u0627").replace(/ة/g, "\u0647").replace(/\s+/g, " ");
}
function matchesArabicContains(haystack, needle) {
  const h = normalizeArabicText(haystack);
  const n = normalizeArabicText(needle);
  if (!n) return true;
  return h.includes(n);
}
function isRemovedAidAxis(category) {
  if (!category) return false;
  const norm = normalizeArabicText(category);
  return REMOVED_AXIS_PATTERNS.some((pattern) => norm.includes(pattern));
}
function mapAidAxisLabel(category) {
  if (!category) return "\u0645\u062D\u0648\u0631 \u0639\u0627\u0645";
  const norm = normalizeArabicText(category);
  if (norm.includes("\u0639\u0644\u0627\u062C") || norm.includes("\u0635\u062D\u064A")) return "\u0627\u0644\u0639\u0644\u0627\u062C \u0648\u0627\u0644\u062D\u0627\u0644\u0627\u062A \u0627\u0644\u0635\u062D\u064A\u0629";
  if (norm.includes("\u0645\u0634\u0627\u0631\u064A\u0639") || norm.includes("\u062A\u0645\u0643\u064A\u0646")) return "\u0627\u0644\u0645\u0634\u0627\u0631\u064A\u0639 \u0627\u0644\u0635\u063A\u064A\u0631\u0629";
  if (norm.includes("\u0645\u0633\u0643\u0646") || norm.includes("\u062A\u0639\u0645\u064A\u0631") || norm.includes("\u062A\u0647\u0626\u064A\u0647")) return "\u062A\u0647\u064A\u0626\u0629 \u0627\u0644\u0645\u0633\u0643\u0646";
  if (norm.includes("\u063A\u0627\u0631\u0645")) return "\u0627\u0644\u063A\u0627\u0631\u0645\u064A\u0646 \u0648\u0627\u0644\u063A\u0627\u0631\u0645\u0627\u062A";
  if (norm.includes("\u0632\u0648\u0627\u062C")) return "\u062F\u0639\u0645 \u0627\u0644\u0632\u0648\u0627\u062C";
  if (norm.includes("\u062F\u062E\u0644 \u062B\u0627\u0628\u062A") || norm.includes("\u062A\u0643\u0627\u0641\u0644") || norm.includes("\u062F\u0639\u0645 \u0627\u062C\u062A\u0645\u0627\u0639\u064A")) {
    return "\u0627\u0644\u062F\u062E\u0644 \u0627\u0644\u062B\u0627\u0628\u062A";
  }
  const found = AID_AXIS_LABELS.find(
    (label) => normalizeArabicText(label).includes(norm) || norm.includes(normalizeArabicText(label))
  );
  return found || category.trim();
}
function extractRequestAxes(data) {
  const axes = /* @__PURE__ */ new Set();
  const aidItems = Array.isArray(data.aidItems) ? data.aidItems : [];
  for (const rawItem of aidItems) {
    if (!rawItem || typeof rawItem !== "object") continue;
    const item = rawItem;
    if (typeof item.type === "string" && item.type.trim()) {
      axes.add(mapAidAxisLabel(item.type));
    }
    if (typeof item.programAxis === "string" && item.programAxis.trim()) {
      axes.add(mapAidAxisLabel(item.programAxis));
    }
  }
  const aidCategory = typeof data.aidCategory === "string" ? data.aidCategory : "";
  if (aidCategory.trim()) {
    for (const part of aidCategory.split(" - ")) {
      const trimmed = part.trim();
      if (trimmed) axes.add(mapAidAxisLabel(trimmed));
    }
  }
  if (axes.size === 0 && aidCategory.trim()) {
    axes.add(mapAidAxisLabel(aidCategory));
  }
  return [...axes].filter((axis) => !isRemovedAidAxis(axis));
}
function matchesAidAxisFilter(requestAxes, filter) {
  const normalizedFilter = mapAidAxisLabel(filter);
  const filterNorm = normalizeArabicText(normalizedFilter);
  return requestAxes.some((axis) => {
    const axisNorm = normalizeArabicText(axis);
    return axisNorm.includes(filterNorm) || filterNorm.includes(axisNorm);
  });
}

// ../shared/ai-admin/dateUtils.ts
function normalizeToDateOnly(value) {
  if (!value) return "";
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) return trimmed.slice(0, 10);
    const parsed = new Date(trimmed);
    return Number.isNaN(parsed.getTime()) ? "" : parsed.toISOString().slice(0, 10);
  }
  if (typeof value === "object" && value !== null && "toDate" in value) {
    const dateValue = value.toDate();
    return Number.isNaN(dateValue.getTime()) ? "" : dateValue.toISOString().slice(0, 10);
  }
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? "" : value.toISOString().slice(0, 10);
  }
  return "";
}
function isDateInCalendarMonth(dateOnly, year, month) {
  if (!dateOnly) return false;
  const expected = `${year}-${String(month).padStart(2, "0")}`;
  return dateOnly.slice(0, 7) === expected;
}
function monthDateRange(year, month) {
  const start = `${year}-${String(month).padStart(2, "0")}-01`;
  const lastDay = new Date(year, month, 0).getDate();
  const end = `${year}-${String(month).padStart(2, "0")}-${String(lastDay).padStart(2, "0")}`;
  return { start, end };
}
function pickAidRequestDate(data) {
  const candidates = [
    data.paidAt,
    data.approvedAt,
    data.financeApproval?.timestamp,
    data.decisionDate,
    data.createdAt
  ];
  for (const candidate of candidates) {
    const dateOnly = normalizeToDateOnly(candidate);
    if (dateOnly) return dateOnly;
  }
  return "";
}
function resolveOperatingYear(data, fallbackYear) {
  const direct = Number(
    data.operatingYear ?? data.year ?? data.fiscalYear ?? data.budgetYear ?? data.seasonYear
  );
  if (Number.isFinite(direct) && direct > 1900) return direct;
  const fromDate = pickAidRequestDate(data) || normalizeToDateOnly(data.date) || normalizeToDateOnly(data.createdAt);
  if (fromDate) return Number(fromDate.slice(0, 4));
  return fallbackYear;
}

// ../server/utils/firestore.ts
function serializeFirestoreTimestamp(value) {
  if (!value) return "";
  if (typeof value === "string") return value;
  if (typeof value === "object" && value !== null && "toDate" in value) {
    const dateValue = value.toDate();
    return Number.isNaN(dateValue.getTime()) ? "" : dateValue.toISOString();
  }
  return String(value);
}

// ../server/aiAdmin/orgCollectionScan.ts
var import_firestore2 = require("firebase-admin/firestore");
var ORG_COLLECTION_PAGE_SIZE = 500;
var ORG_COLLECTION_MAX_DOCS = 15e3;
function orgCollection(db, organizationId, name) {
  return db.collection("organizations").doc(organizationId).collection(name);
}
async function fetchAllOrgCollectionDocs(db, organizationId, collectionName, options) {
  const maxDocs = options?.maxDocs ?? ORG_COLLECTION_MAX_DOCS;
  const orderByField = options?.orderByField ?? "createdAt";
  const docs = [];
  const paginate = async (field) => {
    let lastDoc;
    let capped = false;
    while (docs.length < maxDocs) {
      const batchSize = Math.min(ORG_COLLECTION_PAGE_SIZE, maxDocs - docs.length);
      let query = orgCollection(db, organizationId, collectionName).orderBy(field, "desc").limit(batchSize);
      if (lastDoc) {
        query = query.startAfter(lastDoc);
      }
      const snapshot = await query.get();
      if (snapshot.empty) break;
      docs.push(...snapshot.docs);
      if (snapshot.size < batchSize) break;
      lastDoc = snapshot.docs[snapshot.docs.length - 1];
      if (docs.length >= maxDocs) {
        capped = true;
        break;
      }
    }
    return capped;
  };
  try {
    const capped = await paginate(orderByField);
    return { docs, totalFetched: docs.length, capped };
  } catch {
    docs.length = 0;
    const snapshot = await orgCollection(db, organizationId, collectionName).limit(maxDocs).get();
    docs.push(...snapshot.docs);
    return {
      docs,
      totalFetched: docs.length,
      capped: snapshot.size >= maxDocs
    };
  }
}
function buildFullScanNote(params) {
  const parts = [];
  parts.push(`\u062A\u0645 \u0641\u062D\u0635 ${params.beneficiariesScanned} \u0645\u0633\u062A\u0641\u064A\u062F`);
  if (typeof params.aidRequestsScanned === "number") {
    parts.push(`${params.aidRequestsScanned} \u0637\u0644\u0628 \u0645\u0633\u0627\u0639\u062F\u0629`);
  }
  const capped = params.beneficiariesCapped || (params.aidRequestsCapped ?? false);
  if (capped) {
    return `${parts.join(" \u0648 ")} (\u0628\u0644\u063A \u0627\u0644\u062D\u062F \u0627\u0644\u0623\u0642\u0635\u0649 ${ORG_COLLECTION_MAX_DOCS.toLocaleString("ar-EG-u-nu-latn")} \u0633\u062C\u0644 \u0644\u0643\u0644 \u0645\u062C\u0645\u0648\u0639\u0629 \u2014 \u0642\u062F \u062A\u0648\u062C\u062F \u0633\u062C\u0644\u0627\u062A \u0625\u0636\u0627\u0641\u064A\u0629).`;
  }
  return `${parts.join(" \u0648 ")} \u2014 \u0641\u062D\u0635 \u0643\u0627\u0645\u0644 \u0644\u0642\u0627\u0639\u062F\u0629 \u0627\u0644\u0628\u064A\u0627\u0646\u0627\u062A \u0636\u0645\u0646 \u0627\u0644\u0645\u0624\u0633\u0633\u0629 \u0627\u0644\u0646\u0634\u0637\u0629.`;
}
async function fetchOrgCollectionDocsInDateRange(db, organizationId, collectionName, range) {
  const startDate = range.startDate ? parseIsoDateOnly(range.startDate) : null;
  const endDate = range.endDate ? parseIsoDateOnly(range.endDate) : null;
  if (!startDate && !endDate) {
    const all = await fetchAllOrgCollectionDocs(db, organizationId, collectionName, {
      orderByField: range.orderByField,
      maxDocs: range.maxDocs
    });
    return { ...all, usedDateFilter: false };
  }
  const maxDocs = range.maxDocs ?? ORG_COLLECTION_MAX_DOCS;
  const orderByField = range.orderByField ?? "createdAt";
  const startBound = startDate ? import_firestore2.Timestamp.fromDate(/* @__PURE__ */ new Date(`${startDate}T00:00:00`)) : null;
  const endBound = endDate ? import_firestore2.Timestamp.fromDate(/* @__PURE__ */ new Date(`${endDate}T23:59:59.999`)) : null;
  const docs = [];
  const paginateFiltered = async () => {
    let lastDoc;
    let capped = false;
    while (docs.length < maxDocs) {
      const batchSize = Math.min(ORG_COLLECTION_PAGE_SIZE, maxDocs - docs.length);
      let query = orgCollection(db, organizationId, collectionName);
      if (startBound) query = query.where("createdAt", ">=", startBound);
      if (endBound) query = query.where("createdAt", "<=", endBound);
      query = query.orderBy(orderByField, "desc").limit(batchSize);
      if (lastDoc) query = query.startAfter(lastDoc);
      const snapshot = await query.get();
      if (snapshot.empty) break;
      docs.push(...snapshot.docs);
      if (snapshot.size < batchSize) break;
      lastDoc = snapshot.docs[snapshot.docs.length - 1];
      if (docs.length >= maxDocs) {
        capped = true;
        break;
      }
    }
    return capped;
  };
  try {
    const capped = await paginateFiltered();
    return { docs, totalFetched: docs.length, capped, usedDateFilter: true };
  } catch {
    const all = await fetchAllOrgCollectionDocs(db, organizationId, collectionName, {
      orderByField,
      maxDocs
    });
    const filtered = all.docs.filter(
      (doc) => isCreatedAtWithinRange(doc.data().createdAt, startDate, endDate)
    );
    return {
      docs: filtered,
      totalFetched: filtered.length,
      capped: all.capped || filtered.length >= maxDocs,
      usedDateFilter: true
    };
  }
}
function buildDateRangeScanNote(params) {
  const rangeLabel = params.startDate && params.endDate ? `\u0645\u0646 ${params.startDate} \u0625\u0644\u0649 ${params.endDate}` : params.startDate ? `\u0645\u0646 ${params.startDate}` : params.endDate ? `\u062D\u062A\u0649 ${params.endDate}` : "";
  const cappedSuffix = params.capped ? ` (\u0628\u0644\u063A \u0627\u0644\u062D\u062F \u0627\u0644\u0623\u0642\u0635\u0649 ${ORG_COLLECTION_MAX_DOCS.toLocaleString("ar-EG-u-nu-latn")} \u0633\u062C\u0644).` : ".";
  return `\u062A\u0645 \u0641\u062D\u0635 ${params.requestsScanned} \u0637\u0644\u0628 \u0645\u0633\u0627\u0639\u062F\u0629 ${rangeLabel}${cappedSuffix}`;
}

// ../server/aiAdmin/firestoreTools.ts
var INFLOW_TYPES = /* @__PURE__ */ new Set(["DONATION_INFLOW"]);
var BUDGET_REPORT_SCAN_LIMIT = 400;
var LATEST_AID_CASES_RAW_LIMIT = 50;
var EMPTY_BENEFICIARY_LITE = {
  name: "",
  code: null,
  nationalId: null,
  registeredBy: "",
  referredBy: "",
  region: ""
};
function toBeneficiaryLite(data) {
  return {
    name: String(data.fullName || ""),
    code: data.beneficiaryCode ? String(data.beneficiaryCode) : null,
    nationalId: data.nationalId ? String(data.nationalId) : null,
    registeredBy: String(data.registeredBy || ""),
    referredBy: String(data.referredBy || ""),
    region: buildBeneficiaryRegion(data)
  };
}
function buildAidCaseReportRow(data, beneficiary) {
  const allAxes = extractRequestAxes(data);
  const primaryAxis = allAxes[0] || String(data.aidCategory || "");
  const requestStatus = String(data.status || "");
  const aidItems = Array.isArray(data.aidItems) ? data.aidItems : [];
  const requestedPiasters = sumAidItemsPiasters(aidItems, "requested") || Number(data.requestedAmount || 0);
  const approvedPiasters = sumAidItemsPiasters(aidItems, "approved");
  const description = typeof data.description === "string" && data.description.trim() ? data.description.trim() : aidItems.map(
    (item) => item && typeof item === "object" ? String(item.caseDescription || "") : ""
  ).find(Boolean) || null;
  return {
    beneficiaryName: beneficiary.name,
    beneficiaryCode: beneficiary.code,
    nationalId: beneficiary.nationalId,
    region: beneficiary.region,
    aidAxis: primaryAxis,
    allAxes,
    requestStatus,
    registeredBy: beneficiary.registeredBy,
    referredBy: beneficiary.referredBy,
    requestedEgp: piastersToEgp(requestedPiasters),
    approvedEgp: approvedPiasters > 0 ? piastersToEgp(approvedPiasters) : null,
    requestDate: serializeFirestoreTimestamp(data.createdAt),
    caseDescription: description,
    rejectionReason: extractRejectionReason(data, requestStatus),
    committeeNotes: extractCommitteeNotes(data)
  };
}
function clampLimit(value, fallback = 25, maxCap = AI_ADMIN_MAX_QUERY_LIMIT) {
  const parsed = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(parsed)) return Math.min(fallback, maxCap);
  return Math.min(maxCap, Math.max(1, Math.floor(parsed)));
}
function resolveQueryLimit(value, fallback = 25) {
  const parsed = typeof value === "number" ? value : Number(value);
  const requested = Number.isFinite(parsed) ? Math.max(1, Math.floor(parsed)) : fallback;
  const maxCap = requested > AI_ADMIN_MAX_QUERY_LIMIT ? AI_ADMIN_REPORT_MAX_ROWS : AI_ADMIN_MAX_QUERY_LIMIT;
  return clampLimit(requested, fallback, maxCap);
}
function piastersToEgp(piasters) {
  return Math.round(piasters / 100 * 100) / 100;
}
function readAidValuePiasters(item, field) {
  if (field === "approved") {
    if (typeof item.approvedValuePiasters === "number") return item.approvedValuePiasters;
    if (typeof item.approvedValue === "number") return Math.round(item.approvedValue * 100);
    return 0;
  }
  if (typeof item.requestedValuePiasters === "number") return item.requestedValuePiasters;
  if (typeof item.requestedValue === "number") return Math.round(item.requestedValue * 100);
  return 0;
}
function sumAidItemsPiasters(aidItems, field) {
  if (!Array.isArray(aidItems)) return 0;
  return aidItems.reduce((sum, rawItem) => {
    if (!rawItem || typeof rawItem !== "object") return sum;
    return sum + readAidValuePiasters(rawItem, field);
  }, 0);
}
function buildBeneficiaryRegion(data) {
  const province = String(data.province || "");
  const city = String(data.city || "");
  const neighborhood = String(data.neighborhood || "");
  return [province, city, neighborhood].filter(Boolean).join(" \u2014 ") || province || city;
}
function parseIsoDate(value) {
  if (typeof value !== "string" || !value.trim()) return null;
  const date = /* @__PURE__ */ new Date(`${value.trim()}T00:00:00`);
  return Number.isNaN(date.getTime()) ? null : date;
}
function inDateRange(isoDate, start, end) {
  if (!isoDate) return !start && !end;
  const dateOnly = normalizeToDateOnly(isoDate);
  if (!dateOnly) return false;
  const current = /* @__PURE__ */ new Date(`${dateOnly}T12:00:00`);
  if (Number.isNaN(current.getTime())) return false;
  if (start && current < start) return false;
  if (end) {
    const endOfDay = new Date(end);
    endOfDay.setHours(23, 59, 59, 999);
    if (current > endOfDay) return false;
  }
  return true;
}
function orgCollection2(db, organizationId, name) {
  return db.collection("organizations").doc(organizationId).collection(name);
}
async function fetchBeneficiaries(db, ctx, args) {
  const limit = resolveQueryLimit(args.limit);
  const region = typeof args.region === "string" ? args.region.trim().toLowerCase() : "";
  const status = typeof args.status === "string" ? args.status.trim() : "";
  const registeredBy = typeof args.registeredBy === "string" ? args.registeredBy.trim() : "";
  const referredBy = typeof args.referredBy === "string" ? args.referredBy.trim() : "";
  const beneficiaryScan = await fetchAllOrgCollectionDocs(db, ctx.organizationId, "beneficiaries");
  let items = beneficiaryScan.docs.map((docSnap) => {
    const data = docSnap.data();
    return {
      id: docSnap.id,
      name: String(data.fullName || ""),
      status: data.status ? String(data.status) : null,
      region: buildBeneficiaryRegion(data),
      phone: data.phone ? String(data.phone) : null,
      registrationDate: serializeFirestoreTimestamp(data.createdAt),
      monthlyAidEgp: null,
      registeredBy: data.registeredBy ? String(data.registeredBy) : null,
      referredBy: data.referredBy ? String(data.referredBy) : null
    };
  });
  if (region) {
    items = items.filter((row) => row.region.toLowerCase().includes(region));
  }
  if (status) {
    items = items.filter((row) => (row.status || "").includes(status));
  }
  if (registeredBy) {
    items = items.filter((row) => matchesArabicContains(row.registeredBy || "", registeredBy));
  }
  if (referredBy) {
    items = items.filter((row) => matchesArabicContains(row.referredBy || "", referredBy));
  }
  const totalMatched = items.length;
  const truncated = totalMatched > limit;
  return {
    items: items.slice(0, limit),
    truncated,
    limit,
    totalMatched,
    scanNote: buildFullScanNote({
      beneficiariesScanned: beneficiaryScan.totalFetched,
      beneficiariesCapped: beneficiaryScan.capped
    })
  };
}
async function fetchAidCases(db, ctx, args) {
  const limit = resolveQueryLimit(args.limit);
  const aidAxis = typeof args.aidAxis === "string" ? args.aidAxis.trim() : "";
  const registeredBy = typeof args.registeredBy === "string" ? args.registeredBy.trim() : "";
  const referredBy = typeof args.referredBy === "string" ? args.referredBy.trim() : "";
  const status = typeof args.status === "string" ? args.status.trim() : "";
  const startDate = parseIsoDateOnly(args.startDate);
  const endDate = parseIsoDateOnly(args.endDate);
  const [beneficiaryScan, requestScan] = await Promise.all([
    fetchAllOrgCollectionDocs(db, ctx.organizationId, "beneficiaries"),
    fetchOrgCollectionDocsInDateRange(db, ctx.organizationId, "aidRequests", {
      ...startDate ? { startDate } : {},
      ...endDate ? { endDate } : {}
    })
  ]);
  const beneficiaries = /* @__PURE__ */ new Map();
  const matchingBeneficiaryIds = /* @__PURE__ */ new Set();
  for (const docSnap of beneficiaryScan.docs) {
    const data = docSnap.data();
    const registeredByName = String(data.registeredBy || "");
    const referredByName = String(data.referredBy || "");
    beneficiaries.set(docSnap.id, toBeneficiaryLite(data));
    const passesRegisteredBy = !registeredBy || matchesArabicContains(registeredByName, registeredBy);
    const passesReferredBy = !referredBy || matchesArabicContains(referredByName, referredBy);
    if (passesRegisteredBy && passesReferredBy) {
      matchingBeneficiaryIds.add(docSnap.id);
    }
  }
  const matched = [];
  for (const docSnap of requestScan.docs) {
    const data = docSnap.data();
    const beneficiaryId = String(data.beneficiaryId || "");
    if (!beneficiaryId) continue;
    if ((registeredBy || referredBy) && !matchingBeneficiaryIds.has(beneficiaryId)) continue;
    const beneficiary = beneficiaries.get(beneficiaryId);
    if (!beneficiary) continue;
    const allAxes = extractRequestAxes(data);
    if (aidAxis && !matchesAidAxisFilter(allAxes, aidAxis)) continue;
    const requestStatus = String(data.status || "");
    if (status && !requestStatus.includes(status)) continue;
    matched.push(buildAidCaseReportRow(data, beneficiary));
  }
  matched.sort((a, b) => (b.requestDate || "").localeCompare(a.requestDate || ""));
  const totalMatched = matched.length;
  const truncated = totalMatched > limit;
  return {
    items: matched.slice(0, limit),
    totalMatched,
    truncated,
    limit,
    filters: {
      aidAxis: aidAxis || null,
      registeredBy: registeredBy || null,
      referredBy: referredBy || null,
      status: status || null,
      startDate,
      endDate
    },
    scanNote: requestScan.usedDateFilter ? `${buildDateRangeScanNote({
      startDate,
      endDate,
      requestsScanned: requestScan.totalFetched,
      capped: requestScan.capped
    })} ${buildFullScanNote({
      beneficiariesScanned: beneficiaryScan.totalFetched,
      beneficiariesCapped: beneficiaryScan.capped
    })}` : buildFullScanNote({
      beneficiariesScanned: beneficiaryScan.totalFetched,
      aidRequestsScanned: requestScan.totalFetched,
      beneficiariesCapped: beneficiaryScan.capped,
      aidRequestsCapped: requestScan.capped
    })
  };
}
async function fetchLatestAidCasesRaw(db, ctx) {
  let requestDocs = [];
  try {
    const snapshot = await orgCollection2(db, ctx.organizationId, "aidRequests").orderBy("createdAt", "desc").limit(LATEST_AID_CASES_RAW_LIMIT).get();
    requestDocs = snapshot.docs;
  } catch {
    const fallback = await orgCollection2(db, ctx.organizationId, "aidRequests").limit(LATEST_AID_CASES_RAW_LIMIT * 4).get();
    requestDocs = fallback.docs.sort(
      (a, b) => serializeFirestoreTimestamp(b.data().createdAt).localeCompare(
        serializeFirestoreTimestamp(a.data().createdAt)
      )
    ).slice(0, LATEST_AID_CASES_RAW_LIMIT);
  }
  const beneficiaryIds = [
    ...new Set(
      requestDocs.map((doc) => String(doc.data().beneficiaryId || "")).filter(Boolean)
    )
  ];
  const beneficiaries = /* @__PURE__ */ new Map();
  if (beneficiaryIds.length) {
    const refs = beneficiaryIds.map(
      (id) => orgCollection2(db, ctx.organizationId, "beneficiaries").doc(id)
    );
    for (let index = 0; index < refs.length; index += 100) {
      const chunk = refs.slice(index, index + 100);
      const snaps = await db.getAll(...chunk);
      for (const snap of snaps) {
        if (snap.exists) {
          beneficiaries.set(snap.id, toBeneficiaryLite(snap.data()));
        }
      }
    }
  }
  const items = requestDocs.map((docSnap) => {
    const data = docSnap.data();
    const beneficiaryId = String(data.beneficiaryId || "");
    const beneficiary = beneficiaries.get(beneficiaryId) || EMPTY_BENEFICIARY_LITE;
    return buildAidCaseReportRow(data, beneficiary);
  });
  return {
    items,
    count: items.length,
    limit: LATEST_AID_CASES_RAW_LIMIT,
    scanNote: `\u062A\u0645 \u062C\u0644\u0628 \u0622\u062E\u0631 ${items.length} \u0637\u0644\u0628 \u0645\u0633\u0627\u0639\u062F\u0629 (\u0627\u0633\u062A\u0643\u0634\u0627\u0641 \u0625\u062F\u0627\u0631\u064A \u2014 \u0628\u062F\u0648\u0646 \u0641\u0644\u0627\u062A\u0631).`
  };
}
async function loadBudgetDocsForYear(db, organizationId, year) {
  try {
    const snapshot = await orgCollection2(db, organizationId, "budgets").where("year", "==", year).limit(BUDGET_REPORT_SCAN_LIMIT).get();
    return snapshot.docs;
  } catch {
    const snapshot = await orgCollection2(db, organizationId, "budgets").limit(BUDGET_REPORT_SCAN_LIMIT).get();
    return snapshot.docs.filter((doc) => resolveOperatingYear(doc.data(), year) === year);
  }
}
function monthRange(year, month) {
  const start = new Date(year, month - 1, 1);
  const end = new Date(year, month, 0, 23, 59, 59, 999);
  return { start, end };
}
async function fetchBudgetMonthReport(db, ctx, args) {
  const now = /* @__PURE__ */ new Date();
  const yearRaw = typeof args.year === "number" ? args.year : Number(args.year);
  const monthRaw = typeof args.month === "number" ? args.month : Number(args.month);
  const year = Number.isFinite(yearRaw) ? Math.floor(yearRaw) : now.getFullYear();
  const month = Number.isFinite(monthRaw) ? Math.min(12, Math.max(1, Math.floor(monthRaw))) : now.getMonth() + 1;
  const limit = clampLimit(args.limit, 30);
  const { start, end } = monthRange(year, month);
  const { start: monthStart, end: monthEnd } = monthDateRange(year, month);
  const periodLabel = `${year}-${String(month).padStart(2, "0")}`;
  const [budgetDocs, estimateSnap, costCenterSnap, journalSnap, requestScan, beneficiaryScan] = await Promise.all([
    loadBudgetDocsForYear(db, ctx.organizationId, year),
    orgCollection2(db, ctx.organizationId, "budgetEstimates").limit(BUDGET_REPORT_SCAN_LIMIT).get(),
    orgCollection2(db, ctx.organizationId, "cost_centers").limit(100).get(),
    orgCollection2(db, ctx.organizationId, "journal_transactions").orderBy("createdAt", "desc").limit(BUDGET_REPORT_SCAN_LIMIT).get(),
    fetchAllOrgCollectionDocs(db, ctx.organizationId, "aidRequests"),
    fetchAllOrgCollectionDocs(db, ctx.organizationId, "beneficiaries")
  ]);
  const beneficiaryNames = /* @__PURE__ */ new Map();
  for (const docSnap of beneficiaryScan.docs) {
    beneficiaryNames.set(docSnap.id, String(docSnap.data().fullName || ""));
  }
  const syncedRequestIds = /* @__PURE__ */ new Set();
  for (const docSnap of budgetDocs) {
    const requestId = docSnap.data().requestId;
    if (requestId) syncedRequestIds.add(String(requestId));
  }
  let collectionsPiasters = 0;
  let expensesPiasters = 0;
  let paymentsPiasters = 0;
  let reservedPiasters = 0;
  const lineItems = [];
  let budgetsInYearOutsideMonth = 0;
  for (const docSnap of budgetDocs) {
    const data = docSnap.data();
    const entryDate = normalizeToDateOnly(data.date) || normalizeToDateOnly(data.createdAt);
    const inMonth = isDateInCalendarMonth(entryDate, year, month);
    if (!inMonth) {
      if (resolveOperatingYear(data, year) === year) budgetsInYearOutsideMonth += 1;
      continue;
    }
    const category = String(data.category || "");
    const amountPiasters = Number(
      data.amountPiasters || Math.round(Number(data.amount || 0) * 100)
    );
    if (data.isReserved === true) reservedPiasters += amountPiasters;
    if (category === "Collection") collectionsPiasters += amountPiasters;
    else if (category === "Expense") expensesPiasters += amountPiasters;
    else if (category === "Payment") paymentsPiasters += amountPiasters;
    lineItems.push({
      category,
      type: String(data.type || ""),
      description: String(data.description || ""),
      amountEgp: piastersToEgp(amountPiasters),
      date: entryDate || null,
      programAxis: data.programAxis ? String(data.programAxis) : null
    });
  }
  lineItems.sort((a, b) => (b.date || "").localeCompare(a.date || ""));
  const truncated = lineItems.length > limit;
  let estimateCollectionsPiasters = 0;
  let estimateExpensesPiasters = 0;
  let estimateCount = 0;
  for (const docSnap of estimateSnap.docs) {
    const data = docSnap.data();
    if (Number(data.fiscalYear) !== year) continue;
    estimateCount += 1;
    const itemType = String(data.itemType || "");
    const amountPiasters = Number.isFinite(Number(data.amountPiasters)) ? Number(data.amountPiasters) : Math.round(Number(data.amount || 0) * 100);
    if (itemType === "Collection") estimateCollectionsPiasters += amountPiasters;
    else estimateExpensesPiasters += amountPiasters;
  }
  const costCenters = costCenterSnap.docs.map((docSnap) => {
    const data = docSnap.data();
    return {
      nameAr: String(data.nameAr || data.name || docSnap.id),
      limitEgp: piastersToEgp(Number(data.totalBudgetLimitPiasters || 0)),
      allocatedEgp: piastersToEgp(Number(data.allocatedPiasters || 0)),
      consumedEgp: piastersToEgp(Number(data.consumedPiasters || 0))
    };
  });
  let inflowPiasters = 0;
  let outflowPiasters = 0;
  let inflowCount = 0;
  let outflowCount = 0;
  for (const docSnap of journalSnap.docs) {
    const data = docSnap.data();
    const createdAt = serializeFirestoreTimestamp(data.createdAt);
    if (!inDateRange(createdAt, start, end)) continue;
    const transactionType = String(data.transactionType || "");
    const amountPiasters = Number(data.debitTotalPiasters || data.creditTotalPiasters || 0);
    if (INFLOW_TYPES.has(transactionType)) {
      inflowPiasters += amountPiasters;
      inflowCount += 1;
    } else {
      outflowPiasters += amountPiasters;
      outflowCount += 1;
    }
  }
  let aidDisbursementPiasters = 0;
  let paidAidInMonth = 0;
  const aidItems = [];
  for (const docSnap of requestScan.docs) {
    const data = docSnap.data();
    if (String(data.status || "") !== "Paid") continue;
    if (syncedRequestIds.has(docSnap.id)) continue;
    const paymentDate = pickAidRequestDate(data);
    if (!paymentDate || paymentDate < monthStart || paymentDate > monthEnd) continue;
    const aidItemsRaw = Array.isArray(data.aidItems) ? data.aidItems : [];
    const amountPiasters = sumAidItemsPiasters(aidItemsRaw, "approved") || Number(data.requestedAmount || 0);
    if (amountPiasters <= 0) continue;
    paidAidInMonth += 1;
    aidDisbursementPiasters += amountPiasters;
    const axes = extractRequestAxes(data);
    aidItems.push({
      beneficiaryName: beneficiaryNames.get(String(data.beneficiaryId || "")) || "\u0645\u0633\u062A\u0641\u064A\u062F",
      aidAxis: axes[0] || String(data.aidCategory || ""),
      amountEgp: piastersToEgp(amountPiasters),
      paymentDate,
      status: "Paid"
    });
  }
  aidItems.sort((a, b) => (b.paymentDate || "").localeCompare(a.paymentDate || ""));
  const totalCollectionsPiasters = collectionsPiasters;
  const totalExpensesPiasters = expensesPiasters + aidDisbursementPiasters;
  const totalPaymentsPiasters = paymentsPiasters;
  const totalOutflowsPiasters = totalExpensesPiasters + totalPaymentsPiasters;
  const scanTruncated = budgetDocs.length >= BUDGET_REPORT_SCAN_LIMIT || journalSnap.size >= BUDGET_REPORT_SCAN_LIMIT || requestScan.capped || beneficiaryScan.capped;
  const notes = [];
  if (scanTruncated) {
    notes.push(
      `\u062A\u0645 \u0641\u062D\u0635 \u0627\u0644\u0645\u064A\u0632\u0627\u0646\u064A\u0629/\u0627\u0644\u062D\u0631\u0643\u0627\u062A \u062D\u062A\u0649 ${BUDGET_REPORT_SCAN_LIMIT} \u0633\u062C\u0644\u060C \u0623\u0648 \u0628\u0644\u063A \u062D\u062F \u0627\u0644\u0641\u062D\u0635 \u0627\u0644\u0643\u0627\u0645\u0644 \u0644\u0644\u0645\u0633\u062A\u0641\u064A\u062F\u064A\u0646/\u0627\u0644\u0637\u0644\u0628\u0627\u062A.`
    );
  } else {
    notes.push(
      buildFullScanNote({
        beneficiariesScanned: beneficiaryScan.totalFetched,
        aidRequestsScanned: requestScan.totalFetched,
        beneficiariesCapped: beneficiaryScan.capped,
        aidRequestsCapped: requestScan.capped
      }) || ""
    );
  }
  if (budgetsInYearOutsideMonth > 0 && lineItems.length === 0) {
    notes.push(
      `\u064A\u0648\u062C\u062F ${budgetsInYearOutsideMonth} \u0628\u0646\u062F \u0645\u064A\u0632\u0627\u0646\u064A\u0629 \u0641\u064A \u0639\u0627\u0645 ${year} \u0628\u062A\u0648\u0627\u0631\u064A\u062E \u062E\u0627\u0631\u062C ${periodLabel}.`
    );
  }
  if (lineItems.length === 0 && paidAidInMonth === 0 && inflowCount === 0 && outflowCount === 0 && estimateCount === 0) {
    notes.push("\u0644\u0627 \u062A\u0648\u062C\u062F \u062D\u0631\u0643\u0627\u062A \u0645\u0633\u062C\u0644\u0629 \u0644\u0647\u0630\u0627 \u0627\u0644\u0634\u0647\u0631 \u0641\u064A \u0627\u0644\u0645\u0624\u0633\u0633\u0629 \u0627\u0644\u0646\u0634\u0637\u0629 \u2014 \u062A\u062D\u0642\u0642 \u0645\u0646 \u0633\u0646\u0629 \u0627\u0644\u062A\u0634\u063A\u064A\u0644 \u0648\u0627\u0644\u0628\u0631\u0646\u0627\u0645\u062C \u0627\u0644\u0645\u062E\u062A\u0627\u0631.");
  }
  return {
    periodLabel,
    year,
    month,
    budgetEntries: {
      collectionsEgp: piastersToEgp(collectionsPiasters),
      expensesEgp: piastersToEgp(expensesPiasters),
      paymentsEgp: piastersToEgp(paymentsPiasters),
      reservedEgp: piastersToEgp(reservedPiasters),
      lineCount: lineItems.length,
      items: lineItems.slice(0, limit)
    },
    estimates: {
      collectionsEgp: piastersToEgp(estimateCollectionsPiasters),
      expensesEgp: piastersToEgp(estimateExpensesPiasters),
      lineCount: estimateCount
    },
    costCenters,
    journal: {
      totalIncomingEgp: piastersToEgp(inflowPiasters),
      totalOutgoingEgp: piastersToEgp(outflowPiasters),
      netEgp: piastersToEgp(inflowPiasters - outflowPiasters),
      inflowCount,
      outflowCount
    },
    aidDisbursements: {
      totalEgp: piastersToEgp(aidDisbursementPiasters),
      requestCount: paidAidInMonth,
      items: aidItems.slice(0, limit)
    },
    combinedTotals: {
      totalCollectionsEgp: piastersToEgp(totalCollectionsPiasters),
      totalExpensesEgp: piastersToEgp(totalExpensesPiasters),
      totalPaymentsEgp: piastersToEgp(totalPaymentsPiasters),
      totalOutflowsEgp: piastersToEgp(totalOutflowsPiasters),
      netBudgetMovementEgp: piastersToEgp(totalCollectionsPiasters - totalOutflowsPiasters)
    },
    diagnostics: {
      budgetsScanned: budgetDocs.length,
      budgetsInMonth: lineItems.length,
      aidRequestsScanned: requestScan.totalFetched,
      paidAidInMonth,
      estimatesInYear: estimateCount,
      journalEntriesInMonth: inflowCount + outflowCount
    },
    truncated,
    scanNote: notes.filter(Boolean).length ? notes.filter(Boolean).join(" ") : void 0
  };
}
function mapTransactionRow(id, data) {
  const transactionType = String(data.transactionType || "");
  const type = INFLOW_TYPES.has(transactionType) ? "in" : "out";
  const amountPiasters = Number(data.debitTotalPiasters || data.creditTotalPiasters || 0);
  return {
    id,
    date: serializeFirestoreTimestamp(data.createdAt),
    type,
    category: transactionType,
    amountEgp: piastersToEgp(amountPiasters),
    description: String(data.descriptionAr || "")
  };
}
async function fetchTransactions(db, ctx, args) {
  const limit = resolveQueryLimit(args.limit);
  const flowType = args.type === "in" || args.type === "out" ? args.type : void 0;
  const category = typeof args.category === "string" ? args.category.trim().toUpperCase() : "";
  const startDate = parseIsoDate(args.startDate);
  const endDate = parseIsoDate(args.endDate);
  const snapshot = await orgCollection2(db, ctx.organizationId, "journal_transactions").orderBy("createdAt", "desc").limit(AI_ADMIN_MAX_QUERY_LIMIT).get();
  let items = snapshot.docs.map((docSnap) => mapTransactionRow(docSnap.id, docSnap.data()));
  if (flowType === "in") {
    items = items.filter((row) => row.type === "in");
  } else if (flowType === "out") {
    items = items.filter((row) => row.type === "out");
  }
  if (category) {
    items = items.filter((row) => row.category.toUpperCase().includes(category));
  }
  items = items.filter((row) => inDateRange(row.date, startDate, endDate));
  const truncated = items.length > limit;
  return { items: items.slice(0, limit), truncated, limit };
}
async function aggregateDonationInflows(db, ctx, args) {
  const now = /* @__PURE__ */ new Date();
  const yearRaw = typeof args.year === "number" ? args.year : Number(args.year);
  const monthRaw = typeof args.month === "number" ? args.month : Number(args.month);
  const year = Number.isFinite(yearRaw) ? Math.floor(yearRaw) : now.getFullYear();
  const month = Number.isFinite(monthRaw) ? Math.min(12, Math.max(1, Math.floor(monthRaw))) : now.getMonth() + 1;
  const start = new Date(year, month - 1, 1);
  const end = new Date(year, month, 0, 23, 59, 59, 999);
  const snapshot = await orgCollection2(db, ctx.organizationId, "journal_transactions").orderBy("createdAt", "desc").limit(AI_ADMIN_MAX_QUERY_LIMIT).get();
  let totalPiasters = 0;
  let count = 0;
  for (const docSnap of snapshot.docs) {
    const data = docSnap.data();
    if (String(data.transactionType || "") !== "DONATION_INFLOW") continue;
    const createdAt = serializeFirestoreTimestamp(data.createdAt);
    if (!inDateRange(createdAt, start, end)) continue;
    totalPiasters += Number(data.debitTotalPiasters || data.creditTotalPiasters || 0);
    count += 1;
  }
  return {
    periodLabel: `${year}-${String(month).padStart(2, "0")}`,
    totalIncomingEgp: piastersToEgp(totalPiasters),
    transactionCount: count,
    currency: "EGP"
  };
}
function extractDonorName(description) {
  const trimmed = description.trim();
  if (!trimmed) return "\u0645\u062A\u0628\u0631\u0639 \u063A\u064A\u0631 \u0645\u062D\u062F\u062F";
  const fromMatch = trimmed.match(/(?:من|donor|المتبرع)\s*[:\-]?\s*(.+)$/i);
  return (fromMatch?.[1] || trimmed).slice(0, 120);
}
async function fetchDonorSummary(db, ctx, args) {
  const limit = clampLimit(args.limit, 20);
  const startDate = parseIsoDate(args.startDate);
  const endDate = parseIsoDate(args.endDate);
  const snapshot = await orgCollection2(db, ctx.organizationId, "journal_transactions").orderBy("createdAt", "desc").limit(AI_ADMIN_MAX_QUERY_LIMIT).get();
  const donors = /* @__PURE__ */ new Map();
  for (const docSnap of snapshot.docs) {
    const data = docSnap.data();
    if (String(data.transactionType || "") !== "DONATION_INFLOW") continue;
    const createdAt = serializeFirestoreTimestamp(data.createdAt);
    if (!inDateRange(createdAt, startDate, endDate)) continue;
    const description = String(data.descriptionAr || "");
    const donorName = extractDonorName(description);
    const amountPiasters = Number(data.debitTotalPiasters || data.creditTotalPiasters || 0);
    const existing = donors.get(donorName) || {
      donorName,
      totalPiasters: 0,
      donationCount: 0,
      lastDonationDate: null
    };
    existing.totalPiasters += amountPiasters;
    existing.donationCount += 1;
    if (!existing.lastDonationDate || createdAt && createdAt > existing.lastDonationDate) {
      existing.lastDonationDate = createdAt;
    }
    donors.set(donorName, existing);
  }
  const sorted = [...donors.values()].map((row) => ({
    donorName: row.donorName,
    totalDonationsEgp: piastersToEgp(row.totalPiasters),
    donationCount: row.donationCount,
    lastDonationDate: row.lastDonationDate
  })).sort((a, b) => b.totalDonationsEgp - a.totalDonationsEgp);
  const truncated = sorted.length > limit;
  return { items: sorted.slice(0, limit), truncated, limit };
}
async function executeAiAdminTool(db, ctx, toolName, args) {
  switch (toolName) {
    case "fetch_beneficiaries":
      return fetchBeneficiaries(db, ctx, args);
    case "fetch_aid_cases":
      return fetchAidCases(db, ctx, args);
    case "fetch_latest_aid_cases_raw":
      return fetchLatestAidCasesRaw(db, ctx);
    case "fetch_budget_month_report":
      return fetchBudgetMonthReport(db, ctx, args);
    case "fetch_transactions":
      return fetchTransactions(db, ctx, args);
    case "aggregate_donation_inflows":
      return aggregateDonationInflows(db, ctx, args);
    case "fetch_donor_summary":
      return fetchDonorSummary(db, ctx, args);
    default:
      throw new Error(`Unsupported AI admin tool: ${toolName}`);
  }
}

// ../server/aiAdmin/formatToolMarkdown.ts
function formatAidCaseLine(item) {
  const name = String(item.beneficiaryName || "\u2014");
  const axis = String(item.aidAxis || "\u2014");
  const status = String(item.requestStatus || "\u2014");
  const amount = item.requestedEgp ?? "\u2014";
  const parts = [`- **${name}** \u2014 ${axis} \u2014 ${status} \u2014 ${amount} \u062C.\u0645`];
  if (isRejectedAidStatus(status)) {
    const rejectionReason = typeof item.rejectionReason === "string" && item.rejectionReason.trim() ? item.rejectionReason.trim() : null;
    if (rejectionReason) {
      parts.push(`  - **\u0633\u0628\u0628 \u0627\u0644\u0631\u0641\u0636 (\u0645\u0646 \u0627\u0644\u0633\u062C\u0644):** ${rejectionReason}`);
    }
  }
  const committeeNotes = typeof item.committeeNotes === "string" && item.committeeNotes.trim() ? item.committeeNotes.trim() : null;
  if (committeeNotes) {
    parts.push(`  - **\u0645\u0644\u0627\u062D\u0638\u0627\u062A \u0627\u0644\u0644\u062C\u0646\u0629:** ${committeeNotes}`);
  }
  return parts.join("\n");
}
function formatDeterministicToolMarkdown(toolName, output) {
  if (isToolOutputEmpty(toolName, output)) {
    return emptyDataResponseMarkdown({ reportRequested: false, toolOutput: output });
  }
  const record = output;
  if (toolName === "fetch_beneficiaries") {
    const items = Array.isArray(record.items) ? record.items : [];
    const total = typeof record.totalMatched === "number" ? record.totalMatched : items.length;
    const lines = items.slice(0, 10).map((item) => `- **${item.name || "\u2014"}** \u2014 ${item.region || "\u2014"} \u2014 ${item.status || "\u2014"}`).join("\n");
    return `**\u0627\u0644\u0645\u0633\u062A\u0641\u064A\u062F\u0648\u0646:** ${total} \u0633\u062C\u0644.

${lines}` + (items.length > 10 ? `

\u2026 \u0648${items.length - 10} \u0633\u062C\u0644 \u0625\u0636\u0627\u0641\u064A (\u062D\u062F \u0627\u0644\u0639\u0631\u0636).` : "");
  }
  if (toolName === "fetch_aid_cases" || toolName === "fetch_latest_aid_cases_raw") {
    const items = Array.isArray(record.items) ? record.items : [];
    const total = typeof record.totalMatched === "number" ? record.totalMatched : typeof record.count === "number" ? record.count : items.length;
    const lines = items.slice(0, 10).map(
      (item) => item && typeof item === "object" ? formatAidCaseLine(item) : "- \u2014"
    ).join("\n");
    const heading = toolName === "fetch_latest_aid_cases_raw" ? `**\u0622\u062E\u0631 \u062D\u0627\u0644\u0627\u062A \u0627\u0644\u0645\u0633\u0627\u0639\u062F\u0629 (\u0627\u0633\u062A\u0643\u0634\u0627\u0641 \u2014 ${total}):**` : `**\u062D\u0627\u0644\u0627\u062A \u0627\u0644\u0645\u0633\u0627\u0639\u062F\u0629:** ${total}.`;
    return `${heading}

${lines}`;
  }
  if (toolName === "fetch_budget_month_report") {
    const period = String(record.periodLabel || "");
    const totals = record.combinedTotals;
    return `**\u0645\u064A\u0632\u0627\u0646\u064A\u0629 ${period}**

- \u0627\u0644\u062A\u062D\u0635\u064A\u0644: **${totals?.totalCollectionsEgp ?? 0}** \u062C.\u0645
- \u0627\u0644\u0645\u0635\u0631\u0648\u0641\u0627\u062A: **${totals?.totalExpensesEgp ?? 0}** \u062C.\u0645
- \u0627\u0644\u0635\u0627\u0641\u064A: **${totals?.netBudgetMovementEgp ?? 0}** \u062C.\u0645`;
  }
  if (toolName === "fetch_donor_summary") {
    const items = Array.isArray(record.items) ? record.items : [];
    const lines = items.slice(0, 8).map((item) => `- **${item.donorName}** \u2014 ${item.totalDonationsEgp} \u062C.\u0645`).join("\n");
    return `**\u0627\u0644\u0645\u062A\u0628\u0631\u0639\u0648\u0646**

${lines}`;
  }
  if (toolName === "aggregate_donation_inflows") {
    return `**\u062A\u0628\u0631\u0639\u0627\u062A ${record.periodLabel}**

- \u0627\u0644\u0625\u062C\u0645\u0627\u0644\u064A: **${record.totalIncomingEgp ?? 0}** \u062C.\u0645
- \u0627\u0644\u0645\u0639\u0627\u0645\u0644\u0627\u062A: **${record.transactionCount ?? 0}**`;
  }
  if (toolName === "fetch_transactions") {
    const items = Array.isArray(record.items) ? record.items : [];
    const lines = items.slice(0, 8).map((item) => `- ${item.date || "\u2014"} \u2014 ${item.category} \u2014 ${item.amountEgp} \u062C.\u0645`).join("\n");
    return `**\u0627\u0644\u062D\u0631\u0643\u0627\u062A**

${lines}`;
  }
  return emptyDataResponseMarkdown({ reportRequested: false, toolOutput: output });
}

// ../server/aiAdmin/loadAppGuide.ts
var import_fs2 = __toESM(require("fs"), 1);
var import_path3 = __toESM(require("path"), 1);
var cachedAppGuide = null;
var FALLBACK_GUIDE = `
# \u062F\u0644\u064A\u0644 \u0627\u0644\u062A\u0634\u063A\u064A\u0644 \u2014 \u0645\u0624\u0633\u0633\u0629 \u062C\u0645\u0627\u0644 \u0627\u0644\u062E\u064A\u0631
- \u0633\u0642\u0641 \u0627\u0644\u0627\u0639\u062A\u0645\u0627\u062F \u0627\u0644\u0645\u0628\u0627\u0634\u0631: 120,000 \u062C.\u0645 (\u0627\u0644\u0645\u062F\u064A\u0631 \u0627\u0644\u062A\u0646\u0641\u064A\u0630\u064A \u0644\u0644\u0645\u0628\u0627\u0644\u063A \u0627\u0644\u0623\u0639\u0644\u0649).
- \u062A\u0633\u062C\u064A\u0644 \u0627\u0644\u0645\u0633\u062A\u0641\u064A\u062F\u064A\u0646 \u0645\u0646: \u0625\u062F\u0627\u0631\u0629 \u0627\u0644\u0645\u0633\u062A\u0641\u064A\u062F\u064A\u0646.
- \u0637\u0644\u0628\u0627\u062A \u0627\u0644\u0645\u0633\u0627\u0639\u062F\u0629: \u0637\u0644\u0628\u0627\u062A \u0627\u0644\u0645\u0633\u0627\u0639\u062F\u0629 \u2190 \u0631\u0628\u0637 \u0628\u0645\u0633\u062A\u0641\u064A\u062F \u0648\u0645\u062D\u0648\u0631.
- \u0627\u0644\u0645\u0633\u0627\u0639\u062F \u0627\u0644\u0625\u062F\u0627\u0631\u064A: \u0627\u0644\u0642\u0627\u0626\u0645\u0629 \u2190 \u0627\u0644\u0625\u062F\u0627\u0631\u0629 \u2190 \u0627\u0644\u0645\u0633\u0627\u0639\u062F \u0627\u0644\u0625\u062F\u0627\u0631\u064A.
`.trim();
function loadAppGuideMarkdown() {
  if (cachedAppGuide) return cachedAppGuide;
  const candidates = [
    import_path3.default.join(process.cwd(), "shared", "ai-admin", "app_guide.md"),
    import_path3.default.join(process.cwd(), "..", "shared", "ai-admin", "app_guide.md")
  ];
  for (const guidePath of candidates) {
    try {
      if (import_fs2.default.existsSync(guidePath)) {
        cachedAppGuide = import_fs2.default.readFileSync(guidePath, "utf8").trim();
        return cachedAppGuide;
      }
    } catch {
    }
  }
  cachedAppGuide = FALLBACK_GUIDE;
  return cachedAppGuide;
}

// ../shared/ai-admin/branding.ts
var AI_ADMIN_BRANDING = {
  organizationNameAr: "\u0645\u0624\u0633\u0633\u0629 \u062C\u0645\u0627\u0644 \u0627\u0644\u062E\u064A\u0631",
  organizationFullNameAr: "\u0645\u0624\u0633\u0633\u0629 \u062C\u0645\u0627\u0644 \u0627\u0644\u062E\u064A\u0631 \u0644\u0644\u062A\u0646\u0645\u064A\u0629 \u0627\u0644\u0645\u0633\u062A\u062F\u0627\u0645\u0629 \u0648\u0627\u0644\u062A\u0643\u0627\u0641\u0644 \u0627\u0644\u0627\u062C\u062A\u0645\u0627\u0639\u064A",
  logos: {
    /** Primary logo for HTML report headers */
    report: "/branding/logo-print.png",
    main: "/branding/logo-main.png",
    icon: "/branding/logo-icon.png"
  },
  colors: {
    primaryGreen: "#0F6A35",
    tableHeader: "#2c3e50"
  }
};
function resolveAdminReportLogoUrl(override) {
  return override || AI_ADMIN_BRANDING.logos.report;
}

// ../shared/ai-admin/htmlReportBuilder.ts
function escapeHtml(value) {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
function formatCell(value, highlight) {
  const text = value === void 0 || value === null ? "\u2014" : String(value);
  const safe = escapeHtml(text);
  if (highlight) {
    return `<strong class="financial-exception">${safe}</strong>`;
  }
  return safe;
}
function buildAdminHtmlReport(input) {
  const columns = input.columnKeys.length ? input.columnKeys : Object.keys(input.rows[0]?.cells || { name: "" });
  const headerCells = columns.map((key) => `<th scope="col">${escapeHtml(columnLabelAr(key))}</th>`).join("");
  const bodyRows = input.rows.length === 0 ? `<tr><td colspan="${Math.max(columns.length, 1)}" class="empty-row">\u0644\u0627 \u062A\u0648\u062C\u062F \u0628\u064A\u0627\u0646\u0627\u062A \u0645\u0637\u0627\u0628\u0642\u0629 \u0644\u0644\u0641\u062A\u0631\u0629/\u0627\u0644\u0641\u0644\u0627\u062A\u0631 \u0627\u0644\u0645\u062D\u062F\u062F\u0629.</td></tr>` : input.rows.map((row) => {
    const tds = columns.map(
      (key) => formatCell(row.cells[key], Boolean(row.highlightFinancial && /amount|egp|مبلغ/i.test(key)))
    ).map((cell) => `<td>${cell}</td>`).join("");
    return `<tr>${tds}</tr>`;
  }).join("");
  const summaryHtml = (input.summary || []).map(
    (item) => `<p class="summary-line"><span>${escapeHtml(item.label)}:</span> <strong>${escapeHtml(item.value)}</strong></p>`
  ).join("");
  const notesHtml = (input.notes || []).map((note) => `<p class="report-note">${escapeHtml(note)}</p>`).join("");
  const exceptionsHtml = (input.financialExceptions || []).length ? `<div class="financial-alerts">
        <p class="alert-title">\u26A0 \u0627\u0633\u062A\u062B\u0646\u0627\u0621\u0627\u062A \u0625\u062F\u0627\u0631\u064A\u0629 (Administrative Exceptions) \u2014 \u062A\u062C\u0627\u0648\u0632 ${FINANCIAL_APPROVAL_CEILING_EGP.toLocaleString("ar-EG-u-nu-latn")} \u062C.\u0645</p>
        <ul>${input.financialExceptions.map((item) => `<li>${escapeHtml(item)}</li>`).join("")}</ul>
      </div>` : "";
  const logoUrl = resolveAdminReportLogoUrl(input.logoUrl);
  const orgName = input.organizationNameAr || AI_ADMIN_BRANDING.organizationNameAr;
  const logo = `<img src="${escapeHtml(logoUrl)}" alt="\u0634\u0639\u0627\u0631 ${escapeHtml(orgName)}" class="report-logo" />`;
  return `<div class="admin-ai-report print-ready" dir="rtl" lang="ar">
  <style>
    .admin-ai-report { font-family: "Noto Sans Arabic", "Cairo", Tahoma, sans-serif; font-size: 12pt; color: #1a1a1a; background: #fff; padding: 16px; }
    .admin-ai-report .report-header { border-bottom: 2px solid ${AI_ADMIN_BRANDING.colors.primaryGreen}; padding-bottom: 12px; margin-bottom: 8px; }
    .admin-ai-report .report-header-row { display: grid; grid-template-columns: 1fr auto; align-items: center; gap: 16px; }
    .admin-ai-report .report-brand-left { display: flex; align-items: center; gap: 12px; justify-self: start; }
    .admin-ai-report .report-logo { width: 52px; height: 52px; object-fit: contain; flex-shrink: 0; }
    .admin-ai-report .org-name { font-size: 13pt; font-weight: 900; margin: 0; color: ${AI_ADMIN_BRANDING.colors.primaryGreen}; line-height: 1.35; }
    .admin-ai-report .report-date { justify-self: end; text-align: left; font-size: 10pt; font-weight: 700; color: #475569; white-space: nowrap; }
    .admin-ai-report .report-title { text-align: center; font-size: 16pt; font-weight: 900; margin: 12px 0 16px; color: ${AI_ADMIN_BRANDING.colors.tableHeader}; }
    .admin-ai-report table.report-table { width: 100%; border-collapse: collapse; margin: 12px 0 20px; font-size: 12pt; }
    .admin-ai-report table.report-table thead th { background: ${AI_ADMIN_BRANDING.colors.tableHeader}; color: #fff; padding: 10px 8px; text-align: right; font-weight: 800; border: 1px solid #1e293b; }
    .admin-ai-report table.report-table tbody td { border: 1px solid #cbd5e1; padding: 8px; vertical-align: top; }
    .admin-ai-report table.report-table tbody tr:nth-child(even) { background: #f8fafc; }
    .admin-ai-report .empty-row { text-align: center; color: #64748b; font-weight: 700; padding: 20px; }
    .admin-ai-report .summary-line { margin: 4px 0; font-size: 11pt; }
    .admin-ai-report .report-note { font-size: 10pt; color: #64748b; margin: 6px 0; }
    .admin-ai-report .financial-alerts { margin-top: 16px; padding: 12px; border: 2px solid #dc2626; background: #fef2f2; border-radius: 8px; }
    .admin-ai-report .financial-alerts .alert-title { color: #b91c1c; font-weight: 900; margin: 0 0 8px; }
    .admin-ai-report .financial-exception { color: #b91c1c; font-weight: 900; }
    .admin-ai-report .report-footer { margin-top: 24px; padding-top: 12px; border-top: 1px solid #e2e8f0; font-size: 10pt; color: #64748b; text-align: center; font-weight: 700; }
    @media print {
      .admin-ai-report { padding: 0; }
      .admin-ai-report table.report-table thead { display: table-header-group; }
      .admin-ai-report table.report-table tr { page-break-inside: avoid; }
    }
  </style>
  <header class="report-header">
    <div class="report-header-row">
      <div class="report-brand-left">${logo}<h1 class="org-name">${escapeHtml(orgName)}</h1></div>
      <div class="report-date">\u062A\u0627\u0631\u064A\u062E \u0627\u0644\u062A\u0642\u0631\u064A\u0631: ${escapeHtml(input.generatedAt)}</div>
    </div>
  </header>
  <h2 class="report-title">${escapeHtml(input.title)}</h2>
  ${summaryHtml ? `<section class="report-summary">${summaryHtml}</section>` : ""}
  <table class="report-table">
    <thead><tr>${headerCells}</tr></thead>
    <tbody>${bodyRows}</tbody>
  </table>
  ${notesHtml ? `<section class="report-notes">${notesHtml}</section>` : ""}
  ${exceptionsHtml}
  <footer class="report-footer">Prepared by: AI Administrative Assistant - Gamal El-Kheir</footer>
</div>`;
}

// ../server/aiAdmin/reportEngine.ts
var DEFAULT_COLUMNS = {
  fetch_aid_cases: ["beneficiaryName", "aidAxis", "requestStatus", "requestedEgp", "requestDate", "referredBy", "registeredBy", "rejectionReason", "committeeNotes"],
  fetch_latest_aid_cases_raw: ["beneficiaryName", "aidAxis", "requestStatus", "requestedEgp", "requestDate", "referredBy", "registeredBy", "rejectionReason", "committeeNotes"],
  fetch_beneficiaries: ["name", "status", "region", "referredBy", "registeredBy", "registrationDate"],
  fetch_budget_month_report: ["category", "type", "description", "amountEgp", "date", "programAxis"],
  fetch_transactions: ["date", "category", "type", "amountEgp", "description"],
  fetch_donor_summary: ["donorName", "totalDonationsEgp", "donationCount", "lastDonationDate"],
  aggregate_donation_inflows: ["periodLabel", "totalIncomingEgp", "transactionCount"]
};
function deriveReportTitle(message, primaryTool) {
  if (/ميزان/i.test(message)) return "\u062A\u0642\u0631\u064A\u0631 \u0627\u0644\u0645\u064A\u0632\u0627\u0646\u064A\u0629";
  if (/مستفيد/i.test(message)) return "\u062A\u0642\u0631\u064A\u0631 \u0627\u0644\u0645\u0633\u062A\u0641\u064A\u062F\u064A\u0646";
  if (/تبرع|متبرع/i.test(message)) return "\u062A\u0642\u0631\u064A\u0631 \u0627\u0644\u062A\u0628\u0631\u0639\u0627\u062A";
  if (/معامل|صرف|حركات/i.test(message)) return "\u062A\u0642\u0631\u064A\u0631 \u0627\u0644\u062D\u0631\u0643\u0627\u062A \u0627\u0644\u0645\u0627\u0644\u064A\u0629";
  if (/محور|حالات/i.test(message)) return "\u062A\u0642\u0631\u064A\u0631 \u062D\u0627\u0644\u0627\u062A \u0627\u0644\u0645\u0633\u0627\u0639\u062F\u0629";
  if (primaryTool === "fetch_budget_month_report") return "\u062A\u0642\u0631\u064A\u0631 \u0627\u0644\u0645\u064A\u0632\u0627\u0646\u064A\u0629 \u0627\u0644\u0634\u0647\u0631\u064A\u0629";
  return "\u062A\u0642\u0631\u064A\u0631 \u0625\u062F\u0627\u0631\u064A";
}
function resolveRecordField(record, key) {
  if (key === "rowIndex") return void 0;
  const direct = record[key];
  if (direct !== void 0 && direct !== null && direct !== "") return direct;
  const aliases = {
    name: ["beneficiaryName", "name", "fullName"],
    beneficiaryName: ["beneficiaryName", "name"],
    amountEgp: ["requestedEgp", "approvedEgp", "amountEgp"],
    caseDescription: ["caseDescription", "description"],
    description: ["caseDescription", "description"],
    rejectionReason: ["rejectionReason"],
    committeeNotes: ["committeeNotes"]
  };
  for (const alt of aliases[key] || []) {
    const value = record[alt];
    if (value !== void 0 && value !== null && value !== "") return value;
  }
  return void 0;
}
function rowFromRecord(record, keys) {
  const cells = {};
  let highlightFinancial = false;
  for (const key of keys) {
    if (key === "rowIndex") continue;
    const raw = resolveRecordField(record, key);
    if (typeof raw === "number") {
      cells[key] = raw;
      if (/amount|egp|total|requested|approved|donation/i.test(key) && exceedsFinancialCeiling(raw)) {
        highlightFinancial = true;
      }
    } else if (Array.isArray(raw)) {
      cells[key] = raw.join(" \u2014 ");
    } else if (raw !== void 0 && raw !== null) {
      cells[key] = String(raw);
    } else {
      cells[key] = "\u2014";
    }
  }
  return { cells, highlightFinancial };
}
function flattenToolOutput(toolName, output, displayKeys) {
  const summary = [];
  const notes = [];
  const rows = [];
  if (!output || typeof output !== "object") {
    return { rows, summary, notes };
  }
  const record = output;
  if (toolName === "fetch_budget_month_report") {
    const periodLabel = String(record.periodLabel || "");
    summary.push(
      { label: "\u0627\u0644\u0641\u062A\u0631\u0629", value: periodLabel },
      { label: "\u0625\u062C\u0645\u0627\u0644\u064A \u0627\u0644\u062A\u062D\u0635\u064A\u0644", value: `${record.combinedTotals?.totalCollectionsEgp ?? 0} \u062C.\u0645` },
      { label: "\u0625\u062C\u0645\u0627\u0644\u064A \u0627\u0644\u0645\u0635\u0631\u0648\u0641\u0627\u062A", value: `${record.combinedTotals?.totalExpensesEgp ?? 0} \u062C.\u0645` },
      { label: "\u0635\u0627\u0641\u064A \u0627\u0644\u062D\u0631\u0643\u0629", value: `${record.combinedTotals?.netBudgetMovementEgp ?? 0} \u062C.\u0645` }
    );
    if (typeof record.scanNote === "string") notes.push(record.scanNote);
    const budgetItems = record.budgetEntries?.items;
    if (Array.isArray(budgetItems)) {
      for (const item of budgetItems) {
        rows.push(
          rowFromRecord(
            {
              category: item.category,
              type: item.type,
              description: item.description,
              amountEgp: item.amountEgp,
              date: item.date,
              programAxis: item.programAxis
            },
            DEFAULT_COLUMNS.fetch_budget_month_report
          )
        );
      }
    }
    const aidItems = record.aidDisbursements?.items;
    if (Array.isArray(aidItems)) {
      for (const item of aidItems) {
        rows.push(
          rowFromRecord(
            {
              category: "Expense",
              type: "\u0635\u0631\u0641 \u0645\u0633\u0627\u0639\u062F\u0629",
              description: item.beneficiaryName,
              amountEgp: item.amountEgp,
              date: item.paymentDate,
              programAxis: item.aidAxis
            },
            DEFAULT_COLUMNS.fetch_budget_month_report
          )
        );
      }
    }
    return { rows, summary, notes };
  }
  if (toolName === "aggregate_donation_inflows") {
    summary.push(
      { label: "\u0627\u0644\u0641\u062A\u0631\u0629", value: String(record.periodLabel || "") },
      { label: "\u0625\u062C\u0645\u0627\u0644\u064A \u0627\u0644\u062A\u0628\u0631\u0639\u0627\u062A", value: `${record.totalIncomingEgp ?? 0} \u062C.\u0645` },
      { label: "\u0639\u062F\u062F \u0627\u0644\u0645\u0639\u0627\u0645\u0644\u0627\u062A", value: String(record.transactionCount ?? 0) }
    );
    rows.push(
      rowFromRecord(
        {
          periodLabel: record.periodLabel,
          totalIncomingEgp: record.totalIncomingEgp,
          transactionCount: record.transactionCount
        },
        DEFAULT_COLUMNS.aggregate_donation_inflows
      )
    );
    return { rows, summary, notes };
  }
  const items = Array.isArray(record.items) ? record.items : [];
  const defaultKeys = DEFAULT_COLUMNS[toolName] || Object.keys(items[0] || { name: "\u2014" });
  const keys = displayKeys || defaultKeys;
  for (const item of items) {
    if (item && typeof item === "object") {
      rows.push(rowFromRecord(item, keys));
    }
  }
  if (typeof record.totalMatched === "number") {
    const displayedCount = items.length;
    if (record.truncated === true && record.totalMatched > displayedCount) {
      summary.push({ label: "\u0625\u062C\u0645\u0627\u0644\u064A \u0627\u0644\u062D\u0627\u0644\u0627\u062A \u0627\u0644\u0645\u0637\u0627\u0628\u0642\u0629", value: String(record.totalMatched) });
      summary.push({ label: "\u0645\u0639\u0631\u0648\u0636 \u0641\u064A \u0627\u0644\u062C\u062F\u0648\u0644", value: String(displayedCount) });
    } else {
      summary.push({ label: "\u0625\u062C\u0645\u0627\u0644\u064A \u0627\u0644\u0646\u062A\u0627\u0626\u062C", value: String(record.totalMatched) });
    }
  } else if (typeof record.count === "number") {
    summary.push({ label: "\u0625\u062C\u0645\u0627\u0644\u064A \u0627\u0644\u0646\u062A\u0627\u0626\u062C", value: String(record.count) });
  }
  const filters = record.filters;
  if (filters && typeof filters === "object") {
    if (typeof filters.aidAxis === "string" && filters.aidAxis) {
      summary.push({ label: "\u0645\u062D\u0648\u0631 \u0627\u0644\u0645\u0633\u0627\u0639\u062F\u0629", value: filters.aidAxis });
    }
    if (typeof filters.referredBy === "string" && filters.referredBy) {
      summary.push({ label: "\u0645\u0642\u062F\u0651\u0645 \u0627\u0644\u062D\u0627\u0644\u0629 (\u0627\u0644\u0648\u0633\u064A\u0637)", value: filters.referredBy });
    }
    if (typeof filters.registeredBy === "string" && filters.registeredBy) {
      summary.push({ label: "\u0627\u0644\u0645\u0648\u0638\u0641 \u0627\u0644\u0645\u0633\u062C\u0644", value: filters.registeredBy });
    }
    if (typeof filters.startDate === "string" && filters.startDate) {
      summary.push({ label: "\u0645\u0646 \u062A\u0627\u0631\u064A\u062E", value: filters.startDate });
    }
    if (typeof filters.endDate === "string" && filters.endDate) {
      summary.push({ label: "\u0625\u0644\u0649 \u062A\u0627\u0631\u064A\u062E", value: filters.endDate });
    }
  }
  if (typeof record.scanNote === "string") notes.push(record.scanNote);
  if (record.truncated === true) {
    const totalMatched = typeof record.totalMatched === "number" ? record.totalMatched : items.length;
    const displayedCount = items.length;
    notes.push(
      `\u062A\u0645 \u0639\u0631\u0636 ${displayedCount} \u0645\u0646 \u0623\u0635\u0644 ${totalMatched} \u062D\u0627\u0644\u0629 \u0645\u0637\u0627\u0628\u0642\u0629 \u2014 \u0627\u0644\u062D\u062F \u0627\u0644\u0623\u0642\u0635\u0649 \u0644\u0644\u0635\u0641\u0648\u0641 \u0641\u064A \u0627\u0644\u062A\u0642\u0631\u064A\u0631 ${String(record.limit ?? displayedCount)}.`
    );
  }
  return { rows, summary, notes };
}
function shouldSortByCaseSubmitter(message) {
  return /ابجد|أبجد|alphabet|بحسب\s*(?:مقدم|مقدّم)|مصنف(?:ين)?\s*(?:ابجد)?(?:يا)?\s*بحسب\s*(?:مقدم|مقدّم)/i.test(message);
}
function sortAidCaseItems(items, userMessage) {
  if (!shouldSortByCaseSubmitter(userMessage)) return items;
  return [...items].sort((left, right) => {
    const a = left && typeof left === "object" ? left : {};
    const b = right && typeof right === "object" ? right : {};
    const bySubmitter = normalizeArabicText(String(a.referredBy || "")).localeCompare(
      normalizeArabicText(String(b.referredBy || "")),
      "ar"
    );
    if (bySubmitter !== 0) return bySubmitter;
    return normalizeArabicText(String(a.beneficiaryName || "")).localeCompare(
      normalizeArabicText(String(b.beneficiaryName || "")),
      "ar"
    );
  });
}
function applyToolOutputOrdering(toolName, output, userMessage) {
  if (toolName !== "fetch_aid_cases" && toolName !== "fetch_latest_aid_cases_raw" || !output || typeof output !== "object") {
    return output;
  }
  const record = output;
  if (!Array.isArray(record.items)) return output;
  return { ...record, items: sortAidCaseItems(record.items, userMessage) };
}
function buildReportHtmlFromToolOutputs(params) {
  const primaryTool = params.toolOutputs[0]?.name;
  const title = deriveReportTitle(params.userMessage, primaryTool);
  const requestedColumns = parseRequestedColumns(params.conversationTurns);
  const defaultKeys = primaryTool && DEFAULT_COLUMNS[primaryTool] || requestedColumns || ["name", "status", "amountEgp", "date"];
  const columnKeys = requestedColumns || defaultKeys;
  const allRows = [];
  const summary = [];
  const notes = [];
  const financialExceptions = [];
  for (const entry of params.toolOutputs) {
    const orderedOutput = applyToolOutputOrdering(entry.name, entry.output, params.userMessage);
    const flattened = flattenToolOutput(entry.name, orderedOutput, columnKeys);
    allRows.push(...flattened.rows);
    summary.push(...flattened.summary);
    notes.push(...flattened.notes);
    if (flattened.rows.length === 0 && orderedOutput && typeof orderedOutput === "object") {
      const filters = orderedOutput.filters;
      if (filters?.referredBy && typeof filters.referredBy === "string") {
        notes.push(
          `\u062A\u0644\u0645\u064A\u062D: \u062A\u0645 \u062A\u0637\u0628\u064A\u0642 \u0641\u0644\u062A\u0631 \u0645\u0642\u062F\u0651\u0645 \u0627\u0644\u062D\u0627\u0644\u0629 (\u0627\u0644\u0648\u0633\u064A\u0637) \xAB${filters.referredBy}\xBB \u2014 \u0625\u0646 \u0644\u0645 \u064A\u0643\u0646 \u0645\u0642\u0635\u0648\u062F\u0627\u064B \u0623\u0639\u062F \u0627\u0644\u0637\u0644\u0628 \u0628\u062F\u0648\u0646 \u0630\u0643\u0631 \u0627\u0633\u0645 \u0645\u062D\u062F\u062F.`
        );
      } else if (filters?.registeredBy && typeof filters.registeredBy === "string") {
        notes.push(
          `\u062A\u0644\u0645\u064A\u062D: \u062A\u0645 \u062A\u0637\u0628\u064A\u0642 \u0641\u0644\u062A\u0631 \u0627\u0644\u0645\u0648\u0638\u0641 \u0627\u0644\u0645\u0633\u062C\u0644 \xAB${filters.registeredBy}\xBB \u2014 \u0625\u0646 \u0644\u0645 \u064A\u0643\u0646 \u0645\u0642\u0635\u0648\u062F\u0627\u064B \u0623\u0639\u062F \u0627\u0644\u0637\u0644\u0628 \u0628\u062F\u0648\u0646 \u0630\u0643\u0631 \u0645\u0633\u062C\u0644 \u0645\u062D\u062F\u062F.`
        );
      }
    }
  }
  if (columnKeys.includes("rowIndex")) {
    allRows.forEach((row, index) => {
      row.cells.rowIndex = index + 1;
    });
  }
  for (const row of allRows) {
    if (!row.highlightFinancial) continue;
    const amountKey = columnKeys.find((key) => /amount|egp|requested|approved|total/i.test(key));
    const label = amountKey ? row.cells[amountKey] : "";
    const name = row.cells.beneficiaryName || row.cells.name || row.cells.description || "\u0628\u0646\u062F";
    financialExceptions.push(
      `${name}: ${label} \u062C.\u0645 \u2014 \u0627\u0633\u062A\u062B\u0646\u0627\u0621 \u0625\u062F\u0627\u0631\u064A (Administrative Exception) \u2014 \u064A\u062A\u0637\u0644\u0628 \u0627\u0639\u062A\u0645\u0627\u062F \u0627\u0644\u0645\u062F\u064A\u0631 \u0627\u0644\u062A\u0646\u0641\u064A\u0630\u064A (>120,000 \u062C.\u0645)`
    );
  }
  if (requestedColumns?.length) {
    notes.unshift(`\u0627\u0644\u0623\u0639\u0645\u062F\u0629 \u0627\u0644\u0645\u062E\u062A\u0627\u0631\u0629: ${requestedColumns.map(columnLabelAr).join("\u060C ")}`);
  }
  if (primaryTool === "fetch_latest_aid_cases_raw" && isAidCaseReportBypass(params.userMessage, params.userMessage)) {
    notes.unshift(
      "\u062A\u0645 \u062C\u0644\u0628 \u0622\u062E\u0631 50 \u062D\u0627\u0644\u0629 \u062E\u0627\u0645 \u0628\u062F\u0648\u0646 \u0641\u0644\u0627\u062A\u0631 Firestore \u2014 \u0623\u064A \u0645\u062D\u0648\u0631/\u062A\u0627\u0631\u064A\u062E/\u0645\u0642\u062F\u0651\u0645 \u062D\u0627\u0644\u0629 \u0645\u0630\u0643\u0648\u0631 \u0641\u064A \u0627\u0644\u0637\u0644\u0628 \u064A\u064F\u0637\u0628\u0651\u064E\u0642 \u0641\u064A \u0627\u0644\u062A\u062D\u0644\u064A\u0644 \u0648\u0644\u064A\u0633 \u0639\u0644\u0649 \u0627\u0644\u0627\u0633\u062A\u0639\u0644\u0627\u0645."
    );
  }
  return buildAdminHtmlReport({
    title,
    organizationNameAr: params.organizationNameAr,
    logoUrl: resolveAdminReportLogoUrl(params.logoUrl),
    generatedAt: (/* @__PURE__ */ new Date()).toLocaleDateString("ar-EG-u-nu-latn", {
      year: "numeric",
      month: "long",
      day: "numeric"
    }),
    columnKeys,
    rows: allRows,
    summary,
    notes,
    financialExceptions
  });
}

// ../server/aiAdmin/orchestrator.ts
function isAiAdminToolName(name) {
  return AI_ADMIN_TOOL_DEFINITIONS.some((tool) => tool.name === name);
}
function buildContentsFromTurns(turns) {
  return turns.map((turn) => ({
    role: turn.role === "assistant" ? "model" : "user",
    parts: [{ text: turn.content }]
  }));
}
function summarizeToolOutput(_toolName, output) {
  if (!output || typeof output !== "object") return "0 rows";
  const record = output;
  if (Array.isArray(record.items)) return `${record.items.length} rows`;
  if (typeof record.totalMatched === "number") return `${record.totalMatched} cases`;
  if (typeof record.totalIncomingEgp === "number") return `${record.totalIncomingEgp} EGP`;
  if (typeof record.periodLabel === "string" && record.journal) return `budget ${record.periodLabel}`;
  return "completed";
}
function markdownResponse(answerMarkdown, toolsUsed, model) {
  return {
    contentType: "markdown",
    answerMarkdown,
    toolsUsed,
    model
  };
}
function htmlReportResponse(answerHtml, toolsUsed, model) {
  return {
    contentType: "html",
    answerHtml,
    answerMarkdown: "",
    toolsUsed,
    model
  };
}
async function generateTextResponse(params) {
  const response = await generateContentWithRetry({
    model: AI_ADMIN_MODEL,
    contents: params.contents,
    config: {
      systemInstruction: params.systemInstruction,
      ...params.withTools ? { tools: [{ functionDeclarations: AI_ADMIN_TOOL_DEFINITIONS }] } : {}
    }
  });
  return {
    text: response.text?.trim(),
    functionCalls: response.functionCalls
  };
}
async function runToolRound(params) {
  const contents = [...params.contents];
  const toolsUsed = [...params.toolsUsed];
  const toolOutputs = [];
  const toolErrors = [];
  const combined = buildAidCaseQueryContext(params.userMessage, params.conversationTurns);
  for (let round = 0; round < AI_ADMIN_MAX_TOOL_ROUNDS; round += 1) {
    const { text, functionCalls } = await generateTextResponse({
      contents,
      systemInstruction: params.systemInstruction,
      withTools: true
    });
    if (!functionCalls?.length) {
      return {
        answerMarkdown: text || integrityMarkdown("expandingSearch"),
        toolsUsed,
        toolOutputs,
        toolErrors
      };
    }
    contents.push({
      role: "model",
      parts: functionCalls.map(
        (call) => (0, import_genai3.createPartFromFunctionCall)(String(call.name), call.args || {})
      )
    });
    const responseParts = [];
    for (const call of functionCalls) {
      const rawName = String(call.name || "");
      if (!isAiAdminToolName(rawName)) {
        toolErrors.push(`Unsupported tool: ${rawName}`);
        responseParts.push(
          (0, import_genai3.createPartFromFunctionResponse)(String(call.id || rawName), rawName, {
            error: `Unsupported tool: ${rawName}`
          })
        );
        continue;
      }
      const sanitized = sanitizeToolCallForSelfReasoning({
        toolName: rawName,
        args: call.args || {},
        message: params.userMessage,
        combined
      });
      try {
        const output = await executeAiAdminTool(
          adminDb,
          params.ctx,
          sanitized.toolName,
          sanitized.args
        );
        toolsUsed.push({
          name: sanitized.toolName,
          summary: summarizeToolOutput(sanitized.toolName, output)
        });
        toolOutputs.push({ name: sanitized.toolName, output });
        responseParts.push(
          (0, import_genai3.createPartFromFunctionResponse)(String(call.id || rawName), sanitized.toolName, { output })
        );
      } catch (error) {
        const message = error instanceof Error ? error.message : "Tool execution failed";
        toolErrors.push(message);
        responseParts.push(
          (0, import_genai3.createPartFromFunctionResponse)(String(call.id || rawName), rawName, { error: message })
        );
      }
    }
    contents.push({ role: "user", parts: responseParts });
  }
  return {
    answerMarkdown: integrityMarkdown("toolRoundExceeded"),
    toolsUsed,
    toolOutputs,
    toolErrors
  };
}
async function runDeterministicToolPlan(params) {
  const combined = buildAidCaseQueryContext(params.userMessage, params.conversationTurns);
  const sanitized = sanitizeToolCallForSelfReasoning({
    toolName: params.plan.name,
    args: params.plan.args,
    message: params.userMessage,
    combined
  });
  const output = await executeAiAdminTool(adminDb, params.ctx, sanitized.toolName, sanitized.args);
  params.toolsUsed.push({
    name: sanitized.toolName,
    summary: summarizeToolOutput(sanitized.toolName, output)
  });
  return { name: sanitized.toolName, output };
}
async function executeStrictDataPath(params) {
  const executed = await runDeterministicToolPlan({
    plan: params.plan,
    ctx: params.ctx,
    toolsUsed: params.toolsUsed,
    userMessage: params.userMessage,
    conversationTurns: params.conversationTurns
  });
  const output = executed.output;
  if (isToolOutputEmpty(executed.name, output)) {
    return markdownResponse(
      emptyDataResponseMarkdown({
        reportRequested: params.reportRequested,
        toolOutput: output,
        toolName: executed.name
      }),
      params.toolsUsed,
      LOCAL_ENGINE_MODEL
    );
  }
  if (params.reportRequested) {
    const answerHtml = buildReportHtmlFromToolOutputs({
      userMessage: params.userMessage,
      conversationTurns: params.conversationTurns,
      organizationNameAr: params.organizationFullNameAr || "\u0645\u0624\u0633\u0633\u0629 \u062C\u0645\u0627\u0644 \u0627\u0644\u062E\u064A\u0631",
      toolOutputs: [{ name: executed.name, output }]
    });
    return htmlReportResponse(answerHtml, params.toolsUsed, LOCAL_ENGINE_MODEL);
  }
  return markdownResponse(
    formatDeterministicToolMarkdown(executed.name, output),
    params.toolsUsed,
    LOCAL_ENGINE_MODEL
  );
}
function executeStrictProcessPath(params) {
  const guideAnswer = respondFromAppGuide(params.message, params.appGuideMarkdown, params.intent);
  if (guideAnswer) {
    return markdownResponse(guideAnswer, params.toolsUsed, LOCAL_ENGINE_MODEL);
  }
  if (params.intent === "workflow") {
    return markdownResponse(integrityMarkdown("notDocumented"), params.toolsUsed, LOCAL_ENGINE_MODEL);
  }
  return null;
}
function verifyGeminiToolOutputs(params) {
  if (params.toolErrors.length > 0 && params.toolOutputs.length === 0) {
    return markdownResponse(integrityMarkdown("expandingSearch"), [], AI_ADMIN_MODEL);
  }
  if (params.toolOutputs.length === 0) {
    return null;
  }
  const allEmpty = params.toolOutputs.every((entry) => isToolOutputEmpty(entry.name, entry.output));
  if (allEmpty) {
    return markdownResponse(
      emptyDataResponseMarkdown({
        reportRequested: params.reportRequested,
        toolOutput: params.toolOutputs[0]?.output,
        toolName: params.toolOutputs[0]?.name
      }),
      [],
      AI_ADMIN_MODEL
    );
  }
  return null;
}
async function runAiAdminQuery(params) {
  const conversation = normalizeAiAdminConversation({
    message: params.message,
    history: params.history,
    messages: params.messages
  });
  if (!conversation.latestUserMessage) {
    throw new Error("Message is required.");
  }
  const intent = classifyAiAdminQuery(
    conversation.latestUserMessage,
    conversation.turns.length > 1
  );
  const reportRequested = isReportRequest(conversation.latestUserMessage);
  const appGuideMarkdown = loadAppGuideMarkdown();
  const toolsUsed = [];
  const toolPlan = resolveDeterministicToolPlan(conversation.latestUserMessage, conversation.turns, {
    reportRequested
  }) ?? (shouldEnableDataTools(intent) ? RAW_AID_CASE_REPORT_PLAN : null);
  if (toolPlan && reportRequested) {
    try {
      return await executeStrictDataPath({
        plan: toolPlan,
        ctx: params.ctx,
        toolsUsed,
        reportRequested: true,
        userMessage: conversation.latestUserMessage,
        conversationTurns: conversation.turns,
        organizationFullNameAr: params.organizationFullNameAr
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Tool execution failed";
      if (!process.env.GEMINI_API_KEY?.trim()) {
        throw new Error(message);
      }
    }
  }
  if (!shouldEnableDataTools(intent) || intent === "workflow") {
    const processResult = executeStrictProcessPath({
      message: conversation.latestUserMessage,
      intent,
      appGuideMarkdown,
      toolsUsed
    });
    if (processResult) {
      return processResult;
    }
  }
  const localGuideAnswer = respondFromAppGuide(conversation.latestUserMessage, appGuideMarkdown, intent);
  const useGemini = shouldEnableDataTools(intent) && (shouldFallbackToGemini({
    message: conversation.latestUserMessage,
    intent,
    reportRequested,
    hasDeterministicPlan: Boolean(toolPlan),
    hasLocalGuideAnswer: Boolean(localGuideAnswer),
    turns: conversation.turns
  }) || intent === "data" || intent === "mixed");
  if (!useGemini) {
    if (localGuideAnswer) {
      return markdownResponse(localGuideAnswer, toolsUsed, LOCAL_ENGINE_MODEL);
    }
    if (toolPlan) {
      return executeStrictDataPath({
        plan: toolPlan,
        ctx: params.ctx,
        toolsUsed,
        reportRequested: false,
        userMessage: conversation.latestUserMessage,
        conversationTurns: conversation.turns,
        organizationFullNameAr: params.organizationFullNameAr
      });
    }
    if (intent === "workflow") {
      return markdownResponse(integrityMarkdown("notDocumented"), toolsUsed, LOCAL_ENGINE_MODEL);
    }
    return markdownResponse(localGuideAnswer || integrityMarkdown("notDocumented"), toolsUsed, LOCAL_ENGINE_MODEL);
  }
  if (!process.env.GEMINI_API_KEY?.trim()) {
    if (toolPlan) {
      return executeStrictDataPath({
        plan: toolPlan,
        ctx: params.ctx,
        toolsUsed,
        reportRequested: false,
        userMessage: conversation.latestUserMessage,
        conversationTurns: conversation.turns,
        organizationFullNameAr: params.organizationFullNameAr
      });
    }
    throw new Error(INTEGRITY_MESSAGES.geminiUnavailable);
  }
  const mode = reportRequested && shouldEnableDataTools(intent) ? "report_engine" : "conversational_manager";
  const systemInstruction = buildAiAdminSystemInstruction({
    organizationFullNameAr: params.organizationFullNameAr,
    appGuideMarkdown,
    intent,
    organizationId: params.ctx.organizationId,
    userRole: params.ctx.userRole,
    memoryTurnCount: conversation.turns.length,
    mode,
    isReportRequest: reportRequested
  });
  const contents = buildContentsFromTurns(conversation.turns);
  const toolResult = await runToolRound({
    contents,
    systemInstruction,
    ctx: params.ctx,
    toolsUsed,
    userMessage: conversation.latestUserMessage,
    conversationTurns: conversation.turns
  });
  if (toolResult.toolOutputs.length === 0 && toolResult.answerMarkdown) {
    return markdownResponse(toolResult.answerMarkdown, toolResult.toolsUsed, AI_ADMIN_MODEL);
  }
  const verified = verifyGeminiToolOutputs({
    toolOutputs: toolResult.toolOutputs,
    toolErrors: toolResult.toolErrors,
    reportRequested
  });
  if (verified) {
    return { ...verified, toolsUsed: toolResult.toolsUsed };
  }
  if (reportRequested && toolResult.toolOutputs.length > 0) {
    const answerHtml = buildReportHtmlFromToolOutputs({
      userMessage: conversation.latestUserMessage,
      conversationTurns: conversation.turns,
      organizationNameAr: params.organizationFullNameAr || "\u0645\u0624\u0633\u0633\u0629 \u062C\u0645\u0627\u0644 \u0627\u0644\u062E\u064A\u0631",
      toolOutputs: toolResult.toolOutputs
    });
    return htmlReportResponse(answerHtml, toolResult.toolsUsed, AI_ADMIN_MODEL);
  }
  if (toolResult.toolOutputs.length > 0) {
    if (toolResult.answerMarkdown) {
      return markdownResponse(toolResult.answerMarkdown, toolResult.toolsUsed, AI_ADMIN_MODEL);
    }
    const primary = toolResult.toolOutputs[0];
    return markdownResponse(
      formatDeterministicToolMarkdown(primary.name, primary.output),
      toolResult.toolsUsed,
      AI_ADMIN_MODEL
    );
  }
  return markdownResponse(
    toolResult.answerMarkdown || integrityMarkdown("expandingSearch"),
    toolResult.toolsUsed,
    AI_ADMIN_MODEL
  );
}

// src/index.ts
if (!(0, import_app3.getApps)().length) {
  (0, import_app3.initializeApp)();
}
var auth = (0, import_auth2.getAuth)();
var aiAdminQuery = (0, import_https.onCall)({ region: "europe-west1" }, async (request) => {
  if (!request.auth?.uid) {
    throw new import_https.HttpsError("unauthenticated", "Authentication is required.");
  }
  const userRecord = await auth.getUser(request.auth.uid);
  const claims = userRecord.customClaims || {};
  const role = String(claims.role || claims.roleId || "");
  const organizationId = String(claims.organizationId || "");
  const isSuperAdmin = claims.isSuperAdmin === true;
  const tokenPermissions = Array.isArray(claims.permissions) ? claims.permissions.filter((value) => typeof value === "string") : [];
  const permissions = mergeEffectivePermissions(role, tokenPermissions);
  if (!canUseAiAdminAssistant(permissions, isSuperAdmin)) {
    throw new import_https.HttpsError("permission-denied", "Missing administrative AI permissions.");
  }
  const payload = request.data || {};
  const hasMessages = Boolean(payload.messages?.length);
  const message = String(payload.message || "").trim();
  if (!hasMessages && message.length < 2) {
    throw new import_https.HttpsError("invalid-argument", "message or messages is required.");
  }
  const requestedOrgId = String(payload.organizationId || organizationId);
  if (!requestedOrgId) {
    throw new import_https.HttpsError("failed-precondition", "organizationId claim is missing.");
  }
  if (!isSuperAdmin && requestedOrgId !== organizationId) {
    throw new import_https.HttpsError("permission-denied", "Cross-organization access is forbidden.");
  }
  try {
    return await runAiAdminQuery({
      message: hasMessages ? void 0 : message,
      messages: payload.messages,
      history: payload.history,
      organizationFullNameAr: process.env.ORGANIZATION_FULL_NAME_AR,
      ctx: {
        organizationId: requestedOrgId,
        userId: request.auth.uid,
        userRole: role
      }
    });
  } catch (error) {
    const messageText = error instanceof Error ? error.message : "AI admin query failed.";
    throw new import_https.HttpsError("internal", messageText);
  }
});
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  aiAdminQuery
});
//# sourceMappingURL=index.js.map
