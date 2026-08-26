import { createContext, type HTMLAttributes, type PropsWithChildren, useContext, useId, useMemo } from 'react';
import { fieldDescriptionIds } from '../foundations/accessibility';
import { Label } from './Label';
import { classes } from './shared';

interface FieldContextValue { readonly id:string; readonly describedBy?:string; readonly invalid:boolean; readonly disabled:boolean; readonly required:boolean; }
const FieldContext = createContext<FieldContextValue | null>(null);
export function useFieldContext() { return useContext(FieldContext); }

export interface FieldProps extends PropsWithChildren<Omit<HTMLAttributes<HTMLDivElement>,'id'>> {
  readonly id?:string;
  readonly label:string;
  readonly hint?:string;
  readonly error?:string;
  readonly required?:boolean;
  readonly disabled?:boolean;
  readonly optionalText?:string;
}

export function Field({id:providedId,label,hint,error,required=false,disabled=false,optionalText,children,className,...props}:FieldProps) {
  const generated = useId();
  const id = providedId ?? `jdl-field-${generated.replaceAll(':','')}`;
  const describedBy = fieldDescriptionIds(id,{hint:Boolean(hint),error:Boolean(error)});
  const value = useMemo(() => ({id,describedBy,invalid:Boolean(error),disabled,required}),[id,describedBy,error,disabled,required]);
  return <FieldContext.Provider value={value}><div {...props} className={classes('jdl-field',className)} data-invalid={Boolean(error) || undefined} data-disabled={disabled || undefined}>
    <Label htmlFor={id} aria-required={required || undefined} optionalText={optionalText}>{label}</Label>
    {children}
    {hint ? <div id={`${id}-hint`} className="jdl-field__hint">{hint}</div> : null}
    {error ? <div id={`${id}-error`} className="jdl-field__error" role="alert">{error}</div> : null}
  </div></FieldContext.Provider>;
}
