import * as React from 'react';
import { useState, useMemo } from 'react';
import { toast } from 'sonner';
import { motion } from 'framer-motion';
import {
  ChevronDown,
  MessageSquare,
  PlusCircle,
  Search,
  Trash2,
  Users,
  X
} from 'lucide-react';
import {
  db,
  collection as firestoreCollection,
  doc as firestoreDoc,
  setDoc,
  updateDoc,
  OperationType,
  handleFirestoreError,
  logActivity,
  sendNotification
} from '../../../../firebase';
import { User, InternalMessage } from '../../../../types';
import { useOrganization } from '../../../../components/dashboard/OrganizationContext';
import { requireOrganizationId } from '../../../../lib/security/organizationScope';
import { cn, formatDateTime } from '../../../../lib/utils';
import { ConfirmModal } from '../../../../components/shared/ConfirmModal';

function NewMessageModal({ onClose, currentUser, users, initialData }: { onClose: () => void, currentUser: User, users: User[], initialData?: { recipientId: string, subject: string } }) {
  const { activeOrgId } = useOrganization();
  const [recipientId, setRecipientId] = useState(initialData?.recipientId || '');
  const [subject, setSubject] = useState(initialData?.subject || '');
  const [body, setBody] = useState('');
  const [isSending, setIsSending] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!recipientId || !subject || !body) {
      toast.error('يرجى ملء جميع الحقول');
      return;
    }

    setIsSending(true);
    const recipient = users.find(u => u.uid === recipientId);
    
    const sendPromise = (async () => {
      const organizationId = requireOrganizationId(activeOrgId);
      const messageId = firestoreDoc(firestoreCollection(db, 'organizations', organizationId, 'internalMessages')).id;
      const messageData: InternalMessage & { organizationId: string } = {
        id: messageId,
        organizationId,
        senderId: currentUser.uid,
        senderName: currentUser.name,
        recipientId: recipientId,
        recipientName: recipient?.name || 'مستخدم غير معروف',
        subject,
        body,
        timestamp: Date.now(),
        read: false,
        deletedBySender: false,
        deletedByRecipient: false
      };

      await setDoc(firestoreDoc(db, 'organizations', organizationId, 'internalMessages', messageId), messageData as any);
      await logActivity(currentUser.uid, 'إرسال رسالة داخلية', `تم إرسال رسالة إلى ${recipient?.name}`);
      
      await sendNotification({
        recipientId: recipientId,
        title: 'رسالة جديدة',
        message: `وصلتكم رسالة جديدة من ${currentUser.name}: ${subject}`,
        data: { type: 'message', messageId }
      });
    })();

    toast.promise(sendPromise, {
      loading: 'جاري إرسال الرسالة وإخطار المستلم...',
      success: () => {
        setIsSending(false);
        onClose();
        return 'تم إرسال الرسالة بنجاح';
      },
      error: (err) => {
        setIsSending(false);
        return 'عذراً، فشل إرسال الرسالة. يرجى المحاولة مرة أخرى.';
      }
    });

    try {
      await sendPromise;
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'internalMessages');
    }
  };

  const availableRecipients = users.filter(u => u.uid !== currentUser.uid);

  return (
    <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-2 sm:p-4 overflow-y-auto">
      <motion.div 
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        className="bg-white rounded-3xl shadow-2xl w-full max-w-2xl overflow-hidden flex flex-col my-auto max-h-[98vh]"
      >
        <div className="p-6 border-b border-slate-100 flex items-center justify-between text-right" dir="rtl">
          <h2 className="text-2xl font-black text-slate-900">إنشاء رسالة جديدة</h2>
          <button onClick={onClose} className="p-2 hover:bg-slate-50 rounded-xl transition-colors">
            <X className="w-6 h-6 text-slate-400" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-6 text-right" dir="rtl">
          <div className="space-y-1">
            <label className="text-xs font-bold text-slate-500 mr-1">إلى</label>
            <div className="relative">
              <select 
                value={recipientId}
                onChange={e => setRecipientId(e.target.value)}
                className="w-full px-4 py-3 bg-slate-50 border border-slate-100 rounded-2xl focus:ring-2 focus:ring-emerald-500 appearance-none pr-10"
              >
                <option value="">اختر المستلم...</option>
                {availableRecipients.map(u => (
                  <option key={u.uid} value={u.uid}>{u.name} ({u.role})</option>
                ))}
              </select>
              <ChevronDown className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400 pointer-events-none" />
              <Users className="absolute right-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-300 pointer-events-none" />
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-bold text-slate-500 mr-1">الموضوع</label>
            <input 
              type="text" 
              value={subject}
              onChange={e => setSubject(e.target.value)}
              className="w-full px-4 py-3 bg-slate-50 border border-slate-100 rounded-2xl focus:ring-2 focus:ring-emerald-500"
              placeholder="عنوان الرسالة"
            />
          </div>

          <div className="space-y-1">
            <label className="text-xs font-bold text-slate-500 mr-1">نص الرسالة</label>
            <textarea 
              value={body}
              onChange={e => setBody(e.target.value)}
              rows={6}
              className="w-full px-4 py-3 bg-slate-50 border border-slate-100 rounded-2xl focus:ring-2 focus:ring-emerald-500 resize-none font-sans"
              placeholder="اكتب رسالتك هنا..."
            />
          </div>

          <div className="flex gap-3 pt-4">
            <button 
              type="submit" 
              disabled={isSending}
              className="flex-1 bg-emerald-600 text-white py-4 rounded-2xl font-black hover:bg-emerald-700 transition-all shadow-lg shadow-emerald-100 disabled:opacity-50 flex items-center justify-center gap-2"
            >
              {isSending ? <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" /> : <MessageSquare className="w-5 h-5" />}
              <span>إرسال الرسالة</span>
            </button>
            <button 
              type="button"
              onClick={onClose}
              className="px-8 py-4 bg-slate-100 text-slate-600 rounded-2xl font-bold hover:bg-slate-200 transition-all"
            >
              إلغاء
            </button>
          </div>
        </form>
      </motion.div>
    </div>
  );
}

function InternalMessagesWindow({ 
  theme = 'emerald',
  messages, 
  users, 
  currentUser 
}: { 
  theme?: string,
  messages: InternalMessage[], 
  users: User[], 
  currentUser: User | null
}) {
  const { activeOrgId } = useOrganization();
  const styles = {
    emerald: {
      accent: "text-emerald-700 bg-emerald-50 ring-emerald-100",
      accentText: "text-emerald-600",
      accentBg: "bg-emerald-600",
      button: "bg-emerald-600 hover:bg-emerald-700 shadow-emerald-100",
      inputFocus: "focus:ring-emerald-500",
      icon: "text-emerald-500"
    },
    professional: {
      accent: "text-blue-700 bg-blue-50 ring-blue-100",
      accentText: "text-blue-600",
      accentBg: "bg-blue-600",
      button: "bg-blue-600 hover:bg-blue-700 shadow-blue-100",
      inputFocus: "focus:ring-blue-500",
      icon: "text-blue-500"
    },
    warm: {
      accent: "text-amber-700 bg-amber-50 ring-amber-100",
      accentText: "text-amber-600",
      accentBg: "bg-amber-600",
      button: "bg-amber-600 hover:bg-amber-700 shadow-amber-100",
      inputFocus: "focus:ring-amber-500",
      icon: "text-amber-600"
    }
  };

  const currentStyle = styles[theme as keyof typeof styles] || styles.emerald;
  const [view, setView] = useState<'inbox' | 'sent'>('inbox');
  const [selectedMessage, setSelectedMessage] = useState<InternalMessage | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [showNewModal, setShowNewModal] = useState(false);
  const [initialData, setInitialData] = useState<{ recipientId: string, subject: string } | undefined>(undefined);
  const [confirmDelete, setConfirmDelete] = useState<InternalMessage | null>(null);

  const filteredMessages = useMemo(() => {
    return messages
      .filter(m => {
        const isCorrectType = view === 'inbox' 
          ? (m.recipientId === currentUser.uid && !m.deletedByRecipient)
          : (m.senderId === currentUser.uid && !m.deletedBySender);
        
        if (!isCorrectType) return false;

        const matchesSearch = 
          m.subject.toLowerCase().includes(searchTerm.toLowerCase()) ||
          m.senderName.toLowerCase().includes(searchTerm.toLowerCase()) ||
          m.recipientName.toLowerCase().includes(searchTerm.toLowerCase());

        return matchesSearch;
      })
      .sort((a, b) => b.timestamp - a.timestamp);
  }, [messages, view, searchTerm, currentUser.uid]);

  const handleReadMessage = async (message: InternalMessage) => {
    setSelectedMessage(message);
    if (message.recipientId === currentUser.uid && !message.read) {
      try {
        const organizationId = requireOrganizationId(activeOrgId);
        await updateDoc(firestoreDoc(db, 'organizations', organizationId, 'internalMessages', message.id), { read: true, organizationId });
      } catch (err) {
        console.error("Failed to mark message as read:", err);
      }
    }
  };

  const handleDeleteMessage = async (message: InternalMessage) => {
    try {
      const organizationId = requireOrganizationId(activeOrgId);
      const field = view === 'inbox' ? 'deletedByRecipient' : 'deletedBySender';
      await updateDoc(firestoreDoc(db, 'organizations', organizationId, 'internalMessages', message.id), { [field]: true, organizationId });
      if (selectedMessage?.id === message.id) setSelectedMessage(null);
      toast.success('تم حذف الرسالة');
      setConfirmDelete(null);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, 'internalMessages');
      toast.error('حدث خطأ أثناء محاولة حذف الرسالة');
    }
  };

  return (
    <div className="flex flex-col lg:flex-row gap-6 h-[calc(100vh-12rem)] min-h-[600px] text-right" dir="rtl">
      {/* Messages Sidebar */}
      <div className="w-full lg:w-80 flex flex-col gap-4">
        <button 
          onClick={() => {
            setInitialData(undefined);
            setShowNewModal(true);
          }}
          className={cn("w-full p-4 rounded-2xl font-black shadow-lg transition-all flex items-center justify-center gap-2 active:scale-95", currentStyle.button)}
        >
          <PlusCircle className="w-5 h-5" />
          <span>رسالة جديدة</span>
        </button>

        <div className="bg-white rounded-3xl border border-slate-100 shadow-sm overflow-hidden flex flex-col flex-1">
          <div className="flex p-2 bg-slate-50 gap-2">
            <button 
              onClick={() => { setView('inbox'); setSelectedMessage(null); }}
              className={cn(
                "flex-1 py-2 rounded-xl text-sm font-bold transition-all",
                view === 'inbox' ? "bg-white " + currentStyle.accentText + " shadow-sm" : "text-slate-500 hover:text-slate-900"
              )}
            >
              الوارد
            </button>
            <button 
              onClick={() => { setView('sent'); setSelectedMessage(null); }}
              className={cn(
                "flex-1 py-2 rounded-xl text-sm font-bold transition-all",
                view === 'sent' ? "bg-white " + currentStyle.accentText + " shadow-sm" : "text-slate-500 hover:text-slate-900"
              )}
            >
              المرسل
            </button>
          </div>

          <div className="p-3 border-b border-slate-50">
            <div className="relative">
              <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input 
                type="text" 
                placeholder="بحث في الرسائل..."
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
                className="w-full pr-10 pl-3 py-2 bg-slate-100 border-none rounded-xl text-sm focus:ring-1 focus:ring-emerald-500"
              />
            </div>
          </div>

          <div className="flex-1 overflow-y-auto">
            {filteredMessages.length > 0 ? (
              <div className="divide-y divide-slate-50">
                {filteredMessages.map((msg) => (
                  <button 
                    key={msg.id}
                    onClick={() => handleReadMessage(msg)}
                    className={cn(
                      "w-full p-4 text-right hover:bg-slate-50 transition-colors flex flex-col gap-1 relative",
                      selectedMessage?.id === msg.id && "bg-emerald-50/50 hover:bg-emerald-50",
                      msg.recipientId === currentUser.uid && !msg.read && "bg-white"
                    )}
                  >
                    {!msg.read && msg.recipientId === currentUser.uid && (
                      <div className="absolute right-2 top-4 w-1.5 h-1.5 bg-emerald-500 rounded-full" />
                    )}
                    <div className="flex justify-between items-start gap-2">
                      <span className="text-sm font-black text-slate-900 truncate">
                        {view === 'inbox' ? msg.senderName : msg.recipientName}
                      </span>
                      <span className="text-[10px] font-bold text-slate-400 shrink-0">
                        {formatDateTime(msg.timestamp)}
                      </span>
                    </div>
                    <p className={cn(
                      "text-xs truncate",
                      msg.recipientId === currentUser.uid && !msg.read ? "font-black text-slate-800" : "font-medium text-slate-500"
                    )}>
                      {msg.subject}
                    </p>
                  </button>
                ))}
              </div>
            ) : (
              <div className="p-8 text-center text-slate-400 flex flex-col items-center gap-3">
                <div className="w-12 h-12 bg-slate-50 rounded-full flex items-center justify-center">
                  <MessageSquare className="w-6 h-6 text-slate-200" />
                </div>
                <p className="text-xs font-bold">لا يوجد رسائل</p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Message Reader */}
      <div className="flex-1 bg-white rounded-[2.5rem] shadow-sm border border-slate-100 overflow-hidden flex flex-col">
        {selectedMessage ? (
          <div className="flex flex-col h-full">
            <div className="p-8 border-b border-slate-50 bg-slate-50/30">
              <div className="flex justify-between items-start mb-6">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 bg-emerald-100 rounded-2xl flex items-center justify-center text-emerald-700 font-black">
                    {(view === 'inbox' ? selectedMessage.senderName : selectedMessage.recipientName)[0]}
                  </div>
                  <div>
                    <h3 className="text-xl font-black text-slate-900">{selectedMessage.subject}</h3>
                    <div className="flex items-center gap-2 text-xs font-bold text-slate-500">
                      <span>{view === 'inbox' ? 'المرسل:' : 'المستلم:'}</span>
                      <span className="text-emerald-700">
                        {view === 'inbox' ? selectedMessage.senderName : selectedMessage.recipientName}
                      </span>
                      <span className="text-slate-300">•</span>
                      <span>{formatDateTime(selectedMessage.timestamp)}</span>
                    </div>
                  </div>
                </div>
                <button 
                  onClick={() => setConfirmDelete(selectedMessage)}
                  className="p-3 text-red-400 hover:text-red-600 hover:bg-red-50 rounded-2xl transition-all"
                  title="حذف الرسالة"
                >
                  <Trash2 className="w-6 h-6" />
                </button>
              </div>
            </div>
            
            <div className="flex-1 p-8 overflow-y-auto bg-white">
              <div className="prose prose-slate max-w-none">
                <p className="text-slate-700 font-medium leading-loose whitespace-pre-wrap text-lg">
                  {selectedMessage.body}
                </p>
              </div>
            </div>

            <div className="p-6 border-t border-slate-50 bg-slate-50/50 flex justify-end">
              {view === 'inbox' && (
                <button 
                  onClick={() => {
                    setInitialData({
                      recipientId: selectedMessage.senderId,
                      subject: `رد: ${selectedMessage.subject}`
                    });
                    setShowNewModal(true);
                  }}
                  className="px-8 py-3 bg-slate-900 text-white rounded-2xl font-black hover:bg-slate-800 transition-all flex items-center gap-2 shadow-lg active:scale-95"
                >
                  <MessageSquare className="w-5 h-5" />
                  <span>رد على الرسالة</span>
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center p-12 text-center opacity-50">
            <div className="w-24 h-24 bg-slate-50 rounded-[2.5rem] flex items-center justify-center mb-6">
              <MessageSquare className="w-10 h-10 text-slate-200" />
            </div>
            <h3 className="text-xl font-black text-slate-300">قم باختيار رسالة لعرض محتواها</h3>
            <p className="text-sm font-bold text-slate-200 mt-2">نظام مراسلات داخلي آمن ومشفر</p>
          </div>
        )}
      </div>

      {showNewModal && (
        <NewMessageModal 
          onClose={() => {
            setShowNewModal(false);
            setInitialData(undefined);
          }}
          currentUser={currentUser}
          users={users}
          initialData={initialData}
        />
      )}

      <ConfirmModal 
        isOpen={!!confirmDelete}
        onClose={() => setConfirmDelete(null)}
        onConfirm={() => confirmDelete && handleDeleteMessage(confirmDelete)}
        title="تأكيد حذف الرسالة"
        message="هل أنت متأكد من حذف هذه الرسالة؟ لن تظهر لك مرة أخرى في قائمة الرسائل."
      />
    </div>
  );
}

export { InternalMessagesWindow };
