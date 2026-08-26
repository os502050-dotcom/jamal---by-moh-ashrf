/**
 * Ensures every TestSprite role has a dedicated fixture account on the
 * canonical test org, with the right role, organizationId and super-admin flag.
 *
 * Usage: node scripts/ensure-testsprite-roles.mjs
 *        node scripts/ensure-testsprite-roles.mjs --org jamal-khair-main
 */
import 'dotenv/config';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { announceFirebaseTarget, createAdminApp, resolveFirebaseTarget } from './firebase-target.mjs';
import { TESTSPRITE_FIXTURE_USERS, TESTSPRITE_ORG_ID } from './testsprite-config.mjs';

const firebaseTarget = resolveFirebaseTarget({ purpose: 'The TestSprite role provisioner' });
announceFirebaseTarget(firebaseTarget);
const projectId = firebaseTarget.projectId;
const databaseId = firebaseTarget.databaseId;
const app = createAdminApp(firebaseTarget);
const auth = getAuth(app);
const db = getFirestore(app, databaseId);

const orgArgIndex = process.argv.indexOf('--org');
const targetOrg =
  orgArgIndex >= 0 ? process.argv[orgArgIndex + 1] : TESTSPRITE_ORG_ID;

async function findUserByEmail(email) {
  const snap = await db.collection('users').where('email', '==', email).limit(1).get();
  return snap.empty ? null : snap.docs[0];
}

async function syncClaims(uid, role, organizationId, permissions, isSuperAdmin) {
  await auth.setCustomUserClaims(uid, {
    role,
    organizationId,
    permissions: Array.isArray(permissions) ? permissions : [],
    isSuperAdmin: isSuperAdmin === true
  });
}

async function ensureTestUser({ role, email, name, isSuperAdmin }) {
  const normalizedEmail = email.toLowerCase();
  let userDoc = await findUserByEmail(normalizedEmail);
  let uid = userDoc?.id;

  if (!uid) {
    try {
      const existingAuth = await auth.getUserByEmail(normalizedEmail);
      uid = existingAuth.uid;
    } catch {
      const created = await auth.createUser({
        email: normalizedEmail,
        displayName: name,
        disabled: false
      });
      uid = created.uid;
      console.info(`✓ Created Firebase Auth user for ${role}: ${normalizedEmail}`);
    }
  }

  const userData = {
    uid,
    name,
    username: normalizedEmail.split('@')[0],
    email: normalizedEmail,
    role,
    permissions: [],
    organizationId: targetOrg,
    branchId: 'main_branch',
    status: 'Approved',
    isSuperAdmin: isSuperAdmin === true,
    testFixture: true,
    updatedAt: new Date().toISOString()
  };

  await db.collection('users').doc(uid).set(userData, { merge: true });
  await syncClaims(uid, role, targetOrg, [], isSuperAdmin);
  console.info(`✓ ${role}${isSuperAdmin ? ' (super admin)' : ''} ready (uid: ${uid}, org: ${targetOrg})`);
}

console.info(`Target organization: ${targetOrg}\n`);

// Earlier revisions also rewrote organizationId on every real user holding one
// of the governance roles, so running the test setup moved live staff accounts
// onto the test tenant. Fixture accounts now cover all seven roles, so the
// suite has no reason to touch a real user record.
for (const spec of TESTSPRITE_FIXTURE_USERS) {
  await ensureTestUser(spec);
}

console.info('\nDone. Re-run: npm run testsprite:setup');
