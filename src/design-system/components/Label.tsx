import { forwardRef, type LabelHTMLAttributes, type ReactNode } from 'react';
import { classes } from './shared';

export interface LabelProps extends LabelHTMLAttributes<HTMLLabelElement> {
  readonly requiredIndicator?:ReactNode;
  readonly optionalText?:string;
}

export const Label = forwardRef<HTMLLabelElement,LabelProps>(function Label({children,requiredIndicator='*',optionalText,className,...props},ref) {
  return <label {...props} ref={ref} className={classes('jdl-label',className)}>{children}{props['aria-required'] ? <span className="jdl-label__required" aria-hidden="true">{requiredIndicator}</span> : null}{optionalText ? <span className="jdl-label__optional">({optionalText})</span> : null}</label>;
});
