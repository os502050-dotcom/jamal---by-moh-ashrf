/**
 * Firestore tenant slug migration — legacy "وما عند الله باق" → مؤسسة جمال الخير.
 *
 * Usage:
 *   npm run migrate:org-slugs              # dry-run
 *   npm run migrate:org-slugs -- --write   # apply
 *   npm run migrate:org-slugs -- --write --overwrite
 *
 * Requires firebase-applet-config.json and Firebase Admin credentials
 * (FIREBASE_SERVICE_ACCOUNT_PATH or application default credentials).
 */
import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { applicationDefault, cert, getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';

const args = new Set(process.argv.slice(2));
const shouldWrite = args.has('--write');
const overwrite = args.has('--overwrite');

/** Keep in sync with src/modules/admin/config/programsConfig.ts */
const PROGRAM_MIGRATIONS = [
  {
    programId: 'JAMAL_KHAIR_1',
    toSlug: 'jamal-khair-main',
    organizationName: 'تطبيق مؤسسة جمال الخير للتنمية المستدامة والتكافل الاجتماعي',
    organizationType: 'برنامج تنموي رئيسي',
    primaryColor: 'warm',
    fromSlugs: ['wama_ind_allah', 'wama-ind-allah', 'wama_ind_allah_1', 'jamal_alkhair_1']
  },
  {
    programId: 'JAMAL_KHAIR_2',
    toSlug: 'jamal-khair-prog2',
    organizationName: 'تطبيق مؤسسة جمال الخير 2',
    organizationType: 'برنامج شريك 2',
    primaryColor: 'emerald',
    fromSlugs: ['wama-ind-allah-baq-2', 'wama_ind_allah_2', 'jamal_alkhair_2']
  },
  {
    programId: 'JAMAL_KHAIR_3',
    toSlug: 'jamal-khair-prog3',
    organizationName: 'تطبيق مؤسسة جمال الخير 3',
    organizationType: 'برنامج شريك 3',
    primaryColor: 'professional',
    fromSlugs: ['wama-ind-allah-baq-3', 'wama_ind_allah_3', 'jamal_alkhair_3']
  }
];

const LEGACY_TO_CANONICAL = PROGRAM_MIGRATIONS.reduce((acc, row) => {
  for (const legacy of row.fromSlugs) acc[legacy] = row.toSlug;
  return acc;
}, /** @type {Record<string, string>} */ ({}));

const SUBCOLLECTIONS = [
  'beneficiaries',
  'aidRequests',
  'budgets',
  'budgetEstimates',
  'activityLogs',
  'notifications',
  'internalMessages',
  'documents',
  'staffMembers',
  'staffPayments',
  'adhaBeneficiaries',
  'adhaBudget',
  'ramadanBeneficiaries',
  'ramadanBudget',
  'winterBeneficiaries',
  'winterBudget',
  'educationBeneficiaries',
  'educationBudget',
  'boardMembers',
  'boardDecisions',
  'boardChat',
  'meetings',
  'eligibilityCriteria',
  'settings'
];

const DEFAULT_ALLOWED_MODULES = [
  'beneficiaries',
  'aidRequests',
  'budgets',
  'seasonal',
  'staff',
  'documents',
  'settings',
  'board',
  'activityLogs'
];

const configPath = path.join(process.cwd(), 'firebase-applet-config.json');
const firebaseConfig = JSON.parse(fs.readFileSync(configPath, 'utf8'));
const projectId = process.env.FIREBASE_PROJECT_ID || firebaseConfig.projectId;
const databaseId =
  process.env.FIREBASE_DATABASE_ID || firebaseConfig.firestoreDatabaseId || '(default)';
const serviceAccountPath = process.env.FIREBASE_SERVICE_ACCOUNT_PATH?.trim();

if (getApps().length === 0) {
  const credential = serviceAccountPath
    ? cert(JSON.parse(fs.readFileSync(path.resolve(serviceAccountPath), 'utf8')))
    : applicationDefault();
  initializeApp({ credential, projectId });
}

const db = getFirestore(databaseId === '(default)' ? undefined : databaseId);
db.settings({ ignoreUndefinedProperties: true });

function mapOrgId(value) {
  if (!value || typeof value !== 'string') return value;
  return LEGACY_TO_CANONICAL[value.trim()] || value.trim();
}

async function findSourceSlug(fromSlugs) {
  for (const slug of fromSlugs) {
    const snap = await db.collection('organizations').doc(slug).get();
    if (snap.exists) return { slug, data: snap.data() };
  }
  return null;
}

async function copySubcollection(sourceOrgId, targetOrgId, collectionName) {
  const sourceRef = db.collection('organizations').doc(sourceOrgId).collection(collectionName);
  const targetRef = db.collection('organizations').doc(targetOrgId).collection(collectionName);
  const sourceSnap = await sourceRef.get();

  let copied = 0;
  let skipped = 0;
  let batch = db.batch();
  let batchCount = 0;

  for (const sourceDoc of sourceSnap.docs) {
    const targetDocRef = targetRef.doc(sourceDoc.id);
    const targetSnap = await targetDocRef.get();

    if (targetSnap.exists && !overwrite) {
      skipped += 1;
      continue;
    }

    copied += 1;
    if (shouldWrite) {
      batch.set(
        targetDocRef,
        {
          ...sourceDoc.data(),
          organizationId: targetOrgId,
          _tenantMigration: {
            fromOrgId: sourceOrgId,
            toOrgId: targetOrgId,
            migratedAt: FieldValue.serverTimestamp(),
            migrationScript: 'migrate-organization-slugs-v1'
          }
        },
        { merge: true }
      );
      batchCount += 1;
      if (batchCount >= 400) {
        await batch.commit();
        batch = db.batch();
        batchCount = 0;
      }
    }
  }

  if (shouldWrite && batchCount > 0) {
    await batch.commit();
  }

  return { collection: collectionName, total: sourceSnap.size, copied, skipped };
}

async function migrateProgram(row) {
  const source = await findSourceSlug(row.fromSlugs);
  const targetRef = db.collection('organizations').doc(row.toSlug);
  const targetSnap = await targetRef.get();

  const basePayload = {
    organizationId: row.toSlug,
    organizationName: row.organizationName,
    organizationType: row.organizationType,
    status: 'active',
    subscriptionPlan: source?.data?.subscriptionPlan || 'Enterprise',
    allowedModules: source?.data?.allowedModules || DEFAULT_ALLOWED_MODULES,
    programId: row.programId,
    branding: {
      ...(source?.data?.branding || {}),
      primaryColor: row.primaryColor,
      organizationNameAr: row.organizationName,
      descriptionAr: `منصة إدارة المستفيدين والمساعدات — ${row.organizationName}`
    },
    updatedAt: new Date().toISOString(),
    ...(source?.data?.createdAt ? { createdAt: source.data.createdAt } : { createdAt: new Date().toISOString() })
  };

  const subResults = [];
  if (source && source.slug !== row.toSlug) {
    for (const coll of SUBCOLLECTIONS) {
      subResults.push(await copySubcollection(source.slug, row.toSlug, coll));
    }
  }

  let orgAction = 'seed-only';
  if (source || !targetSnap.exists || overwrite) {
    orgAction = source ? 'migrated' : targetSnap.exists ? 'updated-metadata' : 'created';
    if (shouldWrite) {
      await targetRef.set(basePayload, { merge: !overwrite });
    }
  }

  if (source && source.slug !== row.toSlug && shouldWrite) {
    await db.collection('organizations').doc(source.slug).set(
      {
        status: 'migrated',
        migratedTo: row.toSlug,
        migratedAt: FieldValue.serverTimestamp(),
        organizationName: `[مُرحّل] ${source.data?.organizationName || source.slug}`,
        redirectOrganizationId: row.toSlug
      },
      { merge: true }
    );
  }

  return {
    programId: row.programId,
    toSlug: row.toSlug,
    sourceSlug: source?.slug || null,
    orgAction,
    subResults
  };
}

async function migrateUsers() {
  const usersSnap = await db.collection('users').get();
  let updated = 0;

  for (const userDoc of usersSnap.docs) {
    const data = userDoc.data();
    const patch = {};

    const mappedOrg = mapOrgId(data.organizationId);
    if (mappedOrg && mappedOrg !== data.organizationId) {
      patch.organizationId = mappedOrg;
    }

    if (Array.isArray(data.accessibleOrganizations)) {
      const mapped = [...new Set(data.accessibleOrganizations.map(mapOrgId).filter(Boolean))];
      if (JSON.stringify(mapped) !== JSON.stringify(data.accessibleOrganizations)) {
        patch.accessibleOrganizations = mapped;
      }
    }

    if (Object.keys(patch).length === 0) continue;
    updated += 1;
    if (shouldWrite) {
      await userDoc.ref.set(patch, { merge: true });
    }
  }

  return { usersScanned: usersSnap.size, usersUpdated: updated };
}

console.log(`Organization slug migration — ${shouldWrite ? 'WRITE' : 'DRY-RUN'} mode`);
console.log(`Project: ${projectId} | Database: ${databaseId}`);
console.log(`Overwrite existing target docs: ${overwrite}\n`);

const programResults = [];
for (const row of PROGRAM_MIGRATIONS) {
  programResults.push(await migrateProgram(row));
}

const userResults = await migrateUsers();

console.log('\n=== Organization documents ===');
for (const result of programResults) {
  console.log(`\n[${result.programId}] → ${result.toSlug}`);
  console.log(`  source: ${result.sourceSlug || '(none — metadata seed only)'}`);
  console.log(`  action: ${result.orgAction}`);
  if (result.subResults.length) {
    console.table(result.subResults);
  }
}

console.log('\n=== Users ===');
console.table(userResults);

if (!shouldWrite) {
  console.log('\nDry-run complete. Re-run with --write to apply changes.');
  console.log('After write: npm run sync:auth-claims');
} else {
  console.log('\nMigration applied. Run: npm run sync:auth-claims');
}
