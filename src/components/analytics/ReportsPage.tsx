import React, { useEffect, useState, useMemo } from 'react';
import { 
  Filter, Printer, Calendar, LayoutDashboard, Users, BarChart3, FileText, Settings, 
  Banknote, Layers, Activity, Shield, Target, ListChecks, Search, SearchX, Info, 
  CheckCircle2, XCircle, Clock, PieChart as PieChartIcon, X, Eye, Edit2, Trash2
} from 'lucide-react';
import { 
  PieChart, Pie, Cell, ResponsiveContainer, Tooltip 
} from 'recharts';
import { format } from 'date-fns';
import { ar } from 'date-fns/locale';
import { 
  Beneficiary, AidRequest, BudgetEntry, User, PERMISSIONS, AidStatus, AID_CATEGORIES 
} from '../../types';
import { 
  cn, getSafeISODate, formatDate, normalizeString, getMappedAxis, getRequestTotal, formatNumber, isRemovedProgramAxis
} from '../../lib/utils';
import { formatEgpFromPiasters, readAidValuePiasters, readAmountPiasters } from '../../lib/finance/money';
import { isRequestLinkedBudgetEntry } from '../../modules/budgets/budgetHelpers';
import { resolveRequestOperatingDate } from '../../lib/tenantScope';
import { computeFilteredAverageAidAmount } from '../../lib/dashboard/kpiMetrics';
import { activeOrgNameModule } from '../../lib/tenant/activeOrgName';
import { hasPermission } from '../../lib/rbac/uiPermissions';
import { BRANDING } from '../../config/branding';
import { useOrganization } from '../dashboard/OrganizationContext';
import { useBeneficiariesData } from '../../modules/store/useBeneficiariesData';
import { useAidRequestsData } from '../../modules/store/useAidRequestsData';

const COLORS = ['#10b981', '#3b82f6', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899'];

export default function ReportsPage({ 
  theme = 'emerald',
  beneficiaries, 
  requests, 
  user, 
  budgetEntries,
  organizationName,
  selectedYear
}: { 
  theme?: string,
  beneficiaries: Beneficiary[], 
  requests: AidRequest[], 
  user: User, 
  budgetEntries: BudgetEntry[],
  organizationName?: string,
  selectedYear?: number
}) {
  const { activeOrgId } = useOrganization();
  useBeneficiariesData(activeOrgId);
  useAidRequestsData(activeOrgId);
  const styles = {
    emerald: {
      accent: "text-emerald-700 bg-emerald-50 ring-emerald-100",
      accentText: "text-emerald-600",
      accentBg: "bg-emerald-500",
      button: "bg-emerald-600 hover:bg-emerald-700 focus:ring-emerald-500 shadow-emerald-100",
      inputFocus: "focus:border-emerald-500",
      tab: "bg-emerald-50 text-emerald-700",
      icon: "text-emerald-500"
    },
    professional: {
      accent: "text-blue-700 bg-blue-50 ring-blue-100",
      accentText: "text-blue-600",
      accentBg: "bg-blue-500",
      button: "bg-blue-600 hover:bg-blue-700 focus:ring-blue-500 shadow-blue-100",
      inputFocus: "focus:border-blue-500",
      tab: "bg-blue-50 text-blue-700",
      icon: "text-blue-500"
    },
    warm: {
      accent: "text-amber-700 bg-amber-50 ring-amber-100",
      accentText: "text-amber-600",
      accentBg: "bg-amber-600",
      button: "bg-amber-600 hover:bg-amber-700 focus:ring-amber-500 shadow-amber-100",
      inputFocus: "focus:border-amber-500",
      tab: "bg-amber-50 text-amber-700 border-amber-200",
      icon: "text-amber-600"
    }
  };

  const currentStyle = styles[theme as keyof typeof styles] || styles.emerald;
  const resolvedOrganizationName = organizationName || activeOrgNameModule || BRANDING.organizationNameAr;
  const effectiveYear = selectedYear || new Date().getFullYear();
  const [startDate, setStartDate] = useState(`${effectiveYear}-01-01`);
  const [endDate, setEndDate] = useState(`${effectiveYear}-12-31`);
  const [selectedCategory, setSelectedCategory] = useState<string | 'All'>('All');
  const [selectedArea, setSelectedArea] = useState<string | 'All'>('All');
  const [selectedAxis, setSelectedAxis] = useState<string | 'All'>('All');
  const [searchTerm, setSearchTerm] = useState('');
  const [activeReport, setActiveReport] = useState<'overview' | 'beneficiaries' | 'axes' | 'requests' | 'custom-list'>('overview');
  const [detailModal, setDetailModal] = useState<{
    title: string;
    description: string;
    requests: AidRequest[];
    beneficiaries?: Beneficiary[];
  } | null>(null);
  const [customListConfig, setCustomListConfig] = useState<{
    entity: 'beneficiaries' | 'requests' | 'combined';
    columns: string[];
  }>({
    entity: 'beneficiaries',
    columns: ['fullName', 'beneficiaryCode', 'nationalId', 'phone', 'address']
  });

  useEffect(() => {
    setStartDate(`${effectiveYear}-01-01`);
    setEndDate(`${effectiveYear}-12-31`);
  }, [effectiveYear]);

  const combinedData = useMemo(() => {
    return requests.map(r => {
      const b = beneficiaries.find(ben => ben.id === r.beneficiaryId);
      return {
        ...b,
        ...r,
        id: `${r.id}_combined`,
        beneficiaryName: b?.fullName || (r as any).beneficiaryName || 'مستفيد محذوف/غير مرتبط',
        beneficiaryRegion: b?.neighborhood || b?.city || 'غير محدد',
        aidType: r.aidCategory,
        requestDate: r.createdAt
      };
    }).filter(item => {
      const b = beneficiaries.find(ben => ben.id === item.beneficiaryId);
      if (b?.isSecret) return false;
      
      const date = resolveRequestOperatingDate(item as AidRequest);
      if (!date) return false;
      const isInRange = date >= startDate && date <= endDate;
      
      const isCategoryMatch = selectedCategory === 'All' || item.aidItems?.some(ai => getMappedAxis(ai.programAxis || ai.type) === getMappedAxis(selectedCategory));
      const areaMatch = selectedArea === 'All' || (b && (normalizeString(b.neighborhood) === normalizeString(selectedArea) || normalizeString(b.city) === normalizeString(selectedArea)));
      const searchMatch = !searchTerm || (b && (b.fullName.includes(searchTerm) || b.beneficiaryCode.includes(searchTerm))) || item.aidCategory?.includes(searchTerm);
      
      return isInRange && isCategoryMatch && areaMatch && searchMatch;
    }).sort((a, b) => (a.beneficiaryName || '').localeCompare(b.beneficiaryName || '', 'ar'));
  }, [requests, beneficiaries, startDate, endDate, selectedCategory, selectedArea, searchTerm]);

  // Calculate unique areas (cities/neighborhoods) from beneficiaries
  const allAreas = useMemo(() => {
    const areas = new Set<string>();
    beneficiaries.forEach(b => {
      if (b.neighborhood) areas.add(normalizeString(b.neighborhood));
      else if (b.city) areas.add(normalizeString(b.city));
    });
    return Array.from(areas).sort();
  }, [beneficiaries]);

  const allAxes = useMemo(() => {
    const axes = new Set<string>();
    AID_CATEGORIES.forEach(cat => axes.add(getMappedAxis(cat)));
    budgetEntries.forEach(e => {
      if (e.programAxis) axes.add(getMappedAxis(e.programAxis));
    });
    return Array.from(axes).filter(axis => !isRemovedProgramAxis(axis)).sort();
  }, [budgetEntries]);

  const canSeeBudget = hasPermission(user, PERMISSIONS.VIEW_REPORTS);
  
  const filteredBeneficiaries = useMemo(() => {
    return beneficiaries.filter(b => {
      if (b.isSecret) return false;
      const areaMatch = selectedArea === 'All' || b.neighborhood === selectedArea || b.city === selectedArea;
      const bDate = getSafeISODate(b.createdAt);
      const dateMatch = bDate >= startDate && bDate <= endDate;
      const searchMatch = !searchTerm || b.fullName.includes(searchTerm) || b.beneficiaryCode.includes(searchTerm) || b.nationalId.includes(searchTerm);
      return areaMatch && dateMatch && searchMatch;
    }).sort((a, b) => a.fullName.localeCompare(b.fullName, 'ar'));
  }, [beneficiaries, selectedArea, startDate, endDate, searchTerm]);

  const filteredRequests = useMemo(() => {
    return requests.filter(r => {
      const b = beneficiaries.find(ben => ben.id === r.beneficiaryId);
      if (b?.isSecret) return false;
      
      const date = resolveRequestOperatingDate(r);
      if (!date) return false;
      const isInRange = date >= startDate && date <= endDate;
      
      const isCategoryMatch = selectedCategory === 'All' || r.aidItems.some(item => getMappedAxis(item.programAxis || item.type) === getMappedAxis(selectedCategory));
      const isAxisMatch = selectedAxis === 'All' || r.aidItems.some(item => getMappedAxis(item.programAxis || item.type) === getMappedAxis(selectedAxis));
      
      const areaMatch = selectedArea === 'All' || (b && (normalizeString(b.neighborhood) === normalizeString(selectedArea) || normalizeString(b.city) === normalizeString(selectedArea)));
      const searchMatch = !searchTerm || (b && (b.fullName.includes(searchTerm) || b.beneficiaryCode.includes(searchTerm)));
      
      return isInRange && isCategoryMatch && isAxisMatch && areaMatch && searchMatch;
    });
  }, [requests, startDate, endDate, selectedCategory, selectedAxis, selectedArea, beneficiaries, searchTerm]);

  const getBeneficiaryLabel = (request: AidRequest) => {
    const beneficiary = beneficiaries.find(b => b.id === request.beneficiaryId);
    return beneficiary?.fullName || (request as any).beneficiaryName || `مستفيد محذوف/غير مرتبط - طلب ${request.id.slice(0, 6)}`;
  };

  const openDetails = (title: string, description: string, detailRequests: AidRequest[], detailBeneficiaries: Beneficiary[] = []) => {
    setDetailModal({ title, description, requests: detailRequests, beneficiaries: detailBeneficiaries });
  };

  const focusRequests = (requestList: AidRequest[]) => {
    const first = requestList[0];
    if (first) {
      setSearchTerm(getBeneficiaryLabel(first).replace('مستفيد محذوف/غير مرتبط - طلب ', ''));
    }
    setActiveReport('requests');
    setDetailModal(null);
  };

  const stats = useMemo(() => {
    const paidRequests = filteredRequests.filter(r => r.status === AidStatus.Paid);
    
    let totalPaidAid = 0;
    paidRequests.forEach(r => {
      (r.aidItems ?? []).forEach(item => {
        const axis = getMappedAxis(item.programAxis || item.type);
        const normSelectedCat = getMappedAxis(selectedCategory);
        const normSelectedAxis = getMappedAxis(selectedAxis);
        const matchesCategory = selectedCategory === 'All' || axis === normSelectedCat;
        const matchesAxis = selectedAxis === 'All' || axis === normSelectedAxis;
        if (matchesCategory && matchesAxis) {
          totalPaidAid += readAidValuePiasters(item, 'approved');
        }
      });
    });
    
    const manualExpenses = budgetEntries
      .filter(e => {
        const date = e.date || e.id; // Fallback
        return !isRequestLinkedBudgetEntry(e) && date >= startDate && date <= endDate && e.category === 'Expense';
      })
      .reduce((sum, e) => sum + readAmountPiasters(e), 0);
    const manualPayments = budgetEntries
      .filter(e => {
        const date = e.date || e.id;
        return !isRequestLinkedBudgetEntry(e) && date >= startDate && date <= endDate && e.category === 'Payment';
      })
      .reduce((sum, e) => sum + readAmountPiasters(e), 0);

    const totalPaid = totalPaidAid + manualExpenses + manualPayments;
    const totalRequests = filteredRequests.length;

    const secretBeneficiaries = beneficiaries.filter(b => b.isSecret);
    const secretRequests = requests.filter(r => {
      const b = beneficiaries.find(ben => ben.id === r.beneficiaryId);
      if (!b?.isSecret || r.status !== AidStatus.Paid) return false;
      const date = resolveRequestOperatingDate(r);
      return date >= startDate && date <= endDate;
    });
    const secretTotalAmount = secretRequests.reduce((sum, r) => sum + getRequestTotal(r), 0);
    const secretCount = secretBeneficiaries.length;

    const avgAmount = computeFilteredAverageAidAmount(totalPaid + secretTotalAmount, totalRequests);
    
    const paidFamiliesCount = new Set(
      paidRequests.filter(r => getRequestTotal(r) > 0).map(r => r.beneficiaryId).filter(Boolean)
    ).size;
    
    return { 
      totalPaid: totalPaid + secretTotalAmount, 
      totalRequests, 
      avgAmount, 
      totalPaidAid, 
      manualExpenses, 
      manualPayments,
      secretTotalAmount,
      secretCount,
      paidFamiliesCount
    };
  }, [filteredRequests, budgetEntries, startDate, endDate, beneficiaries, requests]);

  const data = useMemo(() => {
    const categories: { [key: string]: number } = {};
    
    filteredRequests.forEach(r => {
      if (r.status === AidStatus.Paid) {
        (r.aidItems ?? []).forEach(item => {
          const axis = getMappedAxis(item.programAxis || item.type);
          const normSelectedCat = getMappedAxis(selectedCategory);
          const normSelectedAxis = getMappedAxis(selectedAxis);
          const matchesCategory = selectedCategory === 'All' || axis === normSelectedCat;
          const matchesAxis = selectedAxis === 'All' || axis === normSelectedAxis;
          
          if (matchesCategory && matchesAxis && axis) {
            categories[axis] = (categories[axis] || 0) + readAidValuePiasters(item, 'approved');
          }
        });
      }
    });

    // Add Special Cases to chart data if any
    const secretRequests = requests.filter(r => {
      const b = beneficiaries.find(ben => ben.id === r.beneficiaryId);
      if (!b?.isSecret || r.status !== AidStatus.Paid) return false;
      const date = resolveRequestOperatingDate(r);
      return date >= startDate && date <= endDate;
    });

    const secretAmount = secretRequests.reduce((sum, r) => sum + getRequestTotal(r), 0);
    if (secretAmount > 0) {
      categories['حالات خاصة'] = (categories['حالات خاصة'] || 0) + secretAmount;
    }
    
    budgetEntries.forEach(e => {
      if (isRequestLinkedBudgetEntry(e)) return;
      const entryDate = e.date || e.id;
      const dateStr = getSafeISODate(entryDate);
      if (dateStr >= startDate && dateStr <= endDate && (e.category === 'Expense' || e.category === 'Payment') && e.programAxis) {
        const axis = getMappedAxis(e.programAxis);
        categories[axis] = (categories[axis] || 0) + readAmountPiasters(e);
      }
    });

    return Object.entries(categories).map(([name, value]) => ({ name, value }));
  }, [filteredRequests, budgetEntries, startDate, endDate, beneficiaries, requests, selectedCategory, selectedAxis]);

  const handlePrintSection = (sectionId: string, title: string) => {
    const section = document.getElementById(sectionId);
    if (!section) return;

    const printWindow = window.open('', '', 'width=900,height=1000');
    if (!printWindow) return;
    const totalForPrint = data.reduce((sum, item) => sum + item.value, 0);
    const sectionHtml = sectionId === 'expenditure-distribution'
      ? `
        <table>
          <thead>
            <tr>
              <th style="width: 12%">#</th>
              <th>المحور</th>
              <th style="width: 24%">القيمة المصروفة فعلياً</th>
              <th style="width: 18%">النسبة</th>
            </tr>
          </thead>
          <tbody>
            ${data.map((item, index) => `
              <tr>
                <td>${index + 1}</td>
                <td style="text-align:right">${item.name}</td>
                <td>${formatEgpFromPiasters(item.value)} ج.م</td>
                <td>${totalForPrint > 0 ? ((item.value / totalForPrint) * 100).toFixed(1) : '0.0'}%</td>
              </tr>
            `).join('')}
            <tr>
              <td colspan="2" style="font-weight:900;background:#f8fafc">الإجمالي</td>
              <td style="font-weight:900;background:#f8fafc">${formatEgpFromPiasters(totalForPrint)} ج.م</td>
              <td style="font-weight:900;background:#f8fafc">100%</td>
            </tr>
          </tbody>
        </table>`
      : section.innerHTML;

    printWindow.document.write(`
      <html dir="rtl">
        <head>
          <title>${title}</title>
          <style>
            @import url('https://fonts.googleapis.com/css2?family=Amiri:ital,wght@0,400;0,700;1,400;1,700&family=Zain:wght@200;300;400;700;800;900&display=swap');
            
            :root {
              --primary: #064e3b;
              --accent: #b45309;
              --border: #d1d5db;
              --bg-page: #ffffff;
            }

            @page { size: A4; margin: 0; }
            body { 
              font-family: 'Zain', sans-serif; 
              padding: 0; margin: 0;
              background: var(--bg-page);
              color: #1a1a1a;
              -webkit-print-color-adjust: exact !important;
              width: 210mm;
            }
            
            .page-container {
              padding: 13mm 16mm;
              position: relative;
              width: 210mm;
              box-sizing: border-box;
              min-height: 297mm;
            }

            /* Decorative Borders */
            .border-outer {
              position: fixed;
              top: 8mm; left: 8mm; right: 8mm; bottom: 8mm;
              border: 3px double var(--primary);
              pointer-events: none;
              border-radius: 4px;
            }
            .border-inner {
              position: fixed;
              top: 10mm; left: 10mm; right: 10mm; bottom: 10mm;
              border: 1px solid var(--accent);
              opacity: 0.2;
              pointer-events: none;
            }

            .header { 
              display: flex; 
              justify-content: space-between; 
              align-items: center; 
              border-bottom: 2px solid var(--primary); 
              padding-bottom: 15px; 
              margin-bottom: 14px; 
            }
            
            .header-info h1 { 
              font-family: 'Amiri', serif; 
              color: var(--primary); 
              margin: 0; 
              font-size: 22px;
            }
            
            .header-info p { 
              color: var(--accent); 
              font-weight: 800; 
              margin: 4px 0 0;
              font-size: 12px;
            }
            
            .chart-box { 
              margin: 40px 0;
              display: flex;
              flex-direction: column;
              align-items: center;
            }

            /* Force chart layout for print */
            .report-identity {
              display: flex;
              align-items: center;
              justify-content: center;
              margin-bottom: 6mm;
            }
            .title-ribbon {
              border-top: 1.5pt solid var(--primary);
              border-bottom: 1.5pt solid var(--primary);
              padding: 1.5mm 12mm;
              background: #fcfcfc;
            }
            .report-title {
              font-family: 'Amiri', serif;
              font-size: 16pt;
              color: var(--primary);
              margin: 0;
              font-weight: 700;
              text-align: center;
              letter-spacing: 0.5px;
            }

            .meta-info-strip {
              display: grid;
              grid-template-columns: 1.8fr 1fr;
              gap: 2mm;
              margin-bottom: 6mm;
              border: 0.8pt solid #eef2f6;
              padding: 2.5mm;
              border-radius: 1.5mm;
              background: #fcfdfe;
            }
            .info-cell { display: flex; align-items: center; gap: 4mm; }
            .cell-label { font-size: 9pt; color: #64748b; font-weight: 800; min-width: 25mm; }
            .cell-value { font-size: 10pt; font-weight: 900; color: #0f172a; }

            .table-container { flex-grow: 1; margin-bottom: 5mm; }

            table { 
              width: 96% !important; 
              margin: 0 auto !important;
              border-collapse: collapse !important; 
              table-layout: fixed !important; 
            }
            th { 
              background: #f8fafc !important; 
              color: var(--primary) !important; 
              padding: 2.5mm 1mm !important; 
              font-size: 9.5pt !important; 
              text-align: center !important;
              font-weight: 900 !important;
              border: 0.5pt solid #cbd5e1 !important;
            }
            td { 
              border: 0.5pt solid #e2e8f0 !important; 
              padding: 2mm 1mm !important; 
              font-size: 9.5pt !important; 
              font-weight: 700 !important;
              word-wrap: break-word !important;
              text-align: center !important;
              height: 9mm;
            }
            .no-print, button { display: none !important; }
            
            .signatures {
              margin-top: 28px;
              display: grid;
              grid-template-columns: repeat(3, 1fr);
              gap: 20px;
              text-align: center;
            }
            .sig-title { font-family: 'Amiri', serif; margin-bottom: 24px; font-weight: 700; font-size: 10pt; }
            .sig-line { border-top: 1px dashed #999; width: 80%; margin: 0 auto; }

            .footer {
              position: fixed;
              bottom: 10mm; left: 16mm; right: 16mm;
              display: flex;
              justify-content: space-between;
              font-size: 10px;
              color: #666;
              border-top: 1px solid #eee;
              padding-top: 10px;
            }
            
            svg { overflow: visible !important; }
          </style>
        </head>
        <body>
          <div class="border-outer"></div>
          <div class="border-inner"></div>
          <div class="page-container">
            <div class="header">
              <div class="header-info">
                <h1>${resolvedOrganizationName}</h1>
                <p>تقرير رسمي للمؤسسة/البرنامج الحالي</p>
                <p>تقرير موحد - طبع بواسطة: ${user?.name || 'النظام'}</p>
              </div>
              <img src="/branding/logo-icon.png" style="width: 80px; height: 80px; object-fit: contain;" />
            </div>

            <h2 style="text-align: center; font-family: 'Amiri', serif; color: #333; margin: 12px 0 18px;">${title}</h2>
            <p style="text-align:center;font-weight:800;color:#475569;margin-top:-8px;margin-bottom:16px;">سنة التشغيل: ${effectiveYear}</p>

            <div id="print-area">
              ${sectionHtml}
            </div>

            <div class="signatures">
              <div>
                <div class="sig-title">إعداد المختص</div>
                <div class="sig-line"></div>
              </div>
              <div>
                <div class="sig-title">مراجعة مالية</div>
                <div class="sig-line"></div>
              </div>
              <div>
                <div class="sig-title">اعتماد الإدارة</div>
                <div class="sig-line"></div>
              </div>
            </div>

            <div class="footer">
              <span>${resolvedOrganizationName} - قالب الطباعة الموحد</span>
              <span>تاريخ الطباعة: ${format(new Date(), 'yyyy/MM/dd', { locale: ar })}</span>
            </div>
          </div>
          <script>
            document.querySelectorAll('button').forEach(b => b.remove());
            window.onload = () => {
              setTimeout(() => { window.print(); window.close(); }, 800);
            };
          </script>
        </body>
      </html>
    `);
    printWindow.document.close();
  };

  const handlePrintReport = () => {
    const printWindow = window.open('', '', 'width=1000,height=1600');
    if (!printWindow) return;

    const itemsPerPage = 25;
    let pageHtml = '';
    
    // Determine which data to paginate
    let dataToPaginate: any[] = [];
    let reportTitle = '';
    
    if (activeReport === 'beneficiaries') {
      dataToPaginate = filteredBeneficiaries;
      reportTitle = 'سجل بيانات المستفيدين بالبرنامج';
    } else if (activeReport === 'requests') {
      dataToPaginate = filteredRequests;
      reportTitle = 'سجل المساعدات المنفذة التفصيلي';
    } else if (activeReport === 'custom-list') {
      dataToPaginate = customListConfig.entity === 'beneficiaries' ? filteredBeneficiaries : (customListConfig.entity === 'requests' ? filteredRequests : combinedData);
      reportTitle = 'بيان بالمستحقين - تصفية مخصصة';
    }

    const totalPages = dataToPaginate.length > 0 ? Math.ceil(dataToPaginate.length / itemsPerPage) : 1;

    // Helper to generate a single page
    const generatePage = (pageIndex: number, contentHtml: string, isLastPage: boolean = false) => `
      <div class="page-container">
        <div class="border-outer"></div>
        
        <div class="header">
          <div class="header-right">
            <h1 class="org-name">${resolvedOrganizationName}</h1>
            <p class="org-sub">المؤسسة/البرنامج الحالي</p>
            <p class="org-dept">إدارة الدعم الإنساني والمساعدات</p>
          </div>
          <div class="header-center">
            <img src="/branding/logo-icon.png" class="print-logo" />
          </div>
          <div class="header-left">
            <div class="doc-meta-grid">
              <span class="doc-label">رقم التقرير:</span>
              <span class="doc-value">RPT-${format(new Date(), 'yyyyMMdd')}-${(pageIndex + 1).toString().padStart(2, '0')}</span>
              <span class="doc-label">التاريخ:</span>
              <span class="doc-value">${format(new Date(), 'yyyy/MM/dd', { locale: ar })}</span>
              <span class="doc-label">الوقت:</span>
              <span class="doc-value" style="direction: ltr">${format(new Date(), 'HH:mm')}</span>
              <span class="doc-label">الصفحة:</span>
              <span class="doc-value">${pageIndex + 1} من ${totalPages}</span>
            </div>
          </div>
        </div>

        <div class="report-identity">
          <div class="title-ribbon">
            <h1 class="report-title">${reportTitle}</h1>
          </div>
        </div>

        ${pageIndex === 0 ? `
        <div class="meta-info-strip">
          <div class="info-cell">
            <span class="cell-label text-right">فترة الاستخراج:</span>
            <span class="cell-value">${startDate || 'الأرشيف كاملاً'} حتى ${endDate || 'تاريخه'}</span>
          </div>
          <div class="info-cell">
            <span class="cell-label">سنة التشغيل:</span>
            <span class="cell-value">${effectiveYear}</span>
          </div>
          <div class="info-cell">
            <span class="cell-label">القائم بالطباعة:</span>
            <span class="cell-value">${user?.name || 'مسؤول النظام'}</span>
          </div>
        </div>` : ''}

        <div class="table-container">
          ${contentHtml}
        </div>

        <div style="flex-grow: 1;"></div>

        ${isLastPage ? `
        <div class="signatures-official">
          <div class="sig-block">
            <p class="sig-rank">إعداد وتجهيز</p>
            <div class="sig-space"></div>
            <p class="sig-name">${user?.name || '.............'}</p>
          </div>
          <div class="sig-block">
            <p class="sig-rank">مراجعة اللجنة</p>
            <div class="sig-space"></div>
            <p class="sig-name">قسم الرقابة</p>
          </div>
          <div class="sig-block">
            <p class="sig-rank">اعتماد إدارة البرنامج</p>
            <div class="seal-area">
              <div class="seal-placeholder">الختم الرسمي للبرنامج</div>
            </div>
          </div>
        </div>` : ''}

        <div class="footer-official">
          <div class="footer-line"></div>
          <div class="footer-flex">
            <span>${resolvedOrganizationName} - قالب الطباعة الموحد</span>
            <span class="slogan">كرامة محفوظة .. رؤية واضحة .. أثر باقٍ</span>
            <span>طبع بواسطة: ${user?.name || 'النظام'}</span>
          </div>
        </div>
      </div>
    `;

    if (dataToPaginate.length > 0 && activeReport !== 'overview' && activeReport !== 'axes') {
      // Create paginated table pages
      for (let i = 0; i < dataToPaginate.length; i += itemsPerPage) {
        const chunk = dataToPaginate.slice(i, i + itemsPerPage);
        const pageIndex = Math.floor(i / itemsPerPage);
        const isLastPage = (i + itemsPerPage) >= dataToPaginate.length;
        
        let tableHeader = '';
        let tableRows = '';

        if (activeReport === 'beneficiaries') {
          tableHeader = `
            <thead>
              <tr>
                <th style="width: 18pt">#</th>
                <th data-col="beneficiaryCode">الكود</th>
                <th data-col="fullName">الاسم بالكامل</th>
                <th data-col="nationalId">الرقم القومي</th>
                <th data-col="beneficiaryRegion">المنطقة</th>
                <th data-col="address">العنوان</th>
                <th data-col="maritalStatus">الحالة</th>
              </tr>
            </thead>`;
          tableRows = chunk.map((b, idx) => `
            <tr>
              <td>${i + idx + 1}</td>
              <td data-col="beneficiaryCode">${b.beneficiaryCode}</td>
              <td data-col="fullName" style="text-align: right; padding-right: 5px">${b.fullName}</td>
              <td data-col="nationalId">${b.nationalId}</td>
              <td data-col="beneficiaryRegion">${b.city || '-'}</td>
              <td data-col="address" style="text-align: right; padding-right: 5px; font-size: 11px">${b.address}</td>
              <td data-col="maritalStatus">${b.maritalStatus}</td>
            </tr>
          `).join('');
        } else if (activeReport === 'requests') {
          tableHeader = `
            <thead>
              <tr>
                <th style="width: 18pt">#</th>
                <th data-col="createdAt">التاريخ</th>
                <th data-col="fullName">المستفيد</th>
                <th data-col="beneficiaryRegion">المنطقة</th>
                <th data-col="aidCategory">النوع</th>
                <th data-col="totalAmount">المبلغ</th>
                <th data-col="paymentMethod">الصرف</th>
                <th data-col="status">الحالة</th>
              </tr>
            </thead>`;
          tableRows = chunk.map((r, idx) => {
            const ben = beneficiaries.find(b => b.id === r.beneficiaryId);
            return `
              <tr>
                <td>${i + idx + 1}</td>
                <td data-col="createdAt">${formatDate(r.approvedAt || r.createdAt)}</td>
                <td data-col="fullName" style="text-align: right; padding-right: 5px">${ben?.fullName || (r as any).beneficiaryName || `مستفيد محذوف/غير مرتبط - طلب ${r.id.slice(0, 6)}`}</td>
                <td data-col="beneficiaryRegion">${ben?.city || '-'}</td>
                <td data-col="aidCategory">${r.aidCategory}</td>
                <td data-col="totalAmount">${formatEgpFromPiasters(getRequestTotal(r))}</td>
                <td data-col="paymentMethod">${r.paymentMethod}</td>
                <td data-col="status">${r.status === AidStatus.Paid ? 'تم' : r.status === AidStatus.Rejected ? 'مرفوض' : 'قيد'}</td>
              </tr>
            `;
          }).join('');
        } else if (activeReport === 'custom-list') {
          const labels: { [key: string]: string } = {
            fullName: 'الاسم', beneficiaryCode: 'الكود', nationalId: 'القومي', phone: 'الهاتف', address: 'العنوان', 
            maritalStatus: 'الحالة', familyMembers: 'أفراد', incomeSource: 'الدخل', profession: 'المهنة',
            qualification: 'المؤهل', age: 'السن', createdAt: 'التاريخ', aidCategory: 'النوع',
            status: 'الحالة', paymentMethod: 'الصرف', description: 'التفاصيل',
            beneficiaryRegion: 'المنطقة', city: 'المدينة', aidType: 'النوع', totalAmount: 'المبلغ'
          };
          
          tableHeader = `
            <thead>
              <tr>
                <th style="width: 18pt">#</th>
                ${customListConfig.columns.map(col => `<th data-col="${col}">${labels[col] || col}</th>`).join('')}
              </tr>
            </thead>`;
          tableRows = chunk.map((item, idx) => `
            <tr>
              <td>${i + idx + 1}</td>
              ${customListConfig.columns.map(col => {
                let val = item[col];
                // Resolve beneficiary city if we are in requests list and column is region
                if ((col === 'beneficiaryRegion' || col === 'city') && customListConfig.entity === 'requests') {
                    const ben = beneficiaries.find(b => b.id === item.beneficiaryId);
                    val = ben?.city;
                }
                
                if (col === 'createdAt' || col === 'approvedAt') val = formatDate(val);
                if (col === 'totalAmount' && typeof val === 'number') val = formatEgpFromPiasters(val);
                if (col === 'status') {
                  if (val === AidStatus.Paid) val = 'تم';
                  else if (val === AidStatus.Rejected) val = 'مرفوض';
                  else val = 'قيد';
                }
                return `<td data-col="${col}">${val || '-'}</td>`;
              }).join('')}
            </tr>
          `).join('');
        }

        const tableHtml = `
          <table>
            ${tableHeader}
            <tbody>
              ${tableRows}
            </tbody>
          </table>
        `;
        pageHtml += generatePage(pageIndex, tableHtml, isLastPage);
      }
    } else {
      // Single page for overview or axes
      const printContent = document.getElementById('report-to-print');
      pageHtml = generatePage(0, printContent?.innerHTML || '', true);
    }

    printWindow.document.write(`
      <html dir="rtl">
        <head>
          <title>تقرير ${activeReport}</title>
          <style>
            @import url('https://fonts.googleapis.com/css2?family=Amiri:wght@400;700&family=Zain:wght@200;300;400;700;800;900&display=swap');
            
            :root {
              --primary: #0F6A35;
              --accent: #10b981;
              --text-dark: #0f172a;
              --text-muted: #64748b;
              --bg-page: #f8fafc;
              --border: #e2e8f0;
            }

            @page {
              size: A4 portrait;
              margin: 0;
            }

            body { 
              font-family: 'Zain', sans-serif; 
              padding: 0; margin: 0;
              background: #f1f5f9;
              color: var(--text-dark);
              -webkit-print-color-adjust: exact !important;
            }
            
            .page-container {
              width: 210mm;
              height: 297mm;
              padding: 18mm 22mm;
              position: relative;
              background: white;
              margin: 0 auto;
              box-sizing: border-box;
              overflow: hidden;
              display: flex;
              flex-direction: column;
              page-break-after: always;
            }

            @media print {
              body { background: white; }
              .page-container { margin: 0; box-shadow: none; border: none; }
              .page-container:last-child { page-break-after: auto; }
            }

            .border-outer {
              position: absolute;
              top: 8mm; left: 8mm; right: 8mm; bottom: 8mm;
              border: 1.2pt solid var(--primary);
              pointer-events: none;
            }
            .border-inner {
              position: absolute;
              top: 9.5mm; left: 9.5mm; right: 9.5mm; bottom: 9.5mm;
              border: 0.5px solid var(--accent);
              opacity: 0.1;
              pointer-events: none;
            }

            .header {
              display: flex; 
              justify-content: space-between; 
              align-items: flex-start;
              border-bottom: 2pt solid var(--primary); 
              padding-bottom: 1.5mm; 
              margin-bottom: 3mm;
              height: 24mm;
            }

            .header-right { flex: 2; text-align: right; }
            .header-center { flex: 1; text-align: center; }
            .header-left { flex: 2; text-align: left; }

            .org-name { 
              font-family: 'Amiri', serif; 
              color: var(--primary); 
              margin: 0; 
              font-size: 20pt;
              line-height: 1;
              font-weight: 700;
            }
            .org-sub { color: var(--accent); font-weight: 800; margin: 0.5mm 0 0; font-size: 11pt; }
            .org-dept { color: var(--text-muted); font-size: 9pt; margin: 0; font-weight: 700; opacity: 0.8; }

            .print-logo {
              width: 25mm;
              height: 25mm;
              object-fit: contain;
            }

            .doc-meta-grid { 
              display: grid; 
              grid-template-columns: auto 1fr; 
              gap: 0.5mm 3mm; 
              font-size: 8.5pt; 
              direction: rtl;
            }
            .doc-label { font-weight: 800; color: var(--text-muted); text-align: left; }
            .doc-value { font-weight: 700; color: var(--text-dark); text-align: right; }

            .report-identity {
              display: flex;
              align-items: center;
              justify-content: center;
              margin-bottom: 4mm;
            }
            .title-ribbon {
              border-top: 1.2pt solid var(--primary);
              border-bottom: 1.2pt solid var(--primary);
              padding: 1mm 10mm;
              background: #fdfdfd;
            }
            .report-title {
              font-family: 'Amiri', serif;
              font-size: 14pt;
              color: var(--primary);
              margin: 0;
              font-weight: 700;
              text-align: center;
            }

            .meta-info-strip {
              display: grid;
              grid-template-columns: 1.8fr 1.2fr;
              gap: 2mm;
              margin-bottom: 4mm;
              border: 0.5pt solid #e2e8f0;
              padding: 2mm;
              border-radius: 1.2mm;
              background: #fcfcfc;
            }
            .info-cell { display: flex; align-items: center; gap: 3mm; }
            .cell-label { font-size: 8.5pt; color: var(--text-muted); font-weight: 800; min-width: 22mm; }
            .cell-value { font-size: 9pt; font-weight: 900; color: var(--text-dark); }

            .table-container { flex-grow: 1; margin-bottom: 3mm; overflow: hidden; }

            table { 
              width: 100% !important; 
              margin: 0 auto !important;
              border-collapse: collapse !important; 
              table-layout: fixed !important; 
            }
            th { 
              background: #f8fafc !important; 
              color: var(--primary) !important; 
              padding: 1.8mm 1mm !important; 
              font-size: 8.5pt !important; 
              text-align: center !important;
              font-weight: 900 !important;
              border: 0.5pt solid #cbd5e1 !important;
            }
            td { 
              border: 0.5pt solid #e2e8f0 !important; 
              padding: 1.2mm 1mm !important; 
              font-size: 8.5pt !important; 
              font-weight: 700 !important;
              word-wrap: break-word !important;
              text-align: center !important;
              height: 7.8mm;
              overflow: hidden;
            }
            tr:nth-child(even) { background: #fafafa !important; }

            .signatures-official {
              padding: 2mm 0;
              display: grid;
              grid-template-columns: repeat(3, 1fr);
              gap: 5mm;
              text-align: center;
              margin-top: 1mm;
            }
            .sig-rank { font-weight: 800; color: var(--primary); font-size: 10pt; margin-bottom: 1mm; }
            .sig-name { font-size: 9.5pt; color: #475569; margin-top: 0.5mm; font-weight: 700; }
            .sig-space { border-bottom: 1pt dashed #cbd5e1; width: 85%; margin: 0 auto; height: 8mm; }
            
            .seal-area { display: flex; justify-content: center; align-items: center; }
            .seal-placeholder {
              width: 18mm; height: 18mm; 
              border: 1pt dashed #e2e8f0; 
              border-radius: 50%; 
              display: flex; align-items: center; justify-content: center;
              font-size: 7pt; color: #cbd5e1; font-weight: 800;
              padding: 1.5mm; text-align: center;
            }

            .footer-official {
              margin-top: 2mm;
            }
            .footer-line { height: 0.5pt; background: #e2e8f0; margin-bottom: 1mm; }
            .footer-flex {
              display: flex;
              justify-content: space-between;
              font-size: 8pt;
              font-weight: 700;
              color: var(--text-muted);
              opacity: 0.8;
            }
            .slogan { color: var(--primary); font-weight: 900; }
            
            .no-print, button { display: none !important; }
            
            /* Column Widths (Sum = 100%) */
            th[data-col="fullName"], td[data-col="fullName"] { width: 28% !important; text-align: right !important; padding-right: 2mm !important; }
            th[data-col="beneficiaryCode"], td[data-col="beneficiaryCode"] { width: 8% !important; font-family: monospace; }
            th[data-col="nationalId"], td[data-col="nationalId"] { width: 14% !important; font-family: monospace; }
            th[data-col="beneficiaryRegion"], td[data-col="beneficiaryRegion"], th[data-col="city"], td[data-col="city"] { width: 12% !important; }
            th[data-col="address"], td[data-col="address"] { width: 18% !important; font-size: 8pt !important; text-align: right !important; padding-right: 2mm !important; }
            th[data-col="maritalStatus"], td[data-col="maritalStatus"] { width: 8% !important; }
            th[data-col="createdAt"], td[data-col="createdAt"] { width: 10% !important; font-size: 8.5pt !important; }
            th[data-col="aidCategory"], td[data-col="aidCategory"] { width: 10% !important; }
            th[data-col="totalAmount"], td[data-col="totalAmount"] { width: 12% !important; font-family: monospace !important; }
            th[data-col="status"], td[data-col="status"] { width: 8% !important; }
            th[data-col="paymentMethod"], td[data-col="paymentMethod"] { width: 10% !important; }
            th:first-child, td:first-child { width: 20pt !important; background: #fdfdfd !important; font-weight: 900 !important; color: #64748b !important; }
          </style>
        </head>
        <body>
          ${pageHtml}
          <script>
            window.onload = () => {
              setTimeout(() => { window.print(); window.close(); }, 1500);
            };
          </script>
        </body>
      </html>
    `);
    printWindow.document.close();
  };

  return (
    <div className="space-y-8">
      {/* Filters & Navigation */}
      <div className="bg-white p-2 rounded-[2.5rem] border border-slate-100 shadow-sm">
        <div className="p-6 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className={cn("w-10 h-10 rounded-2xl flex items-center justify-center", currentStyle.tab)}>
                <Filter className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-lg font-black text-slate-900">محرك التقارير الذكي</h3>
                <p className="text-xs text-slate-500 font-bold">قم بتخصيص عرض البيانات حسب الفترة أو التصنيف</p>
              </div>
            </div>
            
            <button 
              onClick={handlePrintReport}
              className="px-6 py-3 bg-slate-900 text-white rounded-2xl font-black hover:bg-slate-800 transition-all flex items-center gap-3 shadow-xl active:scale-[0.98]"
            >
              <Printer className="w-5 h-5" />
              <span>طباعة التقرير الحالي</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            <div className="space-y-2">
              <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest mr-1">من تاريخ</label>
              <div className="relative">
                <Calendar className={cn("absolute right-4 top-1/2 -translate-y-1/2 w-4 h-4", currentStyle.icon)} />
                <input 
                  type="date" 
                  className={cn("w-full pl-4 pr-11 py-3 bg-slate-50 border border-slate-100 rounded-2xl font-bold text-slate-700 outline-none transition-all", currentStyle.inputFocus)}
                  value={startDate}
                  onChange={e => setStartDate(e.target.value)}
                />
              </div>
            </div>
            <div className="space-y-2">
              <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest mr-1">إلى تاريخ</label>
              <div className="relative">
                <Calendar className={cn("absolute right-4 top-1/2 -translate-y-1/2 w-4 h-4", currentStyle.icon)} />
                <input 
                  type="date" 
                  className={cn("w-full pl-4 pr-11 py-3 bg-slate-50 border border-slate-100 rounded-2xl font-bold text-slate-700 outline-none transition-all", currentStyle.inputFocus)}
                  value={endDate}
                  onChange={e => setEndDate(e.target.value)}
                />
              </div>
            </div>
            <div className="space-y-2">
              <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest mr-1">تصنيف المساعدة</label>
              <select 
                className={cn("w-full px-5 py-3 bg-slate-50 border border-slate-100 rounded-2xl font-bold text-slate-700 outline-none transition-all appearance-none", currentStyle.inputFocus)}
                value={selectedCategory}
                onChange={e => setSelectedCategory(e.target.value)}
              >
                <option value="All">جميع التصنيفات</option>
                {AID_CATEGORIES.map(cat => <option key={cat} value={cat}>{cat}</option>)}
              </select>
            </div>
            <div className="space-y-2">
              <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest mr-1">المحور / البرنامج</label>
              <select 
                className={cn("w-full px-5 py-3 bg-slate-50 border border-slate-100 rounded-2xl font-bold text-slate-700 outline-none transition-all appearance-none", currentStyle.inputFocus)}
                value={selectedAxis}
                onChange={e => setSelectedAxis(e.target.value)}
              >
                <option value="All">جميع المحاور</option>
                {allAxes.map(axis => <option key={axis} value={axis}>{axis}</option>)}
              </select>
            </div>
            <div className="space-y-2">
              <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest mr-1">النطاق الجغرافي</label>
              <select 
                className={cn("w-full px-5 py-3 bg-slate-50 border border-slate-100 rounded-2xl font-bold text-slate-700 outline-none transition-all appearance-none", currentStyle.inputFocus)}
                value={selectedArea}
                onChange={e => setSelectedArea(e.target.value)}
              >
                <option value="All">جميع المناطق</option>
                {allAreas.map(area => <option key={area} value={area}>{area}</option>)}
              </select>
            </div>
          </div>
        </div>

        <div className="px-6 pb-6 mt-2">
          <div className="flex flex-wrap p-1.5 bg-slate-50 rounded-[1.5rem] border border-slate-100 gap-1">
            {[
              { id: 'overview', label: 'نظرة عامة', icon: LayoutDashboard },
              { id: 'beneficiaries', label: 'بيان المستفيدين', icon: Users },
              { id: 'axes', label: 'المساعدات حسب المحور', icon: BarChart3 },
              { id: 'requests', label: 'سجل المساعدات المفصل', icon: FileText },
              { id: 'custom-list', label: 'إعداد قوائم مخصصة', icon: Settings },
            ].map((tab) => {
              const Icon = tab.icon;
              const isActive = activeReport === tab.id;
              return (
                <button 
                  key={tab.id}
                  onClick={() => setActiveReport(tab.id as any)}
                  className={cn(
                    "flex-1 min-w-[140px] flex items-center justify-center gap-2 px-6 py-3 rounded-2xl text-xs font-black transition-all",
                    isActive 
                      ? "bg-white " + currentStyle.accentText + " shadow-md ring-1 ring-slate-100 scale-[1.02]" 
                      : "text-slate-500 hover:bg-white/50"
                  )}
                >
                  <Icon className={cn("w-4 h-4", isActive ? currentStyle.accentText : "text-slate-400")} />
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div id="report-to-print">
        {activeReport === 'overview' && (
          <div className="space-y-8">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 stats-grid">
              {canSeeBudget && (
                <button
                  type="button"
                  onClick={() => openDetails(
                    'إجمالي المبالغ المصروفة',
                    'يعرض الطلبات التي تم صرفها فعلياً فقط، ولا يشمل المحجوز أو المرفوض أو قيد الدراسة.',
                    filteredRequests.filter(r => r.status === AidStatus.Paid)
                  )}
                  className="text-right bg-white p-6 rounded-[2.5rem] border border-slate-100 shadow-sm relative overflow-hidden group hover:shadow-md transition-all stat-card"
                >
                  <div className={cn("absolute -right-4 -top-4 w-24 h-24 rounded-full opacity-50 group-hover:scale-110 transition-transform no-print", theme === 'warm' ? "bg-amber-50" : theme === 'professional' ? "bg-blue-50" : "bg-emerald-50")} />
                  <div className="relative z-10 flex flex-col h-full justify-between">
                    <div className={cn("w-12 h-12 text-white rounded-2xl flex items-center justify-center shadow-lg mb-4 no-print", currentStyle.accentBg)}>
                      <Banknote className="w-6 h-6" />
                    </div>
                    <div>
                      <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1 stat-label">إجمالي المبالغ المصروفة</p>
                      <p className="text-2xl font-black text-slate-900 font-serif leading-none stat-value">
                        {formatEgpFromPiasters(stats.totalPaid)} <span className="text-xs font-bold text-slate-500">ج.م</span>
                      </p>
                    </div>
                  </div>
                </button>
              )}
              
              <button
                type="button"
                onClick={() => openDetails(
                  'إجمالي عدد الطلبات',
                  'كل طلب مطابق للفترة والفلاتر الحالية، مع استبعاد الحالات الخاصة من العرض العام.',
                  filteredRequests
                )}
                className="text-right bg-white p-6 rounded-[2.5rem] border border-slate-100 shadow-sm relative overflow-hidden group hover:shadow-md transition-all stat-card"
              >
                <div className="absolute -right-4 -top-4 w-24 h-24 bg-blue-50 rounded-full opacity-50 group-hover:scale-110 transition-transform no-print" />
                <div className="relative z-10 flex flex-col h-full justify-between">
                  <div className="w-12 h-12 bg-blue-600 text-white rounded-2xl flex items-center justify-center shadow-lg shadow-blue-200 mb-4 no-print">
                    <Layers className="w-6 h-6" />
                  </div>
                  <div>
                    <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1 stat-label">إجمالي عدد الطلبات</p>
                    <p className="text-2xl font-black text-slate-900 leading-none stat-value">
                      {formatNumber(stats.totalRequests)} <span className="text-xs font-bold text-slate-500">طلب</span>
                    </p>
                  </div>
                </div>
              </button>

              {canSeeBudget && (
                <button
                  type="button"
                  onClick={() => openDetails(
                    'متوسط قيمة المساعدة',
                    'إجمالي المبالغ المصروفة المفلترة ÷ إجمالي عدد الطلبات المفلترة في الفترة الحالية.',
                    filteredRequests.filter(r => r.status === AidStatus.Paid)
                  )}
                  className="text-right bg-white p-6 rounded-[2.5rem] border border-slate-100 shadow-sm relative overflow-hidden group hover:shadow-md transition-all"
                >
                  <div className="absolute -right-4 -top-4 w-24 h-24 bg-slate-50 rounded-full opacity-50 group-hover:scale-110 transition-transform" />
                  <div className="relative z-10 flex flex-col h-full justify-between">
                    <div className="w-12 h-12 bg-slate-900 text-white rounded-2xl flex items-center justify-center shadow-lg shadow-slate-200 mb-4">
                      <Activity className="w-6 h-6" />
                    </div>
                    <div>
                      <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">متوسط قيمة المساعدة</p>
                      <p className="text-2xl font-black text-slate-900 leading-none">
                        {formatEgpFromPiasters(stats.avgAmount)} <span className="text-xs font-bold text-slate-500">ج.م</span>
                      </p>
                    </div>
                  </div>
                </button>
              )}

              {stats.secretCount > 0 && hasPermission(user, PERMISSIONS.VIEW_SECRET_CASES) && (
                <button
                  type="button"
                  onClick={() => openDetails(
                    'حالات خاصة',
                    'مستفيدون معلّمون كحالات خاصة وتظهر تفاصيلهم فقط لمن يملك صلاحية عرض الحالات الخاصة.',
                    requests.filter(r => {
                      const beneficiary = beneficiaries.find(b => b.id === r.beneficiaryId);
                      return Boolean(beneficiary?.isSecret);
                    }),
                    beneficiaries.filter(b => b.isSecret)
                  )}
                  className="text-right bg-amber-600 p-6 rounded-[2.5rem] shadow-lg shadow-amber-100 relative overflow-hidden group transition-all"
                >
                  <div className="absolute -right-4 -top-4 w-24 h-24 bg-white/20 rounded-full opacity-50 group-hover:scale-110 transition-transform" />
                  <div className="relative z-10 flex flex-col h-full justify-between text-white">
                    <div className="w-12 h-12 bg-white/20 backdrop-blur-md text-white rounded-2xl flex items-center justify-center mb-4">
                      <Shield className="w-6 h-6" />
                    </div>
                    <div>
                      <p className="text-[10px] font-black text-white/70 uppercase tracking-widest mb-1">حالات خاصة</p>
                      <p className="text-2xl font-black font-serif leading-none">
                        {formatEgpFromPiasters(stats.secretTotalAmount)} <span className="text-xs font-bold opacity-70">ج.م</span>
                      </p>
                      <p className="text-[10px] font-bold mt-1 opacity-70">({stats.secretCount} مستفيد)</p>
                    </div>
                  </div>
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-5 gap-8">
              <div className="lg:col-span-3 bg-white p-8 rounded-[2.5rem] border border-slate-100 shadow-sm">
                <div className="flex items-center justify-between mb-8">
                  <div className="flex items-center gap-4">
                    <div>
                      <h3 className="text-xl font-black text-slate-900">توزيع المصروفات</h3>
                      <p className="text-xs text-slate-500 font-bold">بناءً على محاور البرامج والتدخلات</p>
                    </div>
                    <button 
                      onClick={() => handlePrintSection('expenditure-distribution', 'تحليل توزيع المصروفات حسب المحاور')}
                      className="p-2 bg-slate-100 text-slate-600 rounded-xl hover:bg-slate-200 transition-all shadow-sm group no-print"
                      title="طباعة هذا القسم فقط"
                    >
                      <Printer className="w-5 h-5 group-hover:scale-110 transition-transform" />
                    </button>
                  </div>
                  <div className="w-10 h-10 bg-slate-50 text-slate-400 rounded-xl flex items-center justify-center">
                    <PieChartIcon className="w-5 h-5" />
                  </div>
                </div>
                
                <div id="expenditure-distribution" className="flex flex-col md:flex-row items-center gap-8 print-section">
                  <div className="relative h-64 w-64 flex-shrink-0">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={data}
                          cx="50%"
                          cy="50%"
                          innerRadius={60}
                          outerRadius={100}
                          paddingAngle={8}
                          dataKey="value"
                          stroke="none"
                        >
                          {data.map((entry, index) => (
                            <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                          ))}
                        </Pie>
                        <Tooltip 
                          contentStyle={{ borderRadius: '16px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)', padding: '12px' }}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                    <div className="absolute inset-0 flex items-center justify-center flex-col pointer-events-none">
                      <span className="text-[10px] font-black text-slate-400 uppercase tracking-tighter">الإجمالي</span>
                      <span className="text-sm font-black text-slate-900">{formatEgpFromPiasters(stats.totalPaidAid + stats.secretTotalAmount)}</span>
                    </div>
                  </div>

                  <div className="flex-1 grid grid-cols-1 gap-3 w-full">
                    {data.map((item, i) => (
                      <div key={i} className="flex justify-between items-center p-4 bg-slate-50 rounded-2xl border border-slate-100/50 group hover:bg-white hover:shadow-md transition-all">
                        <div className="flex items-center gap-3">
                          <div className="w-3 h-3 rounded-full shadow-sm" style={{ backgroundColor: COLORS[i % COLORS.length] }}></div>
                          <span className="text-xs text-slate-600 font-black">{item.name}</span>
                        </div>
                        <div className="text-left">
                          <p className="text-xs font-black text-slate-900">{formatEgpFromPiasters(item.value)} ج.م</p>
                          <p className="text-[10px] font-bold text-slate-400">{ (item.value && stats.totalPaid) ? ((item.value / stats.totalPaid) * 100).toFixed(1) : "0.0"}%</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="lg:col-span-2 bg-slate-900 p-8 rounded-[2.5rem] shadow-2xl relative overflow-hidden">
                <div className="absolute top-0 left-0 w-full h-full opacity-10 pointer-events-none">
                  <div className="absolute -top-20 -left-20 w-64 h-64 bg-emerald-500 rounded-full blur-3xl" />
                  <div className="absolute -bottom-20 -right-20 w-64 h-64 bg-blue-500 rounded-full blur-3xl" />
                </div>
                
                <div className="relative z-10 flex flex-col h-full">
                  <div className="flex items-center gap-3 mb-8">
                    <div className="w-10 h-10 bg-emerald-500 text-white rounded-xl flex items-center justify-center">
                      <Activity className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="text-lg font-black text-white">نبض العمليات</h3>
                      <p className="text-[10px] text-emerald-400 font-bold uppercase tracking-widest">إحصائيات الفرز الذكي</p>
                    </div>
                  </div>

                  <div className="space-y-3 flex-1">
                    <ReportStat label="أسر صُرف لها بالفترة" value={stats.paidFamiliesCount} dark onClick={() => openDetails('أسر صُرف لها بالفترة', 'عدد الأسر الفريدة التي صُرفت لها مساعدات Paid ضمن الفترة والفلاتر الحالية.', filteredRequests.filter(r => r.status === AidStatus.Paid))} />
                    <ReportStat label="أسر مسجلة بالموسوعة" value={filteredBeneficiaries.length} dark onClick={() => openDetails('أسر مسجلة بالموسوعة', 'الأسر المسجلة ضمن الفترة المختارة (تاريخ التسجيل).', [], filteredBeneficiaries.filter(b => !b.isSecret))} />
                    {stats.secretCount > 0 && <ReportStat label="حالات خاصة" value={stats.secretCount} dark isWarning onClick={() => openDetails('حالات خاصة', 'حالات سرية لا تظهر إلا لمن لديه صلاحية VIEW_SECRET_CASES.', requests.filter(r => beneficiaries.find(b => b.id === r.beneficiaryId)?.isSecret), beneficiaries.filter(b => b.isSecret))} />}
                    <ReportStat label="طلبات المساعدات المفلترة" value={filteredRequests.length} dark onClick={() => openDetails('طلبات المساعدات المفلترة', 'كل الطلبات المطابقة للفترة والتصنيفات والفلاتر الحالية.', filteredRequests)} />
                    <ReportStat label="طلبات محجوزة (تحت الدراسة)" value={filteredRequests.filter(r => r.status === AidStatus.Reserved).length} dark isInfo onClick={() => openDetails('طلبات محجوزة / تحت الدراسة', 'طلبات لم تدخل المصروف الفعلي بعد وتظل بنداً تشغيلياً للمراجعة.', filteredRequests.filter(r => r.status === AidStatus.Reserved))} />
                    <ReportStat label="طلبات تم صرفها بالفترة" value={filteredRequests.filter(r => r.status === AidStatus.Paid).length} dark isSuccess onClick={() => openDetails('طلبات تم صرفها بالفترة', 'طلبات Paid فقط وهي الوحيدة التي تدخل في المصروفات الفعلية.', filteredRequests.filter(r => r.status === AidStatus.Paid))} />
                    <ReportStat label="طلبات مرفوضة بالفترة" value={filteredRequests.filter(r => r.status === AidStatus.Rejected).length} dark isDanger onClick={() => openDetails('طلبات مرفوضة بالفترة', 'طلبات مرفوضة ولا تدخل في المحجوز أو المصروف.', filteredRequests.filter(r => r.status === AidStatus.Rejected))} />
                    <ReportStat label="طلبات قيد الإجراء" value={filteredRequests.filter(r => r.status !== AidStatus.Paid && r.status !== AidStatus.Rejected).length} dark isInfo onClick={() => openDetails('طلبات قيد الإجراء', 'طلبات لم تُصرف ولم تُرفض بعد: انتظار، حجز، فحص، مالية، أو اعتماد غير مصروف.', filteredRequests.filter(r => r.status !== AidStatus.Paid && r.status !== AidStatus.Rejected))} />
                  </div>
                  
                  <div className="mt-8 p-4 bg-white/5 rounded-2xl border border-white/10">
                    <p className="text-[10px] text-white/50 font-bold text-center leading-relaxed">
                      هذه البيانات تعكس نتائج الفرز الحالي بناءً على الفترة المختارة والتصنيفات المحددة أعلاه.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {activeReport === 'beneficiaries' && (
          <div className="bg-white rounded-[2.5rem] border border-slate-100 shadow-sm overflow-hidden" id="report-to-print">
             <div className="p-8 border-b border-slate-50 bg-slate-50/50 flex items-center justify-between">
                <div>
                   <h3 className="text-xl font-black text-slate-900">سجل المستفيدين</h3>
                   <p className="text-xs text-slate-500 font-bold">عرض شامل لكافة الحالات المسجلة في برنامج المساعدات</p>
                </div>
                <Users className="w-6 h-6 text-emerald-600" />
             </div>
             <div className="overflow-x-auto">
               <table className="w-full text-sm text-right border-collapse">
                 <thead>
                   <tr className="bg-slate-900 text-white border-b border-slate-800">
                     <th className="px-4 py-5 font-black text-[10px] uppercase tracking-widest text-white/60 w-6 text-center">#</th>
                     <th data-col="beneficiaryCode" className="px-6 py-5 font-black text-[10px] uppercase tracking-widest text-white/60">كود المستفيد</th>
                     <th data-col="fullName" className="px-6 py-5 font-black text-[10px] uppercase tracking-widest text-white/60">الاسم بالكامل</th>
                     <th data-col="nationalId" className="px-6 py-5 font-black text-[10px] uppercase tracking-widest text-white/60">الرقم القومي</th>
                     <th data-col="address" className="px-6 py-5 font-black text-[10px] uppercase tracking-widest text-white/60">العنوان بالتفصيل</th>
                     <th data-col="maritalStatus" className="px-6 py-5 font-black text-[10px] uppercase tracking-widest text-white/60">الحالة الإجتماعية</th>
                   </tr>
                 </thead>
                 <tbody className="divide-y divide-slate-100">
                   {filteredBeneficiaries.slice(0, 500).map((b, idx) => (
                     <tr key={b.id} className="hover:bg-slate-50 transition-all group">
                       <td className="px-4 py-5 text-center text-slate-400 font-bold">{idx + 1}</td>
                       <td data-col="beneficiaryCode" className="px-6 py-5 font-mono text-xs text-emerald-600 font-black">{b.beneficiaryCode}</td>
                       <td data-col="fullName" className="px-6 py-5 font-black text-slate-900 break-words max-w-[200px]">{b.fullName}</td>
                       <td data-col="nationalId" className="px-6 py-5 font-mono text-slate-600 font-bold">{b.nationalId}</td>
                       <td data-col="address" className="px-6 py-5 text-xs text-slate-500 font-bold">{b.address}</td>
                       <td data-col="maritalStatus" className="px-6 py-5">
                         <span className="px-3 py-1 bg-slate-100 text-slate-700 rounded-full text-[10px] font-black">{b.maritalStatus}</span>
                       </td>
                     </tr>
                   ))}
                   {filteredBeneficiaries.length === 0 && (
                     <tr>
                       <td colSpan={6} className="px-6 py-12 text-center">
                         <div className="flex flex-col items-center gap-2 text-slate-400">
                           <SearchX className="w-12 h-12 opacity-20" />
                           <p className="font-bold">لا يوجد نتائج تطابق الفرز الحالي</p>
                         </div>
                       </td>
                     </tr>
                   )}
                 </tbody>
               </table>
             </div>
             {beneficiaries.length > 100 && (
               <div className="p-6 bg-slate-50 text-center border-t border-slate-100">
                 <p className="text-xs text-slate-400 font-bold flex items-center justify-center gap-2">
                   <Info className="w-4 h-4" />
                   تم عرض أول ١٠٠ مستفيد فقط حفاظاً على أداء المتصفح. يمكنك استخدام الفرز لتخصيص النتائج.
                 </p>
               </div>
             )}
          </div>
        )}

        {activeReport === 'axes' && (
          <div className="bg-white rounded-[2.5rem] border border-slate-100 shadow-sm overflow-hidden">
            <div className="p-8 border-b border-slate-50 bg-slate-50/50 flex items-center justify-between">
               <div>
                  <h3 className="text-xl font-black text-slate-900">المنصرف حسب المحاور</h3>
                  <p className="text-xs text-slate-500 font-bold">تحليل تفصيلي للنفقات بناءً على محاور برامج هذا العمل</p>
               </div>
               <BarChart3 className="w-6 h-6 text-emerald-600" />
            </div>
            
            <div className="p-8">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {data.map((item, index) => {
                  const count = filteredRequests.filter(r => {
                    const hasMatchingItem = r.aidItems?.some(ai => normalizeString(ai.programAxis || ai.type) === normalizeString(item.name));
                    return hasMatchingItem && r.status === AidStatus.Paid;
                  }).length;
                  const percentage = (item.value / (stats.totalPaid || 1)) * 100;
                  
                  return (
                    <button
                      key={index}
                      type="button"
                      onClick={() => openDetails(
                        `تفاصيل محور ${item.name}`,
                        'طلبات هذا المحور المصروفة فعلياً في الفترة المحددة. المحجوز وقيد الدراسة لا يدخلان في قيمة المنصرف.',
                        filteredRequests.filter(r =>
                          r.status === AidStatus.Paid &&
                          r.aidItems?.some(ai => normalizeString(ai.programAxis || ai.type) === normalizeString(item.name))
                        )
                      )}
                      className="text-right p-6 bg-slate-50 rounded-[2rem] border border-slate-100 hover:bg-white hover:shadow-xl transition-all group"
                    >
                      <div className="flex justify-between items-start mb-6">
                        <div className="flex items-center gap-4">
                          <div className="w-12 h-12 bg-white rounded-2xl flex items-center justify-center border border-slate-100 text-emerald-600 shadow-sm transition-transform group-hover:scale-110">
                            <Target className="w-6 h-6" />
                          </div>
                          <div>
                            <p className="text-xs font-black text-emerald-600 uppercase tracking-widest mb-1">{item.name}</p>
                            <p className="text-2xl font-black text-slate-900 font-serif leading-none">{formatEgpFromPiasters(item.value)} <span className="text-xs font-bold text-slate-400">ج.م</span></p>
                          </div>
                        </div>
                        <div className="px-3 py-1.5 bg-emerald-100 text-emerald-700 rounded-xl text-[10px] font-black shadow-sm">
                          {count} حالة مستفيدة
                        </div>
                      </div>
                      
                      <div className="space-y-2">
                        <div className="flex justify-between items-center text-[10px] font-black text-slate-400">
                          <span>نسبة المشاركة</span>
                          <span>{percentage.toFixed(1)}%</span>
                        </div>
                        <div className="w-full bg-slate-200/50 h-3 rounded-full overflow-hidden p-0.5">
                          <div 
                            className="h-full bg-gradient-to-l from-emerald-500 to-emerald-400 rounded-full shadow-sm shadow-emerald-100/50 transition-all duration-1000" 
                            style={{ width: `${percentage}%` }}
                          />
                        </div>
                      </div>
                    </button>
                  );
                })}
                {data.length === 0 && (
                  <div className="col-span-full py-20 text-center">
                    <div className="w-20 h-20 bg-slate-50 rounded-full flex items-center justify-center mx-auto mb-4 border border-slate-100">
                      <BarChart3 className="w-10 h-10 text-slate-200" />
                    </div>
                    <p className="text-slate-400 font-bold">لا توجد بيانات متاحة لهذا العرض في الفترة المختارة</p>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {activeReport === 'custom-list' && (
          <div className="space-y-8">
            <div className="bg-white p-8 rounded-3xl border border-slate-100 shadow-sm no-print">
              <h3 className="text-lg font-bold text-slate-900 mb-6 flex items-center gap-2">
                <ListChecks className="w-5 h-5 text-emerald-600" />
                أدوات بناء القائمة المخصصة
              </h3>
              
              <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                <div className="space-y-4">
                  <label className="text-sm font-black text-slate-400 uppercase tracking-widest block">نوع البيانات المستهدفة</label>
                  <div className="flex flex-wrap gap-4">
                    <button 
                      onClick={() => setCustomListConfig(prev => ({ ...prev, entity: 'beneficiaries', columns: ['fullName', 'beneficiaryCode', 'nationalId', 'phone', 'address'] }))}
                      className={cn(
                        "flex-1 min-w-[150px] p-4 rounded-2xl border-2 transition-all text-center font-bold",
                        customListConfig.entity === 'beneficiaries' ? "border-emerald-500 bg-emerald-50 text-emerald-700" : "border-slate-100 hover:border-slate-200"
                      )}
                    >
                      بيانات المستفيدين
                    </button>
                    <button 
                      onClick={() => setCustomListConfig(prev => ({ ...prev, entity: 'requests', columns: ['createdAt', 'aidCategory', 'status'] }))}
                      className={cn(
                        "flex-1 min-w-[150px] p-4 rounded-2xl border-2 transition-all text-center font-bold",
                        customListConfig.entity === 'requests' ? "border-emerald-500 bg-emerald-50 text-emerald-700" : "border-slate-100 hover:border-slate-200"
                      )}
                    >
                      سجل المساعدات
                    </button>
                    <button 
                      onClick={() => setCustomListConfig(prev => ({ ...prev, entity: 'combined', columns: ['fullName', 'beneficiaryRegion', 'aidType', 'totalAmount', 'status'] }))}
                      className={cn(
                        "flex-1 min-w-[150px] p-4 rounded-2xl border-2 transition-all text-center font-bold",
                        customListConfig.entity === 'combined' ? "border-emerald-500 bg-emerald-50 text-emerald-700" : "border-slate-100 hover:border-slate-200"
                      )}
                    >
                      تقرير مدمج
                    </button>
                  </div>
                </div>

                <div className="space-y-4">
                  <label className="text-sm font-black text-slate-400 uppercase tracking-widest block">الأعمدة المطلوب عرضها</label>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {(customListConfig.entity === 'beneficiaries' ? 
                      ['fullName', 'beneficiaryCode', 'nationalId', 'phone', 'address', 'maritalStatus', 'familyMembers', 'incomeSource', 'profession', 'qualification', 'age'] : 
                      customListConfig.entity === 'requests' ?
                      ['createdAt', 'aidCategory', 'status', 'paymentMethod', 'description'] :
                      ['fullName', 'nationalId', 'phone', 'beneficiaryRegion', 'aidType', 'totalAmount', 'status', 'createdAt', 'paymentMethod']
                    ).map(col => {
                      const labels: { [key: string]: string } = {
                        fullName: 'الاسم', beneficiaryCode: 'كود المستفيد', nationalId: 'الرقم القومي', phone: 'الهاتف', address: 'العنوان', 
                        maritalStatus: 'الحالة الإجتماعية', familyMembers: 'أفراد الأسرة', incomeSource: 'مصدر الدخل', profession: 'المهنة',
                        qualification: 'المؤهل', age: 'السن', createdAt: 'التاريخ', aidCategory: 'نوع المساعدة',
                        status: 'الحالة', paymentMethod: 'طريقة الصرف', description: 'التفاصيل',
                        beneficiaryRegion: 'المنطقة/الحي', aidType: 'نوع المساعدة', totalAmount: 'المبلغ'
                      };
                      const isSelected = customListConfig.columns.includes(col);
                      return (
                        <button 
                          key={col}
                          onClick={() => {
                            setCustomListConfig(prev => ({
                              ...prev,
                              columns: isSelected ? prev.columns.filter(c => c !== col) : [...prev.columns, col]
                            }));
                          }}
                          className={cn(
                            "px-3 py-2 rounded-lg text-[10px] sm:text-xs font-bold transition-all border",
                            isSelected ? "bg-slate-900 text-white border-slate-900" : "bg-white text-slate-500 border-slate-100 hover:bg-slate-50"
                          )}
                        >
                          {labels[col] || col}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>

            <div className="bg-white p-8 rounded-3xl border border-slate-100 shadow-sm overflow-x-auto" id="report-to-print">
              <div className="flex flex-col md:flex-row justify-between items-center mb-6 gap-4">
                <div className="flex items-center gap-4 flex-1 w-full">
                  <h3 className="text-lg font-bold text-slate-900 whitespace-nowrap">المعاينة المباشرة للقائمة</h3>
                  <div className="relative flex-1 group">
                    <Search className="absolute right-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 group-focus-within:text-emerald-500 transition-colors" />
                    <input 
                      type="text" 
                      placeholder="بحث في القائمة المخصصة..." 
                      className="w-full pl-4 pr-11 py-2 bg-slate-50 border border-slate-100 rounded-xl text-xs focus:ring-2 focus:ring-emerald-500 transition-all"
                      value={searchTerm}
                      onChange={e => setSearchTerm(e.target.value)}
                    />
                  </div>
                </div>
                <span className="text-xs font-bold text-slate-400 bg-slate-50 px-3 py-1 rounded-full border border-slate-100">
                  عدد السجلات المطابقة: {
                    customListConfig.entity === 'beneficiaries' ? filteredBeneficiaries.length : 
                    customListConfig.entity === 'requests' ? filteredRequests.length : 
                    combinedData.length
                  }
                </span>
              </div>
              <table className="w-full text-sm text-right border-collapse" id="custom-list-table">
                <thead>
                  <tr className="bg-slate-50 text-slate-600 border-b border-slate-100">
                    <th className="px-2 py-3 font-bold text-center w-10">#</th>
                    {customListConfig.columns.map(col => {
                      const labels: { [key: string]: string } = {
                        fullName: 'الاسم', beneficiaryCode: 'كود المستفيد', nationalId: 'الرقم القومي', phone: 'الهاتف', address: 'العنوان', 
                        maritalStatus: 'الحالة الإجتماعية', familyMembers: 'أفراد الأسرة', incomeSource: 'مصدر الدخل', profession: 'المهنة',
                        qualification: 'المؤهل', age: 'السن', createdAt: 'التاريخ', aidCategory: 'نوع المساعدة',
                        status: 'الحالة', paymentMethod: 'طريقة الصرف', description: 'التفاصيل',
                        beneficiaryRegion: 'المنطقة/الحي', aidType: 'نوع المساعدة', totalAmount: 'المبلغ'
                      };
                      return <th key={col} data-col={col} className="px-4 py-3 font-bold">{labels[col] || col}</th>;
                    })}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-50">
                  {(
                    customListConfig.entity === 'beneficiaries' ? filteredBeneficiaries : 
                    customListConfig.entity === 'requests' ? filteredRequests : 
                    combinedData
                  ).map((item: any, index: number) => (
                    <tr key={item.id} className="hover:bg-slate-50/50">
                      <td className="px-2 py-3 text-xs font-bold text-slate-400 text-center">{index + 1}</td>
                      {customListConfig.columns.map(col => {
                        let val = item[col];
                        if (col === 'createdAt' || col === 'approvedAt' || col === 'requestDate') val = formatDate(val);
                        if (col === 'totalAmount' && typeof val === 'number') val = `${formatEgpFromPiasters(val)} ج.م`;
                        if (col === 'status') {
                          if (val === AidStatus.Paid) val = 'تم الصرف';
                          else if (val === AidStatus.Rejected) val = 'مرفوض';
                          else val = 'قيد المعالجة';
                        }
                        return <td key={col} data-col={col} className="px-4 py-3 text-xs font-medium break-words">{val || '-'}</td>;
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {activeReport === 'requests' && (
          <div className="bg-white p-8 rounded-3xl border border-slate-100 shadow-sm overflow-x-auto" id="report-to-print">
             <h3 className="text-lg font-bold text-slate-900 mb-6">سجل المساعدات المنفذة (بالفترة المحددة)</h3>
             <table className="w-full text-sm text-right border-collapse">
               <thead>
                 <tr className="bg-slate-50 text-slate-600 border-b border-slate-100">
                   <th className="px-2 py-3 font-bold text-center w-6">#</th>
                   <th data-col="createdAt" className="px-4 py-3 font-bold">التاريخ</th>
                   <th data-col="fullName" className="px-4 py-3 font-bold">المستفيد</th>
                   <th data-col="aidCategory" className="px-4 py-3 font-bold">نوع المساعدة</th>
                   <th data-col="totalAmount" className="px-4 py-3 font-bold">المبلغ</th>
                   <th data-col="paymentMethod" className="px-4 py-3 font-bold text-left">طريقة الصرف</th>
                   <th data-col="status" className="px-4 py-3 font-bold text-center">الحالة</th>
                 </tr>
               </thead>
               <tbody className="divide-y divide-slate-50">
                 {filteredRequests.map((r, idx) => {
                   const beneficiary = beneficiaries.find(b => b.id === r.beneficiaryId);
                   return (
                     <tr key={r.id}>
                       <td className="px-2 py-3 text-center text-slate-400 font-bold">{idx + 1}</td>
                       <td data-col="createdAt" className="px-4 py-3">{formatDate(r.approvedAt || r.createdAt)}</td>
                       <td className="px-4 py-3">
                         <p className="font-bold break-words max-w-[200px]">{getBeneficiaryLabel(r)}</p>
                         <p className="text-[10px] text-slate-400">{beneficiary?.beneficiaryCode || r.beneficiaryId}</p>
                       </td>
                       <td className="px-4 py-3">
                         <span className="px-2 py-0.5 bg-slate-100 rounded-full text-[10px] font-bold text-slate-600">
                           {r.aidCategory}
                         </span>
                       </td>
                       <td data-col="totalAmount" className="px-4 py-3 font-bold text-emerald-600">{formatEgpFromPiasters(getRequestTotal(r))} ج.م</td>
                       <td className="px-4 py-3 text-xs">{r.paymentMethod}</td>
                       <td className="px-4 py-3">
                         <span className={cn(
                           "px-2 py-0.5 rounded-full text-[10px] font-bold",
                           r.status === AidStatus.Paid ? "bg-emerald-100 text-emerald-600" :
                           r.status === AidStatus.Rejected ? "bg-red-100 text-red-600" :
                           "bg-amber-100 text-amber-600"
                         )}>
                           {r.status === AidStatus.Paid ? 'تم الصرف' : 
                            r.status === AidStatus.Rejected ? 'مرفوض' : 'قيد المعالجة'}
                         </span>
                       </td>
                     </tr>
                   );
                 })}
               </tbody>
             </table>
          </div>
        )}
      </div>

      {detailModal && (
        <div className="fixed inset-0 z-[100] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4 no-print" dir="rtl">
          <div className="bg-white w-full max-w-5xl max-h-[88vh] rounded-3xl shadow-2xl border border-slate-100 overflow-hidden flex flex-col">
            <div className="p-6 border-b border-slate-100 flex items-start justify-between gap-4">
              <div>
                <h3 className="text-xl font-black text-slate-900">{detailModal.title}</h3>
                <p className="text-xs font-bold text-slate-500 mt-1 leading-relaxed">{detailModal.description}</p>
              </div>
              <button
                type="button"
                onClick={() => setDetailModal(null)}
                className="w-10 h-10 rounded-2xl bg-slate-100 text-slate-500 hover:bg-slate-200 flex items-center justify-center"
                title="إغلاق"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-6">
              {detailModal.beneficiaries && detailModal.beneficiaries.length > 0 && (
                <div>
                  <h4 className="text-sm font-black text-slate-700 mb-3">المستفيدون المرتبطون</h4>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {detailModal.beneficiaries.slice(0, 80).map(beneficiary => (
                      <div key={beneficiary.id} className="p-4 rounded-2xl bg-slate-50 border border-slate-100">
                        <p className="font-black text-slate-900">{beneficiary.fullName}</p>
                        <p className="text-[11px] font-bold text-slate-500 mt-1">{beneficiary.beneficiaryCode} • {beneficiary.city || beneficiary.neighborhood || 'بدون نطاق'}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <div className="flex items-center justify-between mb-3">
                  <h4 className="text-sm font-black text-slate-700">الطلبات المرتبطة</h4>
                  {detailModal.requests.length > 0 && (
                    <button
                      type="button"
                      onClick={() => focusRequests(detailModal.requests)}
                      className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-black hover:bg-slate-800"
                    >
                      فتحها في سجل المساعدات
                    </button>
                  )}
                </div>

                {detailModal.requests.length === 0 ? (
                  <div className="p-8 text-center rounded-2xl bg-slate-50 border border-slate-100 text-slate-400 font-bold">
                    لا توجد طلبات مرتبطة بهذا الرقم ضمن الفلاتر الحالية.
                  </div>
                ) : (
                  <div className="overflow-x-auto border border-slate-100 rounded-2xl">
                    <table className="w-full text-sm text-right">
                      <thead className="bg-slate-50 text-slate-500">
                        <tr>
                          <th className="px-4 py-3 font-black">المستفيد</th>
                          <th className="px-4 py-3 font-black">المحور</th>
                          <th className="px-4 py-3 font-black">الحالة</th>
                          <th className="px-4 py-3 font-black">القيمة</th>
                          <th className="px-4 py-3 font-black text-center">إجراءات</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {detailModal.requests.map(request => (
                          <tr key={request.id} className="hover:bg-slate-50/70">
                            <td className="px-4 py-3">
                              <p className="font-black text-slate-900">{getBeneficiaryLabel(request)}</p>
                              <p className="text-[10px] text-slate-400 font-bold">{request.id}</p>
                            </td>
                            <td className="px-4 py-3 text-xs font-bold text-slate-600">{request.aidCategory}</td>
                            <td className="px-4 py-3">
                              <span className="px-2 py-1 rounded-full bg-slate-100 text-slate-600 text-[10px] font-black">{request.status}</span>
                            </td>
                            <td className="px-4 py-3 font-black text-emerald-600">{formatEgpFromPiasters(getRequestTotal(request))} ج.م</td>
                            <td className="px-4 py-3">
                              <div className="flex items-center justify-center gap-2">
                                <button type="button" onClick={() => focusRequests([request])} className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center" title="فتح التفاصيل في سجل المساعدات">
                                  <Eye className="w-4 h-4" />
                                </button>
                                <button type="button" onClick={() => focusRequests([request])} className="w-8 h-8 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center disabled:opacity-40" disabled={!hasPermission(user, PERMISSIONS.CREATE_AID_REQUESTS)} title="التعديل من سجل المساعدات حسب الصلاحيات">
                                  <Edit2 className="w-4 h-4" />
                                </button>
                                <button type="button" onClick={() => focusRequests([request])} className="w-8 h-8 rounded-lg bg-red-50 text-red-600 flex items-center justify-center disabled:opacity-40" disabled={!hasPermission(user, PERMISSIONS.DELETE_AID_REQUESTS)} title="الحذف الآمن من سجل المساعدات حسب الصلاحيات">
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function ReportStat({ label, value, dark, isSuccess, isDanger, isWarning, isInfo, onClick }: { 
  label: string, 
  value: number | string, 
  dark?: boolean, 
  isSuccess?: boolean, 
  isDanger?: boolean, 
  isWarning?: boolean,
  isInfo?: boolean,
  onClick?: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
      "flex justify-between items-center p-5 rounded-2xl border transition-all",
      onClick && "cursor-pointer",
      dark 
        ? "bg-white/5 border-white/10 hover:bg-white/10" 
        : "bg-slate-50 border-slate-100 hover:bg-white hover:shadow-sm"
    )}>
      <span className={cn(
        "text-xs font-black uppercase tracking-tight",
        dark ? "text-white/60" : "text-slate-500"
      )}>
        {label}
      </span>
      <div className="flex items-center gap-2">
        <span className={cn(
          "text-xl font-black",
          dark ? "text-white" : "text-slate-900",
          isSuccess && "text-emerald-500",
          isDanger && "text-red-500",
          isWarning && "text-amber-500",
          isInfo && "text-blue-500"
        )}>
          {typeof value === 'number' ? formatNumber(value) : value}
        </span>
        {isSuccess && <CheckCircle2 className="w-4 h-4 text-emerald-500" />}
        {isDanger && <XCircle className="w-4 h-4 text-red-500" />}
        {isWarning && <Shield className="w-4 h-4 text-amber-500" />}
        {isInfo && <Clock className="w-4 h-4 text-blue-500" />}
      </div>
    </button>
  );
}
