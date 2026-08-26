import { forwardRef, type HTMLAttributes, type ReactNode } from 'react';
import { BidiIsolate } from '../../foundations';
import { Button } from '../Button';
import { classes } from '../shared';
import { Badge, Card, StatusIndicator } from './DataDisplay';
import { StepIndicator, type StepItem } from './Navigation';
import type { EnterpriseVariant, StatefulProps } from './shared';

export interface TimelineItem{readonly id:string;readonly title:ReactNode;readonly description?:ReactNode;readonly timestamp?:string;readonly timestampLabel?:ReactNode;readonly actor?:ReactNode;readonly status?:EnterpriseVariant;readonly metadata?:ReactNode;}
export interface TimelineProps extends HTMLAttributes<HTMLOListElement>,StatefulProps{readonly items:readonly TimelineItem[];readonly emptyLabel?:string;readonly ordered?:'asc'|'desc';}
function Timeline({items,emptyLabel='لا توجد أحداث',ordered='desc',className,...props}:TimelineProps,ref:React.ForwardedRef<HTMLOListElement>){const data=ordered==='desc'?[...items].reverse():items;return <ol {...props} ref={ref} className={classes('jdl-timeline',className)}>{data.length===0?<li className="jdl-timeline__empty">{emptyLabel}</li>:data.map(item=><li key={item.id}><span className="jdl-timeline__marker" data-variant={item.status??'default'} aria-hidden="true"/><div><header><strong>{item.title}</strong>{item.timestamp?<time dateTime={item.timestamp}><BidiIsolate kind="number">{item.timestampLabel??item.timestamp}</BidiIsolate></time>:null}</header>{item.actor?<div className="jdl-timeline__actor">{item.actor}</div>:null}{item.description?<div>{item.description}</div>:null}{item.metadata?<footer>{item.metadata}</footer>:null}</div></li>)}</ol>}
export const ApprovalTimeline=forwardRef(Timeline);
export const AuditTimeline=forwardRef(Timeline);
export const ActivityFeed=forwardRef(Timeline);
export const StatusTimeline=forwardRef(Timeline);

export interface WorkflowStepperProps extends HTMLAttributes<HTMLDivElement>{readonly steps:readonly StepItem[];readonly currentContent?:ReactNode;}
export const WorkflowStepper=forwardRef<HTMLDivElement,WorkflowStepperProps>(function WorkflowStepper({steps,currentContent,className,...props},ref){return <div {...props} ref={ref} className={classes('jdl-workflow-stepper',className)}><StepIndicator steps={steps}/>{currentContent?<div className="jdl-workflow-stepper__content">{currentContent}</div>:null}</div>});
export interface ApprovalBadgeProps extends HTMLAttributes<HTMLSpanElement>{readonly state:'pending'|'approved'|'rejected'|'revision';}
export const ApprovalBadge=forwardRef<HTMLSpanElement,ApprovalBadgeProps>(function ApprovalBadge({state,children,className,...props},ref){const variant=state==='approved'?'success':state==='rejected'?'danger':state==='revision'?'warning':'pending';return <Badge {...props} ref={ref} variant={variant} className={classes('jdl-approval-badge',className)}>{children??state}</Badge>});
export interface DecisionCardProps extends Omit<HTMLAttributes<HTMLDivElement>,'title'>,StatefulProps{readonly title:ReactNode;readonly status:ReactNode;readonly evidence?:ReactNode;readonly actions?:ReactNode;}
export const DecisionCard=forwardRef<HTMLDivElement,DecisionCardProps>(function DecisionCard({title,status,evidence,actions,loading,error,empty,children,className,...props},ref){return <Card {...props} ref={ref} loading={loading} error={error} empty={empty} className={classes('jdl-decision-card',className)}><header><h3>{title}</h3>{status}</header>{evidence?<section aria-label="الأدلة">{evidence}</section>:null}<div>{children}</div>{actions?<footer>{actions}</footer>:null}</Card>});
export interface ReviewPanelProps extends HTMLAttributes<HTMLDivElement>,StatefulProps{readonly title:string;readonly checks?:readonly {id:string;label:string;state:'pass'|'warning'|'fail'}[];readonly actions?:ReactNode;}
export const ReviewPanel=forwardRef<HTMLDivElement,ReviewPanelProps>(function ReviewPanel({title,checks=[],actions,children,loading,error,empty,className,...props},ref){return <Card {...props} ref={ref} loading={loading} error={error} empty={empty} className={classes('jdl-review-panel',className)}><h2>{title}</h2>{checks.length?<ul>{checks.map(check=><li key={check.id}><StatusIndicator variant={check.state==='pass'?'success':check.state==='fail'?'danger':'warning'}>{check.label}</StatusIndicator></li>)}</ul>:null}{children}{actions?<footer>{actions}</footer>:null}</Card>});
