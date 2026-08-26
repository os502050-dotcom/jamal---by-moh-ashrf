import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { useDirection } from '../foundations/direction';
import { iconDirectionClass, type IconDirectionality } from '../foundations/icons';
import { Spinner } from './Spinner';
import { classes, type ComponentSize } from './shared';
import type { ButtonVariant } from './Button';

export interface IconButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>,'aria-label'|'children'> {
  readonly 'aria-label':string;
  readonly icon:ReactNode;
  readonly variant?:ButtonVariant;
  readonly size?:ComponentSize;
  readonly loading?:boolean;
  readonly directionality?:IconDirectionality;
}

export const IconButton = forwardRef<HTMLButtonElement,IconButtonProps>(function IconButton({'aria-label':label,icon,variant='quiet',size='md',loading=false,directionality='intrinsic',disabled,className,type='button',...props},ref) {
  const direction = useDirection();
  const unavailable = disabled || loading;
  return <button {...props} ref={ref} type={type} aria-label={label} aria-busy={loading || undefined} aria-disabled={unavailable || undefined} disabled={unavailable} className={classes('jdl-icon-button',`jdl-button--${variant}`,`jdl-icon-button--${size}`,className)}>
    {loading ? <Spinner size="sm" label={label}/> : <span aria-hidden="true" className={classes('jdl-icon-button__icon',iconDirectionClass(direction,directionality))}>{icon}</span>}
  </button>;
});
