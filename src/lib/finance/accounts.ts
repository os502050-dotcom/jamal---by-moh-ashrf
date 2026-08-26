import { ChartOfAccount } from './types';

export const STATIC_CHART_OF_ACCOUNTS: ChartOfAccount[] = [
  // 1XXXXX: Assets (أصول)
  {
    code: '101001',
    nameAr: 'نقدية الصندوق الرئيسي / الخزينة',
    nameEn: 'Main Treasury Cash Box',
    type: 'asset',
    normalBalance: 'debit',
    isActive: true
  },
  {
    code: '101002',
    nameAr: 'حساب بنك مصر الرئيسي',
    nameEn: 'Banque Misr Main Account',
    type: 'asset',
    normalBalance: 'debit',
    isActive: true
  },
  {
    code: '101003',
    nameAr: 'حساب بنك فيصل الإسلامي للزكاة',
    nameEn: 'Faisal Islamic Bank Zakat Account',
    type: 'asset',
    normalBalance: 'debit',
    isActive: true
  },

  // 3XXXXX: Equity & Reserves (حقوق الملكية والاموال المقيدة)
  {
    code: '301001',
    nameAr: 'الصندوق العمومي غير المقيد',
    nameEn: 'Unrestricted Endowment Fund',
    type: 'equity',
    normalBalance: 'credit',
    isActive: true
  },

  // 4XXXXX: Revenue & Source of Funds (إيرادات وتبرعات)
  {
    code: '401001',
    nameAr: 'تبرعات الزكاة الشرعية',
    nameEn: 'Zakat Donations Inflow',
    type: 'revenue',
    normalBalance: 'credit',
    isActive: true
  },
  {
    code: '401002',
    nameAr: 'صدقات وأموال الإفطار العامة',
    nameEn: 'General Charity & Sadaka Donations',
    type: 'revenue',
    normalBalance: 'credit',
    isActive: true
  },
  {
    code: '401003',
    nameAr: 'إيرادات مشاريع كفالة الأيتام',
    nameEn: 'Orphan Sponsorship Inflows',
    type: 'revenue',
    normalBalance: 'credit',
    isActive: true
  },

  // 5XXXXX: Expense / Use of Funds (مصروفات ومساعدات ومشاريع تنموية)
  {
    code: '501001',
    nameAr: 'مصروفات مساعدات نقدية عاجلة',
    nameEn: 'Emergency Cash Aid Expense',
    type: 'expense',
    normalBalance: 'debit',
    isActive: true
  },
  {
    code: '501002',
    nameAr: 'مصروفات سلات الكساء وحملات الشتاء',
    nameEn: 'Winterization Campaigns Expense',
    type: 'expense',
    normalBalance: 'debit',
    isActive: true
  },
  {
    code: '501003',
    nameAr: 'تكاليف ومشتريات الأضاحي السنوية',
    nameEn: 'Annual Adha Campaign Expense',
    type: 'expense',
    normalBalance: 'debit',
    isActive: true
  },
  {
    code: '501004',
    nameAr: 'مصروفات تكافل الدعم التعليمي',
    nameEn: 'Education Support Expense',
    type: 'expense',
    normalBalance: 'debit',
    isActive: true
  },
  {
    code: '501005',
    nameAr: 'مصروفات مشروع كرتونة وإفطار رمضان',
    nameEn: 'Ramadan Basket & Iftar Expense',
    type: 'expense',
    normalBalance: 'debit',
    isActive: true
  },

  // Staff and Admin Expenses
  {
    code: '502001',
    nameAr: 'مصروفات رواتب وبدلات الموظفين',
    nameEn: 'Staff Salary & Benefits Expense',
    type: 'expense',
    normalBalance: 'debit',
    isActive: true
  },
  {
    code: '502002',
    nameAr: 'مصروفات إدارية وتشغيلية عمومية',
    nameEn: 'General Administrative Operational Expense',
    type: 'expense',
    normalBalance: 'debit',
    isActive: true
  }
];

export const ACCOUNT_MAP = STATIC_CHART_OF_ACCOUNTS.reduce((acc, account) => {
  acc[account.code] = account;
  return acc;
}, {} as Record<string, ChartOfAccount>);

/**
 * Validates check if account exists and is ready for billing
 */
export function validateAccountCode(code: string): boolean {
  const account = ACCOUNT_MAP[code];
  return account ? account.isActive : false;
}

/**
 * Gets exact account details by code
 */
export function getAccountByCode(code: string): ChartOfAccount | null {
  return ACCOUNT_MAP[code] || null;
}
