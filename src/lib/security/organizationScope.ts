/** Resolves organizationId for tenant-scoped writes. */
export const requireOrganizationId = (...candidates: Array<string | null | undefined>) => {
  const organizationId = candidates.find(value => typeof value === 'string' && value.trim().length > 0)?.trim();
  if (!organizationId) {
    throw new Error('organizationId is required for this write operation.');
  }
  return organizationId;
};
