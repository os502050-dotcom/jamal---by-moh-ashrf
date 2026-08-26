let currentSelectedOrgId: string | null =
  typeof window !== 'undefined' ? localStorage.getItem('active_org_id')?.trim() || null : null;

export function getActiveOrgId(): string | null {
  return currentSelectedOrgId;
}

/** Sync tenant scope when organization context changes during render. */
export function syncActiveOrgId(orgId: string): void {
  if (orgId && orgId !== currentSelectedOrgId) {
    currentSelectedOrgId = orgId;
    localStorage.setItem('active_org_id', orgId);
  }
}

export function clearActiveOrgId(): void {
  currentSelectedOrgId = null;
  localStorage.removeItem('active_org_id');
}
