import { AI_ADMIN_BRANDING, resolveAdminReportLogoUrl } from './branding';
import { FINANCIAL_APPROVAL_CEILING_EGP, columnLabelAr } from './reportRouting';

export interface AdminReportRow {
  cells: Record<string, string | number>;
  highlightFinancial?: boolean;
}

export interface AdminHtmlReportInput {
  title: string;
  organizationNameAr: string;
  logoUrl?: string;
  generatedAt: string;
  columnKeys: string[];
  rows: AdminReportRow[];
  summary?: Array<{ label: string; value: string }>;
  notes?: string[];
  financialExceptions?: string[];
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatCell(value: string | number | undefined, highlight: boolean): string {
  const text = value === undefined || value === null ? '—' : String(value);
  const safe = escapeHtml(text);
  if (highlight) {
    return `<strong class="financial-exception">${safe}</strong>`;
  }
  return safe;
}

export function buildAdminHtmlReport(input: AdminHtmlReportInput): string {
  const columns = input.columnKeys.length
    ? input.columnKeys
    : Object.keys(input.rows[0]?.cells || { name: '' });

  const headerCells = columns
    .map(key => `<th scope="col">${escapeHtml(columnLabelAr(key))}</th>`)
    .join('');

  const bodyRows =
    input.rows.length === 0
      ? `<tr><td colspan="${Math.max(columns.length, 1)}" class="empty-row">لا توجد بيانات مطابقة للفترة/الفلاتر المحددة.</td></tr>`
      : input.rows
          .map(row => {
            const tds = columns
              .map(key =>
                formatCell(row.cells[key], Boolean(row.highlightFinancial && /amount|egp|مبلغ/i.test(key)))
              )
              .map(cell => `<td>${cell}</td>`)
              .join('');
            return `<tr>${tds}</tr>`;
          })
          .join('');

  const summaryHtml = (input.summary || [])
    .map(
      item =>
        `<p class="summary-line"><span>${escapeHtml(item.label)}:</span> <strong>${escapeHtml(item.value)}</strong></p>`
    )
    .join('');

  const notesHtml = (input.notes || [])
    .map(note => `<p class="report-note">${escapeHtml(note)}</p>`)
    .join('');

  const exceptionsHtml = (input.financialExceptions || []).length
    ? `<div class="financial-alerts">
        <p class="alert-title">⚠ استثناءات إدارية (Administrative Exceptions) — تجاوز ${FINANCIAL_APPROVAL_CEILING_EGP.toLocaleString('ar-EG-u-nu-latn')} ج.م</p>
        <ul>${input.financialExceptions!.map(item => `<li>${escapeHtml(item)}</li>`).join('')}</ul>
      </div>`
    : '';

  const logoUrl = resolveAdminReportLogoUrl(input.logoUrl);
  const orgName = input.organizationNameAr || AI_ADMIN_BRANDING.organizationNameAr;
  const logo = `<img src="${escapeHtml(logoUrl)}" alt="شعار ${escapeHtml(orgName)}" class="report-logo" />`;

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
      <div class="report-date">تاريخ التقرير: ${escapeHtml(input.generatedAt)}</div>
    </div>
  </header>
  <h2 class="report-title">${escapeHtml(input.title)}</h2>
  ${summaryHtml ? `<section class="report-summary">${summaryHtml}</section>` : ''}
  <table class="report-table">
    <thead><tr>${headerCells}</tr></thead>
    <tbody>${bodyRows}</tbody>
  </table>
  ${notesHtml ? `<section class="report-notes">${notesHtml}</section>` : ''}
  ${exceptionsHtml}
  <footer class="report-footer">Prepared by: AI Administrative Assistant - Gamal El-Kheir</footer>
</div>`;
}
