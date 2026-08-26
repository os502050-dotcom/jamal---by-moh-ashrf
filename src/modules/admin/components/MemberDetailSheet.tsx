import * as React from 'react';
import { X, Pencil, Trash2, Printer } from 'lucide-react';
import { PersonAvatar } from '../../../components/shared/PersonAvatar';
import { cn } from '../../../lib/utils';

export interface DetailRow {
  label: string;
  value: React.ReactNode;
}

export interface MemberDetailSheetProps {
  open: boolean;
  onClose: () => void;
  name: string;
  roleLabel: string;
  tierLabel?: string;
  photoUrl?: string;
  rows: DetailRow[];
  canManage?: boolean;
  onEdit?: () => void;
  onDelete?: () => void;
  onPrint?: () => void;
  deleteLabel?: string;
}

export function MemberDetailSheet({
  open,
  onClose,
  name,
  roleLabel,
  tierLabel,
  photoUrl,
  rows,
  canManage = false,
  onEdit,
  onDelete,
  onPrint,
  deleteLabel = 'حذف'
}: MemberDetailSheetProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4 sm:p-6 overflow-y-auto"
      dir="rtl"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-xl rounded-[2rem] bg-white shadow-2xl my-auto animate-scale-in border border-slate-100"
        onClick={event => event.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          className="absolute left-4 top-4 z-10 rounded-xl p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition-colors"
          aria-label="إغلاق"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="border-b border-slate-100 bg-gradient-to-l from-emerald-50/80 to-white px-8 pt-8 pb-6">
          <div className="flex flex-col items-center text-center sm:flex-row sm:text-right sm:items-start gap-5">
            <PersonAvatar name={name} photoUrl={photoUrl} size="lg" className="ring-4 ring-white shadow-lg" />
            <div className="min-w-0 flex-1 pt-1">
              {tierLabel && (
                <p className="text-[10px] font-black text-emerald-700 uppercase tracking-widest mb-1">{tierLabel}</p>
              )}
              <h3 className="text-2xl font-black text-slate-900 break-words">{name}</h3>
              <p className="mt-1 text-sm font-black text-slate-500">{roleLabel}</p>
            </div>
          </div>
        </div>

        <div className="px-8 py-6 space-y-3 max-h-[50vh] overflow-y-auto">
          {rows.map(row => (
            <div key={row.label} className="rounded-2xl border border-slate-100 bg-slate-50/80 px-4 py-3">
              <p className="text-[10px] font-black text-slate-400 mb-1">{row.label}</p>
              <div className="text-sm font-bold text-slate-800 break-words">{row.value}</div>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap gap-3 border-t border-slate-100 px-8 py-5 bg-slate-50/50 rounded-b-[2rem]">
          {onPrint && (
            <button
              type="button"
              onClick={onPrint}
              className="inline-flex flex-1 min-w-[120px] items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs font-black text-slate-700 hover:bg-slate-100 transition-colors"
            >
              <Printer className="h-4 w-4" />
              طباعة
            </button>
          )}
          {canManage && onEdit && (
            <button
              type="button"
              onClick={onEdit}
              className="inline-flex flex-1 min-w-[120px] items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-xs font-black text-white hover:bg-emerald-700 transition-colors"
            >
              <Pencil className="h-4 w-4" />
              تعديل
            </button>
          )}
          {canManage && onDelete && (
            <button
              type="button"
              onClick={onDelete}
              className={cn(
                'inline-flex flex-1 min-w-[120px] items-center justify-center gap-2 rounded-xl bg-rose-50 px-4 py-3 text-xs font-black text-rose-700 hover:bg-rose-100 border border-rose-100 transition-colors'
              )}
            >
              <Trash2 className="h-4 w-4" />
              {deleteLabel}
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="inline-flex flex-1 min-w-[120px] items-center justify-center rounded-xl bg-slate-200 px-4 py-3 text-xs font-black text-slate-700 hover:bg-slate-300 transition-colors"
          >
            إغلاق
          </button>
        </div>
      </div>
    </div>
  );
}
