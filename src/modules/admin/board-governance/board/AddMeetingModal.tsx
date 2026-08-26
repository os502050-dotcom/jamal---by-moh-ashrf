import * as React from 'react';
import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { FileText, Upload, X } from 'lucide-react';
import {
  db,
  collection as firestoreCollection,
  doc as firestoreDoc,
  setDoc,
  logActivity
} from '../../../../firebase';
import { UserRole, PERMISSIONS } from '../../../../types';
import { requireOrganizationId } from '../../../../lib/security/organizationScope';
import { hasFinePermission, hasPermission } from '../../../../lib/rbac/uiPermissions';
import {
  titleFromPdfFilename,
  uploadMeetingMinutesPdf,
  validateMeetingMinutesPdf
} from '../../../../lib/storage/meetingMinutesUpload';
import type { AddMeetingModalProps } from './board.types';
import { sendBoardNoticeEmail } from './board.utils';

const todayIsoDate = () => new Date().toISOString().slice(0, 10);

export function AddMeetingModal({ onClose, user, users, activeOrgId, variant = 'full' }: AddMeetingModalProps) {
  const isMinutesOnly = variant === 'minutes';
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [formData, setFormData] = useState({
    title: '',
    meetingDate: isMinutesOnly ? todayIsoDate() : '',
    startTime: '',
    endTime: '',
    location: '',
    attendees: '',
    agendaItems: '',
    minutesText: '',
    link: '',
    meetingNumber: '',
    status: isMinutesOnly ? 'held' : 'scheduled'
  });
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [showTextMinutes, setShowTextMinutes] = useState(false);
  const [saving, setSaving] = useState(false);

  const handlePdfSelect = (file: File | null) => {
    if (!file) {
      setPdfFile(null);
      return;
    }
    const error = validateMeetingMinutesPdf(file);
    if (error) {
      toast.error(error);
      return;
    }
    setPdfFile(file);
    if (!formData.title.trim()) {
      setFormData(prev => ({ ...prev, title: titleFromPdfFilename(file.name) }));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const canCreate = isMinutesOnly
      ? hasFinePermission(user, PERMISSIONS.MEETINGS_CREATE)
      : hasPermission(user, PERMISSIONS.MANAGE_MEETINGS);
    if (!canCreate) {
      toast.error('ليس لديك صلاحية إدارة الاجتماعات');
      return;
    }

    if (isMinutesOnly && !pdfFile) {
      toast.error('يرجى اختيار ملف PDF للمحضر');
      return;
    }

    const organizationId = requireOrganizationId(activeOrgId);
    const id = firestoreDoc(firestoreCollection(db, 'organizations', organizationId, 'meetings')).id;
    const now = new Date().toISOString();

    setSaving(true);
    try {
      let minutesPdfUrl: string | undefined;
      let minutesPdfPath: string | undefined;
      let minutesPdfFileName: string | undefined;

      if (isMinutesOnly && pdfFile) {
        const uploaded = await uploadMeetingMinutesPdf({ organizationId, meetingId: id, file: pdfFile });
        minutesPdfUrl = uploaded.minutesPdfUrl;
        minutesPdfPath = uploaded.minutesPdfPath;
        minutesPdfFileName = uploaded.minutesPdfFileName;
      }

      await setDoc(firestoreDoc(db, 'organizations', organizationId, 'meetings', id), {
        id,
        organizationId,
        title: formData.title.trim(),
        meetingDate: formData.meetingDate,
        date: formData.meetingDate,
        startTime: formData.startTime,
        time: formData.startTime,
        endTime: formData.endTime,
        location: formData.location,
        link: formData.link,
        status: formData.status,
        meetingNumber: formData.meetingNumber.trim() || undefined,
        minutesText: formData.minutesText.trim() || undefined,
        minutesPdfUrl,
        minutesPdfPath,
        minutesPdfFileName,
        attendees: formData.attendees.split('\n').map(item => item.trim()).filter(Boolean),
        agendaItems: formData.agendaItems.split('\n').map(item => item.trim()).filter(Boolean),
        actionItems: [],
        decisions: [],
        createdBy: user.uid,
        createdAt: now,
        updatedAt: now,
        updatedBy: user.uid
      });

      await logActivity(
        user.uid,
        isMinutesOnly ? 'إنشاء محضر اجتماع' : 'إنشاء اجتماع',
        `${isMinutesOnly ? 'تم إنشاء محضر' : 'تم إنشاء اجتماع'}: ${formData.title}`
      );

      if (!isMinutesOnly) {
        const boardRecipients = users.filter(item =>
          item.email &&
          (String(item.role).includes('Board') || item.role === UserRole.Admin || item.role === UserRole.ExecutiveDirector)
        );
        Promise.allSettled(boardRecipients.map(item => sendBoardNoticeEmail({
          to: item.email,
          subject: 'دعوة اجتماع مجلس الإدارة',
          title: formData.title,
          body: [
            `تمت جدولة اجتماع مجلس الإدارة بتاريخ ${formData.meetingDate} الساعة ${formData.startTime}.`,
            formData.location ? `المكان: ${formData.location}` : '',
            formData.link ? `رابط الاجتماع: ${formData.link}` : '',
            'يرجى تأكيد الحضور أو الاعتذار من خلال الرد على هذه الرسالة أو تحديث حالة الحضور داخل النظام عند توفر رابط التأكيد.'
          ].filter(Boolean).join('\n'),
          organizationId,
          actionUrl: formData.link || undefined
        }))).catch(error => console.warn('Board meeting invitation emails failed:', error));
      }

      toast.success(isMinutesOnly ? 'تم حفظ المحضر' : 'تمت جدولة الاجتماع');
      onClose();
    } catch (error) {
      console.error('Failed to save meeting:', error);
      toast.error(error instanceof Error ? error.message : 'تعذر حفظ المحضر');
    } finally {
      setSaving(false);
    }
  };

  if (isMinutesOnly) {
    return (
      <div className="fixed inset-0 z-[70] flex items-center justify-center p-2 sm:p-4 bg-slate-900/50 backdrop-blur-sm" dir="rtl">
        <form onSubmit={handleSubmit} className="bg-white w-full max-w-xl rounded-3xl shadow-2xl max-h-[92vh] overflow-hidden flex flex-col">
          <div className="p-6 border-b border-slate-100 flex items-center justify-between">
            <div>
              <h3 className="text-2xl font-black text-slate-900">إضافة محضر PDF</h3>
              <p className="text-xs font-bold text-slate-400 mt-1">ارفع ملف المحضر وأدخل البيانات الأساسية فقط</p>
            </div>
            <button type="button" onClick={onClose} className="w-10 h-10 rounded-full bg-slate-100 flex items-center justify-center">
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="p-6 overflow-y-auto space-y-4">
            <div className="space-y-2">
              <label className="text-sm font-bold text-slate-700">ملف المحضر (PDF) *</label>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/pdf,.pdf"
                className="hidden"
                onChange={e => handlePdfSelect(e.target.files?.[0] || null)}
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="w-full rounded-2xl border-2 border-dashed border-emerald-200 bg-emerald-50/40 px-4 py-8 flex flex-col items-center gap-2 hover:bg-emerald-50 transition-colors"
              >
                {pdfFile ? (
                  <>
                    <FileText className="w-10 h-10 text-emerald-600" />
                    <span className="font-black text-slate-900 text-sm">{pdfFile.name}</span>
                    <span className="text-xs font-bold text-slate-400">اضغط لتغيير الملف</span>
                  </>
                ) : (
                  <>
                    <Upload className="w-10 h-10 text-emerald-600" />
                    <span className="font-black text-slate-700">اختر ملف PDF</span>
                    <span className="text-xs font-bold text-slate-400">حتى 20 ميغابايت</span>
                  </>
                )}
              </button>
            </div>

            <div className="space-y-2">
              <label className="text-sm font-bold text-slate-700">عنوان المحضر *</label>
              <input
                required
                type="text"
                className="w-full px-4 py-3 bg-slate-50 rounded-xl border-none focus:ring-2 focus:ring-emerald-500"
                value={formData.title}
                onChange={e => setFormData({ ...formData, title: e.target.value })}
                placeholder="يُملأ تلقائياً من اسم الملف"
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="text-sm font-bold text-slate-700">تاريخ الاجتماع</label>
                <input
                  type="date"
                  className="w-full px-4 py-3 bg-slate-50 rounded-xl border-none focus:ring-2 focus:ring-emerald-500"
                  value={formData.meetingDate}
                  onChange={e => setFormData({ ...formData, meetingDate: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-bold text-slate-700">رقم الاجتماع</label>
                <input
                  type="text"
                  className="w-full px-4 py-3 bg-slate-50 rounded-xl border-none focus:ring-2 focus:ring-emerald-500"
                  value={formData.meetingNumber}
                  onChange={e => setFormData({ ...formData, meetingNumber: e.target.value })}
                  placeholder="اختياري"
                />
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-sm font-bold text-slate-700">حالة المحضر</label>
              <select
                className="w-full px-4 py-3 bg-slate-50 rounded-xl border-none focus:ring-2 focus:ring-emerald-500"
                value={formData.status}
                onChange={e => setFormData({ ...formData, status: e.target.value })}
              >
                <option value="held">منعقد</option>
                <option value="minutes_approved">تم اعتماد المحضر</option>
              </select>
            </div>

            <button
              type="button"
              onClick={() => setShowTextMinutes(prev => !prev)}
              className="text-xs font-black text-emerald-700 hover:text-emerald-800"
            >
              {showTextMinutes ? '− إخفاء نص المحضر الاختياري' : '+ إضافة نص محضر (اختياري)'}
            </button>
            {showTextMinutes && (
              <textarea
                rows={5}
                className="w-full px-4 py-3 bg-slate-50 rounded-xl border-none focus:ring-2 focus:ring-emerald-500 resize-none"
                value={formData.minutesText}
                onChange={e => setFormData({ ...formData, minutesText: e.target.value })}
                placeholder="ملاحظات أو ملخص نصي إن رغبت..."
              />
            )}
          </div>

          <div className="sticky bottom-0 flex gap-3 p-5 bg-white border-t border-slate-100">
            <button type="button" onClick={onClose} className="px-6 bg-slate-100 text-slate-600 py-3 rounded-xl font-bold hover:bg-slate-200 transition-colors">
              إلغاء
            </button>
            <button
              type="submit"
              disabled={saving}
              className="flex-1 bg-emerald-600 text-white py-3 rounded-xl font-bold hover:bg-emerald-700 transition-colors disabled:opacity-60"
            >
              {saving ? 'جاري الرفع...' : 'حفظ المحضر'}
            </button>
          </div>
        </form>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-2 sm:p-4 bg-slate-900/50 backdrop-blur-sm" dir="rtl">
      <form onSubmit={handleSubmit} className="bg-white w-full max-w-3xl rounded-3xl shadow-2xl max-h-[92vh] overflow-hidden flex flex-col">
        <div className="p-6 border-b border-slate-100 flex items-center justify-between">
          <h3 className="text-2xl font-black text-slate-900">جدولة اجتماع جديد</h3>
          <button type="button" onClick={onClose} className="w-10 h-10 rounded-full bg-slate-100 flex items-center justify-center"><X className="w-5 h-5" /></button>
        </div>
        <div className="p-6 overflow-y-auto space-y-4">
          <div className="space-y-2">
            <label className="text-sm font-bold text-slate-700">عنوان الاجتماع</label>
            <input required type="text" className="w-full px-4 py-3 bg-slate-50 rounded-xl border-none focus:ring-2 focus:ring-emerald-500" value={formData.title} onChange={e => setFormData({...formData, title: e.target.value})} />
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="space-y-2">
              <label className="text-sm font-bold text-slate-700">التاريخ</label>
              <input required type="date" className="w-full px-4 py-3 bg-slate-50 rounded-xl border-none focus:ring-2 focus:ring-emerald-500" value={formData.meetingDate} onChange={e => setFormData({...formData, meetingDate: e.target.value})} />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-bold text-slate-700">وقت البداية</label>
              <input required type="time" className="w-full px-4 py-3 bg-slate-50 rounded-xl border-none focus:ring-2 focus:ring-emerald-500" value={formData.startTime} onChange={e => setFormData({...formData, startTime: e.target.value})} />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-bold text-slate-700">وقت النهاية</label>
              <input type="time" className="w-full px-4 py-3 bg-slate-50 rounded-xl border-none focus:ring-2 focus:ring-emerald-500" value={formData.endTime} onChange={e => setFormData({...formData, endTime: e.target.value})} />
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <label className="text-sm font-bold text-slate-700">المكان</label>
              <input type="text" className="w-full px-4 py-3 bg-slate-50 rounded-xl border-none focus:ring-2 focus:ring-emerald-500" value={formData.location} onChange={e => setFormData({...formData, location: e.target.value})} />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-bold text-slate-700">حالة الاجتماع</label>
              <select className="w-full px-4 py-3 bg-slate-50 rounded-xl border-none focus:ring-2 focus:ring-emerald-500" value={formData.status} onChange={e => setFormData({...formData, status: e.target.value})}>
                <option value="scheduled">مجدول</option>
                <option value="held">منعقد</option>
                <option value="minutes_approved">تم اعتماد المحضر</option>
                <option value="cancelled">ملغي</option>
              </select>
            </div>
          </div>
          <div className="space-y-2">
            <label className="text-sm font-bold text-slate-700">رابط الاجتماع (Zoom/Meet)</label>
            <input type="url" className="w-full px-4 py-3 bg-slate-50 rounded-xl border-none focus:ring-2 focus:ring-emerald-500" value={formData.link} onChange={e => setFormData({...formData, link: e.target.value})} placeholder="https://meet.google.com/..." />
          </div>
          <div className="space-y-2">
            <label className="text-sm font-bold text-slate-700">الحضور - كل اسم في سطر</label>
            <textarea rows={3} className="w-full px-4 py-3 bg-slate-50 rounded-xl border-none focus:ring-2 focus:ring-emerald-500 resize-none" value={formData.attendees} onChange={e => setFormData({...formData, attendees: e.target.value})} />
          </div>
          <div className="space-y-2">
            <label className="text-sm font-bold text-slate-700">جدول الأعمال - كل بند في سطر</label>
            <textarea rows={4} className="w-full px-4 py-3 bg-slate-50 rounded-xl border-none focus:ring-2 focus:ring-emerald-500 resize-none" value={formData.agendaItems} onChange={e => setFormData({...formData, agendaItems: e.target.value})} />
          </div>
          <div className="space-y-2">
            <label className="text-sm font-bold text-slate-700">نص المحضر المبدئي</label>
            <textarea rows={5} className="w-full px-4 py-3 bg-slate-50 rounded-xl border-none focus:ring-2 focus:ring-emerald-500 resize-none" value={formData.minutesText} onChange={e => setFormData({...formData, minutesText: e.target.value})} />
          </div>
        </div>
        <div className="sticky bottom-0 flex gap-3 p-5 bg-white border-t border-slate-100">
          <button type="button" onClick={onClose} className="px-6 bg-slate-100 text-slate-600 py-3 rounded-xl font-bold hover:bg-slate-200 transition-colors">إلغاء</button>
          <button type="submit" disabled={saving} className="flex-1 bg-emerald-600 text-white py-3 rounded-xl font-bold hover:bg-emerald-700 transition-colors disabled:opacity-60">جدولة</button>
        </div>
      </form>
    </div>
  );
}
