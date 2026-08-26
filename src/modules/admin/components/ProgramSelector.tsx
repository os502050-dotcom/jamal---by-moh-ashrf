import * as React from 'react';
import { ChevronDown, Building2 } from 'lucide-react';
import { CurrentProgramContext } from '../hooks/useCurrentProgram';
import { ProgramId } from '../config/programsConfig';

export function ProgramSelector({ programContext }: { programContext: CurrentProgramContext }) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center gap-3 bg-white border border-slate-200 rounded-xl px-4 py-3 shadow-sm" dir="rtl">
      <div className="flex items-center gap-2 text-slate-700 shrink-0">
        <Building2 className="w-5 h-5 text-emerald-700" />
        <span className="text-xs font-black text-slate-500">البرنامج الحالي</span>
      </div>
      <div className="relative flex-1 min-w-[220px]">
        {programContext.canSwitchProgram ? (
          <>
            <select
              value={programContext.programId}
              onChange={e => programContext.switchProgram(e.target.value as ProgramId)}
              className="w-full appearance-none rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 pl-10 text-sm font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600/30"
            >
              {programContext.programs.map(p => (
                <option key={p.id} value={p.id}>
                  {p.displayNameAr}
                </option>
              ))}
            </select>
            <ChevronDown className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
          </>
        ) : (
          <p className="text-sm font-black text-slate-900 py-2">{programContext.program.displayNameAr}</p>
        )}
      </div>
    </div>
  );
}
