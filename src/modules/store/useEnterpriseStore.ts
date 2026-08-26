import { create } from 'zustand';
import { 
  db, 
  onSnapshot, 
  query, 
  where, 
  orderBy, 
  limit, 
  or, 
  doc as firestoreDoc, 
  collection as firestoreCollection,
  handleFirestoreError,
  OperationType
} from '../../firebase';
import { 
  User, 
  Beneficiary, 
  AidRequest, 
  Notification, 
  InternalMessage, 
  DocAsset, 
  BudgetEntry,
  BudgetEstimate,
  StaffMember,
  StaffPayment,
  AdhaBeneficiary,
  AdhaBudgetEntry,
  RamadanBeneficiary,
  RamadanBudgetEntry,
  WinterBeneficiary,
  WinterBudgetEntry,
  EducationBeneficiary,
  EducationBudgetEntry,
  SystemConfig,
  AidStatus,
  Meeting,
  EligibilityCriterion,
  ContactInfo,
  BoardMember,
  BoardDecision
} from '../../types';
import { offlineStorage } from '../../services/OfflineStorage';
import { UserRole } from '../../constants/roles';
import { TenantGuard, assertOrganizationIsolation } from '../../lib/security/TenantGuard';

interface EnterpriseState {
  user: User | null;
  beneficiaries: Beneficiary[];
  aidRequests: AidRequest[];
  users: User[];
  notifications: Notification[];
  internalMessages: InternalMessage[];
  documents: DocAsset[];
  budgetEntries: BudgetEntry[];
  budgetEstimates: BudgetEstimate[];
  staffMembers: StaffMember[];
  staffPayments: StaffPayment[];
  adhaBeneficiaries: AdhaBeneficiary[];
  adhaBudgetEntries: AdhaBudgetEntry[];
  ramadanBeneficiaries: RamadanBeneficiary[];
  ramadanBudgetEntries: RamadanBudgetEntry[];
  winterBeneficiaries: WinterBeneficiary[];
  winterBudgetEntries: WinterBudgetEntry[];
  educationBeneficiaries: EducationBeneficiary[];
  educationBudgetEntries: EducationBudgetEntry[];
  logs: any[];
  systemConfig: SystemConfig | null;
  isPendingApproval: boolean;
  boxBudget?: any; // general budget extra

  // Extra Realtime Sync State
  meetings: Meeting[];
  eligibilityCriteria: EligibilityCriterion[];
  contactInfo: ContactInfo | null;
  boardMembers: BoardMember[];
  boardDecisions: BoardDecision[];
  
  // Setters
  setUser: (user: User | null) => void;
  setIsPendingApproval: (pending: boolean) => void;
  setSystemConfig: (config: SystemConfig | null) => void;
  markNotificationsReadLocally: (notificationIds: string[], userId: string) => void;
  
  // Synchronized initializer for Firestore listeners
  initListeners: (user: User, activeOrgId: string | null) => () => void;

  /**
   * Ref-counted, org-scoped listeners for the two largest collections.
   * Unlike initListeners' other subscriptions (always-on for the session),
   * these only stay live while at least one consumer has called the
   * matching hook (useBeneficiariesData/useAidRequestsData) — see
   * src/modules/store/useBeneficiariesData.ts and useAidRequestsData.ts.
   * Each call returns an unsubscribe/release function.
   */
  startBeneficiariesListener: (activeOrgId: string) => () => void;
  startAidRequestsListener: (activeOrgId: string) => () => void;
}

// Helper to resolve localized collection path
const getCollectionRef = (collName: string, activeOrgId: string) => {
  if (collName === 'users' || collName === 'organizations' || collName === 'systemConfig') {
    return firestoreCollection(db, collName);
  }
  return firestoreCollection(db, 'organizations', activeOrgId, collName);
};

const NOTIFICATION_RETENTION_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * Ref-counted attach/detach for a single scoped listener. Multiple
 * simultaneous consumers (e.g. AppDashboard + ReportsPage both mounted)
 * share one live Firestore listener; it tears down when the last consumer
 * releases it, and re-attaches automatically if activeOrgId changes.
 */
type ScopedListenerHandle = {
  refCount: number;
  activeOrgId: string | null;
  unsubscribe: (() => void) | null;
};

function startScopedListener(
  handle: ScopedListenerHandle,
  activeOrgId: string,
  attach: () => () => void
): () => void {
  if (handle.refCount === 0 || handle.activeOrgId !== activeOrgId) {
    handle.unsubscribe?.();
    handle.unsubscribe = attach();
    handle.activeOrgId = activeOrgId;
    // Do not reset refCount here. On an organisation change the consumers
    // already holding a reference are still mounted and now share the new
    // listener; zeroing the count made the first of them to release tear it
    // down underneath the others, and the re-attach that followed registered
    // the same query twice — Firestore rejects that with
    // "Target ID already exists".
  }
  handle.refCount += 1;

  let released = false;
  return () => {
    if (released) return;
    released = true;
    handle.refCount = Math.max(0, handle.refCount - 1);
    if (handle.refCount === 0) {
      handle.unsubscribe?.();
      handle.unsubscribe = null;
      handle.activeOrgId = null;
    }
  };
}

const beneficiariesListenerHandle: ScopedListenerHandle = { refCount: 0, activeOrgId: null, unsubscribe: null };
const aidRequestsListenerHandle: ScopedListenerHandle = { refCount: 0, activeOrgId: null, unsubscribe: null };

const normalizeNotificationDoc = (docSnap: { id: string; data: () => Record<string, unknown> }): Notification => {
  const data = docSnap.data();
  const rawCreatedAt = data.createdAt as { toDate?: () => Date } | string | undefined;
  const createdAt =
    typeof rawCreatedAt === 'string'
      ? rawCreatedAt
      : rawCreatedAt?.toDate?.()?.toISOString?.() || new Date().toISOString();

  return {
    id: docSnap.id,
    ...(data as Omit<Notification, 'id' | 'readBy' | 'createdAt'>),
    readBy: Array.isArray(data.readBy) ? (data.readBy as string[]) : [],
    createdAt,
  };
};

const mergeReadState = (
  incoming: Notification,
  local: Notification | undefined
): Notification => {
  if (!local) return incoming;

  const incomingReadBy = incoming.readBy ?? [];
  const localReadBy = local.readBy ?? [];
  const mergedReadBy =
    localReadBy.length > 0
      ? [...new Set([...incomingReadBy, ...localReadBy])]
      : incomingReadBy;

  const mergedIsRead = incoming.isRead === true || local.isRead === true;

  if (
    mergedReadBy.length === incomingReadBy.length &&
    mergedIsRead === incoming.isRead
  ) {
    return incoming;
  }

  return {
    ...incoming,
    readBy: mergedReadBy,
    ...(mergedIsRead ? { isRead: true } : {}),
  };
};

const mergeNotificationSnapshots = (
  snapshotGroups: Notification[][],
  activeOrgId: string,
  currentNotifications: Notification[],
  setNotifications: (items: Notification[]) => void
) => {
  const localById = new Map(currentNotifications.map((item) => [item.id, item]));
  const cutoff = Date.now() - NOTIFICATION_RETENTION_MS;
  const deduped = Array.from(
    new Map(snapshotGroups.flat().map((item) => [item.id, item])).values()
  )
    .filter((item) => {
      const createdMs = new Date(item.createdAt).getTime();
      return Number.isFinite(createdMs) ? createdMs >= cutoff : true;
    })
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  const merged = deduped.map((item) => mergeReadState(item, localById.get(item.id)));

  assertOrganizationIsolation(merged, activeOrgId, 'notifications');
  setNotifications(merged);
};

export const useEnterpriseStore = create<EnterpriseState>((set, get) => ({
  user: null,
  beneficiaries: [],
  aidRequests: [],
  users: [],
  notifications: [],
  internalMessages: [],
  documents: [],
  budgetEntries: [],
  budgetEstimates: [],
  staffMembers: [],
  staffPayments: [],
  adhaBeneficiaries: [],
  adhaBudgetEntries: [],
  ramadanBeneficiaries: [],
  ramadanBudgetEntries: [],
  winterBeneficiaries: [],
  winterBudgetEntries: [],
  educationBeneficiaries: [],
  educationBudgetEntries: [],
  logs: [],
  systemConfig: null,
  isPendingApproval: false,

  // Extra Realtime Sync Defaults
  meetings: [],
  eligibilityCriteria: [],
  contactInfo: null,
  boardMembers: [],
  boardDecisions: [],

  setUser: (user) => set({ user }),
  setIsPendingApproval: (isPendingApproval) => set({ isPendingApproval }),
  setSystemConfig: (systemConfig) => set({ systemConfig }),
  markNotificationsReadLocally: (notificationIds, userId) => {
    if (notificationIds.length === 0) return;
    const unreadIds = new Set(notificationIds);
    set((state) => ({
      notifications: state.notifications.map((notification) => {
        if (!unreadIds.has(notification.id) || (notification.readBy ?? []).includes(userId)) {
          return notification;
        }
        const isDirectRecipient =
          notification.recipientId === userId || notification.targetUserId === userId;
        return {
          ...notification,
          readBy: [...(notification.readBy ?? []), userId],
          ...(isDirectRecipient ? { isRead: true } : {}),
        };
      }),
    }));
  },

  initListeners: (user, activeOrgId) => {
    if (!activeOrgId) {
      return () => {};
    }

    // beneficiaries/aidRequests are NOT reset here — they're owned by their
    // own ref-counted listeners (startBeneficiariesListener/startAidRequestsListener),
    // which reset+reattach only when activeOrgId actually changes for them.
    // Resetting unconditionally here would blank an already-live listener's
    // data on every initListeners re-run (e.g. a role/status change with the
    // same activeOrgId), with nothing to immediately repopulate it.
    set({
      notifications: [],
      internalMessages: [],
      documents: [],
      budgetEntries: [],
      budgetEstimates: [],
      staffMembers: [],
      staffPayments: [],
      adhaBeneficiaries: [],
      adhaBudgetEntries: [],
      ramadanBeneficiaries: [],
      ramadanBudgetEntries: [],
      winterBeneficiaries: [],
      winterBudgetEntries: [],
      educationBeneficiaries: [],
      educationBudgetEntries: [],
      logs: [],
      meetings: [],
      eligibilityCriteria: [],
      contactInfo: null,
      boardMembers: [],
      boardDecisions: []
    });

    // 1. System Config Snapshot
    const unsubConfig = onSnapshot(firestoreDoc(db, 'systemConfig', 'main'), (docSnap) => {
      if (docSnap.exists()) {
        set({ systemConfig: docSnap.data() as SystemConfig });
      } else {
        set({
          systemConfig: {
            isLocked: false,
            lockedMessage: 'النظام متوقف حالياً لإجراء بعض التعديلات. سنعود قريباً.',
            updatedBy: 'System',
            updatedAt: new Date().toISOString()
          }
        });
      }
    }, (error) => {
      if (!import.meta.env.PROD) {
        console.error("Error fetching system config:", error);
      }
    });

    // Note: beneficiaries and aidRequests are intentionally NOT subscribed
    // here — they're the two largest collections in the app. They're only
    // live while a consumer that genuinely needs the full dataset (a
    // dashboard/report screen) is mounted, via startBeneficiariesListener /
    // startAidRequestsListener below. List-browsing screens (BeneficiariesList,
    // RequestsList) fetch their own paginated pages instead of reading these.

    // 4. Users Snapshot
    const usersQuery = query(
      getCollectionRef('users', activeOrgId), 
      where('organizationId', '==', activeOrgId)
    );
    const unsubUsers = onSnapshot(usersQuery, (snapshot) => {
      const items = snapshot.docs.map(doc => ({ ...doc.data() } as User));
      assertOrganizationIsolation(items, activeOrgId, 'users');
      set({ users: items });
    }, (err) => handleFirestoreError(err, OperationType.LIST, 'users'));

    // 5. Notifications Snapshot — scoped queries aligned with Firestore read rules.
    let userNotifications: Notification[] = [];
    let roleNotifications: Notification[] = [];
    let targetUserNotifications: Notification[] = [];
    let targetRoleNotifications: Notification[] = [];
    const syncNotifications = () => {
      mergeNotificationSnapshots(
        [userNotifications, roleNotifications, targetUserNotifications, targetRoleNotifications],
        activeOrgId,
        get().notifications,
        (items) => {
          set({ notifications: items });
        }
      );
    };

    const unsubUserNotifications = onSnapshot(
      query(getCollectionRef('notifications', activeOrgId), where('recipientId', '==', user.uid)),
      (snapshot) => {
        userNotifications = snapshot.docs.map(normalizeNotificationDoc);
        syncNotifications();
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'notifications')
    );

    const unsubRoleNotifications = onSnapshot(
      query(getCollectionRef('notifications', activeOrgId), where('recipientRole', '==', user.role)),
      (snapshot) => {
        roleNotifications = snapshot.docs.map(normalizeNotificationDoc);
        syncNotifications();
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'notifications')
    );

    const unsubTargetUserNotifications = onSnapshot(
      query(getCollectionRef('notifications', activeOrgId), where('targetUserId', '==', user.uid)),
      (snapshot) => {
        targetUserNotifications = snapshot.docs.map(normalizeNotificationDoc);
        syncNotifications();
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'notifications')
    );

    const unsubTargetRoleNotifications = onSnapshot(
      query(getCollectionRef('notifications', activeOrgId), where('targetRole', '==', user.role)),
      (snapshot) => {
        targetRoleNotifications = snapshot.docs.map(normalizeNotificationDoc);
        syncNotifications();
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'notifications')
    );

    // 6. Messages Snapshot
    const unsubInternalMessages = onSnapshot(
      query(
        getCollectionRef('internalMessages', activeOrgId), 
        or(where('senderId', '==', user.uid), where('recipientId', '==', user.uid)),
        orderBy('timestamp', 'desc')
      ),
      (snapshot) => {
        const items = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as InternalMessage));
        assertOrganizationIsolation(items, activeOrgId, 'internalMessages');
        set({ internalMessages: items });
      },
      (err) => {
        console.warn('Internal messages listener permission denied');
      }
    );

    // 7. Documents Snapshot
    const unsubDocuments = onSnapshot(getCollectionRef('documents', activeOrgId), (snapshot) => {
      const items = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as DocAsset));
      assertOrganizationIsolation(items, activeOrgId, 'documents');
      set({ documents: items });
    }, (err) => {
      console.warn('Documents listener permission denied');
    });

    // 8. General Budgets Snapshot
    const unsubBudgets = onSnapshot(getCollectionRef('budgets', activeOrgId), (snapshot) => {
      const items = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as BudgetEntry));
      assertOrganizationIsolation(items, activeOrgId, 'budgets');
      set({ budgetEntries: items });
    }, (err) => {
      console.warn('Budgets listener permission denied');
    });

    const unsubBudgetEstimates = onSnapshot(getCollectionRef('budgetEstimates', activeOrgId), (snapshot) => {
      const items = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as BudgetEstimate));
      assertOrganizationIsolation(items, activeOrgId, 'budgetEstimates');
      set({ budgetEstimates: items });
    }, (err) => {
      console.warn('Budget estimates listener permission denied');
    });

    // 9. Staff Members Snapshot (Only for high roles)
    let unsubStaff = () => {};
    let unsubStaffPayments = () => {};
    if (user.role === UserRole.Admin || user.role === UserRole.ExecutiveDirector) {
      unsubStaff = onSnapshot(getCollectionRef('staffMembers', activeOrgId), (snapshot) => {
        const items = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as StaffMember));
        assertOrganizationIsolation(items, activeOrgId, 'staffMembers');
        set({ staffMembers: items });
      }, (err) => {
        console.warn('Staff members listener access denied');
      });

      unsubStaffPayments = onSnapshot(getCollectionRef('staffPayments', activeOrgId), (snapshot) => {
        const items = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as StaffPayment));
        assertOrganizationIsolation(items, activeOrgId, 'staffPayments');
        set({ staffPayments: items });
      }, (err) => {
        console.warn('Staff payments listener access denied');
      });
    }

    // 10. Seasonal: Eid Adha Snapshot
    const unsubAdha = onSnapshot(getCollectionRef('adhaBeneficiaries', activeOrgId), (snapshot) => {
      const items = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as AdhaBeneficiary));
      assertOrganizationIsolation(items, activeOrgId, 'adhaBeneficiaries');
      set({ adhaBeneficiaries: items });
    }, (err) => handleFirestoreError(err, OperationType.LIST, 'adhaBeneficiaries'));

    const unsubAdhaBudget = onSnapshot(getCollectionRef('adhaBudget', activeOrgId), (snapshot) => {
      const items = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as AdhaBudgetEntry));
      assertOrganizationIsolation(items, activeOrgId, 'adhaBudget');
      set({ adhaBudgetEntries: items });
    }, (err) => console.warn('Adha budget permission denied'));

    // 11. Seasonal: Ramadan Snapshot
    const unsubRamadan = onSnapshot(getCollectionRef('ramadanBeneficiaries', activeOrgId), (snapshot) => {
      const items = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as RamadanBeneficiary));
      assertOrganizationIsolation(items, activeOrgId, 'ramadanBeneficiaries');
      set({ ramadanBeneficiaries: items });
    }, (err) => handleFirestoreError(err, OperationType.LIST, 'ramadanBeneficiaries'));

    const unsubRamadanBudget = onSnapshot(getCollectionRef('ramadanBudget', activeOrgId), (snapshot) => {
      const items = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as RamadanBudgetEntry));
      assertOrganizationIsolation(items, activeOrgId, 'ramadanBudget');
      set({ ramadanBudgetEntries: items });
    }, (err) => console.warn('Ramadan budget permission denied'));

    // 12. Seasonal: Winter Snapshot
    const unsubWinter = onSnapshot(getCollectionRef('winterBeneficiaries', activeOrgId), (snapshot) => {
      const items = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as WinterBeneficiary));
      assertOrganizationIsolation(items, activeOrgId, 'winterBeneficiaries');
      set({ winterBeneficiaries: items });
    }, (err) => handleFirestoreError(err, OperationType.LIST, 'winterBeneficiaries'));

    const unsubWinterBudget = onSnapshot(getCollectionRef('winterBudget', activeOrgId), (snapshot) => {
      const items = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as WinterBudgetEntry));
      assertOrganizationIsolation(items, activeOrgId, 'winterBudget');
      set({ winterBudgetEntries: items });
    }, (err) => console.warn('Winter budget permission denied'));

    // 13. Seasonal: Education Snapshot
    const unsubEducation = onSnapshot(getCollectionRef('educationBeneficiaries', activeOrgId), (snapshot) => {
      const items = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as EducationBeneficiary));
      assertOrganizationIsolation(items, activeOrgId, 'educationBeneficiaries');
      set({ educationBeneficiaries: items });
    }, (err) => handleFirestoreError(err, OperationType.LIST, 'educationBeneficiaries'));

    const unsubEducationBudget = onSnapshot(getCollectionRef('educationBudget', activeOrgId), (snapshot) => {
      const items = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as EducationBudgetEntry));
      assertOrganizationIsolation(items, activeOrgId, 'educationBudget');
      set({ educationBudgetEntries: items });
    }, (err) => console.warn('Education budget permission denied'));

    // 14. Activity Logs Snapshot
    let unsubLogs = () => {};
    if (user.role === UserRole.Admin || user.role === UserRole.ExecutiveDirector || user.role === UserRole.AdministrativeDirector || user.role === UserRole.FinancialDirector) {
      unsubLogs = onSnapshot(
        query(getCollectionRef('activityLogs', activeOrgId), orderBy('timestamp', 'desc'), limit(250)), 
        (snapshot) => {
          const items = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
          assertOrganizationIsolation(items, activeOrgId, 'activityLogs');
          set({ logs: items });
        }, 
        (err) => handleFirestoreError(err, OperationType.LIST, 'activityLogs')
      );
    }

    // 15. Extra: Meetings Snapshot
    const unsubMeetings = onSnapshot(getCollectionRef('meetings', activeOrgId), (snapshot) => {
      const items = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Meeting));
      assertOrganizationIsolation(items, activeOrgId, 'meetings');
      set({ meetings: items });
    }, (err) => console.warn('Meetings subscription denied'));

    // 17. Extra: Eligibility Criteria Snapshot
    const unsubCriteria = onSnapshot(getCollectionRef('eligibilityCriteria', activeOrgId), (snapshot) => {
      const items = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as EligibilityCriterion));
      assertOrganizationIsolation(items, activeOrgId, 'eligibilityCriteria');
      set({ eligibilityCriteria: items });
    }, (err) => console.warn('Criteria subscription denied'));

    // 18. Extra: Contact Info Snapshot
    const unsubContactInfo = onSnapshot(firestoreDoc(db, 'organizations', activeOrgId, 'settings', 'contactInfo'), (docSnap) => {
      if (docSnap.exists()) {
        const item = docSnap.data() as ContactInfo;
        assertOrganizationIsolation(item, activeOrgId, 'contactInfo');
        set({ contactInfo: item });
      }
    }, (err) => console.warn('Contact info subscription denied'));

    // 19. Extra: Board Members Snapshot
    const unsubBoardMembers = onSnapshot(getCollectionRef('boardMembers', activeOrgId), (snapshot) => {
      const items = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as BoardMember));
      assertOrganizationIsolation(items, activeOrgId, 'boardMembers');
      set({ boardMembers: items });
    }, (err) => console.warn('Board members subscription denied'));

    // 20. Extra: Board Decisions Snapshot
    const unsubBoardDecisions = onSnapshot(getCollectionRef('boardDecisions', activeOrgId), (snapshot) => {
      const items = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as BoardDecision));
      assertOrganizationIsolation(items, activeOrgId, 'boardDecisions');
      set({ boardDecisions: items });
    }, (err) => console.warn('Board decisions subscription denied'));

    // Return compound cleanup function
    return () => {
      unsubConfig();
      unsubUsers();
      unsubUserNotifications();
      unsubRoleNotifications();
      unsubTargetUserNotifications();
      unsubTargetRoleNotifications();
      unsubInternalMessages();
      unsubDocuments();
      unsubBudgets();
      unsubBudgetEstimates();
      unsubStaff();
      unsubStaffPayments();
      unsubAdha();
      unsubAdhaBudget();
      unsubRamadan();
      unsubRamadanBudget();
      unsubWinter();
      unsubWinterBudget();
      unsubEducation();
      unsubEducationBudget();
      unsubLogs();
      unsubMeetings();
      unsubCriteria();
      unsubContactInfo();
      unsubBoardMembers();
      unsubBoardDecisions();
    };
  },

  startBeneficiariesListener: (activeOrgId) => {
    return startScopedListener(beneficiariesListenerHandle, activeOrgId, () => {
      set({ beneficiaries: [] });

      offlineStorage.getBeneficiaries().then((cached) => {
        const scopedCached = (cached || []).filter(item => (item as any).organizationId === activeOrgId);
        if (scopedCached.length > 0) {
          const sorted = [...scopedCached].sort((a, b) => a.fullName.localeCompare(b.fullName, 'ar'));
          set({ beneficiaries: sorted });
        }
      });

      return onSnapshot(getCollectionRef('beneficiaries', activeOrgId), (snapshot) => {
        const sortedBeneficiaries = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Beneficiary))
          .sort((a, b) => a.fullName.localeCompare(b.fullName, 'ar'));
        assertOrganizationIsolation(sortedBeneficiaries, activeOrgId, 'beneficiaries');
        set({ beneficiaries: sortedBeneficiaries });
        offlineStorage.saveBeneficiariesBatch(sortedBeneficiaries);
      }, (err) => handleFirestoreError(err, OperationType.LIST, 'beneficiaries'));
    });
  },

  startAidRequestsListener: (activeOrgId) => {
    return startScopedListener(aidRequestsListenerHandle, activeOrgId, () => {
      set({ aidRequests: [] });

      offlineStorage.getRequests().then((cached) => {
        const scopedCached = (cached || []).filter(item => (item as any).organizationId === activeOrgId);
        if (scopedCached.length > 0) {
          set({ aidRequests: scopedCached });
        }
      });

      return onSnapshot(getCollectionRef('aidRequests', activeOrgId), (snapshot) => {
        const items = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as AidRequest));
        assertOrganizationIsolation(items, activeOrgId, 'aidRequests');
        set({ aidRequests: items });
        offlineStorage.saveRequestsBatch(items);
      }, (err) => handleFirestoreError(err, OperationType.LIST, 'aidRequests'));
    });
  }
}));
