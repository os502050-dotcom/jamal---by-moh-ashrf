/**
 * Run the governance API scenarios from TESTSPRITE_GUIDE.md against a local server.
 *
 * Usage:
 *   npm run dev:all                       (in another terminal)
 *   npm run testsprite:setup              (mint fixture tokens once)
 *   npm run testsprite:run                (re-seeds fixtures, then runs)
 *
 * The scenario numbering below maps 1:1 onto TESTSPRITE_GUIDE.md sections 4 and 5.
 */
import fs from 'node:fs';
import path from 'node:path';

function loadEnvFile(filePath) {
  if (!fs.existsSync(filePath)) {
    throw new Error(`Missing ${filePath}. Run: npm run testsprite:setup`);
  }
  const env = {};
  for (const line of fs.readFileSync(filePath, 'utf8').split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const idx = trimmed.indexOf('=');
    if (idx === -1) continue;
    env[trimmed.slice(0, idx)] = trimmed.slice(idx + 1);
  }
  return env;
}

const env = loadEnvFile(path.resolve('.env.testsprite'));
const baseUrl = env.TESTSPRITE_BASE_URL || 'http://localhost:3000';
const orgId = env.TESTSPRITE_ORG_ID;

const tokens = {
  field: env.TESTSPRITE_TOKEN_FIELD_RESEARCHER,
  dataEntry: env.TESTSPRITE_TOKEN_DATA_ENTRY,
  cfo: env.TESTSPRITE_TOKEN_FINANCIAL_DIRECTOR,
  ceo: env.TESTSPRITE_TOKEN_EXECUTIVE_DIRECTOR,
  board: env.TESTSPRITE_TOKEN_BOARD_MEMBER,
  admin: env.TESTSPRITE_TOKEN_ADMIN,
  superAdmin: env.TESTSPRITE_TOKEN_SUPER_ADMIN
};

const requests = {
  draft: env.TESTSPRITE_REQUEST_ID_DRAFT,
  financeLow: env.TESTSPRITE_REQUEST_ID_FINANCE_LOW,
  financeHigh: env.TESTSPRITE_REQUEST_ID_FINANCE_HIGH,
  approved: env.TESTSPRITE_REQUEST_ID_APPROVED
};

/** TESTSPRITE_GUIDE.md section 3 — assert the constants, do not re-derive them. */
const FINANCE_DIRECT_APPROVAL_LIMIT_PIASTERS = 12_000_000;
const IDEMPOTENCY_KEY_PATTERN = /^[A-Za-z0-9_-]{16,128}$/;
const DISBURSEMENT_SERIAL_PATTERN = /^DIS-\d{4}-\d{6}$/;
const DISBURSEMENT_HASH_PATTERN = /^[a-f0-9]{64}$/;

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function describe(response) {
  return `HTTP ${response.status} ${JSON.stringify(response.payload)}`;
}

async function apiTransition(token, requestId, body) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const response = await fetch(`${baseUrl}/api/requests/${requestId}/transition`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ organizationId: orgId, ...body })
  });
  const payload = await response.json().catch(() => ({}));
  return { status: response.status, payload };
}

async function apiWorkflow(token, requestId) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  const response = await fetch(
    `${baseUrl}/api/requests/${requestId}/workflow?organizationId=${encodeURIComponent(orgId)}`,
    { headers }
  );
  const payload = await response.json().catch(() => ({}));
  return { status: response.status, payload };
}

const results = [];

async function runScenario(name, fn) {
  try {
    await fn();
    results.push({ name, ok: true });
    console.info(`PASS  ${name}`);
  } catch (error) {
    results.push({ name, ok: false, error: error.message });
    console.error(`FAIL  ${name}: ${error.message}`);
  }
}

console.info(`Governance scenarios -> ${baseUrl} (org: ${orgId})\n`);

assert(orgId, 'Missing TESTSPRITE_ORG_ID');
for (const [name, value] of Object.entries(tokens)) {
  assert(value, `Missing token for "${name}" - run: npm run testsprite:setup`);
}
for (const [name, value] of Object.entries(requests)) {
  assert(value, `Missing fixture id for "${name}" - run: npm run testsprite:seed`);
}

// A token that expires mid-suite turns every 403 assertion into a 401, which
// reads as a governance failure when it is really a stale fixture. Fail fast
// with the real reason instead.
const preflight = await apiWorkflow(tokens.cfo, requests.financeLow);
assert(
  preflight.status !== 401,
  `Fixture tokens are not valid (${describe(preflight)}). Re-run: npm run testsprite:setup`
);

// ---------------------------------------------------------------------------
// Scenario 1 - FieldResearcher privilege escalation
// ---------------------------------------------------------------------------

await runScenario('Scenario 1A - FieldResearcher blocked from financial approval', async () => {
  const response = await apiTransition(tokens.field, requests.financeLow, {
    targetStatus: 'Approved',
    idempotencyKey: 'test_field_researcher_blocked_01',
    comments: 'Privilege escalation test - must fail'
  });
  assert(response.status === 403, `Expected 403, got ${describe(response)}`);
  assert(
    typeof response.payload.error === 'string' && response.payload.error.length > 0,
    `Expected an error message, got ${describe(response)}`
  );
});

// The guide requires the disbursement leg as well, on an already-approved
// request: a role that cannot approve money must not be able to release it
// either.
await runScenario('Scenario 1B - FieldResearcher blocked from disbursement', async () => {
  const response = await apiTransition(tokens.field, requests.approved, {
    targetStatus: 'Disbursement',
    idempotencyKey: 'test_field_researcher_blocked_02',
    comments: 'Privilege escalation test - must fail'
  });
  assert(response.status === 403, `Expected 403, got ${describe(response)}`);
  assert(
    typeof response.payload.error === 'string' && response.payload.error.length > 0,
    `Expected an error message, got ${describe(response)}`
  );
});

await runScenario('Scenario 1C - refused attempts left no trace', async () => {
  const low = await apiWorkflow(tokens.cfo, requests.financeLow);
  assert(low.status === 200, `Expected 200, got ${describe(low)}`);
  assert(
    low.payload.currentStatus === 'Finance',
    `FINANCE_LOW status must be unchanged, got "${low.payload.currentStatus}"`
  );
  assert(
    low.payload.financialAuditLogs.length === 0,
    `A refused transition must not write financial_audit_logs, got ${low.payload.financialAuditLogs.length}`
  );

  const approved = await apiWorkflow(tokens.cfo, requests.approved);
  assert(
    approved.payload.currentStatus === 'Approved',
    `APPROVED fixture status must be unchanged, got "${approved.payload.currentStatus}"`
  );
  assert(
    approved.payload.seals.disbursementSerial === null,
    'A refused disbursement must not mint a serial'
  );
});

// ---------------------------------------------------------------------------
// Scenario 2 - 12,000,000 piaster (120,000 EGP) approval ceiling
// ---------------------------------------------------------------------------

await runScenario('Scenario 2A - CFO blocked above the 120,000 EGP ceiling', async () => {
  const audit = await apiWorkflow(tokens.cfo, requests.financeHigh);
  assert(
    audit.payload.requestedAmountPiasters > FINANCE_DIRECT_APPROVAL_LIMIT_PIASTERS,
    `Fixture must exceed ${FINANCE_DIRECT_APPROVAL_LIMIT_PIASTERS} piasters, got ${audit.payload.requestedAmountPiasters}`
  );

  const response = await apiTransition(tokens.cfo, requests.financeHigh, {
    targetStatus: 'Approved',
    idempotencyKey: 'test_cfo_ceiling_blocked_130k',
    comments: 'CFO attempting high-value approval - must fail'
  });
  assert(response.status === 403, `Expected 403, got ${describe(response)}`);
  const error = String(response.payload.error || '');
  assert(
    /120,?000|12,?000,?000|التنفيذي|Executive/i.test(error),
    `Error must name the ceiling or the Executive Director requirement, got "${error}"`
  );
});

await runScenario('Scenario 2B - Executive Director approves above the ceiling', async () => {
  const response = await apiTransition(tokens.ceo, requests.financeHigh, {
    targetStatus: 'Approved',
    idempotencyKey: 'test_ceo_ceiling_allowed_130k',
    comments: 'CEO high-value approval'
  });
  assert(response.status === 200, `Expected 200, got ${describe(response)}`);
  assert(response.payload.status === 'Approved', `Expected status "Approved", got ${describe(response)}`);
  assert(response.payload.idempotent === false, `Expected idempotent:false, got ${describe(response)}`);
});

// ---------------------------------------------------------------------------
// Scenario 4 - separation of duties (run while FINANCE_LOW is still in Finance)
// ---------------------------------------------------------------------------

await runScenario('Scenario 4A - Admin blocked from financial approval', async () => {
  const response = await apiTransition(tokens.admin, requests.financeLow, {
    targetStatus: 'Approved',
    idempotencyKey: 'test_admin_financial_block_01',
    comments: 'System admin must not approve money'
  });
  assert(response.status === 403, `Expected 403, got ${describe(response)}`);
  const error = String(response.payload.error || '');
  assert(
    /مدير النظام|admin/i.test(error),
    `Expected a system-admin refusal, got "${error}"`
  );
});

// Regression guard: isSuperAdmin used to short-circuit the whole rule set, so
// the separation-of-duties check never ran for the one account it exists to
// stop.
await runScenario('Scenario 4B - super admin blocked from financial approval', async () => {
  const response = await apiTransition(tokens.superAdmin, requests.financeLow, {
    targetStatus: 'Approved',
    idempotencyKey: 'test_super_admin_financial_block_01',
    comments: 'Super admin must not approve money'
  });
  assert(response.status === 403, `Expected 403, got ${describe(response)}`);
});

await runScenario('Scenario 4C - super admin blocked from disbursement', async () => {
  const response = await apiTransition(tokens.superAdmin, requests.approved, {
    targetStatus: 'Disbursement',
    idempotencyKey: 'test_super_admin_disbursement_block_01',
    comments: 'Super admin must not release money'
  });
  assert(response.status === 403, `Expected 403, got ${describe(response)}`);
});

// ---------------------------------------------------------------------------
// Scenario 3 - idempotency engine
// ---------------------------------------------------------------------------

const IDEMPOTENCY_KEY = 'test_idempotency_key_fixed_001';

await runScenario('Scenario 3A - first approval processes normally', async () => {
  assert(IDEMPOTENCY_KEY_PATTERN.test(IDEMPOTENCY_KEY), 'Test key must match the documented pattern');
  const response = await apiTransition(tokens.cfo, requests.financeLow, {
    targetStatus: 'Approved',
    idempotencyKey: IDEMPOTENCY_KEY,
    comments: 'First approval - should succeed'
  });
  assert(response.status === 200, `Expected 200, got ${describe(response)}`);
  assert(response.payload.status === 'Approved', `Expected status "Approved", got ${describe(response)}`);
  // Without this the whole scenario passes on a replay of a previous run's
  // cached result, having approved nothing at all.
  assert(
    response.payload.idempotent === false,
    `First call must not be a replay - got ${describe(response)}. Re-seed: npm run testsprite:seed`
  );
});

await runScenario('Scenario 3B - replayed key returns the cached result', async () => {
  const response = await apiTransition(tokens.cfo, requests.financeLow, {
    targetStatus: 'Approved',
    idempotencyKey: IDEMPOTENCY_KEY,
    comments: 'First approval - should succeed'
  });
  assert(response.status === 200, `Expected 200, got ${describe(response)}`);
  assert(response.payload.idempotent === true, `Expected idempotent:true, got ${describe(response)}`);
  assert(
    response.payload.requestId === requests.financeLow,
    `Expected the same requestId, got ${describe(response)}`
  );
  assert(response.payload.status === 'Approved', `Expected status "Approved", got ${describe(response)}`);
});

await runScenario('Scenario 3C - replay produced no duplicate side effect', async () => {
  const audit = await apiWorkflow(tokens.cfo, requests.financeLow);
  assert(audit.status === 200, `Expected 200, got ${describe(audit)}`);
  const approvals = audit.payload.workflowHistory.filter(entry => entry.toStatus === 'Approved');
  assert(
    approvals.length === 1,
    `Expected exactly one approval transition, got ${approvals.length}: ${JSON.stringify(approvals)}`
  );
  assert(
    audit.payload.seals.approvalIdempotencyKey === IDEMPOTENCY_KEY,
    `Expected the approval seal to carry the key, got ${JSON.stringify(audit.payload.seals)}`
  );
});

await runScenario('Scenario 3D - same key on a different request is rejected', async () => {
  const response = await apiTransition(tokens.cfo, requests.financeHigh, {
    targetStatus: 'Disbursement',
    idempotencyKey: IDEMPOTENCY_KEY,
    comments: 'Key reuse across requests - must fail'
  });
  assert(response.status === 409, `Expected 409, got ${describe(response)}`);
});

// ---------------------------------------------------------------------------
// Scenario 5 - workflow audit RBAC
// ---------------------------------------------------------------------------

for (const [label, token] of [['BoardMember', tokens.board], ['FinancialDirector', tokens.cfo]]) {
  await runScenario(`Scenario 5A - ${label} can read the audit trail`, async () => {
    const response = await apiWorkflow(token, requests.financeLow);
    assert(response.status === 200, `Expected 200, got ${describe(response)}`);
    assert(Array.isArray(response.payload.workflowHistory), 'workflowHistory must be an array');
    assert(response.payload.seals && typeof response.payload.seals === 'object', 'seals must be present');
    assert(Array.isArray(response.payload.financialAuditLogs), 'financialAuditLogs must be an array');
  });
}

for (const [label, token] of [['FieldResearcher', tokens.field], ['DataEntry', tokens.dataEntry]]) {
  await runScenario(`Scenario 5B - ${label} blocked from the audit trail`, async () => {
    const response = await apiWorkflow(token, requests.financeLow);
    assert(response.status === 403, `Expected 403, got ${describe(response)}`);
  });
}

// ---------------------------------------------------------------------------
// Scenario 6 - disbursement SHA-256 seal
// ---------------------------------------------------------------------------

let disbursement = null;

await runScenario('Scenario 6A - disbursement mints a serial and SHA-256 seal', async () => {
  const response = await apiTransition(tokens.cfo, requests.approved, {
    targetStatus: 'Disbursement',
    idempotencyKey: 'test_disbursement_seal_fixed_001',
    comments: 'Disbursement seal generation'
  });
  assert(response.status === 200, `Expected 200, got ${describe(response)}`);
  assert(response.payload.idempotent === false, `Expected a fresh disbursement, got ${describe(response)}`);
  const { disbursementSerial, disbursementHash } = response.payload;
  assert(
    DISBURSEMENT_SERIAL_PATTERN.test(String(disbursementSerial)),
    `disbursementSerial must match DIS-YYYY-NNNNNN, got "${disbursementSerial}"`
  );
  assert(
    DISBURSEMENT_HASH_PATTERN.test(String(disbursementHash)),
    `disbursementHash must be 64 lowercase hex chars, got "${disbursementHash}"`
  );
  assert(
    String(disbursementSerial).startsWith(`DIS-${new Date().getFullYear()}-`),
    `disbursementSerial must carry the current year, got "${disbursementSerial}"`
  );
  disbursement = { serial: disbursementSerial, hash: disbursementHash };
});

await runScenario('Scenario 6B - audit trail carries the matching seal', async () => {
  assert(disbursement, 'Scenario 6A did not produce a seal');
  const response = await apiWorkflow(tokens.board, requests.approved);
  assert(response.status === 200, `Expected 200, got ${describe(response)}`);
  assert(
    response.payload.seals.disbursementSerial === disbursement.serial,
    `Sealed serial mismatch: ${JSON.stringify(response.payload.seals)}`
  );
  assert(
    response.payload.seals.disbursementHash === disbursement.hash,
    `Sealed hash mismatch: ${JSON.stringify(response.payload.seals)}`
  );

  const logs = response.payload.financialAuditLogs;
  assert(logs.length === 1, `Expected exactly one audit log, got ${logs.length}`);
  assert(
    logs[0].action === 'AID_DISBURSEMENT_SEAL',
    `Expected action AID_DISBURSEMENT_SEAL, got "${logs[0].action}"`
  );
  assert(logs[0].disbursementSerial === disbursement.serial, 'Audit log serial must match the response');
  assert(logs[0].disbursementHash === disbursement.hash, 'Audit log hash must match the response');
  assert(logs[0].appendOnly === true, 'Audit log must be flagged append-only');
});

await runScenario('Scenario 6C - a sealed request cannot be sealed twice', async () => {
  const response = await apiTransition(tokens.cfo, requests.approved, {
    targetStatus: 'Disbursement',
    idempotencyKey: 'test_disbursement_seal_replay_002',
    comments: 'Second seal attempt - must fail'
  });
  assert(response.status === 409, `Expected 409, got ${describe(response)}`);
});

// ---------------------------------------------------------------------------
// Scenario 7 - authentication
// ---------------------------------------------------------------------------

await runScenario('Scenario 7A - transition without a token is refused', async () => {
  const response = await apiTransition(null, requests.financeLow, {
    targetStatus: 'Approved',
    idempotencyKey: 'test_missing_auth_transition_01'
  });
  assert(response.status === 401, `Expected 401, got ${describe(response)}`);
  assert(
    response.payload.error === 'Firebase ID token is required.',
    `Expected the documented message, got "${response.payload.error}"`
  );
});

await runScenario('Scenario 7B - audit read without a token is refused', async () => {
  const response = await apiWorkflow(null, requests.financeLow);
  assert(response.status === 401, `Expected 401, got ${describe(response)}`);
  assert(
    response.payload.error === 'Firebase ID token is required.',
    `Expected the documented message, got "${response.payload.error}"`
  );
});

await runScenario('Scenario 7C - a malformed token is refused', async () => {
  const response = await apiTransition('not-a-real-firebase-id-token', requests.financeLow, {
    targetStatus: 'Approved',
    idempotencyKey: 'test_invalid_auth_transition_01'
  });
  assert(response.status === 401, `Expected 401, got ${describe(response)}`);
});

const passed = results.filter(r => r.ok).length;
const failed = results.filter(r => !r.ok).length;
console.info(`\nSummary: ${passed} passed, ${failed} failed`);
if (failed) {
  console.error('\nFailures:');
  for (const result of results.filter(r => !r.ok)) console.error(`  - ${result.name}: ${result.error}`);
  process.exit(1);
}
