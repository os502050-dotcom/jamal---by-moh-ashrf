import { useEffect } from 'react';
import { useEnterpriseStore } from './useEnterpriseStore';

/**
 * Call this from any component that needs the FULL, live aidRequests
 * dataset (dashboards, reports, orphan detection) — not from list-browsing
 * screens, which should use a paginated fetch instead. Ref-counted: multiple
 * simultaneously-mounted consumers share one Firestore listener, torn down
 * when the last one unmounts.
 */
export function useAidRequestsData(activeOrgId: string | null | undefined): void {
  const startAidRequestsListener = useEnterpriseStore(state => state.startAidRequestsListener);

  useEffect(() => {
    if (!activeOrgId) return;
    const release = startAidRequestsListener(activeOrgId);
    return release;
  }, [activeOrgId, startAidRequestsListener]);
}
