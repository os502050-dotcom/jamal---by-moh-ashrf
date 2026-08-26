import type { Direction } from '../tokens';

export type IconDirectionality = 'directional' | 'intrinsic';

export function shouldMirrorIcon(direction:Direction, directionality:IconDirectionality='intrinsic'):boolean {
  return direction === 'rtl' && directionality === 'directional';
}

export function iconDirectionClass(direction:Direction, directionality:IconDirectionality='intrinsic'):string {
  return shouldMirrorIcon(direction,directionality) ? 'jdl-icon--mirrored' : 'jdl-icon--intrinsic';
}
