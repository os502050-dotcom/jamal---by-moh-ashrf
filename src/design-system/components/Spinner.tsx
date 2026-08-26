import type { HTMLAttributes } from 'react';
import { classes, type ComponentSize } from './shared';

export interface SpinnerProps extends HTMLAttributes<HTMLSpanElement> {
  readonly size?:ComponentSize;
  readonly label?:string;
}

export function Spinner({size='md',label='جارٍ التحميل',className,...props}:SpinnerProps) {
  return <span {...props} className={classes('jdl-spinner',`jdl-spinner--${size}`,className)} role="status" aria-label={label}><span className="jdl-visually-hidden" aria-hidden="true">{label}</span></span>;
}
