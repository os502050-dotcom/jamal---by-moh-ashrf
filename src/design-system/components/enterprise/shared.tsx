import { forwardRef, type HTMLAttributes, type ReactNode } from 'react';
import { classes, type ComponentSize } from '../shared';

export type EnterpriseVariant = 'default' | 'subtle' | 'info' | 'success' | 'warning' | 'danger';
export type EnterpriseSize = ComponentSize;
export type AsyncState = 'ready' | 'loading' | 'empty' | 'error';

export interface StatefulProps {
  readonly loading?:boolean;
  readonly error?:ReactNode;
  readonly empty?:boolean;
  readonly disabled?:boolean;
}

export const EnterpriseSurface = forwardRef<HTMLDivElement,HTMLAttributes<HTMLDivElement> & {variant?:EnterpriseVariant;size?:EnterpriseSize}>(function EnterpriseSurface({variant='default',size='md',className,...props},ref){
  return <div {...props} ref={ref} className={classes('jdl-enterprise-surface',`jdl-enterprise-surface--${variant}`,`jdl-enterprise-surface--${size}`,className)}/>;
});

export function clampProgress(value:number,max:number):number {
  if (!Number.isFinite(value) || !Number.isFinite(max) || max <= 0) return 0;
  return Math.min(Math.max(value,0),max);
}
