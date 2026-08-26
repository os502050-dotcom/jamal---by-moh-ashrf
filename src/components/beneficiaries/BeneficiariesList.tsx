import React, { useState, useMemo, useEffect, useCallback } from 'react';
import {
  Search, QrCode, MapPin, Layers, Target, Users as Users2, Printer, PlusCircle, LayoutList, Trash2, List, Loader2
} from 'lucide-react';
import { motion } from 'framer-motion';
import { 
  Beneficiary, AidRequest, User, AidStatus, PERMISSIONS 
} from '../../types';
import { 
  cn, formatDate, normalizeString, getRequestTotal, formatEgpFromPiasters
} from '../../lib/utils';
import { db, collection, query, where, getDocs, writeBatch, doc, handleFirestoreError, OperationType, logActivity } from '../../firebase';
import { toast } from 'sonner';
import { useOrganization } from '../dashboard/OrganizationContext';
import { activeOrgNameModule } from '../../lib/tenant/activeOrgName';
import { hasPermission } from '../../lib/rbac/uiPermissions';
import { requireOrganizationId } from '../../lib/security/organizationScope';
import { escapeHtml } from '../../lib/security/escapeHtml';
import { ConfirmModal } from '../shared/ConfirmModal';
import { BatchPrintModal } from '../modals/BatchPrintModal';
import { PrintOptionsModal } from '../modals/PrintOptionsModal';
import { QRScannerModal } from '../modals/QRScannerModal';
import { syncRequestToBudget } from '../../modules/budgets/budgetHelpers';
import { AddBeneficiaryModal, BeneficiaryDetailsModal } from '../../modules/beneficiaries/components/BeneficiaryModals';
import { AddRequestModal, EditRequestModal, RequestDetailsModal } from '../assistance/RequestModals';
import { usePaginatedBeneficiaries, fetchBeneficiariesBounded } from './usePaginatedBeneficiaries';
import { useAidRequestsData } from '../../modules/store/useAidRequestsData';

export default function BeneficiariesList({
  theme = 'emerald',
  beneficiaries: _beneficiariesPropUnused,
  user,
  requests,
  isSecretMode = false,
  adhaBeneficiaries = [],
  ramadanBeneficiaries = [],
  winterBeneficiaries = [],
  educationBeneficiaries = []
}: {
  theme?: string,
  /** @deprecated no longer read — this screen fetches its own paginated data. Kept so callers don't need to change. */
  beneficiaries: Beneficiary[],
  user: User,
  requests: AidRequest[],
  isSecretMode?: boolean,
  adhaBeneficiaries?: any[],
  ramadanBeneficiaries?: any[],
  winterBeneficiaries?: any[],
  educationBeneficiaries?: any[]
}) {
  const { activeOrgId } = useOrganization();
  // Keeps the aidRequests listener alive only while this screen is open —
  // still needed for the per-card request status dot and axis badges below.
  useAidRequestsData(activeOrgId);

  const [search, setSearch] = useState('');
  const [showScanner, setShowScanner] = useState(false);
  const [selectedArea, setSelectedArea] = useState('الكل');
  const [showAddModal, setShowAddModal] = useState(false);
  const [showAddRequestModal, setShowAddRequestModal] = useState(false);
  const [selectedBeneficiary, setSelectedBeneficiary] = useState<Beneficiary | null>(null);
  const [selectedRequest, setSelectedRequest] = useState<AidRequest | null>(null);
  const [editingRequest, setEditingRequest] = useState<AidRequest | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<{ id: string, name: string } | null>(null);
  const [viewMode, setViewMode] = useState<'browse' | 'area' | 'axis' | 'referred'>('browse');
  const [batchPrintData, setBatchPrintData] = useState<{ title: string, list: Beneficiary[] } | null>(null);
  const [printingTable, setPrintingTable] = useState<{ title: string, data: Beneficiary[] } | null>(null);
  const [listPrintConfig, setListPrintConfig] = useState<{ title: string, data: Beneficiary[] } | null>(null);
  const [listPrintRange, setListPrintRange] = useState({ start: '', end: '' });
  const [showBatchPrint, setShowBatchPrint] = useState(false); // Kept for the general button

  // Paginated browsing (the default view) — replaces reading the full
  // collection from the global store. Grouped views (area/axis/referred)
  // and bulk actions (print/CSV/duplicate-check) need everything, so they
  // trigger an explicit one-time full fetch instead — see ensureFullFetch.
  const {
    items: pagedBeneficiaries,
    loading: pageLoading,
    loadingMore: pageLoadingMore,
    hasMore: pageHasMore,
    error: pageError,
    loadMore: loadMoreBeneficiaries
  } = usePaginatedBeneficiaries(activeOrgId, isSecretMode);

  const [fullFetchResults, setFullFetchResults] = useState<Beneficiary[] | null>(null);
  const [fullFetchLoading, setFullFetchLoading] = useState(false);
  const [searchResults, setSearchResults] = useState<Beneficiary[] | null>(null);
  const [searchLoading, setSearchLoading] = useState(false);

  useEffect(() => {
    setFullFetchResults(null);
    setSearchResults(null);
  }, [activeOrgId, isSecretMode]);

  const ensureFullFetch = useCallback(async (): Promise<Beneficiary[]> => {
    if (fullFetchResults) return fullFetchResults;
    if (!activeOrgId) return [];
    setFullFetchLoading(true);
    try {
      const all = await fetchBeneficiariesBounded(activeOrgId, isSecretMode);
      setFullFetchResults(all);
      return all;
    } catch (err) {
      toast.error('فشل تحميل كل بيانات المستفيدين. حاول مرة أخرى.');
      return [];
    } finally {
      setFullFetchLoading(false);
    }
  }, [fullFetchResults, activeOrgId, isSecretMode]);

  // Free-text search: Firestore can't do substring search, so once the user
  // types we switch to a single bounded fetch (up to 1000 records) instead
  // of the paginated page — skipped entirely once a full fetch already ran.
  useEffect(() => {
    if (fullFetchResults) return;
    const term = search.trim();
    if (!term) {
      setSearchResults(null);
      return;
    }
    if (!activeOrgId) return;
    let cancelled = false;
    setSearchLoading(true);
    const timer = setTimeout(() => {
      fetchBeneficiariesBounded(activeOrgId, isSecretMode, 1000)
        .then(all => {
          if (!cancelled) setSearchResults(all);
        })
        .catch(() => {
          if (!cancelled) toast.error('فشل البحث في كامل السجلات.');
        })
        .finally(() => {
          if (!cancelled) setSearchLoading(false);
        });
    }, 400);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [search, activeOrgId, isSecretMode, fullFetchResults]);

  const beneficiaries: Beneficiary[] =
    fullFetchResults ?? (search.trim() ? (searchResults ?? []) : pagedBeneficiaries);

  const handleGroupedViewSelect = (mode: 'area' | 'axis' | 'referred') => {
    setViewMode(mode);
    ensureFullFetch();
  };

  // Opening a beneficiary's detail view can lead to "add request" (which
  // needs a full beneficiary picker) or duplicate-check flows — kick off a
  // background full fetch so those have complete data by the time they're used,
  // without blocking the detail modal's own (already-in-hand) initial render.
  useEffect(() => {
    if (selectedBeneficiary) ensureFullFetch();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedBeneficiary]);

  const canAdd = hasPermission(user, PERMISSIONS.EDIT_BENEFICIARIES);
  const canDelete = hasPermission(user, PERMISSIONS.DELETE_BENEFICIARIES);

  const handleDeleteBeneficiary = async (id: string, name: string) => {
    if (!canDelete) {
      toast.error('ليس لديك صلاحية حذف المستفيدين');
      return;
    }

    try {
      const organizationId = requireOrganizationId(activeOrgId);
      // 1. Delete associated aid requests and budget entries
      const requestsQuery = query(collection(db, 'organizations', organizationId, 'aidRequests'), where('beneficiaryId', '==', id));
      const requestsSnapshot = await getDocs(requestsQuery);

      // Run the linked-documents checks for the beneficiary and every one of
      // its requests concurrently instead of one Firestore round trip at a
      // time — a beneficiary with 50 requests previously meant ~100
      // sequential queries just to check whether the delete is allowed.
      const [linkedBeneficiaryDocs, requestDocLinkSnapshots] = await Promise.all([
        getDocs(query(collection(db, 'organizations', organizationId, 'documents'), where('linkedBeneficiaryId', '==', id))),
        Promise.all(
          requestsSnapshot.docs.map((reqDoc) =>
            getDocs(query(collection(db, 'organizations', organizationId, 'documents'), where('linkedRequestId', '==', reqDoc.id)))
          )
        )
      ]);
      if (!linkedBeneficiaryDocs.empty) {
        toast.error('لا يمكن حذف المستفيد لوجود وثائق مرتبطة به. افصل الوثائق أو احذفها أولاً.');
        return;
      }
      if (requestDocLinkSnapshots.some((snap) => !snap.empty)) {
        toast.error('لا يمكن حذف المستفيد لوجود وثائق مرتبطة بطلباته. افصل الوثائق أو احذفها أولاً.');
        return;
      }

      const budgetSnapshots = await Promise.all(
        requestsSnapshot.docs.map((reqDoc) =>
          getDocs(query(collection(db, 'organizations', organizationId, 'budgets'), where('requestId', '==', reqDoc.id)))
        )
      );

      const batch = writeBatch(db);
      requestsSnapshot.docs.forEach((reqDoc, index) => {
        batch.delete(reqDoc.ref);
        budgetSnapshots[index].docs.forEach((bDoc) => {
          batch.delete(bDoc.ref);
        });
      });

      // 2. Delete the beneficiary
      batch.delete(doc(db, 'organizations', organizationId, 'beneficiaries', id));

      await batch.commit();
      await logActivity(user.uid, 'حذف مستفيد مرتبط', `تم حذف المستفيد "${name}" مع ${requestsSnapshot.size} طلبات مرتبطة وقيود الميزانية التابعة لها`);
      
      // Since logging activity might need local helpers, we track it or log natively
      toast.success(`تم حذف المستفيد ${name} وكافة بياناته بنجاح`);
      setConfirmDelete(null);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, 'beneficiaries');
      toast.error('فشل حذف المستفيد. تأكد من الصلاحيات.');
    }
  };

  const getArea = (b: Beneficiary) => {
    let area = 'غير محدد';
    if (b.city && b.neighborhood) area = `${b.city} - ${b.neighborhood}`;
    else area = b.city || b.neighborhood || 'غير محدد';
    return normalizeString(area);
  };

  const areas = useMemo(() => {
    const uniqueAreas = Array.from(new Set(beneficiaries.map(b => getArea(b))));
    return ['الكل', ...uniqueAreas.sort()];
  }, [beneficiaries]);

  const axesCountByBen = useMemo(() => {
    const counts: Record<string, number> = {};
    const reqsByBen: Record<string, AidRequest[]> = {};
    requests.forEach(r => {
      if (!reqsByBen[r.beneficiaryId]) reqsByBen[r.beneficiaryId] = [];
      reqsByBen[r.beneficiaryId].push(r);
    });

    beneficiaries.forEach(b => {
      const benRequests = reqsByBen[b.id] || [];
      const uniqueAxesSet = new Set<string>();
      benRequests.forEach(req => {
        if (req.aidItems && req.aidItems.length > 0) {
          req.aidItems.forEach(item => {
            if (item.type) uniqueAxesSet.add(normalizeString(item.type));
          });
        } else if (req.aidCategory) {
          const rawAxis = req.aidCategory;
          if (rawAxis.includes(' - ')) {
            rawAxis.split(' - ').forEach(part => uniqueAxesSet.add(normalizeString(part)));
          } else {
            uniqueAxesSet.add(normalizeString(rawAxis));
          }
        }
      });
      const emptyLabel = normalizeString('بدون محور محدد');
      if (uniqueAxesSet.size > 1 && uniqueAxesSet.has(emptyLabel)) {
        uniqueAxesSet.delete(emptyLabel);
      }
      counts[b.id] = uniqueAxesSet.size;
    });
    return counts;
  }, [beneficiaries, requests, normalizeString]);

  const matchesCurrentFilters = useCallback(
    (b: Beneficiary) => {
      const matchesSearch =
        b.fullName.includes(search) ||
        b.nationalId.includes(search) ||
        b.beneficiaryCode?.includes(search) ||
        b.id === search;
      const matchesArea = selectedArea === 'الكل' || getArea(b) === selectedArea;
      return matchesSearch && matchesArea;
    },
    [search, selectedArea]
  );

  const filtered = useMemo(() => {
    return beneficiaries
      .filter(matchesCurrentFilters)
      .sort((a, b) => a.fullName.localeCompare(b.fullName, 'ar'));
  }, [beneficiaries, matchesCurrentFilters]);

  const groupedByArea = useMemo(() => {
    const groups: { [key: string]: Beneficiary[] } = {};
    filtered.forEach(b => {
      const area = getArea(b);
      if (!groups[area]) groups[area] = [];
      groups[area].push(b);
    });
    return groups;
  }, [filtered]);

  const groupedByAxis = useMemo(() => {
    const groups: { [key: string]: Beneficiary[] } = {};
    
    // Index requests by beneficiary ID for performance
    const reqsByBen: Record<string, AidRequest[]> = {};
    requests.forEach(r => {
      if (!reqsByBen[r.beneficiaryId]) reqsByBen[r.beneficiaryId] = [];
      reqsByBen[r.beneficiaryId].push(r);
    });

    filtered.forEach(b => {
      const benRequests = reqsByBen[b.id] || [];
      
      const uniqueAxesSet = new Set<string>();
      benRequests.forEach(req => {
        if (req.aidItems && req.aidItems.length > 0) {
          req.aidItems.forEach(item => {
            if (item.type) {
              uniqueAxesSet.add(normalizeString(item.type));
            }
          });
        } else {
          // Fallback for older data or manual category entries
          const rawAxis = req.aidCategory || 'بدون محور محدد';
          if (rawAxis.includes(' - ')) {
            rawAxis.split(' - ').forEach(part => uniqueAxesSet.add(normalizeString(part)));
          } else {
            uniqueAxesSet.add(normalizeString(rawAxis));
          }
        }
      });

      // Remove "بدون محور محدد" from unique count if there are other axes
      const emptyLabel = normalizeString('بدون محور محدد');
      if (uniqueAxesSet.size > 1 && uniqueAxesSet.has(emptyLabel)) {
        uniqueAxesSet.delete(emptyLabel);
      }

      if (uniqueAxesSet.size === 0) {
        uniqueAxesSet.add(emptyLabel);
      }

      uniqueAxesSet.forEach(axis => {
        if (!groups[axis]) groups[axis] = [];
        groups[axis].push(b);
      });
    });
    return groups;
  }, [filtered, requests]);

  const groupedByReferred = useMemo(() => {
    const groups: { [key: string]: Beneficiary[] } = {};
    filtered.forEach(b => {
      const parent = b.referredBy?.trim() || 'غير محدد';
      if (!groups[parent]) groups[parent] = [];
      groups[parent].push(b);
    });
    return groups;
  }, [filtered]);

  const handlePrintReferredGroup = (referrer: string, referrerBeneficiaries: Beneficiary[]) => {
    setBatchPrintData({ title: `ملفات الحالات المقدمة من: ${referrer}`, list: referrerBeneficiaries });
  };

  const handlePrintFiles = (title: string, list: Beneficiary[]) => {
    const printWindow = window.open('', '_blank');
    if (!printWindow) return;

    let html = `
      <html>
        <head>
          <title>${title}</title>
          <style>
            @import url('https://fonts.googleapis.com/css2?family=Noto+Sans+Arabic:wght@400;500;600;700;800;900&display=swap');
            @page { size: A4; margin: 0; }
            body { 
              margin: 0; 
              padding: 0; 
              font-family: "Noto Sans Arabic", sans-serif;
              direction: rtl;
            }
            .page {
              page-break-after: always;
              padding: 15mm;
              box-sizing: border-box;
              min-height: 297mm;
            }
            .page:last-child { page-break-after: auto; }
            .print-header {
              text-align: center;
              margin-bottom: 20px;
              border-bottom: 3px solid #0F6A35;
              padding-bottom: 15px;
              display: flex;
              align-items: center;
              justify-content: center;
              gap: 20px;
            }
            .section { margin-bottom: 20px; }
            .section-title {
              background: #f8fafc !important;
              padding: 8px 15px !important;
              border-right: 5px solid #0F6A35 !important;
              font-weight: 900;
              margin-bottom: 15px !important;
              font-size: 16px;
              color: #0f172a;
              -webkit-print-color-adjust: exact;
            }
            .print-grid {
              display: grid;
              grid-template-columns: repeat(2, 1fr);
              gap: 10px 30px;
            }
            .detail-row {
              display: flex;
              justify-content: space-between;
              padding: 6px 0;
              border-bottom: 1px solid #f1f5f9;
            }
            .label { color: #475569; font-weight: 700; font-size: 12px; }
            .value { font-weight: 800; color: #000; font-size: 13px; text-align: left; overflow-wrap: break-word; max-width: 65%; }
            .notes-box {
              background: #f8fafc !important;
              padding: 20px;
              border-radius: 15px;
              font-size: 14px;
              font-weight: 600;
              line-height: 1.8;
              border: 1px solid #e2e8f0;
              white-space: pre-wrap;
              color: #1e293b;
              -webkit-print-color-adjust: exact;
            }
            .aid-table {
              width: 100%;
              border-collapse: collapse;
              margin-top: 10px;
            }
            .aid-table th, .aid-table td {
              border: 1px solid #e2e8f0;
              padding: 10px;
              text-align: right;
              font-size: 12px;
            }
            .aid-table th { background: #f8fafc; font-weight: 900; color: #475569; }
            .aid-table td { font-weight: 700; color: #0f172a; }
          </style>
        </head>
        <body>
    `;

    list.forEach(beneficiary => {
      const benRequests = requests
        .filter(r => r.beneficiaryId === beneficiary.id)
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

      html += `
        <div class="page">
          <div class="print-header">
            <img src="/branding/logo-icon.png" style="width: 80px; height: 80px; object-fit: contain;" />
            <div style="text-align: right;">
              <div style="font-size: 28px; font-weight: 900; color: #0F6A35; margin-bottom: 5px;">${escapeHtml(activeOrgNameModule)}</div>
              <div style="font-size: 18px; font-weight: bold; color: #475569;">ملف بيانات مستفيد - كود الاستدلال: ${escapeHtml(beneficiary.beneficiaryCode)}</div>
            </div>
          </div>

          <div class="section">
            <div class="section-title">أولاً: البيانات الأساسية للأسرة</div>
            <div class="print-grid">
              <div class="detail-row"><span class="label">الاسم الكامل:</span> <span class="value">${escapeHtml(beneficiary.fullName)}</span></div>
              <div class="detail-row"><span class="label">الرقم القومي:</span> <span class="value">${escapeHtml(beneficiary.nationalId)}</span></div>
              <div class="detail-row"><span class="label">تاريخ الميلاد:</span> <span class="value">${escapeHtml(formatDate(beneficiary.birthDate) || 'غير مسجل')}</span></div>
              <div class="detail-row"><span class="label">السن الحالي:</span> <span class="value">${escapeHtml(beneficiary.age)} سنة</span></div>
              <div class="detail-row"><span class="label">رقم الهاتف:</span> <span class="value">${escapeHtml(beneficiary.phone)}</span></div>
              <div class="detail-row"><span class="label">الحالة الاجتماعية:</span> <span class="value">${escapeHtml(beneficiary.maritalStatus)}</span></div>
              <div class="detail-row"><span class="label">المهنة:</span> <span class="value">${escapeHtml(beneficiary.profession || 'لا يعمل')}</span></div>
              <div class="detail-row"><span class="label">الوسيط / مقدم الحالة:</span> <span class="value" style="color: #0F6A35; font-weight: 900;">${escapeHtml(beneficiary.referredBy || 'غير محدد')}</span></div>
              <div class="detail-row"><span class="label">العنوان بالتفصيل:</span> <span class="value">${escapeHtml(beneficiary.address)}, ${escapeHtml(beneficiary.neighborhood)}, ${escapeHtml(beneficiary.city)}</span></div>
            </div>
          </div>

          <div class="section">
            <div class="section-title">ثانياً: الوضع الاقتصادي والسكن</div>
            <div class="print-grid">
              <div class="detail-row"><span class="label">مصدر الدخل:</span> <span class="value">${escapeHtml(beneficiary.incomeSource || 'غير محدد')}</span></div>
              <div class="detail-row"><span class="label">نوع السكن:</span> <span class="value">${escapeHtml(beneficiary.housingType)}</span></div>
              <div class="detail-row"><span class="label">حالة المرافق:</span> <span class="value">كهرباء (${beneficiary.hasElectricity ? 'متوفر' : 'غير متوفر'}) - مياه (${beneficiary.hasWater ? 'متوفر' : 'غير متوفر'})</span></div>
              <div class="detail-row"><span class="label">تجهيزات المسكن:</span> <span class="value">${escapeHtml(beneficiary.housingCondition)}</span></div>
            </div>
          </div>

          <div class="section">
            <div class="section-title">ثالثاً: ملخص البحث الاجتماعي</div>
            <div class="notes-box">${escapeHtml(beneficiary.notes || 'لم يتم تسجيل ملاحظات بحث اجتماعي مفصلة لهذا الملف.')}</div>
          </div>

          <div class="section">
            <div class="section-title">رابعاً: سجل المساعدات المقدمة</div>
            <table class="aid-table">
              <thead>
                <tr>
                  <th>تاريخ الطلب</th>
                  <th>محور المساعدة</th>
                  <th>قيمة الدعم</th>
                  <th>الحالة النهائية</th>
                </tr>
              </thead>
              <tbody>
                ${benRequests.slice(0, 10).map(r => `
                  <tr>
                    <td>${escapeHtml(formatDate(r.createdAt))}</td>
                    <td>${escapeHtml(r.aidCategory)}</td>
                    <td>${escapeHtml(formatEgpFromPiasters(getRequestTotal(r)))} ج.م</td>
                    <td>${escapeHtml(r.status)}</td>
                  </tr>
                `).join('')}
                ${benRequests.length === 0 ? '<tr><td colspan="4" style="text-align:center; color: #94a3b8;">لا يوجد مساعدات سابقة مسجلة</td></tr>' : ''}
              </tbody>
            </table>
          </div>

          <div style="margin-top: 50px; border-top: 2px solid #f1f5f9; padding-top: 20px; display: flex; justify-content: space-between; font-size: 11px; color: #64748b; font-weight: 700;">
            <span>طبع بواسطة: ${escapeHtml(user.name)}</span>
            <span>"${escapeHtml(activeOrgNameModule)}" - الإدارة الرقمية للعمل التنموي</span>
            <span>توقيع الباحث: ..............................</span>
          </div>
        </div>
      `;
    });

    html += `
          <script>
            window.onload = () => {
              window.print();
              window.close();
            };
          </script>
        </body>
      </html>
    `;

    printWindow.document.write(html);
    printWindow.document.close();
  };

  const handlePrintArea = (area: string, areaBeneficiaries: Beneficiary[]) => {
    setBatchPrintData({ title: `ملفات منطقة: ${area}`, list: areaBeneficiaries });
  };

  const handlePrintAxisGroup = (axis: string, axisBeneficiaries: Beneficiary[]) => {
    setBatchPrintData({ title: `ملفات محور: ${axis}`, list: axisBeneficiaries });
  };

  const handlePrintAll = (list: Beneficiary[]) => {
    setListPrintRange({ start: '', end: '' });
    setListPrintConfig({ title: "قائمة المستفيدين حسب التحديدات", data: list });
  };
  
  const applyListPrintRange = () => {
    if (!listPrintConfig) return;
    const filteredByDate = listPrintConfig.data.filter(b => {
      if (!listPrintRange.start && !listPrintRange.end) return true;
      const targetDate = b.applicationDate ? new Date(b.applicationDate) : new Date(b.createdAt || '');
      if (Number.isNaN(targetDate.getTime())) return false;
      const start = listPrintRange.start ? new Date(listPrintRange.start) : new Date(0);
      const end = listPrintRange.end ? new Date(listPrintRange.end) : new Date();
      end.setHours(23, 59, 59, 999);
      return targetDate >= start && targetDate <= end;
    });

    if (filteredByDate.length === 0) {
      toast.error('لا توجد بيانات مطابقة للفترة المحددة');
      return;
    }

    const rangeTitle = listPrintRange.start || listPrintRange.end
      ? `${listPrintConfig.title} - الفترة ${listPrintRange.start || 'البداية'} إلى ${listPrintRange.end || 'اليوم'}`
      : listPrintConfig.title;

    setListPrintConfig(null);
    setPrintingTable({ title: rangeTitle, data: filteredByDate });
  };

  const handleExportCSV = async () => {
    const all = await ensureFullFetch();
    const exportRows = all.filter(matchesCurrentFilters).sort((a, b) => a.fullName.localeCompare(b.fullName, 'ar'));
    const csvRows = [
      ['كود المستفيد', 'الاسم الكامل', 'الرقم القومي', 'تاريخ الميلاد', 'السن', 'النوع', 'الحالة الاجتماعية', 'المهنة', 'رقم الهاتف', 'المحافظة', 'المدينة', 'الحي', 'موقع المستفيد في الأسرة', 'عدد أفراد الأسرة'].join(','),
      ...exportRows.map(b => [
        b.beneficiaryCode,
        `"${b.fullName}"`,
        b.nationalId,
        b.birthDate ? formatDate(b.birthDate) : '',
        b.age,
        b.gender,
        b.maritalStatus,
        `"${b.profession || ''}"`,
        b.phone,
        b.province,
        b.city,
        b.neighborhood,
        `"${b.familyPosition || ''}"`,
        b.familyMembers
      ].join(','))
    ];

    const csvContent = "\uFEFF" + csvRows.join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `مستفيدين_${new Date().toISOString().split('T')[0]}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const activeBeneficiary = useMemo(() => {
    if (!selectedBeneficiary) return null;
    return beneficiaries.find(b => b.id === selectedBeneficiary.id) || selectedBeneficiary;
  }, [selectedBeneficiary, beneficiaries]);

  const listStyles = {
    emerald: {
      accent: "emerald",
      accentColor: "text-emerald-600",
      accentBg: "bg-emerald-600",
      accentBgSoft: "bg-emerald-50",
      card: "bg-white border-slate-200 shadow-sm hover:border-emerald-200",
      button: "bg-emerald-600 text-white hover:bg-emerald-700 shadow-emerald-100",
      secondaryButton: "bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
    },
    professional: {
      accent: "blue",
      accentColor: "text-blue-500",
      accentBg: "bg-blue-600",
      accentBgSoft: "bg-blue-50",
      card: "bg-white border-slate-200 shadow-sm hover:border-blue-300",
      button: "bg-blue-600 text-white hover:bg-blue-700 shadow-blue-100",
      secondaryButton: "bg-slate-100 text-slate-700 hover:bg-slate-200"
    },
    warm: {
      accent: "amber",
      accentColor: "text-amber-600",
      accentBg: "bg-amber-600",
      accentBgSoft: "bg-amber-50",
      card: "bg-white border-[#eeeae0] shadow-md shadow-amber-900/5 hover:border-amber-300",
      button: "bg-amber-600 text-white hover:bg-amber-700 shadow-amber-100",
      secondaryButton: "bg-amber-50 text-amber-700 hover:bg-amber-100 border-amber-100"
    }
  };

  const currentStyle = listStyles[theme as keyof typeof listStyles] || listStyles.emerald;

  return (
    <div className="space-y-6">
      <div className="bg-white p-4 sm:p-6 rounded-3xl shadow-sm border border-slate-200 space-y-4">
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-3 items-stretch">
          <div className="xl:col-span-5 flex gap-2 min-w-0">
            <div className="relative flex-1 min-w-0">
              <Search className="absolute right-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400 pointer-events-none" />
              <input 
                type="text" 
                placeholder="بحث بالاسم أو الرقم القومي..." 
                className="w-full pr-12 pl-4 py-3.5 min-h-[44px] bg-slate-50 border border-slate-200 rounded-2xl focus:ring-2 focus:ring-emerald-500 transition-all font-bold text-sm"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <button 
              onClick={() => setShowScanner(true)}
              className="min-h-[44px] min-w-[44px] px-4 py-3.5 bg-emerald-600 text-white rounded-2xl hover:bg-emerald-700 transition-all shadow-sm flex items-center justify-center group shrink-0"
              title="مسح رمز QR"
            >
              <QrCode className="w-5 h-5 group-hover:scale-110 transition-transform" />
            </button>
          </div>
          <div className="xl:col-span-3 min-w-0">
            <div className="relative w-full">
              <MapPin className="absolute right-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
              <select
                className="w-full pr-10 pl-4 py-3.5 min-h-[44px] bg-slate-50 border border-slate-200 rounded-2xl focus:ring-2 focus:ring-emerald-500 transition-all appearance-none text-xs font-black text-slate-700 cursor-pointer"
                value={selectedArea}
                title={!fullFetchResults ? 'القائمة تعرض المناطق من السجلات المحمّلة حالياً فقط' : undefined}
                onChange={(e) => {
                  setSelectedArea(e.target.value);
                  if (e.target.value !== 'الكل') ensureFullFetch();
                }}
              >
                {areas.map(area => (
                  <option key={area} value={area}>{area === 'الكل' ? 'جميع المناطق' : area}</option>
                ))}
              </select>
            </div>
          </div>
          <div className="xl:col-span-4 min-w-0">
            <div className="bg-slate-100 p-1.5 rounded-[20px] flex flex-wrap gap-1.5">
              <button
                onClick={() => setViewMode('browse')}
                className={cn(
                  "flex-1 min-w-[90px] px-3 py-2.5 rounded-xl text-[10px] font-black transition-all flex items-center justify-center gap-1.5",
                  viewMode === 'browse' ? "bg-white shadow-sm" : "text-slate-500 hover:text-slate-700",
                  viewMode === 'browse' && currentStyle.accentColor
                )}
                title="تصفح سريع بالصفحات — لا يحمّل كل السجلات دفعة واحدة"
              >
                <List className="w-3.5 h-3.5 shrink-0" />
                <span>تصفح</span>
              </button>
              <button
                onClick={() => handleGroupedViewSelect('area')}
                className={cn(
                  "flex-1 min-w-[90px] px-3 py-2.5 rounded-xl text-[10px] font-black transition-all flex items-center justify-center gap-1.5",
                  viewMode === 'area' ? "bg-white shadow-sm" : "text-slate-500 hover:text-slate-700",
                  viewMode === 'area' && currentStyle.accentColor
                )}
              >
                <Layers className="w-3.5 h-3.5 shrink-0" />
                <span>حسب المنطقة</span>
              </button>
              <button
                onClick={() => handleGroupedViewSelect('axis')}
                className={cn(
                  "flex-1 min-w-[90px] px-3 py-2.5 rounded-xl text-[10px] font-black transition-all flex items-center justify-center gap-1.5",
                  viewMode === 'axis' ? "bg-white shadow-sm" : "text-slate-500 hover:text-slate-700",
                  viewMode === 'axis' && currentStyle.accentColor
                )}
              >
                <Target className="w-3.5 h-3.5 shrink-0" />
                <span>حسب المحور</span>
              </button>
              <button
                onClick={() => handleGroupedViewSelect('referred')}
                className={cn(
                  "flex-1 min-w-[90px] px-3 py-2.5 rounded-xl text-[10px] font-black transition-all flex items-center justify-center gap-1.5",
                  viewMode === 'referred' ? "bg-white shadow-sm" : "text-slate-500 hover:text-slate-700",
                  viewMode === 'referred' && currentStyle.accentColor
                )}
              >
                <Users2 className="w-3.5 h-3.5 shrink-0" />
                <span>مقدم الحالة</span>
              </button>
            </div>
          </div>
        </div>
        {fullFetchLoading && (
          <p className="text-[11px] font-bold text-slate-400 flex items-center gap-1.5">
            <Loader2 className="w-3.5 h-3.5 animate-spin" /> جاري تحميل كل السجلات لعرض التجميع الكامل...
          </p>
        )}
        
        <div className="flex flex-wrap gap-2 justify-end pt-1 border-t border-slate-200">
          <button
            onClick={async () => { await ensureFullFetch(); setShowBatchPrint(true); }}
            disabled={fullFetchLoading}
            className={cn("flex-1 sm:flex-none min-h-[44px] flex items-center justify-center gap-2 px-5 py-3.5 rounded-2xl font-bold transition-all border text-xs whitespace-nowrap disabled:opacity-50", currentStyle.secondaryButton)}
          >
            <Printer className={cn("w-4 h-4", currentStyle.accentColor)} />
            <span>طباعة ملفات (فترة)</span>
          </button>

          <button
            onClick={async () => {
              const all = await ensureFullFetch();
              handlePrintAll(all.filter(matchesCurrentFilters).sort((a, b) => a.fullName.localeCompare(b.fullName, 'ar')));
            }}
            disabled={fullFetchLoading}
            className="flex-1 sm:flex-none min-h-[44px] flex items-center justify-center gap-2 bg-white text-slate-600 px-5 py-3.5 rounded-2xl font-bold hover:bg-slate-50 transition-all border border-slate-200 shadow-sm text-xs whitespace-nowrap disabled:opacity-50"
          >
            <Printer className="w-4 h-4 text-slate-400" />
            <span>طباعة القائمة</span>
          </button>

          {canAdd && (
            <button
              onClick={async () => { await ensureFullFetch(); setShowAddModal(true); }}
              disabled={fullFetchLoading}
              className={cn("flex-1 xl:flex-none min-h-[44px] flex items-center justify-center gap-2 px-6 py-3.5 rounded-2xl font-black transition-all shadow-lg whitespace-nowrap disabled:opacity-50", currentStyle.button)}
            >
              <PlusCircle className="w-5 h-5" />
              <span>إضافة مستفيد</span>
            </button>
          )}
        </div>
      </div>

      <div className="space-y-10">
        {pageError && viewMode === 'browse' && (
          <div className="text-center py-10 bg-red-50 rounded-3xl border border-red-100 text-red-600 font-bold text-sm">{pageError}</div>
        )}
        {(viewMode === 'browse' ?
          ([['', filtered]] as [string, Beneficiary[]][]) :
          viewMode === 'area' ?
          (Object.entries(groupedByArea) as [string, Beneficiary[]][]).sort() :
          viewMode === 'referred' ?
          (Object.entries(groupedByReferred) as [string, Beneficiary[]][]).sort((a, b) => {
            if (a[0] === 'غير محدد') return 1;
            if (b[0] === 'غير محدد') return -1;
            return a[0].localeCompare(b[0], 'ar');
          }) :
          (Object.entries(groupedByAxis) as [string, Beneficiary[]][]).sort((a, b) => {
            if (a[0] === 'بدون محور محدد') return 1;
            if (b[0] === 'بدون محور محدد') return -1;
            return a[0].localeCompare(b[0], 'ar');
          })
        ).map(([groupName, groupBeneficiaries]) => {
           return (
          <div key={groupName || '__browse__'} className="space-y-4">
            {viewMode !== 'browse' && (
              <div className="flex items-center gap-4">
                <div className="h-px flex-1 bg-slate-200"></div>
                <div className="flex items-center gap-2">
                  <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2 bg-slate-100 px-4 py-2 rounded-full border border-slate-200">
                    {viewMode === 'area' ? (
                      <MapPin className={cn("w-5 h-5", currentStyle.accentColor)} />
                    ) : viewMode === 'referred' ? (
                      <Users2 className={cn("w-5 h-5", theme === 'warm' ? "text-amber-600" : "text-emerald-600")} />
                    ) : (
                      <Target className={cn("w-5 h-5", theme === 'warm' ? "text-amber-600" : "text-teal-600")} />
                    )}
                    {viewMode === 'area' ? (
                      `منطقة: ${groupName}`
                    ) : viewMode === 'referred' ? (
                      `مقدم الحالة: ${groupName}`
                    ) : (
                      `محور الاستحقاق: ${groupName}`
                    )}
                    <span className="text-sm font-normal text-slate-500 mr-2">({groupBeneficiaries.length} مستفيد)</span>
                  </h3>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      onClick={() => {
                        if (viewMode === 'area') {
                          handlePrintArea(groupName, groupBeneficiaries);
                        } else if (viewMode === 'referred') {
                          handlePrintReferredGroup(groupName, groupBeneficiaries);
                        } else {
                          handlePrintAxisGroup(groupName, groupBeneficiaries);
                        }
                      }}
                      className="min-h-[44px] inline-flex items-center gap-2 px-3 py-2 bg-white border border-slate-200 rounded-2xl text-slate-400 hover:text-emerald-600 hover:border-emerald-200 transition-all shadow-sm"
                      title="طباعة الملفات المجمعة لهذا القسم"
                    >
                      <Printer className="w-5 h-5 shrink-0" />
                      <span className="text-[10px] font-bold px-2 py-0.5 bg-emerald-50 text-emerald-700 rounded-lg whitespace-nowrap">ملفات كاملة</span>
                    </button>
                    <button
                      onClick={() => {
                        const printTitle = viewMode === 'referred'
                          ? `كشف مستفيدي مقدم الحالة: ${groupName}`
                          : viewMode === 'area'
                          ? `كشف مستفيدي منطقة: ${groupName}`
                          : `كشف مستفيدي محور: ${groupName}`;
                        setPrintingTable({ title: printTitle, data: groupBeneficiaries });
                      }}
                      className="min-h-[44px] inline-flex items-center gap-2 px-3 py-2 bg-white border border-slate-200 rounded-2xl text-slate-400 hover:text-blue-600 hover:border-blue-200 transition-all shadow-sm"
                      title="طباعة كشف مخصص (جدول بأسماء الحالات والبيانات المختارة)"
                    >
                      <LayoutList className="w-5 h-5 shrink-0" />
                      <span className="text-[10px] font-bold px-2 py-0.5 bg-blue-50 text-blue-700 rounded-lg whitespace-nowrap">جدول الكشف</span>
                    </button>
                  </div>
                </div>
                <div className="h-px flex-1 bg-slate-200"></div>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 no-print">
              {groupBeneficiaries.map(b => (
                <div 
                  key={b.id}
                  onClick={() => setSelectedBeneficiary(b)}
                  className={cn(
                    "p-4 rounded-3xl border transition-all cursor-pointer group relative overflow-hidden",
                    (viewMode === 'axis' && axesCountByBen[b.id] > 1) 
                      ? "bg-sky-50 border-sky-300 shadow-md ring-1 ring-sky-200" 
                      : currentStyle.card
                  )}
                >
                  {(viewMode === 'axis' && axesCountByBen[b.id] > 1) && (
                    <div className="absolute top-2 left-2 px-2 py-0.5 bg-sky-600 text-white text-[8px] font-black rounded-lg shadow-sm z-20 flex items-center gap-1">
                      <Target className="w-2.5 h-2.5" />
                      محاور متعددة
                    </div>
                  )}
                  <div className="absolute top-0 right-0 w-24 h-24 bg-emerald-600/5 blur-3xl rounded-full" />
                  <div className="flex items-start gap-4 relative z-10 text-right">
                    <div className="w-14 h-14 bg-slate-100 rounded-2xl flex items-center justify-center text-slate-600 font-black text-xl group-hover:bg-emerald-600 group-hover:text-white transition-all shadow-inner">
                      {b.fullName[0]}
                    </div>
                    <div className="flex-1 min-w-0">
                      <h4 className="font-black text-slate-900 group-hover:text-emerald-700 transition-colors truncate mb-1">
                        {b.fullName}
                      </h4>
                      <p className="text-[10px] font-bold text-slate-400 bg-slate-50 px-2 py-0.5 rounded-lg w-fit mb-2">
                        كود: {b.beneficiaryCode}
                      </p>
                      <div className="grid grid-cols-2 gap-2 text-[10px] font-bold text-slate-500">
                        <div className="flex items-center gap-1">
                          <MapPin className="w-3 h-3" />
                          <span className="truncate">{b.neighborhood || b.city}</span>
                        </div>
                        <p className="truncate tabular-nums" dir="ltr">{b.nationalId}</p>
                      </div>
                    </div>
                  </div>
                  
                  <div className="mt-4 pt-4 border-t border-slate-200 flex items-center justify-between relative z-10 gap-2">
                    {(() => {
                      const latestReq = requests
                        .filter(r => r.beneficiaryId === b.id)
                        .sort((reqA, reqB) => new Date(reqB.createdAt).getTime() - new Date(reqA.createdAt).getTime())[0];
                      
                      return (
                        <div className="flex items-center gap-2">
                          <div className={cn(
                            "w-2 h-2 rounded-full",
                            latestReq?.status === AidStatus.Approved ? "bg-emerald-500 animate-pulse" : "bg-slate-300"
                          )} />
                          <span className="text-[9px] font-black text-slate-400 tracking-tighter uppercase">
                            {latestReq?.status || 'لا يوجد طلبات'}
                          </span>
                        </div>
                      );
                    })()}
                    <div className="table-action-group flex flex-wrap items-center gap-2 shrink-0" onClick={e => e.stopPropagation()}>
                      <button 
                        onClick={() => setSelectedBeneficiary(b)}
                        className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center bg-slate-50 text-slate-400 rounded-xl hover:bg-slate-900 hover:text-white transition-all border border-slate-200"
                        title="عرض الملف"
                      >
                        <Printer className="w-4 h-4" />
                      </button>
                      {canDelete && (
                        <button 
                          onClick={() => setConfirmDelete({ id: b.id, name: b.fullName })}
                          className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center bg-slate-50 text-slate-400 rounded-xl hover:bg-red-100 hover:text-red-600 transition-all border border-slate-200"
                          title="حذف"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {viewMode === 'browse' && !search.trim() && !fullFetchResults && (
              <div className="flex flex-col items-center gap-3 pt-2">
                {pageHasMore ? (
                  <button
                    type="button"
                    onClick={loadMoreBeneficiaries}
                    disabled={pageLoadingMore}
                    className="min-h-[44px] inline-flex items-center gap-2 px-6 py-3 bg-white border border-slate-200 rounded-2xl text-slate-600 font-bold hover:bg-slate-50 transition-all shadow-sm disabled:opacity-50"
                  >
                    {pageLoadingMore ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <List className="w-4 h-4 text-slate-400" />
                    )}
                    <span>{pageLoadingMore ? 'جاري التحميل...' : 'تحميل المزيد'}</span>
                  </button>
                ) : (
                  !pageLoading && filtered.length > 0 && (
                    <p className="text-[11px] font-bold text-slate-400">تم عرض كل السجلات المحمّلة ({filtered.length})</p>
                  )
                )}
              </div>
            )}
          </div>
        )})}

        {pageLoading && viewMode === 'browse' && filtered.length === 0 && (
          <div className="text-center py-20 bg-white rounded-[2rem] border border-dashed border-slate-300">
            <Loader2 className="w-8 h-8 text-slate-300 animate-spin mx-auto mb-4" />
            <p className="text-slate-500 font-bold text-sm">جاري تحميل المستفيدين...</p>
          </div>
        )}

        {!(pageLoading && viewMode === 'browse') && Object.keys(groupedByArea).length === 0 && (
          <div className="text-center py-20 bg-white rounded-[2rem] border border-dashed border-slate-300">
            <div className="w-20 h-20 bg-slate-50 rounded-full flex items-center justify-center mx-auto mb-4">
              <Search className="w-10 h-10 text-slate-300" />
            </div>
            <h3 className="text-xl font-bold text-slate-900 mb-2">لا يوجد نتائج</h3>
            <p className="text-slate-500">جرب البحث بكلمات أخرى أو تغيير المنطقة المختارة</p>
          </div>
        )}
      </div>

      {showAddModal && <AddBeneficiaryModal theme={theme} onClose={() => setShowAddModal(false)} user={user} beneficiaries={beneficiaries} isSecret={isSecretMode} activeOrgId={requireOrganizationId(activeOrgId)} />}
      {activeBeneficiary && (
        <BeneficiaryDetailsModal 
          theme={theme} 
          beneficiary={activeBeneficiary} 
          onClose={() => setSelectedBeneficiary(null)} 
          onAddRequest={() => setShowAddRequestModal(true)}
          user={user} 
          beneficiaries={beneficiaries} 
          requests={requests} 
          adhaBeneficiaries={adhaBeneficiaries}
          ramadanBeneficiaries={ramadanBeneficiaries}
          winterBeneficiaries={winterBeneficiaries}
          educationBeneficiaries={educationBeneficiaries}
          RequestDetailsComponent={RequestDetailsModal}
          EditRequestComponent={EditRequestModal}
        syncRequestToBudget={syncRequestToBudget}
        />
      )}
      
      {showAddRequestModal && activeBeneficiary && (
        <AddRequestModal 
          theme={theme}
          user={user}
          beneficiaries={beneficiaries}
          initialBeneficiaryId={activeBeneficiary.id}
          onClose={() => setShowAddRequestModal(false)}
        />
      )}
      
      <ConfirmModal 
        isOpen={!!confirmDelete} 
        onClose={() => setConfirmDelete(null)} 
        onConfirm={() => confirmDelete && handleDeleteBeneficiary(confirmDelete.id, confirmDelete.name)}
        title="تأكيد حذف المستفيد"
        message={`هل أنت متأكد من حذف المستفيد "${confirmDelete?.name}"؟ سيتم حذف جميع بياناته نهائياً.`}
      />
      {selectedRequest && (
        <RequestDetailsModal 
          request={selectedRequest} 
          beneficiary={beneficiaries.find(b => b.id === selectedRequest.beneficiaryId)}
          onClose={() => setSelectedRequest(null)}
          onEdit={() => {
            setEditingRequest(selectedRequest);
            setSelectedRequest(null);
          }}
          user={user}
        syncRequestToBudget={syncRequestToBudget}
        />
      )}

      {editingRequest && (
        <EditRequestModal 
          request={editingRequest}
          onClose={() => setEditingRequest(null)}
          user={user}
          beneficiaries={beneficiaries}
        syncRequestToBudget={syncRequestToBudget}
        />
      )}

      {batchPrintData && (
        <BatchPrintModal 
          onClose={() => setBatchPrintData(null)} 
          beneficiaries={batchPrintData.list} 
          requests={requests}
          user={user}
          title={batchPrintData.title}
        />
      )}

      {showBatchPrint && (
        <BatchPrintModal 
          onClose={() => setShowBatchPrint(false)} 
          beneficiaries={beneficiaries} 
          requests={requests}
          user={user}
        />
      )}

      {listPrintConfig && (
        <div className="fixed inset-0 z-[90] flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm" dir="rtl">
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl">
            <h3 className="text-lg font-black text-slate-900">اختيار فترة طباعة القائمة</h3>
            <p className="mt-2 text-xs font-bold leading-6 text-slate-500">
              سيتم تطبيق الفترة على البيانات المحددة حالياً بحسب البحث والمنطقة والمحور ومقدم الحالة.
            </p>
            <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="text-xs font-black text-slate-500">من</span>
                <input
                  type="date"
                  value={listPrintRange.start}
                  onChange={e => setListPrintRange(prev => ({ ...prev, start: e.target.value }))}
                  className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-bold focus:ring-2 focus:ring-emerald-500"
                />
              </label>
              <label className="space-y-1">
                <span className="text-xs font-black text-slate-500">إلى</span>
                <input
                  type="date"
                  value={listPrintRange.end}
                  onChange={e => setListPrintRange(prev => ({ ...prev, end: e.target.value }))}
                  className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-bold focus:ring-2 focus:ring-emerald-500"
                />
              </label>
            </div>
            <div className="mt-6 flex gap-3">
              <button
                type="button"
                onClick={() => setListPrintConfig(null)}
                className="flex-1 rounded-2xl bg-slate-100 px-5 py-3 text-sm font-black text-slate-600 hover:bg-slate-200"
              >
                إلغاء
              </button>
              <button
                type="button"
                onClick={applyListPrintRange}
                className="flex-[2] rounded-2xl bg-emerald-600 px-5 py-3 text-sm font-black text-white hover:bg-emerald-700"
              >
                مراجعة بيانات الطباعة
              </button>
            </div>
          </div>
        </div>
      )}

      {showScanner && (
        <QRScannerModal 
          onScan={(code) => {
            setSearch(code);
            setShowScanner(false);
          }} 
          onClose={() => setShowScanner(false)} 
        />
      )}

      {printingTable && (
        <PrintOptionsModal 
          theme={theme}
          title={printingTable.title}
          data={printingTable.data}
          availableFields={[
            { id: 'index', label: '#', selected: true, getValue: (_b, i) => String((i ?? 0) + 1) },
            { id: 'beneficiaryCode', label: 'كود المستفيد', selected: true, getValue: (b) => b.beneficiaryCode || '---' },
            { id: 'fullName', label: 'الاسم الكامل', selected: true, getValue: (b) => b.fullName },
            { id: 'nationalId', label: 'الرقم القومي', selected: true, getValue: (b) => b.nationalId },
            { id: 'phone', label: 'الهاتف', selected: true, getValue: (b) => b.phone },
            { id: 'address', label: 'العنوان بالتفصيل', selected: true, getValue: (b) => `${b.address || ''} ${b.neighborhood || ''} ${b.city || ''}` },
            { id: 'referredBy', label: 'مقدم الحالة (الوسيط)', selected: true, getValue: (b) => b.referredBy || 'غير محدد' },
            { 
              id: 'axisType', 
              label: 'نوع المحور المستفيد منه', 
              selected: true, 
              getValue: (b) => {
                const benRequests = requests.filter(r => r.beneficiaryId === b.id);
                const uniqueAxesSet = new Set<string>();
                
                benRequests.forEach(req => {
                  if (req.aidItems && req.aidItems.length > 0) {
                    req.aidItems.forEach(item => {
                      if (item.type) {
                        uniqueAxesSet.add(item.type.trim());
                      }
                    });
                  } else if (req.aidCategory) {
                    const rawAxis = req.aidCategory.trim();
                    if (rawAxis.includes(' - ')) {
                      rawAxis.split(' - ').forEach(part => uniqueAxesSet.add(part.trim()));
                    } else {
                      uniqueAxesSet.add(rawAxis);
                    }
                  }
                });

                if (uniqueAxesSet.has('بدون محور محدد') && uniqueAxesSet.size > 1) {
                  uniqueAxesSet.delete('بدون محور محدد');
                }

                return uniqueAxesSet.size > 0 ? Array.from(uniqueAxesSet).join('، ') : 'بدون محور محدد';
              } 
            },
            { id: 'familyMembers', label: 'عدد أفراد الأسرة', selected: false, getValue: (b) => b.familyMembers || '0' },
            { id: 'signature', label: 'توقيع المستلم', selected: true, getValue: () => '................................' }
          ]}
          onClose={() => setPrintingTable(null)} 
        />
      )}
    </div>
  );
}
