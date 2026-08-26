/**
 * Show the Firestore approval state for one user.
 *
 * The dashboard gate in src/lib/auth/userAccess.ts admits a user only when the
 * Firestore document normalises to status "Approved"; a missing or unrecognised
 * status falls back to "Pending", which is what puts the account on the
 * "طلبك قيد المراجعة" screen.
 *
 * Usage:
 *   npx tsx scripts/inspect-user-status.ts <email>
 */
import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { applicationDefault, cert, getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';

const email = process.argv[2]?.trim().toLowerCase();
if (!email) {
  console.error('Usage: npx tsx scripts/inspect-user-status.ts <email>');
  process.exit(1);
}

const projectId = process.env.FIREBASE_PROJECT_ID || 'gen-lang-client-0227374523';
const databaseId = process.env.FIREBASE_DATABASE_ID || 'ai-studio-ff261fcf-6bc2-4eb9-b21d-3a90f76ee9df';
const serviceAccountPath = process.env.FIREBASE_SERVICE_ACCOUNT_PATH?.trim();
const credential = serviceAccountPath
  ? cert(JSON.parse(fs.readFileSync(path.resolve(serviceAccountPath), 'utf8')))
  : applicationDefault();
const app = getApps()[0] || initializeApp({ credential, projectId });
const db = getFirestore(app, databaseId);

const snapshot = await db.collection('users').where('email', '==', email).get();

if (snapshot.empty) {
  console.log(`لا توجد وثيقة في مجموعة users بالبريد ${email}`);
} else {
  for (const doc of snapshot.docs) {
    const data = doc.data();
    console.log(`docId : ${doc.id}`);
    console.log(`email : ${data.email}`);
    console.log(`status: ${JSON.stringify(data.status)}`);
    console.log(`role  : ${JSON.stringify(data.role)}`);
    console.log(`super : ${JSON.stringify(data.isSuperAdmin)}`);
    console.log(`orgId : ${JSON.stringify(data.organizationId ?? data.orgId)}`);
    console.log(`الحقول: ${Object.keys(data).sort().join(', ')}`);
  }
}

process.exit(0);
