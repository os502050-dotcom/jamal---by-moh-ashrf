import type { AiAdminToolName } from '../../shared/ai-admin/types';
import { isRejectedAidStatus } from '../../shared/ai-admin/aidCaseFields';
import { emptyDataResponseMarkdown, isToolOutputEmpty } from '../../shared/ai-admin/integrityProtocol';

function formatAidCaseLine(item: Record<string, unknown>): string {
  const name = String(item.beneficiaryName || '—');
  const axis = String(item.aidAxis || '—');
  const status = String(item.requestStatus || '—');
  const amount = item.requestedEgp ?? '—';
  const parts = [`- **${name}** — ${axis} — ${status} — ${amount} ج.م`];

  if (isRejectedAidStatus(status)) {
    const rejectionReason =
      typeof item.rejectionReason === 'string' && item.rejectionReason.trim()
        ? item.rejectionReason.trim()
        : null;
    if (rejectionReason) {
      parts.push(`  - **سبب الرفض (من السجل):** ${rejectionReason}`);
    }
  }

  const committeeNotes =
    typeof item.committeeNotes === 'string' && item.committeeNotes.trim()
      ? item.committeeNotes.trim()
      : null;
  if (committeeNotes) {
    parts.push(`  - **ملاحظات اللجنة:** ${committeeNotes}`);
  }

  return parts.join('\n');
}

export function formatDeterministicToolMarkdown(toolName: AiAdminToolName, output: unknown): string {
  if (isToolOutputEmpty(toolName, output)) {
    return emptyDataResponseMarkdown({ reportRequested: false, toolOutput: output });
  }

  const record = output as Record<string, unknown>;

  if (toolName === 'fetch_beneficiaries') {
    const items = Array.isArray(record.items) ? record.items : [];
    const total = typeof record.totalMatched === 'number' ? record.totalMatched : items.length;
    const lines = items
      .slice(0, 10)
      .map((item: any) => `- **${item.name || '—'}** — ${item.region || '—'} — ${item.status || '—'}`)
      .join('\n');
    return (
      `**المستفيدون:** ${total} سجل.\n\n${lines}` +
      (items.length > 10 ? `\n\n… و${items.length - 10} سجل إضافي (حد العرض).` : '')
    );
  }

  if (toolName === 'fetch_aid_cases' || toolName === 'fetch_latest_aid_cases_raw') {
    const items = Array.isArray(record.items) ? record.items : [];
    const total =
      typeof record.totalMatched === 'number'
        ? record.totalMatched
        : typeof record.count === 'number'
          ? record.count
          : items.length;
    const lines = items
      .slice(0, 10)
      .map(item =>
        item && typeof item === 'object' ? formatAidCaseLine(item as Record<string, unknown>) : '- —'
      )
      .join('\n');
    const heading =
      toolName === 'fetch_latest_aid_cases_raw'
        ? `**آخر حالات المساعدة (استكشاف — ${total}):**`
        : `**حالات المساعدة:** ${total}.`;
    return `${heading}\n\n${lines}`;
  }

  if (toolName === 'fetch_budget_month_report') {
    const period = String(record.periodLabel || '');
    const totals = record.combinedTotals as Record<string, number> | undefined;
    return (
      `**ميزانية ${period}**\n\n` +
      `- التحصيل: **${totals?.totalCollectionsEgp ?? 0}** ج.م\n` +
      `- المصروفات: **${totals?.totalExpensesEgp ?? 0}** ج.م\n` +
      `- الصافي: **${totals?.netBudgetMovementEgp ?? 0}** ج.م`
    );
  }

  if (toolName === 'fetch_donor_summary') {
    const items = Array.isArray(record.items) ? record.items : [];
    const lines = items
      .slice(0, 8)
      .map((item: any) => `- **${item.donorName}** — ${item.totalDonationsEgp} ج.م`)
      .join('\n');
    return `**المتبرعون**\n\n${lines}`;
  }

  if (toolName === 'aggregate_donation_inflows') {
    return (
      `**تبرعات ${record.periodLabel}**\n\n` +
      `- الإجمالي: **${record.totalIncomingEgp ?? 0}** ج.م\n` +
      `- المعاملات: **${record.transactionCount ?? 0}**`
    );
  }

  if (toolName === 'fetch_transactions') {
    const items = Array.isArray(record.items) ? record.items : [];
    const lines = items
      .slice(0, 8)
      .map((item: any) => `- ${item.date || '—'} — ${item.category} — ${item.amountEgp} ج.م`)
      .join('\n');
    return `**الحركات**\n\n${lines}`;
  }

  return emptyDataResponseMarkdown({ reportRequested: false, toolOutput: output });
}
