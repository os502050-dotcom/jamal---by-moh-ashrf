export type AiAdminToolName =
  | 'fetch_beneficiaries'
  | 'fetch_aid_cases'
  | 'fetch_latest_aid_cases_raw'
  | 'fetch_budget_month_report'
  | 'fetch_transactions'
  | 'aggregate_donation_inflows'
  | 'fetch_donor_summary';

export interface AiAdminQueryRequest {
  message?: string;
  /** Full conversation thread (preferred). Last turn should be the latest user message. */
  messages?: AiAdminChatTurn[];
  organizationId?: string;
  /** @deprecated Use `messages` instead. */
  history?: AiAdminChatTurn[];
}

export interface AiAdminChatTurn {
  role: 'user' | 'assistant';
  content: string;
}

export interface AiAdminQueryResponse {
  answerMarkdown: string;
  /** Professional HTML report document when contentType is html */
  answerHtml?: string;
  contentType: 'html' | 'markdown';
  toolsUsed: Array<{ name: string; summary: string }>;
  model: string;
}

export interface AiAdminExecutionContext {
  organizationId: string;
  userId: string;
  userRole: string;
}

export interface BeneficiaryReportRow {
  id: string;
  name: string;
  status: string | null;
  region: string;
  phone: string | null;
  registrationDate: string | null;
  monthlyAidEgp: number | null;
  /** Field researcher / data-entry staff who registered the case in the system. */
  registeredBy?: string | null;
  /** Intermediary / case presenter (الوسيط — مقدّم الحالة). */
  referredBy?: string | null;
}

export interface AidCaseReportRow {
  beneficiaryName: string;
  beneficiaryCode: string | null;
  nationalId: string | null;
  region: string;
  aidAxis: string;
  allAxes: string[];
  requestStatus: string;
  /** Field researcher / staff who registered the beneficiary record. */
  registeredBy: string;
  /** Intermediary / case presenter (مقدّم الحالة — الوسيط). */
  referredBy: string;
  requestedEgp: number;
  approvedEgp: number | null;
  requestDate: string | null;
  caseDescription: string | null;
  /** Populated only when requestStatus is Rejected and a reason exists in Firestore. */
  rejectionReason: string | null;
  /** Internal committee notes when recorded on the aid request. */
  committeeNotes: string | null;
}

export interface AidCasesQueryResult {
  items: AidCaseReportRow[];
  totalMatched: number;
  truncated: boolean;
  limit: number;
  filters: {
    aidAxis: string | null;
    registeredBy: string | null;
    referredBy: string | null;
    status: string | null;
    startDate: string | null;
    endDate: string | null;
  };
  scanNote?: string;
}

/** Latest aid requests for admin exploration — fixed 50 rows, no filters. */
export interface AidCasesRawQueryResult {
  items: AidCaseReportRow[];
  count: number;
  limit: 50;
  scanNote?: string;
}

export interface TransactionReportRow {
  id: string;
  date: string | null;
  type: 'in' | 'out';
  category: string;
  amountEgp: number;
  description: string;
}

export interface DonorSummaryRow {
  donorName: string;
  totalDonationsEgp: number;
  donationCount: number;
  lastDonationDate: string | null;
}

export interface DonationAggregateResult {
  periodLabel: string;
  totalIncomingEgp: number;
  transactionCount: number;
  currency: string;
}

export interface BudgetMonthLineRow {
  category: string;
  type: string;
  description: string;
  amountEgp: number;
  date: string | null;
  programAxis: string | null;
}

export interface BudgetMonthReportResult {
  periodLabel: string;
  year: number;
  month: number;
  budgetEntries: {
    collectionsEgp: number;
    expensesEgp: number;
    paymentsEgp: number;
    reservedEgp: number;
    lineCount: number;
    items: BudgetMonthLineRow[];
  };
  estimates: {
    collectionsEgp: number;
    expensesEgp: number;
    lineCount: number;
  };
  costCenters: Array<{
    nameAr: string;
    limitEgp: number;
    allocatedEgp: number;
    consumedEgp: number;
  }>;
  journal: {
    totalIncomingEgp: number;
    totalOutgoingEgp: number;
    netEgp: number;
    inflowCount: number;
    outflowCount: number;
  };
  aidDisbursements: {
    totalEgp: number;
    requestCount: number;
    items: Array<{
      beneficiaryName: string;
      aidAxis: string;
      amountEgp: number;
      paymentDate: string | null;
      status: string;
    }>;
  };
  combinedTotals: {
    totalCollectionsEgp: number;
    totalExpensesEgp: number;
    totalPaymentsEgp: number;
    totalOutflowsEgp: number;
    netBudgetMovementEgp: number;
  };
  diagnostics: {
    budgetsScanned: number;
    budgetsInMonth: number;
    aidRequestsScanned: number;
    paidAidInMonth: number;
    estimatesInYear: number;
    journalEntriesInMonth: number;
  };
  truncated: boolean;
  scanNote?: string;
}
