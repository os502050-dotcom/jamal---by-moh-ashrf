import { db } from '../firebase';
import {
  collection,
  getDocs,
  doc,
  setDoc,
  getDoc,
  writeBatch,
  query,
  limit
} from 'firebase/firestore';
import {
  ORGANIZATION_SEED_SPECS,
  PRIMARY_PROGRAM,
  normalizeOrganizationId
} from '../modules/admin/config/programsConfig';
import { isSystemAdminRole } from '../constants/roles';

const DEFAULT_ORG_ID = PRIMARY_PROGRAM.organizationId;

export async function checkAndMigrateData() {
  try {
    console.log('Starting Multi-Tenant Migration check...');

    // 1. Ensure canonical organization documents exist (Jamal Al-Khair programs)
    for (const spec of ORGANIZATION_SEED_SPECS) {
      const orgDocRef = doc(db, 'organizations', spec.organizationId);
      const orgSnap = await getDoc(orgDocRef);
      if (!orgSnap.exists()) {
        console.log(`Creating organization: ${spec.organizationId}`);
        await setDoc(orgDocRef, {
          organizationId: spec.organizationId,
          organizationName: spec.organizationName,
          organizationType: spec.organizationType,
          status: 'active',
          createdAt: new Date().toISOString(),
          subscriptionPlan: 'Enterprise',
          allowedModules: [
            'beneficiaries',
            'aidRequests',
            'budgets',
            'seasonal',
            'staff',
            'documents',
            'settings',
            'board',
            'activityLogs'
          ],
          branding: spec.branding
        });
      }
    }

    // 2. Migrate Root Users (normalize legacy slugs + multi-tenant fields)
    const usersSnap = await getDocs(collection(db, 'users'));
    const batchUsers = writeBatch(db);
    let updatedUsersCount = 0;

    usersSnap.forEach(userDoc => {
      const data = userDoc.data();
      let needsUpdate = false;
      const updatePayload: Record<string, unknown> = {};

      const isSystemAdmin = data.isSuperAdmin === true || isSystemAdminRole(data.role);
      const normalizedOrgId = normalizeOrganizationId(data.organizationId) || DEFAULT_ORG_ID;

      if (data.organizationId !== normalizedOrgId) {
        updatePayload.organizationId = normalizedOrgId;
        needsUpdate = true;
      }
      if (!data.organizationId) {
        updatePayload.organizationId = DEFAULT_ORG_ID;
        needsUpdate = true;
      }
      if (!data.branchId) {
        updatePayload.branchId = 'main_branch';
        needsUpdate = true;
      }
      if (Array.isArray(data.accessibleOrganizations)) {
        const mapped = [
          ...new Set(
            data.accessibleOrganizations
              .map((id: string) => normalizeOrganizationId(id))
              .filter(Boolean)
          )
        ] as string[];
        if (JSON.stringify(mapped) !== JSON.stringify(data.accessibleOrganizations)) {
          updatePayload.accessibleOrganizations = mapped;
          needsUpdate = true;
        }
      }
      if (isSystemAdmin && !data.isSuperAdmin) {
        updatePayload.isSuperAdmin = true;
        updatePayload.accessibleOrganizations = ORGANIZATION_SEED_SPECS.map(s => s.organizationId);
        needsUpdate = true;
      }

      if (needsUpdate) {
        batchUsers.update(doc(db, 'users', userDoc.id), updatePayload);
        updatedUsersCount++;
      }
    });

    if (updatedUsersCount > 0) {
      await batchUsers.commit();
      console.log(`Updated ${updatedUsersCount} users with multi-tenant fields.`);
    }

    // 3. Migrate Collection Data (Root to Subcollection) — primary org only
    const collectionsToMigrate = [
      'beneficiaries',
      'aidRequests',
      'budgets',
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
      'boardMembers'
    ];

    for (const collName of collectionsToMigrate) {
      try {
        const subCollRef = collection(db, 'organizations', DEFAULT_ORG_ID, collName);
        const subCollSnap = await getDocs(query(subCollRef, limit(1)));

        if (subCollSnap.empty) {
          console.log(`Migrating root collection '${collName}' to organization subcollection...`);
          const rootCollRef = collection(db, collName);
          const rootSnap = await getDocs(rootCollRef);

          if (!rootSnap.empty) {
            const rootDocs = rootSnap.docs;
            const chunkSize = 400;
            for (let i = 0; i < rootDocs.length; i += chunkSize) {
              const chunk = rootDocs.slice(i, i + chunkSize);
              const batch = writeBatch(db);

              chunk.forEach(d => {
                const targetDocRef = doc(db, 'organizations', DEFAULT_ORG_ID, collName, d.id);
                batch.set(targetDocRef, {
                  ...d.data(),
                  organizationId: DEFAULT_ORG_ID
                });
              });
              await batch.commit();
            }
            console.log(
              `Migrated ${rootDocs.length} documents from root '${collName}' to organization`
            );
          }
        } else {
          console.log(`Subcollection '${collName}' already has data; skipping migration.`);
        }
      } catch (colError) {
        console.warn(`Failed to migrate collection '${collName}':`, colError);
      }
    }

    console.log('Multi-Tenant Migration completed successfully!');
    return true;
  } catch (error) {
    console.error('Migration failed:', error);
    return false;
  }
}
