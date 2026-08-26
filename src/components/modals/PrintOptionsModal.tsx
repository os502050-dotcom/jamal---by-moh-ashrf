import * as React from 'react';
import { useState } from 'react';
import { X } from 'lucide-react';
import { toast } from 'sonner';
import { motion } from 'framer-motion';
import { BRANDING } from '../../config/branding';
import { activeOrgNameModule } from '../../lib/tenant/activeOrgName';
import { cn, formatDate } from '../../lib/utils';
import { escapeHtml } from '../../lib/security/escapeHtml';

export type PrintField<T = any> = {
  id: string;
  label: string;
  selected: boolean;
  getValue: (item: T, index: number) => React.ReactNode;
};
export function PrintOptionsModal({
  theme = 'emerald',
  title,
  subtitle,
  data,
  availableFields,
  onClose
}: {
  theme?: string;
  title: string;
  subtitle?: string;
  data: any[];
  availableFields: PrintField[];
  onClose: () => void;
}) {
  const [fields, setFields] = useState(availableFields);
  const selectedFields = fields.filter(field => field.selected);
  const toggleField = (fieldId: string) => {
    setFields(prev => prev.map(field => field.id === fieldId ? { ...field, selected: !field.selected } : field));
  };
  const handlePrint = () => {
    if (selectedFields.length === 0) {
      toast.error('اختر حقلاً واحداً على الأقل للطباعة');
      return;
    }
    const printWindow = window.open('', '_blank');
    if (!printWindow) {
      toast.error('يرجى السماح بالنوافذ المنبثقة للطباعة');
      return;
    }
    const tableRows = data.map((item, index) => `
      <tr>
        ${selectedFields.map(field => `<td>${escapeHtml(field.getValue(item, index) ?? '')}</td>`).join('')}
      </tr>
    `).join('');
    printWindow.document.write(`
      <html dir="rtl">
        <head>
          <title>${escapeHtml(title)}</title>
          <style>
            @import url('https://fonts.googleapis.com/css2?family=Cairo:wght@400;700;900&display=swap');
            body { font-family: 'Cairo', Arial, sans-serif; direction: rtl; padding: 24px; color: #0f172a; }
            .brand-logo { width: 72px; height: 72px; object-fit: contain; display: block; margin: 0 auto 8px; }
            .header { text-align: center; border-bottom: 3px solid #0F6A35; padding-bottom: 16px; margin-bottom: 20px; }
            h1 { margin: 0; font-size: 24px; font-weight: 900; }
            p { margin: 6px 0 0; color: #64748b; font-weight: 700; }
            table { width: 100%; border-collapse: collapse; font-size: 12px; }
            th, td { border: 1px solid #cbd5e1; padding: 8px; text-align: right; vertical-align: top; }
            th { background: #f1f5f9; font-weight: 900; }
            .footer { margin-top: 18px; color: #94a3b8; font-size: 10px; text-align: center; font-weight: 700; }
            @media print { body { padding: 12px; } }
          </style>
        </head>
        <body>
          <div class="header">
            <img src="${escapeHtml(BRANDING.logos.print)}" class="brand-logo" />
            <p>${escapeHtml(BRANDING.organizationFullNameAr)}</p>
            <h1>${escapeHtml(title)}</h1>
            ${subtitle ? `<p>${escapeHtml(subtitle)}</p>` : ''}
          </div>
          <table>
            <thead>
              <tr>${selectedFields.map(field => `<th>${escapeHtml(field.label)}</th>`).join('')}</tr>
            </thead>
            <tbody>${tableRows}</tbody>
          </table>
          <div class="footer">${escapeHtml(BRANDING.organizationFullNameAr)}<br/>${escapeHtml(BRANDING.taglineAr)}<br/>تمت الطباعة عبر ${escapeHtml(activeOrgNameModule)} - ${escapeHtml(formatDate(new Date()))}</div>
          <script>window.print(); setTimeout(() => window.close(), 500);</script>
        </body>
      </html>
    `);
    printWindow.document.close();
  };
  return (
    <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        className="bg-white rounded-[2rem] w-full max-w-2xl shadow-2xl overflow-hidden"
        dir="rtl"
      >
        <div className="p-6 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
          <div>
            <h3 className="text-xl font-black text-slate-900">{title}</h3>
            {subtitle && <p className="text-xs font-bold text-slate-400 mt-1">{subtitle}</p>}
          </div>
          <button onClick={onClose} className="p-2 hover:bg-white rounded-xl transition-colors">
            <X className="w-5 h-5 text-slate-400" />
          </button>
        </div>
        <div className="p-6 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-80 overflow-y-auto">
            {fields.map(field => (
              <label key={field.id} className="flex items-center gap-3 p-3 rounded-xl border border-slate-100 bg-slate-50/60 cursor-pointer">
                <input
                  type="checkbox"
                  checked={field.selected}
                  onChange={() => toggleField(field.id)}
                  className="w-4 h-4 accent-emerald-600"
                />
                <span className="text-sm font-black text-slate-700">{field.label}</span>
              </label>
            ))}
          </div>
          <div className="flex gap-3 pt-2">
            <button
              type="button"
              onClick={handlePrint}
              className={cn(
                'flex-1 py-3.5 text-white rounded-xl font-black transition-all shadow-lg',
                theme === 'blue' ? 'bg-blue-600 hover:bg-blue-700' : 'bg-emerald-600 hover:bg-emerald-700'
              )}
            >
              طباعة
            </button>
            <button type="button" onClick={onClose} className="flex-1 py-3.5 bg-slate-100 text-slate-600 rounded-xl font-bold hover:bg-slate-200 transition-all">
              إلغاء
            </button>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
