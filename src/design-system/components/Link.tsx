import { forwardRef, type AnchorHTMLAttributes, type ReactNode } from 'react';
import { classes, type ComponentSize } from './shared';

export type LinkVariant = 'default' | 'subtle' | 'danger';
export interface LinkProps extends AnchorHTMLAttributes<HTMLAnchorElement> {
  readonly variant?:LinkVariant;
  readonly size?:ComponentSize;
  readonly disabled?:boolean;
  readonly leadingIcon?:ReactNode;
  readonly trailingIcon?:ReactNode;
}

export const Link = forwardRef<HTMLAnchorElement,LinkProps>(function Link({variant='default',size='md',disabled=false,leadingIcon,trailingIcon,className,children,href,onClick,...props},ref) {
  return <a {...props} ref={ref} href={disabled ? undefined : href} aria-disabled={disabled || undefined} tabIndex={disabled ? -1 : props.tabIndex} onClick={(event)=>{if(disabled){event.preventDefault();return;} onClick?.(event);}} className={classes('jdl-link',`jdl-link--${variant}`,`jdl-link--${size}`,disabled && 'jdl-link--disabled',className)}>
    {leadingIcon ? <span aria-hidden="true" className="jdl-link__icon">{leadingIcon}</span> : null}<span>{children}</span>{trailingIcon ? <span aria-hidden="true" className="jdl-link__icon">{trailingIcon}</span> : null}
  </a>;
});
