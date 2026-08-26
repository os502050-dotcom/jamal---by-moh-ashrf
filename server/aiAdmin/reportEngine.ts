import { resolveAdminReportLogoUrl } from '../../shared/ai-admin/branding';
import type { AdminReportRow } from '../../shared/ai-admin/htmlReportBuilder';
import { buildAdminHtmlReport } from '../../shared/ai-admin/htmlReportBuilder';
import {
  columnLabelAr,
  exceedsFinancialCeiling,
  parseRequestedColumns
} from '../../shared/ai-admin/reportRouting';
import { isAidCaseReportBypass } from '../../shared/ai-admin/reportBypass';
import { normalizeArabicText } from '../../shared/ai-admin/textUtils';
import type { AiAdminChatTurn, AiAdminToolName } from '../../shared/ai-admin/types';

const DEFAULT_COLUMNS: Partial<Record<AiAdminToolName, string[]>> = {
  fetch_aid_cases: ['beneficiaryName', 'aidAxis', 'requestStatus', 'requestedEgp', 'requestDate', 'referredBy', 'registeredBy', 'rejectionReason', 'committeeNotes'],
  fetch_latest_aid_cases_raw: ['beneficiaryName', 'aidAxis', 'requestStatus', 'requestedEgp', 'requestDate', 'referredBy', 'registeredBy', 'rejectionReason', 'committeeNotes'],
  fetch_beneficiaries: ['name', 'status', 'region', 'referredBy', 'registeredBy', 'registrationDate'],
  fetch_budget_month_report: ['category', 'type', 'description', 'amountEgp', 'date', 'programAxis'],
  fetch_transactions: ['date', 'category', 'type', 'amountEgp', 'description'],
  fetch_donor_summary: ['donorName', 'totalDonationsEgp', 'donationCount', 'lastDonationDate'],
  aggregate_donation_inflows: ['periodLabel', 'totalIncomingEgp', 'transactionCount']
};

function deriveReportTitle(message: string, primaryTool?: string): string {
  if (/ميزان/i.test(message)) return 'تقرير الميزانية';
  if (/مستفيد/i.test(message)) return 'تقرير المستفيدين';
  if (/تبرع|متبرع/i.test(message)) return 'تقرير التبرعات';
  if (/معامل|صرف|حركات/i.test(message)) return 'تقرير الحركات المالية';
  if (/محور|حالات/i.test(message)) return 'تقرير حالات المساعدة';
  if (primaryTool === 'fetch_budget_month_report') return 'تقرير الميزانية الشهرية';
  return 'تقرير إداري';
}

function resolveRecordField(record: Record<string, unknown>, key: string): unknown {
  if (key === 'rowIndex') return undefined;
  const direct = record[key];
  if (direct !== undefined && direct !== null && direct !== '') return direct;

  const aliases: Record<string, string[]> = {
    name: ['beneficiaryName', 'name', 'fullName'],
    beneficiaryName: ['beneficiaryName', 'name'],
    amountEgp: ['requestedEgp', 'approvedEgp', 'amountEgp'],
    caseDescription: ['caseDescription', 'description'],
    description: ['caseDescription', 'description'],
    rejectionReason: ['rejectionReason'],
    committeeNotes: ['committeeNotes']
  };

  for (const alt of aliases[key] || []) {
    const value = record[alt];
    if (value !== undefined && value !== null && value !== '') return value;
  }

  return undefined;
}

function rowFromRecord(record: Record<string, unknown>, keys: string[]): AdminReportRow {
  const cells: Record<string, string | number> = {};
  let highlightFinancial = false;

  for (const key of keys) {
    if (key === 'rowIndex') continue;
    const raw = resolveRecordField(record, key);
    if (typeof raw === 'number') {
      cells[key] = raw;
      if (/amount|egp|total|requested|approved|donation/i.test(key) && exceedsFinancialCeiling(raw)) {
        highlightFinancial = true;
      }
    } else if (Array.isArray(raw)) {
      cells[key] = raw.join(' — ');
    } else if (raw !== undefined && raw !== null) {
      cells[key] = String(raw);
    } else {
      cells[key] = '—';
    }
  }

  return { cells, highlightFinancial };
}

function flattenToolOutput(
  toolName: AiAdminToolName,
  output: unknown,
  displayKeys?: string[]
): { rows: AdminReportRow[]; summary: Array<{ label: string; value: string }>; notes: string[] } {
  const summary: Array<{ label: string; value: string }> = [];
  const notes: string[] = [];
  const rows: AdminReportRow[] = [];

  if (!output || typeof output !== 'object') {
    return { rows, summary, notes };
  }

  const record = output as Record<string, unknown>;

  if (toolName === 'fetch_budget_month_report') {
    const periodLabel = String(record.periodLabel || '');
    summary.push(
      { label: 'الفترة', value: periodLabel },
      { label: 'إجمالي التحصيل', value: `${(record.combinedTotals as any)?.totalCollectionsEgp ?? 0} ج.م` },
      { label: 'إجمالي المصروفات', value: `${(record.combinedTotals as any)?.totalExpensesEgp ?? 0} ج.م` },
      { label: 'صافي الحركة', value: `${(record.combinedTotals as any)?.netBudgetMovementEgp ?? 0} ج.م` }
    );
    if (typeof record.scanNote === 'string') notes.push(record.scanNote);

    const budgetItems = (record.budgetEntries as any)?.items;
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
            DEFAULT_COLUMNS.fetch_budget_month_report!
          )
        );
      }
    }

    const aidItems = (record.aidDisbursements as any)?.items;
    if (Array.isArray(aidItems)) {
      for (const item of aidItems) {
        rows.push(
          rowFromRecord(
            {
              category: 'Expense',
              type: 'صرف مساعدة',
              description: item.beneficiaryName,
              amountEgp: item.amountEgp,
              date: item.paymentDate,
              programAxis: item.aidAxis
            },
            DEFAULT_COLUMNS.fetch_budget_month_report!
          )
        );
      }
    }

    return { rows, summary, notes };
  }

  if (toolName === 'aggregate_donation_inflows') {
    summary.push(
      { label: 'الفترة', value: String(record.periodLabel || '') },
      { label: 'إجمالي التبرعات', value: `${record.totalIncomingEgp ?? 0} ج.م` },
      { label: 'عدد المعاملات', value: String(record.transactionCount ?? 0) }
    );
    rows.push(
      rowFromRecord(
        {
          periodLabel: record.periodLabel,
          totalIncomingEgp: record.totalIncomingEgp,
          transactionCount: record.transactionCount
        },
        DEFAULT_COLUMNS.aggregate_donation_inflows!
      )
    );
    return { rows, summary, notes };
  }

  const items = Array.isArray(record.items) ? record.items : [];
  const defaultKeys = DEFAULT_COLUMNS[toolName] || Object.keys((items[0] as object) || { name: '—' });
  const keys = displayKeys || defaultKeys;

  for (const item of items) {
    if (item && typeof item === 'object') {
      rows.push(rowFromRecord(item as Record<string, unknown>, keys));
    }
  }

  if (typeof record.totalMatched === 'number') {
    const displayedCount = items.length;
    if (record.truncated === true && record.totalMatched > displayedCount) {
      summary.push({ label: 'إجمالي الحالات المطابقة', value: String(record.totalMatched) });
      summary.push({ label: 'معروض في الجدول', value: String(displayedCount) });
    } else {
      summary.push({ label: 'إجمالي النتائج', value: String(record.totalMatched) });
    }
  } else if (typeof record.count === 'number') {
    summary.push({ label: 'إجمالي النتائج', value: String(record.count) });
  }
  const filters = record.filters as Record<string, unknown> | undefined;
  if (filters && typeof filters === 'object') {
    if (typeof filters.aidAxis === 'string' && filters.aidAxis) {
      summary.push({ label: 'محور المساعدة', value: filters.aidAxis });
    }
    if (typeof filters.referredBy === 'string' && filters.referredBy) {
      summary.push({ label: 'مقدّم الحالة (الوسيط)', value: filters.referredBy });
    }
    if (typeof filters.registeredBy === 'string' && filters.registeredBy) {
      summary.push({ label: 'الموظف المسجل', value: filters.registeredBy });
    }
    if (typeof filters.startDate === 'string' && filters.startDate) {
      summary.push({ label: 'من تاريخ', value: filters.startDate });
    }
    if (typeof filters.endDate === 'string' && filters.endDate) {
      summary.push({ label: 'إلى تاريخ', value: filters.endDate });
    }
  }
  if (typeof record.scanNote === 'string') notes.push(record.scanNote);
  if (record.truncated === true) {
    const totalMatched = typeof record.totalMatched === 'number' ? record.totalMatched : items.length;
    const displayedCount = items.length;
    notes.push(
      `تم عرض ${displayedCount} من أصل ${totalMatched} حالة مطابقة — الحد الأقصى للصفوف في التقرير ${String(record.limit ?? displayedCount)}.`
    );
  }

  return { rows, summary, notes };
}

function shouldSortByCaseSubmitter(message: string): boolean {
  return /ابجد|أبجد|alphabet|بحسب\s*(?:مقدم|مقدّم)|مصنف(?:ين)?\s*(?:ابجد)?(?:يا)?\s*بحسب\s*(?:مقدم|مقدّم)/i.test(message);
}

function sortAidCaseItems(items: unknown[], userMessage: string): unknown[] {
  if (!shouldSortByCaseSubmitter(userMessage)) return items;
  return [...items].sort((left, right) => {
    const a = (left && typeof left === 'object' ? left : {}) as Record<string, unknown>;
    const b = (right && typeof right === 'object' ? right : {}) as Record<string, unknown>;
    const bySubmitter = normalizeArabicText(String(a.referredBy || '')).localeCompare(
      normalizeArabicText(String(b.referredBy || '')),
      'ar'
    );
    if (bySubmitter !== 0) return bySubmitter;
    return normalizeArabicText(String(a.beneficiaryName || '')).localeCompare(
      normalizeArabicText(String(b.beneficiaryName || '')),
      'ar'
    );
  });
}

function applyToolOutputOrdering(
  toolName: AiAdminToolName,
  output: unknown,
  userMessage: string
): unknown {
  if (
    (toolName !== 'fetch_aid_cases' && toolName !== 'fetch_latest_aid_cases_raw') ||
    !output ||
    typeof output !== 'object'
  ) {
    return output;
  }
  const record = output as Record<string, unknown>;
  if (!Array.isArray(record.items)) return output;
  return { ...record, items: sortAidCaseItems(record.items, userMessage) };
}

export function buildReportHtmlFromToolOutputs(params: {
  userMessage: string;
  conversationTurns: AiAdminChatTurn[];
  organizationNameAr: string;
  logoUrl?: string;
  toolOutputs: Array<{ name: AiAdminToolName; output: unknown }>;
}): string {
  const primaryTool = params.toolOutputs[0]?.name;
  const title = deriveReportTitle(params.userMessage, primaryTool);
  const requestedColumns = parseRequestedColumns(params.conversationTurns);
  const defaultKeys =
    (primaryTool && DEFAULT_COLUMNS[primaryTool]) ||
    requestedColumns ||
    ['name', 'status', 'amountEgp', 'date'];
  const columnKeys = requestedColumns || defaultKeys;

  const allRows: AdminReportRow[] = [];
  const summary: Array<{ label: string; value: string }> = [];
  const notes: string[] = [];
  const financialExceptions: string[] = [];

  for (const entry of params.toolOutputs) {
    const orderedOutput = applyToolOutputOrdering(entry.name, entry.output, params.userMessage);
    const flattened = flattenToolOutput(entry.name, orderedOutput, columnKeys);
    allRows.push(...flattened.rows);
    summary.push(...flattened.summary);
    notes.push(...flattened.notes);

    if (flattened.rows.length === 0 && orderedOutput && typeof orderedOutput === 'object') {
      const filters = (orderedOutput as Record<string, unknown>).filters as Record<string, unknown> | undefined;
      if (filters?.referredBy && typeof filters.referredBy === 'string') {
        notes.push(
          `تلميح: تم تطبيق فلتر مقدّم الحالة (الوسيط) «${filters.referredBy}» — إن لم يكن مقصوداً أعد الطلب بدون ذكر اسم محدد.`
        );
      } else if (filters?.registeredBy && typeof filters.registeredBy === 'string') {
        notes.push(
          `تلميح: تم تطبيق فلتر الموظف المسجل «${filters.registeredBy}» — إن لم يكن مقصوداً أعد الطلب بدون ذكر مسجل محدد.`
        );
      }
    }
  }

  if (columnKeys.includes('rowIndex')) {
    allRows.forEach((row, index) => {
      row.cells.rowIndex = index + 1;
    });
  }

  for (const row of allRows) {
    if (!row.highlightFinancial) continue;
    const amountKey = columnKeys.find(key => /amount|egp|requested|approved|total/i.test(key));
    const label = amountKey ? row.cells[amountKey] : '';
    const name = row.cells.beneficiaryName || row.cells.name || row.cells.description || 'بند';
    financialExceptions.push(
      `${name}: ${label} ج.م — استثناء إداري (Administrative Exception) — يتطلب اعتماد المدير التنفيذي (>120,000 ج.م)`
    );
  }

  if (requestedColumns?.length) {
    notes.unshift(`الأعمدة المختارة: ${requestedColumns.map(columnLabelAr).join('، ')}`);
  }

  if (
    primaryTool === 'fetch_latest_aid_cases_raw' &&
    isAidCaseReportBypass(params.userMessage, params.userMessage)
  ) {
    notes.unshift(
      'تم جلب آخر 50 حالة خام بدون فلاتر Firestore — أي محور/تاريخ/مقدّم حالة مذكور في الطلب يُطبَّق في التحليل وليس على الاستعلام.'
    );
  }

  return buildAdminHtmlReport({
    title,
    organizationNameAr: params.organizationNameAr,
    logoUrl: resolveAdminReportLogoUrl(params.logoUrl),
    generatedAt: new Date().toLocaleDateString('ar-EG-u-nu-latn', {
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    }),
    columnKeys,
    rows: allRows,
    summary,
    notes,
    financialExceptions
  });
}
