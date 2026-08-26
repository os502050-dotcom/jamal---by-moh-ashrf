import { AidStatus } from '../../types';
import {
  deleteBudgetEntriesByRequestId,
  syncRequestBudgetEntry
} from '../../lib/finance/budgetEntries';

const requireOrganizationId = (...candidates: Array<string | null | undefined>) => {
  const organizationId = candidates.find(value => typeof value === 'string' && value.trim().length > 0)?.trim();
  if (!organizationId) {
    throw new Error('organizationId is required for this write operation.');
  }
  return organizationId;
};

export const isRequestLinkedBudgetEntry = (entry: unknown) => {
  if (!entry || typeof entry !== 'object') return false;
  const requestId = (entry as { requestId?: unknown }).requestId;
  return typeof requestId === 'string' && requestId.trim().length > 0;
};

export const syncRequestToBudget = async (
  requestId: string,
  requestData: any,
  userData: any,
  benName: string,
  organizationId?: string
) => {
  try {
    const orgId = requireOrganizationId(organizationId, userData?.organizationId);
    await syncRequestBudgetEntry({
      requestId,
      requestData: {
        ...requestData,
        organizationId: orgId,
        status: requestData.status
      },
      beneficiaryName: benName,
      organizationId: orgId
    });
  } catch (err) {
    console.error('Error syncing request to budget: ', err);
  }
};

export const deleteAssociatedBudgetEntry = async (requestId: string, organizationId?: string) => {
  try {
    const orgId = requireOrganizationId(organizationId);
    await deleteBudgetEntriesByRequestId(requestId, orgId);
  } catch (err) {
    console.error('Error deleting associated budget entry:', err);
  }
};

export const shouldSyncRequestBudget = (status: unknown) =>
  status === AidStatus.Paid || status === AidStatus.Disbursement;
