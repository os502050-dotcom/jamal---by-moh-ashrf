import { forwardRef, type InputHTMLAttributes, type ReactNode } from 'react';
import { classes, type ComponentSize } from './shared';

export interface RadioProps extends Omit<InputHTMLAttributes<HTMLInputElement>,'size'|'type'> {
  readonly label:ReactNode;
  readonly description?:ReactNode;
  readonly inputSize?:ComponentSize;
}

export const Radio = forwardRef<HTMLInputElement,RadioProps>(function Radio({label,description,inputSize='md',className,disabled,...props},ref) {
  return <label className={classes('jdl-choice',`jdl-choice--${inputSize}`,disabled && 'jdl-choice--disabled',className)}>
    <input {...props} ref={ref} type="radio" disabled={disabled} className="jdl-choice__native"/>
    <span className="jdl-choice__indicator jdl-choice__indicator--radio" aria-hidden="true"/>
    <span className="jdl-choice__content"><span className="jdl-choice__label">{label}</span>{description ? <span className="jdl-choice__description">{description}</span> : null}</span>
  </label>;
});
