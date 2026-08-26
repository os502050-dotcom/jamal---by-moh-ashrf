import {
  FOUNDATION_LEGAL_NAME_AR,
  PRIMARY_PROGRAM,
  getProgramDisplayName,
  resolveProgramByOrganizationId
} from '../modules/admin/config/programsConfig';

export const BRANDING = {
  organizationNameAr: 'مؤسسة جمال الخير',
  organizationFullNameAr: FOUNDATION_LEGAL_NAME_AR,
  organizationNameEn: 'Jamal Al-Khair Foundation',
  organizationFullNameEn:
    'Jamal Al-Khair Foundation for Sustainable Development and Social Takaful',
  appShortName: 'Jamal Al-Khair Foundation',
  taglineAr: 'عطاءٌ يمتد... وأثرٌ يستدام',
  subtitleAr: 'للتنمية المستدامة والتكافل الاجتماعي',
  colors: {
    primaryGreen: '#0F6A35',
    secondaryGreen: '#2E8B57',
    gold: '#C9A227',
    lightBackground: '#F8F8F8',
    textDark: '#1A1A1A'
  },
  logos: {
    main: '/branding/logo-main.png',
    white: '/branding/logo-white.png',
    icon: '/branding/logo-icon.png',
    login: '/branding/logo-login.png',
    print: '/branding/logo-print.png',
    favicon: '/branding/favicon.ico'
  },
  legacyOrgId: PRIMARY_PROGRAM.organizationId
};

export const getBrandedOrganizationName = (orgId?: string | null) => {
  const program = resolveProgramByOrganizationId(orgId);
  if (program) return program.shortLabelAr;
  if (!orgId || orgId === BRANDING.legacyOrgId) return BRANDING.organizationNameAr;
  return getProgramDisplayName(orgId);
};

/** Full program / tenant display name from canonical config (not Firestore cache). */
export const getCanonicalOrganizationDisplayName = (orgId?: string | null) => {
  return getProgramDisplayName(orgId);
};

/** Prefer programsConfig for known programs; normalize legacy Firestore names otherwise. */
export const resolveOrganizationDisplayName = (
  orgId?: string | null,
  firestoreName?: string | null
) => {
  if (resolveProgramByOrganizationId(orgId)) {
    return normalizeBrandText(getCanonicalOrganizationDisplayName(orgId));
  }
  return normalizeBrandText(firestoreName || BRANDING.organizationFullNameAr);
};

const legacyTadamunPattern = /(?<!وزارة\s)(?<!مديرية\s)التضامن/g;

const legacyBrandPattern = new RegExp(
  [
    '\\u0648\\u0645\\u0627\\s+\\u0639\\u0646\\u062F\\s+\\u0627\\u0644\\u0644\\u0647\\s+\\u0628\\u0627\\u0642\\u064D?',
    'Wa Ma ' + 'Ind Allah Baq',
    'Wama ' + 'Ind Allah',
    'WA' + 'MA',
    'W' + 'MIAB'
  ].join('|'),
  'gi'
);

const hiddenOrganizationTermsPattern = new RegExp(
  ['\\u062c\\u0645\\u0639\\u064a\\u0629', '\\u0627\\u0644\\u062e\\u064a\\u0631\\u064a\\u0629?'].join('|'),
  'g'
);

export const normalizeBrandText = (value: string) => {
  return value
    .replace(legacyTadamunPattern, 'التكافل')
    .replace(legacyBrandPattern, BRANDING.organizationNameAr)
    .replace(hiddenOrganizationTermsPattern, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
};
