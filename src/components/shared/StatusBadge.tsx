import { Paperclip } from 'lucide-react';
import { AidStatus } from '../../types';
import { cn } from '../../lib/utils';

export function StatusBadge({ status, compact }: { status: AidStatus, compact?: boolean }) {
  const styles: Record<AidStatus, string> = {
    [AidStatus.New]: "bg-amber-100 text-amber-700",
    [AidStatus.Draft]: "bg-amber-50 text-amber-800 border border-amber-200",
    [AidStatus.Pending]: "bg-amber-100 text-amber-700",
    [AidStatus.DataReview]: "bg-cyan-100 text-cyan-700",
    [AidStatus.UnderReview]: "bg-cyan-100 text-cyan-800",
    [AidStatus.FieldVisit]: "bg-blue-100 text-blue-700",
    [AidStatus.Inspection]: "bg-blue-100 text-blue-700",
    [AidStatus.AdminApproval]: "bg-emerald-100 text-emerald-700",
    [AidStatus.FinancialApproval]: "bg-purple-100 text-purple-700",
    [AidStatus.Finance]: "bg-purple-100 text-purple-700",
    [AidStatus.Approved]: "bg-emerald-100 text-emerald-700",
    [AidStatus.Disbursement]: "bg-slate-900 text-white",
    [AidStatus.Rejected]: "bg-red-100 text-red-700",
    [AidStatus.Paid]: "bg-slate-900 text-white",
    [AidStatus.Closed]: "bg-zinc-200 text-zinc-800",
    [AidStatus.Reserved]: "bg-slate-100 text-slate-700",
  };
  const labels: Record<AidStatus, string> = {
    [AidStatus.New]: "طلب جديد",
    [AidStatus.Draft]: "مسودة",
    [AidStatus.Pending]: "طلب جديد",
    [AidStatus.DataReview]: "مراجعة بيانات",
    [AidStatus.UnderReview]: "تحت المراجعة",
    [AidStatus.FieldVisit]: "زيارة ميدانية",
    [AidStatus.Inspection]: "زيارة ميدانية",
    [AidStatus.AdminApproval]: "اعتماد إداري",
    [AidStatus.FinancialApproval]: "اعتماد مالي",
    [AidStatus.Finance]: "مرحلة الاعتماد",
    [AidStatus.Approved]: "معتمد",
    [AidStatus.Disbursement]: "أمر صرف",
    [AidStatus.Rejected]: "مرفوض",
    [AidStatus.Paid]: "صرف",
    [AidStatus.Closed]: "إغلاق",
    [AidStatus.Reserved]: "محجوز (تحت الدراسة)",
  };
  return (
    <span className={cn(
      "rounded-full font-bold flex items-center gap-1.5 whitespace-nowrap", 
      compact ? "px-2 py-0.5 text-[9px]" : "px-3 py-1 text-xs",
      styles[status]
    )}>
      {status === AidStatus.Paid && <Paperclip className={compact ? "w-2.5 h-2.5" : "w-3 h-3"} />}
      {labels[status]}
    </span>
  );
}
