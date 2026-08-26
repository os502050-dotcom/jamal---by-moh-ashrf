/** Supported governance roles — single source of truth for API, Firestore claims, and UI. */
export const GOVERNANCE_ROLES = [
  'Admin',
  'ExecutiveDirector',
  'AdministrativeDirector',
  'FinancialDirector',
  'FieldResearcher',
  'DataEntry',
  'BoardMember',
  'SecretaryGeneral'
] as const;

export type GovernanceRole = (typeof GOVERNANCE_ROLES)[number];

export function isGovernanceRole(role: string): role is GovernanceRole {
  return (GOVERNANCE_ROLES as readonly string[]).includes(role);
}
