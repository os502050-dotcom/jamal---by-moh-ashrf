import * as React from 'react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { motion } from 'framer-motion';
import {
  AlertCircle, ArrowRight, Check, CheckCircle2, Edit, ExternalLink, File, Info,
  Loader2, Paperclip, Plus, PlusCircle, Printer, Save, Search, Trash2, Upload,
  UserCheck, X, XCircle
} from 'lucide-react';
import {
  db, storage, collection as firestoreCollection, doc as firestoreDoc, setDoc,
  handleFirestoreError, OperationType, logActivity, sendNotification, ref as fbRef,
  uploadBytes, getDownloadURL, STORAGE_OPTIONAL_WARNING_MESSAGE, STORAGE_UPLOAD_ERROR_MESSAGE
} from '../../firebase';
import {
  AidItem, AidRequest, AidStatus, ApprovalInfo, Beneficiary,
  PERMISSIONS, User, UserRole
} from '../../types';
import {
  canMoveAidRequest,
  cn,
  createRequestTimelineEvent,
  formatDate,
  getAidStatusLabel,
  getRequestTotal
} from '../../lib/utils';
import { compressImage } from '../../lib/imageUtils';
import { RoleManager } from '../../services/governance/RoleManager';
import { WorkflowEngine } from '../../services/workflow/WorkflowEngine';
import {
  canCreateAidRequest,
  canUploadDeliveryProof,
  getAvailableWorkflowActions
} from '../../lib/governance/roleMatrix';
import { RequestWorkflowAuditPanel } from '../governance/RequestWorkflowAuditPanel';
import { offlineStorage } from '../../services/OfflineStorage';
import { useOrganization } from '../dashboard/OrganizationContext';
import { useSync } from '../../context/SyncContext';
import { getBrandedOrganizationName } from '../../config/branding';
import {
  aidItemToFormFields,
  createEmptyAidItemFormFields,
  formatEgpFromPiasters,
  MONEY_INPUT_STEP,
  persistAidItemFromForm,
  readAidValuePiasters,
  sumAidItemsPiasters,
  type AidItemFormFields
} from '../../lib/finance/money';
import { signatureValueToPrintHtml } from '../shared/SignatureDisplay';
import { buildSelectableProgramAxes } from '../../lib/policy/programAxes';

type SyncRequestToBudget = (
  requestId: string,
  requestData: any,
  userData: any,
  benName: string,
  organizationId?: string
) => Promise<void>;

const requireOrganizationId = (...candidates: Array<string | null | undefined>) => {
  const organizationId = candidates.find(value => typeof value === 'string' && value.trim().length > 0)?.trim();
  if (!organizationId) {
    throw new Error('organizationId is required for this write operation.');
  }
  return organizationId;
};

const hasPermission = (user: User, permission: string): boolean => {
  return RoleManager.hasPermission(user.role, permission, user.permissions);
};

const getOrganizationDisplayName = (orgId?: string | null) => {
  return getBrandedOrganizationName(orgId);
};

const toArabicDigits = (str: string | number) => str.toString();

const formatTime = (dateInput: string | number | Date | undefined | null) => {
  if (!dateInput) return '';
  try {
    const date = (typeof dateInput === 'string' || typeof dateInput === 'number') ? new Date(dateInput) : dateInput;
    if (isNaN(date.getTime())) return dateInput.toString();
    const hours = date.getHours().toString().padStart(2, '0');
    const minutes = date.getMinutes().toString().padStart(2, '0');
    return '\u200E' + toArabicDigits(`${hours}:${minutes}`);
  } catch {
    return dateInput.toString();
  }
};

const formatDateTime = (dateString: string | number | undefined | null) => {
  if (!dateString) return '';
  return `${formatDate(dateString)} ${formatTime(dateString)}`;
};

const fileToDataUrl = (file: File): Promise<string> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(reader.result as string);
    reader.onerror = () => reject(new Error('تعذرت معالجة الملف'));
    reader.readAsDataURL(file);
  });
};

const createPendingAttachment = async (
  file: File,
  category: string,
  storagePath: string,
  entityType: 'beneficiary' | 'aidRequest',
  entityId: string,
  organizationId: string,
  fieldPath: string,
  reason = 'storage_unavailable'
) => {
  const contentType = file.type || 'application/octet-stream';
  await offlineStorage.savePendingUpload({
    id: `${entityType}:${entityId}:${storagePath}`,
    entityType,
    entityId,
    organizationId,
    fieldPath,
    fileName: file.name,
    category,
    storagePath,
    contentType,
    size: file.size,
    lastModified: file.lastModified,
    dataUrl: await fileToDataUrl(file),
    lastError: reason
  });

  return {
    name: file.name,
    url: '',
    category,
    pendingUpload: true,
    storagePath,
    contentType,
    size: file.size,
    lastModified: file.lastModified,
    uploadError: reason
  };
};

function AlertModal({
  isOpen,
  onClose,
  title,
  message,
  buttonText = 'حسناً',
  type = 'error'
}: {
  isOpen: boolean,
  onClose: () => void,
  title: string,
  message: string,
  buttonText?: string,
  type?: 'error' | 'success' | 'info'
}) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
      <motion.div
        initial={{ opacity: 0, scale: 0.9, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        className="bg-white w-full max-w-md rounded-3xl shadow-2xl overflow-hidden p-8 text-center"
      >
        <div className={cn(
          "w-16 h-16 mx-auto rounded-2xl flex items-center justify-center mb-6",
          type === 'error' ? "bg-red-100 text-red-600" : type === 'success' ? "bg-emerald-100 text-emerald-600" : "bg-blue-100 text-blue-600"
        )}>
          {type === 'error' ? <AlertCircle className="w-8 h-8" /> : type === 'success' ? <CheckCircle2 className="w-8 h-8" /> : <Info className="w-8 h-8" />}
        </div>
        <h3 className="text-xl font-bold text-slate-900 mb-2">{title}</h3>
        <p className="text-slate-500 mb-8 leading-relaxed">{message}</p>
        <button
          onClick={onClose}
          className={cn(
            "w-full px-6 py-3 text-white rounded-xl font-bold transition-all shadow-lg",
            type === 'error' ? "bg-red-600 hover:bg-red-700 shadow-red-100" : type === 'success' ? "bg-emerald-600 hover:bg-emerald-700 shadow-emerald-100" : "bg-blue-600 hover:bg-blue-700 shadow-blue-100"
          )}
        >
          {buttonText}
        </button>
      </motion.div>
    </div>
  );
}

export function RequestDetailsModal({ request, beneficiary, onClose, user, onEdit, syncRequestToBudget }: { request: AidRequest, beneficiary: Beneficiary | undefined, onClose: () => void, user: User, onEdit?: () => void, syncRequestToBudget: SyncRequestToBudget }) {
  const { activeOrgId } = useOrganization();
  const activeOrgNameModule = getOrganizationDisplayName(activeOrgId);
  const [alert, setAlert] = useState<{ title: string, message: string } | null>(null);
  const workflowActions = getAvailableWorkflowActions(user, request);

  const handleUpdateStatus = async (newStatus: AidStatus) => {
    const transitionGuard = canMoveAidRequest(request, newStatus, user);
    if (!transitionGuard.allowed) {
      setAlert({ title: 'مسار غير مسموح', message: transitionGuard.reason || 'لا يمكن تنفيذ هذا الانتقال.' });
      return;
    }

    const organizationId = requireOrganizationId(activeOrgId);
    const updatePromise = (async () => {
      const ok = await WorkflowEngine.transitionRequest(request, newStatus, user, organizationId);
      if (!ok) throw new Error('workflow_transition_failed');

      const timelineEvent = createRequestTimelineEvent(request, newStatus, user);
      await setDoc(
        firestoreDoc(db, 'organizations', organizationId, 'aidRequests', request.id, 'timeline', timelineEvent.id),
        {
          ...timelineEvent,
          organizationId,
          createdAt: timelineEvent.timestamp,
          createdBy: user.uid
        }
      );
      await syncRequestToBudget(
        request.id,
        { ...request, status: newStatus, organizationId },
        user,
        beneficiary?.fullName || 'غير معروف',
        organizationId
      );
      await logActivity(user.uid, 'تحديث حالة الطلب', `تم تغيير حالة الطلب ${request.id} إلى ${getAidStatusLabel(newStatus)}`);
    })();

    toast.promise(updatePromise, {
      loading: 'جاري تحديث حالة الطلب والمزامنة...',
      success: () => {
        onClose();
        return 'تم تحديث حالة الطلب بنجاح';
      },
      error: 'فشل تحديث حالة الطلب. يرجى المحاولة مرة أخرى.'
    });

    try {
      await updatePromise;
    } catch (err) {
      if (String(err).includes('workflow_transition_failed')) return;
      handleFirestoreError(err, OperationType.UPDATE, 'aidRequests');
    }
  };

  const handlePrintReceipt = () => {
    const printWindow = window.open('', '_blank');
    if (!printWindow) return;

    const content = `
      <html dir="rtl">
        <head>
          <title>سند صرف مساعدة</title>
          <style>
            @import url('https://fonts.googleapis.com/css2?family=Amiri&display=swap');
            @page { size: A4; margin: 10mm; }
            body { font-family: 'Amiri', serif; padding: 20px; color: #333; font-size: 14px; line-height: 1.4; }
            .header { text-align: center; border-bottom: 2px solid #333; padding-bottom: 10px; margin-bottom: 20px; }
            .title { font-size: 20px; font-weight: bold; margin-bottom: 5px; }
            .row { display: flex; justify-content: space-between; margin-bottom: 10px; border-bottom: 1px dashed #ccc; padding-bottom: 3px; }
            .label { font-weight: bold; color: #666; }
            .footer { margin-top: 30px; display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 15px; }
            .signature-box { border: 1px solid #eee; padding: 10px; border-radius: 8px; text-align: center; }
            .signature-title { font-weight: bold; margin-bottom: 5px; border-bottom: 1px solid #eee; padding-bottom: 3px; font-size: 12px; }
            .signature-content { font-style: italic; font-size: 13px; color: #10b981; }
            .stamp { width: 100px; height: 100px; border: 3px double #10b981; border-radius: 50%; display: flex; align-items: center; justify-content: center; color: #10b981; font-weight: bold; transform: rotate(-15deg); margin: 0 auto; opacity: 0.6; }
          </style>
        </head>
        <body>
          <div class="header">
            <div style="display: flex; align-items: center; justify-content: center; gap: 20px; margin-bottom: 25px;">
              <img src="/branding/logo-icon.png" alt="Logo" style="width: 120px; height: 120px; object-fit: contain;" />
              <div style="text-align: right;">
                <div style="font-size: 32px; font-weight: 900; color: #0f172a;">${activeOrgNameModule}</div>
                <div style="font-size: 14px; font-weight: bold; color: #0F6A35; border-top: 2px solid #0F6A35; display: inline-block; padding-top: 2px;">سند صرف مساعدة مالية / عينية</div>
              </div>
            </div>
            <div style="margin-top: 5px; font-size: 14px; color: #64748b;">رقم السند: ${request.id.slice(0, 8).toUpperCase()}</div>
          </div>
          
          <div class="row"><span class="label">اسم المستفيد:</span> <span>${beneficiary?.fullName}</span></div>
          <div class="row"><span class="label">الرقم القومي:</span> <span>${beneficiary?.nationalId}</span></div>
          <div class="row"><span class="label">نوع المساعدة:</span> <span>${request.aidCategory}</span></div>
          <div class="row"><span class="label">الحالة:</span> <span style="font-weight: bold;">${request.status}</span></div>
          <div class="row"><span class="label">تاريخ الاعتماد:</span> <span>${formatDate(request.createdAt)}</span></div>
          
          <div style="margin-top: 20px; border: 1px solid #eee; padding: 10px; border-radius: 8px;">
            <div style="font-weight: bold; font-size: 12px; color: #666; margin-bottom: 5px; border-bottom: 1px solid #eee;">ملاحظات إضافية:</div>
            <div style="font-weight: 800; font-size: 16px; line-height: 1.6; color: #000; white-space: pre-wrap;">${request.committeeNotes || 'لا يوجد'}</div>
          </div>
          
          <div style="margin-top: 40px;">
            <p>أقر أنا الموقع أدناه باستلامي للمبلغ المذكور أعلاه كمعونة من البرنامج.</p>
          </div>

          <div class="footer">
            <div class="signature-box">
              <div class="signature-title">اعتماد لجنة الفحص</div>
              <div class="signature-content">${signatureValueToPrintHtml(request.inspectionApproval?.signature)}</div>
              <div style="font-size: 10px; color: #999; margin-top: 5px;">${request.inspectionApproval ? formatDateTime(request.inspectionApproval.timestamp) : ''}</div>
            </div>
            <div class="signature-box">
              <div class="signature-title">اعتماد المدير المالي</div>
              <div class="signature-content">${signatureValueToPrintHtml(request.financeApproval?.signature)}</div>
              <div style="font-size: 10px; color: #999; margin-top: 5px;">${request.financeApproval ? formatDateTime(request.financeApproval.timestamp) : ''}</div>
            </div>
            <div class="signature-box">
              <div class="signature-title">توقيع المستلم</div>
              <div style="margin-top: 20px;">..........................</div>
            </div>
          </div>

          <div style="margin-top: 40px; text-align: center; font-size: 10px; color: #999;">
            طبع بواسطة: ${user.name} في ${formatDateTime(new Date().toISOString())}
          </div>

          <script>window.print();</script>
        </body>
      </html>
    `;
    printWindow.document.write(content);
    printWindow.document.close();
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-2 sm:p-4 bg-slate-900/50 backdrop-blur-sm overflow-y-auto">
      <div className="bg-white w-full max-w-4xl rounded-3xl shadow-2xl overflow-hidden max-h-[98vh] flex flex-col my-auto">
        <div className="p-6 border-b border-slate-100 flex justify-between items-center bg-slate-50">
          <div className="flex items-center gap-3">
            <button onClick={onClose} className="p-2 hover:bg-slate-200 rounded-xl text-slate-500 transition-colors">
              <ArrowRight className="w-5 h-5" />
            </button>
            <h3 className="text-xl font-bold text-slate-900">تفاصيل طلب المساعدة</h3>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600"><X /></button>
        </div>
        <div className="p-8 space-y-6 overflow-y-auto">
          <div className="grid grid-cols-2 gap-8">
            <section>
              <h4 className="text-xs font-bold text-slate-400 uppercase mb-4 text-right">بيانات المستفيد</h4>
              <div className="space-y-2 text-right">
                <p className="font-bold text-slate-900">{beneficiary?.fullName}</p>
                <p className="text-sm text-slate-500">{beneficiary?.nationalId}</p>
                <p className="text-sm text-slate-500">{beneficiary?.phone}</p>
              </div>
            </section>
            <section>
              <h4 className="text-xs font-bold text-slate-400 uppercase mb-4 text-right">ملخص الطلب</h4>
              <div className="space-y-2 text-right">
                <p className="text-sm text-slate-600"><span className="font-bold">المحاور:</span> {request.aidCategory}</p>
                <p className="text-sm text-slate-600"><span className="font-bold">إجمالي المبلغ المعتمد:</span> {formatEgpFromPiasters(getRequestTotal(request))} ج.م</p>
                <p className="text-sm text-slate-600"><span className="font-bold">التاريخ:</span> {formatDate(request.createdAt)}</p>
              </div>
            </section>
          </div>
          <section className="space-y-3">
            <h4 className="text-xs font-bold text-slate-400 uppercase mb-2 text-right">تفاصيل المساعدات المطلوبة</h4>
            <div className="space-y-3">
              {request.aidItems && request.aidItems.length > 0 ? (
                request.aidItems.map((item, idx) => (
                  <div key={idx} className="bg-slate-50 p-4 rounded-2xl border border-slate-100 flex flex-col gap-1 text-right">
                    <div className="flex justify-between items-center mb-1">
                       <div className="flex items-center gap-2">
                         {readAidValuePiasters(item, 'approved') > 0 && (
                           <span className="text-[10px] font-bold text-emerald-600 bg-emerald-100/50 px-2 py-0.5 rounded-full">
                             معتمد: {formatEgpFromPiasters(readAidValuePiasters(item, 'approved'))} ج.م
                           </span>
                         )}
                       </div>
                       <span className="font-bold text-slate-800 text-sm">{item.type}</span>
                    </div>
                    <p className="text-xs font-bold text-slate-500">المبلغ المطلوب: {formatEgpFromPiasters(readAidValuePiasters(item, 'requested'))} ج.م</p>
                    <p className="text-lg font-bold text-slate-800 bg-white/50 p-4 rounded-lg mt-1 pr-3 border-r-2 border-emerald-500 whitespace-pre-wrap">
                      {item.caseDescription}
                    </p>
                  </div>
                ))
              ) : (
                <div className="bg-slate-50 p-4 rounded-2xl text-slate-600 text-sm leading-relaxed text-right">
                  {request.description}
                </div>
              )}
            </div>
          </section>

          <section className="space-y-3">
            <h4 className="text-xs font-bold text-slate-400 uppercase mb-2 text-right">ملاحظات اللجنة</h4>
            <div className="bg-slate-50 p-6 rounded-2xl border border-slate-100 text-slate-800 text-lg leading-relaxed font-bold whitespace-pre-wrap text-right">
              {request.committeeNotes || "لا توجد ملاحظات"}
            </div>
          </section>

          <section className="space-y-3">
            <h4 className="text-xs font-bold text-slate-400 uppercase mb-2 text-right">Timeline دورة حياة الطلب</h4>
            <div className="rounded-3xl border border-slate-100 bg-white p-4 space-y-3">
              <div className="flex gap-3 text-right">
                <div className="w-9 h-9 rounded-full bg-emerald-600 text-white flex items-center justify-center text-xs font-black shrink-0">
                  {user.name?.substring(0, 2) || 'م'}
                </div>
                <div className="flex-1 rounded-2xl bg-slate-50 p-3">
                  <p className="text-xs font-black text-slate-900">إنشاء الطلب</p>
                  <p className="text-[11px] font-bold text-slate-500">أضيف بواسطة: {request.createdBy || 'غير محدد'} - {formatDate(request.createdAt)}</p>
                </div>
              </div>
              {(request.timeline || []).map(event => (
                <div key={event.id} className="flex gap-3 text-right">
                  <div className="w-9 h-9 rounded-full bg-slate-900 text-white flex items-center justify-center text-xs font-black shrink-0">
                    {event.actorName?.substring(0, 2) || 'م'}
                  </div>
                  <div className="flex-1 rounded-2xl bg-slate-50 p-3 border border-slate-100">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <p className="text-xs font-black text-slate-900">{event.action}</p>
                      <span className="text-[10px] font-bold text-slate-400">{formatDate(event.timestamp)}</span>
                    </div>
                    <p className="text-[11px] font-bold text-slate-500 mt-1">
                      {getAidStatusLabel(event.fromStatus)} ← {getAidStatusLabel(event.toStatus)} بواسطة {event.actorName}
                    </p>
                    {event.notes && <p className="text-[11px] font-bold text-slate-600 mt-2">{event.notes}</p>}
                  </div>
                </div>
              ))}
            </div>
          </section>

          {request.attachments && request.attachments.length > 0 && (
            <section className="space-y-3">
              <h4 className="text-xs font-bold text-slate-400 uppercase mb-2 text-right">المرفقات والمستندات</h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {request.attachments.map((file, idx) => (
                  <a 
                    key={idx}
                    href={file.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-between p-3 bg-white border border-slate-200 rounded-xl hover:border-emerald-500 transition-all group"
                  >
                    <div className="flex flex-col overflow-hidden">
                      <div className="flex items-center gap-2">
                        <File className="w-4 h-4 text-slate-400 group-hover:text-emerald-600 shrink-0" />
                        <span className="text-xs font-bold text-slate-700 truncate">{file.name}</span>
                      </div>
                      {file.category && <span className="text-[9px] font-bold text-emerald-600/50 mr-6">{file.category}</span>}
                    </div>
                    <ExternalLink className="w-3 h-3 text-slate-300 group-hover:text-emerald-500" />
                  </a>
                ))}
              </div>
            </section>
          )}

          <RequestWorkflowAuditPanel
            requestId={request.id}
            organizationId={requireOrganizationId(activeOrgId)}
            user={user}
            className="mb-4"
          />

          <section className="pt-4 border-t border-slate-100">
            <div className="flex justify-between items-center mb-4">
              {(request.status === AidStatus.Paid || request.status === AidStatus.Disbursement) && (
                <button 
                  onClick={handlePrintReceipt}
                  className="flex items-center gap-2 text-emerald-600 hover:bg-emerald-50 px-4 py-2 rounded-xl transition-all font-bold"
                >
                  <Printer className="w-5 h-5" />
                  <span>طباعة سند الصرف</span>
                </button>
              )}
              {canUploadDeliveryProof(user) && request.status !== AidStatus.Paid && (
                <span className="text-xs font-bold text-emerald-700">رفع إثبات التسليم / مسح QR</span>
              )}
              <h4 className="text-sm font-bold text-slate-900 text-right">تحديث الحالة (Maker-Checker)</h4>
            </div>
            <div className="flex flex-wrap gap-2 justify-end">
              {workflowActions.map(action => (
                <button
                  key={action.status}
                  type="button"
                  onClick={() => handleUpdateStatus(action.status)}
                  className={cn(
                    'px-4 py-2 rounded-xl text-sm font-bold transition-colors',
                    action.status === AidStatus.Rejected
                      ? 'bg-red-100 text-red-700 hover:bg-red-200'
                      : action.status === AidStatus.Disbursement || action.status === AidStatus.Approved
                        ? 'bg-emerald-100 text-emerald-700 hover:bg-emerald-200'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  )}
                >
                  {action.label}
                </button>
              ))}
              {(user.role === UserRole.DataEntry || user.role === UserRole.FieldResearcher) &&
                request.status !== AidStatus.Paid &&
                request.status !== AidStatus.Disbursement && (
                <button 
                  onClick={() => onEdit && onEdit()} 
                  className="px-4 py-2 bg-white border-2 border-slate-200 text-slate-700 rounded-xl text-sm font-bold hover:bg-slate-50 transition-colors flex items-center gap-2"
                >
                  <Edit className="w-4 h-4 ml-1" />
                  تعديل المسودة
                </button>
              )}
            </div>
          </section>
        </div>
      </div>

      <AlertModal 
        isOpen={!!alert}
        onClose={() => setAlert(null)}
        title={alert?.title || ''}
        message={alert?.message || ''}
      />
    </div>
  );
}

export function AddRequestModal({ theme = 'emerald', onClose, user, beneficiaries, initialBeneficiaryId }: { theme?: string, onClose: () => void, user: User, beneficiaries: Beneficiary[], initialBeneficiaryId?: string }) {
  const { activeOrgId } = useOrganization();
  const selectableProgramAxes = buildSelectableProgramAxes(activeOrgId);
  const activeOrgNameModule = getOrganizationDisplayName(activeOrgId);
  const { queueOperation } = useSync();
  const modalStyles = {
    emerald: {
      accent: "emerald",
      accentColor: "text-emerald-600",
      accentBg: "bg-emerald-600",
      accentBgSoft: "bg-emerald-50",
      accentBorder: "border-emerald-100",
      ring: "focus:ring-emerald-500",
      button: "bg-emerald-600 text-white hover:bg-emerald-700 shadow-emerald-100"
    },
    professional: {
      accent: "blue",
      accentColor: "text-blue-600",
      accentBg: "bg-blue-600",
      accentBgSoft: "bg-blue-50",
      accentBorder: "border-blue-100",
      ring: "focus:ring-blue-500",
      button: "bg-blue-600 text-white hover:bg-blue-700 shadow-blue-100"
    },
    warm: {
      accent: "amber",
      accentColor: "text-amber-600",
      accentBg: "bg-amber-600",
      accentBgSoft: "bg-amber-50",
      accentBorder: "border-amber-100",
      ring: "focus:ring-amber-500",
      button: "bg-amber-600 text-white hover:bg-amber-700 shadow-amber-900/30"
    }
  };

  const currentStyle = modalStyles[theme as keyof typeof modalStyles] || modalStyles.emerald;
  const canManageCommitteeDecision =
    user.role === UserRole.Admin ||
    user.role === UserRole.AdministrativeDirector ||
    hasPermission(user, PERMISSIONS.APPROVE_INSPECTION) ||
    hasPermission(user, PERMISSIONS.REQUESTS_APPROVE);

  const [formData, setFormData] = useState({
    beneficiaryId: '',
    aidItems: [createEmptyAidItemFormFields()] as AidItemFormFields[],
    committeeDecision: '',
    paymentMethod: '',
    decisionDate: '',
    committeeNotes: '',
    attachments: [] as { name: string, url: string }[]
  });
  const [benSearch, setBenSearch] = useState('');

  useEffect(() => {
    if (initialBeneficiaryId) {
      const b = beneficiaries.find(ben => ben.id === initialBeneficiaryId);
      if (b) {
        setFormData(prev => ({
          ...prev, 
          beneficiaryId: b.id,
          aidItems: prev.aidItems.map((item, idx) => 
            idx === 0 ? { ...item, caseDescription: b.notes || '' } : item
          )
        }));
        setBenSearch(b.fullName);
      }
    }
  }, [initialBeneficiaryId, beneficiaries]);

  const [selectedFiles, setSelectedFiles] = useState<{ file: File, category: string }[]>([]);
  const [isUploading, setIsUploading] = useState(false);
  const [isCompressing, setIsCompressing] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const addAidItem = () => {
    if (formData.aidItems.length < 3) {
      setFormData({
        ...formData,
        aidItems: [...formData.aidItems, createEmptyAidItemFormFields()]
      });
    } else {
      toast.error('يمكنك إضافة 3 أنواع كحد أقصى');
    }
  };

  const removeAidItem = (index: number) => {
    if (formData.aidItems.length > 1) {
      setFormData({
        ...formData,
        aidItems: formData.aidItems.filter((_, i) => i !== index)
      });
    }
  };

  const updateAidItem = (index: number, fieldOrUpdates: keyof AidItemFormFields | Partial<AidItemFormFields>, value?: any) => {
    setFormData(prev => {
      const newItems = [...prev.aidItems];
      if (typeof fieldOrUpdates === 'string') {
        newItems[index] = { ...newItems[index], [fieldOrUpdates]: value };
      } else {
        newItems[index] = { ...newItems[index], ...fieldOrUpdates };
      }
      return { ...prev, aidItems: newItems };
    });
  };

  const handlePrint = () => {
    const beneficiary = beneficiaries.find(b => b.id === formData.beneficiaryId);
    const printWindow = window.open('', '_blank');
    if (!printWindow) return;

    printWindow.document.write(`
      <html>
        <head>
          <title>نموذج طلب مساعدة - ${beneficiary?.fullName || 'جديد'}</title>
          <style>
            @import url('https://fonts.googleapis.com/css2?family=Noto+Sans+Arabic:wght@400;500;600;700&display=swap');
            @page { size: A4; margin: 8mm; }
            body { 
              margin: 0; padding: 0; font-family: "Noto Sans Arabic", sans-serif; direction: rtl;
              background: white; color: #1e293b; font-size: 11.5px; line-height: 1.4;
            }
            .header { text-align: center; border-bottom: 2px solid #0F6A35; padding-bottom: 8px; margin-bottom: 15px; }
            .logo { font-size: 20px; font-weight: 900; color: #0F6A35; }
            .form-title { font-size: 18px; font-weight: bold; margin-top: 2px; }
            .date-ref { display: flex; justify-content: space-between; margin-bottom: 15px; font-weight: bold; font-size: 11px; }
            .content { margin-bottom: 15px; }
            .content p { margin-bottom: 8px; }
            .input-line { border-bottom: 1px dotted #000; min-width: 120px; display: inline-block; }
            .table { width: 100%; border-collapse: collapse; margin: 10px 0; }
            .table th, .table td { border: 1px solid #cbd5e1; padding: 8px; text-align: right; }
            .table th { background: #f8fafc; font-weight: bold; width: 25%; font-size: 11px; }
            .aid-items { margin: 10px 0; border: 1px solid #cbd5e1; border-radius: 6px; overflow: hidden; }
            .aid-item { padding: 8px; border-bottom: 1px solid #e2e8f0; page-break-inside: avoid; }
            .aid-item:last-child { border-bottom: none; }
            .decision-box { border: 2px solid #0F6A35; padding: 12px; border-radius: 8px; margin-top: 15px; page-break-inside: avoid; }
            .decision-title { font-weight: 900; color: #0F6A35; text-decoration: underline; margin-bottom: 8px; display: block; font-size: 13px; }
            .signatures { display: grid; grid-template-columns: repeat(3, 1fr); gap: 15px; margin-top: 30px; text-align: center; page-break-inside: avoid; }
            .sig-title { font-weight: bold; margin-bottom: 30px; font-size: 11px; }
            @media print {
              .no-print { display: none; }
            }
          </style>
        </head>
        <body>
          <div class="header" style="display: flex; align-items: center; justify-content: center; gap: 20px; border-bottom: 2px solid #0F6A35; padding-bottom: 10px; margin-bottom: 15px;">
            <img src="/branding/logo-icon.png" alt="Logo" style="width: 100px; height: 100px; object-fit: contain;" />
            <div style="text-align: right;">
              <div class="logo">${activeOrgNameModule}</div>
              <div class="form-title">استمارة طلب مساعده</div>
            </div>
          </div>

          <div class="date-ref">
            <div>التاريخ: ${formatDate(new Date())}</div>
            <div>رقم الطلب: .....................</div>
          </div>

          <div class="content">
            <p>السيد / مدير "${activeOrgNameModule}" ،، تحية طيبة وبعد ،،</p>
            <p>أتقدم لسيادتكم بطلب الحصول على مساعدة وذلك نظراً لظروفي الموضحة أدناه:</p>
            
            <table class="table">
              <tr><th>اسم المستفيد</th><td>${beneficiary?.fullName || '............................................................'}</td></tr>
              <tr><th>الرقم القومي</th><td>${beneficiary?.nationalId || '............................................................'}</td></tr>
            </table>

            <p style="font-weight: bold;">أولاً: أنواع المساعدات المطلوبة:</p>
            <div class="aid-items">
              ${formData.aidItems.map((item, idx) => `
                <div class="aid-item">
                  <strong>${idx + 1}- النوع: ${item.type || '................'}</strong>
                  <span> (المبلغ المطلوب: ${item.requestedValueEgp || '...........'} ج.م)</span>
                  <p style="margin-top: 5px; color: #000; font-size: 14px; font-weight: 800;">الوصف: ${item.caseDescription || '................................................'}</p>
                </div>
              `).join('')}
            </div>

            <p>وتفضلوا بقبول فائق الاحترام والتقدير،،</p>
            <p style="text-align: left; margin-left: 50px;">مقدمه لسيادتكم: ${beneficiary?.fullName || '...........................'}</p>
            <p style="text-align: left; margin-left: 50px;">التوقيع: ...........................</p>
          </div>

          <div class="decision-box">
            <span class="decision-title">خاص بقرار اللجنة المختصة:</span>
            <p>بعد الاطلاع على البحث الاجتماعي والمستندات المقدمة، قررت اللجنة ما يلي:</p>
            ${formData.aidItems.map((item, idx) => `
              <p> ( &nbsp;&nbsp; ) الموافقة على صرف مبلغ <span class="input-line" style="min-width: 100px;">${item.approvedValueEgp || ''}</span> ج.م لنوع (${item.type})</p>
            `).join('')}
            <p> ( &nbsp;&nbsp; ) رفض الطلب للأسباب التالية <span class="input-line" style="min-width: 300px;"></span></p>
            <p> ( &nbsp;&nbsp; ) تأجيل الطلب لاستكمال <span class="input-line" style="min-width: 300px;"></span></p>

            <div style="margin-top: 15px; border-top: 1px solid #e2e8f0; padding-top: 10px;">
              <span style="font-weight: 800; font-size: 14px; display: block; border-right: 4px solid #0F6A35; padding-right: 10px; margin-bottom: 5px;">ملاحظات إضافية:</span>
              <div style="font-weight: 800; font-size: 18px; line-height: 1.6; color: #000; padding: 10px; background: #f8fafc; border-radius: 8px; white-space: pre-wrap;">
                ${formData.committeeNotes || '................................................................................................................................................................................................................................................................................'}
              </div>
            </div>

            <div class="signatures">
              <div><div class="sig-title">رئيس لجنة الفحص</div>...........................</div>
              <div><div class="sig-title">المدير المالي</div>...........................</div>
              <div><div class="sig-title">رئيس مجلس الإدارة</div>...........................</div>
            </div>
          </div>

          <script>window.onload = () => { window.print(); window.close(); };</script>
        </body>
      </html>
    `);
    printWindow.document.close();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canCreateAidRequest(user)) {
      toast.error('ليس لديك صلاحية إنشاء طلبات المساعدة — محظور لتعارض المصالح أو نطاق الدور');
      return;
    }

    setIsUploading(true);
    let attachmentUploadSkipped = false;
    
    const savePromise = async () => {
      try {
        const organizationId = requireOrganizationId(activeOrgId);
        const id = firestoreDoc(firestoreCollection(db, 'organizations', organizationId, 'aidRequests')).id;
        
        // Upload files in parallel
        const uploadPromises = selectedFiles.map(async ({ file, category }) => {
          const safeCategory = category.replace(/\s/g, '_');
          const storagePath = `organizations/${organizationId}/requests/${id}/attachments/${safeCategory}/${Date.now()}_${file.name}`;
          try {
            const fileRef = fbRef(storage, storagePath);
            const snapshot = await uploadBytes(fileRef, file);
            const url = await getDownloadURL(snapshot.ref);
            return { name: file.name, url, category };
          } catch (uploadErr) {
            console.error("File upload failed in request:", file.name, uploadErr);
            attachmentUploadSkipped = true;
            return createPendingAttachment(file, category, storagePath, 'aidRequest', id, organizationId, 'attachments');
          }
        });
        const uploadedAttachments = await Promise.all(uploadPromises);
        const selectedOperationalYear = Number(localStorage.getItem('wama_runtime_selected_year'));
        const operationYear = selectedOperationalYear || new Date().getFullYear();

        const persistedAidItems = formData.aidItems.map(item =>
          persistAidItemFromForm(item, { includeApproved: canManageCommitteeDecision })
        );

        const requestPayload = {
          ...formData,
          committeeDecision: canManageCommitteeDecision ? formData.committeeDecision : '',
          committeeNotes: canManageCommitteeDecision ? formData.committeeNotes : '',
          decisionDate: canManageCommitteeDecision ? formData.decisionDate : '',
          aidItems: canManageCommitteeDecision
            ? persistedAidItems
            : persistedAidItems.map(item => ({ ...item, approvedValuePiasters: 0 })),
          id,
          organizationId,
          aidCategory: formData.aidItems.map(i => i.type).filter(Boolean).join(' - '),
          requestedAmount: sumAidItemsPiasters(persistedAidItems, 'requested'),
          description: formData.aidItems.map(i => `${i.type}: ${i.caseDescription}`).join('\n'),
          attachments: uploadedAttachments,
          status: AidStatus.Draft,
          createdBy: user.uid,
          createdAt: new Date().toISOString(),
          year: operationYear
        };

        await queueOperation('CREATE_REQUEST', id, requestPayload);
        
        // Background logs and notifications
        logActivity(user.uid, 'إنشاء طلب مساعدة', `تم إنشاء طلب جديد للمستفيد ID: ${formData.beneficiaryId}`).catch(console.error);
        
        // Send notification to Inspection Manager
        const beneficiaryData = beneficiaries.find(b => b.id === formData.beneficiaryId);
        sendNotification({
          recipientRole: UserRole.AdministrativeDirector,
          title: 'طلب مساعدة جديد',
          message: 'تم تسجيل طلب مساعدة جديد ويحتاج إلى مراجعة لجنة الفحص.',
          data: {
            type: 'request',
            beneficiaryName: beneficiaryData?.fullName || 'غير معروف',
            requestId: id,
            employeeName: user.name,
            createdAt: new Date().toISOString()
          }
        }).catch(console.error);
      } catch (err) {
        console.error("Add request operation failed:", err);
        throw err;
      }
    };

    toast.promise(savePromise(), {
      loading: 'جاري معالجة المستندات وتسجيل الطلب... يرجى الانتظار قليلاً',
      success: () => {
        setIsUploading(false);
        onClose();
        if (attachmentUploadSkipped) {
          toast.warning(STORAGE_OPTIONAL_WARNING_MESSAGE);
        }
        return 'تم تسجيل طلب المساعدة بنجاح وإرساله للمراجعة';
      },
      error: (err) => {
        setIsUploading(false);
        const errorMessage = err instanceof Error ? err.message : String(err);
        if (errorMessage === STORAGE_UPLOAD_ERROR_MESSAGE) {
          return STORAGE_UPLOAD_ERROR_MESSAGE;
        }
        if (errorMessage.includes('Insufficient permissions')) {
          return 'عذراً، لا تمتلك الصلاحيات الكافية لهذه العملية.';
        }
        return 'فشل تسجيل الطلب. يرجى المحاولة مرة أخرى.';
      }
    });
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-2 sm:p-4 bg-slate-900/50 backdrop-blur-sm overflow-y-auto">
      <div className="bg-white w-full max-w-6xl rounded-3xl shadow-2xl overflow-hidden max-h-[98vh] flex flex-col my-auto">
        <div className="p-6 border-b border-slate-100 flex justify-between items-center bg-slate-50">
          <div className="flex items-center gap-3">
            <button onClick={onClose} className="p-2 hover:bg-slate-200 rounded-xl text-slate-500 transition-colors">
              <ArrowRight className="w-5 h-5" />
            </button>
            <h3 className="text-xl font-bold text-slate-900">إنشاء طلب مساعدة</h3>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600"><X /></button>
        </div>
        <form onSubmit={handleSubmit} className="p-5 sm:p-6 md:p-8 space-y-6 md:space-y-8 overflow-y-auto">
          <div className="space-y-4">
            <div className="space-y-2">
              <label className="text-sm font-bold text-slate-700">البحث عن مستفيد (الاسم أو الرقم القومي)</label>
              <div className="relative">
                <input 
                  type="text"
                  placeholder="ابدأ بكتابة اسم المستفيد للبحث..."
                  className={cn(
                    "w-full px-4 py-3 bg-slate-50 rounded-xl border-none transition-all pr-10",
                    currentStyle.ring
                  )}
                  onChange={(e) => {
                    setBenSearch(e.target.value);
                    if (formData.beneficiaryId) setFormData({...formData, beneficiaryId: ''});
                  }}
                  value={benSearch}
                  required={!formData.beneficiaryId}
                />
                <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              </div>
            </div>

            {benSearch.length > 1 && !formData.beneficiaryId && (
              <div className="max-h-60 overflow-y-auto bg-white border border-slate-200 rounded-2xl shadow-xl p-2 space-y-1 animate-in zoom-in-95 duration-200 z-10 relative">
                {beneficiaries
                  .filter(b => 
                    b.fullName.toLowerCase().includes(benSearch.toLowerCase()) || 
                    b.nationalId.includes(benSearch) ||
                    (b.beneficiaryCode && b.beneficiaryCode.toLowerCase().includes(benSearch.toLowerCase()))
                  )
                  .slice(0, 8)
                  .map(b => (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => {
                        setFormData({
                          ...formData, 
                          beneficiaryId: b.id,
                          aidItems: formData.aidItems.map((item, idx) => 
                            idx === 0 ? { ...item, caseDescription: b.notes || '' } : item
                          )
                        });
                        setBenSearch(b.fullName);
                      }}
                      className={cn(
                        "w-full text-right px-4 py-3 rounded-xl transition-all border border-transparent group",
                        theme === 'warm' ? "hover:bg-amber-50 hover:border-amber-100" : "hover:bg-emerald-50 hover:border-emerald-100"
                      )}
                    >
                      <div className="flex justify-between items-center">
                        <span className={cn("font-bold text-slate-900 group-hover:" + currentStyle.accentColor)}>{b.fullName}</span>
                        <span className="text-[10px] font-mono bg-slate-100 px-2 py-0.5 rounded text-slate-500">{b.beneficiaryCode}</span>
                      </div>
                      <p className="text-[10px] text-slate-400 font-bold mt-0.5">{b.nationalId}</p>
                    </button>
                  ))
                }
                {beneficiaries.filter(b => b.fullName.includes(benSearch) || b.nationalId.includes(benSearch)).length === 0 && (
                  <div className="p-4 text-center text-slate-400 text-xs font-bold">لا يوجد مستفيد مطابق</div>
                )}
              </div>
            )}
            
            {formData.beneficiaryId && (
              <div className={cn("p-4 rounded-2xl flex justify-between items-center border animate-in fade-in duration-300", currentStyle.accentBgSoft, currentStyle.accentBorder)}>
                <div className="flex items-center gap-3">
                  <div className={cn("w-10 h-10 rounded-xl flex items-center justify-center text-white shadow-lg", currentStyle.accentBg)}>
                    <UserCheck className="w-5 h-5" />
                  </div>
                  <div>
                    <p className={cn("font-black text-sm", currentStyle.accentColor.replace('text-', 'text-'))}>
                      {beneficiaries.find(b => b.id === formData.beneficiaryId)?.fullName}
                    </p>
                    <p className={cn("text-[10px] font-bold", currentStyle.accentColor)}>
                      {beneficiaries.find(b => b.id === formData.beneficiaryId)?.nationalId}
                    </p>
                  </div>
                </div>
                <button 
                  type="button"
                  onClick={() => {
                    setFormData({...formData, beneficiaryId: ''});
                    setBenSearch('');
                  }}
                  className="p-2 text-red-500 hover:bg-red-50 rounded-xl transition-colors"
                  title="تغيير المستفيد"
                >
                  <XCircle className="w-5 h-5" />
                </button>
              </div>
            )}
          </div>

          {/* Section 1: Request Data (Moved to top as requested) */}
          <section className="space-y-4 md:space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
              <h4 className={cn("font-bold", currentStyle.accentColor)}>أولاً: بيانات الطلب</h4>
              <button 
                type="button"
                onClick={addAidItem}
                className={cn(
                  "min-h-[44px] flex items-center gap-1.5 text-xs font-bold px-3 py-2 rounded-xl transition-colors border whitespace-nowrap",
                  theme === 'warm' ? "text-amber-700 border-amber-200 hover:bg-amber-50" : "text-emerald-600 border-emerald-200 hover:bg-emerald-50"
                )}
              >
                <PlusCircle className="w-4 h-4" />
                إضافة نوع مساعدة آخر (بحد أقصى ٣)
              </button>
            </div>

            <div className="space-y-4 md:space-y-6">
              {formData.aidItems.map((item, idx) => (
                <div key={idx} className="p-4 sm:p-5 bg-slate-50 rounded-2xl border border-slate-200 relative group animate-in fade-in slide-in-from-top-4 duration-300">
                  {formData.aidItems.length > 1 && (
                    <button 
                      type="button"
                      onClick={() => removeAidItem(idx)}
                      className="absolute top-4 left-4 p-1.5 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-all"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                  
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 md:gap-6 mb-4">
                    <div className="space-y-2 min-w-0">
                      <label className="text-xs font-bold text-slate-500 block">نوع المساعدة المطلوبة {idx + 1}</label>
                      <select 
                        required
                        className={cn(
                          "w-full min-h-[44px] px-4 py-3 bg-white rounded-xl border border-slate-200 transition-all shadow-sm text-sm",
                          currentStyle.ring
                        )}
                        value={item.type}
                        onChange={e => {
                          updateAidItem(idx, { type: e.target.value, programAxis: e.target.value });
                        }}
                      >
                        <option value="" disabled hidden>اختر الفئة...</option>
                        {selectableProgramAxes.map(cat => <option key={cat} value={cat}>{cat}</option>)}
                      </select>
                    </div>
                    <div className="space-y-2 min-w-0">
                      <label className="text-xs font-bold text-slate-500 block">قيمة المساعدة المطلوبة</label>
                      <div className="relative">
                        <input 
                          type="number" 
                          required
                          min="0.01"
                          step={MONEY_INPUT_STEP}
                          className={cn(
                            "w-full min-h-[44px] pl-12 pr-4 py-3 bg-white rounded-xl border border-slate-200 transition-all shadow-sm text-sm tabular-nums",
                            currentStyle.ring
                          )}
                          value={item.requestedValueEgp} 
                          onChange={e => updateAidItem(idx, 'requestedValueEgp', e.target.value)} 
                        />
                        <span className="absolute left-4 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">ج.م</span>
                      </div>
                    </div>
                  </div>
                  <div className="space-y-2">
                    <label className="text-xs font-bold text-slate-500 block">وصف مختصر للحالة لاستحقاق هذا النوع</label>
                    <textarea 
                      required
                      placeholder="اشرح باختصار سبب الاحتياج لهذا النوع من المساعدة..."
                      className={cn(
                        "w-full px-4 py-3 bg-white rounded-xl border border-slate-200 min-h-[6rem] transition-all shadow-sm text-sm leading-relaxed",
                        currentStyle.ring
                      )}
                      value={item.caseDescription} 
                      onChange={e => updateAidItem(idx, 'caseDescription', e.target.value)}
                    ></textarea>
                  </div>
                </div>
              ))}
            </div>

            <div className="space-y-3 pt-4 border-t border-slate-100">
              <label className="text-sm font-bold text-slate-700 block">المرفقات والمستندات المؤيدة للطلب</label>
              <div 
                onClick={() => fileInputRef.current?.click()}
                className="border-2 border-dashed border-slate-200 rounded-2xl p-6 hover:bg-slate-50 transition-colors cursor-pointer flex flex-col items-center justify-center gap-2 group"
              >
                <input 
                  type="file" 
                  ref={fileInputRef} 
                  className="hidden" 
                  multiple 
                  onChange={async e => {
                    if (e.target.files) {
                      const filesArr = Array.from(e.target.files);
                      setIsCompressing(true);
                      try {
                        const processedFiles = await Promise.all(
                          filesArr.map(async file => {
                            if (file.type.startsWith('image/')) {
                              try {
                                return (await compressImage(file)) as File;
                              } catch (err) {
                                console.error("Compression failed", err);
                                return file;
                              }
                            }
                            return file;
                          })
                        );
                        const withCategory = processedFiles.map(f => ({ file: f, category: 'عام' }));
                        setSelectedFiles(prev => [...prev, ...withCategory]);
                      } finally {
                        setIsCompressing(false);
                      }
                    }
                  }} 
                />
                <div className={cn(
                  "w-12 h-12 rounded-full bg-slate-100 flex items-center justify-center text-slate-400 transition-colors",
                  theme === 'warm' ? "group-hover:bg-amber-50 group-hover:text-amber-600" : "group-hover:bg-emerald-50 group-hover:text-emerald-500"
                )}>
                  <Upload className="w-6 h-6" />
                </div>
                <div className={cn("text-xs font-bold text-slate-400 transition-colors", theme === 'warm' ? "group-hover:text-amber-700" : "group-hover:text-emerald-600")}>اضغط لرفع المرفقات (تقارير طبية، مستندات الحالة، إلخ)</div>
              </div>

              {selectedFiles.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {selectedFiles.map((item, idx) => (
                    <div key={idx} className={cn("p-3 rounded-xl border flex flex-col gap-2", theme === 'warm' ? "bg-amber-50 border-amber-100" : "bg-emerald-50 border-emerald-100")}>
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2 overflow-hidden">
                          <Paperclip className={cn("w-4 h-4 shrink-0", currentStyle.accentColor)} />
                          <span className={cn("text-xs font-bold truncate", theme === 'warm' ? "text-amber-900" : "text-emerald-700")}>{item.file.name}</span>
                        </div>
                        <button 
                          type="button" 
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedFiles(prev => prev.filter((_, i) => i !== idx));
                          }}
                          className="text-emerald-600 hover:text-red-500 transition-colors"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                      
                      <div className="flex items-center gap-2 mt-1 pt-2 border-t border-emerald-100/50">
                        <span className="text-[10px] font-bold text-emerald-600/50 whitespace-nowrap">مجلد الحفظ:</span>
                        <select
                          value={item.category}
                          onChange={(e) => {
                            const newFiles = [...selectedFiles];
                            newFiles[idx].category = e.target.value;
                            setSelectedFiles(newFiles);
                          }}
                          className={cn("w-full text-[10px] font-bold bg-white/50 border-none rounded-lg focus:ring-0 px-2 py-1", theme === 'warm' ? "text-amber-700" : "text-emerald-700")}
                        >
                          <option value="عام">عام</option>
                          <option value="تقارير طبية">تقارير طبية</option>
                          <option value="بحث اجتماعي">بحث اجتماعي</option>
                          <option value="مستندات الدخل">مستندات الدخل</option>
                          <option value="أخرى">أخرى</option>
                        </select>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>

          {/* Section 2: Committee Decision */}
          {canManageCommitteeDecision && (
          <section className="space-y-4 pt-6 border-t border-slate-100">
            <h4 className={cn("font-bold border-b pb-2", currentStyle.accentColor)}>ثانياً: قرار اللجنة</h4>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-500">قرار اللجنة النهائي</label>
                <select className={cn("w-full px-4 py-3 bg-slate-50 rounded-xl border-none", currentStyle.ring)} value={formData.committeeDecision} onChange={e => setFormData({...formData, committeeDecision: e.target.value})}>
                  <option value="">اختر...</option>
                  <option value="موافقة">موافقة</option>
                  <option value="رفض">رفض</option>
                  <option value="تأجيل">تأجيل</option>
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-500">طريقة الصرف</label>
                <select className={cn("w-full px-4 py-3 bg-slate-50 rounded-xl border-none", currentStyle.ring)} value={formData.paymentMethod} onChange={e => setFormData({...formData, paymentMethod: e.target.value})}>
                  <option value="" disabled hidden>اختر الطريقة...</option>
                  <option value="نقدي">نقدي</option>
                  <option value="عيني">عيني</option>
                  <option value="تحويل للجهة المختصة">تحويل للجهة المختصة</option>
                </select>
              </div>
            </div>

            <div className={cn("space-y-4 p-6 rounded-3xl border", currentStyle.accentBgSoft, currentStyle.accentBorder)}>
              <label className={cn("text-sm font-bold block mb-2", theme === 'warm' ? "text-amber-900" : "text-emerald-700")}>تحديد المبالغ المعتمدة لكل نوع:</label>
              <div className="space-y-4">
                {formData.aidItems.map((item, idx) => (
                  <div key={idx} className="flex flex-col md:flex-row md:items-center gap-4 bg-white p-4 rounded-xl shadow-sm">
                    <div className="flex-1">
                      <span className="text-xs font-bold text-slate-400 block mb-1">النوع {idx + 1}</span>
                      <span className="text-sm font-bold text-slate-700">{item.type || 'لم يحدد بعد'}</span>
                    </div>
                    <div className="w-full md:w-48">
                      <label className="text-[10px] font-bold text-slate-400 block mb-1">المبلغ المعتمد (ج.م)</label>
                      <input 
                        type="number"
                        min="0"
                        step={MONEY_INPUT_STEP}
                        className={cn("w-full px-3 py-2 bg-slate-50 rounded-lg border-none text-sm font-bold", currentStyle.ring)}
                        value={item.approvedValueEgp || ''} 
                        onChange={e => updateAidItem(idx, 'approvedValueEgp', e.target.value)} 
                        placeholder="0.00"
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-500">تاريخ القرار</label>
                <input type="date" className={cn("w-full px-4 py-3 bg-slate-50 rounded-xl border-none", currentStyle.ring)} value={formData.decisionDate} onChange={e => setFormData({...formData, decisionDate: e.target.value})} />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-500">ملاحظات اللجنة</label>
                <textarea className={cn("w-full px-4 py-3 bg-slate-50 rounded-xl border-none h-32 font-bold text-lg", currentStyle.ring)} value={formData.committeeNotes} onChange={e => setFormData({...formData, committeeNotes: e.target.value})} placeholder="أي شروط أو ملاحظات إضافية..."></textarea>
              </div>
            </div>
          </section>
          )}

          <div className="flex flex-col sm:flex-row flex-wrap gap-3 p-5 sm:p-6 md:p-8 bg-slate-50 border-t border-slate-200">
            <button 
              type="submit" 
              disabled={isUploading || isCompressing}
              className={cn("min-h-[44px] flex-1 sm:flex-[2] py-3.5 sm:py-4 rounded-2xl font-bold transition-all shadow-lg flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed", currentStyle.button)}
            >
              {isUploading ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" />
                  جاري الحفظ والمزامنة...
                </>
              ) : isCompressing ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" />
                  جاري تجهيز المرفقات لسرعة الرفع...
                </>
              ) : (
                <>
                  <Check className="w-5 h-5" />
                  حفظ طلب المساعدة
                </>
              )}
            </button>
            <button 
              type="button"
              onClick={handlePrint}
              className="min-h-[44px] flex-1 py-3.5 sm:py-4 bg-white text-slate-600 rounded-2xl font-bold hover:bg-slate-50 transition-all flex items-center justify-center gap-2 border border-slate-200"
            >
              <Printer className="w-5 h-5" />
              طباعة الطلب
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function EditRequestModal({ request, onClose, user, beneficiaries, syncRequestToBudget }: { request: AidRequest, onClose: () => void, user: User, beneficiaries: Beneficiary[], syncRequestToBudget: SyncRequestToBudget }) {
  const { activeOrgId } = useOrganization();
  const selectableProgramAxes = useMemo(() => {
    const axes = new Set(buildSelectableProgramAxes(activeOrgId));
    (request.aidItems || []).forEach((item) => {
      const value = (item.type || item.programAxis || '').trim();
      if (value) axes.add(value);
    });
    return Array.from(axes).sort((a, b) => a.localeCompare(b, 'ar'));
  }, [activeOrgId, request.aidItems]);
  const [formData, setFormData] = useState({
    beneficiaryId: request.beneficiaryId,
    aidItems: (request.aidItems || [createEmptyAidItemFormFields()]).map(aidItemToFormFields),
    committeeNotes: request.committeeNotes || '',
    attachments: request.attachments || []
  });

  const [selectedFiles, setSelectedFiles] = useState<{ file: File, category: string }[]>([]);
  const [isUploading, setIsUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const addAidItem = () => {
    if (formData.aidItems.length < 3) {
      setFormData({
        ...formData,
        aidItems: [...formData.aidItems, createEmptyAidItemFormFields()]
      });
    } else {
      toast.error('يمكنك إضافة 3 أنواع كحد أقصى');
    }
  };

  const removeAidItem = (index: number) => {
    if (formData.aidItems.length > 1) {
      setFormData({
        ...formData,
        aidItems: formData.aidItems.filter((_, i) => i !== index)
      });
    }
  };

  const updateAidItem = (index: number, fieldOrUpdates: keyof AidItemFormFields | Partial<AidItemFormFields>, value?: any) => {
    setFormData(prev => {
      const newItems = [...prev.aidItems];
      if (typeof fieldOrUpdates === 'string') {
        newItems[index] = { ...newItems[index], [fieldOrUpdates]: value };
      } else {
        newItems[index] = { ...newItems[index], ...fieldOrUpdates };
      }
      return { ...prev, aidItems: newItems };
    });
  };

  const removeExistingAttachment = (idx: number) => {
    setFormData(prev => ({
      ...prev,
      attachments: prev.attachments?.filter((_, i) => i !== idx)
    }));
  };

  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canCreateAidRequest(user)) {
      toast.error('ليس لديك صلاحية تعديل مسودات طلبات المساعدة');
      return;
    }

    setIsUploading(true);
    let attachmentUploadSkipped = false;
    
    const updatePromise = async () => {
      try {
        const organizationId = requireOrganizationId(activeOrgId);
        // Upload new files
        const uploadPromises = selectedFiles.map(async ({ file, category }) => {
          const safeCategory = category.replace(/\s/g, '_');
          const storagePath = `organizations/${organizationId}/requests/${request.id}/attachments/${safeCategory}/${Date.now()}_${file.name}`;
          try {
            const fileRef = fbRef(storage, storagePath);
            const snapshot = await uploadBytes(fileRef, file);
            const url = await getDownloadURL(snapshot.ref);
            return { name: file.name, url, category };
          } catch (uploadErr) {
            console.error("File upload failed in request edit:", file.name, uploadErr);
            attachmentUploadSkipped = true;
            return createPendingAttachment(file, category, storagePath, 'aidRequest', request.id, organizationId, 'attachments');
          }
        });
        const newAttachmentsSet = await Promise.all(uploadPromises);
        const finalAttachments = [...(formData.attachments || []), ...newAttachmentsSet];

        const persistedAidItems = formData.aidItems.map(item =>
          persistAidItemFromForm(item, { includeApproved: true, allowEmptyRequested: true })
        );

        const updatedRequest = {
          ...request,
          aidItems: persistedAidItems,
          aidCategory: formData.aidItems.map(i => i.type).filter(Boolean).join(' - '),
          requestedAmount: sumAidItemsPiasters(persistedAidItems, 'requested'),
          description: formData.aidItems.map(i => `${i.type}: ${i.caseDescription}`).join('\n'),
          committeeNotes: formData.committeeNotes,
          attachments: finalAttachments,
          updatedAt: new Date().toISOString(),
          updatedBy: user.uid
        };

        if (updatedRequest.status === AidStatus.Rejected) {
          // If edited, maybe move back to pending? User didn't specify. 
          // For now just update data.
        }

        await setDoc(firestoreDoc(db, 'organizations', organizationId, 'aidRequests', request.id), {
          ...updatedRequest,
          organizationId
        });
        const ben = beneficiaries.find(b => b.id === request.beneficiaryId);
        await syncRequestToBudget(request.id, { ...updatedRequest, organizationId }, user, ben?.fullName || 'غير معروف', organizationId);
        await logActivity(user.uid, 'تعديل طلب مساعدة', `تم تعديل طلب المساعدة رقم: ${request.id}`, request, updatedRequest);
      } catch (err) {
        console.error("Update request failed:", err);
        throw err;
      }
    };

    toast.promise(updatePromise(), {
      loading: 'جاري تحديث بيانات الطلب...',
      success: () => {
        setIsUploading(false);
        onClose();
        if (attachmentUploadSkipped) {
          toast.warning(STORAGE_OPTIONAL_WARNING_MESSAGE);
        }
        return 'تم تحديث طلب المساعدة بنجاح';
      },
      error: (err) => {
        setIsUploading(false);
        const errorMessage = err instanceof Error ? err.message : String(err);
        if (errorMessage === STORAGE_UPLOAD_ERROR_MESSAGE) {
          return STORAGE_UPLOAD_ERROR_MESSAGE;
        }
        return 'فشل تحديث الطلب. يرجى المحاولة مرة أخرى.';
      }
    });
  };

  const beneficiary = beneficiaries.find(b => b.id === formData.beneficiaryId);

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-2 sm:p-4 bg-slate-900/50 backdrop-blur-sm overflow-y-auto">
      <div className="bg-white w-full max-w-5xl rounded-3xl shadow-2xl overflow-hidden max-h-[98vh] flex flex-col my-auto text-right" dir="rtl">
        <div className="p-6 border-b border-slate-100 flex justify-between items-center bg-slate-50">
          <div className="flex items-center gap-3">
            <button onClick={onClose} className="p-2 hover:bg-slate-200 rounded-xl text-slate-500 transition-colors">
              <ArrowRight className="w-5 h-5" />
            </button>
            <h3 className="text-xl font-bold text-slate-900">تعديل طلب المساعدة</h3>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600"><X /></button>
        </div>

        <form onSubmit={handleUpdate} className="p-5 sm:p-6 md:p-8 space-y-6 md:space-y-8 overflow-y-auto">
          <div className="bg-emerald-50 p-6 rounded-2xl border border-emerald-100">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 bg-emerald-600 rounded-2xl flex items-center justify-center text-white shadow-lg">
                <UserCheck className="w-6 h-6" />
              </div>
              <div>
                <p className="text-lg font-black text-emerald-900">{beneficiary?.fullName}</p>
                <p className="text-sm text-emerald-600 font-bold">{beneficiary?.nationalId}</p>
              </div>
            </div>
          </div>

          <div className="space-y-6">
            <div className="flex flex-wrap justify-between items-center gap-3 bg-slate-50 p-4 rounded-2xl border border-slate-200">
              <h4 className="text-sm font-black text-slate-800">أنواع المساعدات المطلوبة</h4>
              <button 
                type="button"
                onClick={addAidItem}
                className="min-h-[44px] flex items-center gap-2 bg-emerald-600 text-white px-4 py-2.5 rounded-xl text-xs font-bold hover:bg-emerald-700 transition-colors shadow-lg shadow-emerald-100"
              >
                <Plus className="w-4 h-4" />
                إضافة نوع آخر
              </button>
            </div>

            <div className="space-y-4">
              {formData.aidItems.map((item, idx) => (
                <div key={idx} className="p-6 bg-white border border-slate-200 rounded-2xl relative shadow-sm hover:shadow-md transition-shadow group">
                  {formData.aidItems.length > 1 && (
                    <button 
                      type="button"
                      onClick={() => removeAidItem(idx)}
                      className="absolute -left-3 top-1/2 -translate-y-1/2 p-2 bg-red-50 text-red-600 rounded-xl hover:bg-red-600 hover:text-white transition-all shadow-md border border-red-100"
                      title="حذف"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                  
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 md:gap-6">
                    <div className="space-y-2 min-w-0">
                      <label className="text-xs font-bold text-slate-500 block">نوع المساعدة</label>
                      <select 
                        value={item.type}
                        onChange={(e) => updateAidItem(idx, { type: e.target.value, programAxis: e.target.value })}
                        className="w-full min-h-[44px] px-4 py-3 bg-slate-50 rounded-xl border border-slate-200 focus:ring-2 focus:ring-emerald-500 font-bold text-sm"
                        required
                      >
                        <option value="">اختر نوع المساعدة...</option>
                        {selectableProgramAxes.map(cat => <option key={cat} value={cat}>{cat}</option>)}
                      </select>
                    </div>
                    <div className="space-y-2 min-w-0">
                      <label className="text-xs font-bold text-slate-500 block">المبلغ المطلوب (اختياري)</label>
                      <input 
                        type="number"
                        min="0.01"
                        step={MONEY_INPUT_STEP}
                        value={item.requestedValueEgp}
                        onChange={(e) => updateAidItem(idx, 'requestedValueEgp', e.target.value)}
                        className="w-full min-h-[44px] px-4 py-3 bg-slate-50 rounded-xl border border-slate-200 focus:ring-2 focus:ring-emerald-500 font-bold text-sm tabular-nums"
                        placeholder="0.00"
                      />
                    </div>
                    <div className="space-y-2 sm:col-span-2 min-w-0">
                       <label className="text-xs font-bold text-slate-500 block">وصف الحالة وتفاصيل الاحتياج</label>
                       <textarea 
                         value={item.caseDescription}
                         onChange={(e) => updateAidItem(idx, 'caseDescription', e.target.value)}
                         className="w-full px-4 py-4 bg-slate-50 rounded-xl border-none focus:ring-2 focus:ring-emerald-500 min-h-[100px] font-bold text-sm leading-relaxed"
                         placeholder="اشرح مبررات الطلب والوضع الحالي للأسرة..."
                         required
                       />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-3">
             <label className="text-sm font-bold text-slate-700">ملاحظات إضافية (اختياري)</label>
             <textarea 
               value={formData.committeeNotes}
               onChange={(e) => setFormData({...formData, committeeNotes: e.target.value})}
               className="w-full px-5 py-4 bg-slate-50 rounded-2xl border-none focus:ring-2 focus:ring-emerald-500 min-h-[120px] font-bold text-sm leading-relaxed"
               placeholder="أي ملاحظات فنية أو إدارية تخص هذا الطلب..."
             />
          </div>

          <div className="space-y-4">
            <h4 className="text-sm font-black text-slate-800">المرفقات والمستندات</h4>
            
            {formData.attachments && formData.attachments.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4">
                {formData.attachments.map((file, idx) => (
                  <div key={idx} className="flex items-center justify-between p-3 bg-blue-50 border border-blue-100 rounded-xl group">
                    <div className="flex items-center gap-2 overflow-hidden">
                      <File className="w-4 h-4 text-blue-500 shrink-0" />
                      <span className="text-xs font-bold text-blue-700 truncate">{file.name}</span>
                    </div>
                    <button 
                      type="button"
                      onClick={() => removeExistingAttachment(idx)}
                      className="p-1.5 text-blue-300 hover:text-red-500 transition-colors"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="flex flex-wrap gap-3">
              <input 
                type="file" 
                ref={fileInputRef}
                multiple
                className="hidden"
                onChange={(e) => {
                  if (e.target.files) {
                    const newFiles = Array.from(e.target.files).map(f => ({ file: f, category: 'عام' }));
                    setSelectedFiles([...selectedFiles, ...newFiles]);
                  }
                }}
              />
              <button 
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex items-center gap-2 px-6 py-3 border-2 border-dashed border-slate-200 text-slate-500 rounded-2xl hover:border-emerald-500 hover:text-emerald-600 transition-all font-bold text-sm"
              >
                <Paperclip className="w-4 h-4" />
                إضافة مرفقات جديدة
              </button>
            </div>

            {selectedFiles.length > 0 && (
              <div className="space-y-2 mt-4">
                {selectedFiles.map((item, idx) => (
                  <div key={idx} className="flex items-center justify-between p-3 bg-emerald-50 rounded-xl border border-emerald-100 animate-in slide-in-from-right-2 duration-300">
                    <div className="flex items-center gap-2 overflow-hidden">
                      <Check className="w-4 h-4 text-emerald-500" />
                      <span className="text-xs font-bold text-emerald-800 truncate">{item.file.name}</span>
                      <span className="text-[10px] text-emerald-600/60 font-mono">({(item.file.size / 1024).toFixed(0)} KB)</span>
                    </div>
                    <button 
                      type="button" 
                      onClick={() => setSelectedFiles(selectedFiles.filter((_, i) => i !== idx))}
                      className="text-emerald-300 hover:text-red-500 transition-colors"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex gap-4 pt-6">
            <button 
              type="submit"
              disabled={isUploading}
              className="flex-1 bg-emerald-600 text-white py-4 rounded-2xl font-bold hover:bg-emerald-700 transition-all flex items-center justify-center gap-2 shadow-xl shadow-emerald-100 disabled:opacity-50 disabled:cursor-not-allowed group"
            >
              {isUploading ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" />
                  جاري التحديث...
                </>
              ) : (
                <>
                  <Save className="w-5 h-5" />
                  حفظ التعديلات
                </>
              )}
            </button>
            <button 
              type="button"
              onClick={onClose}
              className="px-8 bg-slate-100 text-slate-600 py-4 rounded-2xl font-bold hover:bg-slate-200 transition-all"
            >
              إلغاء
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
