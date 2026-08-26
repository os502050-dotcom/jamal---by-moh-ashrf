import { Type, type FunctionDeclaration } from '@google/genai';
import type { AiAdminToolName } from './types';

const MAX_QUERY_LIMIT = 50;

const DATA_TOOL_PREAMBLE =
  'DATA TOOL ONLY — call when the user asks for live operational numbers, lists, or reports from Firestore. ' +
  'Do NOT call for how-to questions, role permissions, or workflow guidance (use app_guide.md instead). ' +
  'All queries are scoped to the authenticated user organizationId.';

export const AI_ADMIN_TOOL_DEFINITIONS: FunctionDeclaration[] = [
  {
    name: 'fetch_beneficiaries',
    description:
      `${DATA_TOOL_PREAMBLE} Fetch beneficiaries (organizations/{orgId}/beneficiaries). ` +
      'Use for beneficiary counts, regional lists, registry status, filtering by case presenter (referredBy), or field staff (registeredBy).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        region: {
          type: Type.STRING,
          description:
            'Optional region filter (matches province, city, or neighborhood — e.g. "الدقي", "Dokki", "الدقهلية").'
        },
        status: {
          type: Type.STRING,
          description: 'Optional workflow status filter (e.g. "تم الصرف", "قيد المراجعة").'
        },
        registeredBy: {
          type: Type.STRING,
          description:
            'Optional partial match on beneficiary.registeredBy (الموظف المسجل / الباحث الميداني), e.g. "محمود صلاح".'
        },
        referredBy: {
          type: Type.STRING,
          description:
            'Optional partial match on beneficiary.referredBy (مقدّم الحالة / الوسيط), e.g. "أحمد علي".'
        },
        limit: {
          type: Type.INTEGER,
          description: `Maximum rows to return (1-${MAX_QUERY_LIMIT}, default 25).`
        }
      }
    }
  },
  {
    name: 'fetch_aid_cases',
    description:
      `${DATA_TOOL_PREAMBLE} Fetch aid requests joined with beneficiary data (aidRequests + beneficiaries). ` +
      'Use for axis reports, quarterly/period reports (startDate/endDate), rejection audits, cases by presenter (referredBy), field staff (registeredBy), or request status.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        aidAxis: {
          type: Type.STRING,
          description:
            'Support axis filter — e.g. "الدخل الثابت", "الغارمين", "العلاج". Matches aidCategory and aidItems.type.'
        },
        registeredBy: {
          type: Type.STRING,
          description:
            'Partial match on beneficiary.registeredBy (الموظف المسجل / الباحث), e.g. "محمود صلاح".'
        },
        referredBy: {
          type: Type.STRING,
          description:
            'Partial match on beneficiary.referredBy (مقدّم الحالة / الوسيط), e.g. "أحمد علي".'
        },
        status: {
          type: Type.STRING,
          description: 'Optional aid request status filter (Paid, Pending, Approved, etc.).'
        },
        startDate: {
          type: Type.STRING,
          description: 'Optional ISO date (YYYY-MM-DD) lower bound on aidRequests.createdAt (inclusive).'
        },
        endDate: {
          type: Type.STRING,
          description: 'Optional ISO date (YYYY-MM-DD) upper bound on aidRequests.createdAt (inclusive).'
        },
        limit: {
          type: Type.INTEGER,
          description: `Maximum rows to return (1-${MAX_QUERY_LIMIT}, default 25).`
        }
      }
    }
  },
  {
    name: 'fetch_latest_aid_cases_raw',
    description:
      `${DATA_TOOL_PREAMBLE} ADMIN EXPLORATION ONLY — returns the latest 50 aid requests (aidRequests) ordered by createdAt descending. ` +
      'No filters, no query constraints, and no parameters. Use when the user wants a quick snapshot of recent cases without specifying region, delegate, axis, or date. ' +
      'Do NOT use for filtered or quarterly reports (use fetch_aid_cases instead).',
    parameters: {
      type: Type.OBJECT,
      properties: {}
    }
  },
  {
    name: 'fetch_budget_month_report',
    description:
      `${DATA_TOOL_PREAMBLE} Combined monthly budget & cashflow report for a calendar month. ` +
      'Pulls budget line items (budgets), estimates (budgetEstimates), cost centers, and journal inflows/outflows in ONE call. ' +
      'Use for questions like "تقرير الميزانية في مايو 2026" or "تأكد من الميزانية". Prefer this over multiple separate tools.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        year: {
          type: Type.INTEGER,
          description: 'Calendar year (e.g. 2026). Defaults to current year.'
        },
        month: {
          type: Type.INTEGER,
          description: 'Calendar month 1-12 (5 = May / مايو). Defaults to current month.'
        },
        limit: {
          type: Type.INTEGER,
          description: `Maximum budget line rows (1-${MAX_QUERY_LIMIT}, default 30).`
        }
      }
    }
  },
  {
    name: 'fetch_transactions',
    description:
      `${DATA_TOOL_PREAMBLE} Fetch journal transactions (organizations/{orgId}/journal_transactions). ` +
      'type "in" = DONATION_INFLOW; type "out" = AID_PAYOUT, PAYROLL, ADMIN_EXPENSE, BUDGET_TRANSFER.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        type: {
          type: Type.STRING,
          description: 'Flow direction: "in" for incoming donations, "out" for outgoing disbursements/expenses.'
        },
        category: {
          type: Type.STRING,
          description: 'Optional transaction type or category substring (e.g. DONATION_INFLOW, AID_PAYOUT).'
        },
        startDate: {
          type: Type.STRING,
          description: 'Optional ISO date (YYYY-MM-DD) lower bound (inclusive).'
        },
        endDate: {
          type: Type.STRING,
          description: 'Optional ISO date (YYYY-MM-DD) upper bound (inclusive).'
        },
        limit: {
          type: Type.INTEGER,
          description: `Maximum rows to return (1-${MAX_QUERY_LIMIT}, default 25).`
        }
      }
    }
  },
  {
    name: 'aggregate_donation_inflows',
    description:
      `${DATA_TOOL_PREAMBLE} Sum DONATION_INFLOW journal entries for a calendar month (donation totals).`,
    parameters: {
      type: Type.OBJECT,
      properties: {
        year: {
          type: Type.INTEGER,
          description: 'Calendar year (e.g. 2026). Defaults to current year.'
        },
        month: {
          type: Type.INTEGER,
          description: 'Calendar month 1-12. Defaults to current month.'
        }
      }
    }
  },
  {
    name: 'fetch_donor_summary',
    description:
      `${DATA_TOOL_PREAMBLE} Summarize donors from DONATION_INFLOW transactions (name parsed from description).`,
    parameters: {
      type: Type.OBJECT,
      properties: {
        limit: {
          type: Type.INTEGER,
          description: `Maximum donor rows (1-${MAX_QUERY_LIMIT}, default 20).`
        },
        startDate: {
          type: Type.STRING,
          description: 'Optional ISO date (YYYY-MM-DD) lower bound.'
        },
        endDate: {
          type: Type.STRING,
          description: 'Optional ISO date (YYYY-MM-DD) upper bound.'
        }
      }
    }
  }
];

export const AI_ADMIN_TOOL_NAMES = AI_ADMIN_TOOL_DEFINITIONS.map(
  tool => tool.name as AiAdminToolName
);

export const AI_ADMIN_MAX_QUERY_LIMIT = MAX_QUERY_LIMIT;
export const AI_ADMIN_REPORT_MAX_ROWS = 500;
