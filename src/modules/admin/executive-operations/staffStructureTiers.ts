import { StaffMember } from '../../../types';
import { normalizeStaffJobTitle } from '../../../constants/staffJobTitles';

export type StaffStructureTier =
  | 'executive'
  | 'admin_director'
  | 'finance_director'
  | 'data'
  | 'field';

export const STAFF_TIER_SPECS: Array<{
  key: StaffStructureTier;
  label: string;
  single: boolean;
}> = [
  { key: 'executive', label: 'المدير التنفيذي', single: true },
  { key: 'admin_director', label: 'المدير الإداري', single: true },
  { key: 'finance_director', label: 'المدير المالي', single: true },
  { key: 'data', label: 'مدخلو البيانات', single: false },
  { key: 'field', label: 'الباحثون والمشرفون الميدانيون', single: false }
];

const VACANT_LABEL = 'المنصب شاغر - قم بتعيين موظف';

const TIER_BY_CANONICAL_LABEL: Record<string, StaffStructureTier> = {
  'المدير التنفيذي': 'executive',
  'المدير الإداري': 'admin_director',
  'المدير المالي': 'finance_director',
  'مدخل بيانات': 'data',
  'باحث اجتماعي': 'field',
  'مشرف ميداني': 'field'
};

/** يصنّف المسمى الوظيفي إلى منصب في الهيكل الإداري. */
export function classifyStaffStructureTier(position: string): StaffStructureTier | null {
  const canonical = normalizeStaffJobTitle(position);
  if (!canonical) return null;
  return TIER_BY_CANONICAL_LABEL[canonical] ?? null;
}

export function filterStaffByStructureTier(
  staffMembers: StaffMember[],
  tier: StaffStructureTier
): StaffMember[] {
  return staffMembers
    .filter(staff => staff.isActive !== false)
    .filter(staff => classifyStaffStructureTier(staff.position) === tier)
    .sort((a, b) => a.name.localeCompare(b.name, 'ar'));
}

export function findStaffByStructureTier(
  staffMembers: StaffMember[],
  tier: StaffStructureTier
): StaffMember | null {
  return filterStaffByStructureTier(staffMembers, tier)[0] ?? null;
}

export function getVacantTierLabel(): string {
  return VACANT_LABEL;
}

export function getStaffTierLabel(position: string): string {
  const tier = classifyStaffStructureTier(position);
  if (!tier) return position?.trim() || 'موظف';
  return STAFF_TIER_SPECS.find(spec => spec.key === tier)?.label ?? position;
}
