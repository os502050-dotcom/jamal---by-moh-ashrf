import { BRANDING } from '../../config/branding';

/** Mutable display name for the active tenant (updated when org context changes). */
export let activeOrgNameModule = BRANDING.organizationNameAr;

export function setActiveOrgNameModule(name: string) {
  activeOrgNameModule = name;
}
