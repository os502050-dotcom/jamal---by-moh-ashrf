/**
 * Policy axes retired from PolicyContent and default aid categories.
 * Canonical list lives in src/types.ts (REMOVED_PROGRAM_AXES).
 */
import { getMappedAxis, isRemovedProgramAxis } from '../lib/utils';

export { REMOVED_PROGRAM_AXES as DEPRECATED_POLICY_AXES } from '../types';
export type { RemovedProgramAxis as DeprecatedPolicyAxis } from '../types';
export { isRemovedProgramAxis as isDeprecatedPolicyAxis } from '../lib/utils';

export function filterActivePolicyAxes(axes: string[]): string[] {
  return axes.filter(axis => !isRemovedProgramAxis(axis));
}

export function isExplicitCustomPolicyAxis(axis: string, customAxes: string[]): boolean {
  const mapped = getMappedAxis(axis);
  return customAxes.some((custom) => getMappedAxis(custom) === mapped);
}

/** Hide retired axes from auto-inclusion unless the org explicitly added them. */
export function shouldAutoExcludePolicyAxis(axis: string, customAxes: string[]): boolean {
  return isRemovedProgramAxis(axis) && !isExplicitCustomPolicyAxis(axis, customAxes);
}
