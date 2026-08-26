/**
 * Firestore rules: the client-side workflow lock on aid requests.
 *
 * TESTSPRITE_GUIDE.md opens with the security property the whole governance
 * module rests on: workflow state transitions are server-authoritative, and a
 * client cannot mutate `status`, `disbursementSerial`, `disbursementHash` or
 * `workflowHistory` in Firestore. Every other governance test in this repo
 * exercises the API, so all of them would still pass if firestore.rules let a
 * client write those fields directly with the browser SDK — the API would
 * simply be bypassed rather than broken.
 *
 * These tests close that gap: they talk to Firestore through the client SDK
 * with rules enforced, never through the Admin SDK.
 *
 * Requires the Firestore emulator:
 *   npm run emulator        (in another terminal)
 *   npm run test:rules
 */
import fs from 'node:fs';
import path from 'node:path';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment
} from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, updateDoc, deleteDoc } from 'firebase/firestore';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';

const PROJECT_ID = 'demo-jamal-alkhair-rules';
const ORG_ID = 'jamal-khair-main';

const FIELD_RESEARCHER_UID = 'rules_field_researcher';
const DATA_ENTRY_UID = 'rules_data_entry';
const SUPER_ADMIN_UID = 'rules_super_admin';
const BOARD_MEMBER_UID = 'rules_board_member';

const DRAFT_REQUEST = 'rules_req_draft';
const FINANCE_REQUEST = 'rules_req_finance';
const APPROVED_REQUEST = 'rules_req_approved';
const PAID_REQUEST = 'rules_req_paid';

let testEnv: RulesTestEnvironment;

function requestPath(requestId: string): string {
  return `organizations/${ORG_ID}/aidRequests/${requestId}`;
}

/** The shape the server writes. Fixtures mirror it so the diff under test is only the field being probed. */
function baseRequest(overrides: Record<string, unknown>): Record<string, unknown> {
  return {
    organizationId: ORG_ID,
    beneficiaryId: 'rules-beneficiary-001',
    aidCategory: 'Rules fixture',
    description: 'Firestore rules fixture',
    aidItems: [{ type: 'cash', caseDescription: 'fixture', requestedValuePiasters: 250000 }],
    requestedAmount: 250000,
    committeeNotes: '',
    committeeDecision: '',
    paymentMethod: 'cash',
    decisionDate: '',
    createdBy: 'rules-seed',
    createdAt: '2026-08-26T00:00:00.000Z',
    workflowHistory: [],
    ...overrides
  };
}

beforeAll(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: {
      rules: fs.readFileSync(path.resolve('firestore.rules'), 'utf8'),
      host: '127.0.0.1',
      port: 8080
    }
  });
});

afterAll(async () => {
  await testEnv?.cleanup();
});

afterEach(async () => {
  await testEnv.clearFirestore();
});

/** Seeds users and fixtures with rules bypassed — the setup is not what is under test. */
async function seed(): Promise<void> {
  await testEnv.withSecurityRulesDisabled(async context => {
    const db = context.firestore();

    await setDoc(doc(db, 'users', FIELD_RESEARCHER_UID), {
      uid: FIELD_RESEARCHER_UID,
      role: 'FieldResearcher',
      organizationId: ORG_ID,
      permissions: ['create_aid_requests', 'view_beneficiaries', 'edit_beneficiaries'],
      status: 'Approved',
      isSuperAdmin: false
    });

    await setDoc(doc(db, 'users', DATA_ENTRY_UID), {
      uid: DATA_ENTRY_UID,
      role: 'DataEntry',
      organizationId: ORG_ID,
      permissions: ['create_aid_requests', 'view_beneficiaries'],
      status: 'Approved',
      isSuperAdmin: false
    });

    await setDoc(doc(db, 'users', SUPER_ADMIN_UID), {
      uid: SUPER_ADMIN_UID,
      role: 'Admin',
      organizationId: ORG_ID,
      permissions: [],
      status: 'Approved',
      isSuperAdmin: true
    });

    await setDoc(doc(db, 'users', BOARD_MEMBER_UID), {
      uid: BOARD_MEMBER_UID,
      role: 'BoardMember',
      organizationId: ORG_ID,
      permissions: ['view_reports', 'access_board_reports'],
      status: 'Approved',
      isSuperAdmin: false
    });

    await setDoc(doc(db, 'organizations', ORG_ID), {
      organizationId: ORG_ID,
      organizationName: 'Rules fixture org',
      status: 'active'
    });

    await setDoc(doc(db, requestPath(DRAFT_REQUEST)), baseRequest({ status: 'Draft' }));
    await setDoc(doc(db, requestPath(FINANCE_REQUEST)), baseRequest({ status: 'Finance' }));
    await setDoc(
      doc(db, requestPath(APPROVED_REQUEST)),
      baseRequest({
        status: 'Approved',
        approvedAt: '2026-08-26T01:00:00.000Z',
        approvalIdempotencyKey: 'server_issued_key_0001',
        workflowHistory: [{ id: 'wft_1', fromStatus: 'Finance', toStatus: 'Approved' }]
      })
    );
    await setDoc(
      doc(db, requestPath(PAID_REQUEST)),
      baseRequest({
        status: 'Paid',
        disbursementSerial: 'DIS-2026-000001',
        disbursementHash: 'a'.repeat(64),
        paidBy: 'server',
        paidAt: '2026-08-26T02:00:00.000Z'
      })
    );
  });
}

describe('firestore.rules — aid request workflow lock', () => {
  describe('status is server-authoritative', () => {
    it('refuses a client advancing Draft to Approved', async () => {
      await seed();
      const db = testEnv.authenticatedContext(FIELD_RESEARCHER_UID).firestore();
      await assertFails(
        updateDoc(doc(db, requestPath(DRAFT_REQUEST)), { status: 'Approved' })
      );
    });

    it('refuses a client advancing Finance to Approved', async () => {
      await seed();
      const db = testEnv.authenticatedContext(DATA_ENTRY_UID).firestore();
      await assertFails(
        updateDoc(doc(db, requestPath(FINANCE_REQUEST)), { status: 'Approved' })
      );
    });

    it('refuses a client moving an Approved request to Disbursement', async () => {
      await seed();
      const db = testEnv.authenticatedContext(DATA_ENTRY_UID).firestore();
      await assertFails(
        updateDoc(doc(db, requestPath(APPROVED_REQUEST)), { status: 'Disbursement' })
      );
    });

    // The super admin is the account that can grant itself any permission, so
    // the lock has to hold for it too — otherwise it is a convention, not a
    // control.
    it('refuses a super admin changing status from the client SDK', async () => {
      await seed();
      const db = testEnv.authenticatedContext(SUPER_ADMIN_UID).firestore();
      await assertFails(
        updateDoc(doc(db, requestPath(FINANCE_REQUEST)), { status: 'Approved' })
      );
    });
  });

  describe('disbursement seals cannot be forged', () => {
    it('refuses a client writing disbursementSerial', async () => {
      await seed();
      const db = testEnv.authenticatedContext(FIELD_RESEARCHER_UID).firestore();
      await assertFails(
        updateDoc(doc(db, requestPath(APPROVED_REQUEST)), { disbursementSerial: 'DIS-2026-999999' })
      );
    });

    it('refuses a client writing disbursementHash', async () => {
      await seed();
      const db = testEnv.authenticatedContext(FIELD_RESEARCHER_UID).firestore();
      await assertFails(
        updateDoc(doc(db, requestPath(APPROVED_REQUEST)), { disbursementHash: 'b'.repeat(64) })
      );
    });

    it('refuses a client writing paidBy and paidAt', async () => {
      await seed();
      const db = testEnv.authenticatedContext(DATA_ENTRY_UID).firestore();
      await assertFails(
        updateDoc(doc(db, requestPath(APPROVED_REQUEST)), {
          paidBy: FIELD_RESEARCHER_UID,
          paidAt: '2026-08-26T03:00:00.000Z'
        })
      );
    });

    it('refuses a super admin overwriting an existing seal', async () => {
      await seed();
      const db = testEnv.authenticatedContext(SUPER_ADMIN_UID).firestore();
      await assertFails(
        updateDoc(doc(db, requestPath(PAID_REQUEST)), { disbursementSerial: 'DIS-2026-000042' })
      );
    });
  });

  describe('the audit trail is append-only to the server alone', () => {
    it('refuses a client appending to workflowHistory', async () => {
      await seed();
      const db = testEnv.authenticatedContext(FIELD_RESEARCHER_UID).firestore();
      await assertFails(
        updateDoc(doc(db, requestPath(DRAFT_REQUEST)), {
          workflowHistory: [{ id: 'forged', fromStatus: 'Draft', toStatus: 'Approved' }]
        })
      );
    });

    it('refuses a client clearing workflowHistory', async () => {
      await seed();
      const db = testEnv.authenticatedContext(DATA_ENTRY_UID).firestore();
      await assertFails(
        updateDoc(doc(db, requestPath(APPROVED_REQUEST)), { workflowHistory: [] })
      );
    });

    it('refuses a client forging approvalIdempotencyKey', async () => {
      await seed();
      const db = testEnv.authenticatedContext(DATA_ENTRY_UID).firestore();
      await assertFails(
        updateDoc(doc(db, requestPath(DRAFT_REQUEST)), { approvalIdempotencyKey: 'client_forged_key_01' })
      );
    });

    it('refuses a client rewriting approvedAt', async () => {
      await seed();
      const db = testEnv.authenticatedContext(DATA_ENTRY_UID).firestore();
      await assertFails(
        updateDoc(doc(db, requestPath(APPROVED_REQUEST)), { approvedAt: '2020-01-01T00:00:00.000Z' })
      );
    });
  });

  describe('a disbursed record is closed', () => {
    it('refuses any update to a Paid request', async () => {
      await seed();
      const db = testEnv.authenticatedContext(DATA_ENTRY_UID).firestore();
      await assertFails(
        updateDoc(doc(db, requestPath(PAID_REQUEST)), { committeeNotes: 'late edit' })
      );
    });

    // This one found a real hole. `allow delete` opened with a bare
    // isSystemAdmin() branch while the two branches below it both required
    // terminalRequestCanChange(), so a system admin could delete a Paid, sealed
    // request from the client SDK — something the API refuses outright.
    it('refuses a super admin deleting a Paid request', async () => {
      await seed();
      const db = testEnv.authenticatedContext(SUPER_ADMIN_UID).firestore();
      await assertFails(deleteDoc(doc(db, requestPath(PAID_REQUEST))));
    });

    it('refuses a delete_aid_requests holder deleting a Paid request', async () => {
      await seed();
      const db = testEnv.authenticatedContext(DATA_ENTRY_UID).firestore();
      await assertFails(deleteDoc(doc(db, requestPath(PAID_REQUEST))));
    });

    // Positive control for the fix above: tightening the terminal guard must not
    // cost a system admin the ordinary deletes they are supposed to have.
    it('still allows a super admin to delete a non-terminal Draft request', async () => {
      await seed();
      const db = testEnv.authenticatedContext(SUPER_ADMIN_UID).firestore();
      await assertSucceeds(deleteDoc(doc(db, requestPath(DRAFT_REQUEST))));
    });

    it('still allows a super admin to delete a request still in Finance', async () => {
      await seed();
      const db = testEnv.authenticatedContext(SUPER_ADMIN_UID).firestore();
      await assertSucceeds(deleteDoc(doc(db, requestPath(FINANCE_REQUEST))));
    });
  });

  describe('creation cannot skip the workflow', () => {
    it('refuses creating a request that is already Approved', async () => {
      await seed();
      const db = testEnv.authenticatedContext(FIELD_RESEARCHER_UID).firestore();
      await assertFails(
        setDoc(doc(db, requestPath('rules_req_forged_new')), baseRequest({ status: 'Approved' }))
      );
    });

    it('allows creating a Draft request', async () => {
      await seed();
      const db = testEnv.authenticatedContext(FIELD_RESEARCHER_UID).firestore();
      await assertSucceeds(
        setDoc(doc(db, requestPath('rules_req_new_draft')), baseRequest({ status: 'Draft' }))
      );
    });
  });

  describe('server-only collections are closed to clients', () => {
    it('refuses reading workflow_idempotency', async () => {
      await seed();
      const db = testEnv.authenticatedContext(SUPER_ADMIN_UID).firestore();
      await assertFails(
        getDoc(doc(db, `organizations/${ORG_ID}/workflow_idempotency/some_key`))
      );
    });

    it('refuses writing the disbursement counter', async () => {
      await seed();
      const db = testEnv.authenticatedContext(SUPER_ADMIN_UID).firestore();
      await assertFails(
        setDoc(doc(db, `organizations/${ORG_ID}/counters/disbursement_2026`), { seq: 999 })
      );
    });
  });

  // Positive controls. Without these the suite would still pass if the rules
  // denied every write, which would prove nothing about the lock.
  describe('legitimate client edits still work', () => {
    it('allows editing draft content that carries no workflow weight', async () => {
      await seed();
      const db = testEnv.authenticatedContext(FIELD_RESEARCHER_UID).firestore();
      await assertSucceeds(
        updateDoc(doc(db, requestPath(DRAFT_REQUEST)), {
          description: 'updated by the field researcher',
          committeeNotes: 'visited the family',
          updatedAt: '2026-08-26T04:00:00.000Z',
          updatedBy: FIELD_RESEARCHER_UID
        })
      );
    });

    it('leaves the status untouched after a legitimate content edit', async () => {
      await seed();
      const db = testEnv.authenticatedContext(FIELD_RESEARCHER_UID).firestore();
      await updateDoc(doc(db, requestPath(DRAFT_REQUEST)), {
        description: 'second edit',
        updatedAt: '2026-08-26T05:00:00.000Z'
      });

      await testEnv.withSecurityRulesDisabled(async context => {
        const snap = await getDoc(doc(context.firestore(), requestPath(DRAFT_REQUEST)));
        expect(snap.data()?.status).toBe('Draft');
        expect(snap.data()?.description).toBe('second edit');
      });
    });

    it('allows a permitted reader to read an aid request', async () => {
      await seed();
      const db = testEnv.authenticatedContext(FIELD_RESEARCHER_UID).firestore();
      await assertSucceeds(getDoc(doc(db, requestPath(DRAFT_REQUEST))));
    });
  });
});
