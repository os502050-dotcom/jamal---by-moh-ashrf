/**
 * Find why Kanban "closed" count != dashboard paidBeneficiariesCount.
 * Usage: node scripts/analyze-closed-count-diff.mjs [--org ORG_ID]
 */
import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { applicationDefault, cert, getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { TESTSPRITE_ORG_ID } from './testsprite-config.mjs';

const projectId = process.env.FIREBASE_PROJECT_ID || 'gen-lang-client-0227374523';
const databaseId = process.env.FIREBASE_DATABASE_ID || 'ai-studio-ff261fcf-6bc2-4eb9-b21d-3a90f76ee9df';
const serviceAccountPath = process.env.FIREBASE_SERVICE_ACCOUNT_PATH?.trim();
const credential = serviceAccountPath
  ? cert(JSON.parse(fs.readFileSync(path.resolve(serviceAccountPath), 'utf8')))
  : applicationDefault();
const app = getApps()[0] || initializeApp({ credential, projectId });
const db = getFirestore(app, databaseId);

const orgArgIndex = process.argv.indexOf('--org');
const organizationId = orgArgIndex >= 0 ? process.argv[orgArgIndex + 1] : TESTSPRITE_ORG_ID;

function getTotal(r) {
  const items = r.aidItems || [];
  const fromItems = items.reduce(
    (s, i) => s + (Number(i.approvedValuePiasters ?? i.requestedValuePiasters ?? 0) || 0),
    0
  );
  return fromItems || Number(r.approvedAmount || r.requestedAmount || 0) || 0;
}

const [reqSnap, benSnap] = await Promise.all([
  db.collection('organizations').doc(organizationId).collection('aidRequests').get(),
  db.collection('organizations').doc(organizationId).collection('beneficiaries').get()
]);

const beneficiaries = new Map(benSnap.docs.map(d => [d.id, d.data()]));
const requests = reqSnap.docs.map(d => ({ id: d.id, ...d.data() }));

const visible = requests.filter(r => {
  const ben = beneficiaries.get(r.beneficiaryId);
  return Boolean(ben);
});

const closed = visible.filter(r => r.status === 'Paid' || r.status === 'Rejected');
const paid = closed.filter(r => r.status === 'Paid');
const rejected = closed.filter(r => r.status === 'Rejected');
const paidPositive = paid.filter(r => getTotal(r) > 0);
const paidZero = paid.filter(r => getTotal(r) <= 0);

const uniquePaidBen = new Set(paidPositive.map(r => r.beneficiaryId).filter(Boolean));

const dupMap = new Map();
for (const r of paidPositive) {
  const bid = r.beneficiaryId;
  if (!bid) continue;
  if (!dupMap.has(bid)) dupMap.set(bid, []);
  dupMap.get(bid).push(r);
}
const duplicates = [...dupMap.entries()].filter(([, arr]) => arr.length > 1);

console.log(`Organization: ${organizationId}\n`);
console.log('Summary:');
console.log(`  Kanban closed (Paid + Rejected): ${closed.length}`);
console.log(`  Dashboard paid beneficiaries (Paid, amount>0, unique): ${uniquePaidBen.size}`);
console.log(`  Paid requests: ${paid.length} (${paidPositive.length} with amount, ${paidZero.length} zero amount)`);
console.log(`  Rejected requests: ${rejected.length}`);
console.log(`  Duplicate paid beneficiary groups: ${duplicates.length}`);

const explainDiff = closed.length - uniquePaidBen.size;
console.log(`\nGap (closed - unique paid beneficiaries): ${explainDiff}`);

if (rejected.length) {
  console.log('\n--- Rejected (counts in Kanban only) ---');
  for (const r of rejected) {
    const ben = beneficiaries.get(r.beneficiaryId);
    console.log(`  • ${ben?.fullName || r.beneficiaryId} | id=${r.id} | ${r.aidCategory || '—'}`);
  }
}

if (paidZero.length) {
  console.log('\n--- Paid with zero amount (Kanban only) ---');
  for (const r of paidZero) {
    const ben = beneficiaries.get(r.beneficiaryId);
    console.log(`  • ${ben?.fullName || r.beneficiaryId} | id=${r.id} | ${r.aidCategory || '—'}`);
  }
}

if (duplicates.length) {
  console.log('\n--- Same beneficiary, multiple Paid requests ---');
  for (const [bid, arr] of duplicates) {
    const ben = beneficiaries.get(bid);
    console.log(`  • ${ben?.fullName} (${arr.length} requests):`);
    for (const r of arr) {
      console.log(`      - ${r.id} | ${r.aidCategory || '—'} | ${getTotal(r)} piasters`);
    }
  }
}
