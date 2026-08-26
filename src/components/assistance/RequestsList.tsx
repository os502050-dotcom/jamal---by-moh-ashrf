import React, { useState, useMemo } from 'react';
import { 
  Search, MapPin, Printer, PlusCircle, LayoutList, Trash2, 
  ChevronUp, ChevronDown, ArrowUpDown, Layers, FileText, 
  Check, Paperclip, ClipboardCheck as ListChecks, ShieldAlert as CheckSquare, CheckCircle as Minus
} from 'lucide-react';
import { 
  Beneficiary, AidRequest, User, AidStatus, PERMISSIONS 
} from '../../types';
import { 
  cn, formatDate, getAidStatusLabel, getRequestTotal 
} from '../../lib/utils';
import { formatEgpFromPiasters } from '../../lib/finance/money';
import { FINANCE_DIRECT_APPROVAL_LIMIT_PIASTERS } from '../../services/workflow/WorkflowEngine';
import { db, deleteDoc, doc, logActivity, handleFirestoreError, OperationType } from '../../firebase';
import { collection, getDocs, query, where } from 'firebase/firestore';
import { toast } from 'sonner';
import { useOrganization } from '../dashboard/OrganizationContext';
import { activeOrgNameModule } from '../../lib/tenant/activeOrgName';
import { hasPermission } from '../../lib/rbac/uiPermissions';
import { requireOrganizationId } from '../../lib/security/organizationScope';
import { escapeHtml } from '../../lib/security/escapeHtml';
import { ConfirmModal } from '../shared/ConfirmModal';
import { PrintOptionsModal } from '../modals/PrintOptionsModal';
import { StatusBadge } from '../shared/StatusBadge';
import { deleteAssociatedBudgetEntry, syncRequestToBudget } from '../../modules/budgets/budgetHelpers';
import { AddRequestModal, EditRequestModal, RequestDetailsModal } from './RequestModals';
import { canCreateAidRequest, canDeleteAidRequest } from '../../lib/governance/roleMatrix';
import { isOpenPipelineRequest } from '../../lib/dashboard/kpiMetrics';

export default function RequestsList({ 
  theme = 'emerald', 
  requests, 
  beneficiaries, 
  user, 
  initialFilter 
}: { 
  theme?: string, 
  requests: AidRequest[], 
  beneficiaries: Beneficiary[], 
  user: User, 
  initialFilter?: AidStatus | 'All' | 'NonApproved' | 'OpenPipeline' 
}) {
  const { activeOrgId } = useOrganization();
  const [showAddModal, setShowAddModal] = useState(false);
  const [selectedRequest, setSelectedRequest] = useState<AidRequest | null>(null);
  const [editingRequest, setEditingRequest] = useState<AidRequest | null>(null);
  const [sortConfig, setSortConfig] = useState<{ key: string, direction: 'asc' | 'desc' } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<{ id: string, name: string } | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<AidStatus | 'All' | 'NonApproved' | 'OpenPipeline'>(initialFilter || 'All');
  const [areaFilter, setAreaFilter] = useState<string>('All');
  const [excludedIds, setExcludedIds] = useState<Set<string>>(new Set());
  const [viewMode, setViewMode] = useState<'Table' | 'ByAxis' | 'Workflow'>('Table');
  const [printingAxis, setPrintingAxis] = useState<{ axis: string, items: any[] } | null>(null);
  const [printingTable, setPrintingTable] = useState<any[] | null>(null);

  const areas = useMemo(() => {
    const uniqueAreas = new Set<string>();
    beneficiaries.forEach(b => {
      const area = b.neighborhood || b.city;
      if (area) uniqueAreas.add(area);
    });
    return ['All', ...Array.from(uniqueAreas).sort()];
  }, [beneficiaries]);

  const handleDeleteRequest = async (id: string, beneficiaryName: string) => {
    if (!canDeleteAidRequest(user)) {
      toast.error('ليس لديك صلاحية حذف طلبات المساعدة');
      return;
    }

    try {
      const organizationId = requireOrganizationId(activeOrgId);
      const linkedDocsSnapshot = await getDocs(query(collection(db, 'organizations', organizationId, 'documents'), where('linkedRequestId', '==', id)));
      if (!linkedDocsSnapshot.empty) {
        toast.error('لا يمكن حذف الطلب لوجود وثائق مرتبطة به. افصل الوثائق أو احذفها أولاً.');
        return;
      }
      await deleteDoc(doc(db, 'organizations', organizationId, 'aidRequests', id));
      await deleteAssociatedBudgetEntry(id, organizationId);
      await logActivity(user.uid, 'حذف طلب مساعدة', `تم حذف طلب المساعدة ID: ${id} للمستفيد: ${beneficiaryName}`);
      toast.success('تم حذف طلب المساعدة بنجاح');
      setConfirmDelete(null);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, 'aidRequests');
      toast.error('فشل حذف طلب المساعدة. تأكد من الصلاحيات.');
    }
  };

  const handleSort = (key: string) => {
    let direction: 'asc' | 'desc' = 'asc';
    if (sortConfig && sortConfig.key === key && sortConfig.direction === 'asc') {
      direction = 'desc';
    }
    setSortConfig({ key, direction });
  };

  const filteredRequests = useMemo(() => {
    return requests.filter(req => {
      const ben = beneficiaries.find(b => b.id === req.beneficiaryId);
      const matchesSearch = (ben?.fullName || '').includes(search) || (req.aidCategory || '').includes(search);
      
      let matchesStatus = false;
      if (statusFilter === 'All') {
        matchesStatus = true;
      } else if (statusFilter === 'NonApproved') {
        matchesStatus = ![AidStatus.Approved, AidStatus.Paid, AidStatus.Rejected, AidStatus.Closed].includes(req.status);
      } else if (statusFilter === 'OpenPipeline') {
        matchesStatus = isOpenPipelineRequest(req);
      } else {
        matchesStatus = req.status === statusFilter;
      }

      const benArea = ben?.neighborhood || ben?.city || '';
      const matchesArea = areaFilter === 'All' || benArea === areaFilter;
      
      return matchesSearch && matchesStatus && matchesArea;
    });
  }, [requests, beneficiaries, search, statusFilter, areaFilter]);

  const sortedRequests = useMemo(() => {
    let sortableItems = [...filteredRequests];
    if (sortConfig !== null) {
      sortableItems.sort((a, b) => {
        let aValue: any;
        let bValue: any;

        if (sortConfig.key === 'beneficiaryName') {
          aValue = beneficiaries.find(ben => ben.id === a.beneficiaryId)?.fullName || '';
          bValue = beneficiaries.find(ben => ben.id === b.beneficiaryId)?.fullName || '';
        } else if (sortConfig.key === 'aidCategory') {
          aValue = a.aidCategory;
          bValue = b.aidCategory;
        } else if (sortConfig.key === 'status') {
          aValue = a.status;
          bValue = b.status;
        } else if (sortConfig.key === 'createdAt') {
          aValue = new Date(a.createdAt).getTime();
          bValue = new Date(b.createdAt).getTime();
        }

        if (aValue < bValue) {
          return sortConfig.direction === 'asc' ? -1 : 1;
        }
        if (aValue > bValue) {
          return sortConfig.direction === 'asc' ? 1 : -1;
        }
        return 0;
      });
    } else {
      // Default sort by beneficiary name alphabetically
      sortableItems.sort((a, b) => {
        const aName = beneficiaries.find(ben => ben.id === a.beneficiaryId)?.fullName || '';
        const bName = beneficiaries.find(ben => ben.id === b.beneficiaryId)?.fullName || '';
        return aName.localeCompare(bName, 'ar');
      });
    }
    return sortableItems;
  }, [filteredRequests, sortConfig, beneficiaries]);

  const printableRequests = useMemo(() => {
    return sortedRequests.filter(r => !excludedIds.has(r.id));
  }, [sortedRequests, excludedIds]);

  const toggleExclusion = (id: string) => {
    setExcludedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleAll = () => {
    if (excludedIds.size === 0 && filteredRequests.length > 0) {
      // Exclude all if none are excluded
      setExcludedIds(new Set(filteredRequests.map(r => r.id)));
    } else {
      // Clear exclusions
      setExcludedIds(new Set());
    }
  };

  const requestsByAxis = useMemo(() => {
    const groups: { [key: string]: { axis: string, items: any[] } } = {};
    
    filteredRequests.forEach(req => {
      const ben = beneficiaries.find(b => b.id === req.beneficiaryId);
      if (!ben) return;

      // Use aidCategory as a proxy if programAxis isn't explicitly set in aidItems
      // aidItems is absent on requests created before it existed, and a missing
      // field here used to throw and take the whole screen down.
      const axes = (req.aidItems ?? []).map(item => item.programAxis || req.aidCategory).filter(Boolean);
      const uniqueAxes = Array.from(new Set(axes));

      if (uniqueAxes.length === 0) {
        const axis = 'أخرى / عام';
        if (!groups[axis]) groups[axis] = { axis, items: [] };
        groups[axis].items.push({ req, ben });
      } else {
        uniqueAxes.forEach(axis => {
          if (!groups[axis]) groups[axis] = { axis, items: [] };
          groups[axis].items.push({ req, ben });
        });
      }
    });

    return Object.values(groups).sort((a, b) => a.axis.localeCompare(b.axis));
  }, [filteredRequests, beneficiaries]);

  const handlePrintBlankAcknowledgment = () => {
    const printWindow = window.open('', '_blank');
    if (!printWindow) return;

    const content = `
      <html dir="rtl">
        <head>
          <title>نموذج إقرار استلام</title>
          <style>
            @import url('https://fonts.googleapis.com/css2?family=Amiri&display=swap');
            @page { size: A4; margin: 10mm; }
            body { font-family: 'Amiri', serif; padding: 0; margin: 0; color: #1e293b; line-height: 1.6; }
            .border-frame { 
              border: 4px double #0F6A35; 
              padding: 30px; 
              margin: 5mm; 
              height: calc(297mm - 30mm); 
              box-sizing: border-box; 
              position: relative; 
              display: flex; 
              flex-direction: column;
            }
            .header { text-align: center; border-bottom: 2px solid #f1f5f9; padding-bottom: 10px; margin-bottom: 20px; }
            .title { font-size: 28px; font-weight: 900; color: #0F6A35; margin-bottom: 5px; }
            .content-text { font-size: 20px; text-align: justify; margin-top: 20px; flex-grow: 1; }
            .line { display: inline-block; border-bottom: 1px dotted #94a3b8; min-width: 200px; margin: 0 5px; height: 28px; vertical-align: bottom; }
            .footer { margin-top: 30px; display: grid; grid-template-columns: 1fr 1fr; gap: 40px; }
            .signature-area { border: 1px solid #e2e8f0; padding: 20px; text-align: center; border-radius: 12px; }
            .signature-label { font-size: 18px; font-weight: bold; margin-bottom: 40px; }
            .logo-placeholder { background: #f0fdf4; width: 60px; height: 60px; border-radius: 15px; display: flex; align-items: center; justify-content: center; margin: 0 auto 10px; color: #0F6A35; border: 2px solid #0F6A35; }
          </style>
        </head>
        <body>
          <div class="border-frame">
            <div class="header" style="display: flex; flex-direction: column; align-items: center; gap: 10px;">
              <img src="/branding/logo-icon.png" alt="Logo" style="width: 120px; height: 120px; object-fit: contain;" />
              <div style="font-size: 20px; font-weight: 900; margin-bottom: 5px;">"${escapeHtml(activeOrgNameModule)}"</div>
              <div class="title">إقرار باستلام مساعدة</div>
            </div>

            <div class="content-text">
              أقر أنا السيد/ <span class="line" style="width: 350px;"></span>
              <br/>
              والحامل للرقم القومي: <span class="line" style="width: 300px;"></span>
              <br/><br/>
              بأنني قد استلمت من <span style="font-weight: bold;">"${escapeHtml(activeOrgNameModule)}"</span> مساعدة عبارة عن: 
              <br/>
              <span class="line" style="width: 100%;"></span>
              <br/>
              وقدرها مبلغ وقدره: <span class="line" style="width: 250px;"></span> جنيهاً مصرياً.
              <br/><br/>
              وذلك كدعم من البرنامج، وهذا إقرار مني بالاستلام وتعهد باستخدامها فيما خصصت له.
              <br/><br/>
              <div style="text-align: left; margin-left: 50px;">
                تحريراً في: 202&nbsp; / &nbsp;&nbsp;&nbsp;&nbsp; / &nbsp;&nbsp;&nbsp;&nbsp;
              </div>
            </div>

            <div class="footer">
              <div class="signature-area">
                <div class="signature-label">توقيع المستلم / البصمة</div>
                <div style="height: 40px;"></div>
                <div style="font-size: 16px; color: #64748b;">الاسم: .......................................</div>
              </div>
              <div class="signature-area">
                <div class="signature-label">اعتماد البرنامج</div>
                <div style="height: 40px;"></div>
                <div style="font-size: 16px; color: #64748b;">الختم والتوقيع</div>
              </div>
            </div>

            <div style="text-align: center; font-size: 11px; color: #94a3b8; margin-top: 20px;">
              تم استخراج هذا النموذج آلياً من نظام إدارة البرنامج
            </div>
          </div>
          <script>window.print(); window.close();</script>
        </body>
      </html>
    `;

    printWindow.document.write(content);
    printWindow.document.close();
  };

  const SortIcon = ({ column }: { column: string }) => {
    if (!sortConfig || sortConfig.key !== column) return <ArrowUpDown className="w-4 h-4 opacity-30" />;
    return sortConfig.direction === 'asc' ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />;
  };

  const listStyles = {
    emerald: {
      accent: "emerald",
      accentColor: "text-emerald-600",
      accentBg: "bg-emerald-600",
      accentBgSoft: "bg-emerald-50",
      button: "bg-emerald-600 text-white hover:bg-emerald-700",
      tab: "bg-white text-emerald-600 shadow-sm",
      card: "bg-white border-slate-200"
    },
    professional: {
      accent: "blue",
      accentColor: "text-blue-500",
      accentBg: "bg-blue-600",
      accentBgSoft: "bg-blue-50",
      button: "bg-blue-600 text-white hover:bg-blue-700",
      tab: "bg-white text-blue-600 shadow-sm",
      card: "bg-white border-slate-200"
    },
    warm: {
      accent: "amber",
      accentColor: "text-amber-600",
      accentBg: "bg-amber-600",
      accentBgSoft: "bg-amber-50",
      button: "bg-amber-600 text-white hover:bg-amber-700",
      tab: "bg-white text-amber-900 shadow-sm border-[#eeeae0]",
      card: "bg-white border-[#eeeae0] shadow-amber-900/5 shadow-md rounded-[2rem]"
    }
  };

  const currentStyle = listStyles[theme as keyof typeof listStyles] || listStyles.emerald;

  return (
    <div className="space-y-6">
      <div className={cn(
        "rounded-3xl shadow-sm border p-4 sm:p-5 lg:p-6 space-y-4 min-w-0 overflow-hidden",
        theme === 'warm' ? "bg-white border-[#eeeae0]" : "bg-white border-slate-100"
      )}>
        {/* صف 1: تبويبات العرض */}
        <div className="overflow-x-auto -mx-1 px-1 pb-1">
          <div className="flex gap-2 p-1 bg-slate-100 rounded-2xl w-max min-w-full sm:min-w-0 sm:w-fit">
            <button
              onClick={() => setViewMode('Table')}
              className={cn(
                "shrink-0 px-3 sm:px-4 py-2 rounded-xl text-[11px] sm:text-xs font-black transition-all flex items-center gap-1.5 sm:gap-2",
                viewMode === 'Table' ? currentStyle.tab : "text-slate-500 hover:text-slate-700"
              )}
            >
              <LayoutList className="w-4 h-4 shrink-0" />
              <span>جدول الطلبات</span>
            </button>
            <button
              onClick={() => setViewMode('ByAxis')}
              className={cn(
                "shrink-0 px-3 sm:px-4 py-2 rounded-xl text-[11px] sm:text-xs font-black transition-all flex items-center gap-1.5 sm:gap-2",
                viewMode === 'ByAxis' ? currentStyle.tab : "text-slate-500 hover:text-slate-700"
              )}
            >
              <Layers className="w-4 h-4 shrink-0" />
              <span>قوائم المحاور</span>
            </button>
            <button
              onClick={() => setViewMode('Workflow')}
              className={cn(
                "shrink-0 px-3 sm:px-4 py-2 rounded-xl text-[11px] sm:text-xs font-black transition-all flex items-center gap-1.5 sm:gap-2",
                viewMode === 'Workflow' ? currentStyle.tab : "text-slate-500 hover:text-slate-700"
              )}
            >
              <ListChecks className="w-4 h-4 shrink-0" />
              <span className="whitespace-nowrap">أتمتة العمليات والمهام</span>
            </button>
          </div>
        </div>

        {/* صف 2: بحث + فلاتر */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 min-w-0">
          <div className="relative sm:col-span-2 xl:col-span-2 min-w-0">
            <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 sm:w-5 sm:h-5 text-slate-400 pointer-events-none" />
            <input
              type="text"
              placeholder="بحث باسم المستفيد أو المحور..."
              className={cn(
                "w-full min-w-0 pr-10 sm:pr-12 pl-3 sm:pl-4 py-3 sm:py-3.5 bg-slate-50 border-none rounded-2xl transition-all font-bold text-sm",
                theme === 'warm' ? "focus:ring-2 focus:ring-amber-500" : "focus:ring-2 focus:ring-emerald-500"
              )}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <div className="relative z-20 min-w-0">
            <ListChecks className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 sm:w-5 sm:h-5 text-slate-400 pointer-events-none" />
            <select
              className={cn(
                "w-full min-w-0 pr-10 sm:pr-12 pl-3 sm:pl-4 py-3 sm:py-3.5 bg-slate-50 border-none rounded-2xl transition-all appearance-auto font-bold text-sm truncate",
                theme === 'warm' ? "focus:ring-2 focus:ring-amber-500" : "focus:ring-2 focus:ring-emerald-500"
              )}
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as any)}
            >
              <option value="All">كل الحالات</option>
              <option value="OpenPipeline">معلقة (لم تُصرف ولم تُرفض)</option>
              <option value="NonApproved">طلبات قيد المراجعة</option>
              <option value={AidStatus.Pending}>جديد (انتظار)</option>
              <option value={AidStatus.Reserved}>محجوز (تحت الدراسة)</option>
              <option value={AidStatus.Inspection}>لجنة الفحص</option>
              <option value={AidStatus.Finance}>الإدارة المالية</option>
              <option value={AidStatus.Approved}>تم الاعتماد</option>
              <option value={AidStatus.Rejected}>مرفوض</option>
              {user.role !== 'DataEntry' && <option value={AidStatus.Paid}>تم الصرف</option>}
            </select>
          </div>
          <div className="relative z-20 min-w-0">
            <MapPin className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 sm:w-5 sm:h-5 text-slate-400 pointer-events-none" />
            <select
              className="w-full min-w-0 pr-10 sm:pr-12 pl-3 sm:pl-4 py-3 sm:py-3.5 bg-slate-50 border-none rounded-2xl focus:ring-2 focus:ring-emerald-500 transition-all appearance-auto font-bold text-sm"
              value={areaFilter}
              onChange={(e) => setAreaFilter(e.target.value)}
            >
              <option value="All">كل المناطق</option>
              {areas.filter(a => a !== 'All').map(area => (
                <option key={area} value={area}>{area}</option>
              ))}
            </select>
          </div>
        </div>

        {/* صف 3: أزرار الإجراءات */}
        <div className="flex flex-wrap gap-2 sm:gap-3 items-stretch sm:items-center min-w-0 pt-1 border-t border-slate-100">
          {excludedIds.size > 0 && (
            <button
              onClick={() => setExcludedIds(new Set())}
              className="flex items-center justify-center gap-2 bg-emerald-100 text-emerald-700 px-3 sm:px-4 py-2.5 rounded-2xl font-black text-xs hover:bg-emerald-200 transition-all border border-emerald-200 shrink-0"
            >
              <CheckSquare className="w-4 h-4 shrink-0" />
              <span>استعادة الكل ({excludedIds.size})</span>
            </button>
          )}
          <button
            onClick={() => setPrintingTable(printableRequests)}
            className="flex-1 sm:flex-none flex items-center justify-center gap-2 bg-slate-900 text-white px-4 sm:px-5 py-2.5 sm:py-3 rounded-2xl font-black text-sm sm:text-base hover:bg-slate-800 transition-all shadow-md min-w-0"
          >
            <Printer className="w-5 h-5 shrink-0" />
            <span className="truncate">طباعة القائمة ({printableRequests.length})</span>
          </button>
          <button
            onClick={handlePrintBlankAcknowledgment}
            className={cn(
              "flex-1 sm:flex-none flex items-center justify-center gap-2 bg-white px-4 sm:px-5 py-2.5 sm:py-3 rounded-2xl font-black text-sm sm:text-base transition-all shadow-md border min-w-0",
              theme === 'warm' ? "text-amber-700 border-amber-100 hover:bg-amber-50" : "text-emerald-600 border-emerald-100 hover:bg-emerald-50"
            )}
          >
            <FileText className="w-5 h-5 shrink-0" />
            <span>طباعة إقرار</span>
          </button>
          {canCreateAidRequest(user) && (
            <button
              onClick={() => setShowAddModal(true)}
              className={cn(
                "w-full sm:w-auto flex items-center justify-center gap-2 px-5 sm:px-6 py-2.5 sm:py-3 rounded-2xl font-black text-sm sm:text-base transition-all shadow-md min-w-0",
                currentStyle.button
              )}
            >
              <PlusCircle className="w-5 h-5 shrink-0" />
              <span>إنشاء طلب جديد</span>
            </button>
          )}
        </div>
      </div>

      {viewMode === 'Table' && (
        <div className={cn("rounded-3xl shadow-sm border overflow-hidden", currentStyle.card)}>
          <div className="overflow-x-auto overscroll-x-contain">
            <table className="w-full min-w-[880px] text-right border-collapse">
              <thead>
                <tr className="bg-slate-50 text-slate-500 text-sm font-bold border-b border-slate-200">
                  <th className="px-4 py-3 sm:py-4 text-center w-10 whitespace-nowrap">#</th>
                  <th className="px-4 sm:px-6 py-3 sm:py-4 text-center w-12 cursor-pointer group whitespace-nowrap" onClick={toggleAll} title={excludedIds.size === 0 ? "استبعاد الكل" : "تحديد الكل"}>
                    <div className={cn(
                      "w-5 h-5 rounded border-2 transition-all mx-auto flex items-center justify-center",
                      excludedIds.size === 0 ? currentStyle.accentBg + " border-transparent" : "border-slate-300 bg-white"
                    )}>
                      {excludedIds.size === 0 ? <Check className="w-3 h-3 text-white" /> : <Minus className="w-3 h-3 text-slate-400" />}
                    </div>
                  </th>
                  <th className="px-4 sm:px-6 py-3 sm:py-4 cursor-pointer hover:bg-slate-100 transition-colors whitespace-nowrap min-w-[10rem]" onClick={() => handleSort('beneficiaryName')}>
                    <div className="flex items-center gap-2">
                      <span>المستفيد</span>
                      <SortIcon column="beneficiaryName" />
                    </div>
                  </th>
                  <th className="px-4 sm:px-6 py-3 sm:py-4 cursor-pointer hover:bg-slate-100 transition-colors whitespace-nowrap min-w-[8rem]" onClick={() => handleSort('aidCategory')}>
                    <div className="flex items-center gap-2">
                      <span>المحور</span>
                      <SortIcon column="aidCategory" />
                    </div>
                  </th>
                  <th className="px-4 sm:px-6 py-3 sm:py-4 cursor-pointer hover:bg-slate-100 transition-colors whitespace-nowrap" onClick={() => handleSort('status')}>
                    <div className="flex items-center gap-2">
                      <div className="flex items-center gap-1.5">
                        <Paperclip className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span>الحالة</span>
                      </div>
                      <SortIcon column="status" />
                    </div>
                  </th>
                  <th className="px-4 sm:px-6 py-3 sm:py-4 cursor-pointer hover:bg-slate-100 transition-colors whitespace-nowrap" onClick={() => handleSort('createdAt')}>
                    <div className="flex items-center gap-2">
                      <span>التاريخ</span>
                      <SortIcon column="createdAt" />
                    </div>
                  </th>
                  <th className="px-4 sm:px-6 py-3 sm:py-4 whitespace-nowrap min-w-[11rem]">الإجراءات</th>
                </tr>
              </thead>
              <tbody>
                {sortedRequests.map((req, rowIndex) => {
                  const ben = beneficiaries.find(b => b.id === req.beneficiaryId);
                  const isExcluded = excludedIds.has(req.id);
                  const isEven = rowIndex % 2 === 0;
                  return (
                    <tr
                      key={req.id}
                      className={cn(
                        "border-b border-slate-200 transition-colors",
                        isExcluded
                          ? "bg-slate-50/70 opacity-60"
                          : isEven
                            ? "bg-slate-50/40 hover:bg-slate-100/60"
                            : "bg-white hover:bg-slate-50"
                      )}
                    >
                      <td className="px-4 py-3 sm:py-4 text-center text-xs font-black text-slate-400 tabular-nums align-middle">{rowIndex + 1}</td>
                      <td className="px-4 sm:px-6 py-3 sm:py-4 text-center align-middle">
                        <button 
                          onClick={() => toggleExclusion(req.id)}
                          className={cn(
                            "min-h-[44px] min-w-[44px] rounded border-2 transition-all mx-auto flex items-center justify-center",
                            !isExcluded ? currentStyle.accentBg + " border-transparent shadow-sm" : "border-slate-200 bg-white"
                          )}
                          title={isExcluded ? "إدراج في القائمة" : "استبعاد من القائمة"}
                        >
                          {!isExcluded && <Check className="w-3 h-3 text-white stroke-[4]" />}
                        </button>
                      </td>
                      <td className="px-4 sm:px-6 py-3 sm:py-4 align-middle min-w-0 max-w-[14rem]">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className={cn("w-8 h-8 shrink-0 rounded-lg flex items-center justify-center text-xs font-bold", !isExcluded ? currentStyle.accentBgSoft + " " + currentStyle.accentColor : "bg-slate-100 text-slate-400")}>
                            {ben?.fullName[0]}
                          </div>
                          <span className={cn("font-bold truncate", !isExcluded ? "text-slate-900" : "text-slate-400 line-through")} title={ben?.fullName}>{ben?.fullName}</span>
                        </div>
                      </td>
                      <td className="px-4 sm:px-6 py-3 sm:py-4 text-sm text-slate-600 align-middle min-w-0 max-w-[12rem]">
                        <span className="block truncate" title={req.aidCategory}>{req.aidCategory}</span>
                      </td>
                      <td className="px-4 sm:px-6 py-3 sm:py-4 align-middle whitespace-nowrap">
                        <StatusBadge status={req.status as AidStatus} />
                      </td>
                      <td className="px-4 sm:px-6 py-3 sm:py-4 text-sm text-slate-500 align-middle whitespace-nowrap tabular-nums">
                        {formatDate(req.createdAt)}
                      </td>
                      <td className="px-4 sm:px-6 py-3 sm:py-4 align-middle min-w-[11rem]">
                        <div className="table-action-group flex flex-wrap items-center gap-2">
                          <button 
                            onClick={() => setSelectedRequest(req)}
                            className={cn(
                              "min-h-[44px] inline-flex items-center justify-center px-3 py-2 rounded-xl font-bold text-sm border border-transparent hover:bg-slate-50 transition-all",
                              currentStyle.accentColor
                            )}
                          >
                            عرض التفاصيل
                          </button>
                          {canDeleteAidRequest(user) && (
                            <button 
                              onClick={() => setConfirmDelete({ id: req.id, name: ben?.fullName || '' })}
                              className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center bg-red-50 text-red-600 hover:bg-red-600 hover:text-white rounded-xl transition-all shadow-sm border border-red-200"
                              title="حذف"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {viewMode === 'ByAxis' && (
        <div className="space-y-10">
          {requestsByAxis.map(group => (
            <div key={group.axis} className="space-y-4">
              <div className="flex items-center gap-4">
                <div className="h-px flex-1 bg-slate-200"></div>
                <div className="flex items-center gap-2">
                  <div className="flex items-center gap-3 bg-slate-100 px-5 py-2.5 rounded-full border border-slate-200 shadow-sm transition-all hover:bg-white hover:shadow-md">
                    <Layers className="w-5 h-5 text-emerald-600" />
                    <h3 className="font-black text-slate-900">محور: {group.axis}</h3>
                    <span className="text-sm font-normal text-slate-500 mr-2">({group.items.filter(it => !excludedIds.has(it.req.id)).length} طلب نشط)</span>
                  </div>
                  <button 
                    onClick={() => setPrintingAxis({...group, items: group.items.filter(it => !excludedIds.has(it.req.id))})}
                    className="p-3 bg-white border border-slate-200 rounded-2xl text-slate-400 hover:text-emerald-600 hover:border-emerald-200 transition-all shadow-sm group"
                    title="طباعة كشف المحور"
                  >
                    <Printer className="w-5 h-5 group-hover:scale-110 transition-transform" />
                  </button>
                </div>
                <div className="h-px flex-1 bg-slate-200"></div>
              </div>

              <div className="bg-white rounded-[2rem] border border-slate-200 shadow-sm overflow-hidden min-h-[100px]">
                <div className="overflow-x-auto overscroll-x-contain">
                  <table className="w-full min-w-[760px] text-right border-collapse">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-xs font-black text-slate-500">
                        <th className="px-4 sm:px-6 py-3 sm:py-4 text-center w-12 whitespace-nowrap">#</th>
                        <th className="px-4 sm:px-6 py-3 sm:py-4 whitespace-nowrap min-w-[10rem]">المستفيد</th>
                        <th className="px-4 sm:px-6 py-3 sm:py-4 whitespace-nowrap">الكود</th>
                        <th className="px-4 sm:px-6 py-3 sm:py-4 text-emerald-600 whitespace-nowrap">المبلغ</th>
                        <th className="px-4 sm:px-6 py-3 sm:py-4 whitespace-nowrap">الحالة</th>
                        <th className="px-4 sm:px-6 py-3 sm:py-4 whitespace-nowrap">التاريخ</th>
                        <th className="px-4 sm:px-6 py-3 sm:py-4 whitespace-nowrap min-w-[10rem]">الإجراءات</th>
                      </tr>
                    </thead>
                    <tbody>
                      {group.items.map(({ req, ben }, rowIndex) => {
                        const isExcluded = excludedIds.has(req.id);
                        const isEven = rowIndex % 2 === 0;
                        return (
                          <tr 
                            key={req.id} 
                            className={cn(
                              "border-b border-slate-200 transition-colors cursor-pointer group",
                              isExcluded
                                ? "bg-slate-50 opacity-40"
                                : isEven
                                  ? "bg-slate-50/40 hover:bg-emerald-50/40"
                                  : "bg-white hover:bg-emerald-50/50"
                            )}
                            onClick={() => setSelectedRequest(req)}
                          >
                            <td className="px-4 sm:px-6 py-3 sm:py-4 text-center align-middle" onClick={(e) => { e.stopPropagation(); toggleExclusion(req.id); }}>
                              <div className={cn(
                                "min-h-[44px] min-w-[44px] rounded border transition-all mx-auto flex items-center justify-center",
                                !isExcluded ? currentStyle.accentBg + " border-transparent" : "border-slate-300 bg-white"
                              )}>
                                {!isExcluded && <Check className="w-2.5 h-2.5 text-white stroke-[4]" />}
                              </div>
                            </td>
                            <td className="px-4 sm:px-6 py-3 sm:py-4 align-middle min-w-0 max-w-[14rem]">
                              <div className="flex items-center gap-3 min-w-0">
                                <div className={cn("w-10 h-10 shrink-0 rounded-xl flex items-center justify-center font-bold transition-colors", 
                                  !isExcluded ? "bg-slate-100 text-slate-600 group-hover:" + currentStyle.accentBgSoft + " group-hover:" + currentStyle.accentColor : "bg-slate-50 text-slate-300"
                                )}>
                                  {ben.fullName[0]}
                                </div>
                                <div className="min-w-0">
                                  <p className={cn("font-bold truncate transition-colors", !isExcluded ? "text-slate-900 group-hover:" + currentStyle.accentColor : "text-slate-400 line-through")} title={ben.fullName}>{ben.fullName}</p>
                                  <p className="text-[10px] text-slate-400 font-mono sm:hidden truncate">{ben.beneficiaryCode}</p>
                                </div>
                              </div>
                            </td>
                            <td className="px-4 sm:px-6 py-3 sm:py-4 align-middle whitespace-nowrap">
                              <span className={cn("font-mono text-xs font-bold px-2 py-1 rounded-lg border transition-colors tabular-nums", !isExcluded ? "text-slate-600 bg-slate-100 border-slate-200 group-hover:bg-white" : "text-slate-300 bg-slate-50 border-slate-200")}>{ben.beneficiaryCode}</span>
                            </td>
                            <td className={cn("px-4 sm:px-6 py-3 sm:py-4 text-sm font-black transition-colors align-middle whitespace-nowrap tabular-nums", !isExcluded ? currentStyle.accentColor : "text-slate-300")}>
                              {formatEgpFromPiasters(getRequestTotal(req))} ج.م
                            </td>
                            <td className="px-4 sm:px-6 py-3 sm:py-4 align-middle whitespace-nowrap">
                              <StatusBadge status={req.status as AidStatus} compact />
                            </td>
                            <td className="px-4 sm:px-6 py-3 sm:py-4 text-[10px] font-bold text-slate-400 align-middle whitespace-nowrap tabular-nums">
                              {formatDate(req.createdAt)}
                            </td>
                            <td className="px-4 sm:px-6 py-3 sm:py-4 align-middle min-w-[10rem]" onClick={(e) => e.stopPropagation()}>
                              <div className="table-action-group flex flex-wrap items-center gap-2">
                                <button 
                                  onClick={() => setSelectedRequest(req)}
                                  className={cn(
                                    "min-h-[44px] inline-flex items-center justify-center px-3 py-2 rounded-xl font-bold text-sm hover:bg-slate-50 transition-all",
                                    currentStyle.accentColor
                                  )}
                                >
                                  عرض
                                </button>
                                <button 
                                  onClick={() => toggleExclusion(req.id)}
                                  className={cn(
                                    "min-h-[44px] inline-flex items-center justify-center px-3 py-2 rounded-xl text-[10px] font-black border transition-all", 
                                    !isExcluded ? "text-slate-500 border-slate-200 hover:bg-slate-50" : currentStyle.accentColor + " " + currentStyle.tab
                                  )}
                                >
                                  {isExcluded ? 'إبقاء' : 'استبعاد'}
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          ))}
          {requestsByAxis.length === 0 && (
            <div className="py-20 text-center bg-white rounded-3xl border border-dashed border-slate-200">
              <Layers className="w-12 h-12 text-slate-200 mx-auto mb-4" />
              <p className="text-slate-400 font-bold">لا يوجد بيانات لعرضها في قوائم المحاور</p>
            </div>
          )}
        </div>
      )}

      {viewMode === 'Workflow' && (() => {
        // 1. Actionable Tasks for This Role
        const myActionableList = sortedRequests.filter(req => {
          const amount = getRequestTotal(req);
          const status = req.status;
          if (user.role === 'AdministrativeDirector') {
            return status === AidStatus.UnderReview || status === AidStatus.Inspection;
          }
          if (user.role === 'FinancialDirector') {
            return status === AidStatus.Finance || status === AidStatus.Approved;
          }
          if (user.role === 'ExecutiveDirector') {
            return (status === AidStatus.Finance && amount > FINANCE_DIRECT_APPROVAL_LIMIT_PIASTERS) || status === AidStatus.Approved;
          }
          if (user.role === 'DataEntry' || user.role === 'FieldResearcher') {
            return status === AidStatus.Draft || status === AidStatus.Pending || status === AidStatus.Reserved;
          }
          return false;
        });

        const roleArNames: Record<string, string> = {
          Admin: 'مدير النظام (إعدادات فقط)',
          ExecutiveDirector: 'المدير التنفيذي (اعتماد/صرف)',
          AdministrativeDirector: 'المدير الإداري (مراجعة داخلية)',
          FinancialDirector: 'المدير المالي (قيود وتسوية)',
          DataEntry: 'مدخل البيانات (مسودات)',
          FieldResearcher: 'المشرف الميداني',
          BoardMember: 'عضو مجلس الإدارة (قراءة فقط)'
        };

        const kanbanColumns = [
          {
            id: "drafts",
            title: "المسودات وقيد الدراسة",
            statuses: [AidStatus.Pending, AidStatus.Reserved],
            bg: "bg-slate-50/50",
            border: "border-slate-200/60",
            text: "text-slate-700",
            badge: "bg-slate-100 text-slate-700"
          },
          {
            id: "inspection",
            title: "المشرّف الإداري والفحص",
            statuses: [AidStatus.Inspection],
            bg: "bg-blue-50/20",
            border: "border-blue-100",
            text: "text-blue-900",
            badge: "bg-blue-100 text-blue-700"
          },
          {
            id: "finance",
            title: "التدقيق المالي",
            statuses: [AidStatus.Finance],
            bg: "bg-purple-50/20",
            border: "border-purple-100",
            text: "text-purple-900",
            badge: "bg-purple-100 text-purple-700"
          },
          {
            id: "approved",
            title: "معتمد وبانتظار الصرف",
            statuses: [AidStatus.Approved],
            bg: "bg-emerald-50/20",
            border: "border-emerald-100",
            text: "text-emerald-900",
            badge: "bg-emerald-100 text-emerald-700"
          },
          {
            id: "closed",
            title: "المنتهية والمغلقة",
            statuses: [AidStatus.Paid, AidStatus.Rejected],
            bg: "bg-slate-100/50",
            border: "border-slate-200",
            text: "text-slate-600",
            badge: "bg-slate-200 text-slate-700"
          }
        ];

        return (
          <div className="space-y-8 animate-fade-in text-right">
            {/* Guide Header Banner */}
            <div className="bg-slate-900 text-white rounded-[2rem] p-8 shadow-2xl relative overflow-hidden flex flex-col md:flex-row md:items-center justify-between gap-6">
              <div className="absolute top-0 left-0 w-64 h-64 bg-emerald-500/10 rounded-full blur-3xl"></div>
              <div className="space-y-2 relative z-10">
                <span className="text-[10px] font-black bg-emerald-500/20 text-emerald-400 px-3 py-1 rounded-full border border-emerald-500/30 uppercase tracking-widest">مصفوفة الصلاحيات وأتمتة العمليات</span>
                <h2 className="text-2xl font-black">أهلاً بك، {user.name}</h2>
                <p className="text-sm text-slate-300 font-medium leading-relaxed">
                  دورك الحالي: <span className="font-black text-emerald-400">{roleArNames[user.role] || user.role}</span>. يتم فلترة وتوجيه الطلبات ذكياً لتسليط الضوء على الإجراءات المطلوبة منك طبقاً لنطاق صلاحياتك.
                </p>
              </div>
              <div className="bg-white/10 border border-white/10 rounded-2xl p-4 shrink-0 font-mono text-center relative z-10">
                <div className="text-xs text-slate-300">سقف الصلاحية المالية للمدير المالي</div>
                <div className="text-2xl font-black text-emerald-400">{formatEgpFromPiasters(FINANCE_DIRECT_APPROVAL_LIMIT_PIASTERS)} ج.م</div>
                <div className="text-[10px] text-slate-400 mt-1">(ما تفوق ذلك يتطلب اعتماد المدير التنفيذي)</div>
              </div>
            </div>

            {/* Awaiting Action Block */}
            <div className="space-y-4">
              <div className="flex items-center gap-3">
                <CheckSquare className="w-5 h-5 text-amber-500 shrink-0" />
                <h3 className="font-black text-lg text-slate-900">المهام العاجلة بانتظار إشرافك ({myActionableList.length})</h3>
              </div>

              {myActionableList.length > 0 ? (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {myActionableList.map(req => {
                    const ben = beneficiaries.find(b => b.id === req.beneficiaryId);
                    const reqTotal = getRequestTotal(req);
                    return (
                      <div 
                        key={req.id} 
                        onClick={() => setSelectedRequest(req)}
                        className="bg-white border-2 border-amber-200 hover:border-amber-400 rounded-3xl p-5 shadow-sm hover:shadow-md transition-all cursor-pointer relative flex flex-col justify-between group"
                      >
                        <span className="absolute top-3 left-3 flex h-2 w-2">
                          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75"></span>
                          <span className="relative inline-flex rounded-full h-2 w-2 bg-amber-500"></span>
                        </span>
                        <div className="space-y-2">
                          <div className="flex justify-between items-center">
                            <span className="text-[10px] font-mono font-bold bg-slate-100 text-slate-500 px-2 py-0.5 rounded-md">{ben?.beneficiaryCode || "..."}</span>
                            <StatusBadge status={req.status as AidStatus} compact />
                          </div>
                          <h4 className="font-black text-slate-900 group-hover:text-amber-600 transition-colors text-base">{ben?.fullName}</h4>
                          <p className="text-xs text-slate-500 line-clamp-1">المحور: {req.aidCategory}</p>
                        </div>
                        <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between">
                          <div>
                            <span className="text-xs text-slate-400 block">القيمة المطلوبة</span>
                            <span className="font-extrabold text-slate-900 text-sm">{formatEgpFromPiasters(reqTotal)} ج.م</span>
                          </div>
                          <button className="text-xs font-black text-amber-600 bg-amber-50 group-hover:bg-amber-100 px-3 py-1.5 rounded-xl transition-all">مراجعة واتخاذ قرار &larr;</button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="bg-emerald-50/70 border border-emerald-100/50 rounded-[2rem] p-8 text-center flex flex-col items-center justify-center">
                  <div className="w-12 h-12 rounded-full bg-emerald-100 flex items-center justify-center mb-3">
                    <Check className="w-6 h-6 text-emerald-600 stroke-[3]" />
                  </div>
                  <h4 className="font-black text-emerald-800 text-lg">أنت مواكب لجميع المهام تماماً!</h4>
                  <p className="text-xs font-bold text-emerald-600 mt-1">لا توجد سجلات تترقب فعلاً أو مراجعة إجرائية منك حالياً.</p>
                </div>
              )}
            </div>

            {/* Kanban columns view */}
            <div className="space-y-4">
              <div className="flex items-center gap-3">
                <Layers className="w-5 h-5 text-slate-400" />
                <h3 className="font-black text-lg text-slate-800">تدفق العمليات الإجرائية المبرمجة</h3>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-5 gap-4 overflow-x-auto pb-4">
                {kanbanColumns.map(col => {
                  const colRequests = sortedRequests.filter(req => col.statuses.includes(req.status as AidStatus));
                  return (
                    <div key={col.id} className={cn("rounded-[2rem] p-4 border flex flex-col gap-3 min-h-[480px]", col.bg, col.border)}>
                      <div className="flex justify-between items-center pb-2 border-b border-dashed border-slate-200">
                        <h4 className="text-xs font-black text-slate-900">{col.title}</h4>
                        <span className={cn("text-[10px] font-black min-w-[20px] h-5 rounded-full flex items-center justify-center px-1.5", col.badge)}>{colRequests.length}</span>
                      </div>
                      <div className="space-y-2 flex-1 overflow-y-auto max-h-[500px]">
                        {colRequests.map(req => {
                          const ben = beneficiaries.find(b => b.id === req.beneficiaryId);
                          const reqTotal = getRequestTotal(req);
                          const isActionable = myActionableList.some(ar => ar.id === req.id);
                          return (
                            <div 
                              key={req.id}
                              onClick={() => setSelectedRequest(req)}
                              className={cn(
                                "bg-white rounded-xl p-3 shadow-sm hover:shadow-md transition-all cursor-pointer border flex flex-col gap-2 group",
                                isActionable ? "border-amber-300 ring-2 ring-amber-100/50" : "border-slate-100/80 hover:border-slate-300"
                              )}
                            >
                              <div>
                                {isActionable && (
                                  <span className="inline-flex items-center gap-1 text-[8px] font-black text-amber-600 bg-amber-50 px-1.5 py-0.5 rounded-full mb-1">
                                    <span className="h-1 w-1 rounded-full bg-amber-500 animate-pulse"></span>
                                    إجراء عاجل
                                  </span>
                                )}
                                <h5 className="font-black text-slate-800 text-xs truncate group-hover:text-emerald-600 transition-colors">{ben?.fullName || "..."}</h5>
                                <div className="flex justify-between items-center text-[9px] text-slate-400 mt-1">
                                  <span>{req.aidCategory}</span>
                                  <span className="font-mono">{ben?.beneficiaryCode}</span>
                                </div>
                              </div>
                              <div className="pt-2 border-t border-slate-50 flex justify-between items-center">
                                <span className="text-xs font-black text-slate-800">{formatEgpFromPiasters(reqTotal)} ج.م</span>
                                <span className="text-[8px] text-slate-400">{formatDate(req.createdAt)}</span>
                              </div>
                            </div>
                          );
                        })}
                        {colRequests.length === 0 && (
                          <div className="h-32 flex items-center justify-center text-slate-300 border border-dashed border-slate-200 rounded-xl">
                            <span className="text-[10px] font-bold">فارغ</span>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        );
      })()}

      {showAddModal && <AddRequestModal theme={theme} onClose={() => setShowAddModal(false)} user={user} beneficiaries={beneficiaries} />}
      {printingTable && (
        <PrintOptionsModal 
          theme={theme}
          title="كشف طلبات المساعدة"
          subtitle={statusFilter !== 'All' ? `الحالة: ${statusFilter}` : 'القائمة الحالية'}
          data={printingTable}
          availableFields={[
            { id: 'index', label: 'م', selected: true, getValue: (_, i) => i + 1 },
            { id: 'beneficiaryCode', label: 'كود المستفيد', selected: true, getValue: (req) => {
              const ben = beneficiaries.find(b => b.id === req.beneficiaryId);
              return ben?.beneficiaryCode || '...';
            }},
            { id: 'fullName', label: 'اسم المستفيد', selected: true, getValue: (req) => {
              const ben = beneficiaries.find(b => b.id === req.beneficiaryId);
              return ben?.fullName || '...';
            }},
            { id: 'nationalId', label: 'الرقم القومي', selected: true, getValue: (req) => {
              const ben = beneficiaries.find(b => b.id === req.beneficiaryId);
              return ben?.nationalId || '...';
            }},
            { id: 'phone', label: 'رقم الهاتف', selected: true, getValue: (req) => {
              const ben = beneficiaries.find(b => b.id === req.beneficiaryId);
              return ben?.phone || '...';
            }},
            { id: 'address', label: 'العنوان', selected: true, getValue: (req) => {
              const ben = beneficiaries.find(b => b.id === req.beneficiaryId);
              return ben ? `${ben.city} - ${ben.neighborhood}` : '...';
            }},
            { id: 'category', label: 'المحور', selected: true, getValue: (req) => req.aidCategory },
            { id: 'status', label: 'الحالة', selected: true, getValue: (req) => {
              return getAidStatusLabel(req.status);
            }},
            { id: 'notes', label: 'ملاحظات', selected: true, getValue: (req) => req.notes || '---' },
          ]}
          onClose={() => setPrintingTable(null)} 
        />
      )}

      {printingAxis && (
        <PrintOptionsModal 
          theme={theme}
          title={`كشف طلبات محور: ${printingAxis.axis}`}
          data={printingAxis.items}
          availableFields={[
            { id: 'index', label: 'م', selected: true, getValue: (_, i) => i + 1 },
            { id: 'beneficiaryCode', label: 'كود المستفيد', selected: true, getValue: (it) => it.ben.beneficiaryCode },
            { id: 'fullName', label: 'اسم المستفيد', selected: true, getValue: (it) => it.ben.fullName },
            { id: 'nationalId', label: 'الرقم القومي', selected: false, getValue: (it) => it.ben.nationalId },
            { id: 'phone', label: 'رقم الهاتف', selected: false, getValue: (it) => it.ben.phone },
            { id: 'address', label: 'العنوان', selected: true, getValue: (it) => `${it.ben.city} - ${it.ben.neighborhood}` },
            { id: 'status', label: 'الحالة', selected: false, getValue: (it) => {
              return getAidStatusLabel(it.req.status);
            }},
            { id: 'date', label: 'التاريخ', selected: false, getValue: (it) => new Date(it.req.createdAt).toLocaleDateString('ar-EG-u-nu-latn') },
            { id: 'notes', label: 'ملاحظات', selected: true, getValue: (it) => it.req.notes || '---' },
          ]}
          onClose={() => setPrintingAxis(null)} 
        />
      )}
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
      <ConfirmModal 
        isOpen={!!confirmDelete}
        onClose={() => setConfirmDelete(null)}
        onConfirm={() => confirmDelete && handleDeleteRequest(confirmDelete.id, confirmDelete.name)}
        title="تأكيد حذف طلب المساعدة"
        message={`هل أنت متأكد من حذف طلب المساعدة الخاص بـ "${confirmDelete?.name}"؟`}
      />
    </div>
  );
}
