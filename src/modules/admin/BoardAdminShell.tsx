import * as React from 'react';
import { BOARD_NAV_SECTION_LABELS, type BoardNavSection } from '../../config/adminModule';
import { FOUNDATION_LEGAL_NAME_AR } from './config/programsConfig';

export interface BoardAdminShellProps {
  section: BoardNavSection;
  children: React.ReactNode;
}

/** Board-only admin layout — no structure tabs or AdminShell chrome. */
export function BoardAdminShell({ section, children }: BoardAdminShellProps) {
  const sectionLabel = BOARD_NAV_SECTION_LABELS[section];

  return (
    <div className="space-y-4 bg-slate-50/50 min-h-full" dir="rtl">
      <header className="bg-white border border-slate-200 rounded-xl px-5 py-4 shadow-sm">
        <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">الإدارة — مجلس الإدارة</p>
        <h1 className="text-lg font-black text-slate-900 mt-1">{sectionLabel}</h1>
        <p className="text-[10px] font-bold text-slate-500 mt-1">{FOUNDATION_LEGAL_NAME_AR}</p>
      </header>

      <main className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">{children}</main>
    </div>
  );
}
