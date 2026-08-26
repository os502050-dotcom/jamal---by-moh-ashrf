import * as React from 'react';
import { useState, useRef } from 'react';
import { toast } from 'sonner';
import {
  Cpu,
  Download,
  File as FileIcon,
  FileText,
  FileX,
  FolderOpen,
  Search,
  Trash2,
  Upload
} from 'lucide-react';
import {
  db,
  collection as firestoreCollection,
  doc as firestoreDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  OperationType,
  handleFirestoreError,
  logActivity,
  sendNotification
} from '../../firebase';
import { User, DocAsset, PERMISSIONS } from '../../types';
import { useOrganization } from '../../components/dashboard/OrganizationContext';
import { useEnterpriseStore } from '../store/useEnterpriseStore';
import { useBeneficiariesData } from '../store/useBeneficiariesData';
import { useAidRequestsData } from '../store/useAidRequestsData';
import { requireOrganizationId } from '../../lib/security/organizationScope';
import { hasPermission, hasFinePermission } from '../../lib/rbac/uiPermissions';
import { cn, normalizeString, formatDate } from '../../lib/utils';
import { ConfirmModal } from '../../components/shared/ConfirmModal';

export function DocumentsManager({ type, user, documents }: { type: string, user: User, documents: DocAsset[] }) {
  const { activeOrgId } = useOrganization();
  useBeneficiariesData(activeOrgId);
  useAidRequestsData(activeOrgId);
  const [isUploading, setIsUploading] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<DocAsset | null>(null);
  const [documentSearch, setDocumentSearch] = useState('');
  const [documentMeta, setDocumentMeta] = useState({
    title: '',
    documentType: 'أخرى',
    documentDate: new Date().toISOString().split('T')[0],
    issuer: '',
    keywords: '',
    description: '',
    linkedBeneficiaryId: '',
    linkedRequestId: '',
    linkedMeetingId: '',
    linkedDecisionId: ''
  });
  const fileInputRef = useRef<HTMLInputElement>(null);

  const beneficiaries = useEnterpriseStore(state => state.beneficiaries);
  const requests = useEnterpriseStore(state => state.aidRequests);
  const meetings = useEnterpriseStore(state => state.meetings);
  const decisions = useEnterpriseStore(state => state.boardDecisions);
  const canManage = hasFinePermission(user, PERMISSIONS.DOCUMENTS_CREATE) || hasPermission(user, PERMISSIONS.MANAGE_DOCUMENTS);

  const categoryDocs = documents
    .filter(docAsset => docAsset.category === type)
    .filter(docAsset => {
      const queryText = normalizeString(documentSearch);
      if (!queryText) return true;
      const haystack = normalizeString([
        docAsset.name,
        docAsset.title,
        docAsset.documentType,
          docAsset.documentDate,
          docAsset.issuer,
          docAsset.description,
          docAsset.linkedBeneficiaryId,
          docAsset.linkedRequestId,
          docAsset.linkedMeetingId,
          docAsset.linkedDecisionId,
          docAsset.searchableText,
          ...(docAsset.keywords || [])
      ].filter(Boolean).join(' '));
      return haystack.includes(queryText);
    })
    .sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt));

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!canManage) {
      toast.error('ليس لديك صلاحية إدارة الوثائق');
      e.target.value = '';
      return;
    }

    if (file.size > 5 * 1024 * 1024) { // 5MB limit
      toast.error('الملف كبير جداً. الحد الأقصى 5 ميجابايت');
      return;
    }

    setIsUploading(true);
    const reader = new FileReader();
    reader.onload = async (event) => {
      const content = event.target?.result as string;
      try {
        const organizationId = requireOrganizationId(activeOrgId);
        const docId = firestoreDoc(firestoreCollection(db, 'organizations', organizationId, 'documents')).id;
        const newDocAsset: DocAsset & { organizationId: string } = {
          id: docId,
          organizationId,
          name: file.name,
          category: type,
          title: documentMeta.title.trim() || file.name,
          documentType: documentMeta.documentType as any,
          documentDate: documentMeta.documentDate,
          issuer: documentMeta.issuer.trim(),
          keywords: documentMeta.keywords.split(',').map(item => item.trim()).filter(Boolean),
          description: documentMeta.description.trim(),
          fileUrl: content,
          fileName: file.name,
          linkedBeneficiaryId: documentMeta.linkedBeneficiaryId || undefined,
          linkedRequestId: documentMeta.linkedRequestId || undefined,
          linkedMeetingId: documentMeta.linkedMeetingId || undefined,
          linkedDecisionId: documentMeta.linkedDecisionId || undefined,
          searchableText: [file.name, documentMeta.title, documentMeta.documentType, documentMeta.issuer, documentMeta.keywords, documentMeta.description, documentMeta.linkedBeneficiaryId, documentMeta.linkedRequestId, documentMeta.linkedMeetingId, documentMeta.linkedDecisionId].filter(Boolean).join(' '),
          ocrStatus: file.type.startsWith('image/') || file.type.includes('pdf') ? 'pending' : 'not_supported',
          content,
          fileType: file.type,
          uploadedBy: user.uid,
          uploadedByName: user.name,
          uploadedAt: new Date().toISOString(),
          size: file.size
        };
        await setDoc(firestoreDoc(db, 'organizations', organizationId, 'documents', docId), newDocAsset as any);
        await logActivity(user.uid, 'رفع مستند', `تم رفع الملف ${file.name} في قسم ${type}`);
        setDocumentMeta({
          title: '',
          documentType: 'أخرى',
          documentDate: new Date().toISOString().split('T')[0],
          issuer: '',
          keywords: '',
          description: '',
          linkedBeneficiaryId: '',
          linkedRequestId: '',
          linkedMeetingId: '',
          linkedDecisionId: ''
        });
        toast.success('تم رفع الملف بنجاح');
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, 'documents');
      } finally {
        setIsUploading(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleRunOcr = async (docAsset: DocAsset) => {
    if (!hasFinePermission(user, PERMISSIONS.DOCUMENTS_EDIT) && !hasPermission(user, PERMISSIONS.MANAGE_DOCUMENTS)) {
      toast.error('ليس لديك صلاحية لتنفيذ هذا الإجراء');
      return;
    }
    const organizationId = requireOrganizationId(activeOrgId);
    const isPotentiallySupported = docAsset.fileType?.startsWith('image/') || docAsset.fileType?.includes('pdf');
    const searchableText = [
      docAsset.name,
      docAsset.title,
      docAsset.documentType,
      docAsset.issuer,
      docAsset.description,
      ...(docAsset.keywords || [])
    ].filter(Boolean).join(' ');
    await updateDoc(firestoreDoc(db, 'organizations', organizationId, 'documents', docAsset.id), {
      searchableText,
      ocrStatus: isPotentiallySupported ? 'not_supported' : 'not_supported',
      ocrUpdatedAt: new Date().toISOString()
    });
    await logActivity(user.uid, isPotentiallySupported ? 'تشغيل OCR للوثيقة' : 'OCR غير مدعوم للوثيقة', `تم تجهيز النص القابل للبحث للوثيقة ${docAsset.name}`);
    if (isPotentiallySupported) {
      await sendNotification({
        organizationId,
        recipientId: user.uid,
        title: 'OCR غير متصل حالياً',
        message: `تم تجهيز البحث النصي للوثيقة ${docAsset.title || docAsset.name}، لكن لا يوجد محرك OCR فعلي مفعّل داخل المشروع.`,
        type: 'ocr_failed',
        severity: 'medium',
        relatedModule: 'documents',
        relatedEntityId: docAsset.id,
        relatedEntityPath: `organizations/${organizationId}/documents/${docAsset.id}`,
        createdBy: user.uid
      });
    }
    toast.info('تم تجهيز النص القابل للبحث. محرك OCR الفعلي غير مفعّل حالياً.');
  };

  const handleDelete = async (docAsset: DocAsset) => {
    if (!canManage) {
      toast.error('ليس لديك صلاحية إدارة الوثائق');
      return;
    }
    if (docAsset.linkedBeneficiaryId || docAsset.linkedRequestId || docAsset.linkedMeetingId || docAsset.linkedDecisionId) {
      toast.error('لا يمكن حذف وثيقة مرتبطة ببرنامج تشغيلي. افصل الارتباط أولاً من بيانات الوثيقة.');
      return;
    }
    if (!window.confirm(`هل تريد حذف الوثيقة "${docAsset.title || docAsset.name}"؟`)) return;

    try {
      const organizationId = requireOrganizationId(activeOrgId);
      await deleteDoc(firestoreDoc(db, 'organizations', organizationId, 'documents', docAsset.id));
      await logActivity(user.uid, 'حذف مستند', `تم حذف الملف ${docAsset.name} من قسم ${type}`, docAsset, null);
      toast.success('تم حذف الملف');
      setConfirmDelete(null);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, 'documents');
      toast.error('حدث خطأ أثناء محاولة حذف الملف');
    }
  };

  return (
    <div className="space-y-6">
       <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
         <h4 className="text-xl font-bold text-slate-900 flex items-center gap-3">
           <FolderOpen className="w-6 h-6 text-emerald-600" />
           الملفات والمرفقات والقرارات
         </h4>
         {canManage && (
           <button 
             onClick={() => fileInputRef.current?.click()}
             disabled={isUploading}
             className="w-full sm:w-auto flex items-center justify-center gap-2 bg-emerald-600 text-white px-6 py-3 rounded-2xl font-black shadow-lg hover:bg-emerald-700 transition-all active:scale-95 disabled:opacity-50"
           >
             {isUploading ? <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" /> : <Upload className="w-4 h-4" />}
             رفع ملف جديد
           </button>
         )}
         <input type="file" ref={fileInputRef} onChange={handleFileUpload} className="hidden" />
       </div>

       <div className="bg-white rounded-[2rem] border border-slate-100 p-5 space-y-4">
         <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
           <input value={documentMeta.title} onChange={e => setDocumentMeta(prev => ({ ...prev, title: e.target.value }))} placeholder="عنوان الوثيقة" className="rounded-2xl bg-slate-50 border border-slate-100 px-4 py-3 text-sm font-bold" />
           <select value={documentMeta.documentType} onChange={e => setDocumentMeta(prev => ({ ...prev, documentType: e.target.value }))} className="rounded-2xl bg-slate-50 border border-slate-100 px-4 py-3 text-sm font-bold">
             {['قرارات', 'لوائح', 'عقود', 'محاضر', 'مكاتبات', 'مستندات مستفيدين', 'مستندات مالية', 'أخرى'].map(item => <option key={item} value={item}>{item}</option>)}
           </select>
           <input type="date" value={documentMeta.documentDate} onChange={e => setDocumentMeta(prev => ({ ...prev, documentDate: e.target.value }))} className="rounded-2xl bg-slate-50 border border-slate-100 px-4 py-3 text-sm font-bold" />
           <input value={documentMeta.issuer} onChange={e => setDocumentMeta(prev => ({ ...prev, issuer: e.target.value }))} placeholder="الجهة" className="rounded-2xl bg-slate-50 border border-slate-100 px-4 py-3 text-sm font-bold" />
           <input value={documentMeta.keywords} onChange={e => setDocumentMeta(prev => ({ ...prev, keywords: e.target.value }))} placeholder="كلمات مفتاحية مفصولة بفواصل" className="rounded-2xl bg-slate-50 border border-slate-100 px-4 py-3 text-sm font-bold" />
           <input value={documentSearch} onChange={e => setDocumentSearch(e.target.value)} placeholder="بحث ذكي داخل الوثائق" className="rounded-2xl bg-emerald-50 border border-emerald-100 px-4 py-3 text-sm font-bold text-emerald-900" />
         </div>
         <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
           <select value={documentMeta.linkedBeneficiaryId} onChange={e => setDocumentMeta(prev => ({ ...prev, linkedBeneficiaryId: e.target.value }))} className="rounded-2xl bg-slate-50 border border-slate-100 px-4 py-3 text-sm font-bold">
             <option value="">ربط بمستفيد</option>
             {beneficiaries.map(item => <option key={item.id} value={item.id}>{item.fullName}</option>)}
           </select>
           <select value={documentMeta.linkedRequestId} onChange={e => setDocumentMeta(prev => ({ ...prev, linkedRequestId: e.target.value }))} className="rounded-2xl bg-slate-50 border border-slate-100 px-4 py-3 text-sm font-bold">
             <option value="">ربط بطلب مساعدة</option>
             {requests.map(item => <option key={item.id} value={item.id}>{item.id}</option>)}
           </select>
           <select value={documentMeta.linkedMeetingId} onChange={e => setDocumentMeta(prev => ({ ...prev, linkedMeetingId: e.target.value }))} className="rounded-2xl bg-slate-50 border border-slate-100 px-4 py-3 text-sm font-bold">
             <option value="">ربط باجتماع</option>
             {meetings.map(item => <option key={item.id} value={item.id}>{item.title}</option>)}
           </select>
           <select value={documentMeta.linkedDecisionId} onChange={e => setDocumentMeta(prev => ({ ...prev, linkedDecisionId: e.target.value }))} className="rounded-2xl bg-slate-50 border border-slate-100 px-4 py-3 text-sm font-bold">
             <option value="">ربط بقرار مجلس</option>
             {decisions.map(item => <option key={item.id} value={item.id}>{item.title || item.decisionNumber}</option>)}
           </select>
         </div>
         <textarea value={documentMeta.description} onChange={e => setDocumentMeta(prev => ({ ...prev, description: e.target.value }))} placeholder="وصف مختصر أو نص مستخرج مبدئيًا للبحث..." className="w-full rounded-2xl bg-slate-50 border border-slate-100 px-4 py-3 text-sm font-bold min-h-20" />
       </div>

       <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
         {categoryDocs.length > 0 ? categoryDocs.map(docAsset => (
           <div key={docAsset.id} className="bg-white p-5 rounded-3xl border border-slate-100 flex items-center gap-4 hover:shadow-md transition-all group relative overflow-hidden">
             <div className="absolute top-0 right-0 w-1 h-full bg-emerald-500 opacity-20 group-hover:opacity-100 transition-all" />
             <div className="w-14 h-14 bg-slate-50 text-slate-400 rounded-2xl flex items-center justify-center shrink-0">
               {docAsset.fileType.includes('pdf') ? <FileText className="w-8 h-8 text-red-500" /> : <FileIcon className="w-8 h-8 text-blue-500" />}
             </div>
             <div className="flex-1 min-w-0">
               <h5 className="font-bold text-slate-900 truncate pr-1" title={docAsset.title || docAsset.name}>{docAsset.title || docAsset.name}</h5>
               <div className="flex flex-wrap items-center gap-3 text-[10px] font-bold text-slate-400 uppercase tracking-widest leading-none mt-2">
                 {docAsset.documentType && <span className="bg-emerald-50 px-2 py-1 rounded text-emerald-700">{docAsset.documentType}</span>}
                 <span className="bg-slate-100 px-2 py-1 rounded text-slate-600">{(docAsset.size / 1024 / 1024).toFixed(2)} MB</span>
                 <span>{formatDate(docAsset.uploadedAt)}</span>
                 <span className="hidden sm:inline">• {docAsset.uploadedByName}</span>
                 {docAsset.ocrStatus && <span className="bg-blue-50 px-2 py-1 rounded text-blue-700">OCR: {docAsset.ocrStatus}</span>}
               </div>
               {docAsset.description && <p className="text-[11px] text-slate-500 font-bold mt-2 line-clamp-2">{docAsset.description}</p>}
             </div>
             <div className="flex items-center gap-1">
               {canManage && (
                 <button
                   onClick={() => handleRunOcr(docAsset)}
                   className="p-3 bg-blue-50 text-blue-600 hover:text-blue-700 hover:bg-blue-100 rounded-2xl transition-all"
                   title="استخراج النص OCR"
                 >
                   <Cpu className="w-5 h-5" />
                 </button>
               )}
               <a 
                 href={docAsset.content} 
                 download={docAsset.name}
                 className="p-3 bg-slate-50 text-slate-600 hover:text-emerald-600 hover:bg-emerald-50 rounded-2xl transition-all"
                 title="تحميل الملف"
               >
                 <Download className="w-5 h-5" />
               </a>
               {canManage && (
                 <button 
                   onClick={() => handleDelete(docAsset)}
                   className="p-3 bg-slate-100 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-2xl transition-all"
                   title="حذف الملف"
                 >
                   <Trash2 className="w-5 h-5" />
                 </button>
               )}
             </div>
           </div>
         )) : (
           <div className="col-span-full py-16 text-center bg-slate-50 rounded-[2.5rem] border-2 border-dashed border-slate-200">
             <div className="w-20 h-20 bg-white rounded-3xl flex items-center justify-center mx-auto mb-6 shadow-sm">
               <FileX className="w-10 h-10 text-slate-200" />
             </div>
             <p className="text-slate-400 font-bold">لا توجد ملفات مرفوعة حالياً في هذا القسم</p>
             {canManage && <p className="text-xs text-slate-300 mt-2">استخدم زر الرفع لإضافة ملفات جديدة</p>}
           </div>
         )}
       </div>
    </div>
  );
}
