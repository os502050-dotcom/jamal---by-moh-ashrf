import { logger } from '../monitoring/ProductionLogger';

export interface CacheEntry<T> {
  data: T;
  timestamp: number;
  etag: string;
}

export interface OfflineAction {
  id: string;
  timestamp: string;
  collection: string;
  docId: string;
  type: 'set' | 'update' | 'delete';
  payload: any;
  retryCount: number;
}

class SmartCacheLayer {
  private memoryCache: Map<string, CacheEntry<any>> = new Map();
  private offlineQueue: OfflineAction[] = [];
  private onQueueProcessCallbacks: Set<(action: OfflineAction) => Promise<any>> = new Set();
  private readonly defaultTTL = 5 * 60 * 1000; // 5 minutes cache TTL

  constructor() {
    this.loadOfflineQueue();
  }

  private loadOfflineQueue() {
    if (typeof window === 'undefined') return;
    try {
      const stored = localStorage.getItem('wama_offline_queue');
      if (stored) {
        this.offlineQueue = JSON.parse(stored);
        logger.info(`Loaded ${this.offlineQueue.length} queued offline tasks from disk`, {
          queueSize: this.offlineQueue.length
        });
      }
    } catch (err) {
      logger.error('Failed to parse persistent offline queue', err);
    }
  }

  private saveOfflineQueue() {
    if (typeof window === 'undefined') return;
    try {
      localStorage.setItem('wama_offline_queue', JSON.stringify(this.offlineQueue));
    } catch (err) {
      logger.error('Failed to persist offline queue to LocalStorage', err);
    }
  }

  public registerQueueProcessor(callback: (action: OfflineAction) => Promise<any>) {
    this.onQueueProcessCallbacks.add(callback);
    // If online, immediately empty out the queue
    if (typeof navigator !== 'undefined' && navigator.onLine) {
      this.processOfflineQueue();
    }
  }

  public getCache<T>(key: string): T | null {
    const entry = this.memoryCache.get(key);
    if (!entry) return null;

    // Check TTL
    if (Date.now() - entry.timestamp > this.defaultTTL) {
      logger.debug(`Cache key '${key}' has expired. Soft value returned for SWR.`, { key });
      return entry.data; // Return stale value anyway (SWR pattern)
    }

    return entry.data;
  }

  public setCache<T>(key: string, data: T) {
    const hash = Math.random().toString(36).substring(2, 8);
    this.memoryCache.set(key, {
      data,
      timestamp: Date.now(),
      etag: `etag-${hash}`
    });
  }

  public invalidateCache(key: string) {
    this.memoryCache.delete(key);
  }

  public clearAllCache() {
    this.memoryCache.clear();
  }

  /**
   * Appends action to persistent queue for offline synchronization
   */
  public enqueueOfflineAction(
    collection: string,
    docId: string,
    type: 'set' | 'update' | 'delete',
    payload: any
  ): OfflineAction {
    const action: OfflineAction = {
      id: `act-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      timestamp: new Date().toISOString(),
      collection,
      docId,
      type,
      payload,
      retryCount: 0
    };

    this.offlineQueue.push(action);
    this.saveOfflineQueue();

    logger.warn(`Device is currently offline/network sluggish. Transaction held in pending queue:`, {
      actionId: action.id,
      collection,
      type
    });

    return action;
  }

  /**
   * Iterates and executes all queued elements once connectivity re-establishes
   */
  public async processOfflineQueue(): Promise<void> {
    if (this.offlineQueue.length === 0) return;
    logger.info(`Initiating synchronization recovery for ${this.offlineQueue.length} actions`, {
      queueLength: this.offlineQueue.length
    });

    const pendingActions = [...this.offlineQueue];
    
    for (const action of pendingActions) {
      let succeeded = false;
      
      for (const cb of this.onQueueProcessCallbacks) {
        try {
          await cb(action);
          succeeded = true;
          break; // Action handled successfully
        } catch (err) {
          logger.error(`Processor failed handling offline task: ${action.id}`, err, { action });
        }
      }

      if (succeeded) {
        this.offlineQueue = this.offlineQueue.filter(a => a.id !== action.id);
        this.saveOfflineQueue();
        logger.info(`Successfully synchronized and synced offline transaction log.`, { actionId: action.id });
      } else {
        action.retryCount++;
        if (action.retryCount > 5) {
          logger.critical(`Offline action ${action.id} failed after maximum retry attempts. Dropping from sync queue.`, null, { action });
          this.offlineQueue = this.offlineQueue.filter(a => a.id !== action.id);
          this.saveOfflineQueue();
        } else {
          // Keep in queue for next cycle
          this.saveOfflineQueue();
          break; // Stop execution on blocking error until next attempt
        }
      }
    }
  }

  public getQueueLength(): number {
    return this.offlineQueue.length;
  }

  public getOfflineQueue(): OfflineAction[] {
    return [...this.offlineQueue];
  }
}

export const smartCache = new SmartCacheLayer();
