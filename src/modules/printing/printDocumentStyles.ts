/** Inline print CSS for A4 government-style popup windows — mirrors src/PrintStyles.css */
export const PRINT_DOCUMENT_STYLES = `
  @import url('https://fonts.googleapis.com/css2?family=Noto+Sans+Arabic:wght@400;600;700;800;900&display=swap');

  @page {
    size: A4 portrait;
    margin: 20mm 15mm 20mm 15mm;
  }
  @page {
    margin-top: 0;
    margin-bottom: 0;
  }

  html, body {
    margin: 0;
    padding: 0;
    background: #ffffff !important;
    color: #000000 !important;
    font-family: "Noto Sans Arabic", "Cairo", sans-serif !important;
    font-size: 10.5pt;
    line-height: 1.5;
    direction: rtl;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }

  a, a:visited { color: #000 !important; text-decoration: none !important; }
  a[href]::after, a[href]::before { content: none !important; }

  .print-a4-frame {
    width: 100%;
    max-width: 210mm;
    margin: 0 auto;
    padding: 20mm 0 18mm;
    box-sizing: border-box;
    position: relative;
    background: #fff;
    color: #000;
  }

  .print-header-official {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 12px;
    border-bottom: 2.5px solid #000;
    padding-bottom: 8px;
    margin-bottom: 14px;
    page-break-after: avoid;
    break-after: avoid;
    page-break-inside: avoid;
    break-inside: avoid;
  }

  .print-header-brand {
    display: flex;
    align-items: center;
    gap: 10px;
    flex: 1;
    min-width: 0;
  }

  .print-header-logo {
    width: 40px;
    height: 40px;
    max-width: 40px;
    max-height: 40px;
    object-fit: contain;
    flex-shrink: 0;
    display: block;
  }

  .print-header-official h1 {
    font-size: 10.5pt;
    font-weight: 900;
    margin: 0;
    line-height: 1.4;
    color: #000;
  }

  .print-header-dates {
    flex-shrink: 0;
    max-width: 38%;
    text-align: left;
    font-size: 8.5pt;
    font-weight: 700;
    color: #111827;
    line-height: 1.5;
  }

  .print-header-dates p {
    margin: 0;
  }

  .print-file-badge {
    display: inline-block;
    background: #f3f4f6;
    border: 1px solid #000;
    border-radius: 6px;
    padding: 3px 8px;
    font-size: 8pt;
    font-weight: 900;
    margin-bottom: 4px;
  }

  .print-title-block {
    text-align: center;
    margin-bottom: 16px;
    page-break-after: avoid;
    break-after: avoid;
  }

  .print-title-block h2 {
    font-size: 13pt;
    font-weight: 900;
    color: #000;
    text-decoration: underline;
    text-underline-offset: 6px;
    margin: 0 0 6px;
  }

  .print-title-block p {
    font-size: 9pt;
    font-weight: 700;
    color: #374151;
    margin: 0;
  }

  .print-watermark {
    position: absolute;
    top: 50%;
    left: 50%;
    transform: translate(-50%, -50%) rotate(-25deg);
    font-size: 26pt;
    font-weight: 900;
    color: rgba(0, 0, 0, 0.04);
    pointer-events: none;
    z-index: 0;
    text-align: center;
    max-width: 85%;
    line-height: 1.25;
  }

  .print-watermark-sub {
    display: block;
    font-size: 10pt;
    letter-spacing: 0.08em;
    margin-top: 6px;
  }

  table { width: 100%; border-collapse: collapse; }
  thead { display: table-header-group; }
  tr { page-break-inside: avoid; break-inside: avoid; }

  .print-table th,
  .print-table td {
    border: 1px solid #374151;
    padding: 8px 10px;
    text-align: right;
    vertical-align: middle;
    font-size: 9.5pt;
    color: #000;
  }

  .print-table th {
    background: #f3f4f6;
    font-weight: 800;
    color: #000;
  }

  .print-identity-row {
    display: flex;
    gap: 14px;
    align-items: stretch;
    margin-bottom: 16px;
    page-break-inside: avoid;
    break-inside: avoid;
  }

  .print-photo-box {
    flex-shrink: 0;
    width: 32mm;
    min-height: 40mm;
    border: 2px solid #000;
    background: #fafafa;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    overflow: hidden;
    text-align: center;
  }

  .print-photo-box img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
  }

  .print-photo-placeholder {
    font-size: 28pt;
    font-weight: 900;
    color: #374151;
    line-height: 1;
  }

  .print-photo-caption {
    font-size: 7pt;
    font-weight: 800;
    color: #374151;
    margin-top: 4px;
    padding: 0 4px;
  }

  .print-identity-table {
    flex: 1;
    min-width: 0;
  }

  .print-identity-table .print-table th {
    width: 28%;
  }

  .print-narrative-block,
  .print-signature-block,
  .print-avoid-split {
    page-break-inside: avoid;
    break-inside: avoid;
  }

  .print-narrative-block {
    border: 1px solid #374151;
    border-radius: 8px;
    padding: 12px 14px;
    margin-bottom: 16px;
    background: #fafafa;
  }

  .print-narrative-block h4 {
    font-size: 9.5pt;
    font-weight: 900;
    color: #000;
    margin: 0 0 8px;
    text-decoration: underline;
    page-break-after: avoid;
    break-after: avoid;
  }

  .print-narrative-block p {
    font-size: 9.5pt;
    color: #111827;
    line-height: 1.7;
    margin: 0;
    text-align: justify;
  }

  .print-signature-intro {
    font-size: 9pt;
    font-weight: 900;
    margin: 0 0 16px;
  }

  .print-signature-grid {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 12px;
    text-align: center;
    font-size: 9pt;
  }

  .print-signature-grid span { font-weight: 800; color: #000; text-decoration: underline; }
  .print-signature-grid p { color: #374151; font-size: 8pt; font-weight: 700; margin: 4px 0 0; }
  .print-signature-name {
    font-size: 9pt;
    font-weight: 900;
    color: #111827;
    margin: 6px 0 2px;
    text-decoration: none;
  }
  .print-signature-col { padding-top: 24px; }
  .print-signature-visual img { max-height: 52px; width: auto; object-fit: contain; }
  .print-signature-typed { font-family: 'Segoe Script', 'Traditional Arabic', cursive; color: #047857; }
  .print-signature-image { max-height: 52px; width: auto; object-fit: contain; }
  .print-signature-placeholder { color: #9ca3af; letter-spacing: 2px; }

  .print-photo-initial {
    font-size: 28pt;
    font-weight: 900;
    color: #374151;
    line-height: 1;
  }

  .print-ltr { direction: ltr; unicode-bidi: embed; }
  .print-tabular-nums { font-variant-numeric: tabular-nums; }

  .print-footer-fixed {
    position: fixed;
    bottom: 0;
    left: 0;
    right: 0;
    display: flex;
    justify-content: space-between;
    align-items: center;
    border-top: 1px solid #374151;
    padding-top: 4px;
    font-size: 8pt;
    font-weight: 700;
    color: #374151;
    background: #fff;
  }

  .print-page-number::after { content: "صفحة " counter(page); }
  .print-total-pages::after { content: " من " counter(pages); }

  h1, h2, h3, .section-header {
    page-break-after: avoid;
    break-after: avoid;
    color: #000;
  }

  .no-print { display: none !important; }
`;

export function absolutizePrintAssetUrls(html: string): string {
  const origin = window.location.origin;
  return html.replace(/(\s(?:src|href)=["'])(\/[^"']*)/g, `$1${origin}$2`);
}

export function openGovernmentPrintWindow(contentHtml: string, title: string, organizationFullName: string): void {
  const printWindow = window.open('', '_blank');
  if (!printWindow) {
    throw new Error('POPUP_BLOCKED');
  }

  const resolvedHtml = absolutizePrintAssetUrls(contentHtml);

  printWindow.document.write(`
    <html dir="rtl" lang="ar">
      <head>
        <meta charset="utf-8" />
        <title>${title}</title>
        <style>${PRINT_DOCUMENT_STYLES}</style>
      </head>
      <body>
        <div class="print-a4-frame">
          ${resolvedHtml}
          <footer class="print-footer-fixed">
            <span>${organizationFullName}</span>
            <span class="print-page-number"></span><span class="print-total-pages"></span>
          </footer>
        </div>
        <script>
          setTimeout(function() {
            window.print();
            window.close();
          }, 700);
        </script>
      </body>
    </html>
  `);
  printWindow.document.close();
}
