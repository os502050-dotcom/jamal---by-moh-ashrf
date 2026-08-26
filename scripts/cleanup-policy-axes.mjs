/**
 * Remove retired policy axes from Firestore eligibilityCriteria (and optional settings.programAxes).
 *
 * Keep REMOVED_POLICY_AXES in sync with src/constants/deprecatedPolicyAxes.ts
 *
 * Usage:
 *   node scripts/cleanup-policy-axes.mjs              # dry-run
 *   node scripts/cleanup-policy-axes.mjs --write      # apply deletes
 *   node scripts/cleanup-policy-axes.mjs --write --all-orgs
 *   node scripts/cleanup-policy-axes.mjs --write --org=jamal-khair-main
 */
import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { applicationDefault, cert, getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';

const BATCH_LIMIT = 400;
const DEFAULT_ORG_ID = 'jamal-khair-main';

/** Canonical retired axes + common variants stored in Firestore. */
const REMOVED_POLICY_AXES = [
  'شهر رمضان',
  'شهر رمضان وعيد الفطر',
  'رمضان',
  'رمضان وعيد الفطر',
  'كرتونة رمضان',
  'معونات رمضان وعيد الفطر',
  'عيد الفطر'
];

const args = process.argv.slice(2);
const argSet = new Set(args);
const shouldWrite = argSet.has('--write');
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

function normalizeArabicText(value) {
  if (!value) return '';
  return String(value)
    .trim()
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/\s+/g, ' ');
}

function isRemovedAxis(axisId) {
  const norm = normalizeArabicText(axisId);
  if (!norm) return false;

  for (const removed of REMOVED_POLICY_AXES) {
    const removedNorm = normalizeArabicText(removed);
    if (norm === removedNorm) return true;
    if (norm.includes(removedNorm) || removedNorm.includes(norm)) return true;
  }

  return norm.includes('فطر') || norm.includes('رمضان');
}

async function resolveTargetOrgIds() {
  if (orgIdsFromCli.length > 0) return orgIdsFromCli;
  if (allOrgs) {
    const orgSnap = await db.collection('organizations').get();
    if (orgSnap.empty) {
      return [process.env.CLEANUP_ORG_ID || process.env.MIGRATION_ORG_ID || DEFAULT_ORG_ID];
    }
    return orgSnap.docs.map((doc) => doc.id);
  }
  return [process.env.CLEANUP_ORG_ID || process.env.MIGRATION_ORG_ID || DEFAULT_ORG_ID];
}

async function deleteMatchingEligibilityCriteria(orgId) {
  const colRef = db.collection('organizations').doc(orgId).collection('eligibilityCriteria');
  const snapshot = await colRef.get();

  let deleted = 0;
  let batch = db.batch();
  let batchCount = 0;
  const matches = [];

  for (const docSnap of snapshot.docs) {
    const data = docSnap.data();
    const axisId = String(data.axisId || '');
    if (!isRemovedAxis(axisId)) continue;

    deleted += 1;
    matches.push({ id: docSnap.id, axisId });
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

  return { label: `organizations/${orgId}/eligibilityCriteria`, count: deleted, matches };
}

async function scrubSettingsProgramAxes(orgId) {
  const settingsRef = db.collection('organizations').doc(orgId).collection('settings').doc('programAxes');
  const snap = await settingsRef.get();
  if (!snap.exists) {
    return { label: `organizations/${orgId}/settings/programAxes`, count: 0, removed: [] };
  }

  const data = snap.data() || {};
  const axes = Array.isArray(data.axes) ? data.axes.map(String) : [];
  const kept = axes.filter((axis) => !isRemovedAxis(axis));
  const removedCount = axes.length - kept.length;

  if (removedCount > 0 && shouldWrite) {
    if (kept.length === 0) {
      await settingsRef.delete();
    } else {
      await settingsRef.set({ ...data, axes: kept }, { merge: true });
    }
  }

  return {
    label: `organizations/${orgId}/settings/programAxes`,
    count: removedCount,
    removed: axes.filter((axis) => isRemovedAxis(axis))
  };
}

console.log(`Policy axis cleanup ${shouldWrite ? 'WRITE' : 'DRY-RUN'} mode`);
console.log(`Project: ${projectId}`);
console.log(`Database: ${databaseId}`);
console.log(`Retired axes: ${REMOVED_POLICY_AXES.join(' | ')}`);

const targetOrgIds = await resolveTargetOrgIds();
console.log(`Target organization(s): ${targetOrgIds.join(', ')}`);

const results = [];
let totalDeleted = 0;

for (const orgId of targetOrgIds) {
  const criteriaResult = await deleteMatchingEligibilityCriteria(orgId);
  results.push({ label: criteriaResult.label, count: criteriaResult.count });
  totalDeleted += criteriaResult.count;
  if (criteriaResult.matches.length > 0) {
    console.log(`  ${criteriaResult.label} matches:`);
    for (const row of criteriaResult.matches) {
      console.log(`    - ${row.id}: axisId="${row.axisId}"`);
    }
  }

  const settingsResult = await scrubSettingsProgramAxes(orgId);
  if (settingsResult.count > 0) {
    results.push({ label: settingsResult.label, count: settingsResult.count });
    totalDeleted += settingsResult.count;
    console.log(`  ${settingsResult.label} removed: ${settingsResult.removed.join(', ')}`);
  }
}

console.table(results);
console.log(`Total Firestore docs ${shouldWrite ? 'deleted/updated' : 'that would be affected'}: ${totalDeleted}`);

if (!shouldWrite) {
  console.log('Dry-run complete. Re-run with --write to apply.');
  console.log('Example: node scripts/cleanup-policy-axes.mjs --write --org=jamal-khair-main');
}
