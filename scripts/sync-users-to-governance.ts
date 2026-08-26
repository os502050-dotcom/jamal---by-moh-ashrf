/**
 * Link Firestore users → staffMembers (الهيكل الإداري) + boardMembers (مجلس الإدارة).
 *
 * Usage:
 *   npx tsx scripts/sync-users-to-governance.ts              # dry-run
 *   npx tsx scripts/sync-users-to-governance.ts --write      # apply
 */
import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { applicationDefault, cert, getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import {
  isGovernanceTestAccount,
  mapUserRoleToBoardPosition,
  mapUserRoleToStaffPosition,
  normalizeGovernanceEmail,
  normalizeGovernanceRole
} from '../shared/governance/userRoleMappings.ts';

const args = new Set(process.argv.slice(2));
const shouldWrite = args.has('--write');

const ORG_ID = process.env.SYNC_ORG_ID?.trim() || 'jamal-khair-main';

const projectId = process.env.FIREBASE_PROJECT_ID || 'gen-lang-client-0227374523';
const databaseId = process.env.FIREBASE_DATABASE_ID || 'ai-studio-ff261fcf-6bc2-4eb9-b21d-3a90f76ee9df';
const serviceAccountPath = process.env.FIREBASE_SERVICE_ACCOUNT_PATH?.trim();
const credential = serviceAccountPath
  ? cert(JSON.parse(fs.readFileSync(path.resolve(serviceAccountPath), 'utf8')))
  : applicationDefault();
const app = getApps()[0] || initializeApp({ credential, projectId });
const db = getFirestore(app, databaseId);

function staffCollection(orgId: string) {
  return db.collection('organizations').doc(orgId).collection('staffMembers');
}

function boardCollection(orgId: string) {
  return db.collection('organizations').doc(orgId).collection('boardMembers');
}

function findStaffMatch(
  staffDocs: FirebaseFirestore.QueryDocumentSnapshot[],
  user: { uid: string; email?: string }
) {
  const email = normalizeGovernanceEmail(user.email);
  for (const docSnap of staffDocs) {
    const data = docSnap.data();
    if (data.linkedUserId === user.uid) return docSnap;
    if (email && normalizeGovernanceEmail(data.email) === email) return docSnap;
  }
  return null;
}

function findBoardMatch(
  boardDocs: FirebaseFirestore.QueryDocumentSnapshot[],
  user: { uid: string; email?: string }
) {
  const uid = user.uid;
  const email = normalizeGovernanceEmail(user.email);
  for (const docSnap of boardDocs) {
    const data = docSnap.data();
    if (data.linkedUserId === uid) return docSnap;
    if (email && normalizeGovernanceEmail(data.contact) === email) return docSnap;
  }
  return null;
}

async function main() {
  const usersSnap = await db.collection('users').where('organizationId', '==', ORG_ID).get();
  const staffSnap = await staffCollection(ORG_ID).get();
  const boardSnap = await boardCollection(ORG_ID).get();

  const staffDocs = staffSnap.docs;
  const boardDocs = boardSnap.docs;
  const actions: Array<Record<string, unknown>> = [];

  let boardMemberOrder = boardDocs.reduce((max, docSnap) => {
    const order = Number(docSnap.data().order || 0);
    return order >= 10 ? Math.max(max, order) : max;
  }, 9);

  for (const userDoc of usersSnap.docs) {
    const user = { uid: userDoc.id, ...userDoc.data() } as {
      uid: string;
      name: string;
      email?: string;
      phone?: string;
      role?: string;
      status?: string;
      createdAt?: string;
    };

    if (user.status !== 'Approved') {
      actions.push({ type: 'skip', reason: 'not approved', user: user.name });
      continue;
    }
    if (isGovernanceTestAccount(user)) {
      actions.push({ type: 'skip', reason: 'test account', user: user.name });
      continue;
    }

    const role = normalizeGovernanceRole(user.role);
    const boardSpec = mapUserRoleToBoardPosition(role);
    const staffPosition = mapUserRoleToStaffPosition(role);

    if (boardSpec) {
      const existing = findBoardMatch(boardDocs, user);
      const order = role === 'BoardMember' ? ++boardMemberOrder : boardSpec.order;
      const payload = {
        id: existing?.id || boardCollection(ORG_ID).doc().id,
        name: user.name,
        position: boardSpec.position,
        order,
        bio: existing?.data()?.bio || '',
        joinedAt: existing?.data()?.joinedAt || user.createdAt || new Date().toISOString().slice(0, 10),
        committees: existing?.data()?.committees || [],
        contact: user.email || existing?.data()?.contact || '',
        membershipStatus: 'active',
        linkedUserId: user.uid,
        organizationId: ORG_ID,
        syncedFromUserRole: role,
        updatedAt: new Date().toISOString(),
        ...(existing ? {} : { createdAt: new Date().toISOString() })
      };
      actions.push({
        type: 'board',
        action: existing ? 'update' : 'create',
        name: user.name,
        position: boardSpec.position,
        id: payload.id
      });

      if (shouldWrite) {
        await boardCollection(ORG_ID).doc(payload.id).set(payload, { merge: true });
      }

      if (role === 'BoardChairman' && !staffPosition) {
        const wrongExecutive = staffDocs.find(docSnap => {
          const data = docSnap.data();
          const samePerson =
            data.linkedUserId === user.uid ||
            normalizeGovernanceEmail(data.email) === normalizeGovernanceEmail(user.email);
          return samePerson && String(data.position || '').includes('تنفيذ');
        });
        if (wrongExecutive) {
          actions.push({
            type: 'staff-deactivate',
            name: user.name,
            id: wrongExecutive.id,
            reason: 'رئيس المجلس — إزالة من منصب المدير التنفيذي'
          });
          if (shouldWrite) {
            await staffCollection(ORG_ID).doc(wrongExecutive.id).set(
              {
                isActive: false,
                deactivatedReason: 'synced_to_board_chairman',
                updatedAt: new Date().toISOString()
              },
              { merge: true }
            );
          }
        }
      }
    }

    if (staffPosition) {
      const existing = findStaffMatch(staffDocs, user);
      const existingData = existing?.data() || {};
      const payload = {
        id: existing?.id || staffCollection(ORG_ID).doc().id,
        name: user.name,
        position: staffPosition,
        nationalId: existingData.nationalId || '',
        phone: user.phone || existingData.phone || '',
        email: user.email || existingData.email || '',
        salaryPiasters: existingData.salaryPiasters ?? existingData.salary ?? 0,
        isActive: true,
        linkedUserId: user.uid,
        organizationId: ORG_ID,
        syncedFromUserRole: role,
        status: 'active',
        updatedAt: new Date().toISOString(),
        ...(existing ? {} : { createdAt: user.createdAt || new Date().toISOString() })
      };
      actions.push({
        type: 'staff',
        action: existing ? 'update' : 'create',
        name: user.name,
        position: staffPosition,
        id: payload.id
      });

      if (shouldWrite) {
        await staffCollection(ORG_ID).doc(payload.id).set(payload, { merge: true });
      }
    }

    if (!boardSpec && !staffPosition) {
      actions.push({ type: 'skip', reason: `unsupported role: ${role}`, user: user.name });
    }
  }

  console.info(`Organization: ${ORG_ID}`);
  console.info(`Mode: ${shouldWrite ? 'WRITE' : 'DRY-RUN'}`);
  console.info(JSON.stringify(actions, null, 2));
  console.info(`Total actions: ${actions.length}`);
}

main().catch(error => {
  console.error(error);
  process.exit(1);
});
