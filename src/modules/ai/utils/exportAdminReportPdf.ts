const A4_WIDTH_MM = 210;
const PAGE_MARGIN_MM = 10;

function sanitizeCssForCanvas(cssText: string): string {
  const targets = ['oklch', 'oklab', 'light-dark', 'color-mix'];
  let result = cssText;
  for (const target of targets) {
    let index = 0;
    while (true) {
      const lower = result.toLowerCase();
      const pos = lower.indexOf(`${target}(`, index);
      if (pos === -1) break;

      let depth = 1;
      let endPos = -1;
      for (let i = pos + target.length + 1; i < result.length; i += 1) {
        if (result[i] === '(') depth += 1;
        else if (result[i] === ')') {
          depth -= 1;
          if (depth === 0) {
            endPos = i;
            break;
          }
        }
      }

      if (endPos !== -1) {
        result = `${result.substring(0, pos)}rgb(71, 85, 105)${result.substring(endPos + 1)}`;
        index = pos + 18;
      } else {
        index = pos + target.length + 1;
      }
    }
  }
  return result;
}

export async function exportAdminReportPdf(
  rootElement: HTMLElement,
  filename = 'admin-report.pdf'
): Promise<void> {
  const reportNode = rootElement.querySelector('.admin-ai-report') as HTMLElement | null;
  const target = reportNode || rootElement;

  const { jsPDF } = await import('jspdf');
  const html2canvas = (await import('html2canvas')).default;

  const canvas = await html2canvas(target, {
    scale: 2,
    useCORS: true,
    backgroundColor: '#ffffff',
    logging: false,
    onclone: clonedDoc => {
      clonedDoc.querySelectorAll('link[rel="stylesheet"]').forEach(link => link.remove());
      clonedDoc.querySelectorAll('style').forEach(styleTag => {
        if (styleTag.textContent) {
          styleTag.textContent = sanitizeCssForCanvas(styleTag.textContent);
        }
      });
    }
  });

  const doc = new jsPDF('p', 'mm', 'a4');
  const pageWidth = A4_WIDTH_MM;
  const pageHeight = doc.internal.pageSize.getHeight();
  const printableWidth = pageWidth - PAGE_MARGIN_MM * 2;
  const imgHeight = (canvas.height * printableWidth) / canvas.width;
  const imgData = canvas.toDataURL('image/png');

  let heightLeft = imgHeight;
  let position = PAGE_MARGIN_MM;

  doc.addImage(imgData, 'PNG', PAGE_MARGIN_MM, position, printableWidth, imgHeight);
  heightLeft -= pageHeight - PAGE_MARGIN_MM * 2;

  while (heightLeft > 0) {
    position = PAGE_MARGIN_MM - (imgHeight - heightLeft);
    doc.addPage();
    doc.addImage(imgData, 'PNG', PAGE_MARGIN_MM, position, printableWidth, imgHeight);
    heightLeft -= pageHeight - PAGE_MARGIN_MM * 2;
  }

  doc.save(filename);
}
