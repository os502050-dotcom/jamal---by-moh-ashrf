import 'dotenv/config';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { GOVERNANCE_ROLES, mergeEffectivePermissions } from '../shared/rbac/index.ts';
import { announceFirebaseTarget, createAdminApp, resolveFirebaseTarget } from './firebase-target.mjs';

const firebaseTarget = resolveFirebaseTarget({ purpose: 'The auth-claims sync' });
announceFirebaseTarget(firebaseTarget);
const projectId = firebaseTarget.projectId;
const databaseId = firebaseTarget.databaseId;
const app = createAdminApp(firebaseTarget);
const auth = getAuth(app);
const db = getFirestore(app, databaseId);
const supportedRoles = new Set<string>(GOVERNANCE_ROLES);

const snapshot = await db.collection('users').get();
let synchronized = 0;
for (const userDocument of snapshot.docs) {
  const data = userDocument.data();
  const role = String(data.role || data.roleId || '');
  const organizationId = String(data.organizationId || '');
  if (!supportedRoles.has(role) || !organizationId) {
    console.warn(`⚠️ skipping user ${userDocument.id} due to missing or invalid governance fields.`);
    continue;
  }
  const customPermissions = Array.isArray(data.permissions)
    ? data.permissions.filter(value => typeof value === 'string' && value.length <= 80)
    : [];
  const status = String(data.status || 'Pending');
  const mergedPermissions = mergeEffectivePermissions(role, customPermissions);

  // A users/ document id is not guaranteed to be a Firebase Auth uid: the
  // pre-registration flow writes records like pre_<timestamp>_<random> before
  // any account exists. Those made this script throw auth/user-not-found and
  // abort the whole run, taking every account after them with it.
  try {
    await auth.getUser(userDocument.id);
  } catch (error) {
    const code = (error as { code?: string })?.code;
    if (code === 'auth/user-not-found') {
      console.warn(`⚠️ skipping ${userDocument.id} (${data.email ?? 'no email'}): no Firebase Auth account for this document id.`);
      continue;
    }
    throw error;
  }

  await auth.updateUser(userDocument.id, { disabled: status === 'Rejected' });
  await auth.setCustomUserClaims(userDocument.id, {
    role,
    organizationId,
    permissions: mergedPermissions,
    isSuperAdmin: data.isSuperAdmin === true,
    status
  });
  synchronized += 1;
}

console.info(`Synchronized Firebase authorization claims for ${synchronized} users.`);
