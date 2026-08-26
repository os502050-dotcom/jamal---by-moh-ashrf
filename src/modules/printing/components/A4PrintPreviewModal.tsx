import * as React from 'react';
import { Printer, X } from 'lucide-react';

export interface A4PrintPreviewModalProps {
  title: string;
  subtitle: string;
  printAreaId: string;
  onClose: () => void;
  onPrint: () => void;
  children: React.ReactNode;
}

export function A4PrintPreviewModal({
  title,
  subtitle,
  printAreaId,
  onClose,
  onPrint,
  children
}: A4PrintPreviewModalProps) {
  return (
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center bg-slate-900/70 backdrop-blur-sm p-4 overflow-y-auto"
      dir="rtl"
      onClick={onClose}
    >
      <div className="w-full max-w-4xl space-y-4 my-auto" onClick={event => event.stopPropagation()}>
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-lg">
          <div>
            <h3 className="text-sm font-black text-slate-900">{title}</h3>
            <p className="text-xs font-bold text-slate-500 mt-1">{subtitle}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-black text-slate-700 hover:bg-slate-50"
            >
              <X className="h-4 w-4" />
              إغلاق
            </button>
            <button
              type="button"
              onClick={onPrint}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-700 px-5 py-2.5 text-xs font-black text-white hover:bg-emerald-800 shadow-sm"
            >
              <Printer className="h-4 w-4" />
              طباعة A4 رسمية
            </button>
          </div>
        </div>

        <div
          id={printAreaId}
          className="print-a4-frame relative mx-auto overflow-hidden rounded-md border-4 border-double border-slate-950 bg-white p-10 text-slate-900 shadow-2xl"
          style={{ width: '210mm', minHeight: '297mm' }}
        >
          {children}
        </div>
      </div>
    </div>
  );
}
