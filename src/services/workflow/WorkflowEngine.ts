import { AidRequest, AidStatus, User, UserRole } from '../../types';
import { sendNotification } from '../../firebase';
import { toast } from 'sonner';
import { egpToPiasters, formatEgpFromPiasters, sumAidItemsPiasters } from '../../lib/finance/money';
import {
  generateWorkflowIdempotencyKey,
  postRequestTransition
} from '../../lib/workflow/serverTransition';

export const FINANCE_DIRECT_APPROVAL_LIMIT_PIASTERS = egpToPiasters(120_000);

export interface WorkflowTransition {
  id: string;
  requestId: string;
  fromStatus: AidStatus;
  toStatus: AidStatus;
  actorId: string;
  actorName: string;
  actorRole: UserRole;
  timestamp: string;
  comments?: string;
  amount: number;
}

const TERMINAL_STATUSES = new Set<AidStatus>([
  AidStatus.Paid,
  AidStatus.Disbursement,
  AidStatus.Closed
]);

/** توحيد الحالات القديمة مع دورة Maker-Checker الجديدة */
export function normalizeWorkflowStatus(status: AidStatus): AidStatus {
  switch (status) {
    case AidStatus.New:
    case AidStatus.Pending:
    case AidStatus.Reserved:
      return AidStatus.Draft;
    case AidStatus.DataReview:
    case AidStatus.FieldVisit:
    case AidStatus.Inspection:
      return AidStatus.UnderReview;
    case AidStatus.FinancialApproval:
      return AidStatus.Finance;
    case AidStatus.Paid:
      return AidStatus.Disbursement;
    default:
      return status;
  }
}

/** الحالة المخزنة في Firestore (توافق عكسي) */
export function persistWorkflowStatus(status: AidStatus): AidStatus {
  if (status === AidStatus.Disbursement) return AidStatus.Paid;
  return status;
}

function isFinancialTransition(to: AidStatus): boolean {
  return [AidStatus.Finance, AidStatus.Approved, AidStatus.Disbursement, AidStatus.Paid].includes(to);
}

export const WorkflowEngine = {
  canTransition: (
    user: User,
    fromRaw: AidStatus,
    toRaw: AidStatus,
    amount: number
  ): { allowed: boolean; reason?: string } => {
    if (user.isSuperAdmin) return { allowed: true };

    const from = normalizeWorkflowStatus(fromRaw);
    const to = normalizeWorkflowStatus(toRaw);

    if (user.role === UserRole.Admin && isFinancialTransition(to)) {
      return {
        allowed: false,
        reason: 'مدير النظام محظور من الاعتماد أو الصرف المالي — صلاحيات الإعدادات فقط.'
      };
    }

    if (user.role === UserRole.BoardMember) {
      return { allowed: false, reason: 'عضو مجلس الإدارة يملك صلاحية قراءة التقارير فقط.' };
    }

    if (TERMINAL_STATUSES.has(fromRaw) || TERMINAL_STATUSES.has(from)) {
      return {
        allowed: false,
        reason: 'هذا الطلب مُقفل بعد الصرف/الإغلاق — سجل Append-Only غير قابل للتعديل.'
      };
    }

    if (from === to) {
      return { allowed: false, reason: 'الطلب موجود بالفعل في هذه الحالة.' };
    }

    // مسودة → تحت المراجعة
    if (from === AidStatus.Draft && to === AidStatus.UnderReview) {
      if (user.role === UserRole.DataEntry || user.role === UserRole.FieldResearcher) {
        return { allowed: true };
      }
      return {
        allowed: false,
        reason: 'فقط مدخل البيانات أو المشرف الميداني يمكنه إرسال المسودة للمراجعة.'
      };
    }

    // تحت المراجعة → مالية / مسودة / رفض
    if (from === AidStatus.UnderReview) {
      if (user.role !== UserRole.AdministrativeDirector) {
        return {
          allowed: false,
          reason: 'فقط المراجع الداخلي (المدير الإداري) مخول بفحص الطلب تقنياً وقانونياً.'
        };
      }
      if (to === AidStatus.Finance || to === AidStatus.Draft || to === AidStatus.Rejected) {
        return { allowed: true };
      }
      return {
        allowed: false,
        reason: 'يجب تحويل الطلب للمالية أو إعادته كمسودة أو رفضه.'
      };
    }

    // مالية → اعتماد / إرجاع / رفض
    if (from === AidStatus.Finance) {
      if (to === AidStatus.UnderReview || to === AidStatus.Rejected) {
        if (
          user.role === UserRole.FinancialDirector ||
          user.role === UserRole.ExecutiveDirector
        ) {
          return { allowed: true };
        }
        return { allowed: false, reason: 'غير مصرح بإعادة الملف أو رفضه مالياً.' };
      }

      if (to === AidStatus.Approved) {
        if (amount <= FINANCE_DIRECT_APPROVAL_LIMIT_PIASTERS) {
          if (
            user.role === UserRole.FinancialDirector ||
            user.role === UserRole.ExecutiveDirector
          ) {
            return { allowed: true };
          }
          return {
            allowed: false,
            reason: 'فقط المدير المالي أو التنفيذي يمكنه اعتماد هذا الطلب.'
          };
        }
        if (user.role === UserRole.ExecutiveDirector) return { allowed: true };
        if (user.role === UserRole.FinancialDirector) {
          return {
            allowed: false,
            reason: 'المبلغ يتجاوز 120,000 ج.م — يتطلب اعتماد المدير التنفيذي.'
          };
        }
        return {
          allowed: false,
          reason: 'المعاملات الكبيرة تتطلب اعتماد المدير التنفيذي حصراً.'
        };
      }
    }

    // معتمد → صرف
    if (from === AidStatus.Approved) {
      if (to === AidStatus.Disbursement) {
        if (
          user.role === UserRole.FinancialDirector ||
          user.role === UserRole.ExecutiveDirector
        ) {
          return { allowed: true };
        }
        return {
          allowed: false,
          reason: 'فقط المدير المالي أو التنفيذي يملك صلاحية أمر الصرف.'
        };
      }
      if (to === AidStatus.Finance || to === AidStatus.Rejected) {
        if (user.role === UserRole.ExecutiveDirector) return { allowed: true };
        return {
          allowed: false,
          reason: 'نقض الاعتماد يتطلب المدير التنفيذي.'
        };
      }
    }

    // مرفوض → مسودة
    if (from === AidStatus.Rejected && to === AidStatus.Draft) {
      if (user.role === UserRole.DataEntry || user.role === UserRole.FieldResearcher) {
        return { allowed: true };
      }
      return { allowed: false, reason: 'إعادة تفعيل الطلب تتطلب مدخل بيانات أو مشرف ميداني.' };
    }

    // توافق عكسي: Pending/Reserved → Inspection
    if (
      (fromRaw === AidStatus.Pending || fromRaw === AidStatus.Reserved) &&
      toRaw === AidStatus.Inspection
    ) {
      return WorkflowEngine.canTransition(user, AidStatus.Draft, AidStatus.UnderReview, amount);
    }

    if (fromRaw === AidStatus.Inspection) {
      return WorkflowEngine.canTransition(user, AidStatus.UnderReview, to, amount);
    }

    if (fromRaw === AidStatus.Finance && toRaw === AidStatus.Approved) {
      return WorkflowEngine.canTransition(user, AidStatus.Finance, AidStatus.Approved, amount);
    }

    if (fromRaw === AidStatus.Approved && toRaw === AidStatus.Paid) {
      return WorkflowEngine.canTransition(user, AidStatus.Approved, AidStatus.Disbursement, amount);
    }

    return {
      allowed: false,
      reason: `غير مسموح بالانتقال من [${from}] إلى [${to}] لدور [${user.role}].`
    };
  },

  transitionRequest: async (
    request: AidRequest,
    toStatusRaw: AidStatus,
    user: User,
    activeOrgId: string,
    comments?: string,
    approvedValuePiasters?: number
  ): Promise<boolean> => {
    const amount =
      approvedValuePiasters !== undefined
        ? approvedValuePiasters
        : request.requestedAmount ||
          sumAidItemsPiasters(request.aidItems || [], 'requested');

    const toCanonical = normalizeWorkflowStatus(toStatusRaw);
    const validation = WorkflowEngine.canTransition(
      user,
      request.status,
      toCanonical,
      amount
    );
    if (!validation.allowed) {
      toast.error(validation.reason || 'غير مسموح بإتمام الإجراء');
      return false;
    }

    const needsIdempotency =
      toCanonical === AidStatus.Approved || toCanonical === AidStatus.Disbursement;
    const idempotencyKey = needsIdempotency ? generateWorkflowIdempotencyKey() : undefined;

    try {
      await postRequestTransition({
        requestId: request.id,
        targetStatus: toStatusRaw,
        organizationId: activeOrgId,
        idempotencyKey,
        comments
      });

      await WorkflowEngine.dispatchSmartNotifications(
        request,
        toCanonical,
        user,
        amount,
        comments
      );

      return true;
    } catch (err: unknown) {
      console.error('WorkflowEngine server transition error:', err);
      toast.error(err instanceof Error ? err.message : 'فشل انتقال الحالة على الخادم.');
      return false;
    }
  },

  dispatchSmartNotifications: async (
    request: AidRequest,
    toStatus: AidStatus,
    _actor: User,
    amount: number,
    comments?: string
  ) => {
    try {
      const normalized = normalizeWorkflowStatus(toStatus);

      if (normalized === AidStatus.UnderReview) {
        await sendNotification({
          recipientRole: UserRole.AdministrativeDirector,
          title: 'طلب بانتظار المراجعة الداخلية',
          message: `مسودة جديدة (${request.aidCategory}) بقيمة ${formatEgpFromPiasters(amount)} ج.م.`,
          data: { type: 'request', requestId: request.id }
        });
      } else if (normalized === AidStatus.Finance) {
        await sendNotification({
          recipientRole: UserRole.FinancialDirector,
          title: 'معاملة بانتظار التدقيق المالي',
          message: `طلب معتمد إدارياً (${formatEgpFromPiasters(amount)} ج.م).`,
          data: { type: 'request', requestId: request.id }
        });
      } else if (normalized === AidStatus.Approved) {
        if (amount > FINANCE_DIRECT_APPROVAL_LIMIT_PIASTERS) {
          await sendNotification({
            recipientRole: UserRole.ExecutiveDirector,
            title: 'اعتماد تنفيذي مطلوب',
            message: `مبلغ ${formatEgpFromPiasters(amount)} ج.م يتجاوز سقف المدير المالي.`,
            data: { type: 'request', requestId: request.id }
          });
        }
        await sendNotification({
          recipientId: request.createdBy,
          title: 'تم اعتماد الطلب',
          message: `طلبك (${request.aidCategory}) معتمد — بانتظار الصرف.`,
          data: { type: 'request', requestId: request.id }
        });
      } else if (normalized === AidStatus.Disbursement) {
        await sendNotification({
          recipientId: request.createdBy,
          title: 'تم الصرف',
          message: `صُرف ${formatEgpFromPiasters(amount)} ج.م للطلب ${request.id}.`,
          data: { type: 'request', requestId: request.id }
        });
      } else if (normalized === AidStatus.Rejected) {
        await sendNotification({
          recipientId: request.createdBy,
          title: 'رفض الطلب',
          message: comments || 'تم رفض الطلب بعد المراجعة.',
          data: { type: 'request', requestId: request.id }
        });
      } else if (normalized === AidStatus.Draft) {
        await sendNotification({
          recipientId: request.createdBy,
          title: 'إرجاع للمسودة',
          message: comments || 'يرجى استكمال البيانات.',
          data: { type: 'request', requestId: request.id }
        });
      }
    } catch (err) {
      console.error('dispatchSmartNotifications error:', err);
    }
  }
};
