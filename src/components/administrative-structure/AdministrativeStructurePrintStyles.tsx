import React from 'react';

export function AdministrativeStructurePrintStyles() {
  return (
          <style style={{display: 'none'}}>{`
            /* Dynamic On-Screen Print Preview Simulation Styles */
            html.print-preview-active aside,
            html.print-preview-active nav,
            html.print-preview-active header,
            html.print-preview-active footer,
            html.print-preview-active [id*="sidebar"]:not(.keep-in-preview),
            html.print-preview-active [class*="sidebar"]:not(.keep-in-preview),
            html.print-preview-active [class*="backdrop"]:not(.keep-in-preview),
            html.print-preview-active button:not([class*="preview-bar-btn"]):not([class*="bg-emerald-600"]):not([class*="bg-rose-600"]),
            html.print-preview-active .print\\:hidden:not(.keep-in-preview) {
              display: none !important;
              width: 0 !important;
              height: 0 !important;
              visibility: hidden !important;
              opacity: 0 !important;
              padding: 0 !important;
              margin: 0 !important;
            }
    
            html.print-preview-active main {
              padding: 30px !important;
              margin: 0 !important;
              width: 100% !important;
              max-width: 100% !important;
              background: #ffffff !important;
              background-color: #ffffff !important;
              color: #000000 !important;
              overflow: visible !important;
              display: block !important;
              box-shadow: none !important;
              border: none !important;
            }
    
            html.print-preview-active #root,
            html.print-preview-active div[class*="min-h-screen"],
            html.print-preview-active div[class*="flex-1"] {
              background: #ffffff !important;
              background-color: #ffffff !important;
              color: #000000 !important;
              padding: 0 !important;
              margin: 0 !important;
              overflow: visible !important;
              height: auto !important;
              min-height: auto !important;
              box-shadow: none !important;
              display: block !important;
            }
    
            html.print-preview-active #administrative-structure-view {
              max-width: 900px !important;
              margin: 90px auto 40px auto !important;
              padding: 24px !important;
              border: 1px solid #e2e8f0 !important;
              border-radius: 1.5rem !important;
              background: #ffffff !important;
              box-shadow: 0 4px 6px -1px rgb(0 0 0 / 0.05), 0 2px 4px -2px rgb(0 0 0 / 0.05) !important;
            }
    
            @media print {
              /* 1. Global Page Layout & Typography Configuration */
              html, body {
                background-color: #ffffff !important;
                color: #000000 !important;
                font-size: 11pt !important;
                direction: rtl !important;
                text-align: right !important;
                font-family: system-ui, -apple-system, sans-serif !important;
                overflow: visible !important;
                height: auto !important;
                min-height: auto !important;
                max-height: none !important;
                position: static !important;
              }
    
              /* 2. Strict UI Hide - Completely strip out any non-printable wrapper panels */
              aside,
              header,
              footer,
              .print\\:hidden,
              button,
              .select-none,
              div[class*="backdrop"],
              div[class*="fixed"],
              .fixed,
              nav,
              [id*="sidebar"],
              main > div > div > h3,
              main h3,
              main .prose,
              main .whitespace-pre-wrap {
                display: none !important;
                height: 0 !important;
                width: 0 !important;
                overflow: hidden !important;
                visibility: hidden !important;
                opacity: 0 !important;
                padding: 0 !important;
                margin: 0 !important;
              }
    
              /* 3. Outer SPA Layout Container Resets - Make scroll parent full height natural list */
              #root,
              main,
              div[class*="overflow-y-auto"],
              div[class*="min-h-screen"],
              div[class*="flex-1"],
              .flex-1,
              div[class*="bg-white p-10"],
              .pt-8.border-t,
              div[class*="pt-8"] {
                background: transparent !important;
                background-color: transparent !important;
                color: #000000 !important;
                overflow: visible !important;
                height: auto !important;
                min-height: auto !important;
                max-height: none !important;
                position: static !important;
                padding: 0 !important;
                margin: 0 !important;
                box-shadow: none !important;
                border: none !important;
                width: 100% !important;
                display: block !important;
              }
    
              /* 4. Target View Styling */
              #administrative-structure-view {
                padding: 0 !important;
                margin: 0 !important;
                box-shadow: none !important;
                border: none !important;
                width: 100% !important;
                max-width: 100% !important;
                display: block !important;
              }
    
              /* 5. Specific print only the rewards section mode */
              html.print-rewards-only #administrative-structure-view > :not(#staff-rewards-section) {
                display: none !important;
                height: 0 !important;
                padding: 0 !important;
                margin: 0 !important;
                overflow: hidden !important;
              }
              html.print-rewards-only #staff-rewards-section {
                page-break-before: avoid !important;
                margin-top: 0 !important;
                border: 2px solid #000000 !important;
                padding: 24px !important;
                box-shadow: none !important;
              }
    
              /* Specific print only structure mode */
              html.print-structure-only #staff-rewards-section {
                display: none !important;
                height: 0 !important;
                padding: 0 !important;
                margin: 0 !important;
                overflow: hidden !important;
              }
    
              /* 6. Professional Cards & Containers styling */
              .bg-white, .bg-slate-50, .bg-slate-50\\/50, .bg-slate-900, .dark\\:bg-slate-900 {
                background: transparent !important;
                color: #000000 !important;
                border: 1.5px solid #222 !important;
                border-radius: 0 !important;
                box-shadow: none !important;
                margin-bottom: 25px !important;
                page-break-inside: avoid !important;
                padding: 20px !important;
              }
    
              /* 7. Official Document Table & Form Fields Formatting */
              table {
                border-collapse: collapse !important;
                width: 100% !important;
                margin-top: 15px !important;
                margin-bottom: 15px !important;
                page-break-inside: auto !important;
              }
              tr {
                page-break-inside: avoid !important;
                page-break-after: auto !important;
              }
              th, td {
                border: 1.5px solid #000000 !important;
                padding: 10px 12px !important;
                color: #000000 !important;
                background: transparent !important;
                font-size: 10.5pt !important;
              }
              th {
                background-color: #f2f2f2 !important;
                font-weight: 800 !important;
              }
    
              /* Form Input fields styling to look purely like text or underline for printer */
              input, select, textarea {
                border: none !important;
                background: transparent !important;
                color: #000000 !important;
                box-shadow: none !important;
                padding: 0 !important;
                margin: 0 !important;
                font-weight: 900 !important;
                width: 100% !important;
                font-size: 10.5pt !important;
              }
              input::placeholder {
                color: transparent !important;
              }
    
              /* Custom layout enhancements for printable reward sheets */
              #staff-rewards-section {
                page-break-before: always !important;
                margin-top: 30px !important;
                border: 2px solid #000000 !important;
                padding: 24px !important;
              }
            }
          `}</style>
  );
}
