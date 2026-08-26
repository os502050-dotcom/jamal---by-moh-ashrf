import * as React from 'react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import {
  Archive, AlertTriangle, ArrowRight, Check, Clock, Coins, DollarSign,
  ExternalLink, File, FileText, HandHeart, HelpCircle, Home, Info, Layers,
  Loader2, Paperclip, Printer, QrCode, RefreshCw, RotateCcw, Search,
  ShieldCheck, Sparkles, Trash2, Upload, Users, X, XCircle
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import {
  auth, db, storage, collection as firestoreCollection, doc as firestoreDoc, setDoc,
  getDocs, query, where, writeBatch, handleFirestoreError, OperationType,
  logActivity, sendNotification, ref as fbRef, uploadBytes, getDownloadURL,
  STORAGE_OPTIONAL_WARNING_MESSAGE, STORAGE_UPLOAD_ERROR_MESSAGE
} from '../../../firebase';
import {
  AidRequest, AidStatus, Beneficiary, CaseTimelineEvent, PERMISSIONS, User, UserRole
} from '../../../types';
import {
  cn,
  findPotentialDuplicateBeneficiaries,
  formatDate,
  getEligibilityVisual,
  getRequestTotal,
  scoreBeneficiaryEligibility,
  formatEgpFromPiasters
} from '../../../lib/utils';
import { compressImage } from '../../../lib/imageUtils';
import { useSync } from '../../../context/SyncContext';
import { useOrganization } from '../../dashboard/OrganizationContext';
import { EditBeneficiaryModal } from './EditBeneficiaryModal';
import { DetailRow } from './DetailRow';
import {
  createPendingAttachment,
  EditRequestModalComponent,
  getOrganizationDisplayName,
  hasPermission,
  RequestDetailsModalComponent,
  requireOrganizationId,
  SyncRequestToBudget,
} from './shared';

export function BeneficiaryDetailsModal({ 
  theme = 'emerald', 
  beneficiary, 
  onClose, 
  onAddRequest, 
  user, 
  beneficiaries, 
  requests,
  adhaBeneficiaries = [],
  ramadanBeneficiaries = [],
  winterBeneficiaries = [],
  educationBeneficiaries = [],
  RequestDetailsComponent,
  EditRequestComponent,
  syncRequestToBudget
}: { 
  theme?: string, 
  beneficiary: Beneficiary, 
  onClose: () => void, 
  onAddRequest?: () => void, 
  user: User, 
  beneficiaries: Beneficiary[], 
  requests: AidRequest[],
  adhaBeneficiaries?: any[],
  ramadanBeneficiaries?: any[],
  winterBeneficiaries?: any[],
  educationBeneficiaries?: any[],
  RequestDetailsComponent?: RequestDetailsModalComponent,
  EditRequestComponent?: EditRequestModalComponent,
  syncRequestToBudget: SyncRequestToBudget
}) {
  const { activeOrgId } = useOrganization();
  const activeOrgNameModule = getOrganizationDisplayName(activeOrgId);
  const eligibility = scoreBeneficiaryEligibility(beneficiary);
  const eligibilityVisual = getEligibilityVisual(eligibility.level);
  const potentialDuplicates = findPotentialDuplicateBeneficiaries(beneficiary, beneficiaries, beneficiary.id);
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
  const { queueOperation } = useSync();

  const [showEditModal, setShowEditModal] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [selectedRequest, setSelectedRequest] = useState<AidRequest | null>(null);
  const [editingRequest, setEditingRequest] = useState<AidRequest | null>(null);

  // Workflow State Machine states
  const [targetStatus, setTargetStatus] = useState<string>('');
  const [subStatusText, setSubStatusText] = useState<string>('');
  const [statusReason, setStatusReason] = useState<string>('');
  const [isSubmittingStatus, setIsSubmittingStatus] = useState<boolean>(false);
  const [isStatusFormOpen, setIsStatusFormOpen] = useState<boolean>(false);

  const currentStatus = beneficiary.status || 'جديد';
  const currentSubStatus = beneficiary.subStatus || '';

  const subStatusTemplates: Record<string, string[]> = {
    'جديد': ['فحص مبدئي', 'طلب وارد جديد'],
    'قيد المراجعة': ['فرز مستندات الملف', 'فحص اللجان الميدانية', 'قيد الدراسة الفنية'],
    'معاد للباحث': ['نقص في إثبات الدخل', 'نقص كارت البطاقة القومية', 'زيارة ميدانية عاجلة'],
    'بانتظار الاستكمال': ['بانتظار التقارير الطبية', 'بانتظار مفردات المرتب', 'بانتظار شهادات ميلاد الأبناء'],
    'اعتماد إداري': ['تم القبول والمطابقة إدارياً', 'موصى به للصرف المباشر'],
    'اعتماد مالي': ['معتمد بالكامل وجاهز للتحويل', 'إدراج بكشوفات الدفعة الحالية'],
    'مؤجل ماليًا': ['مرحل للدفعة القادمة لعدم توفر غطاء مالي', 'تأجيل معلق لإعادة تقييم الدعم'],
    'تم الصرف': ['تم التسليم والتوزيع بالكامل نقداً', 'صرف جزئي متبوع بجدولة', 'تحويل بنكي مستلم'],
    'مغلق': ['مستبعد لعدم الاستحقاق الفعلي', 'دمج الملف مع رب عائلة آخر', 'تنازل عن طلب الدعم مسبقاً'],
    'مؤرشف': ['أرشفة إلكترونية كاملة دائرية', 'ملف مغلق مؤقتاً بالرفوف الرقمية']
  };

  const getStatusVisualConfig = (statusStr: string) => {
    switch (statusStr) {
      case 'جديد':
        return {
          bg: "bg-blue-50 text-blue-700 border border-blue-200",
          icon: <Sparkles className="w-4 h-4" />,
          label: "جديد (طلب وارد)",
          accent: "text-blue-600 bg-blue-100/50"
        };
      case 'قيد المراجعة':
        return {
          bg: "bg-purple-50 text-purple-700 border border-purple-200",
          icon: <Search className="w-4 h-4 shrink-0" />,
          label: "قيد المراجعة والتدقيق",
          accent: "text-purple-600 bg-purple-100/50"
        };
      case 'معاد للباحث':
        return {
          bg: "bg-rose-50 text-rose-700 border border-rose-200",
          icon: <RotateCcw className="w-4 h-4" />,
          label: "معاد للباحث (تعديل)",
          accent: "text-rose-600 bg-rose-100/50"
        };
      case 'بانتظار الاستكمال':
        return {
          bg: "bg-amber-50 text-amber-700 border border-amber-200",
          icon: <HelpCircle className="w-4 h-4" />,
          label: "بانتظار استكمال ملف الأوراق",
          accent: "text-amber-600 bg-amber-100/50"
        };
      case 'اعتماد إداري':
        return {
          bg: "bg-teal-50 text-teal-700 border border-teal-200",
          icon: <FileText className="w-4 h-4" />,
          label: "معتمد إدارياً (مقبول)",
          accent: "text-teal-600 bg-teal-100/50"
        };
      case 'اعتماد مالي':
        return {
          bg: "bg-indigo-50 text-indigo-700 border border-indigo-200",
          icon: <Check className="w-4 h-4" />,
          label: "معتمد مالياً وجاهز بالكامل",
          accent: "text-indigo-600 bg-indigo-100/50"
        };
      case 'مؤجل ماليًا':
        return {
          bg: "bg-orange-50 text-orange-700 border border-orange-200",
          icon: <AlertTriangle className="w-4 h-4" />,
          label: "مؤجل لقصور الموازنة",
          accent: "text-orange-600 bg-orange-100/50"
        };
      case 'تم الصرف':
        return {
          bg: "bg-slate-900 text-white border border-slate-950",
          icon: <Coins className="w-4 h-4" />,
          label: "تم الصرف بنجاح ومطابق",
          accent: "text-slate-900 bg-slate-100"
        };
      case 'مغلق':
        return {
          bg: "bg-slate-100 text-slate-500 border border-slate-300",
          icon: <XCircle className="w-4 h-4" />,
          label: "مستبعد ومغلق",
          accent: "text-slate-500 bg-slate-100"
        };
      case 'مؤرشف':
        return {
          bg: "bg-slate-50 text-slate-400 border border-slate-200",
          icon: <Archive className="w-4 h-4" />,
          label: "مؤرشف تاريخي",
          accent: "text-slate-400 bg-slate-50"
        };
      default:
        return {
          bg: "bg-slate-50 text-slate-600 border border-slate-200",
          icon: <Info className="w-4 h-4" />,
          label: statusStr || "جديد",
          accent: "text-slate-500 bg-slate-50"
        };
    }
  };

  const getAllowedStatusTransitions = () => {
    if (user.role === UserRole.Admin) {
      return ['جديد', 'قيد المراجعة', 'معاد للباحث', 'بانتظار الاستكمال', 'اعتماد إداري', 'اعتماد مالي', 'مؤجل ماليًا', 'تم الصرف', 'مغلق', 'مؤرشف'].filter(s => s !== currentStatus);
    }
    
    const list: string[] = [];
    if (user.role === UserRole.DataEntry || user.role === UserRole.FieldResearcher) {
      if (currentStatus === 'جديد' || currentStatus === 'معاد للباحث' || currentStatus === 'بانتظار الاستكمال') {
        list.push('قيد المراجعة');
      }
    } else if (user.role === UserRole.AdministrativeDirector) {
      if (currentStatus === 'قيد المراجعة') {
        list.push('اعتماد إداري', 'معاد للباحث', 'بانتظار الاستكمال', 'مغلق');
      } else if (currentStatus === 'جديد') {
        list.push('قيد المراجعة', 'مغلق');
      }
    } else if (user.role === UserRole.FinancialDirector) {
      if (currentStatus === 'اعتماد إداري') {
        list.push('اعتماد مالي', 'مؤجل ماليًا', 'معاد للباحث', 'مغلق');
      } else if (currentStatus === 'اعتماد مالي' || currentStatus === 'مؤجل ماليًا') {
        list.push('تم الصرف', 'مؤجل ماليًا');
      }
    } else if (user.role === UserRole.ExecutiveDirector) {
      return ['قيد المراجعة', 'معاد للباحث', 'بانتظار الاستكمال', 'اعتماد إداري', 'اعتماد مالي', 'مؤجل ماليًا', 'تم الصرف', 'مغلق', 'مؤرشف'].filter(s => s !== currentStatus);
    }
    return list;
  };

  const handleTransitionStatus = async () => {
    if (!targetStatus) return;
    setIsSubmittingStatus(true);
    try {
      const newEvent: CaseTimelineEvent = {
        id: Math.random().toString(36).substring(4, 12),
        fromStatus: currentStatus,
        toStatus: targetStatus,
        fromSubStatus: currentSubStatus,
        toSubStatus: subStatusText || 'بدون تصنيف فرعي',
        updatedBy: user.uid,
        updatedByName: user.name,
        notes: statusReason || 'تغير حالة تدفق العمل للمستفيد',
        timestamp: new Date().toISOString()
      };

      const updatedTimeline = [...(beneficiary.timeline || []), newEvent];

      // Dispatch changes through queue sync
      await queueOperation('UPDATE_BENEFICIARY', beneficiary.id, {
        status: targetStatus,
        subStatus: subStatusText || null,
        timeline: updatedTimeline,
        updatedAt: new Date().toISOString(),
        updatedBy: user.uid,
        updatedByName: user.name
      });

      // Try logging background activity
      logActivity(
        user.uid, 
        'تعديل خطوة تدفق العمل', 
        `تم نقل ملف المستفيد ${beneficiary.fullName} من [${currentStatus}] إلى [${targetStatus}] بواسطة ${user.name}`
      ).catch(console.error);

      if (navigator.onLine) {
        // Send notifications in background if online
        const rolesToNotify: UserRole[] = [];
        if (targetStatus === 'قيد المراجعة') {
          rolesToNotify.push(UserRole.AdministrativeDirector, UserRole.Admin);
        } else if (targetStatus === 'اعتماد إداري') {
          rolesToNotify.push(UserRole.FinancialDirector, UserRole.Admin);
        } else if (targetStatus === 'اعتماد مالي') {
          rolesToNotify.push(UserRole.FinancialDirector, UserRole.Admin, UserRole.ExecutiveDirector);
        } else if (targetStatus === 'معاد للباحث' || targetStatus === 'بانتظار الاستكمال') {
          if (beneficiary.createdBy) {
            sendNotification({
              recipientId: beneficiary.createdBy,
              title: `⚠️ إعادة ملف الحالة: ${beneficiary.fullName}`,
              message: `تمت إعادة ملف المستفيد للباحث للاستكمال والسبب: ${statusReason || 'مستندات وتحديثات ناقصة'}`,
              data: { beneficiaryId: beneficiary.id, type: 'request', action: 'returned' }
            }).catch(console.error);
          }
        }

        for (const roleId of rolesToNotify) {
          sendNotification({
            recipientRole: roleId,
            title: `💼 إجراء تدفق عمل جديد: ${targetStatus}`,
            message: `تم تحويل ملف المستفيد: ${beneficiary.fullName} إلى حالة [${targetStatus}] - ${subStatusText || ''}`,
            data: { beneficiaryId: beneficiary.id, type: 'request' }
          }).catch(console.error);
        }
      }

      toast.success(`تم نقل حالة ورقة الحالة إلى [${targetStatus}] بنجاح!`);
      setIsStatusFormOpen(false);
      setTargetStatus('');
      setSubStatusText('');
      setStatusReason('');
    } catch (e) {
      console.error(e);
      toast.error('فشلت عملية تحديث تدفق العمل');
    } finally {
      setIsSubmittingStatus(false);
    }
  };

  const beneficiaryRequests = useMemo(() => {
    return requests
      .filter(r => r.beneficiaryId === beneficiary.id)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [requests, beneficiary.id]);

  const getStatusLabel = (status: AidStatus) => {
    switch (status) {
      case AidStatus.Pending: return 'قيد الانتظار';
      case AidStatus.Inspection: return 'قيد المعاينة';
      case AidStatus.Finance: return 'قيد المراجعة المالية';
      case AidStatus.Approved: return 'تمت الموافقة';
      case AidStatus.Rejected: return 'مرفوض';
      case AidStatus.Paid: return 'تم الصرف';
      case AidStatus.Reserved: return 'محجوز (تحت الدراسة)';
      default: return status;
    }
  };

  const handleDelete = async () => {
    if (!hasPermission(user, PERMISSIONS.DELETE_BENEFICIARIES)) {
      toast.error('ليس لديك صلاحية حذف المستفيدين');
      return;
    }

    try {
      const organizationId = requireOrganizationId(activeOrgId);
      // 1. Delete associated aid requests
      const requestsQuery = query(firestoreCollection(db, 'organizations', organizationId, 'aidRequests'), where('beneficiaryId', '==', beneficiary.id));
      const requestsSnapshot = await getDocs(requestsQuery);
      const linkedBeneficiaryDocs = await getDocs(query(firestoreCollection(db, 'organizations', organizationId, 'documents'), where('linkedBeneficiaryId', '==', beneficiary.id)));
      if (!linkedBeneficiaryDocs.empty) {
        toast.error('لا يمكن حذف المستفيد لوجود وثائق مرتبطة به. افصل الوثائق أو احذفها أولاً.');
        return;
      }
      for (const reqDoc of requestsSnapshot.docs) {
        const linkedRequestDocs = await getDocs(query(firestoreCollection(db, 'organizations', organizationId, 'documents'), where('linkedRequestId', '==', reqDoc.id)));
        if (!linkedRequestDocs.empty) {
          toast.error('لا يمكن حذف المستفيد لوجود وثائق مرتبطة بطلباته. افصل الوثائق أو احذفها أولاً.');
          return;
        }
      }
      
      const batch = writeBatch(db);
      for (const reqDoc of requestsSnapshot.docs) {
        batch.delete(reqDoc.ref);
        const budgetQuery = query(firestoreCollection(db, 'organizations', organizationId, 'budgets'), where('requestId', '==', reqDoc.id));
        const budgetSnapshot = await getDocs(budgetQuery);
        budgetSnapshot.docs.forEach((budgetDoc) => {
          batch.delete(budgetDoc.ref);
        });
      }
      
      // 2. Delete the beneficiary
      batch.delete(firestoreDoc(db, 'organizations', organizationId, 'beneficiaries', beneficiary.id));
      
      await batch.commit();
      
      await logActivity(user.uid, 'حذف مستفيد', `تم حذف المستفيد: ${beneficiary.fullName} (كود: ${beneficiary.beneficiaryCode}) وكل بياناته`);
      onClose();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, 'beneficiaries');
    }
  };

  const handlePrint = () => {
    const printWindow = window.open('', '_blank');
    if (!printWindow) return;

    const printTheme = {
      emerald: { accent: '#0F6A35', bgSoft: '#f1f5f9' },
      professional: { accent: '#2563eb', bgSoft: '#f1f5f9' },
      warm: { accent: '#d97706', bgSoft: '#fffbeb' }
    };

    const currentPrintStyle = printTheme[theme as keyof typeof printTheme] || printTheme.emerald;

    printWindow.document.write(`
      <html>
        <head>
          <title>تقرير ملف المستفيد - ${beneficiary.fullName}</title>
          <style>
            @import url('https://fonts.googleapis.com/css2?family=Noto+Sans+Arabic:wght@400;500;600;700;800;900&display=swap');
            @page { size: A4; margin: 10mm; }
            body { 
              margin: 0; 
              padding: 0; 
              font-family: "Noto Sans Arabic", sans-serif;
              direction: rtl;
              background: white;
              color: #000;
              font-size: 13px;
              line-height: 1.4;
              -webkit-print-color-adjust: exact;
              print-color-adjust: exact;
            }
            .print-header {
              text-align: center;
              margin-bottom: 8px;
              display: flex;
              align-items: center;
              justify-content: space-between;
              border-bottom: 3px solid ${currentPrintStyle.accent};
              padding-bottom: 8px;
            }
            .profile-card {
              background: #fff;
              border: 2px solid #e2e8f0;
              border-radius: 15px;
              padding: 20px;
              display: flex;
              gap: 25px;
              align-items: center;
              margin-bottom: 15px;
              position: relative;
              box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1);
            }
            .profile-card-content { flex: 1; }
            .profile-card-header { display: flex; align-items: center; gap: 10px; margin-bottom: 15px; }
            .profile-card-logo { width: 80px; height: 80px; object-fit: contain; }
            .profile-card-title { font-weight: 940; font-size: 19px; color: ${currentPrintStyle.accent}; }
            .profile-card-label { font-size: 11px; color: #64748b; font-weight: bold; margin: 0; }
            .profile-card-value { font-size: 17px; font-weight: 800; color: #0f172a; margin: 0; margin-bottom: 8px; }
            .profile-card-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 15px; }
            .profile-card-qr { display: flex; flex-direction: column; align-items: center; gap: 6px; }
            .profile-card-qr img { width: 100px; height: 100px; }
            .profile-card-code { font-family: monospace; font-weight: bold; font-size: 12px; color: #94a3b8; }

            .id-image-container {
              text-align: center;
              margin-bottom: 12px;
              height: 140px;
              display: flex;
              justify-content: center;
              align-items: center;
              background: #f8fafc;
              border: 1px dashed #e2e8f0;
              border-radius: 8px;
              overflow: hidden;
            }
            .id-image-container img {
              max-height: 100%;
              object-fit: contain;
            }
            .section { margin-bottom: 12px; }
            .section-title {
              background: ${currentPrintStyle.bgSoft} !important;
              padding: 5px 15px !important;
              border-right: 5px solid ${currentPrintStyle.accent} !important;
              font-weight: 800;
              margin-bottom: 8px !important;
              font-size: 15px;
              color: #0f172a;
              -webkit-print-color-adjust: exact;
            }
            .print-grid {
              display: grid;
              grid-template-columns: repeat(3, 1fr);
              gap: 6px 25px;
              padding: 0 5px;
            }
            .detail-row {
              display: flex;
              justify-content: space-between;
              padding: 3px 0;
              border-bottom: 1px dashed #e2e8f0;
            }
            .label { color: #475569; font-weight: 700; font-size: 12px; }
            .value { font-weight: 800; color: #000; font-size: 14px; }
            .notes-box {
              background: #ffffff !important;
              padding: 12px;
              border-radius: 8px;
              font-size: 14px;
              font-weight: 700;
              line-height: 1.6;
              border: 1px solid #e2e8f0;
              margin-top: 8px;
              white-space: pre-wrap;
              color: #000;
              overflow: hidden;
              max-height: 150px;
            }
            .aid-table {
              width: 100%;
              border-collapse: collapse;
              margin-top: 8px;
            }
            .aid-table th, .aid-table td {
              border: 1px solid #e2e8f0;
              padding: 8px 12px;
              text-align: right;
              font-size: 12px;
            }
            .aid-table th {
              background: #f8fafc;
              font-weight: 900;
              border-bottom: 2px solid ${currentPrintStyle.accent};
            }
            .qr-section {
              display: flex;
              justify-content: space-between;
              align-items: flex-end;
              margin-top: 20px;
              padding-top: 10px;
              border-top: 1px solid #e2e8f0;
            }
          </style>
        </head>
        <body>
          <div class="profile-card">
            <div class="profile-card-content">
              <div class="profile-card-header">
                <img src="/branding/logo-icon.png" class="profile-card-logo" />
                <span class="profile-card-title">${activeOrgNameModule}</span>
              </div>
              <p class="profile-card-label">اسم المستفيد</p>
              <p class="profile-card-value">${beneficiary.fullName}</p>
              <div class="profile-card-grid">
                <div>
                  <p class="profile-card-label">الرقم القومي</p>
                  <p class="profile-card-value" style="font-size: 12px;">${beneficiary.nationalId}</p>
                </div>
                <div>
                  <p class="profile-card-label">رقم الهاتف</p>
                  <p class="profile-card-value" style="font-size: 12px;">${beneficiary.phone}</p>
                </div>
              </div>
            </div>
            <div class="profile-card-qr">
              <img src="https://api.qrserver.com/v1/create-qr-code/?size=150x150&data=${beneficiary.id}" />
              <span class="profile-card-code">${beneficiary.beneficiaryCode}</span>
            </div>
          </div>

          <div class="section">
            <div class="section-title">البيانات الأساسية</div>
            <div class="print-grid">
              <div class="detail-row"><span class="label">الاسم الكامل:</span> <span class="value">${beneficiary.fullName}</span></div>
              <div class="detail-row"><span class="label">الرقم القومي:</span> <span class="value">${beneficiary.nationalId}</span></div>
              <div class="detail-row"><span class="label">تاريخ الميلاد:</span> <span class="value">${formatDate(beneficiary.birthDate)}</span></div>
              <div class="detail-row"><span class="label">السن:</span> <span class="value">${beneficiary.age}</span></div>
              <div class="detail-row"><span class="label">رقم الهاتف:</span> <span class="value">${beneficiary.phone}</span></div>
              <div class="detail-row"><span class="label">الحالة الاجتماعية:</span> <span class="value">${beneficiary.maritalStatus}</span></div>
              <div class="detail-row"><span class="label">العنوان:</span> <span class="value">${beneficiary.city} - ${beneficiary.neighborhood}</span></div>
              <div class="detail-row"><span class="label">المهنة:</span> <span class="value">${beneficiary.profession}</span></div>
              <div class="detail-row"><span class="label">الوسيط / مقدم الحالة:</span> <span class="value" style="color: #0F6A35; font-weight: bold;">${beneficiary.referredBy || 'غير محدد'}</span></div>
              <div class="detail-row"><span class="label">مصدر الدخل:</span> <span class="value">${beneficiary.incomeSource}</span></div>
            </div>
          </div>

          <div class="section" style="display: grid; grid-template-columns: 1fr 1fr; gap: 15px;">
             <div>
                <div class="section-title">بيانات الأسرة</div>
                <div class="print-grid" style="grid-template-columns: 1fr;">
                  <div class="detail-row"><span class="label">عدد أفراد الأسرة:</span> <span class="value">${beneficiary.familyMembers}</span></div>
                  <div class="detail-row"><span class="label">عدد الأبناء:</span> <span class="value">${beneficiary.childrenCount}</span></div>
                </div>
             </div>
             <div>
                <div class="section-title">بيانات السكن</div>
                <div class="print-grid" style="grid-template-columns: 1fr;">
                  <div class="detail-row"><span class="label">نوع السكن:</span> <span class="value">${beneficiary.housingType}</span></div>
                  <div class="detail-row"><span class="label">حالة المسكن:</span> <span class="value">${beneficiary.housingCondition}</span></div>
                </div>
             </div>
          </div>

          <div class="section">
            <div class="section-title">ملاحظات البحث الاجتماعي</div>
            <div class="notes-box">${beneficiary.notes || 'لا يوجد ملاحظات'}</div>
          </div>

          <div class="section">
            <div class="section-title">سجل المساعدات (آخر 5 طلبات)</div>
            <table class="aid-table">
              <thead>
                <tr>
                  <th>التاريخ</th>
                  <th>نوع المساعدة</th>
                  <th>الحالة</th>
                  <th>القيمة</th>
                </tr>
              </thead>
              <tbody>
                ${beneficiaryRequests.slice(0, 5).map(req => `
                  <tr>
                    <td>${formatDate(req.createdAt)}</td>
                    <td>${req.aidCategory}</td>
                    <td>${getStatusLabel(req.status)}</td>
                    <td>${formatEgpFromPiasters(getRequestTotal(req))} ج.م</td>
                  </tr>
                `).join('')}
                ${beneficiaryRequests.length === 0 ? '<tr><td colspan="4" style="text-align:center">لا يوجد طلبات سابقة</td></tr>' : ''}
              </tbody>
            </table>
          </div>
          
          <div class="qr-section" style="border-top: 1px solid #eee; margin-top: 15px; padding-top: 10px;">
            <div>
              <p style="font-size: 10px; color: #000; font-weight: 800;">طبع بواسطة: ${user.name}</p>
              <p style="font-size: 10px; color: #000; font-weight: 800; margin-top: 2px;">تاريخ الطباعة: ${formatDate(new Date().toISOString())}</p>
              <p style="font-size: 10px; color: #000; font-weight: 800; margin-top: 10px;">توقيع المختص: ..............................</p>
            </div>
            <div style="font-size: 9px; color: #666; text-align: left;">
              ${activeOrgNameModule} - تقرير رسمي
            </div>
          </div>

          <script>
            window.onload = () => {
              window.print();
              setTimeout(() => window.close(), 500);
            };
          </script>
        </body>
      </html>
    `);
    printWindow.document.close();
  };

  const handlePrintCard = () => {
    const printWindow = window.open('', '_blank');
    if (!printWindow) return;

    printWindow.document.write(`
      <html>
        <head>
          <title>بطاقة مستفيد - ${beneficiary.fullName}</title>
          <style>
            @import url('https://fonts.googleapis.com/css2?family=Noto+Sans+Arabic:wght@400;500;600;700;800;900&display=swap');
            @page { size: 100mm 70mm; margin: 0; }
            body { 
              margin: 0; 
              padding: 0; 
              font-family: "Noto Sans Arabic", sans-serif;
              direction: rtl;
              background: white;
              display: flex;
              align-items: center;
              justify-content: center;
              height: 100vh;
            }
            .card {
              width: 90mm;
              height: 60mm;
              border: 2px solid #e2e8f0;
              border-radius: 20px;
              padding: 20px;
              display: flex;
              gap: 20px;
              align-items: center;
              background: #fff;
              position: relative;
              box-sizing: border-box;
            }
            .content { flex: 1; }
            .header { display: flex; align-items: center; gap: 8px; margin-bottom: 12px; }
            .logo-box { width: 24px; height: 24px; background: #0F6A35; border-radius: 6px; }
            .brand { font-weight: 900; font-size: 14px; color: #0f172a; }
            .label { font-size: 8px; color: #64748b; font-weight: bold; text-transform: uppercase; margin: 0; }
            .value { font-size: 13px; font-weight: 800; color: #0f172a; margin: 0; margin-bottom: 8px; }
            .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
            .qr-side { display: flex; flex-direction: column; align-items: center; gap: 5px; }
            .qr-img { width: 90px; height: 90px; }
            .code { font-family: monospace; font-weight: bold; font-size: 10px; color: #94a3b8; }
          </style>
        </head>
        <body>
          <div class="card">
            <div class="content">
              <div class="header">
                <img src="/branding/logo-icon.png" alt="Logo" style="width: 100px; height: 100px; object-fit: contain;" />
                <span class="brand">${activeOrgNameModule}</span>
              </div>
              <p class="label">الاسم</p>
              <p class="value">${beneficiary.fullName}</p>
              <div class="grid">
                <div>
                  <p class="label">الرقم القومي</p>
                  <p class="value" style="font-size: 11px;">${beneficiary.nationalId}</p>
                </div>
                <div>
                  <p class="label">رقم الهاتف</p>
                  <p class="value" style="font-size: 11px;">${beneficiary.phone}</p>
                </div>
              </div>
            </div>
            <div class="qr-side">
              <img class="qr-img" src="https://api.qrserver.com/v1/create-qr-code/?size=150x150&data=${beneficiary.id}" alt="QR" />
              <span class="code">${beneficiary.beneficiaryCode}</span>
            </div>
          </div>
          <script>
            window.onload = () => {
              window.print();
              setTimeout(() => window.close(), 500);
            };
          </script>
        </body>
      </html>
    `);
    printWindow.document.close();
  };

  return (
    <>
      <div className="fixed inset-0 z-[60] flex items-center justify-center p-2 sm:p-4 bg-slate-900/50 backdrop-blur-sm overflow-y-auto">
        <div className="bg-white w-full max-w-6xl rounded-3xl shadow-2xl overflow-hidden max-h-[98vh] flex flex-col my-auto">
          <div className="p-6 border-b border-slate-100 flex justify-between items-center bg-slate-50">
            <div className="flex items-center gap-4">
              <button onClick={onClose} className="p-2 hover:bg-slate-200 rounded-xl text-slate-500 transition-colors">
                <ArrowRight className="w-5 h-5" />
              </button>
              <div className="w-12 h-12 bg-emerald-600 rounded-2xl flex items-center justify-center text-white">
                <Users className="w-6 h-6" />
              </div>
              <div className="flex-1">
                <h3 className="text-xl font-bold text-slate-900">{beneficiary.fullName}</h3>
                <div className="flex items-center gap-3">
                  <p className="text-sm text-slate-500">كود: {beneficiary.beneficiaryCode}</p>
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2">
              {hasPermission(user, PERMISSIONS.CREATE_AID_REQUESTS) && (
                <button 
                  onClick={onAddRequest}
                  className={cn(
                    "flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-bold text-white transition-all shadow-sm",
                    currentStyle.accentBg
                  )}
                >
                  <HandHeart className="w-4 h-4" />
                  <span>إضافة مساعدة</span>
                </button>
              )}
              <button 
                onClick={handlePrintCard}
                className="hidden sm:flex items-center gap-2 px-4 py-2 bg-slate-900 text-white rounded-xl text-sm font-bold hover:bg-slate-800 transition-all shadow-sm"
              >
                <QrCode className="w-4 h-4" />
                <span>طباعة الكارت</span>
              </button>
              <button onClick={onClose} className="text-slate-400 hover:text-slate-600 p-2"><X /></button>
            </div>
          </div>
          
          <div id="beneficiary-report" className="p-8 overflow-y-auto space-y-8">
            <div className="no-print grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-2">
              {['البيانات الشخصية', 'بيانات الأسرة', 'صور المستندات', 'تاريخ المساعدات', 'الزيارات الميدانية', 'التقارير والملاحظات', 'سجل الإجراءات'].map(tab => (
                <span key={tab} className="rounded-2xl border border-slate-100 bg-white px-3 py-2 text-center text-[11px] font-black text-slate-600 shadow-sm">
                  {tab}
                </span>
              ))}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 no-print">
              <div className={cn("lg:col-span-2 rounded-[2rem] border p-5", eligibilityVisual.className)}>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <p className="text-xs font-black opacity-80">مؤشر الاستحقاق الذكي</p>
                    <h4 className="text-2xl font-black mt-1">{eligibility.level}</h4>
                    <p className="text-[11px] font-bold mt-1 opacity-80">مؤشر مساعد للمدير، ولا يمثل قرار اعتماد نهائي.</p>
                  </div>
                  <div className="text-left">
                    <p className="text-3xl font-black">{eligibility.score}%</p>
                    <div className="w-36 h-2 rounded-full bg-white/70 overflow-hidden mt-2">
                      <div className={cn("h-full rounded-full", eligibilityVisual.bar)} style={{ width: `${eligibility.score}%` }} />
                    </div>
                  </div>
                </div>
                {eligibility.reasons.length > 0 && (
                  <div className="mt-4 flex flex-wrap gap-2">
                    {eligibility.reasons.map(reason => (
                      <span key={reason} className="rounded-full bg-white/70 px-3 py-1 text-[10px] font-black">{reason}</span>
                    ))}
                  </div>
                )}
              </div>

              <div className={cn("rounded-[2rem] border p-5", potentialDuplicates.length > 0 ? "bg-amber-50 border-amber-100 text-amber-800" : "bg-emerald-50 border-emerald-100 text-emerald-800")}>
                <p className="text-xs font-black opacity-80">كشف التكرار</p>
                <h4 className="text-xl font-black mt-1">{potentialDuplicates.length > 0 ? `${potentialDuplicates.length} حالة محتملة` : 'لا توجد تكرارات ظاهرة'}</h4>
                {potentialDuplicates.length > 0 && (
                  <details className="mt-3">
                    <summary className="cursor-pointer text-xs font-black">عرض الحالات المحتملة التكرار</summary>
                    <div className="mt-2 space-y-2">
                      {potentialDuplicates.slice(0, 5).map(match => (
                        <div key={match.beneficiary.id} className="rounded-xl bg-white/75 p-3 text-[11px] font-bold">
                          <p className="font-black">{match.beneficiary.fullName}</p>
                          <p>{match.reasons.join('، ')}</p>
                        </div>
                      ))}
                    </div>
                  </details>
                )}
              </div>
            </div>
            
            {/* ==================== WORKFLOW CONTROL & TIMELINE PANEL ==================== */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 no-print">
              {/* Workflow Control Panel (2 cols) */}
              <div className="lg:col-span-2 bg-slate-50 border border-slate-200 shadow-xs rounded-3xl p-6 space-y-4">
                <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                  <div className="flex items-center gap-2">
                    <div className="w-8 h-8 rounded-xl bg-slate-900 flex items-center justify-center text-white">
                      <Layers className="w-4 h-4" />
                    </div>
                    <div>
                      <h4 className="text-sm font-black text-slate-900">نظام حوكمة تدفق عمل الملف الداخلي</h4>
                      <p className="text-[10px] text-slate-500 font-bold">State Machine Engine v2.0</p>
                    </div>
                  </div>
                  
                  {/* Active Status Badge */}
                  <div className={cn("px-4 py-2 rounded-2xl text-xs font-black flex items-center gap-2", getStatusVisualConfig(currentStatus).bg)}>
                    {getStatusVisualConfig(currentStatus).icon}
                    <span>{getStatusVisualConfig(currentStatus).label}</span>
                  </div>
                </div>

                {/* Sub Status Indicator if available */}
                {beneficiary.subStatus && (
                  <div className="bg-white px-4 py-3 border border-slate-150 rounded-2xl flex items-center justify-between text-xs font-bold">
                    <span className="text-slate-400">التوصيف الإجرائي الحالي (Sub-Status):</span>
                    <span className="text-slate-900 bg-emerald-50 text-emerald-700 border border-emerald-100 px-2.5 py-1 rounded-lg text-[11px] font-black">{beneficiary.subStatus}</span>
                  </div>
                )}

                {/* Workflow Buttons & Controls */}
                <div className="space-y-3">
                  {/* Current Allowed Transitions */}
                  {getAllowedStatusTransitions().length > 0 ? (
                    <div className="space-y-4">
                      <label className="block text-xs font-black text-slate-705">إجراءات الانتقال المتاحة لصلاحيات دورك ({user.role}):</label>
                      <div className="flex flex-wrap gap-2">
                        {getAllowedStatusTransitions().map((statusOption) => (
                          <button
                            key={statusOption}
                            onClick={() => {
                              setTargetStatus(statusOption);
                              const templates = subStatusTemplates[statusOption] || [];
                              setSubStatusText(templates[0] || '');
                              setIsStatusFormOpen(true);
                            }}
                            className={cn(
                              "px-3.5 py-2 rounded-xl text-xs font-black border transition-all active:scale-95 flex items-center gap-1.5 cursor-pointer",
                              targetStatus === statusOption 
                                ? "bg-slate-900 text-white border-slate-950 shadow-sm" 
                                : "bg-white text-slate-800 border-slate-200 hover:bg-slate-50"
                            )}
                          >
                            {getStatusVisualConfig(statusOption).icon}
                            <span>نقل إلى {statusOption}</span>
                          </button>
                        ))}
                      </div>

                      {/* Transition Dialog/Form Inside the State widget */}
                      {isStatusFormOpen && targetStatus && (
                        <div className="bg-white border border-slate-200 rounded-2xl p-4.5 space-y-4 shadow-xs animate-in fade-in slide-in-from-top-3">
                          <div className="flex items-center gap-2 text-xs font-black text-slate-850">
                            <ArrowRight className="w-4 h-4 text-emerald-600 rotate-180" />
                            <span>تأكيد الإجراء: نقل الملف من [{currentStatus}] إلى [{targetStatus}]</span>
                          </div>

                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            {/* Sub Status Template Select */}
                            <div>
                              <label className="block text-[11px] font-black text-slate-500 mb-1.5">التوصيف الفرعي للمرحلة (Sub-status):</label>
                              <div className="space-y-2">
                                <select
                                  value={subStatusText}
                                  onChange={(e) => setSubStatusText(e.target.value)}
                                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold focus:ring-1 focus:ring-slate-900 outline-none"
                                >
                                  {(subStatusTemplates[targetStatus] || []).map(opt => (
                                    <option key={opt} value={opt}>{opt}</option>
                                  ))}
                                  <option value="custom">✍️ تدوين توصيف مخصص...</option>
                                </select>
                                
                                {subStatusText === 'custom' && (
                                  <input
                                    type="text"
                                    placeholder="اكتب التوصيف المخصص هنا..."
                                    onChange={(e) => setSubStatusText(e.target.value)}
                                    className="w-full mt-2 px-3 py-2 border border-slate-200 rounded-xl text-xs font-bold"
                                  />
                                )}
                              </div>
                            </div>

                            {/* Verification Input/Note */}
                            <div>
                              <label className="block text-[11px] font-black text-slate-500 mb-1.5">سبب القرار الإجرائي وملاحظات الحوكمة الدائرية:</label>
                              <textarea
                                value={statusReason}
                                onChange={(e) => setStatusReason(e.target.value)}
                                placeholder="اكتب مبررات القرار أو مستندات النقص المطلوبة هنا بالتفصيل للباحث أو الإدارة..."
                                rows={2}
                                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold focus:ring-1 focus:ring-slate-900 shadow-inner"
                              />
                            </div>
                          </div>

                          <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
                            <button
                              type="button"
                              onClick={() => {
                                setIsStatusFormOpen(false);
                                setTargetStatus('');
                              }}
                              className="px-4 py-2 bg-slate-100 text-slate-700 rounded-xl text-xs font-black hover:bg-slate-200 cursor-pointer text-right transition-all"
                            >
                              إلغاء الإجراء
                            </button>
                            <button
                              type="button"
                              disabled={isSubmittingStatus}
                              onClick={handleTransitionStatus}
                              className="px-4 py-2 bg-emerald-600 text-white rounded-xl text-xs font-black hover:bg-emerald-700 disabled:opacity-50 cursor-pointer flex items-center gap-1.5 transition-all"
                            >
                              {isSubmittingStatus ? (
                                <>
                                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                                  <span>جاري التحميل...</span>
                                </>
                              ) : (
                                <>
                                  <Check className="w-3.5 h-3.5" />
                                  <span>حفظ وتثبيت الانتقال</span>
                                </>
                              )}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="bg-slate-105 border border-slate-200 text-slate-500 p-4 rounded-2xl text-[11px] font-bold flex items-center gap-2">
                      <ShieldCheck className="w-4 h-4 text-slate-400 shrink-0" />
                      <span>الحالة الحالية محوكمة ومقفلة لعدم وجود مسارات انتقال مصرح بها لدورك ({user.role}) في هذه المرحلة الإجرائية.</span>
                    </div>
                  )}
                </div>
              </div>

              {/* Professional Case Timeline (1 col) */}
              <div className="bg-white border border-slate-200 shadow-xs rounded-3xl p-6 flex flex-col max-h-[420px] overflow-hidden">
                <div className="border-b border-slate-150 pb-3 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="w-8 h-8 rounded-xl bg-slate-900 flex items-center justify-center text-white">
                      <Clock className="w-4 h-4" />
                    </div>
                    <div>
                      <h4 className="text-sm font-black text-slate-900">سجل حركة واعتماد الملف</h4>
                      <p className="text-[10px] text-slate-500 font-bold">Monday Activity Feed</p>
                    </div>
                  </div>
                  <span className="text-[10px] font-black text-slate-550 bg-slate-100 px-2 py-0.5 rounded-md">
                    {(beneficiary.timeline?.length || 0) + 1} إجراء
                  </span>
                </div>

                <div className="flex-1 overflow-y-auto pt-4 space-y-4 pr-1 scrollbar-thin">
                  {/* First event is creation */}
                  <div className="relative flex gap-3 text-right">
                    <div className="absolute top-8 right-4 bottom-0 w-0.5 bg-slate-100"></div>
                    
                    {/* Circle Avatar with Initials */}
                    <div className="w-8.5 h-8.5 rounded-full flex items-center justify-center text-[10px] font-black text-white shrink-0 bg-emerald-600 shadow-xs">
                      {beneficiary.registeredBy ? beneficiary.registeredBy.substring(0, 2) : 'ب'}
                    </div>

                    <div className="flex-1 space-y-1">
                      <div className="flex justify-between items-start">
                        <p className="text-xs font-black text-slate-900">{beneficiary.registeredBy || 'الباحث الميداني'}</p>
                        <span className="text-[9px] text-slate-405 font-black">{beneficiary.applicationDate ? formatDate(beneficiary.applicationDate) : ''}</span>
                      </div>
                      <p className="text-[10px] font-black text-slate-550 bg-slate-50 px-2.5 py-1 rounded-lg inline-block">
                        📥 تم إنشاء الملف وتسجيل بيانات المستحق بالسيستم بنجاح
                      </p>
                    </div>
                  </div>

                  {/* Dynamic Timeline Events */}
                  {beneficiary.timeline && beneficiary.timeline.map((event, idx) => {
                    const avatarColor = ["bg-blue-600", "bg-purple-600", "bg-rose-600", "bg-amber-600", "bg-indigo-600", "bg-teal-600"][idx % 6];
                    const initials = event.updatedByName ? event.updatedByName.substring(0, 2) : 'م';
                    
                    return (
                      <div key={event.id} className="relative flex gap-3 text-right">
                        {idx !== beneficiary.timeline.length - 1 && (
                          <div className="absolute top-8 right-4 bottom-0 w-0.5 bg-slate-100"></div>
                        )}
                        
                        <div className={cn("w-8.5 h-8.5 rounded-full flex items-center justify-center text-[10px] font-black text-white shrink-0 shadow-xs", avatarColor)}>
                          {initials}
                        </div>

                        <div className="flex-1 space-y-1">
                          <div className="flex justify-between items-start">
                            <p className="text-xs font-black text-slate-900">{event.updatedByName}</p>
                            <span className="text-[9px] text-slate-400 font-black">{formatDate(event.timestamp)}</span>
                          </div>
                          
                          <div className="space-y-1 bg-slate-50/50 hover:bg-slate-50 p-2.5 rounded-2xl border border-slate-100">
                            {/* Transition label */}
                            <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-black">
                              <span className="text-slate-400 text-[9px]">حالة الملف:</span>
                              <span className="text-slate-500 line-through">{event.fromStatus}</span>
                              <ArrowRight className="w-3 h-3 text-slate-400 rotate-180 inline" />
                              <span className="text-slate-900 font-bold underline">{event.toStatus}</span>
                            </div>
                            
                            {/* Sub status */}
                            {event.toSubStatus && (
                              <p className="text-[10px] font-black text-slate-500">
                                🔖 {event.toSubStatus}
                              </p>
                            )}

                            {/* Decision Note */}
                            {event.notes && (
                              <p className="text-[11px] font-bold text-slate-550 bg-white px-2 py-1 rounded-lg leading-relaxed border border-slate-100/50">
                                💬 {event.notes}
                              </p>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Card for UI only */}
            <div id="id-card" className="bg-white border-2 border-slate-200 rounded-3xl p-8 flex gap-8 items-center shadow-sm max-w-xl mx-auto no-print">
              <div className="flex-1 space-y-4">
                <div className="flex items-center gap-2 mb-4">
                  <div className={cn("w-8 h-8 rounded-lg flex items-center justify-center shadow-sm", currentStyle.accentBg)}>
                    <HandHeart className="w-4 h-4 text-white" />
                  </div>
                  <span className="font-black text-slate-900 text-sm">{activeOrgNameModule}</span>
                </div>
                <div>
                  <p className="text-[10px] text-slate-400 font-bold uppercase">الاسم</p>
                  <p className="font-bold text-slate-900">{beneficiary.fullName}</p>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <p className="text-[10px] text-slate-400 font-bold uppercase">الرقم القومي</p>
                    <p className="text-sm font-bold text-slate-900">{beneficiary.nationalId}</p>
                  </div>
                  <div>
                    <p className="text-[10px] text-slate-400 font-bold uppercase">رقم الهاتف</p>
                    <p className="text-sm font-bold text-slate-900">{beneficiary.phone}</p>
                  </div>
                </div>
              </div>
              <div className="flex flex-col items-center gap-2">
                <QRCodeSVG value={beneficiary.id} size={100} />
                <p className="text-[10px] font-mono font-bold text-slate-400">{beneficiary.beneficiaryCode}</p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-x-12 gap-y-8">
              {/* Section 1: Registration Data */}
              <section className="space-y-4 section">
                <h4 className={cn("font-bold border-b pb-2 flex items-center gap-2 section-title", currentStyle.accentColor)}>
                  <FileText className="w-5 h-5" />
                  بيانات تسجيل الحالة
                </h4>
                <div className="space-y-2 print-grid">
                  <DetailRow label="رقم الحالة" value={beneficiary.beneficiaryCode} />
                  <DetailRow label="الوسيط / مقدم الحالة" value={beneficiary.referredBy || 'غير محدد'} />
                  <DetailRow label="تاريخ تقديم الطلب" value={beneficiary.applicationDate ? formatDate(beneficiary.applicationDate) : 'غير محدد'} />
                  <DetailRow label="الموظف المسجل" value={beneficiary.registeredBy || 'غير محدد'} />
                </div>
              </section>

              {/* Section 2: Personal Data */}
              <section className="space-y-4 section">
                <h4 className={cn("font-bold border-b pb-2 flex items-center gap-2 section-title", currentStyle.accentColor)}>
                  <Users className="w-5 h-5" />
                  البيانات الشخصية
                </h4>
                <div className="space-y-2 print-grid">
                  <DetailRow label="الرقم القومي" value={beneficiary.nationalId} />
                  <DetailRow label="تاريخ الميلاد" value={beneficiary.birthDate ? formatDate(beneficiary.birthDate) : 'غير محدد'} />
                  <DetailRow label="السن" value={beneficiary.age?.toString() || 'غير محدد'} />
                  <DetailRow label="النوع" value={beneficiary.gender || 'غير محدد'} />
                  <DetailRow label="الحالة الاجتماعية" value={beneficiary.maritalStatus} />
                  <DetailRow label="المؤهل الدراسي" value={beneficiary.qualification || 'غير محدد'} />
                  <DetailRow label="المهنة" value={beneficiary.profession || 'غير محدد'} />
                  <DetailRow label="جهة العمل" value={beneficiary.workplace || 'غير محدد'} />
                  <DetailRow label="رقم الهاتف" value={beneficiary.phone} />
                  <DetailRow label="المحافظة" value={beneficiary.province || 'غير محدد'} />
                  <DetailRow label="المدينة/المركز" value={beneficiary.city || 'غير محدد'} />
                  <DetailRow label="القرية/الحي" value={beneficiary.neighborhood || 'غير محدد'} />
                </div>
              </section>

              {/* Section 3: Family Data */}
              <section className="space-y-4 section">
                <h4 className={cn("font-bold border-b pb-2 flex items-center gap-2 section-title", currentStyle.accentColor)}>
                  <Users className="w-5 h-5" />
                  بيانات الأسرة
                </h4>
                <div className="space-y-2 print-grid">
                  <DetailRow label="موقع المستفيد في الأسرة" value={beneficiary.familyPosition || 'غير محدد'} />
                  <DetailRow label="عدد الأبناء" value={beneficiary.childrenCount?.toString() || '0'} />
                </div>
              </section>

              {/* Section 4: Income Data */}
              <section className="space-y-4 section">
                <h4 className={cn("font-bold border-b pb-2 flex items-center gap-2 section-title", currentStyle.accentColor)}>
                  <DollarSign className="w-5 h-5" />
                  بيانات الدخل
                </h4>
                <div className="space-y-2 print-grid">
                  <DetailRow label="مصدر الدخل الرئيسي" value={beneficiary.incomeSource || 'غير محدد'} />
                </div>
              </section>

              {/* Section 5: Housing Data */}
              <section className="space-y-4 section">
                <h4 className={cn("font-bold border-b pb-2 flex items-center gap-2 section-title", currentStyle.accentColor)}>
                  <Home className="w-5 h-5" />
                  بيانات المسكن
                </h4>
                <div className="space-y-2 print-grid">
                  <DetailRow label="نوع السكن" value={beneficiary.housingType || 'غير محدد'} />
                  <DetailRow label="عدد الغرف" value={beneficiary.roomsCount?.toString() || '0'} />
                  <DetailRow label="حالة المسكن" value={beneficiary.housingCondition || 'غير محدد'} />
                  <DetailRow label="كهرباء" value={beneficiary.hasElectricity ? 'نعم' : 'لا'} />
                  <DetailRow label="مياه" value={beneficiary.hasWater ? 'نعم' : 'لا'} />
                  <DetailRow label="صرف صحي" value={beneficiary.hasSewage ? 'نعم' : 'لا'} />
                  <DetailRow label="يحتاج ترميم/سقف" value={beneficiary.needsRestoration ? 'نعم' : 'لا'} />
                </div>
              </section>
            </div>

            <section className="section">
              <h4 className="font-bold text-slate-900 mb-2 section-title">ملاحظات إضافية</h4>
              <div className="bg-slate-50 p-6 rounded-2xl text-slate-800 text-lg leading-relaxed font-bold notes-box border border-slate-100 shadow-sm whitespace-pre-wrap">
                {beneficiary.notes || "لا توجد ملاحظات"}
              </div>
            </section>

            <section className={cn("section p-6 rounded-[2rem] border aid-history-section", currentStyle.accentBgSoft.replace('bg-', 'bg-').replace('/30', ''), "bg-opacity-30", currentStyle.accentBorder)}>
              <h4 className={cn("font-bold mb-6 flex items-center gap-2 section-title", theme === 'warm' ? "text-amber-700 bg-amber-100/50" : "text-emerald-700 bg-emerald-100/50")}>
                <Clock className="w-5 h-5" />
                سجل المساعدات والطلبات
              </h4>
              {beneficiaryRequests.length > 0 ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-right border-collapse table-fixed">
                    <thead>
                      <tr className={cn("border-b-2", currentStyle.accentBorder)}>
                        <th className={cn("py-3 px-4 text-xs font-black w-1/3", theme === 'warm' ? "text-amber-700" : "text-emerald-700")}>نوع المساعدة</th>
                        <th className={cn("py-3 px-4 text-xs font-black text-center", theme === 'warm' ? "text-amber-700" : "text-emerald-700")}>الحالة</th>
                        <th className={cn("py-3 px-4 text-xs font-black text-center", theme === 'warm' ? "text-amber-700" : "text-emerald-700")}>التاريخ</th>
                        <th className={cn("py-3 px-4 text-xs font-black text-left", theme === 'warm' ? "text-amber-700" : "text-emerald-700")}>القيمة المعتمدة</th>
                        <th className={cn("py-3 px-4 text-xs font-black no-print", theme === 'warm' ? "text-amber-700" : "text-emerald-700")}>ملاحظات اللجنة</th>
                      </tr>
                    </thead>
                    <tbody>
                      {beneficiaryRequests.map((req) => (
                        <tr 
                          key={req.id} 
                          className={cn("border-b border-slate-100 transition-colors cursor-pointer", theme === 'warm' ? "hover:bg-amber-50/20" : "hover:bg-emerald-50/20")}
                          onClick={() => setSelectedRequest(req)}
                        >
                          <td className="py-3 px-4 text-xs font-medium text-slate-800">
                            {req.aidItems.map(i => i.type).join(' - ')}
                          </td>
                          <td className="py-3 px-4 text-center">
                            <span className={cn(
                              "px-2 py-0.5 rounded-full text-[9px] font-black whitespace-nowrap",
                              req.status === AidStatus.Paid ? (theme === 'warm' ? "bg-amber-100 text-amber-700" : "bg-emerald-100 text-emerald-700") :
                              req.status === AidStatus.Rejected ? "bg-red-100 text-red-700" :
                              req.status === AidStatus.Pending ? "bg-amber-100 text-amber-700" :
                              "bg-blue-100 text-blue-700"
                            )}>
                              {getStatusLabel(req.status)}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-xs font-bold text-slate-600 text-center">
                            {formatDate(req.createdAt)}
                          </td>
                          <td className={cn("py-3 px-4 text-xs font-black text-left", currentStyle.accentColor)}>
                            {formatEgpFromPiasters(getRequestTotal(req))} ج.م
                          </td>
                          <td className="py-3 px-4 text-[10px] text-slate-500 italic max-w-[200px] truncate no-print">
                            {req.committeeNotes || '---'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="text-center py-10 bg-white/50 rounded-2xl border border-dashed border-emerald-200">
                  <p className="text-slate-400 font-bold">لا يوجد طلبات مسجلة سابقاً لهذا المستفيد</p>
                </div>
              )}
            </section>

            {/* سجل المشاركات في المواسم والبرامج */}
            <section className={cn("section p-6 rounded-[2rem] border seasonal-history-section", currentStyle.accentBgSoft.replace('bg-', 'bg-').replace('/30', '')) + " bg-opacity-30 " + currentStyle.accentBorder}>
              <h4 className={cn("font-bold mb-6 flex items-center gap-2 section-title", theme === 'warm' ? "text-amber-700 bg-amber-100/50" : "text-emerald-700 bg-emerald-100/50")}>
                <Sparkles className="w-5 h-5 text-indigo-500" />
                سجل المشاركات في المواسم والبرامج التكافلية
              </h4>
              {(() => {
                const participations = [
                  ...(adhaBeneficiaries || []).filter((b: any) => b.mainBeneficiaryId === beneficiary.id || b.fullName === beneficiary.fullName).map((b: any) => ({ ...b, campaign: 'موسم عيد الأضحى' })),
                  ...(ramadanBeneficiaries || []).filter((b: any) => b.mainBeneficiaryId === beneficiary.id || b.fullName === beneficiary.fullName).map((b: any) => ({ ...b, campaign: 'معونات رمضان وعيد الفطر' })),
                  ...(winterBeneficiaries || []).filter((b: any) => b.mainBeneficiaryId === beneficiary.id || b.fullName === beneficiary.fullName).map((b: any) => ({ ...b, campaign: 'موسم الشتاء' })),
                  ...(educationBeneficiaries || []).filter((b: any) => b.mainBeneficiaryId === beneficiary.id || b.fullName === beneficiary.fullName).map((b: any) => ({ ...b, campaign: 'مشروع التكافل التعليمي' })),
                ];

                if (participations.length > 0) {
                  return (
                    <div className="overflow-x-auto">
                      <table className="w-full text-right border-collapse table-fixed">
                        <thead>
                          <tr className={cn("border-b-2", currentStyle.accentBorder)}>
                            <th className={cn("py-3 px-4 text-xs font-black w-1/3", theme === 'warm' ? "text-amber-700" : "text-emerald-700")}>اسم الحملة / الموسم</th>
                            <th className={cn("py-3 px-4 text-xs font-black text-center", theme === 'warm' ? "text-amber-700" : "text-emerald-700")}>عدد الحصص / الطلاب</th>
                            <th className={cn("py-3 px-4 text-xs font-black text-center", theme === 'warm' ? "text-amber-700" : "text-emerald-700")}>المنطقة</th>
                            <th className={cn("py-3 px-4 text-xs font-black text-left", theme === 'warm' ? "text-amber-700" : "text-emerald-700")}>الحالة</th>
                          </tr>
                        </thead>
                        <tbody>
                          {participations.map((part, idx) => (
                            <tr key={idx} className={cn("border-b border-slate-100 transition-colors cursor-pointer", theme === 'warm' ? "hover:bg-amber-50/20" : "hover:bg-emerald-50/20")}>
                              <td className="py-3 px-4 text-xs font-black text-slate-800">{part.campaign}</td>
                              <td className="py-3 px-4 text-xs font-bold text-center text-slate-600">{part.shares || part.studentsCount || part.itemsCount || 1}</td>
                              <td className="py-3 px-4 text-xs text-center text-slate-500">{part.region}</td>
                              <td className="py-3 px-4 text-xs text-left text-indigo-600 font-bold whitespace-nowrap">
                                <span className="px-2 py-0.5 rounded-full text-[9px] font-black bg-indigo-50 text-indigo-700">نشط / مستلم</span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  );
                } else {
                  return (
                    <div className="text-center py-10 bg-white/50 rounded-2xl border border-dashed border-slate-200">
                      <p className="text-slate-400 font-bold">لا توجد مشاركات موسمية مسجلة لهذا المستفيد</p>
                    </div>
                  );
                }
              })()}
            </section>

            {selectedRequest && RequestDetailsComponent && (
              <RequestDetailsComponent 
                request={selectedRequest} 
                beneficiary={beneficiary}
                onClose={() => setSelectedRequest(null)}
                onEdit={() => {
                  setEditingRequest(selectedRequest);
                  setSelectedRequest(null);
                }}
                user={user}
              syncRequestToBudget={syncRequestToBudget}
                />
            )}

            {editingRequest && EditRequestComponent && (
              <EditRequestComponent 
                request={editingRequest}
                onClose={() => setEditingRequest(null)}
                user={user}
                beneficiaries={beneficiaries}
              syncRequestToBudget={syncRequestToBudget}
                />
            )}

            {beneficiary.updatedAt && (
              <section className="section bg-slate-50 p-4 rounded-2xl border border-slate-100 no-print">
                <div className="flex items-center gap-2 text-xs text-slate-500">
                  <Clock className="w-4 h-4" />
                  <span>آخر تحديث: {formatDate(beneficiary.updatedAt)}</span>
                  {beneficiary.updatedByName && (
                    <>
                      <span className="mx-2">|</span>
                      <span>بواسطة: {beneficiary.updatedByName}</span>
                    </>
                  )}
                </div>
              </section>
            )}

            {(beneficiary.idCardImage || (beneficiary.attachments && beneficiary.attachments.length > 0)) && (
              <section className="space-y-6">
                <h4 className="font-bold text-slate-900 mb-4 flex items-center gap-2 border-b pb-2">
                  <Paperclip className="w-5 h-5 text-emerald-600" />
                  المرفقات والمستندات
                </h4>
                
                {beneficiary.attachments && beneficiary.attachments.length > 0 && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 no-print">
                    {beneficiary.attachments.map((file, idx) => (
                      file.url ? (
                        <a 
                          key={idx}
                          href={file.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center justify-between p-4 bg-white border border-slate-200 rounded-2xl hover:border-emerald-500 hover:shadow-md transition-all group"
                        >
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-xl bg-slate-50 flex items-center justify-center text-slate-400 group-hover:bg-emerald-50 group-hover:text-emerald-600 transition-colors">
                              <File className="w-5 h-5" />
                            </div>
                            <div>
                              <p className="text-xs font-bold text-slate-700 truncate max-w-[150px]">{file.name}</p>
                              <p className="text-[10px] text-emerald-600 font-bold">{file.category || 'ملف مرفق'}</p>
                            </div>
                          </div>
                          <ExternalLink className="w-4 h-4 text-slate-300 group-hover:text-emerald-500" />
                        </a>
                      ) : (
                        <div
                          key={idx}
                          className="flex items-center justify-between p-4 bg-amber-50 border border-amber-200 rounded-2xl"
                        >
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-xl bg-amber-100 flex items-center justify-center text-amber-600">
                            <File className="w-5 h-5" />
                          </div>
                          <div>
                            <p className="text-xs font-bold text-amber-900 truncate max-w-[150px]">{file.name}</p>
                            <p className="text-[10px] text-amber-700 font-bold">{file.category || 'ملف مرفق'} - بانتظار رفع التخزين</p>
                          </div>
                        </div>
                        <span className="text-[10px] font-black text-amber-700 bg-white/60 px-2 py-1 rounded-lg">مؤجل</span>
                        </div>
                      )
                    ))}
                  </div>
                )}

                {beneficiary.idCardImage && (
                  <div className="space-y-2">
                    <p className="text-xs font-bold text-slate-500 mb-2">صورة بطاقة الرقم القومي:</p>
                    <div className="rounded-2xl overflow-hidden border border-slate-200 bg-slate-50 p-2 text-center">
                      <img 
                        src={beneficiary.idCardImage} 
                        alt="بطاقة الرقم القومي" 
                        className="inline-block max-w-full h-auto object-contain max-h-96 rounded-xl"
                        referrerPolicy="no-referrer"
                      />
                    </div>
                  </div>
                )}
              </section>
            )}
          </div>
          
          <div className="p-6 border-t border-slate-100 bg-slate-50 flex gap-4">
            {hasPermission(user, PERMISSIONS.DELETE_BENEFICIARIES) && (
              <button 
                onClick={() => setShowDeleteConfirm(true)}
                className="px-6 bg-red-50 text-red-600 rounded-xl font-bold hover:bg-red-100 transition-all flex items-center justify-center gap-2"
              >
                <Trash2 className="w-5 h-5" />
                حذف الحالة
              </button>
            )}
            <button 
              onClick={handlePrint}
              className={cn("flex-1 py-3 rounded-xl font-bold transition-all flex items-center justify-center gap-2", currentStyle.button)}
            >
              <Printer className="w-5 h-5" />
              طباعة الملف
            </button>
            {hasPermission(user, PERMISSIONS.EDIT_BENEFICIARIES) && (
              <button 
                onClick={() => setShowEditModal(true)}
                className="flex-1 bg-slate-900 text-white py-3 rounded-xl font-bold hover:bg-slate-800 transition-all"
              >
                تعديل البيانات
              </button>
            )}
          </div>
        </div>
      </div>

      {showEditModal && <EditBeneficiaryModal beneficiary={beneficiary} onClose={() => setShowEditModal(false)} user={user} beneficiaries={beneficiaries} />}
      
      {showDeleteConfirm && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-md">
          <div className="bg-white p-8 rounded-3xl shadow-2xl max-w-sm w-full text-center">
            <div className="w-20 h-20 bg-red-100 text-red-600 rounded-full flex items-center justify-center mx-auto mb-6">
              <Trash2 className="w-10 h-10" />
            </div>
            <h3 className="text-xl font-bold text-slate-900 mb-2">هل أنت متأكد؟</h3>
            <p className="text-slate-500 mb-8">سيتم حذف بيانات المستفيد نهائياً من النظام ولا يمكن التراجع عن هذا الإجراء.</p>
            <div className="flex gap-4">
              <button 
                onClick={() => setShowDeleteConfirm(false)}
                className="flex-1 py-3 bg-slate-100 text-slate-600 rounded-xl font-bold hover:bg-slate-200 transition-all"
              >
                إلغاء
              </button>
              <button 
                onClick={handleDelete}
                className="flex-1 py-3 bg-red-600 text-white rounded-xl font-bold hover:bg-red-700 transition-all"
              >
                تأكيد الحذف
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
