import crypto from 'crypto';

/** 120,000 جنيه = 12,000,000 قرش */
export const FINANCE_DIRECT_APPROVAL_LIMIT_PIASTERS = 12_000_000;

export const AID_STATUSES = {
  Draft: 'Draft',
  UnderReview: 'UnderReview',
  Finance: 'Finance',
  Approved: 'Approved',
  Disbursement: 'Disbursement',
  Paid: 'Paid',
  Rejected: 'Rejected',
  Closed: 'Closed',
  Pending: 'Pending',
  Reserved: 'Reserved',
  Inspection: 'Inspection',
  DataReview: 'DataReview',
  FieldVisit: 'FieldVisit',
  New: 'New',
  FinancialApproval: 'FinancialApproval',
  AdminApproval: 'AdminApproval'
} as const;

export type AidStatusValue = (typeof AID_STATUSES)[keyof typeof AID_STATUSES];

const TERMINAL_STATUSES = new Set<string>([
  AID_STATUSES.Paid,
  AID_STATUSES.Disbursement,
  AID_STATUSES.Closed
]);

export type WorkflowApiUser = {
  uid: string;
  role: string;
  organizationId: string;
  permissions: string[];
  isSuperAdmin: boolean;
};

export function normalizeWorkflowStatus(status: string): AidStatusValue {
  switch (status) {
    case AID_STATUSES.New:
    case AID_STATUSES.Pending:
    case AID_STATUSES.Reserved:
      return AID_STATUSES.Draft;
    case AID_STATUSES.DataReview:
    case AID_STATUSES.FieldVisit:
    case AID_STATUSES.Inspection:
      return AID_STATUSES.UnderReview;
    case AID_STATUSES.FinancialApproval:
      return AID_STATUSES.Finance;
    case AID_STATUSES.Paid:
      return AID_STATUSES.Disbursement;
    default:
      return status as AidStatusValue;
  }
}

export function persistWorkflowStatus(status: AidStatusValue): string {
  if (status === AID_STATUSES.Disbursement) return AID_STATUSES.Paid;
  return status;
}

export function sha256Hex(payload: string): string {
  return crypto.createHash('sha256').update(payload, 'utf8').digest('hex');
}

export function readRequestAmountPiasters(
  request: Record<string, unknown>,
  options?: { useApprovedValues?: boolean }
): number {
  if (options?.useApprovedValues) {
    return readRequestApprovalAmountPiasters(request);
  }

  const direct = request.requestedAmount;
  if (Number.isSafeInteger(direct) && Number(direct) > 0) return Number(direct);
  const items = Array.isArray(request.aidItems) ? request.aidItems : [];
  let total = 0;
  for (const raw of items) {
    if (!raw || typeof raw !== 'object') continue;
    const item = raw as Record<string, unknown>;
    const piasters = item.requestedValuePiasters;
    if (Number.isSafeInteger(piasters) && Number(piasters) > 0) {
      total += Number(piasters);
      continue;
    }
    const legacy = Number(item.requestedValue);
    if (Number.isFinite(legacy) && legacy > 0) {
      total += Math.round(legacy * 100);
    }
  }
  return total;
}

/** المبلغ المعتمد فعلياً — يُستخدم لسقف 120,000 ج.م وختم الصرف. */
export function readRequestApprovalAmountPiasters(request: Record<string, unknown>): number {
  const items = Array.isArray(request.aidItems) ? request.aidItems : [];
  let approvedTotal = 0;
  for (const raw of items) {
    if (!raw || typeof raw !== 'object') continue;
    const item = raw as Record<string, unknown>;
    const piasters = item.approvedValuePiasters;
    if (Number.isSafeInteger(piasters) && Number(piasters) > 0) {
      approvedTotal += Number(piasters);
      continue;
    }
    const legacy = Number(item.approvedValue);
    if (Number.isFinite(legacy) && legacy > 0) {
      approvedTotal += Math.round(legacy * 100);
    }
  }
  if (approvedTotal > 0) return approvedTotal;
  return readRequestAmountPiasters(request);
}

function hasPermission(user: WorkflowApiUser, permission: string): boolean {
  if (user.isSuperAdmin) return true;
  return user.permissions.includes(permission);
}

function isFinancialTransition(to: AidStatusValue): boolean {
  return (
    to === AID_STATUSES.Finance ||
    to === AID_STATUSES.Approved ||
    to === AID_STATUSES.Disbursement ||
    to === AID_STATUSES.Paid
  );
}

export function assertTransitionAllowed(
  user: WorkflowApiUser,
  fromRaw: string,
  toRaw: string,
  amountPiasters: number
): { allowed: true } | { allowed: false; reason: string; httpStatus: number } {
  const from = normalizeWorkflowStatus(fromRaw);
  const to = normalizeWorkflowStatus(toRaw);

  // Separation of duties, checked before the super-admin bypass below.
  //
  // The bypass used to come first, so this rule never ran for a super admin —
  // and a super admin is exactly who it exists to stop. Whoever administers
  // users and permissions can grant themselves any right they like, so they
  // must not also be able to approve or disburse money. Financial approval
  // belongs to FinancialDirector and ExecutiveDirector, under the ceiling
  // rules enforced further down.
  if ((user.role === 'Admin' || user.isSuperAdmin) && isFinancialTransition(to)) {
    return {
      allowed: false,
      httpStatus: 403,
      reason: 'مدير النظام محظور من الاعتماد أو الصرف المالي.'
    };
  }

  // Administrative shortcuts remain available to a super admin: only the
  // financial gate above is absolute.
  if (user.isSuperAdmin) return { allowed: true };

  if (user.role === 'BoardMember') {
    return {
      allowed: false,
      httpStatus: 403,
      reason: 'عضو مجلس الإدارة — قراءة التقارير فقط.'
    };
  }

  if (TERMINAL_STATUSES.has(fromRaw) || TERMINAL_STATUSES.has(from)) {
    return {
      allowed: false,
      httpStatus: 409,
      reason: 'الطلب مُقفل بعد الصرف — سجل Append-Only.'
    };
  }

  if (from === to) {
    return { allowed: false, httpStatus: 409, reason: 'الطلب في هذه الحالة بالفعل.' };
  }

  // مسودة → تحت المراجعة
  if (from === AID_STATUSES.Draft && to === AID_STATUSES.UnderReview) {
    if (
      hasPermission(user, 'create_aid_requests') &&
      (user.role === 'DataEntry' || user.role === 'FieldResearcher')
    ) {
      return { allowed: true };
    }
    if (
      (user.role === 'ExecutiveDirector' || user.role === 'AdministrativeDirector') &&
      hasPermission(user, 'approve_inspection')
    ) {
      return { allowed: true };
    }
    return {
      allowed: false,
      httpStatus: 403,
      reason: 'إرسال للمراجعة يتطلب مدخل بيانات/مشرف ميداني أو مدير إداري/تنفيذي.'
    };
  }

  // تحت المراجعة → مالية / مسودة / رفض
  if (from === AID_STATUSES.UnderReview) {
    if (
      user.role !== 'AdministrativeDirector' &&
      user.role !== 'ExecutiveDirector'
    ) {
      return {
        allowed: false,
        httpStatus: 403,
        reason: 'فقط المراجع الإداري أو المدير التنفيذي يمكنه معالجة مرحلة المراجعة.'
      };
    }
    if (!hasPermission(user, 'approve_inspection')) {
      return {
        allowed: false,
        httpStatus: 403,
        reason: 'صلاحية approve_inspection مطلوبة لمرحلة المراجعة.'
      };
    }
    if (
      to === AID_STATUSES.Finance ||
      to === AID_STATUSES.Draft ||
      to === AID_STATUSES.Rejected
    ) {
      return { allowed: true };
    }
    return {
      allowed: false,
      httpStatus: 400,
      reason: 'من تحت المراجعة: تحويل للمالية أو إرجاع مسودة أو رفض فقط.'
    };
  }

  // مالية → اعتماد / إرجاع / رفض
  if (from === AID_STATUSES.Finance) {
    if (to === AID_STATUSES.UnderReview || to === AID_STATUSES.Rejected) {
      if (
        (user.role === 'FinancialDirector' || user.role === 'ExecutiveDirector') &&
        hasPermission(user, 'approve_finance')
      ) {
        return { allowed: true };
      }
      return {
        allowed: false,
        httpStatus: 403,
        reason: 'غير مصرح بإعادة الملف أو رفضه مالياً.'
      };
    }

    if (to === AID_STATUSES.Approved) {
      if (
        user.role !== 'FinancialDirector' &&
        user.role !== 'ExecutiveDirector'
      ) {
        return {
          allowed: false,
          httpStatus: 403,
          reason: 'الاعتماد المالي للمدير المالي أو التنفيذي فقط.'
        };
      }
      if (!hasPermission(user, 'approve_finance')) {
        return {
          allowed: false,
          httpStatus: 403,
          reason: 'صلاحية approve_finance مطلوبة للاعتماد.'
        };
      }
      if (amountPiasters > FINANCE_DIRECT_APPROVAL_LIMIT_PIASTERS) {
        if (user.role !== 'ExecutiveDirector') {
          return {
            allowed: false,
            httpStatus: 403,
            reason: 'المبلغ يتجاوز 120,000 ج.م — يتطلب اعتماد المدير التنفيذي حصراً.'
          };
        }
      }
      return { allowed: true };
    }
  }

  // معتمد → صرف
  if (from === AID_STATUSES.Approved) {
    if (to === AID_STATUSES.Disbursement) {
      if (
        (user.role === 'FinancialDirector' || user.role === 'ExecutiveDirector') &&
        hasPermission(user, 'approve_finance')
      ) {
        return { allowed: true };
      }
      return {
        allowed: false,
        httpStatus: 403,
        reason: 'أمر الصرف للمدير المالي أو التنفيذي فقط.'
      };
    }
    if (to === AID_STATUSES.Finance || to === AID_STATUSES.Rejected) {
      if (user.role === 'ExecutiveDirector' && hasPermission(user, 'approve_finance')) {
        return { allowed: true };
      }
      return {
        allowed: false,
        httpStatus: 403,
        reason: 'نقض الاعتماد يتطلب المدير التنفيذي.'
      };
    }
  }

  // مرفوض → مسودة
  if (from === AID_STATUSES.Rejected && to === AID_STATUSES.Draft) {
    if (
      hasPermission(user, 'create_aid_requests') &&
      (user.role === 'DataEntry' || user.role === 'FieldResearcher')
    ) {
      return { allowed: true };
    }
    return {
      allowed: false,
      httpStatus: 403,
      reason: 'إعادة التفعيل لمدخل البيانات أو المشرف الميداني فقط.'
    };
  }

  // توافق عكسي
  if (
    (fromRaw === AID_STATUSES.Pending || fromRaw === AID_STATUSES.Reserved) &&
    toRaw === AID_STATUSES.Inspection
  ) {
    return assertTransitionAllowed(user, AID_STATUSES.Draft, AID_STATUSES.UnderReview, amountPiasters);
  }
  if (fromRaw === AID_STATUSES.Inspection) {
    return assertTransitionAllowed(user, AID_STATUSES.UnderReview, to, amountPiasters);
  }
  if (fromRaw === AID_STATUSES.Finance && toRaw === AID_STATUSES.Approved) {
    return assertTransitionAllowed(user, AID_STATUSES.Finance, AID_STATUSES.Approved, amountPiasters);
  }
  if (fromRaw === AID_STATUSES.Approved && toRaw === AID_STATUSES.Paid) {
    return assertTransitionAllowed(user, AID_STATUSES.Approved, AID_STATUSES.Disbursement, amountPiasters);
  }

  return {
    allowed: false,
    httpStatus: 403,
    reason: `انتقال غير مسموح من [${from}] إلى [${to}] لدور [${user.role}].`
  };
}

export function requiresIdempotencyKey(targetStatus: AidStatusValue): boolean {
  return targetStatus === AID_STATUSES.Approved || targetStatus === AID_STATUSES.Disbursement;
}

export function buildDisbursementDigest(input: {
  requestId: string;
  amountPiasters: number;
  disbursedAt: string;
  actorId: string;
}): string {
  return JSON.stringify({
    requestId: input.requestId,
    amountPiasters: input.amountPiasters,
    disbursedAt: input.disbursedAt,
    actorId: input.actorId
  });
}
