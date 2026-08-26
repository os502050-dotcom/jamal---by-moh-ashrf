import { AID_CATEGORIES } from '../../types';
import { getMappedAxis } from '../utils';
import { shouldAutoExcludePolicyAxis } from '../../constants/deprecatedPolicyAxes';

export const customAxesStorageKey = (orgId: string | undefined) =>
  `wama_program_axes_${orgId || 'default'}`;

export const hiddenAxesStorageKey = (orgId: string | undefined) =>
  `wama_hidden_program_axes_${orgId || 'default'}`;

export function readStoredCustomAxes(orgId: string | undefined): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const stored = JSON.parse(localStorage.getItem(customAxesStorageKey(orgId)) || '[]') as string[];
    return stored.map((axis) => axis.trim()).filter(Boolean);
  } catch {
    return [];
  }
}

export function readStoredHiddenAxes(orgId: string | undefined): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const stored = JSON.parse(localStorage.getItem(hiddenAxesStorageKey(orgId)) || '[]') as string[];
    return stored.map((axis) => getMappedAxis(axis)).filter(Boolean);
  } catch {
    return [];
  }
}

/** Default + org custom axes available in registration and budget pickers. */
export function buildSelectableProgramAxes(orgId: string | undefined): string[] {
  const customAxes = readStoredCustomAxes(orgId);
  const hiddenAxes = readStoredHiddenAxes(orgId);
  const axesSet = new Set<string>();

  AID_CATEGORIES.forEach((cat) => axesSet.add(cat));
  customAxes.forEach((axis) => axesSet.add(axis));

  return Array.from(axesSet)
    .filter((axis) => !shouldAutoExcludePolicyAxis(axis, customAxes))
    .filter((axis) => !hiddenAxes.some((hidden) => getMappedAxis(hidden) === getMappedAxis(axis)))
    .sort((a, b) => a.localeCompare(b, 'ar'));
}
