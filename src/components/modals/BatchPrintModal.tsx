import { useState, useMemo } from 'react';
import { Printer, X, Users, AlertCircle } from 'lucide-react';
import { toast } from 'sonner';
import { motion } from 'framer-motion';
import { Beneficiary, AidRequest, User } from '../../types';
import { BRANDING } from '../../config/branding';
import { activeOrgNameModule } from '../../lib/tenant/activeOrgName';
import { formatDate, getRequestTotal, formatEgpFromPiasters } from '../../lib/utils';
import { escapeHtml } from '../../lib/security/escapeHtml';

export function BatchPrintModal({ onClose, beneficiaries, requests, user, title }: { onClose: () => void, beneficiaries: Beneficiary[], requests: AidRequest[], user: User, title?: string }) {
  const [dateRange, setDateRange] = useState({ start: '', end: '' });
  const filteredBeneficiaries = useMemo(() => {
    if (!dateRange.start && !dateRange.end) return [];
    
    return beneficiaries.filter(b => {
      const targetDate = b.applicationDate ? new Date(b.applicationDate) : new Date(b.createdAt);
      const start = dateRange.start ? new Date(dateRange.start) : new Date(0);
      const end = dateRange.end ? new Date(dateRange.end) : new Date();
      // Set end time to end of day
      end.setHours(23, 59, 59, 999);
      
      return targetDate >= start && targetDate <= end;
    }).sort((a, b) => a.fullName.localeCompare(b.fullName, 'ar'));
  }, [beneficiaries, dateRange]);
  const handlePrint = () => {
    if (filteredBeneficiaries.length === 0) {
      toast.error('لا يوجد مستفيدين في هذه الفترة');
      return;
    }
    const printWindow = window.open('', '_blank');
    if (!printWindow) return;
    let html = `
      <html>
        <head>
          <title>طباعة ملفات المستفيدين - دفعة</title>
          <style>
            @import url('https://fonts.googleapis.com/css2?family=Noto+Sans+Arabic:wght@400;500;600;700;800;900&display=swap');
            @page { size: A4; margin: 0; }
            body { 
              margin: 0; 
              padding: 0; 
              font-family: "Noto Sans Arabic", sans-serif;
              direction: rtl;
              -webkit-print-color-adjust: exact;
              print-color-adjust: exact;
              font-size: 13px;
            }
            .page {
              page-break-after: always;
              padding: 12mm;
              box-sizing: border-box;
              height: 297mm;
              overflow: hidden;
              position: relative;
              background: white;
            }
            .page:last-child {
              page-break-after: auto;
            }
            .print-header {
              text-align: center;
              margin-bottom: 8px;
              display: flex;
              align-items: center;
              justify-content: space-between;
              border-bottom: 3px solid #0F6A35;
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
            .profile-card-logo { width: 50px; height: 50px; border-radius: 10px; object-fit: cover; }
            .profile-card-title { font-weight: 940; font-size: 19px; color: #0F6A35; }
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
              background: #f1f5f9 !important;
              padding: 5px 15px !important;
              border-right: 5px solid #0F6A35 !important;
              font-weight: 800;
              margin-bottom: 8px !important;
              font-size: 14px;
              -webkit-print-color-adjust: exact;
            }
            .print-grid {
              display: grid;
              grid-template-columns: repeat(3, 1fr);
              gap: 5px 25px;
            }
            .detail-row {
              display: flex;
              justify-content: space-between;
              padding: 2px 0;
              border-bottom: 1px dashed #f1f5f9;
            }
            .label { color: #475569; font-weight: 700; font-size: 11px; }
            .value { font-weight: 800; color: #000; font-size: 13px; text-align: left; overflow-wrap: break-word; max-width: 65%; }
            .notes-box {
              background: #f8fafc !important;
              padding: 12px;
              border-radius: 8px;
              font-size: 14px;
              font-weight: 700;
              line-height: 1.5;
              border: 1px solid #e2e8f0;
              white-space: pre-wrap;
              min-height: 45px;
              max-height: 120px;
              overflow: hidden;
              -webkit-print-color-adjust: exact;
            }
            .aid-table {
              width: 100%;
              border-collapse: collapse;
            }
            .aid-table th, .aid-table td {
              border: 1px solid #e2e8f0;
              padding: 6px 12px;
              text-align: right;
              font-size: 12px;
            }
            .aid-table th { background: #f8fafc; font-weight: 900; }
            .footer {
              position: absolute;
              bottom: 12mm;
              left: 12mm;
              right: 12mm;
              border-top: 1px solid #eee;
              padding-top: 8px;
              text-align: center;
              font-size: 11px;
              color: #666;
            }
          </style>
        </head>
        <body>
    `;
    filteredBeneficiaries.forEach(beneficiary => {
      const benRequests = requests
        .filter(r => r.beneficiaryId === beneficiary.id)
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      html += `
        <div class="page">
          <div class="profile-card">
            <div class="profile-card-content">
              <div class="profile-card-header">
                <img src="${escapeHtml(BRANDING.logos.print)}" class="profile-card-logo" />
                <span class="profile-card-title">${escapeHtml(activeOrgNameModule)}</span>
              </div>
              <p class="profile-card-label">اسم المستفيد</p>
              <p class="profile-card-value">${escapeHtml(beneficiary.fullName)}</p>
              <div class="profile-card-grid">
                <div>
                  <p class="profile-card-label">الرقم القومي</p>
                  <p class="profile-card-value" style="font-size: 12px;">${escapeHtml(beneficiary.nationalId)}</p>
                </div>
                <div>
                  <p class="profile-card-label">رقم الهاتف</p>
                  <p class="profile-card-value" style="font-size: 12px;">${escapeHtml(beneficiary.phone)}</p>
                </div>
              </div>
            </div>
            <div class="profile-card-qr">
              <img src="https://api.qrserver.com/v1/create-qr-code/?size=150x150&data=${encodeURIComponent(beneficiary.id)}" />
              <span class="profile-card-code">${escapeHtml(beneficiary.beneficiaryCode)}</span>
            </div>
          </div>
          <div class="section">
            <div class="section-title">البيانات الأساسية</div>
            <div class="print-grid">
              <div class="detail-row"><span class="label">الكود:</span> <span class="value">${escapeHtml(beneficiary.beneficiaryCode)}</span></div>
              <div class="detail-row"><span class="label">الرقم القومي:</span> <span class="value">${escapeHtml(beneficiary.nationalId)}</span></div>
              <div class="detail-row"><span class="label">تاريخ الميلاد:</span> <span class="value">${escapeHtml(formatDate(beneficiary.birthDate))}</span></div>
              <div class="detail-row"><span class="label">السن:</span> <span class="value">${escapeHtml(beneficiary.age)}</span></div>
              <div class="detail-row"><span class="label">الهاتف:</span> <span class="value">${escapeHtml(beneficiary.phone)}</span></div>
              <div class="detail-row"><span class="label">المحافظة:</span> <span class="value">${escapeHtml(beneficiary.province)}</span></div>
              <div class="detail-row"><span class="label">المدينة/الحي:</span> <span class="value">${escapeHtml(beneficiary.city)} - ${escapeHtml(beneficiary.neighborhood)}</span></div>
              <div class="detail-row"><span class="label">الحالة الاجتماعية:</span> <span class="value">${escapeHtml(beneficiary.maritalStatus)}</span></div>
              <div class="detail-row"><span class="label">مقدم الحالة (الوسيط):</span> <span class="value" style="color: #0F6A35; font-weight: 900;">${escapeHtml(beneficiary.referredBy || 'غير محدد')}</span></div>
              <div class="detail-row"><span class="label">مصدر الدخل:</span> <span class="value">${escapeHtml(beneficiary.incomeSource)}</span></div>
            </div>
          </div>
          <div class="section" style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px;">
            <div>
              <div class="section-title">بيانات الأسرة</div>
              <div class="space-y-1">
                <div class="detail-row"><span class="label">إجمالي الدخل:</span> <span class="value">${escapeHtml(beneficiary.totalFamilyIncome)} ج.م</span></div>
                <div class="detail-row"><span class="label">عدد الأسرة:</span> <span class="value">${escapeHtml(beneficiary.familyMembers)}</span></div>
                <div class="detail-row"><span class="label">عدد الأبناء:</span> <span class="value">${escapeHtml(beneficiary.childrenCount)}</span></div>
              </div>
            </div>
            <div>
              <div class="section-title">بيانات السكن</div>
              <div class="space-y-1">
                <div class="detail-row"><span class="label">نوع السكن:</span> <span class="value">${escapeHtml(beneficiary.housingType)}</span></div>
                <div class="detail-row"><span class="label">كهرباء/مياه:</span> <span class="value">${beneficiary.hasElectricity ? 'نعم' : 'لا'} / ${beneficiary.hasWater ? 'نعم' : 'لا'}</span></div>
                <div class="detail-row"><span class="label">حالة السكن:</span> <span class="value">${escapeHtml(beneficiary.housingCondition)}</span></div>
              </div>
            </div>
          </div>
          <div class="section">
            <div class="section-title">ملاحظات البحث الاجتماعي</div>
            <div class="notes-box">${escapeHtml(beneficiary.notes || 'لا يوجد ملاحظات')}</div>
          </div>
          <div class="section">
            <div class="section-title">تاريخ المساعدات (آخر 5 طلبات)</div>
            <table class="aid-table">
              <thead>
                <tr>
                  <th>التاريخ</th>
                  <th>نوع المساعدة</th>
                  <th>المبلغ</th>
                  <th>الحالة</th>
                </tr>
              </thead>
              <tbody>
                ${benRequests.slice(0, 5).map(r => `
                  <tr>
                    <td>${escapeHtml(formatDate(r.createdAt))}</td>
                    <td>${escapeHtml(r.aidCategory)}</td>
                    <td>${escapeHtml(formatEgpFromPiasters(getRequestTotal(r)))} ج.م</td>
                    <td>${escapeHtml(r.status)}</td>
                  </tr>
                `).join('')}
                ${benRequests.length === 0 ? '<tr><td colspan="4" style="text-align:center">لا يوجد طلبات سابقة</td></tr>' : ''}
              </tbody>
            </table>
          </div>
          <div class="footer">
            ${escapeHtml(BRANDING.organizationFullNameAr)}<br/>
            ${escapeHtml(BRANDING.taglineAr)}<br/>
            طبع بواسطة: ${escapeHtml(user.name)} | التاريخ: ${escapeHtml(formatDate(new Date()))} | ${escapeHtml(activeOrgNameModule)}
          </div>
        </div>
      `;
    });
    html += `
          <script>
            window.onload = () => {
              window.print();
              setTimeout(() => window.close(), 500);
            };
          </script>
        </body>
      </html>
    `;
    printWindow.document.write(html);
    printWindow.document.close();
  };
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm">
      <motion.div 
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        className="bg-white w-full max-w-lg rounded-[2.5rem] shadow-2xl overflow-hidden"
      >
        <div className="p-8 border-b border-slate-100 flex justify-between items-center bg-slate-50/50">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 bg-emerald-100 rounded-2xl flex items-center justify-center text-emerald-600">
              <Printer className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-xl font-black text-slate-900">{title || 'طباعة ملفات مجمعة'}</h3>
              <p className="text-xs font-bold text-slate-500">حدد الفترة الزمنية لتاريخ المستفيدين</p>
            </div>
          </div>
          <button onClick={onClose} className="p-2 hover:bg-white rounded-xl text-slate-400 transition-colors shadow-sm"><X /></button>
        </div>
        
        <div className="p-8 space-y-6">
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <label className="text-xs font-black text-slate-400 uppercase tracking-wider block">من تاريخ</label>
              <input 
                type="date" 
                className="w-full px-4 py-3 bg-slate-50 border border-slate-100 rounded-2xl focus:ring-2 focus:ring-emerald-500 transition-all font-bold"
                value={dateRange.start}
                onChange={e => setDateRange({...dateRange, start: e.target.value})}
              />
            </div>
            <div className="space-y-2">
              <label className="text-xs font-black text-slate-400 uppercase tracking-wider block">إلى تاريخ</label>
              <input 
                type="date" 
                className="w-full px-4 py-3 bg-slate-50 border border-slate-100 rounded-2xl focus:ring-2 focus:ring-emerald-500 transition-all font-bold"
                value={dateRange.end}
                onChange={e => setDateRange({...dateRange, end: e.target.value})}
              />
            </div>
          </div>
          {filteredBeneficiaries.length > 0 && (
            <div className="bg-emerald-50 p-4 rounded-2xl border border-emerald-100 flex items-center justify-between animate-in zoom-in-95 duration-200">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-emerald-600 rounded-xl flex items-center justify-center text-white shadow-lg shadow-emerald-100">
                  <Users className="w-5 h-5" />
                </div>
                <p className="font-black text-emerald-900">سيتم طباعة {filteredBeneficiaries.length} ملف</p>
              </div>
              <div className="text-[10px] font-bold text-emerald-600 bg-white/50 px-2 py-1 rounded-lg">جاهز للطباعة</div>
            </div>
          )}
          {dateRange.start && dateRange.end && filteredBeneficiaries.length === 0 && (
            <div className="bg-amber-50 p-4 rounded-2xl border border-amber-100 flex items-center gap-3 animate-in fade-in duration-200">
              <AlertCircle className="w-6 h-6 text-amber-600" />
              <p className="text-sm font-bold text-amber-700">لا يوجد مستفيدين مسجلين في هذه الفترة</p>
            </div>
          )}
        </div>
        <div className="p-8 bg-slate-50 flex gap-3">
          <button 
            onClick={onClose}
            className="flex-1 py-4 bg-white text-slate-600 rounded-2xl font-black hover:bg-slate-100 transition-all border border-slate-200"
          >
            إلغاء
          </button>
          <button 
            disabled={filteredBeneficiaries.length === 0}
            onClick={handlePrint}
            className="flex-[2] py-4 bg-emerald-600 text-white rounded-2xl font-black hover:bg-emerald-700 transition-all shadow-xl shadow-emerald-100 disabled:opacity-50 disabled:shadow-none flex items-center justify-center gap-2"
          >
            <Printer className="w-5 h-5" />
            <span>بدء الطباعة المجمعة</span>
          </button>
        </div>
      </motion.div>
    </div>
  );
}
