import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { Spinner } from './Spinner';
import { classes, type ComponentSize } from './shared';

export type ButtonVariant = 'primary' | 'secondary' | 'quiet' | 'danger';
export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  readonly variant?:ButtonVariant;
  readonly size?:ComponentSize;
  readonly loading?:boolean;
  readonly loadingLabel?:string;
  readonly leadingIcon?:ReactNode;
  readonly trailingIcon?:ReactNode;
}

export const Button = forwardRef<HTMLButtonElement,ButtonProps>(function Button({variant='primary',size='md',loading=false,loadingLabel='جارٍ التنفيذ',disabled,className,children,leadingIcon,trailingIcon,type='button',...props},ref) {
  const unavailable = disabled || loading;
  return <button {...props} ref={ref} type={type} disabled={unavailable} aria-disabled={unavailable || undefined} aria-busy={loading || undefined} className={classes('jdl-button',`jdl-button--${variant}`,`jdl-button--${size}`,className)}>
    {loading ? <Spinner size="sm" label={loadingLabel}/> : leadingIcon ? <span className="jdl-button__icon" aria-hidden="true">{leadingIcon}</span> : null}
    <span>{loading ? loadingLabel : children}</span>
    {!loading && trailingIcon ? <span className="jdl-button__icon" aria-hidden="true">{trailingIcon}</span> : null}
  </button>;
});
