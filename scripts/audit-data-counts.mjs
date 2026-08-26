/**
 * Read-only Firestore audit — counts users and org-scoped collections.
 * Does NOT write or migrate anything.
 *
 * Usage:
 *   npm run audit:data
 *   npm run audit:data -- --database "(default)"
 */
import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { applicationDefault, cert, getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';

const args = process.argv.slice(2);
const dbArgIndex = args.indexOf('--database');
const databaseId =
  (dbArgIndex >= 0 ? args[dbArgIndex + 1] : null) ||
  process.env.FIREBASE_DATABASE_ID ||
  'ai-studio-ff261fcf-6bc2-4eb9-b21d-3a90f76ee9df';

const configPath = path.join(process.cwd(), 'firebase-applet-config.json');
const firebaseConfig = JSON.parse(fs.readFileSync(configPath, 'utf8'));
const projectId = process.env.FIREBASE_PROJECT_ID || firebaseConfig.projectId;
const serviceAccountPath = process.env.FIREBASE_SERVICE_ACCOUNT_PATH?.trim();

if (getApps().length === 0) {
  const credential = serviceAccountPath
    ? cert(JSON.parse(fs.readFileSync(path.resolve(serviceAccountPath), 'utf8')))
    : applicationDefault();
  initializeApp({ credential, projectId });
}

const db =
  databaseId === '(default)' ? getFirestore() : getFirestore(databaseId);

const ORG_IDS = [
  'jamal-khair-main',
  'jamal-khair-prog2',
  'jamal-khair-prog3',
  'wama_ind_allah',
  'wama-ind-allah',
  'wama-ind-allah-baq-2',
  'wama-ind-allah-baq-3',
];

const COLLECTIONS = ['beneficiaries', 'aidRequests', 'budgets', 'staffMembers'];

async function countRef(ref) {
  const snap = await ref.count().get();
  return snap.data().count;
}

console.log(`Firestore data audit (read-only)`);
console.log(`Project: ${projectId}`);
console.log(`Database: ${databaseId}\n`);

const userCount = await countRef(db.collection('users'));
console.log(`users (root): ${userCount}`);

for (const orgId of ORG_IDS) {
  const counts = {};
  for (const coll of COLLECTIONS) {
    counts[coll] = await countRef(
      db.collection('organizations').doc(orgId).collection(coll)
    );
  }
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  if (total > 0) {
    console.log(`\norganizations/${orgId}:`, counts);
  }
}

for (const coll of COLLECTIONS) {
  const rootCount = await countRef(db.collection(coll));
  if (rootCount > 0) {
    console.log(`\nroot/${coll}: ${rootCount} (legacy — run migration if needed)`);
  }
}

console.log('\nDone. If all counts are 0, verify the database selector in Firebase Console.');
