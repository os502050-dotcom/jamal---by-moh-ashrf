import { Beneficiary, AidRequest } from '../types';

export interface SyncOperation {
  id: string; // unique ID of the sync transaction
  type: 'CREATE_BENEFICIARY' | 'UPDATE_BENEFICIARY' | 'CREATE_REQUEST' | 'UPDATE_REQUEST';
  entityId: string;
  data: any;
  timestamp: string;
  retryCount: number;
  lastError?: string;
}

export interface DeadLetterSyncOperation extends SyncOperation {
  movedToDeadLetterAt: string;
  failureReason: string;
}

export interface FormDraft {
  id: string; // e.g. "new-beneficiary" or a draft ID
  data: any;
  updatedAt: string;
}

export interface PendingUpload {
  id: string;
  entityType: 'beneficiary' | 'aidRequest';
  entityId: string;
  organizationId: string;
  fieldPath: string;
  fileName: string;
  category?: string;
  storagePath: string;
  contentType: string;
  size: number;
  lastModified: number;
  dataUrl: string;
  createdAt: string;
  retryCount: number;
  lastError?: string;
}

const DB_NAME = 'WamaOfflineDB';
const DB_VERSION = 4;

class OfflineStorage {
  private db: IDBDatabase | null = null;
  private isInitializing = false;
  private initPromise: Promise<IDBDatabase> | null = null;

  constructor() {
    this.init();
  }

  private async init(): Promise<IDBDatabase> {
    if (this.db) return this.db;
    if (this.isInitializing && this.initPromise) return this.initPromise;

    this.isInitializing = true;
    this.initPromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);

      request.onupgradeneeded = (event) => {
        const db = request.result;
        
        // 1. Beneficiaries cached store
        if (!db.objectStoreNames.contains('beneficiaries')) {
          db.createObjectStore('beneficiaries', { keyPath: 'id' });
        }
        
        // 2. Aid Requests cached store
        if (!db.objectStoreNames.contains('requests')) {
          db.createObjectStore('requests', { keyPath: 'id' });
        }

        // 3. Sync Queue store
        if (!db.objectStoreNames.contains('syncQueue')) {
          db.createObjectStore('syncQueue', { keyPath: 'id' });
        }

        // 4. Drafts store for field researchers auto-save
        if (!db.objectStoreNames.contains('drafts')) {
          db.createObjectStore('drafts', { keyPath: 'id' });
        }

        // 5. Dead-letter queue for exhausted sync operations requiring manual recovery
        if (!db.objectStoreNames.contains('deadLetterQueue')) {
          db.createObjectStore('deadLetterQueue', { keyPath: 'id' });
        }

        // 6. Pending attachment uploads kept outside Firestore documents
        if (!db.objectStoreNames.contains('pendingUploads')) {
          db.createObjectStore('pendingUploads', { keyPath: 'id' });
        }
      };

      request.onsuccess = () => {
        this.db = request.result;
        this.isInitializing = false;
        resolve(request.result);
      };

      request.onerror = (event) => {
        this.isInitializing = false;
        console.error('IndexedDB opening error:', request.error);
        reject(request.error);
      };
    });

    return this.initPromise;
  }

  // --- GENERAL HELPER WRAPPERS ---
  private async getStore(storeName: string, mode: IDBTransactionMode = 'readonly'): Promise<IDBObjectStore> {
    const db = await this.init();
    const transaction = db.transaction(storeName, mode);
    return transaction.objectStore(storeName);
  }

  // --- BENEFICIARIES CRUD ---
  public async getBeneficiaries(): Promise<Beneficiary[]> {
    try {
      const store = await this.getStore('beneficiaries', 'readonly');
      return new Promise((resolve, reject) => {
        const request = store.getAll();
        request.onsuccess = () => resolve(request.result || []);
        request.onerror = () => reject(request.error);
      });
    } catch (e) {
      console.error('OfflineStorage getBeneficiaries fail, returning empty:', e);
      return [];
    }
  }

  public async saveBeneficiary(beneficiary: Beneficiary): Promise<void> {
    try {
      const store = await this.getStore('beneficiaries', 'readwrite');
      return new Promise((resolve, reject) => {
        const request = store.put(beneficiary);
        request.onsuccess = () => resolve();
        request.onerror = () => reject(request.error);
      });
    } catch (e) {
      console.error('OfflineStorage saveBeneficiary fail:', e);
    }
  }

  public async saveBeneficiariesBatch(items: Beneficiary[]): Promise<void> {
    try {
      const db = await this.init();
      const transaction = db.transaction('beneficiaries', 'readwrite');
      const store = transaction.objectStore('beneficiaries');
      
      items.forEach(item => {
        store.put(item);
      });

      return new Promise((resolve, reject) => {
        transaction.oncomplete = () => resolve();
        transaction.onerror = () => reject(transaction.error);
      });
    } catch (e) {
      console.error('OfflineStorage saveBeneficiariesBatch fail:', e);
    }
  }

  // --- REQUESTS CRUD ---
  public async getRequests(): Promise<AidRequest[]> {
    try {
      const store = await this.getStore('requests', 'readonly');
      return new Promise((resolve, reject) => {
        const request = store.getAll();
        request.onsuccess = () => resolve(request.result || []);
        request.onerror = () => reject(request.error);
      });
    } catch (e) {
      console.error('OfflineStorage getRequests fail, returning empty:', e);
      return [];
    }
  }

  public async saveRequest(aidRequest: AidRequest): Promise<void> {
    try {
      const store = await this.getStore('requests', 'readwrite');
      return new Promise((resolve, reject) => {
        const request = store.put(aidRequest);
        request.onsuccess = () => resolve();
        request.onerror = () => reject(request.error);
      });
    } catch (e) {
      console.error('OfflineStorage saveRequest fail:', e);
    }
  }

  public async saveRequestsBatch(items: AidRequest[]): Promise<void> {
    try {
      const db = await this.init();
      const transaction = db.transaction('requests', 'readwrite');
      const store = transaction.objectStore('requests');
      
      items.forEach(item => {
        store.put(item);
      });

      return new Promise((resolve, reject) => {
        transaction.oncomplete = () => resolve();
        transaction.onerror = () => reject(transaction.error);
      });
    } catch (e) {
      console.error('OfflineStorage saveRequestsBatch fail:', e);
    }
  }

  // --- SYNC QUEUE ---
  public async getSyncQueue(): Promise<SyncOperation[]> {
    try {
      const store = await this.getStore('syncQueue', 'readonly');
      return new Promise((resolve, reject) => {
        const request = store.getAll();
        request.onsuccess = () => {
          // Sort chronologically by timestamp
          const sorted = (request.result || []).sort(
            (a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
          );
          resolve(sorted);
        };
        request.onerror = () => reject(request.error);
      });
    } catch (e) {
      console.error('OfflineStorage getSyncQueue fail:', e);
      return [];
    }
  }

  public async addToSyncQueue(op: Omit<SyncOperation, 'id' | 'timestamp' | 'retryCount'>): Promise<SyncOperation> {
    const syncOp: SyncOperation = {
      ...op,
      id: Math.random().toString(36).substring(2, 11),
      timestamp: new Date().toISOString(),
      retryCount: 0
    };

    try {
      const store = await this.getStore('syncQueue', 'readwrite');
      return new Promise((resolve, reject) => {
        const request = store.put(syncOp);
        request.onsuccess = () => resolve(syncOp);
        request.onerror = () => reject(request.error);
      });
    } catch (e) {
      console.error('OfflineStorage addToSyncQueue fail, returning fallback:', e);
      return syncOp;
    }
  }

  public async updateSyncQueueOp(op: SyncOperation): Promise<void> {
    try {
      const store = await this.getStore('syncQueue', 'readwrite');
      return new Promise((resolve, reject) => {
        const request = store.put(op);
        request.onsuccess = () => resolve();
        request.onerror = () => reject(request.error);
      });
    } catch (e) {
      console.error('OfflineStorage updateSyncQueueOp fail:', e);
    }
  }

  public async removeFromSyncQueue(id: string): Promise<void> {
    try {
      const store = await this.getStore('syncQueue', 'readwrite');
      return new Promise((resolve, reject) => {
        const request = store.delete(id);
        request.onsuccess = () => resolve();
        request.onerror = () => reject(request.error);
      });
    } catch (e) {
      console.error('OfflineStorage removeFromSyncQueue fail:', e);
    }
  }

  public async getDeadLetterQueue(): Promise<DeadLetterSyncOperation[]> {
    try {
      const store = await this.getStore('deadLetterQueue', 'readonly');
      return new Promise((resolve, reject) => {
        const request = store.getAll();
        request.onsuccess = () => {
          const sorted = (request.result || []).sort(
            (a, b) => new Date(a.movedToDeadLetterAt).getTime() - new Date(b.movedToDeadLetterAt).getTime()
          );
          resolve(sorted);
        };
        request.onerror = () => reject(request.error);
      });
    } catch (e) {
      console.error('OfflineStorage getDeadLetterQueue fail:', e);
      return [];
    }
  }

  public async moveToDeadLetter(op: SyncOperation, failureReason: string): Promise<void> {
    try {
      const db = await this.init();
      const transaction = db.transaction(['syncQueue', 'deadLetterQueue'], 'readwrite');
      const deadLetterOp: DeadLetterSyncOperation = {
        ...op,
        lastError: failureReason,
        failureReason,
        movedToDeadLetterAt: new Date().toISOString()
      };
      transaction.objectStore('deadLetterQueue').put(deadLetterOp);
      transaction.objectStore('syncQueue').delete(op.id);

      return new Promise((resolve, reject) => {
        transaction.oncomplete = () => resolve();
        transaction.onerror = () => reject(transaction.error);
      });
    } catch (e) {
      console.error('OfflineStorage moveToDeadLetter fail:', e);
      throw e;
    }
  }

  public async retryDeadLetterOperation(id: string): Promise<void> {
    try {
      const deadLetterOps = await this.getDeadLetterQueue();
      const deadLetterOp = deadLetterOps.find(op => op.id === id);
      if (!deadLetterOp) return;
      const { movedToDeadLetterAt, failureReason, ...syncOp } = deadLetterOp;
      const syncStore = await this.getStore('syncQueue', 'readwrite');
      await new Promise<void>((resolve, reject) => {
        const request = syncStore.put({
          ...syncOp,
          retryCount: 0,
          lastError: undefined,
          timestamp: new Date().toISOString()
        });
        request.onsuccess = () => resolve();
        request.onerror = () => reject(request.error);
      });

      const deadLetterStore = await this.getStore('deadLetterQueue', 'readwrite');
      await new Promise<void>((resolve, reject) => {
        const request = deadLetterStore.delete(id);
        request.onsuccess = () => resolve();
        request.onerror = () => reject(request.error);
      });
    } catch (e) {
      console.error('OfflineStorage retryDeadLetterOperation fail:', e);
      throw e;
    }
  }

  // --- PENDING ATTACHMENT UPLOADS ---
  public async savePendingUpload(upload: Omit<PendingUpload, 'createdAt' | 'retryCount'>): Promise<void> {
    try {
      const store = await this.getStore('pendingUploads', 'readwrite');
      const pendingUpload: PendingUpload = {
        ...upload,
        createdAt: new Date().toISOString(),
        retryCount: 0
      };
      return new Promise((resolve, reject) => {
        const request = store.put(pendingUpload);
        request.onsuccess = () => resolve();
        request.onerror = () => reject(request.error);
      });
    } catch (e) {
      console.error('OfflineStorage savePendingUpload fail:', e);
    }
  }

  public async getPendingUploads(): Promise<PendingUpload[]> {
    try {
      const store = await this.getStore('pendingUploads', 'readonly');
      return new Promise((resolve, reject) => {
        const request = store.getAll();
        request.onsuccess = () => resolve(request.result || []);
        request.onerror = () => reject(request.error);
      });
    } catch (e) {
      console.error('OfflineStorage getPendingUploads fail:', e);
      return [];
    }
  }

  public async removePendingUpload(id: string): Promise<void> {
    try {
      const store = await this.getStore('pendingUploads', 'readwrite');
      return new Promise((resolve, reject) => {
        const request = store.delete(id);
        request.onsuccess = () => resolve();
        request.onerror = () => reject(request.error);
      });
    } catch (e) {
      console.error('OfflineStorage removePendingUpload fail:', e);
    }
  }

  // --- DRAFTS AUTO_SAVE ---
  public async getDraft(id: string): Promise<any | null> {
    try {
      const store = await this.getStore('drafts', 'readonly');
      return new Promise((resolve, reject) => {
        const request = store.get(id);
        request.onsuccess = () => {
          resolve(request.result ? request.result.data : null);
        };
        request.onerror = () => reject(request.error);
      });
    } catch (e) {
      console.error('OfflineStorage getDraft fail:', e);
      return null;
    }
  }

  public async saveDraft(id: string, data: any): Promise<void> {
    try {
      const store = await this.getStore('drafts', 'readwrite');
      const draft: FormDraft = {
        id,
        data,
        updatedAt: new Date().toISOString()
      };
      return new Promise((resolve, reject) => {
        const request = store.put(draft);
        request.onsuccess = () => resolve();
        request.onerror = () => reject(request.error);
      });
    } catch (e) {
      console.error('OfflineStorage saveDraft fail:', e);
    }
  }

  public async removeDraft(id: string): Promise<void> {
    try {
      const store = await this.getStore('drafts', 'readwrite');
      return new Promise((resolve, reject) => {
        const request = store.delete(id);
        request.onsuccess = () => resolve();
        request.onerror = () => reject(request.error);
      });
    } catch (e) {
      console.error('OfflineStorage removeDraft fail:', e);
    }
  }

  public async clearSyncQueue(): Promise<void> {
    try {
      const store = await this.getStore('syncQueue', 'readwrite');
      return new Promise((resolve, reject) => {
        const request = store.clear();
        request.onsuccess = () => resolve();
        request.onerror = () => reject(request.error);
      });
    } catch (e) {
      console.error('OfflineStorage clearSyncQueue fail:', e);
    }
  }

  // Clear specific local cache collections safely
  public async clearCaches(): Promise<void> {
    try {
      const db = await this.init();
      const transaction = db.transaction(['beneficiaries', 'requests', 'drafts'], 'readwrite');
      transaction.objectStore('beneficiaries').clear();
      transaction.objectStore('requests').clear();
      transaction.objectStore('drafts').clear();
      return new Promise((resolve) => {
        transaction.oncomplete = () => resolve();
      });
    } catch (e) {
      console.error('OfflineStorage clearCaches failed:', e);
    }
  }
}

export const offlineStorage = new OfflineStorage();
