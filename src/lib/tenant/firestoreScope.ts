import { collection as firestoreCollection, doc as firestoreDoc } from 'firebase/firestore';
import { db } from '../../firebase';
import { TenantGuard } from '../security/TenantGuard';
import { getActiveOrgId } from './orgContext';

const GLOBAL_COLLECTIONS = new Set(['users', 'organizations', 'systemConfig']);

export const collection = (_database: unknown, collName: string) => {
  if (GLOBAL_COLLECTIONS.has(collName)) {
    return firestoreCollection(db, collName);
  }

  const orgId = getActiveOrgId();
  if (!orgId) {
    throw new Error('organizationId is required for tenant-scoped collection access.');
  }
  const targetPath = `organizations/${orgId}/${collName}`;
  TenantGuard.validatePath(targetPath, orgId);
  return firestoreCollection(db, 'organizations', orgId, collName);
};

export const doc = (arg1: any, arg2?: string, arg3?: string) => {
  if (arg2 === undefined && arg3 === undefined) {
    return firestoreDoc(arg1);
  }

  const collName = arg2!;
  const id = arg3!;

  if (GLOBAL_COLLECTIONS.has(collName)) {
    return firestoreDoc(db, collName, id);
  }

  const orgId = getActiveOrgId();
  if (!orgId) {
    throw new Error('organizationId is required for tenant-scoped document access.');
  }
  const targetPath = `organizations/${orgId}/${collName}/${id}`;
  TenantGuard.validatePath(targetPath, orgId);
  return firestoreDoc(db, 'organizations', orgId, collName, id);
};
