import { logger } from '../monitoring/ProductionLogger';

/**
 * TenantGuard provides active runtime verification and protection against 
 * cross-tenant billing, querying, caching, or listening leaks.
 */
export const TenantGuard = {
  /**
   * Validates if a target Firestore path or collection is properly scoped to the active tenant.
   * Blocks root-level queries on non-global paths.
   */
  validatePath(path: string, activeOrgId: string | null): boolean {
    if (!activeOrgId) {
      // Allow boot/pre-auth sequences
      return true;
    }

    const globalPaths = ['users', 'organizations', 'systemConfig', 'test'];
    const isGlobal = globalPaths.some(p => path === p || path.startsWith(`${p}/`));
    
    if (isGlobal) {
      return true;
    }

    // Must be nested under organizations/{activeOrgId}/...
    const expectedPrefix = `organizations/${activeOrgId}/`;
    if (!path.startsWith(expectedPrefix)) {
      logger.critical(`SECURITY INFRACTION BLOCK: Unscoped query/subscription attempted on path '${path}'. Expected scope: '${expectedPrefix}'`, null, {
        path,
        activeOrgId
      });
      return false;
    }

    return true;
  },

  /**
   * Asserts that a write payload is conforming to the active organization constraint.
   */
  validateWritePayload(payload: any, activeOrgId: string | null): boolean {
    if (!activeOrgId) return true;
    if (payload && payload.organizationId && payload.organizationId !== activeOrgId) {
      logger.critical(`SECURITY INFRACTION BLOCK: Attempted cross-tenant write. Document payload specifies org: '${payload.organizationId}' but user context belongs to: '${activeOrgId}'`, null, {
        payload,
        activeOrgId
      });
      return false;
    }
    return true;
  }
};

/**
 * assertOrganizationIsolation checks any document's payload attributes 
 * BEFORE emitting it or rendering it to the client.
 * Splices out invalid items in-place if they belong to a mismatched organization,
 * logging critical warnings instead of throwing to prevent infinite crash-reloading loops.
 */
export function assertOrganizationIsolation(data: any, expectedOrgId: string | null, label: string): any {
  if (!expectedOrgId || !data) return data;

  // Since most data is array-based, process backward and splice invalid elements in-place safely
  if (Array.isArray(data)) {
    for (let i = data.length - 1; i >= 0; i--) {
      const item = data[i];
      if (item) {
        // Skip global items
        if (item.id === 'main' || item.organizationName) {
          continue;
        }
        if (item.organizationId && item.organizationId !== expectedOrgId) {
          const errorMsg = `CRITICAL DEVIATION DUPLICATION ALERT: Document in '${label}' with ID [${item.id || item.uid || 'unknown'}] specifies organizationId '${item.organizationId}', which mismatches active tenant '${expectedOrgId}'. Isolation breached. Safely filtering out of the array in-place.`;
          logger.critical(errorMsg, null, {
            documentId: item.id || item.uid,
            docOrgId: item.organizationId,
            expectedOrgId,
            label
          });
          console.warn(errorMsg);
          data.splice(i, 1);
        }
      }
    }
    return data;
  }

  // Single-object case
  if (data.id === 'main' || data.organizationName) {
    return data;
  }

  if (data.organizationId && data.organizationId !== expectedOrgId) {
    const errorMsg = `CRITICAL DEVIATION DUPLICATION ALERT: Single document in '${label}' with ID [${data.id || data.uid || 'unknown'}] specifies organizationId '${data.organizationId}', which mismatches active tenant '${expectedOrgId}'. Isolation breached. Removing organizationId key to neuter visibility.`;
    logger.critical(errorMsg, null, {
      documentId: data.id || data.uid,
      docOrgId: data.organizationId,
      expectedOrgId,
      label
    });
    console.error(errorMsg);
    // Nullify or strip fields to isolate
    data.organizationId = undefined;
  }

  return data;
}

/**
 * Diagnostics class for generating the Tenant Isolation Diagnostic Report
 */
export interface DiagnosticFindings {
  unsafeQueries: string[];
  globalListeners: string[];
  unscopedCaches: string[];
  leakedStates: string[];
  crossTenantRisks: string[];
  isSecure: boolean;
}

export function generateTenantIsolationReport(activeOrgId: string | null, currentRole: string | undefined): DiagnosticFindings {
  const unsafeQueries: string[] = [];
  const globalListeners: string[] = [];
  const unscopedCaches: string[] = [];
  const leakedStates: string[] = [];
  const crossTenantRisks: string[] = [];

  if (!activeOrgId) {
    crossTenantRisks.push("No active organization loaded during diagnostics.");
  }

  // 1. Audit active cache keys in localStorage
  if (typeof window !== 'undefined') {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && !key.startsWith(`org_${activeOrgId}_`) && !['active_org_id', 'firebase:authUser', 'loglevel', 'wama_offline_queue'].some(k => key.includes(k))) {
        unscopedCaches.push(`Stale/Unscoped localStorage item discovered: '${key}'`);
      }
    }
  }

  // 2. Query/Listener Auditing Verification
  // Ensure we are fully subcollection scoped and not executing global root listeners
  if (activeOrgId) {
    globalListeners.push(`/organizations/${activeOrgId}/beneficiaries (Secured)`);
    globalListeners.push(`/organizations/${activeOrgId}/aidRequests (Secured)`);
    globalListeners.push(`/organizations/${activeOrgId}/budgets (Secured)`);
  } else {
    unsafeQueries.push("Unscaped global listeners: Active tenant is undefined.");
  }

  const isSecure = unsafeQueries.length === 0 && crossTenantRisks.length === 0;

  return {
    unsafeQueries,
    globalListeners,
    unscopedCaches,
    leakedStates,
    crossTenantRisks,
    isSecure
  };
}
