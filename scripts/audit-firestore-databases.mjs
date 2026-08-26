/**
 * Read-only inventory of every Firestore database in the project.
 *
 * Lists each top-level collection with its document count, and for the
 * org-scoped layout (organizations/{orgId}/{collection}) drills into each
 * organization so it is obvious which tenant id actually holds the data.
 *
 * Usage:
 *   node scripts/audit-firestore-databases.mjs <databaseId> [<databaseId> ...]
 */
import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { cert, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';

const databases = process.argv.slice(2);
if (!databases.length) {
  console.error('Usage: node scripts/audit-firestore-databases.mjs <databaseId> [...]');
  process.exit(1);
}

const serviceAccountPath = process.env.FIREBASE_SERVICE_ACCOUNT_PATH?.trim() || './firebase-credentials.json';
const credential = cert(JSON.parse(fs.readFileSync(path.resolve(serviceAccountPath), 'utf8')));

async function countCollection(reference) {
  try {
    const snapshot = await reference.count().get();
    return snapshot.data().count;
  } catch {
    // count() needs an aggregation-capable backend; fall back to a bounded read.
    const snapshot = await reference.limit(1000).get();
    return snapshot.size;
  }
}

for (const [index, databaseId] of databases.entries()) {
  const app = initializeApp({ credential, projectId: credential.projectId }, `probe-${index}`);
  const db = getFirestore(app, databaseId);

  console.log(`\n${'='.repeat(70)}`);
  console.log(`قاعدة: ${databaseId}`);
  console.log('='.repeat(70));

  let collections;
  try {
    collections = await db.listCollections();
  } catch (error) {
    console.log(`  ❌ تعذر القراءة: ${error.message.split('\n')[0]}`);
    continue;
  }

  if (!collections.length) {
    console.log('  (فارغة تماماً — لا توجد مجموعات)');
    continue;
  }

  for (const collection of collections) {
    const count = await countCollection(collection);
    console.log(`  ${collection.id.padEnd(32)} ${String(count).padStart(6)} وثيقة`);

    if (collection.id !== 'organizations') continue;

    // Subcollections can exist under a document that itself does not exist,
    // which is why the console can show this collection as empty.
    const documents = await collection.listDocuments();
    for (const orgDocument of documents) {
      const snapshot = await orgDocument.get();
      const children = await orgDocument.listCollections();
      const marker = snapshot.exists ? '' : '  ⚠️ الوثيقة نفسها غير موجودة';
      console.log(`     └─ ${orgDocument.id}${marker}`);
      for (const child of children) {
        const childCount = await countCollection(child);
        console.log(`          ${child.id.padEnd(28)} ${String(childCount).padStart(6)}`);
      }
      if (!children.length) console.log('          (لا مجموعات فرعية)');
    }
  }
}

process.exit(0);
