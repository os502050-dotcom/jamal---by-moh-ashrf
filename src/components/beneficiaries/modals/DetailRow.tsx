export function DetailRow({ label, value }: { label: string, value: string }) {
  return (
    <div className="flex justify-between items-center py-2 border-b border-slate-50 detail-item detail-row">
      <span className="text-sm text-slate-500 label">{label}</span>
      <span className="text-sm font-bold text-slate-900 value">{value}</span>
    </div>
  );
}
