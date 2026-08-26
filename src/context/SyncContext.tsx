import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { offlineStorage, DeadLetterSyncOperation, SyncOperation } from '../services/OfflineStorage';
import { db, storage, logActivity, uploadBytes, STORAGE_OPTIONAL_WARNING_MESSAGE } from '../firebase';
import { doc, getDoc, setDoc, updateDoc } from 'firebase/firestore';
import { ref, getDownloadURL } from 'firebase/storage';
import { toast } from 'react-toastify';

const getRequiredOrganizationId = (...candidates: Array<string | null | undefined>) => {
  const organizationId = candidates.find(value => typeof value === 'string' && value.trim().length > 0)?.trim();
  if (!organizationId) {
    throw new Error('organizationId is required for synchronized write operations.');
  }
  return organizationId;
};

interface SyncContextType {
  isOnline: boolean;
  isWeak: boolean;
  pendingCount: number;
  isSyncing: boolean;
  lastSyncTime: string | null;
  syncProgress: number; // 0 to 100
  syncQueue: SyncOperation[];
  deadLetterQueue: DeadLetterSyncOperation[];
  deadLetterCount: number;
  lastSyncError: string | null;
  forceSync: () => Promise<void>;
  retryDeadLetterOperation: (id: string) => Promise<void>;
  queueOperation: (type: SyncOperation['type'], entityId: string, data: any) => Promise<void>;
}

const SyncContext = createContext<SyncContextType | undefined>(undefined);

export const useSync = () => {
  const context = useContext(SyncContext);
  if (!context) {
    throw new Error('useSync must be used inside a SyncProvider');
  }
  return context;
};

// Converts Base64 data URLs back to Blobs for Firebase Storage uploading
function dataURLtoBlob(dataurl: string): Blob {
  const arr = dataurl.split(',');
  const mime = arr[0].match(/:(.*?);/)?.[1] || 'application/octet-stream';
  const bstr = atob(arr[1]);
  let n = bstr.length;
  const u8arr = new Uint8Array(n);
  while (n--) {
    u8arr[n] = bstr.charCodeAt(n);
  }
  return new Blob([u8arr], { type: mime });
}

export const SyncProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [isOnline, setIsOnline] = useState<boolean>(navigator.onLine);
  const [isWeak, setIsWeak] = useState<boolean>(false);
  const [pendingCount, setPendingCount] = useState<number>(0);
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [syncProgress, setSyncProgress] = useState<number>(0);
  const [syncQueue, setSyncQueue] = useState<SyncOperation[]>([]);
  const [deadLetterQueue, setDeadLetterQueue] = useState<DeadLetterSyncOperation[]>([]);
  const [lastSyncError, setLastSyncError] = useState<string | null>(null);
  const [lastSyncTime, setLastSyncTime] = useState<string | null>(
    localStorage.getItem('wama_last_sync_time')
  );

  // Detect Network Connectivity and latency
  const checkDetailedConnection = useCallback(async () => {
    if (!navigator.onLine) {
      setIsOnline(false);
      setIsWeak(false);
      return;
    }

    try {
      const startTime = Date.now();
      const response = await fetch('https://www.google.com/favicon.ico', {
        mode: 'no-cors',
        cache: 'no-store',
      });
      const duration = Date.now() - startTime;
      
      setIsOnline(true);
      setIsWeak(duration > 1500); // Trigger weak network banner if response exceeds 1.5s
    } catch (e) {
      setIsOnline(false);
      setIsWeak(false);
    }
  }, []);

  useEffect(() => {
    const handleOnline = () => {
      toast.info('🌐 تم استعادة الاتصال بالإنترنت! جاري فحص جودة الشبكة ونبدأ المزامنة تلقائيًا...');
      checkDetailedConnection();
    };

    const handleOffline = () => {
      toast.warning('⚠️ تم قطع الاتصال بالإنترنت. تم تفعيل نظام العمل دون اتصال التلقائي!');
      setIsOnline(false);
      setIsWeak(false);
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    checkDetailedConnection();
    const interval = setInterval(checkDetailedConnection, 15000);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      clearInterval(interval);
    };
  }, [checkDetailedConnection]);

  // Load sync queue details
  const refreshQueueState = useCallback(async () => {
    const queue = await offlineStorage.getSyncQueue();
    const deadLetters = await offlineStorage.getDeadLetterQueue();
    setSyncQueue(queue);
    setDeadLetterQueue(deadLetters);
    setPendingCount(queue.length);
  }, []);

  useEffect(() => {
    refreshQueueState();
  }, [refreshQueueState]);

  // Upload attachments and parse files from offline base64 back to permanent Cloud URLs
  const processAttachmentsForSync = async (data: any, code: string, organizationId: string, entityId: string): Promise<any> => {
    const updatedData = { ...data };
    let attachmentUploadSkipped = false;

    // 1. Process files list
    if (updatedData.attachments && updatedData.attachments.length > 0) {
      const uploaded = await Promise.all(updatedData.attachments.map(async (att: any) => {
        if (att.url && att.url.startsWith('data:')) {
          const safeCategory = (att.category || 'other').replace(/\s/g, '_');
          const storagePath = att.storagePath || `organizations/${organizationId}/beneficiaries/${code}/attachments/${safeCategory}/${Date.now()}_${att.name}`;
          try {
            const blob = dataURLtoBlob(att.url);
            const fileRef = ref(storage, storagePath);
            const snapshot = await uploadBytes(fileRef, blob);
            const url = await getDownloadURL(snapshot.ref);
            return { name: att.name, url, category: att.category };
          } catch (err) {
            console.error(`Failed to upload queued base64 file for ${att.name}:`, err);
            attachmentUploadSkipped = true;
            const contentType = att.contentType || att.url.match(/^data:(.*?);base64,/)?.[1] || 'application/octet-stream';
            await offlineStorage.savePendingUpload({
              id: `beneficiary:${entityId}:${storagePath}`,
              entityType: 'beneficiary',
              entityId,
              organizationId,
              fieldPath: 'attachments',
              fileName: att.name,
              category: att.category,
              storagePath,
              contentType,
              size: att.size || 0,
              lastModified: att.lastModified || Date.now(),
              dataUrl: att.url,
              lastError: 'storage_unavailable'
            });
            return {
              ...att,
              url: '',
              pendingUpload: true,
              storagePath,
              contentType,
              uploadError: 'storage_unavailable'
            };
          }
        }
        return att;
      }));
      updatedData.attachments = uploaded;
    }

    // 2. Process primary ID card image
    if (updatedData.idCardImage && updatedData.idCardImage.startsWith('data:')) {
      const storagePath = updatedData.idCardImageStoragePath || `organizations/${organizationId}/beneficiaries/${code}/idCard/${Date.now()}_idcard.jpg`;
      try {
        const blob = dataURLtoBlob(updatedData.idCardImage);
        const fileRef = ref(storage, storagePath);
        const snapshot = await uploadBytes(fileRef, blob);
        const url = await getDownloadURL(snapshot.ref);
        updatedData.idCardImage = url;
      } catch (err) {
        console.error('Failed to upload queued base64 idCardImage:', err);
        attachmentUploadSkipped = true;
        const contentType = updatedData.idCardImage.match(/^data:(.*?);base64,/)?.[1] || 'image/jpeg';
        await offlineStorage.savePendingUpload({
          id: `beneficiary:${entityId}:${storagePath}`,
          entityType: 'beneficiary',
          entityId,
          organizationId,
          fieldPath: 'idCardImage',
          fileName: 'idcard.jpg',
          category: 'idCard',
          storagePath,
          contentType,
          size: 0,
          lastModified: Date.now(),
          dataUrl: updatedData.idCardImage,
          lastError: 'storage_unavailable'
        });
        updatedData.idCardImage = '';
        updatedData.idCardImageUploadPending = true;
        updatedData.idCardImageStoragePath = storagePath;
        updatedData.idCardImageContentType = contentType;
        updatedData.idCardImageUploadError = 'storage_unavailable';
      }
    }

    if (attachmentUploadSkipped) {
      toast.warning(STORAGE_OPTIONAL_WARNING_MESSAGE);
    }

    return updatedData;
  };

  const processPendingUploads = useCallback(async () => {
    if (!isOnline) return;

    const pendingUploads = await offlineStorage.getPendingUploads();
    if (pendingUploads.length === 0) return;

    for (const pending of pendingUploads) {
      try {
        const organizationId = getRequiredOrganizationId(pending.organizationId);
        const blob = dataURLtoBlob(pending.dataUrl);
        const fileRef = ref(storage, pending.storagePath);
        const snapshot = await uploadBytes(fileRef, blob);
        const url = await getDownloadURL(snapshot.ref);
        const collectionName = pending.entityType === 'beneficiary' ? 'beneficiaries' : 'aidRequests';
        const targetRef = doc(db, 'organizations', organizationId, collectionName, pending.entityId);
        const targetSnap = await getDoc(targetRef);

        if (!targetSnap.exists()) {
          await offlineStorage.removePendingUpload(pending.id);
          continue;
        }

        const existing = targetSnap.data() || {};
        if (pending.fieldPath === 'attachments') {
          const attachments = Array.isArray(existing.attachments) ? existing.attachments : [];
          const updatedAttachments = attachments.map((att: any) => (
            att?.storagePath === pending.storagePath
              ? {
                  ...att,
                  url,
                  pendingUpload: false,
                  uploadError: null
                }
              : att
          ));
          await updateDoc(targetRef, {
            attachments: updatedAttachments,
            updatedAt: new Date().toISOString()
          });
        } else if (pending.fieldPath === 'idCardImage') {
          await updateDoc(targetRef, {
            idCardImage: url,
            idCardImageUploadPending: false,
            idCardImageUploadError: null,
            updatedAt: new Date().toISOString()
          });
        }

        await offlineStorage.removePendingUpload(pending.id);
      } catch (err) {
        console.warn('Pending attachment upload retry deferred:', pending.storagePath, err);
        break;
      }
    }
  }, [isOnline]);

  // Synchronize item to Cloud Storage / Firestore
  const executeOperationOnFirestore = async (op: SyncOperation) => {
    const { type, entityId, data } = op;
    
    switch (type) {
      case 'CREATE_BENEFICIARY': {
        const code = data.beneficiaryCode || `BEN-${Math.floor(1000 + Math.random() * 9000)}`;
        const organizationId = getRequiredOrganizationId(data?.organizationId);
        const resolvedData = await processAttachmentsForSync(data, code, organizationId, entityId);
        const docRef = doc(db, 'organizations', organizationId, 'beneficiaries', entityId);
        
        await setDoc(docRef, {
          ...resolvedData,
          id: entityId,
          organizationId,
          beneficiaryCode: code,
          syncedAt: new Date().toISOString()
        });

        // Sync back update into local database cache
        await offlineStorage.saveBeneficiary({ ...resolvedData, id: entityId, organizationId, beneficiaryCode: code });
        break;
      }
      case 'UPDATE_BENEFICIARY': {
        const code = data.beneficiaryCode || 'UPDATED';
        const cachedBeneficiaries = await offlineStorage.getBeneficiaries();
        const baseItem = cachedBeneficiaries.find(x => x.id === entityId) || {};
        const organizationId =
          getRequiredOrganizationId(
            data?.organizationId,
            (baseItem as any)?.organizationId
          );
        const resolvedData = await processAttachmentsForSync(data, code, organizationId, entityId);
        const docRef = doc(db, 'organizations', organizationId, 'beneficiaries', entityId);

        await updateDoc(docRef, {
          ...resolvedData,
          organizationId,
          syncedAt: new Date().toISOString()
        });

        // Read previous offline beneficiary state and patch locally
        await offlineStorage.saveBeneficiary({
          ...baseItem,
          ...resolvedData,
          organizationId,
          id: entityId
        } as any);
        break;
      }
      case 'CREATE_REQUEST': {
        const organizationId = getRequiredOrganizationId(data?.organizationId);
        const docRef = doc(db, 'organizations', organizationId, 'aidRequests', entityId);
        await setDoc(docRef, {
          ...data,
          id: entityId,
          organizationId,
          syncedAt: new Date().toISOString()
        });
        await offlineStorage.saveRequest({ ...data, id: entityId, organizationId });
        break;
      }
      case 'UPDATE_REQUEST': {
        const cachedRequests = await offlineStorage.getRequests();
        const baseReq = cachedRequests.find(x => x.id === entityId) || {};
        const organizationId =
          getRequiredOrganizationId(
            data?.organizationId,
            (baseReq as any)?.organizationId
          );
        const docRef = doc(db, 'organizations', organizationId, 'aidRequests', entityId);
        await updateDoc(docRef, {
          ...data,
          organizationId,
          syncedAt: new Date().toISOString()
        });

        await offlineStorage.saveRequest({
          ...baseReq,
          ...data,
          organizationId,
          id: entityId
        } as any);
        break;
      }
    }
  };

  const processQueue = useCallback(async () => {
    if (isSyncing || !isOnline) return;

    const queue = await offlineStorage.getSyncQueue();
    if (queue.length === 0) return;

    setIsSyncing(true);
    setSyncProgress(0);

    let successfullySynced = 0;

    for (let i = 0; i < queue.length; i++) {
      const op = queue[i];
      try {
        await executeOperationOnFirestore(op);
        await offlineStorage.removeFromSyncQueue(op.id);
        successfullySynced++;
        
        const progressVal = Math.round(((i + 1) / queue.length) * 100);
        setSyncProgress(progressVal);
      } catch (err: any) {
        console.error(`Queue Sync failed for operation ${op.id}:`, err);
        op.retryCount += 1;
        op.lastError = err?.message || String(err);
        setLastSyncError(op.lastError);
        
        if (op.retryCount >= 5) {
          await offlineStorage.moveToDeadLetter(op, op.lastError);
          toast.error(`⚠️ تعذرت مزامنة العملية [${op.type}] بعد عدة محاولات. تم نقلها لقائمة الاسترداد اليدوي بدلاً من حذفها.`);
        } else {
          await offlineStorage.updateSyncQueueOp(op);
          break; // Halt execution until network quality checks succeed
        }
      }
    }

    await refreshQueueState();
    await processPendingUploads();
    setIsSyncing(false);
    setSyncProgress(0);

    if (successfullySynced > 0) {
      const timeStr = new Date().toLocaleTimeString('ar-EG-u-nu-latn', { hour: '2-digit', minute: '2-digit' });
      setLastSyncTime(timeStr);
      localStorage.setItem('wama_last_sync_time', timeStr);
      toast.success(`✅ تمت مزامنة عدد (${successfullySynced}) من الحركات وتدفقات العمل المستجدة لمخزن السحابة المركزي!`);
      
      await logActivity('service-sync', 'AutoSync', `تمت مزامنة العمليات المعلقة بنجاح، العدد: ${successfullySynced}`).catch(console.error);
    }
  }, [isSyncing, isOnline, refreshQueueState, processPendingUploads]);

  useEffect(() => {
    if (isOnline && pendingCount > 0 && !isSyncing) {
      const timer = setTimeout(() => {
        processQueue();
      }, 3000);
      return () => clearTimeout(timer);
    }
  }, [isOnline, pendingCount, isSyncing, processQueue]);

  useEffect(() => {
    if (isOnline && !isSyncing) {
      const timer = setTimeout(() => {
        processPendingUploads();
      }, 3000);
      return () => clearTimeout(timer);
    }
  }, [isOnline, isSyncing, processPendingUploads]);

  const forceSync = async () => {
    if (!isOnline) {
      toast.error('❌ تعذر القيام بموجة المزامنة: لا يوجد إشارة إنترنت حية حالياً!');
      return;
    }
    await processQueue();
  };

  const retryDeadLetterOperation = async (id: string) => {
    await offlineStorage.retryDeadLetterOperation(id);
    await refreshQueueState();
    if (isOnline && !isSyncing) {
      await processQueue();
    }
  };

  const queueOperation = async (type: SyncOperation['type'], entityId: string, data: any) => {
    // 1. Instantly save to IndexedDB cache
    if (type === 'CREATE_BENEFICIARY' || type === 'UPDATE_BENEFICIARY') {
      const currentLoc = await offlineStorage.getBeneficiaries();
      const existing = currentLoc.find(x => x.id === entityId);
      const updatedBeneficiary = {
        ...existing,
        ...data,
        id: entityId,
        idCardImage: data.idCardImage || existing?.idCardImage
      };
      await offlineStorage.saveBeneficiary(updatedBeneficiary);
    } else if (type === 'CREATE_REQUEST' || type === 'UPDATE_REQUEST') {
      const currentLoc = await offlineStorage.getRequests();
      const existing = currentLoc.find(x => x.id === entityId);
      const updatedReq = {
        ...existing,
        ...data,
        id: entityId
      };
      await offlineStorage.saveRequest(updatedReq);
    }

    // 2. Add to Sync Queue
    await offlineStorage.addToSyncQueue({
      type,
      entityId,
      data
    });

    await refreshQueueState();

    if (!isOnline) {
      toast.info('💾 تم تسجيل المدخلات وحفظها في قاعدة البيانات المحلية المشفرة للمتصفح. سيتم إعلان المركز فور التقاط الإشارة!');
    } else if (!isSyncing) {
      void processQueue();
    }
  };

  return (
    <SyncContext.Provider
      value={{
        isOnline,
        isWeak,
        pendingCount,
        isSyncing,
        lastSyncTime,
        syncProgress,
        syncQueue,
        deadLetterQueue,
        deadLetterCount: deadLetterQueue.length,
        lastSyncError,
        forceSync,
        retryDeadLetterOperation,
        queueOperation
      }}
    >
      {children}
    </SyncContext.Provider>
  );
};
