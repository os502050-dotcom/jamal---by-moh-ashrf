/**
 * Seed aid request fixtures for TestSprite governance scenarios.
 *
 * Usage:
 *   node scripts/seed-testsprite-fixtures.mjs
 *   node scripts/seed-testsprite-fixtures.mjs --org YOUR_ORG_ID
 */
import 'dotenv/config';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import { announceFirebaseTarget, createAdminApp, resolveFirebaseTarget } from './firebase-target.mjs';
import { TESTSPRITE_FIXTURES, TESTSPRITE_ORG_ID } from './testsprite-config.mjs';

const firebaseTarget = resolveFirebaseTarget({ purpose: 'The TestSprite fixture seeder' });
announceFirebaseTarget(firebaseTarget);
const projectId = firebaseTarget.projectId;
const databaseId = firebaseTarget.databaseId;
const app = createAdminApp(firebaseTarget);
const db = getFirestore(app, databaseId);

const orgArgIndex = process.argv.indexOf('--org');
const organizationId =
  orgArgIndex >= 0 ? process.argv[orgArgIndex + 1] : TESTSPRITE_ORG_ID;

if (!organizationId) {
  console.error('Could not resolve organizationId. Pass --org YOUR_ORG_ID');
  process.exit(1);
}

if (organizationId !== TESTSPRITE_ORG_ID) {
  console.warn(`⚠️ Using custom org "${organizationId}" — TestSprite expects "${TESTSPRITE_ORG_ID}".`);
}

const now = new Date().toISOString();
const base = {
  beneficiaryId: 'testsprite-beneficiary-001',
  aidCategory: 'TestSprite Governance Fixture',
  description: 'Automated TestSprite governance test fixture',
  aidItems: [{ type: 'cash', caseDescription: 'Test fixture', requestedValuePiasters: 0 }],
  committeeDecision: '',
  committeeNotes: '',
  paymentMethod: 'cash',
  decisionDate: '',
  createdBy: 'testsprite-seed',
  createdAt: now,
  organizationId,
  workflowHistory: []
};

const fixtures = [
  {
    id: 'testsprite_req_draft',
    envKey: 'TESTSPRITE_REQUEST_ID_DRAFT',
    data: { ...base, status: 'Draft', requestedAmount: 100000, aidItems: [{ type: 'cash', caseDescription: 'Draft', requestedValuePiasters: 100000 }] }
  },
  {
    id: 'testsprite_req_finance_low',
    envKey: 'TESTSPRITE_REQUEST_ID_FINANCE_LOW',
    data: { ...base, status: 'Finance', requestedAmount: 250000, aidItems: [{ type: 'cash', caseDescription: 'Low finance', requestedValuePiasters: 250000 }] }
  },
  {
    id: 'testsprite_req_finance_high',
    envKey: 'TESTSPRITE_REQUEST_ID_FINANCE_HIGH',
    data: { ...base, status: 'Finance', requestedAmount: 13000000, aidItems: [{ type: 'cash', caseDescription: 'High finance', requestedValuePiasters: 13000000 }] }
  },
  {
    id: 'testsprite_req_approved',
    envKey: 'TESTSPRITE_REQUEST_ID_APPROVED',
    data: { ...base, status: 'Approved', requestedAmount: 250000, aidItems: [{ type: 'cash', caseDescription: 'Approved', requestedValuePiasters: 250000 }] }
  }
];

const orgRef = db.collection('organizations').doc(organizationId);
const orgSnap = await orgRef.get();
if (!orgSnap.exists) {
  console.warn(`Organization ${organizationId} doc missing — creating minimal org shell for tests.`);
  await orgRef.set({ organizationId, organizationName: 'TestSprite Org', status: 'active', createdAt: now }, { merge: true });
}

console.info(`Seeding fixtures under organizations/${organizationId}/aidRequests …\n`);

const fixtureIds = fixtures.map(fixture => fixture.id);

async function deleteQueryBatch(query, label) {
  const snap = await query.get();
  if (snap.empty) return 0;
  let removed = 0;
  for (let index = 0; index < snap.docs.length; index += 400) {
    const batch = db.batch();
    for (const docSnap of snap.docs.slice(index, index + 400)) batch.delete(docSnap.ref);
    await batch.commit();
    removed += Math.min(400, snap.docs.length - index);
  }
  console.info(`✓ cleared ${removed} ${label}`);
  return removed;
}

// A fixture is only reset if the records keyed to it are reset too. Idempotency
// keys under workflow_idempotency outlive a run, so a fixed key from the guide
// replayed the previous run's cached result and the approval under test never
// happened — the assertions still passed. Audit logs are append-only in
// production but must start empty here, or the disbursement scenario cannot
// assert that exactly one seal was written.
for (const requestId of fixtureIds) {
  await deleteQueryBatch(
    orgRef.collection('workflow_idempotency').where('requestId', '==', requestId),
    `idempotency keys for ${requestId}`
  );
  await deleteQueryBatch(
    orgRef.collection('financial_audit_logs').where('requestId', '==', requestId),
    `audit logs for ${requestId}`
  );
}

for (const fixture of fixtures) {
  // Clear every trace of an earlier run, not just the status. Seals are
  // append-only, so a merge that left the previous run's serial in place made
  // the disbursement scenario fail with 409 on every run after the first; a
  // leftover approvalIdempotencyKey likewise made a fixture look approved.
  await orgRef.collection('aidRequests').doc(fixture.id).set(
    {
      ...fixture.data,
      disbursementSerial: FieldValue.delete(),
      disbursementHash: FieldValue.delete(),
      disbursementSealedAt: FieldValue.delete(),
      approvalIdempotencyKey: FieldValue.delete(),
      approvedAt: FieldValue.delete(),
      financeApproval: FieldValue.delete(),
      adminApproval: FieldValue.delete(),
      paidBy: FieldValue.delete(),
      paidAt: FieldValue.delete(),
      rejectedBy: FieldValue.delete(),
      rejectedAt: FieldValue.delete(),
    },
    { merge: true }
  );
  console.info(`✓ ${fixture.envKey}=${fixture.id} (status: ${fixture.data.status}, amount: ${fixture.data.requestedAmount} piasters)`);
}

console.info('\n--- Add to .env.testsprite ---\n');
console.info(`TESTSPRITE_ORG_ID=${organizationId}`);
for (const fixture of fixtures) {
  console.info(`${fixture.envKey}=${fixture.id}`);
}
