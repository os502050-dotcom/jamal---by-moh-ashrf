import React, { createContext, useContext, useState, useEffect, useMemo } from 'react';
import { db } from '../../firebase';
import { doc, collection, onSnapshot } from 'firebase/firestore';
import { Organization, User } from '../../types';
import { subscribeWithRecovery } from '../../lib/firestore/resilientSnapshot';
import { syncManager } from '../../lib/performance/RealtimeSyncManager';
import { smartCache } from '../../lib/cache/SmartCacheLayer';
import { getBrandedOrganizationName } from '../../config/branding';
import { isSystemAdminRole } from '../../constants/roles';
import { normalizeOrganizationId } from '../../modules/admin/config/programsConfig';
import { syncActiveOrgId } from '../../lib/tenant/orgContext';
import {
  resolveAccessibleOrganizations,
  resolvePrimaryOrganizationId
} from '../../lib/tenant/resolveUserOrganization';

interface OrganizationContextType {
  activeOrgId: string | null;
  currentOrganization: Organization | null;
  organizationsList: Organization[];
  /** True only while org id cannot yet be resolved from the user (not metadata fetch). */
  loadingOrg: boolean;
  /** True when a provisional or confirmed active org id is available — safe to render dashboard shell. */
  orgReady: boolean;
  /** True while Firestore organization metadata is still loading after org id is known. */
  orgMetadataLoading: boolean;
  switchOrganization: (orgId: string) => Promise<void>;
  isSuperAdmin: boolean;
}

const OrganizationContext = createContext<OrganizationContextType | undefined>(undefined);

const getOrganizationDisplayName = (orgId: string) => {
  return getBrandedOrganizationName(orgId);
};

const buildFallbackOrganization = (orgId: string): Organization => ({
  organizationId: orgId,
  organizationName: getOrganizationDisplayName(orgId),
  organizationType: 'برنامج خيري',
  status: 'active',
  createdAt: new Date().toISOString(),
  subscriptionPlan: 'Enterprise',
  branding: {
    primaryColor: 'emerald',
    organizationNameAr: getOrganizationDisplayName(orgId)
  },
  allowedModules: ['beneficiaries', 'aidRequests', 'budgets', 'staff', 'seasonal']
} as Organization);

function resolveActiveOrgFromUser(user: User | null, isSuperAdmin: boolean): string | null {
  if (!user) return null;

  const storedRaw = localStorage.getItem('active_org_id')?.trim();
  const storedOrgId = storedRaw ? normalizeOrganizationId(storedRaw) : null;
  if (storedRaw && storedOrgId && storedOrgId !== storedRaw) {
    localStorage.setItem('active_org_id', storedOrgId);
  }

  const userRecord = user as unknown as Record<string, unknown>;
  const userOrgId =
    normalizeOrganizationId(user.organizationId) ||
    resolvePrimaryOrganizationId(userRecord, {
      isSuperAdmin,
      isAdminRole: isSystemAdminRole(user.role)
    });
  const accessible = resolveAccessibleOrganizations(userRecord, userOrgId, { isSuperAdmin });

  const canUseStoredOrg =
    !!storedOrgId &&
    (isSuperAdmin || accessible.includes(storedOrgId) || userOrgId === storedOrgId);

  return canUseStoredOrg ? storedOrgId : userOrgId || accessible[0] || null;
}

export const OrganizationProvider: React.FC<{ children: React.ReactNode, user: User | null }> = ({ children, user }) => {
  const isSuperAdmin =
    user?.isSuperAdmin === true ||
    isSystemAdminRole(user?.role);

  // Bumped by switchOrganization. resolveActiveOrgFromUser reads the stored
  // org id, but memoising it on [user, isSuperAdmin] alone meant a switch
  // wrote localStorage and updated state while this stale value kept winning
  // downstream — and the effect below then reverted the state to it. The
  // token gives the switch something to invalidate.
  const [orgSwitchToken, setOrgSwitchToken] = useState(0);

  const resolvedActiveOrgId = useMemo(
    () => resolveActiveOrgFromUser(user, isSuperAdmin),
    [user, isSuperAdmin, orgSwitchToken]
  );

  const [activeOrgId, setActiveOrgId] = useState<string | null>(resolvedActiveOrgId);
  const [currentOrganization, setCurrentOrganization] = useState<Organization | null>(
    resolvedActiveOrgId ? buildFallbackOrganization(resolvedActiveOrgId) : null
  );
  const [organizationsList, setOrganizationsList] = useState<Organization[]>([]);
  const [orgMetadataLoading, setOrgMetadataLoading] = useState(false);

  const orgReady = Boolean(resolvedActiveOrgId ?? activeOrgId);
  const loadingOrg = Boolean(user && !orgReady);

  if (resolvedActiveOrgId) {
    syncActiveOrgId(resolvedActiveOrgId);
  }

  useEffect(() => {
    if (user) {
      const targetOrg = resolvedActiveOrgId;

      if (!targetOrg) {
        setActiveOrgId(null);
        setCurrentOrganization(null);
        return;
      }

      setActiveOrgId((prev) => {
        if (prev && prev !== targetOrg) {
          syncManager.forceTenantUnsubscribeAll();
          smartCache.clearAllCache();
        }
        return targetOrg;
      });
      localStorage.setItem('active_org_id', targetOrg);
      setCurrentOrganization(buildFallbackOrganization(targetOrg));
    } else {
      syncManager.forceTenantUnsubscribeAll();
      smartCache.clearAllCache();
      localStorage.removeItem('active_org_id');
      setActiveOrgId(null);
      setCurrentOrganization(null);
      setOrgMetadataLoading(false);
    }
  }, [user, resolvedActiveOrgId]);

  useEffect(() => {
    if (!activeOrgId) {
      setOrgMetadataLoading(false);
      return;
    }

    setOrgMetadataLoading(true);
    const fallbackOrg = buildFallbackOrganization(activeOrgId);
    setCurrentOrganization(fallbackOrg);

    const orgDocRef = doc(db, 'organizations', activeOrgId);
    const unsubscribe = onSnapshot(orgDocRef, (snap) => {
      if (snap.exists()) {
        setCurrentOrganization({ organizationId: snap.id, ...snap.data() } as Organization);
      }
      setOrgMetadataLoading(false);
    }, (error) => {
      if (!import.meta.env.PROD) {
        console.error('Error loading organization details:', error);
      }
      setOrgMetadataLoading(false);
    });

    return () => unsubscribe();
  }, [activeOrgId]);

  useEffect(() => {
    if (!isSuperAdmin) {
      setOrganizationsList([]);
      return;
    }

    const orgsRef = collection(db, 'organizations');
    // Recovering subscription: this list stopped updating for the rest of the
    // session as soon as the watch stream hit one error, so a program created
    // elsewhere never appeared until a manual reload.
    const unsubscribe = subscribeWithRecovery(orgsRef, (snap: any) => {
      const orgs = snap.docs
        .map((d: any) => ({ organizationId: d.id, ...d.data() } as Organization))
        .filter((org: Organization) => org.status !== 'migrated');
      setOrganizationsList(orgs);
    }, { label: 'organizations' });

    return () => unsubscribe();
  }, [isSuperAdmin]);

  const switchOrganization = async (orgId: string) => {
    const canonicalOrgId = normalizeOrganizationId(orgId) || orgId;
    const accessible = (user?.accessibleOrganizations || [])
      .map(id => normalizeOrganizationId(id) || id)
      .filter(Boolean) as string[];

    if (isSuperAdmin || accessible.includes(canonicalOrgId)) {
      syncManager.forceTenantUnsubscribeAll();
      smartCache.clearAllCache();
      localStorage.setItem('active_org_id', canonicalOrgId);
      setActiveOrgId(canonicalOrgId);
      setCurrentOrganization(buildFallbackOrganization(canonicalOrgId));
      // Force resolvedActiveOrgId to re-read the value just stored, otherwise
      // the memoised previous org overrides everything set above.
      setOrgSwitchToken((token) => token + 1);
    } else {
      throw new Error('ليس لديك الصلاحية للانتقال لهذا البرنامج');
    }
  };

  return (
    <OrganizationContext.Provider value={{
      activeOrgId: resolvedActiveOrgId ?? activeOrgId,
      currentOrganization,
      organizationsList,
      loadingOrg,
      orgReady,
      orgMetadataLoading,
      switchOrganization,
      isSuperAdmin
    }}>
      {children}
    </OrganizationContext.Provider>
  );
};

export const useOrganization = () => {
  const context = useContext(OrganizationContext);
  if (context === undefined) {
    throw new Error('useOrganization can only be used within an OrganizationProvider');
  }
  return context;
};
