/**
 * Canonical program registry — stable IDs, Firestore org slugs, official Arabic names.
 * Replaces legacy tenant slugs (e.g. wama_ind_allah, wama-ind-allah-baq-2).
 */

export type ProgramId = 'JAMAL_KHAIR_1' | 'JAMAL_KHAIR_2' | 'JAMAL_KHAIR_3';

export type ProgramTheme = 'warm' | 'emerald' | 'professional';

export interface ProgramDefinition {
  id: ProgramId;
  /** Firestore organizations/{organizationId} document id (SaaS slug) */
  organizationId: string;
  displayNameAr: string;
  shortLabelAr: string;
  programNumber: 1 | 2 | 3;
  isPrimary: boolean;
  defaultTheme: ProgramTheme;
  /** Previous Firestore slugs merged into this program */
  legacyOrganizationIds: string[];
}

export const FOUNDATION_LEGAL_NAME_AR =
  'مؤسسة جمال الخير للتنمية المستدامة والتكافل الاجتماعي';

export const PROGRAMS: Record<ProgramId, ProgramDefinition> = {
  JAMAL_KHAIR_1: {
    id: 'JAMAL_KHAIR_1',
    organizationId: 'jamal-khair-main',
    displayNameAr: 'تطبيق مؤسسة جمال الخير للتنمية المستدامة والتكافل الاجتماعي',
    shortLabelAr: 'برنامج 1 — التنمية والتكافل',
    programNumber: 1,
    isPrimary: true,
    defaultTheme: 'warm',
    legacyOrganizationIds: [
      'wama_ind_allah',
      'wama-ind-allah',
      'wama_ind_allah_1',
      'jamal_alkhair_1'
    ]
  },
  JAMAL_KHAIR_2: {
    id: 'JAMAL_KHAIR_2',
    organizationId: 'jamal-khair-prog2',
    displayNameAr: 'تطبيق مؤسسة جمال الخير 2',
    shortLabelAr: 'برنامج 2',
    programNumber: 2,
    isPrimary: false,
    defaultTheme: 'emerald',
    legacyOrganizationIds: [
      'wama-ind-allah-baq-2',
      'wama_ind_allah_2',
      'jamal_alkhair_2'
    ]
  },
  JAMAL_KHAIR_3: {
    id: 'JAMAL_KHAIR_3',
    organizationId: 'jamal-khair-prog3',
    displayNameAr: 'تطبيق مؤسسة جمال الخير 3',
    shortLabelAr: 'برنامج 3',
    programNumber: 3,
    isPrimary: false,
    defaultTheme: 'professional',
    legacyOrganizationIds: [
      'wama-ind-allah-baq-3',
      'wama_ind_allah_3',
      'jamal_alkhair_3'
    ]
  }
};

export const PROGRAM_LIST: ProgramDefinition[] = Object.values(PROGRAMS);

export const PRIMARY_PROGRAM = PROGRAMS.JAMAL_KHAIR_1;

/** Legacy slug aliases → canonical program id */
const LEGACY_ORG_ALIASES: Record<string, ProgramId> = PROGRAM_LIST.reduce(
  (acc, program) => {
    for (const legacyId of program.legacyOrganizationIds) {
      acc[legacyId] = program.id;
    }
    return acc;
  },
  {} as Record<string, ProgramId>
);

/** Firestore seed / migration metadata for admin scripts */
export const ORGANIZATION_SEED_SPECS = PROGRAM_LIST.map(program => ({
  organizationId: program.organizationId,
  organizationName: program.displayNameAr,
  organizationType: program.isPrimary ? 'برنامج تنموي رئيسي' : `برنامج شريك ${program.programNumber}`,
  branding: {
    primaryColor: program.defaultTheme,
    organizationNameAr: program.displayNameAr,
    descriptionAr: `منصة إدارة المستفيدين والمساعدات — ${program.shortLabelAr}`
  },
  legacyOrganizationIds: program.legacyOrganizationIds
}));

export function resolveProgramByOrganizationId(
  organizationId: string | null | undefined
): ProgramDefinition | null {
  if (!organizationId) return null;
  const trimmed = organizationId.trim();
  const byOrg = PROGRAM_LIST.find(p => p.organizationId === trimmed);
  if (byOrg) return byOrg;
  const alias = LEGACY_ORG_ALIASES[trimmed];
  return alias ? PROGRAMS[alias] : null;
}

/** Map any legacy slug to the canonical Firestore organization id */
export function normalizeOrganizationId(organizationId: string | null | undefined): string | null {
  if (!organizationId) return null;
  const trimmed = organizationId.trim();
  const program = resolveProgramByOrganizationId(trimmed);
  return program?.organizationId ?? trimmed;
}

export function resolveProgramById(programId: ProgramId | string | null | undefined): ProgramDefinition | null {
  if (!programId) return null;
  return PROGRAMS[programId as ProgramId] ?? null;
}

export function getProgramDisplayName(organizationId: string | null | undefined): string {
  const program = resolveProgramByOrganizationId(organizationId);
  if (program) return program.displayNameAr;
  return PRIMARY_PROGRAM.displayNameAr;
}

export function getAllProgramOrganizationIds(): string[] {
  return PROGRAM_LIST.map(p => p.organizationId);
}

export function isLegacyOrganizationId(organizationId: string | null | undefined): boolean {
  if (!organizationId) return false;
  return Boolean(LEGACY_ORG_ALIASES[organizationId.trim()]);
}

export function getLegacyOrganizationIds(): string[] {
  return Object.keys(LEGACY_ORG_ALIASES);
}
