import type {
  JournalReferenceCollection,
  JournalTransactionType,
  StaffPaymentStatus
} from '../../../shared/api-types';

export type AccountType = 'asset' | 'liability' | 'equity' | 'revenue' | 'expense';

export interface ChartOfAccount {
  code: string; // e.g., '101001' for cash, '501002' for Ramadan Aid Expense
  nameAr: string; // Arabic name
  nameEn: string; // English name
  type: AccountType;
  normalBalance: 'debit' | 'credit';
  parentCode?: string; // For hierarchical levels
  isActive: boolean;
}

export interface CostCenter {
  id: string; // e.g., 'cc_ramadan', 'cc_adha', 'cc_education', 'cc_payroll_admin'
  nameAr: string;
  nameEn: string;
  descriptionAr: string;
  totalBudgetLimitPiasters: number;
  allocatedPiasters: number;
  consumedPiasters: number;
  isActive: boolean;
  createdAt: string;
}

export interface LedgerEntry {
  accountId: string; // Account code referencing ChartOfAccount.code
  accountNameAr: string;
  type: 'debit' | 'credit';
  amountPiasters: number;
  costCenterId?: string; // Cost center link (e.g. Ramadan, Education)
}

export interface JournalTransaction {
  id: string;
  referenceId: string; // ID of the triggering record (e.g., aidRequest ID, payroll ID, donation ID)
  referenceCollection: JournalReferenceCollection;
  transactionType: JournalTransactionType;
  descriptionAr: string;
  currency: string; // e.g., 'EGP', 'SAR', 'USD'
  entries: LedgerEntry[]; // Double-entry list (MUST be balanced: Debit Total = Credit Total)
  debitTotalPiasters: number;
  creditTotalPiasters: number;
  workflowState: 'draft' | 'posted' | 'reconciled' | 'voided';
  createdBy: string; // User UID
  approvedBy?: string; // Approver UID
  reconciledBy?: string; // Reconciler UID
  reconciledAt?: string;
  timestamp: string; // ISO 8601 string
}

export interface BudgetAllocation {
  id: string;
  costCenterId: string; // Cost center reference
  year: number; // e.g., 2026
  allocatedPiasters: number;
  consumedPiasters: number;
  reservedPiasters: number;
  currency: string;
  updatedAt: string;
  updatedBy: string;
}

export interface PayrollRecord {
  id: string;
  staffId: string;
  staffNameAr: string;
  baseSalaryPiasters: number;
  allowancesPiasters: number;
  deductionsPiasters: number;
  netPayPiasters: number;
  month: number; // 1 to 12
  year: number;
  status: StaffPaymentStatus;
  paymentMethod: 'bank_transfer' | 'cash' | 'electronic_wallet';
  journalTransactionId?: string; // Matches JournalTransaction.id after payout
  processedBy: string;
  approvedBy?: string;
  paidAt?: string;
}

export interface DonationRecord {
  id: string;
  donorName: string;
  phone?: string;
  email?: string;
  amountPiasters: number;
  currency: string;
  destinationCostCenterId?: string; // Specific project donation
  paymentChannel: 'bank' | 'instapay' | 'cash' | 'online';
  status: 'pending' | 'cleared' | 'failed';
  journalTransactionId?: string;
  receivedAt: string;
  receivedBy: string;
}

export interface TreasuryMovement {
  id: string;
  movementType: 'deposit' | 'withdrawal' | 'transfer';
  sourceAccountCode: string;
  destinationAccountCode: string;
  amountPiasters: number;
  currency: string;
  description: string;
  performedBy: string;
  journalTransactionId: string;
  timestamp: string;
}

export interface FinancialAuditLog {
  id: string;
  transactionId?: string;
  accountId?: string;
  action: 'CREATE_TRANSACTION' | 'POST_TRANSACTION' | 'VOID_TRANSACTION' | 'RECONCILE' | 'BUDGET_OVERRIDE';
  details: string;
  actorId: string;
  actorName: string;
  previousPayload?: any;
  newPayload?: any;
  ip: string;
  userAgent: string;
  timestamp: string;
}
