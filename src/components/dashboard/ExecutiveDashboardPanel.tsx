import * as React from 'react';
import { useMemo } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Building2,
  ShieldCheck,
  UserCheck,
  Wallet,
} from 'lucide-react';
import { AidRequest, AidStatus, Beneficiary, BudgetEntry, User, UserRole } from '../../types';
import { BRANDING } from '../../config/branding';
import { ROLE_LABELS_AR } from '../../constants/roles';
import { formatEgpFromPiasters } from '../../lib/finance/money';
import { formatNumber } from '../../lib/locale';
import { cn, getRequestTotal } from '../../lib/utils';
import { scopeRecord, ScopedQueryOptions } from '../../lib/operatingYear';
import { buildTenantScope } from '../../lib/dashboard/tenantScope';
import { computeBudgetTotals, isOpenPipelineRequest, getRequestOutstandingAmount } from '../../lib/dashboard/kpiMetrics';

type ExecutiveDashboardPanelProps = {
  user: User;
  organizationName?: string;
  organizationId?: string | null;
  budgetEntries: BudgetEntry[];
  requests: AidRequest[];
  beneficiaries: Beneficiary[];
  selectedYear?: number;
  onNavigate: (tab: string) => void;
};

const APPROVED_STATUSES = [AidStatus.Approved, AidStatus.Paid, AidStatus.Closed];

function resolveDate(value: unknown): Date | null {
  if (!value) return null;
  if (typeof value === 'object' && value !== null && 'toDate' in value) {
    try {
      const parsed = (value as { toDate: () => Date }).toDate();
      return parsed instanceof Date && !Number.isNaN(parsed.getTime()) ? parsed : null;
    } catch {
      return null;
    }
  }
  const parsed = new Date(String(value));
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function isSameMonth(date: Date, reference = new Date()): boolean {
  return date.getFullYear() === reference.getFullYear() && date.getMonth() === reference.getMonth();
}

function sumReservedPiasters(requests: AidRequest[], scope: ScopedQueryOptions): number {
  return requests
    .filter((request) => {
      if (!scopeRecord(request as unknown as Record<string, unknown>, scope)) return false;
      return isOpenPipelineRequest(request);
    })
    .reduce((sum, request) => sum + getRequestOutstandingAmount(request), 0);
}

export function computeExecutiveDashboardMetrics(
  budgetEntries: BudgetEntry[],
  requests: AidRequest[],
  selectedYear?: number,
  organizationId?: string | null
) {
  const calendarYear = new Date().getFullYear();
  const year = selectedYear || calendarYear;
  const scope: ScopedQueryOptions = { organizationId, activeYear: year, calendarYear };

  const budgetTotals = computeBudgetTotals(budgetEntries, requests, {
    selectedYear: year,
    organizationId,
    calendarYear
  });

  const scopedRequests = requests.filter((request) =>
    scopeRecord(request as unknown as Record<string, unknown>, scope)
  );

  const reservedPiasters = sumReservedPiasters(requests, scope);

  const now = new Date();
  const approvedThisMonth = scopedRequests.filter((request) => {
    if (!APPROVED_STATUSES.includes(request.status)) return false;
    const eventDate = resolveDate(request.createdAt);
    return eventDate ? isSameMonth(eventDate, now) : false;
  });

  const beneficiariesThisMonth = new Set(
    approvedThisMonth.map((request) => request.beneficiaryId).filter(Boolean)
  ).size;

  return {
    totalIncomePiasters: budgetTotals.collection,
    totalOutflowPiasters: budgetTotals.totalOutflow,
    balancePiasters: budgetTotals.balance,
    reservedPiasters,
    approvedCasesThisMonth: approvedThisMonth.length,
    beneficiariesThisMonth,
  };
}

function formatMoney(piasters: number): string {
  const safe = Number.isFinite(piasters) ? piasters : 0;
  return `${formatEgpFromPiasters(safe)} ج.م`;
}

function getRoleLabel(role: UserRole | string): string {
  return ROLE_LABELS_AR[role as UserRole] || String(role);
}

type ExecutiveCardProps = {
  label: string;
  value: React.ReactNode;
  hint?: string;
  icon: React.ReactNode;
  accent: 'emerald' | 'rose' | 'indigo' | 'slate';
  onClick?: () => void;
  delay?: number;
};

function ExecutiveCard({ label, value, hint, icon, accent, onClick, delay = 0 }: ExecutiveCardProps) {
  const accents = {
    emerald: {
      ring: 'ring-emerald-100',
      icon: 'bg-emerald-50 text-emerald-700',
      glow: 'from-emerald-500/8',
    },
    rose: {
      ring: 'ring-rose-100',
      icon: 'bg-rose-50 text-rose-700',
      glow: 'from-rose-500/8',
    },
    indigo: {
      ring: 'ring-indigo-100',
      icon: 'bg-indigo-50 text-indigo-800',
      glow: 'from-indigo-500/8',
    },
    slate: {
      ring: 'ring-slate-200',
      icon: 'bg-slate-100 text-slate-800',
      glow: 'from-slate-500/8',
    },
  } as const;

  const tone = accents[accent];

  return (
    <motion.button
      type="button"
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay, duration: 0.35 }}
      onClick={onClick}
      className={cn(
        'group relative w-full overflow-hidden rounded-3xl border border-slate-200/80 bg-white p-6 text-right shadow-sm ring-1 transition-all',
        'hover:-translate-y-0.5 hover:shadow-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300',
        tone.ring
      )}
    >
      <div className={cn('pointer-events-none absolute inset-0 bg-gradient-to-br to-transparent opacity-70', tone.glow)} />
      <div className="relative flex items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          <p className="text-xs font-bold tracking-wide text-slate-500">{label}</p>
          <div className="mt-3 text-lg sm:text-xl md:text-2xl font-black leading-snug text-slate-900 tabular-nums tracking-tight break-words">{value}</div>
          {hint && <p className="mt-2 text-[11px] font-bold leading-relaxed text-slate-400">{hint}</p>}
        </div>
        <div className={cn('flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl', tone.icon)}>
          {icon}
        </div>
      </div>
    </motion.button>
  );
}

export function ExecutiveDashboardPanel({
  user,
  organizationName,
  organizationId,
  budgetEntries,
  requests,
  beneficiaries,
  selectedYear,
  onNavigate,
}: ExecutiveDashboardPanelProps) {
  const metrics = useMemo(
    () => computeExecutiveDashboardMetrics(budgetEntries, requests, selectedYear, organizationId),
    [budgetEntries, requests, selectedYear, organizationId]
  );

  const paidBeneficiariesCount = useMemo(() => {
    const calendarYear = new Date().getFullYear();
    const scope = buildTenantScope(organizationId, selectedYear || calendarYear, calendarYear);
    const paid = requests.filter(
      request =>
        scopeRecord(request as unknown as Record<string, unknown>, scope) &&
        request.status === AidStatus.Paid &&
        getRequestTotal(request) > 0
    );
    return new Set(paid.map(request => request.beneficiaryId).filter(Boolean)).size;
  }, [requests, selectedYear, organizationId]);

  const orgLabel = organizationName || BRANDING.organizationNameAr;
  const roleLabel = getRoleLabel(user.role);
  const year = selectedYear || new Date().getFullYear();

  return (
    <section className="space-y-6">
      <div className="rounded-[2rem] border border-slate-200/80 bg-gradient-to-br from-slate-50 via-white to-slate-100 p-6 shadow-sm md:p-8">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="space-y-2">
            <p className="text-xs font-black uppercase tracking-[0.2em] text-indigo-700/80">لوحة القيادة التنفيذية</p>
            <h2 className="text-2xl font-black text-slate-900 md:text-3xl">
              أهلاً، {user.name || 'مسؤول النظام'}
            </h2>
            <div className="flex flex-wrap items-center gap-2 text-sm font-bold text-slate-600">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 shadow-sm ring-1 ring-slate-200">
                <Building2 className="h-4 w-4 text-indigo-700" />
                {orgLabel}
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-950 px-3 py-1.5 text-white shadow-sm">
                <ShieldCheck className="h-4 w-4 text-indigo-200" />
                {roleLabel}
              </span>
            </div>
            <p className="text-xs font-bold text-slate-400">
              جلسة نشطة · سنة {year} · {formatNumber(paidBeneficiariesCount)} مستفيد صُرف له
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white/80 px-4 py-3 text-xs font-bold text-slate-500 shadow-sm">
            <p className="text-slate-400">آخر تحديث للمؤشرات</p>
            <p className="mt-1 text-sm font-black text-slate-800">{formatNumber(budgetEntries.length)} سجل مالي · {formatNumber(requests.length)} طلب</p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:gap-5 md:grid-cols-2 xl:grid-cols-4">
        <ExecutiveCard
          label="إجمالي أموال المتبرعين الواردة"
          value={formatMoney(metrics.totalIncomePiasters)}
          hint="مجموع التحصيل والتبرعات المسجلة"
          icon={<ArrowDownLeft className="h-7 w-7" />}
          accent="emerald"
          delay={0.05}
          onClick={() => onNavigate('budget')}
        />
        <ExecutiveCard
          label="إجمالي المصروفات والمساعدات الصادرة"
          value={formatMoney(metrics.totalOutflowPiasters)}
          hint={`محجوز لحين الصرف: ${formatMoney(metrics.reservedPiasters)}`}
          icon={<ArrowUpRight className="h-7 w-7" />}
          accent="rose"
          delay={0.1}
          onClick={() => onNavigate('reports')}
        />
        <ExecutiveCard
          label="الرصيد المتاح في الخزنة الموحدة"
          value={formatMoney(metrics.balancePiasters)}
          hint={metrics.balancePiasters >= 0 ? 'فائض تشغيلي متاح' : 'عجز يتطلب تغطية'}
          icon={<Wallet className="h-7 w-7" />}
          accent="indigo"
          delay={0.15}
          onClick={() => onNavigate('budget')}
        />
        <ExecutiveCard
          label="حالات ومستفيدون معتمدون — هذا الشهر"
          value={
            <span>
              {formatNumber(metrics.approvedCasesThisMonth)}
              <span className="mx-2 text-lg font-black text-slate-300">/</span>
              {formatNumber(metrics.beneficiariesThisMonth)}
            </span>
          }
          hint="حالة معتمدة · مستفيد فريد"
          icon={<UserCheck className="h-7 w-7" />}
          accent="slate"
          delay={0.2}
          onClick={() => onNavigate('requests')}
        />
      </div>
    </section>
  );
}
