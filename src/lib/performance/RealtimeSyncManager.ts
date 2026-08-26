import { onSnapshot } from 'firebase/firestore';
import { logger } from '../monitoring/ProductionLogger';

export type UnsubscribeFn = () => void;

interface SubscriptionRegistry {
  queryKey: string;
  subscribersCount: number;
  unsubscribeFn: UnsubscribeFn;
  lastSnapshotData: any;
  callbacks: Map<string, (data: any) => void>;
}

class RealtimeSyncManager {
  private registries: Map<string, SubscriptionRegistry> = new Map();
  private cleanupTimers: Map<string, NodeJS.Timeout> = new Map();
  private onlineStatus = true;
  private syncCheckTimer: NodeJS.Timeout | null = null;

  constructor() {
    if (typeof window !== 'undefined') {
      window.addEventListener('online', () => this.handleNetworkChange(true));
      window.addEventListener('offline', () => this.handleNetworkChange(false));
      this.onlineStatus = navigator.onLine;
    }
    // Only run periodic sync audits in development environment to avoid continuous loop overhead
    if ((import.meta as any).env?.DEV) {
      this.startPeriodicSyncAudit();
    }
  }

  private handleNetworkChange(isOnline: boolean) {
    this.onlineStatus = isOnline;
    logger.info(`Network connection state changed to: ${isOnline ? 'ONLINE' : 'OFFLINE'}`, { isOnline });
    if (isOnline) {
      this.triggerOfflineResync();
    }
  }

  private startPeriodicSyncAudit() {
    if (this.syncCheckTimer) {
      clearInterval(this.syncCheckTimer);
    }
    this.syncCheckTimer = setInterval(() => {
      this.auditListeners();
    }, 300000); // 5 minutes audit interval to save CPU cycles
  }

  private auditListeners() {
    if (!(import.meta as any).env?.DEV) return;
    const registryInfo = Array.from(this.registries.entries()).map(([key, value]) => ({
      key,
      subscribers: value.subscribersCount,
      hasLastData: value.lastSnapshotData !== null
    }));
    logger.debug('Auditing active firestore listener registries', { activeListeners: registryInfo });
  }

  private triggerOfflineResync() {
    logger.info('Network recovered, refreshing background active subscriptions', {
      registriesCount: this.registries.size
    });
  }

  /**
   * Subscribes to a firestore query path with deductive pooling (multicast snapshots).
   * Prevents dual listener charges on the same query path!
   */
  public subscribe(
    path: string,
    queryBuilder: () => any,
    callback: (data: any[]) => void,
    componentId: string
  ): UnsubscribeFn {
    const queryKey = path;

    // Clear any cleanup scheduled for this query due to recent unsubscriptions
    if (this.cleanupTimers.has(queryKey)) {
      clearTimeout(this.cleanupTimers.get(queryKey)!);
      this.cleanupTimers.delete(queryKey);
    }

    let registry = this.registries.get(queryKey);

    if (!registry) {
      if ((import.meta as any).env?.DEV) {
        logger.info(`Creating brand new Firestore centralized listener for path: ${path}`, { path, componentId });
      }
      
      const callbacksMap = new Map<string, (data: any) => void>();
      callbacksMap.set(componentId, callback);

      const firestoreQuery = queryBuilder();
      const unsubscribeFn = onSnapshot(
        firestoreQuery,
        (snapshot) => {
          const items: any[] = [];
          snapshot.forEach((doc) => {
            items.push({ id: doc.id, ...doc.data() });
          });

          // Registry refresh data
          const currentRegistry = this.registries.get(queryKey);
          if (currentRegistry) {
            currentRegistry.lastSnapshotData = items;
            // Fanout updates to all listener callbacks
            currentRegistry.callbacks.forEach((cb) => {
              try {
                cb(items);
              } catch (err) {
                logger.error('Callback fanout execution failed inside RealtimeSyncManager', err, { queryKey });
              }
            });
          }
        },
        (error) => {
          logger.error(`Snapshot subscription stream broken for query path: ${path}`, error, { path });
        }
      );

      registry = {
        queryKey,
        subscribersCount: 1,
        unsubscribeFn,
        lastSnapshotData: null,
        callbacks: callbacksMap
      };

      this.registries.set(queryKey, registry);
    } else {
      // Deduplicated listener utilization: Add callback to existing multicast pool
      if (registry.callbacks.has(componentId)) {
        // Already registered for this exact component. Just update callback reference to be fresh
        registry.callbacks.set(componentId, callback);
        if (registry.lastSnapshotData) {
          callback(registry.lastSnapshotData);
        }
        return () => this.unsubscribeComponent(queryKey, componentId);
      }

      if ((import.meta as any).env?.DEV) {
        logger.info(`Pooling callback request with existing Firestore active listener: ${path}`, { path, componentId });
      }
      registry.subscribersCount++;
      registry.callbacks.set(componentId, callback);
      
      // Instantly feedback last fetched cache to the newcomer
      if (registry.lastSnapshotData) {
        callback(registry.lastSnapshotData);
      }
    }

    return () => this.unsubscribeComponent(queryKey, componentId);
  }

  private unsubscribeComponent(queryKey: string, componentId: string) {
    const currentReg = this.registries.get(queryKey);
    if (!currentReg) return;

    currentReg.callbacks.delete(componentId);
    currentReg.subscribersCount--;

    if ((import.meta as any).env?.DEV) {
      logger.debug(`Subscriber detached from registry listener: ${queryKey}`, {
        remainingSubscribers: currentReg.subscribersCount,
        componentId
      });
    }

    if (currentReg.subscribersCount <= 0) {
      // Debounce actual unsubscribe in case of quick React component unmount/remount
      if (this.cleanupTimers.has(queryKey)) {
        clearTimeout(this.cleanupTimers.get(queryKey)!);
      }
      
      const cleanupDelay = setTimeout(() => {
        const checkReg = this.registries.get(queryKey);
        if (checkReg && checkReg.subscribersCount <= 0) {
          if ((import.meta as any).env?.DEV) {
            logger.info(`Unmounting unused Firestore centralized background listener for path: ${queryKey}`);
          }
          checkReg.unsubscribeFn();
          this.registries.delete(queryKey);
        }
        this.cleanupTimers.delete(queryKey);
      }, 5000); // 5 seconds wait

      this.cleanupTimers.set(queryKey, cleanupDelay);
    }
  }

  public getActiveListenerCounts(): number {
    return this.registries.size;
  }

  /**
   * Performs absolute teardown and forced cleanup of all listeners across the system.
   * Required for secure Tenant Isolation upon user login, logout or switching organizations.
   */
  public forceTenantUnsubscribeAll(): void {
    if (this.registries.size === 0 && this.cleanupTimers.size === 0) {
      return;
    }
    if ((import.meta as any).env?.DEV) {
      logger.info('RealtimeSyncManager: Tenant isolation cleanup requested. Resetting active database listeners.');
    }
    this.registries.forEach((registry, key) => {
      try {
        registry.unsubscribeFn();
        if ((import.meta as any).env?.DEV) {
          logger.info(`Successfully unsubscribed stale real-time stream: ${key}`);
        }
      } catch (err) {
        logger.error(`Error unsubscribing stream: ${key}`, err);
      }
    });
    this.registries.clear();
    
    this.cleanupTimers.forEach(timer => clearTimeout(timer));
    this.cleanupTimers.clear();
    if ((import.meta as any).env?.DEV) {
      logger.info('RealtimeSyncManager: All active background listeners have been securely purged.');
    }
  }

  public shutdown() {
    if (this.syncCheckTimer) clearInterval(this.syncCheckTimer);
    this.registries.forEach(registry => {
      registry.unsubscribeFn();
    });
    this.registries.clear();
    this.cleanupTimers.forEach(timer => clearTimeout(timer));
    this.cleanupTimers.clear();
  }
}

export const syncManager = new RealtimeSyncManager();
