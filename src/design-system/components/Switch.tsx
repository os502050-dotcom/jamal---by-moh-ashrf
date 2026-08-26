import { forwardRef, type ButtonHTMLAttributes, type ReactNode, useId } from 'react';
import { useControllableState } from '../hooks/useControllableState';
import { classes, type ComponentSize } from './shared';

export interface SwitchProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>,'onChange'|'role'> {
  readonly checked?:boolean;
  readonly defaultChecked?:boolean;
  readonly onCheckedChange?:(checked:boolean)=>void;
  readonly label:ReactNode;
  readonly description?:ReactNode;
  readonly inputSize?:ComponentSize;
}

export const Switch = forwardRef<HTMLButtonElement,SwitchProps>(function Switch({checked,defaultChecked=false,onCheckedChange,label,description,inputSize='md',className,disabled,type='button',...props},ref) {
  const [active,setActive] = useControllableState(checked,defaultChecked,onCheckedChange);
  const generatedId = useId().replaceAll(':','');
  const labelId = `jdl-switch-label-${generatedId}`;
  const descriptionId = description ? `jdl-switch-description-${generatedId}` : undefined;
  return <span className={classes('jdl-switch-field',disabled && 'jdl-switch-field--disabled',className)}>
    <button {...props} ref={ref} type={type} role="switch" aria-checked={active} aria-labelledby={labelId} aria-describedby={descriptionId} disabled={disabled} className={classes('jdl-switch',`jdl-switch--${inputSize}`)} onClick={(event)=>{props.onClick?.(event); if(!event.defaultPrevented) setActive(!active);}}><span className="jdl-switch__thumb" aria-hidden="true"/></button>
    <span className="jdl-switch__content"><span id={labelId} className="jdl-switch__label">{label}</span>{description ? <span id={descriptionId} className="jdl-switch__description">{description}</span> : null}</span>
  </span>;
});
