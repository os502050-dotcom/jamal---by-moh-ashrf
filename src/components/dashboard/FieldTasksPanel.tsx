import * as React from 'react';
import { useMemo } from 'react';
import { CalendarCheck, MapPin, QrCode, Upload } from 'lucide-react';
import { AidRequest, AidStatus, Beneficiary, User } from '../../types';
import { cn, formatDate, getAidStatusLabel } from '../../lib/utils';
import { canUploadDeliveryProof } from '../../lib/governance/roleMatrix';
import { normalizeWorkflowStatus } from '../../services/workflow/WorkflowEngine';
import { formatEgpFromPiasters } from '../../lib/finance/money';

interface FieldTasksPanelProps {
  user: User;
  requests: AidRequest[];
  beneficiaries: Beneficiary[];
  theme?: string;
  onOpenBeneficiarySearch?: () => void;
  onOpenRequest?: (request: AidRequest) => void;
}

export function FieldTasksPanel({
  user,
  requests,
  beneficiaries,
  theme = 'emerald',
  onOpenBeneficiarySearch,
  onOpenRequest
}: FieldTasksPanelProps) {
  const today = new Date().toISOString().split('T')[0];

  const todayTasks = useMemo(() => {
    return requests.filter(req => {
      const createdToday = req.createdAt?.startsWith(today);
      const mine = req.createdBy === user.uid;
      const active = ![
        AidStatus.Paid,
        AidStatus.Disbursement,
        AidStatus.Closed,
        AidStatus.Rejected
      ].includes(req.status);
      return mine && active && (createdToday || normalizeWorkflowStatus(req.status) === AidStatus.UnderReview);
    });
  }, [requests, user.uid, today]);

  const beneficiaryName = (id: string) =>
    beneficiaries.find(b => b.id === id)?.fullName || '—';

  const accent =
    theme === 'warm'
      ? 'border-amber-200 bg-amber-50 text-amber-800'
      : 'border-emerald-200 bg-emerald-50 text-emerald-800';

  return (
    <div className="space-y-8">
      <header className="rounded-3xl border border-slate-200 bg-white p-8 shadow-sm">
        <p className="text-sm font-bold text-slate-500">مهام اليوم</p>
        <h2 className="mt-2 text-3xl font-black text-slate-900">
          مرحباً {user.name} — {todayTasks.length} مهمة ميدانية
        </h2>
        <p className="mt-2 text-slate-600">
          البحث والتسجيل للمستفيدين، ثم رفع إثبات التسليم أو مسح رمز QR.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          {onOpenBeneficiarySearch && (
            <button
              type="button"
              onClick={onOpenBeneficiarySearch}
              className={cn(
                'inline-flex items-center gap-2 rounded-2xl px-6 py-3 font-black text-white shadow-lg',
                theme === 'warm' ? 'bg-amber-600 hover:bg-amber-700' : 'bg-emerald-600 hover:bg-emerald-700'
              )}
            >
              <MapPin className="h-5 w-5" />
              البحث والتسجيل للمستفيدين
            </button>
          )}
          {canUploadDeliveryProof(user) && (
            <span className={cn('inline-flex items-center gap-2 rounded-2xl border px-4 py-3 text-sm font-bold', accent)}>
              <QrCode className="h-4 w-4" />
              رفع إثبات التسليم / مسح QR متاح من تفاصيل الطلب
            </span>
          )}
        </div>
      </header>

      <section className="rounded-3xl border border-slate-200 bg-white shadow-sm overflow-hidden">
        <div className="flex items-center gap-3 border-b border-slate-100 bg-slate-50 px-6 py-4">
          <CalendarCheck className="h-5 w-5 text-slate-500" />
          <h3 className="font-black text-slate-800">قائمة مهام اليوم</h3>
        </div>
        {todayTasks.length === 0 ? (
          <p className="p-8 text-center text-slate-500 font-bold">لا توجد مهام ميدانية اليوم.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {todayTasks.map(req => (
              <li key={req.id} className="flex flex-wrap items-center justify-between gap-4 px-6 py-4">
                <div>
                  <p className="font-black text-slate-900">{beneficiaryName(req.beneficiaryId)}</p>
                  <p className="text-sm text-slate-500">
                    {getAidStatusLabel(req.status)} · {formatEgpFromPiasters(req.requestedAmount)} ·{' '}
                    {formatDate(req.createdAt)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenRequest?.(req)}
                  className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2 text-sm font-bold text-white hover:bg-slate-800"
                >
                  <Upload className="h-4 w-4" />
                  إثبات التسليم
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
