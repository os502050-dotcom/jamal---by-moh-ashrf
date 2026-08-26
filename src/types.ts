import { UserRole } from './constants/roles';
export { UserRole };

export type UserStatus = 'Pending' | 'Approved' | 'Rejected';

export interface User {
  uid: string;
  name: string;
  username?: string;
  email: string;
  phone?: string;
  role: UserRole;
  status: UserStatus;
  createdAt: string;
  /** @deprecated use personalSignature — kept for backward compatibility */
  signature?: string;
  personalSignature?: string;
  signatureType?: 'typed' | 'drawn' | 'image' | 'none';
  signatureImageUrl?: string;
  signatureStoragePath?: string;
  signatureSetupCompletedAt?: string;
  permissions?: string[]; // List of specific permission strings
  organizationId?: string;
  branchId?: string;
  organizationRole?: string;
  isSuperAdmin?: boolean;
  accessibleOrganizations?: string[];
}

export interface Organization {
  organizationId: string;
  organizationName: string;
  organizationType: string;
  logo?: string;
  branding?: {
    primaryColor?: 'emerald' | 'professional' | 'warm' | 'indigo';
    logoUrl?: string;
    organizationNameAr?: string;
    descriptionAr?: string;
    sidebarBg?: string;
    primaryHex?: string;
  };
  status: 'active' | 'suspended' | 'migrated';
  migratedTo?: string;
  redirectOrganizationId?: string;
  settings?: {
    allowSelfRegistration?: boolean;
    defaultRole?: string;
  };
  createdAt: string;
  subscriptionPlan: 'Free' | 'Basic' | 'Premium' | 'Enterprise';
  allowedModules: string[];
}


export const PERMISSIONS = {
  MANAGE_USERS: 'manage_users',
  VIEW_BENEFICIARIES: 'view_beneficiaries',
  EDIT_BENEFICIARIES: 'edit_beneficiaries',
  DELETE_BENEFICIARIES: 'delete_beneficiaries',
  CREATE_AID_REQUESTS: 'create_aid_requests',
  DELETE_AID_REQUESTS: 'delete_aid_requests',
  APPROVE_INSPECTION: 'approve_inspection',
  APPROVE_FINANCE: 'approve_finance',
  MANAGE_BUDGET: 'manage_budget',
  MANAGE_FINANCE: 'manage_finance',
  MANAGE_PAYROLL: 'manage_payroll',
  VIEW_REPORTS: 'view_reports',
  MANAGE_DOCUMENTS: 'manage_documents',
  MANAGE_MEETINGS: 'manage_meetings',
  SEND_MESSAGES: 'send_messages',
  VIEW_SECRET_CASES: 'view_secret_cases',
  BENEFICIARIES_VIEW: 'beneficiaries:view',
  BENEFICIARIES_CREATE: 'beneficiaries:create',
  BENEFICIARIES_EDIT: 'beneficiaries:edit',
  BENEFICIARIES_DELETE: 'beneficiaries:delete',
  BENEFICIARIES_PRINT: 'beneficiaries:print',
  BENEFICIARIES_EXPORT: 'beneficiaries:export',
  REQUESTS_VIEW: 'requests:view',
  REQUESTS_CREATE: 'requests:create',
  REQUESTS_EDIT: 'requests:edit',
  REQUESTS_DELETE: 'requests:delete',
  REQUESTS_APPROVE: 'requests:approve',
  REQUESTS_PRINT: 'requests:print',
  REQUESTS_EXPORT: 'requests:export',
  BUDGET_VIEW: 'budget:view',
  BUDGET_CREATE: 'budget:create',
  BUDGET_EDIT: 'budget:edit',
  BUDGET_DELETE: 'budget:delete',
  BUDGET_APPROVE: 'budget:approve',
  BUDGET_PRINT: 'budget:print',
  BUDGET_EXPORT: 'budget:export',
  REPORTS_VIEW: 'reports:view',
  REPORTS_PRINT: 'reports:print',
  REPORTS_EXPORT: 'reports:export',
  ADMIN_VIEW: 'admin:view',
  ADMIN_CREATE: 'admin:create',
  ADMIN_EDIT: 'admin:edit',
  ADMIN_DELETE: 'admin:delete',
  ADMIN_APPROVE: 'admin:approve',
  USERS_VIEW: 'users:view',
  USERS_CREATE: 'users:create',
  USERS_EDIT: 'users:edit',
  USERS_DELETE: 'users:delete',
  USERS_APPROVE: 'users:approve',
  USERS_EXPORT: 'users:export',
  DOCUMENTS_VIEW: 'documents:view',
  DOCUMENTS_CREATE: 'documents:create',
  DOCUMENTS_EDIT: 'documents:edit',
  DOCUMENTS_DELETE: 'documents:delete',
  DOCUMENTS_PRINT: 'documents:print',
  DOCUMENTS_EXPORT: 'documents:export',
  BOARD_VIEW: 'board:view',
  BOARD_CREATE: 'board:create',
  BOARD_EDIT: 'board:edit',
  BOARD_DELETE: 'board:delete',
  BOARD_APPROVE: 'board:approve',
  BOARD_PRINT: 'board:print',
  BOARD_EXPORT: 'board:export',
  MEETINGS_VIEW: 'meetings:view',
  MEETINGS_CREATE: 'meetings:create',
  MEETINGS_EDIT: 'meetings:edit',
  MEETINGS_DELETE: 'meetings:delete',
  MEETINGS_APPROVE: 'meetings:approve',
  MEETINGS_PRINT: 'meetings:print',
  MEETINGS_EXPORT: 'meetings:export',
  SEASONS_VIEW: 'seasons:view',
  SEASONS_CREATE: 'seasons:create',
  SEASONS_EDIT: 'seasons:edit',
  SEASONS_DELETE: 'seasons:delete',
  SEASONS_APPROVE: 'seasons:approve',
  SEASONS_PRINT: 'seasons:print',
  SEASONS_EXPORT: 'seasons:export',
  ADMIN_STRUCTURE_VIEW: 'adminStructure:view',
  ADMIN_STRUCTURE_CREATE: 'adminStructure:create',
  ADMIN_STRUCTURE_EDIT: 'adminStructure:edit',
  ADMIN_STRUCTURE_DELETE: 'adminStructure:delete',
  ADMIN_STRUCTURE_APPROVE: 'adminStructure:approve',
  ADMIN_STRUCTURE_PRINT: 'adminStructure:print',
  ADMIN_STRUCTURE_EXPORT: 'adminStructure:export',
  SETTINGS_VIEW: 'settings:view',
  SETTINGS_EDIT: 'settings:edit',
  AUDIT_LOGS_VIEW: 'auditLogs:view',
  AUDIT_LOGS_EXPORT: 'auditLogs:export',
  NOTIFICATIONS_VIEW: 'notifications:view',
  NOTIFICATIONS_CREATE: 'notifications:create',
  NOTIFICATIONS_EDIT: 'notifications:edit'
} as const;

export interface Beneficiary {
  id: string;
  beneficiaryCode: string;
  fullName: string;
  nationalId: string;
  birthDate: string;
  age: number;
  gender: 'ذكر' | 'أنثى';
  maritalStatus: string;
  qualification: string;
  profession: string;
  workplace: string;
  phone: string;
  address: string;
  province: string;
  city: string;
  neighborhood: string;
  familyPosition: string;
  street: string;
  headOfFamilyName: string;
  headOfFamilyStatus: string;
  familyMembers: number;
  childrenCount: number;
  incomeSource: string;
  totalFamilyIncome: number;
  housingType: string;
  rentValue: number;
  roomsCount: number;
  housingCondition: string;
  hasElectricity: boolean;
  hasWater: boolean;
  hasSewage: boolean;
  needsRestoration: boolean;
  notes: string;
  idCardImage?: string;
  attachments?: {
    name: string;
    url: string;
    category?: string;
    pendingUpload?: boolean;
    uploadError?: string | null;
    storagePath?: string;
    contentType?: string;
  }[];
  createdBy: string;
  createdAt: string;
  applicationDate: string;
  registeredBy: string;
  isSecret?: boolean;
  referredBy?: string;
  updatedAt?: string;
  updatedBy?: string;
  updatedByName?: string;
  status?: string; // 'جديد' | 'قيد المراجعة' | 'معاد للباحث' | 'بانتظار الاستكمال' | 'اعتماد إداري' | 'اعتماد مالي' | 'مؤجل ماليًا' | 'تم الصرف' | 'مغلق' | 'مؤرشف'
  subStatus?: string;
  timeline?: CaseTimelineEvent[];
}

export interface CaseTimelineEvent {
  id: string;
  fromStatus: string;
  toStatus: string;
  fromSubStatus?: string;
  toSubStatus?: string;
  updatedBy: string;
  updatedByName: string;
  notes?: string;
  timestamp: string;
}

export enum AidStatus {
  New = 'New',
  Draft = 'Draft',
  Pending = 'Pending',
  DataReview = 'DataReview',
  UnderReview = 'UnderReview',
  FieldVisit = 'FieldVisit',
  Inspection = 'Inspection',
  AdminApproval = 'AdminApproval',
  FinancialApproval = 'FinancialApproval',
  Finance = 'Finance',
  Approved = 'Approved',
  Disbursement = 'Disbursement',
  Rejected = 'Rejected',
  Paid = 'Paid',
  Closed = 'Closed',
  Reserved = 'Reserved'
}

export interface ApprovalInfo {
  userId: string;
  userName: string;
  timestamp: string;
  signature: string;
}

export interface AidItem {
  type: string;
  /** @deprecated استخدم requestedValuePiasters */
  requestedValue?: number;
  requestedValuePiasters?: number;
  caseDescription: string;
  /** @deprecated استخدم approvedValuePiasters */
  approvedValue?: number;
  approvedValuePiasters?: number;
  programAxis?: string;
}

export interface AidRequest {
  id: string;
  beneficiaryId: string;
  aidItems: AidItem[];
  aidCategory: string; // For compatibility: join of aidItems types
  requestedAmount: number; // مجموع requestedValuePiasters (بالقروش) للتوافق مع الاستعلامات السريعة
  description: string; // For compatibility: join of descriptions
  attachments?: { name: string, url: string, category?: string }[];
  status: AidStatus;
  createdBy: string;
  createdAt: string;
  committeeDecision: string;
  paymentMethod: string;
  decisionDate: string;
  approvedAt?: string;
  committeeNotes: string;
  inspectionApproval?: ApprovalInfo;
  financeApproval?: ApprovalInfo;
  adminApproval?: ApprovalInfo;
  paidBy?: string;
  paidAt?: string;
  closedBy?: string;
  closedAt?: string;
  rejectedBy?: string;
  rejectedAt?: string;
  timeline?: RequestTimelineEvent[];
  /** مفتاح منع تكرار الاعتماد (Idempotency) */
  approvalIdempotencyKey?: string;
  /** رقم تسلسلي لأمر الصرف — غير قابل للتعديل */
  disbursementSerial?: string;
  /** هاش أمني لسجل الصرف (Append-Only) */
  disbursementHash?: string;
  /** سجل انتقالات الدورة المستندية */
  workflowHistory?: Array<{
    id: string;
    requestId: string;
    fromStatus: AidStatus;
    toStatus: AidStatus;
    actorId: string;
    actorName: string;
    actorRole: UserRole;
    timestamp: string;
    comments?: string;
    amount: number;
  }>;
}

export interface RequestTimelineEvent {
  id: string;
  requestId: string;
  fromStatus: AidStatus | string;
  toStatus: AidStatus | string;
  action: string;
  actorId: string;
  actorName: string;
  actorRole?: string;
  notes?: string;
  timestamp: string;
}

export interface Meeting {
  id: string;
  title: string;
  date: string;
  time: string;
  link?: string;
  meetingDate?: string;
  startTime?: string;
  endTime?: string;
  location?: string;
  attendees?: string[];
  agendaItems?: string[];
  minutesText?: string;
  /** PDF minutes uploaded to org storage */
  minutesPdfUrl?: string;
  minutesPdfPath?: string;
  minutesPdfFileName?: string;
  meetingNumber?: string;
  decisions?: string[];
  actionItems?: MeetingActionItem[];
  attachments?: DocAsset[];
  status?: 'scheduled' | 'held' | 'minutes_approved' | 'cancelled';
  updatedAt?: string;
  updatedBy?: string;
  organizationId?: string;
  createdBy: string;
  createdAt: string;
}

export interface MeetingActionItem {
  id: string;
  title: string;
  description?: string;
  assignedToUserId?: string;
  assignedToUserName?: string;
  dueDate?: string;
  status: 'not_started' | 'in_progress' | 'completed' | 'late' | 'cancelled';
  progressPercentage: number;
  relatedDecisionId?: string;
  notes?: string;
  createdAt?: string;
  createdBy?: string;
  updatedAt?: string;
  updatedBy?: string;
}

export interface ActivityLog {
  id: string;
  userId: string;
  action: string;
  details: string;
  timestamp: string;
  operationType?: 'create' | 'update' | 'delete' | 'approve' | 'reject' | 'print' | 'export' | 'login' | 'permission_change' | 'status_change' | 'override_duplicate_warning';
  module?: string;
  relatedEntityId?: string;
  relatedEntityPath?: string;
  severity?: 'low' | 'medium' | 'high' | 'critical';
  deviceInfo?: string;
  metadata?: any;
  oldValue?: any;
  newValue?: any;
}

export interface Notification {
  id: string;
  recipientId?: string; // Specific user
  recipientRole?: UserRole; // Or all users with this role
  targetUserId?: string;
  targetRole?: UserRole | string;
  title: string;
  message: string;
  type?: 'decision_due_soon' | 'decision_overdue' | 'action_overdue' | 'request_needs_approval' | 'budget_near_limit' | 'budget_exceeded' | 'ocr_failed' | 'sensitive_operation' | string;
  severity?: 'low' | 'medium' | 'high' | 'critical';
  relatedModule?: string;
  relatedEntityId?: string;
  relatedEntityPath?: string;
  isRead?: boolean;
  createdBy?: string;
  data?: any;
  readBy: string[]; // List of user UIDs who read it
  createdAt: string;
}

export interface BudgetEntry {
  id: string;
  year: number;
  category: 'Collection' | 'Expense' | 'Payment';
  type: string; // e.g., 'Subscriptions', 'Rent', 'Wages'
  programAxis?: string; // Aid category axis
  description: string;
  /** @deprecated استخدم amountPiasters — القيمة المخزنة بالقروش */
  amount?: number;
  amountPiasters: number;
  date: string;
  uploadedBy: string;
  uploadedByName: string;
  isReserved?: boolean; // For "Under Study" or planned funds
  isIndependent?: boolean; // For standalone project management
  /** @deprecated استخدم estimatedAmountPiasters */
  estimatedAmount?: number;
  estimatedAmountPiasters?: number;
  estimatePeriod?: string;
  estimateNotes?: string;
  warningLevel?: 'none' | 'near_limit' | 'exceeded';
  linkedStaffId?: string;
  linkedStaffPaymentId?: string;
}

export interface BudgetEstimate {
  id: string;
  organizationId?: string;
  fiscalYear: number;
  period?: string;
  itemName: string;
  itemType: 'Collection' | 'Expense' | 'Payment';
  amount: number;
  notes?: string;
  approvalDate?: string;
  approvedBy?: string;
  approvedByName?: string;
  approvedAt?: string;
  status?: 'draft' | 'approved';
  createdAt: string;
  createdBy: string;
  createdByName?: string;
  updatedAt?: string;
  updatedBy?: string;
  updatedByName?: string;
}

export interface InternalMessage {
  id: string;
  senderId: string;
  senderName: string;
  recipientId: string;
  recipientName: string;
  subject: string;
  body: string;
  timestamp: number; // For Firestore sorting consistency
  read: boolean;
  deletedBySender: boolean;
  deletedByRecipient: boolean;
}

export interface DocAsset {
  id: string;
  name: string;
  category: string; // 'policy-law' | 'policy-statute' | 'policy-minutes' etc.
  content: string; // Base64 content or link
  fileType: string;
  uploadedBy: string;
  uploadedByName: string;
  uploadedAt: string;
  size: number;
  title?: string;
  documentType?: 'قرارات' | 'لوائح' | 'عقود' | 'محاضر' | 'مكاتبات' | 'مستندات مستفيدين' | 'مستندات مالية' | 'أخرى';
  documentDate?: string;
  issuer?: string;
  keywords?: string[];
  description?: string;
  fileUrl?: string;
  fileName?: string;
  linkedBeneficiaryId?: string;
  linkedRequestId?: string;
  linkedMeetingId?: string;
  linkedDecisionId?: string;
  searchableText?: string;
  ocrStatus?: 'pending' | 'processing' | 'completed' | 'failed' | 'not_supported' | 'processed' | 'not_configured';
  ocrUpdatedAt?: string;
}

export interface SystemConfig {
  isLocked: boolean;
  lockedMessage: string;
  updatedBy: string;
  updatedAt: string;
}

export interface BoardMember {
  id: string;
  name: string;
  position: string;
  order: number;
  bio?: string;
  joinedAt?: string;
  committees?: string[];
  contact?: string;
  membershipStatus?: 'active' | 'inactive' | 'suspended';
  photoUrl?: string;
  photoStoragePath?: string;
  linkedUserId?: string;
  personalSignature?: string;
  signatureType?: 'typed' | 'drawn' | 'image' | 'none';
  signatureImageUrl?: string;
  signatureStoragePath?: string;
}

export interface BoardDecision {
  id: string;
  decisionNumber: string;
  decisionDate: string;
  title?: string;
  decisionText: string;
  category?: string;
  priority?: 'low' | 'medium' | 'high' | 'critical';
  responsiblePerson?: string;
  responsibleUserId?: string;
  responsibleUserName?: string;
  dueDate: string;
  progress?: number;
  progressPercentage?: number;
  status: 'not_started' | 'in_progress' | 'completed' | 'late' | 'cancelled';
  relatedMeetingId?: string;
  relatedDocuments?: DocAsset[];
  attachments?: DocAsset[];
  acknowledgedStatus?: 'pending' | 'acknowledged';
  acknowledgedAt?: string;
  acknowledgedBy?: string;
  acknowledgedByName?: string;
  acknowledgmentNotes?: string;
  notes?: string;
  organizationId?: string;
  createdAt: string;
  updatedAt?: string;
  createdBy: string;
  updatedBy?: string;
}

export interface ContactInfo {
  address: string;
  phone: string;
  email: string;
  workingHours?: string;
  locationLink?: string;
}

export interface EligibilityCriterion {
  id: string;
  axisId: string;
  text: string;
  order: number;
}

export interface EligibilityAxis {
  id: string;
  title: string;
  order: number;
}

export interface StaffMember {
  id: string;
  name: string;
  position: string;
  nationalId: string;
  phone: string;
  /** @deprecated استخدم salaryPiasters */
  salary?: number;
  salaryPiasters: number;
  isActive: boolean;
  createdAt: string;
  photoUrl?: string;
  photoStoragePath?: string;
  linkedUserId?: string;
  personalSignature?: string;
  signatureType?: 'typed' | 'drawn' | 'image' | 'none';
  signatureImageUrl?: string;
  signatureStoragePath?: string;
}

export interface StaffPayment {
  id: string;
  staffId: string;
  staffName: string;
  /** @deprecated استخدم amountPiasters */
  amount?: number;
  amountPiasters: number;
  month: number;
  year: number;
  paymentDate: string;
  type: 'Salary' | 'Bonus' | 'Reward' | 'Other';
  notes: string;
  /** Unified lifecycle: draft → approved → paid → voided */
  status?: 'draft' | 'approved' | 'paid' | 'voided';
  createdBy: string;
  createdByName: string;
  createdAt: string;
  organizationId?: string;
}

export interface AdhaBudgetEntry {
  id: string;
  category: 'Collection' | 'Expense' | 'Payment';
  type: string;
  description: string;
  amount: number;
  date: string;
  uploadedBy: string;
  uploadedByName: string;
  year: number;
}

export interface RamadanBudgetEntry {
  id: string;
  category: 'Collection' | 'Expense' | 'Payment';
  type: string;
  description: string;
  amount: number;
  date: string;
  uploadedBy: string;
  uploadedByName: string;
  year: number;
}

export interface AdhaBeneficiary {
  id: string;
  fullName: string;
  nationalId?: string;
  phone?: string;
  region: string;
  shares: number; // Number of meat shares or quantity
  status: 'Pending' | 'Received' | 'Cancelled';
  notes?: string;
  createdAt: string;
  createdBy: string;
  createdByName: string;
}

export interface RamadanBeneficiary {
  id: string;
  fullName: string;
  nationalId?: string;
  phone?: string;
  region: string;
  shares: number; // Number of meat shares or quantity
  status: 'Pending' | 'Received' | 'Cancelled';
  notes?: string;
  createdAt: string;
  createdBy: string;
  createdByName: string;
}

export interface WinterBeneficiary {
  id: string;
  fullName: string;
  nationalId?: string;
  phone?: string;
  region: string;
  shares: number; // Number of winter aid units
  status: 'Pending' | 'Received' | 'Cancelled';
  notes?: string;
  createdAt: string;
  createdBy: string;
  createdByName: string;
}

export interface WinterBudgetEntry {
  id: string;
  category: 'Collection' | 'Expense' | 'Payment';
  type: string;
  description: string;
  amount: number;
  date: string;
  uploadedBy: string;
  uploadedByName: string;
  year: number;
}

export interface EducationBeneficiary {
  id: string;
  fullName: string;
  nationalId?: string;
  phone?: string;
  region: string;
  shares: number; // Number of support units / shares
  status: 'Pending' | 'Received' | 'Cancelled';
  notes?: string;
  createdAt: string;
  createdBy: string;
  createdByName: string;
}

export interface EducationBudgetEntry {
  id: string;
  category: 'Collection' | 'Expense' | 'Payment';
  type: string;
  description: string;
  amount: number;
  date: string;
  uploadedBy: string;
  uploadedByName: string;
  year: number;
}

/** Program axes retired from the system (hidden from policy UI and registration). */
export const REMOVED_PROGRAM_AXES = [
  'شهر رمضان',
  'عيد الفطر',
  'موسم عيد الأضحى',
  'إعانة الشتاء',
  'التعليم'
] as const;

export type RemovedProgramAxis = (typeof REMOVED_PROGRAM_AXES)[number];

export const AID_CATEGORIES = [
  'المشاريع الصغيرة',
  'الغارمين والغارمات',
  'العلاج والحالات الصحية',
  'الدخل الثابت',
  'دعم الزواج',
  'تهيئة المسكن'
];
