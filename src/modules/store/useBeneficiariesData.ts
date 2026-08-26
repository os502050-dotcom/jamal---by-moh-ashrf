import { useEffect } from 'react';
import { useEnterpriseStore } from './useEnterpriseStore';

/**
 * Call this from any component that needs the FULL, live beneficiaries
 * dataset (dashboards, reports, bulk tools) — not from list-browsing screens,
 * which should use a paginated fetch instead. Ref-counted: multiple
 * simultaneously-mounted consumers share one Firestore listener, torn down
 * when the last one unmounts.
 */
export function useBeneficiariesData(activeOrgId: string | null | undefined): void {
  const startBeneficiariesListener = useEnterpriseStore(state => state.startBeneficiariesListener);

  useEffect(() => {
    if (!activeOrgId) return;
    const release = startBeneficiariesListener(activeOrgId);
    return release;
  }, [activeOrgId, startBeneficiariesListener]);
}
