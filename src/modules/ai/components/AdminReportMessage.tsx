import * as React from 'react';
import { Download, Loader2, Printer } from 'lucide-react';
import { toast } from 'sonner';
import { exportAdminReportPdf } from '../utils/exportAdminReportPdf';

export interface AdminReportMessageProps {
  html: string;
  reportTitle?: string;
}

const PRINT_BODY_CLASS = 'admin-ai-print-active';

export function AdminReportMessage({ html, reportTitle }: AdminReportMessageProps) {
  const containerRef = React.useRef<HTMLDivElement>(null);
  const [pdfLoading, setPdfLoading] = React.useState(false);

  const handlePrint = () => {
    const node = containerRef.current;
    if (!node) return;

    document.body.classList.add(PRINT_BODY_CLASS);
    node.classList.add('print-ready-active');

    const cleanup = () => {
      document.body.classList.remove(PRINT_BODY_CLASS);
      node.classList.remove('print-ready-active');
      window.removeEventListener('afterprint', cleanup);
    };

    window.addEventListener('afterprint', cleanup);
    window.print();
    window.setTimeout(cleanup, 1000);
  };

  const handleDownloadPdf = async () => {
    const node = containerRef.current;
    if (!node || pdfLoading) return;

    setPdfLoading(true);
    try {
      const safeTitle = (reportTitle || 'admin-report')
        .replace(/[^\w\u0600-\u06FF\s-]/g, '')
        .trim()
        .replace(/\s+/g, '-')
        .slice(0, 60);
      await exportAdminReportPdf(node, `${safeTitle || 'admin-report'}.pdf`);
      toast.success('تم تحميل التقرير بصيغة PDF');
    } catch {
      toast.error('تعذر تصدير PDF — حاول الطباعة أو أعد المحاولة');
    } finally {
      setPdfLoading(false);
    }
  };

  return (
    <div className="admin-report-shell">
      <div className="admin-report-print-bar mb-3 flex flex-wrap justify-end gap-2">
        <button
          type="button"
          onClick={handlePrint}
          className="admin-report-print-btn inline-flex items-center gap-2 rounded-xl bg-slate-900 px-3 py-2 text-[11px] font-black text-white shadow-sm transition hover:bg-slate-800"
        >
          <Printer className="h-4 w-4" />
          طباعة
        </button>
        <button
          type="button"
          onClick={() => void handleDownloadPdf()}
          disabled={pdfLoading}
          className="admin-report-pdf-btn inline-flex items-center gap-2 rounded-xl border border-emerald-200 bg-white px-3 py-2 text-[11px] font-black text-emerald-800 shadow-sm transition hover:bg-emerald-50 disabled:opacity-60"
        >
          {pdfLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
          تحميل PDF
        </button>
      </div>
      <div
        ref={containerRef}
        className="admin-report-viewport print-ready overflow-x-auto rounded-xl border border-slate-200 bg-white"
        dangerouslySetInnerHTML={{ __html: html }}
      />
    </div>
  );
}

export function isHtmlReportContent(content: string, contentType?: string): boolean {
  if (contentType === 'html') return true;
  const trimmed = content.trim().toLowerCase();
  return trimmed.startsWith('<div class="admin-ai-report"') || trimmed.includes('class="admin-ai-report');
}

export function extractReportTitleFromHtml(html: string): string | undefined {
  const match = html.match(/class="report-title"[^>]*>([^<]+)</i);
  return match?.[1]?.trim();
}
