import * as React from 'react';
import { AidRequest, Beneficiary, User } from '../../../types';
import { RoleManager } from '../../../services/governance/RoleManager';
import { offlineStorage } from '../../../services/OfflineStorage';
import { getBrandedOrganizationName } from '../../../config/branding';

export type SyncRequestToBudget = (requestId: string, requestData: any, userData: any, benName: string, organizationId?: string) => Promise<void>;

export type RequestDetailsModalComponent = React.ComponentType<{
  request: AidRequest;
  beneficiary: Beneficiary | undefined;
  onClose: () => void;
  user: User;
  onEdit?: () => void;
  syncRequestToBudget: SyncRequestToBudget;
}>;

export type EditRequestModalComponent = React.ComponentType<{
  request: AidRequest;
  onClose: () => void;
  user: User;
  beneficiaries: Beneficiary[];
  syncRequestToBudget: SyncRequestToBudget;
}>;

export const requireOrganizationId = (...candidates: Array<string | null | undefined>) => {
  const organizationId = candidates.find(value => typeof value === 'string' && value.trim().length > 0)?.trim();
  if (!organizationId) {
    throw new Error('organizationId is required for this write operation.');
  }
  return organizationId;
};

export const hasPermission = (user: User, permission: string): boolean => {
  return RoleManager.hasPermission(user.role, permission, user.permissions);
};

export const getOrganizationDisplayName = (orgId?: string | null) => {
  return getBrandedOrganizationName(orgId);
};

export const fileToDataUrl = (file: File): Promise<string> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(reader.result as string);
    reader.onerror = () => reject(new Error('تعذرت معالجة الملف'));
    reader.readAsDataURL(file);
  });
};

export const createPendingAttachment = async (
  file: File,
  category: string,
  storagePath: string,
  entityType: 'beneficiary' | 'aidRequest',
  entityId: string,
  organizationId: string,
  fieldPath: string,
  reason = 'storage_unavailable'
) => {
  const contentType = file.type || 'application/octet-stream';
  await offlineStorage.savePendingUpload({
    id: `${entityType}:${entityId}:${storagePath}`,
    entityType,
    entityId,
    organizationId,
    fieldPath,
    fileName: file.name,
    category,
    storagePath,
    contentType,
    size: file.size,
    lastModified: file.lastModified,
    dataUrl: await fileToDataUrl(file),
    lastError: reason
  });

  return {
    name: file.name,
    url: '',
    category,
    pendingUpload: true,
    storagePath,
    contentType,
    size: file.size,
    lastModified: file.lastModified,
    uploadError: reason
  };
};
