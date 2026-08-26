import * as React from 'react';
import { useEffect, useState } from 'react';
import { AlertCircle, Loader2, Lock, ShieldCheck } from 'lucide-react';
import { User } from '../../types';
import { cn, getAidStatusLabel } from '../../lib/utils';
import { formatEgpFromPiasters } from '../../lib/finance/money';
import { formatLocaleDateTime } from '../../lib/locale';
import {
  canViewWorkflowAudit,
  fetchRequestWorkflowAudit,
  WorkflowAuditResponse
} from '../../lib/workflow/workflowAudit';

interface RequestWorkflowAuditPanelProps {
  requestId: string;
  organizationId: string;
  user: User;
  compact?: boolean;
  className?: string;
}

export function RequestWorkflowAuditPanel({
  requestId,
  organizationId,
  user,
  compact = false,
  className
}: RequestWorkflowAuditPanelProps) {
  const [audit, setAudit] = useState<WorkflowAuditResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!canViewWorkflowAudit(user) || !requestId || !organizationId) {
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);

    fetchRequestWorkflowAudit({ requestId, organizationId })
      .then(data => {
        if (!cancelled) setAudit(data);
      })
      .catch(err => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'فشل تحميل سجل الرقابة.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [requestId, organizationId, user.uid, user.role]);

  if (!canViewWorkflowAudit(user)) return null;

  if (loading) {
    return (
      <section
        className={cn(
          'rounded-2xl border border-slate-200 bg-slate-50/80 p-5 flex items-center justify-center gap-2 text-slate-500',
          className
        )}
        dir="rtl"
      >
        <Loader2 className="h-4 w-4 animate-spin" />
        <span className="text-xs font-bold">جاري تحميل السجل الرقابي الموثّق...</span>
      </section>
    );
  }

  if (error) {
    return (
      <section
        className={cn('rounded-2xl border border-red-200 bg-red-50 p-4 flex items-start gap-2', className)}
        dir="rtl"
      >
        <AlertCircle className="h-4 w-4 text-red-600 shrink-0 mt-0.5" />
        <p className="text-xs font-bold text-red-700">{error}</p>
      </section>
    );
  }

  if (!audit) return null;

  const hasServerSeal = Boolean(audit.seals.disbursementSerial && audit.seals.disbursementHash);

  return (
    <section
      className={cn(
        'rounded-2xl border border-emerald-100 bg-gradient-to-br from-white to-emerald-50/40 shadow-sm overflow-hidden',
        className
      )}
      dir="rtl"
    >
      <header className="flex items-center justify-between gap-3 border-b border-emerald-100/80 bg-white/80 px-5 py-4">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-5 w-5 text-emerald-600" />
          <div>
            <h4 className="text-sm font-black text-slate-900">لوحة الرقابة والتدقيق المالي</h4>
            {!compact && (
              <p className="text-[10px] font-bold text-slate-500 mt-0.5">
                سجل خادمي — للمجلس والمفتشين الماليين
              </p>
            )}
          </div>
        </div>
        {hasServerSeal && (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-300 bg-emerald-50 px-3 py-1 text-[10px] font-black text-emerald-800">
            <Lock className="h-3.5 w-3.5 text-emerald-600" />
            مستند موثق ومشفر خادمياً
          </span>
        )}
      </header>

      {hasServerSeal && (
        <div className="mx-5 mt-4 rounded-xl border-2 border-emerald-200 bg-emerald-50/60 p-4 space-y-3">
          <div className="flex items-center gap-2 text-emerald-800">
            <Lock className="h-4 w-4 shrink-0" />
            <span className="text-xs font-black">الختم الرقمي SHA-256 — أمر صرف نهائي</span>
          </div>
          <div>
            <p className="text-[10px] font-bold text-emerald-700/80 mb-1">رقم مستند الصرف</p>
            <p className="font-mono text-sm font-black text-slate-900 tracking-wide">
              {audit.seals.disbursementSerial}
            </p>
          </div>
          <div>
            <p className="text-[10px] font-bold text-emerald-700/80 mb-1">بصمة SHA-256</p>
            <p className="font-mono text-[11px] font-bold text-slate-700 break-all leading-relaxed select-all">
              {audit.seals.disbursementHash}
            </p>
          </div>
          {audit.seals.approvalIdempotencyKey && (
            <div>
              <p className="text-[10px] font-bold text-slate-500 mb-1">مفتاح منع تكرار الاعتماد</p>
              <p className="font-mono text-[10px] text-slate-600 break-all">{audit.seals.approvalIdempotencyKey}</p>
            </div>
          )}
        </div>
      )}

      <div className={cn('px-5 py-4', compact ? 'space-y-3' : 'space-y-4')}>
        <p className="text-[11px] font-bold text-slate-500">
          الحالة الحالية:{' '}
          <span className="text-slate-900">{getAidStatusLabel(audit.currentStatus)}</span>
          {' · '}
          {formatEgpFromPiasters(audit.requestedAmountPiasters)}
        </p>

        <div className="relative border-r-2 border-slate-200 mr-2 pr-5 space-y-4">
          {audit.workflowHistory.length === 0 ? (
            <p className="text-xs font-bold text-slate-400">لا توجد انتقالات مسجلة بعد.</p>
          ) : (
            audit.workflowHistory.map(entry => (
              <div key={entry.id} className="relative">
                <div className="absolute right-[-27px] top-1 h-3.5 w-3.5 rounded-full border-2 border-white bg-emerald-500 shadow-sm" />
                <div className="rounded-xl border border-slate-100 bg-white p-3 shadow-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-black text-slate-900">
                      {getAidStatusLabel(entry.fromStatus)} ← {getAidStatusLabel(entry.toStatus)}
                    </p>
                    <span className="text-[10px] font-bold text-slate-400">
                      {formatLocaleDateTime(entry.timestamp)}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] font-bold text-slate-600">
                    {entry.actorName}
                    {entry.actorRole ? ` · ${entry.actorRole}` : ''}
                  </p>
                  {entry.comments && (
                    <p className="mt-2 text-[11px] font-bold text-slate-500 leading-relaxed rounded-lg bg-slate-50 px-2 py-1.5">
                      {entry.comments}
                    </p>
                  )}
                  {entry.amount > 0 && (
                    <p className="mt-1 text-[10px] font-mono font-bold text-slate-400">
                      {formatEgpFromPiasters(entry.amount)}
                    </p>
                  )}
                </div>
              </div>
            ))
          )}
        </div>

        {audit.financialAuditLogs.length > 0 && (
          <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3 space-y-2">
            <p className="text-[10px] font-black text-slate-700 uppercase tracking-wide">
              قيود financial_audit_logs
            </p>
            {audit.financialAuditLogs.map(log => (
              <div key={log.id} className="text-[10px] font-bold text-slate-600 border-t border-slate-200/80 pt-2 first:border-0 first:pt-0">
                <span className="text-slate-900">{log.action}</span>
                {log.createdAt && ` · ${formatLocaleDateTime(log.createdAt)}`}
                {log.actorName && ` · ${log.actorName}`}
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
