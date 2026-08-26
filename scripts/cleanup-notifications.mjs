import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { applicationDefault, cert, getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';

const BATCH_LIMIT = 400;
const DEFAULT_ORG_ID = 'jamal-khair-main';

const args = process.argv.slice(2);
const argSet = new Set(args);
const shouldWrite = argSet.has('--write');
const includeRoot = argSet.has('--include-root');
const includeQueue = argSet.has('--include-queue');
const allOrgs = argSet.has('--all-orgs');

const orgArg = args.find((value) => value.startsWith('--org='));
const orgIdsFromCli = orgArg
  ? orgArg
      .slice('--org='.length)
      .split(',')
      .map((value) => value.trim())
      .filter(Boolean)
  : [];

const projectId =
  process.env.FIREBASE_PROJECT_ID ||
  process.env.VITE_FIREBASE_PROJECT_ID ||
  'gen-lang-client-0227374523';
const databaseId =
  process.env.FIREBASE_DATABASE_ID ||
  process.env.VITE_FIREBASE_DATABASE_ID ||
  'ai-studio-ff261fcf-6bc2-4eb9-b21d-3a90f76ee9df';

const serviceAccountPath = process.env.FIREBASE_SERVICE_ACCOUNT_PATH?.trim();
const credential = serviceAccountPath
  ? cert(JSON.parse(fs.readFileSync(path.resolve(serviceAccountPath), 'utf8')))
  : applicationDefault();

const app = getApps()[0] || initializeApp({ credential, projectId });
const db = getFirestore(app, databaseId);

async function resolveTargetOrgIds() {
  if (orgIdsFromCli.length > 0) {
    return orgIdsFromCli;
  }
  if (allOrgs) {
    const orgSnap = await db.collection('organizations').get();
    if (orgSnap.empty) {
      return [process.env.CLEANUP_ORG_ID || process.env.MIGRATION_ORG_ID || DEFAULT_ORG_ID];
    }
    return orgSnap.docs.map((doc) => doc.id);
  }
  return [process.env.CLEANUP_ORG_ID || process.env.MIGRATION_ORG_ID || DEFAULT_ORG_ID];
}

async function deleteCollectionDocs(collectionRef, label) {
  let deleted = 0;
  let batch = db.batch();
  let batchCount = 0;

  const snapshot = await collectionRef.get();
  for (const docSnap of snapshot.docs) {
    deleted += 1;
    if (shouldWrite) {
      batch.delete(docSnap.ref);
      batchCount += 1;
      if (batchCount >= BATCH_LIMIT) {
        await batch.commit();
        batch = db.batch();
        batchCount = 0;
      }
    }
  }

  if (shouldWrite && batchCount > 0) {
    await batch.commit();
  }

  return { label, count: deleted };
}

async function deleteRootNotificationsForOrg(orgId) {
  let deleted = 0;
  let batch = db.batch();
  let batchCount = 0;

  const snapshot = await db.collection('notifications').get();
  for (const docSnap of snapshot.docs) {
    const data = docSnap.data();
    const docOrgId = String(data.organizationId || '');
    if (docOrgId !== orgId) continue;

    deleted += 1;
    if (shouldWrite) {
      batch.delete(docSnap.ref);
      batchCount += 1;
      if (batchCount >= BATCH_LIMIT) {
        await batch.commit();
        batch = db.batch();
        batchCount = 0;
      }
    }
  }

  if (shouldWrite && batchCount > 0) {
    await batch.commit();
  }

  return { label: `root/notifications (${orgId})`, count: deleted };
}

async function deleteNotificationQueue() {
  return deleteCollectionDocs(db.collection('notifications_queue'), 'notifications_queue');
}

console.log(`Notification cleanup ${shouldWrite ? 'WRITE' : 'DRY-RUN'} mode`);
console.log(`Project: ${projectId}`);
console.log(`Database: ${databaseId}`);

const targetOrgIds = await resolveTargetOrgIds();
console.log(`Target organization(s): ${targetOrgIds.join(', ')}`);
console.log(`Include legacy root notifications: ${includeRoot}`);
console.log(`Include notifications_queue: ${includeQueue}`);

const results = [];

for (const orgId of targetOrgIds) {
  const orgRef = db.collection('organizations').doc(orgId).collection('notifications');
  results.push(await deleteCollectionDocs(orgRef, `organizations/${orgId}/notifications`));
  if (includeRoot) {
    results.push(await deleteRootNotificationsForOrg(orgId));
  }
}

if (includeQueue) {
  results.push(await deleteNotificationQueue());
}

const total = results.reduce((sum, row) => sum + row.count, 0);
console.table(results);
console.log(`Total notifications ${shouldWrite ? 'deleted' : 'that would be deleted'}: ${total}`);

if (!shouldWrite) {
  console.log('Dry-run complete. Re-run with --write to delete.');
  console.log('Examples:');
  console.log('  node scripts/cleanup-notifications.mjs --write --all-orgs');
  console.log('  node scripts/cleanup-notifications.mjs --write --org=jamal-khair-main --include-root');
}
