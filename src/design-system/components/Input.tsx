import { forwardRef, type InputHTMLAttributes } from 'react';
import { useFieldContext } from './Field';
import { classes, type ComponentSize, type ValidationState } from './shared';
import { mergeIds } from '../foundations/accessibility';

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> { readonly inputSize?:ComponentSize; readonly validationState?:ValidationState; }

export const Input = forwardRef<HTMLInputElement,InputProps>(function Input({inputSize='md',validationState='default',className,id,disabled,required,'aria-describedby':describedBy,'aria-invalid':invalid,...props},ref) {
  const field = useFieldContext();
  const isInvalid = invalid ?? field?.invalid ?? validationState === 'invalid';
  return <input {...props} ref={ref} id={id ?? field?.id} disabled={disabled ?? field?.disabled} required={required ?? field?.required} aria-invalid={isInvalid || undefined} aria-describedby={mergeIds(describedBy,field?.describedBy)} className={classes('jdl-input',`jdl-control--${inputSize}`,`jdl-control--${validationState}`,className)}/>;
});
