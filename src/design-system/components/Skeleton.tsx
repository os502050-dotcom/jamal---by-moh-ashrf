import type { HTMLAttributes } from 'react';
import { classes } from './shared';

export type SkeletonVariant = 'text' | 'rectangle' | 'circle';
export interface SkeletonProps extends HTMLAttributes<HTMLDivElement> { readonly variant?:SkeletonVariant; readonly lines?:number; readonly label?:string; }

export function Skeleton({variant='rectangle',lines=1,label='جارٍ تحميل المحتوى',className,...props}:SkeletonProps) {
  const count = Math.max(1,Math.min(lines,8));
  return <div {...props} className={classes('jdl-skeleton-group',className)} role="status" aria-label={label}>{Array.from({length:count},(_,index)=><span key={index} className={classes('jdl-skeleton',`jdl-skeleton--${variant}`)} aria-hidden="true"/>)}</div>;
}
