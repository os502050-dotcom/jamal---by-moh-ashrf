export interface Permission {
  id: string; // e.g., 'view_beneficiaries'
  name: string; // e.g., 'عرض المستفيدين'
  description: string; // Detailed description of what this permission allows
  category: 'beneficiaries' | 'finance' | 'aid_requests' | 'reports' | 'campaigns' | 'users' | 'system';
}

export interface Role {
  id: string; // e.g., 'admin', 'data_entry', 'board_member'
  name: string; // Human readable name
  description: string; // Purpose of the role
  permissions: string[]; // List of permission IDs
  createdAt: string; // ISO string or Firestore timestamp
  createdBy: string; // UID of user who created/modified this role
}

export interface User {
  uid: string;
  fullName: string;
  email: string;
  roleId: string; // Foreign key referencing Role.id
  permissions: string[]; // Direct granular permissions that override/extend role privileges
  department?: string; // e.g., 'Finance', 'Social Work', 'Management'
  approvalLevel?: number; // Level of authorization (e.g., 1, 2, 3) for financial sign-offs
  isActive: boolean;
  createdAt: string;
  lastLogin?: string;
  createdBy?: string;
}

export interface AuditLog {
  id: string;
  userId: string;
  userEmail: string;
  userFullName: string;
  action: string; // e.g., 'UPDATE_BENEFICIARY', 'APPROVE_AID'
  details: string; // Human readable log entry description
  changedData?: Record<string, any>; // Snapshot of changes (before/after or delta payload)
  ip?: string;
  userAgent?: string;
  timestamp: string; // ISO 8601 string or Firestore timestamp
}
