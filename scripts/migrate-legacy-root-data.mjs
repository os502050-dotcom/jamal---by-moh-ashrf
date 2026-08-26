import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { initializeApp, getApps } from 'firebase-admin/app';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';

const DEFAULT_ORG_ID = 'jamal-khair-main';
const COLLECTIONS = ['beneficiaries', 'aidRequests', 'budgets', 'notifications'];
const args = new Set(process.argv.slice(2));
const shouldWrite = args.has('--write');
const overwrite = args.has('--overwrite');
const orgId = process.env.MIGRATION_ORG_ID || DEFAULT_ORG_ID;

const configPath = path.join(process.cwd(), 'firebase-applet-config.json');
const firebaseConfig = JSON.parse(fs.readFileSync(configPath, 'utf8'));

if (getApps().length === 0) {
  initializeApp({ projectId: firebaseConfig.projectId });
}

const db = getFirestore(firebaseConfig.firestoreDatabaseId || '(default)');
db.settings({ ignoreUndefinedProperties: true });

function withMigrationMetadata(collectionName, docId, data) {
  return {
    ...data,
    id: data.id || docId,
    organizationId: orgId,
    _legacyMigration: {
      sourcePath: `${collectionName}/${docId}`,
      targetPath: `organizations/${orgId}/${collectionName}/${docId}`,
      migratedAt: FieldValue.serverTimestamp(),
      migrationName: 'phase-d-root-to-org-copy-v1'
    }
  };
}

async function analyzeAndMaybeCopyCollection(collectionName) {
  const rootSnap = await db.collection(collectionName).get();
  const targetCollection = db.collection('organizations').doc(orgId).collection(collectionName);

  let existing = 0;
  let copied = 0;
  let skipped = 0;
  const batchLimit = 400;
  let batch = db.batch();
  let batchCount = 0;

  for (const sourceDoc of rootSnap.docs) {
    const targetRef = targetCollection.doc(sourceDoc.id);
    const targetSnap = await targetRef.get();

    if (targetSnap.exists && !overwrite) {
      existing += 1;
      skipped += 1;
      continue;
    }

    copied += 1;
    if (shouldWrite) {
      batch.set(targetRef, withMigrationMetadata(collectionName, sourceDoc.id, sourceDoc.data()), { merge: overwrite });
      batchCount += 1;

      if (batchCount >= batchLimit) {
        await batch.commit();
        batch = db.batch();
        batchCount = 0;
      }
    }
  }

  if (shouldWrite && batchCount > 0) {
    await batch.commit();
  }

  return {
    collection: collectionName,
    rootCount: rootSnap.size,
    existingTargetCount: existing,
    copiedOrWouldCopy: copied,
    skipped
  };
}

console.log(`Legacy migration ${shouldWrite ? 'WRITE' : 'DRY-RUN'} mode`);
console.log(`Target organization: ${orgId}`);
console.log(`Overwrite existing target docs: ${overwrite}`);

const results = [];
for (const collectionName of COLLECTIONS) {
  results.push(await analyzeAndMaybeCopyCollection(collectionName));
}

console.table(results);

if (!shouldWrite) {
  console.log('Dry-run complete. Re-run with --write to copy data.');
}
