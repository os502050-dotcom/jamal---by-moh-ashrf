import { forwardRef, type HTMLAttributes, type ReactNode } from 'react';
import { IconButton } from '../IconButton';
import { classes, type ComponentSize } from '../shared';
import type { EnterpriseVariant } from './shared';

export interface AlertProps extends Omit<HTMLAttributes<HTMLDivElement>,'title'>{readonly variant?:EnterpriseVariant;readonly title?:ReactNode;readonly action?:ReactNode;readonly dismissLabel?:string;readonly onDismiss?:()=>void;readonly size?:ComponentSize;}
export const Alert=forwardRef<HTMLDivElement,AlertProps>(function Alert({variant='info',title,action,dismissLabel='إغلاق التنبيه',onDismiss,size='md',children,className,...props},ref){return <div {...props} ref={ref} role={variant==='danger'?'alert':'status'} className={classes('jdl-alert',`jdl-alert--${variant}`,`jdl-alert--${size}`,className)}><span className="jdl-alert__icon" aria-hidden="true"/>
<div>{title?<strong>{title}</strong>:null}<div>{children}</div></div>{action?<div className="jdl-alert__action">{action}</div>:null}{onDismiss?<IconButton aria-label={dismissLabel} icon={<span>×</span>} size="sm" onClick={onDismiss}/>:null}</div>});
export const InlineAlert=forwardRef<HTMLDivElement,AlertProps>(function InlineAlert({className,...props},ref){return <Alert {...props} ref={ref} className={classes('jdl-alert--inline',className)}/>});
export interface ToastProps extends AlertProps{readonly duration?:'persistent'|'short'|'long';}
export const Toast=forwardRef<HTMLDivElement,ToastProps>(function Toast({duration='short',className,...props},ref){return <Alert {...props} ref={ref} data-duration={duration} className={classes('jdl-toast',className)}/>});
export const NotificationBanner=forwardRef<HTMLDivElement,AlertProps>(function NotificationBanner({className,...props},ref){return <Alert {...props} ref={ref} className={classes('jdl-notification-banner',className)}/>});
export const Callout=forwardRef<HTMLDivElement,AlertProps>(function Callout({className,...props},ref){return <Alert {...props} ref={ref} className={classes('jdl-callout',className)}/>});
