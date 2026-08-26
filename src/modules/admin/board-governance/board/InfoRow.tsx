import * as React from 'react';
import type { InfoRowProps } from './board.types';

export function InfoRow({ label, value }: InfoRowProps) {

  return (
    <div className="rounded-2xl bg-slate-50 border border-slate-100 p-4">
      <p className="text-[10px] font-black text-slate-400 mb-1">{label}</p>
      <div className="text-sm font-black text-slate-800">{value}</div>
    </div>
  );
}
