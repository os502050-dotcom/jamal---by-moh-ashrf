/** Canonical TestSprite tenant — must match fixtures, tokens, and OpenAPI examples. */
export const TESTSPRITE_ORG_ID = 'jamal-khair-main';

export const TESTSPRITE_FIXTURES = {
  TESTSPRITE_REQUEST_ID_DRAFT: 'testsprite_req_draft',
  TESTSPRITE_REQUEST_ID_FINANCE_LOW: 'testsprite_req_finance_low',
  TESTSPRITE_REQUEST_ID_FINANCE_HIGH: 'testsprite_req_finance_high',
  TESTSPRITE_REQUEST_ID_APPROVED: 'testsprite_req_approved'
};

export const TESTSPRITE_ROLES = [
  'Admin',
  'ExecutiveDirector',
  'AdministrativeDirector',
  'FinancialDirector',
  'BoardMember',
  'FieldResearcher',
  'DataEntry'
];

/**
 * Dedicated test accounts, one per role env var.
 *
 * Tokens used to be minted by scanning users/ for the first document carrying
 * each role, which handed TESTSPRITE_TOKEN_ADMIN the foundation's real
 * super-admin account and TESTSPRITE_TOKEN_DATA_ENTRY a real staff record. A
 * governance suite must never mint a credential for a live account, so every
 * role now resolves to a fixture identity created solely for testing.
 */
export const TESTSPRITE_FIXTURE_USERS = [
  {
    envKey: 'TESTSPRITE_TOKEN_FINANCIAL_DIRECTOR',
    role: 'FinancialDirector',
    email: 'testsprite.cfo@jamal-alkhair.local',
    name: 'TestSprite CFO',
    isSuperAdmin: false
  },
  {
    envKey: 'TESTSPRITE_TOKEN_EXECUTIVE_DIRECTOR',
    role: 'ExecutiveDirector',
    email: 'testsprite.director@jamal-alkhair.local',
    name: 'TestSprite Executive Director',
    isSuperAdmin: false
  },
  {
    envKey: 'TESTSPRITE_TOKEN_ADMIN_DIRECTOR',
    role: 'AdministrativeDirector',
    email: 'testsprite.admindirector@jamal-alkhair.local',
    name: 'TestSprite Administrative Director',
    isSuperAdmin: false
  },
  {
    envKey: 'TESTSPRITE_TOKEN_BOARD_MEMBER',
    role: 'BoardMember',
    email: 'testsprite.board@jamal-alkhair.local',
    name: 'TestSprite Board Member',
    isSuperAdmin: false
  },
  {
    envKey: 'TESTSPRITE_TOKEN_FIELD_RESEARCHER',
    role: 'FieldResearcher',
    email: 'testsprite.field@jamal-alkhair.local',
    name: 'TestSprite Field Researcher',
    isSuperAdmin: false
  },
  {
    envKey: 'TESTSPRITE_TOKEN_DATA_ENTRY',
    role: 'DataEntry',
    email: 'testsprite.dataentry@jamal-alkhair.local',
    name: 'TestSprite Data Entry',
    isSuperAdmin: false
  },
  {
    envKey: 'TESTSPRITE_TOKEN_ADMIN',
    role: 'Admin',
    email: 'testsprite.admin@jamal-alkhair.local',
    name: 'TestSprite System Admin',
    isSuperAdmin: false
  },
  // Scenario 4 has to hold for a super admin too: that flag used to bypass the
  // separation-of-duties gate entirely, so it gets its own token.
  {
    envKey: 'TESTSPRITE_TOKEN_SUPER_ADMIN',
    role: 'Admin',
    email: 'testsprite.superadmin@jamal-alkhair.local',
    name: 'TestSprite Super Admin',
    isSuperAdmin: true
  }
];

export const ROLE_ENV_MAP = Object.fromEntries(
  TESTSPRITE_FIXTURE_USERS.filter(user => !user.isSuperAdmin).map(user => [user.role, user.envKey])
);
