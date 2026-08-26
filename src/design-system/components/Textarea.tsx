import { forwardRef, type TextareaHTMLAttributes } from 'react';
import { mergeIds } from '../foundations/accessibility';
import { useFieldContext } from './Field';
import { classes, type ComponentSize, type ValidationState } from './shared';

export interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> { readonly inputSize?:ComponentSize; readonly validationState?:ValidationState; }
export const Textarea = forwardRef<HTMLTextAreaElement,TextareaProps>(function Textarea({inputSize='md',validationState='default',className,id,disabled,required,'aria-describedby':describedBy,'aria-invalid':invalid,...props},ref) {
  const field = useFieldContext();
  const isInvalid = invalid ?? field?.invalid ?? validationState === 'invalid';
  return <textarea {...props} ref={ref} id={id ?? field?.id} disabled={disabled ?? field?.disabled} required={required ?? field?.required} aria-invalid={isInvalid || undefined} aria-describedby={mergeIds(describedBy,field?.describedBy)} className={classes('jdl-textarea',`jdl-control--${inputSize}`,`jdl-control--${validationState}`,className)}/>;
});
