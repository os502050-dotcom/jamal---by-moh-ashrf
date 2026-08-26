export async function downloadAsPDF(setIsGeneratingPDF: (v: boolean) => void) {
  setIsGeneratingPDF(true);
  const originalGetComputedStyle = window.getComputedStyle;
  try {
    // Temporarily monkey-patch getComputedStyle to safely handle any oklch()/oklab() colors from browser computedStyles
    window.getComputedStyle = function (el, pseudoElt) {
      const style = originalGetComputedStyle(el, pseudoElt);
      return new Proxy(style, {
        get(target, prop) {
          const val = target[prop as keyof typeof target];
          if (typeof val === 'string') {
            if (val.includes('oklch(') || val.includes('oklab(')) {
              if (prop === 'backgroundColor' || prop === 'background') {
                return 'rgb(255, 255, 255)';
              }
              return 'rgb(71, 85, 105)';
            }
          }
          return typeof val === 'function' ? val.bind(target) : val;
        }
      });
    };

    const { jsPDF } = await import('jspdf');
    const html2canvas = (await import('html2canvas')).default;

    // Setup document (A4 format: 210mm x 297mm)
    const doc = new jsPDF('p', 'mm', 'a4');

    for (let pageNum = 1; pageNum <= 9; pageNum++) {
      const element = document.getElementById(`pdf-print-page-${pageNum}`);
      if (!element) continue;

      if (pageNum > 1) {
        doc.addPage();
      }

      // Render with high DPI (scale: 2.2) for perfect print clarity
      const canvas = await html2canvas(element, {
        scale: 2.2,
        useCORS: true,
        backgroundColor: '#ffffff',
        logging: false,
        onclone: (clonedDoc) => {
          // Robust recursive balanced parenthetical replacing function for modern color spaces
          const replaceColorFunctions = (cssText: string): string => {
            const targets = ['oklch', 'oklab', 'light-dark', 'color-mix', 'color'];
            let result = cssText;
            
            for (const target of targets) {
              let index = 0;
              while (true) {
                const lower = result.toLowerCase();
                const pos = lower.indexOf(target + '(', index);
                if (pos === -1) break;
                
                let parenCount = 1;
                let endPos = -1;
                for (let i = pos + target.length + 1; i < result.length; i++) {
                  if (result[i] === '(') {
                    parenCount++;
                  } else if (result[i] === ')') {
                    parenCount--;
                    if (parenCount === 0) {
                      endPos = i;
                      break;
                    }
                  }
                }
                
                if (endPos !== -1) {
                  result = result.substring(0, pos) + 'rgb(100, 116, 139)' + result.substring(endPos + 1);
                  index = pos + 'rgb(100, 116, 139)'.length;
                } else {
                  index = pos + target.length + 1;
                }
              }
            }
            return result;
          };

          // Capture and sanitize all current active document stylesheet rules
          const cssTexts: string[] = [];
          for (let i = 0; i < document.styleSheets.length; i++) {
            try {
              const sheet = document.styleSheets[i];
              const rules = sheet.cssRules || sheet.rules;
              if (rules) {
                const rulesArray = Array.from(rules);
                const sheetCss = rulesArray.map(r => r.cssText).join('\n');
                cssTexts.push(sheetCss);
              }
            } catch (e) {
              // Skip cross-origin sheets if any
            }
          }

          // Remove all standard stylesheet link tags to force html2canvas to fetch only our sanitized rules
          clonedDoc.querySelectorAll('link[rel="stylesheet"]').forEach((link) => {
            link.remove();
          });

          // Clean any inline style elements
          clonedDoc.querySelectorAll('style').forEach((styleTag) => {
            if (styleTag.textContent) {
              styleTag.textContent = replaceColorFunctions(styleTag.textContent);
            } else {
              styleTag.remove();
            }
          });

          // Inject the cleaned and fully sanitized CSS rules into the cloned document
          const cleanedGlobalSelector = replaceColorFunctions(cssTexts.join('\n'));
          const customCleanStyle = clonedDoc.createElement('style');
          customCleanStyle.textContent = cleanedGlobalSelector;
          clonedDoc.head.appendChild(customCleanStyle);

          // Sanitize all inline styles in the DOM
          clonedDoc.querySelectorAll('[style]').forEach((el: any) => {
            const styleAttr = el.getAttribute('style');
            if (styleAttr) {
              el.setAttribute('style', replaceColorFunctions(styleAttr));
            }
          });
        }
      });

      const imgData = canvas.toDataURL('image/jpeg', 0.98);
      
      // Add the image exactly covering the whole A4 page (210mm x 297mm)
      doc.addImage(imgData, 'JPEG', 0, 0, 210, 297);
    }

    doc.save('اللائحة_التنظيمية_الهيكل_والمكافآت.pdf');
  } catch (err) {
    console.error('Failed to export PDF:', err);
    alert('حدث خطأ أثناء تحميل ملف الـ PDF، يرجى المحاولة مرة أخرى.');
  } finally {
    window.getComputedStyle = originalGetComputedStyle;
    setIsGeneratingPDF(false);
  }
};

export async function downloadRewardsOnlyPDF(setIsGeneratingSinglePDF: (v: boolean) => void) {
  setIsGeneratingSinglePDF(true);
  const originalGetComputedStyle = window.getComputedStyle;
  try {
    // Temporarily monkey-patch getComputedStyle to safely handle any oklch()/oklab() colors from browser computedStyles
    window.getComputedStyle = function (el, pseudoElt) {
      const style = originalGetComputedStyle(el, pseudoElt);
      return new Proxy(style, {
        get(target, prop) {
          const val = target[prop as keyof typeof target];
          if (typeof val === 'string') {
            if (val.includes('oklch(') || val.includes('oklab(')) {
              if (prop === 'backgroundColor' || prop === 'background') {
                return 'rgb(255, 255, 255)';
              }
              return 'rgb(71, 85, 105)';
            }
          }
          return typeof val === 'function' ? val.bind(target) : val;
        }
      });
    };

    const { jsPDF } = await import('jspdf');
    const html2canvas = (await import('html2canvas')).default;

    // Setup document (A4 format: 210mm x 297mm)
    const doc = new jsPDF('p', 'mm', 'a4');

    const element = document.getElementById(`pdf-print-page-9`);
    if (element) {
      // Render with high DPI (scale: 2.2) for perfect print clarity
      const canvas = await html2canvas(element, {
        scale: 2.2,
        useCORS: true,
        backgroundColor: '#ffffff',
        logging: false,
        onclone: (clonedDoc) => {
          const replaceColorFunctions = (cssText: string): string => {
            const targets = ['oklch', 'oklab', 'light-dark', 'color-mix', 'color'];
            let result = cssText;
            
            for (const target of targets) {
              let index = 0;
              while (true) {
                const lower = result.toLowerCase();
                const pos = lower.indexOf(target + '(', index);
                if (pos === -1) break;
                
                let parenCount = 1;
                let endPos = -1;
                for (let i = pos + target.length + 1; i < result.length; i++) {
                  if (result[i] === '(') {
                    parenCount++;
                  } else if (result[i] === ')') {
                    parenCount--;
                    if (parenCount === 0) {
                      endPos = i;
                      break;
                    }
                  }
                }
                
                if (endPos !== -1) {
                  result = result.substring(0, pos) + 'rgb(100, 116, 139)' + result.substring(endPos + 1);
                  index = pos + 'rgb(100, 116, 139)'.length;
                } else {
                  index = pos + target.length + 1;
                }
              }
            }
            return result;
          };

          const cssTexts: string[] = [];
          for (let i = 0; i < document.styleSheets.length; i++) {
            try {
              const sheet = document.styleSheets[i];
              const rules = sheet.cssRules || sheet.rules;
              if (rules) {
                const rulesArray = Array.from(rules);
                const sheetCss = rulesArray.map(r => r.cssText).join('\n');
                cssTexts.push(sheetCss);
              }
            } catch (e) {
              // Skip cross-origin sheets
            }
          }

          clonedDoc.querySelectorAll('link[rel="stylesheet"]').forEach((link) => {
            link.remove();
          });

          clonedDoc.querySelectorAll('style').forEach((styleTag) => {
            if (styleTag.textContent) {
              styleTag.textContent = replaceColorFunctions(styleTag.textContent);
            } else {
              styleTag.remove();
            }
          });

          const cleanedGlobalSelector = replaceColorFunctions(cssTexts.join('\n'));
          const customCleanStyle = clonedDoc.createElement('style');
          customCleanStyle.textContent = cleanedGlobalSelector;
          clonedDoc.head.appendChild(customCleanStyle);

          clonedDoc.querySelectorAll('[style]').forEach((el: any) => {
            const styleAttr = el.getAttribute('style');
            if (styleAttr) {
              el.setAttribute('style', replaceColorFunctions(styleAttr));
            }
          });
        }
      });

      const imgData = canvas.toDataURL('image/jpeg', 0.98);
      doc.addImage(imgData, 'JPEG', 0, 0, 210, 297);
      doc.save('كشف_رواتب_ومكافآت_الهيكل_الإداري.pdf');
    } else {
      alert('حدث خطأ: لم يتم العثور على الكشف الأساسي للتحميل.');
    }
  } catch (err) {
    console.error('Failed to export single page PDF:', err);
    alert('حدث خطأ أثناء تحميل ملف الـ PDF، يرجى المحاولة مرة أخرى.');
  } finally {
    window.getComputedStyle = originalGetComputedStyle;
    setIsGeneratingSinglePDF(false);
  }
};
