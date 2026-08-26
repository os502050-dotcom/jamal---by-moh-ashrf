import { createRef } from 'react';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ActivityFeed, ApprovalBadge, ApprovalTimeline, AuditTimeline, DecisionCard, ExportToolbar, FinancialTotals, PrintLayoutContainer, ReportFilters, ReportHeader, ReviewPanel, StatusTimeline, SummaryBlocks, WorkflowStepper } from '../components';
import { renderWithJdl } from './renderWithJdl';

describe('enterprise workflow and reports',()=>{
  const items=[{id:'1',title:'إنشاء',timestamp:'2026-08-04T10:00:00Z',status:'success' as const},{id:'2',title:'مراجعة'}];
  it('renders all timeline variants and empty state with refs',()=>{
    const ref=createRef<HTMLOListElement>();renderWithJdl(<><ApprovalTimeline ref={ref} items={items}/><AuditTimeline items={items}/><ActivityFeed items={items}/><StatusTimeline items={[]}/></>);
    expect(ref.current).toHaveClass('jdl-timeline');expect(screen.getAllByText('إنشاء')).toHaveLength(3);expect(screen.getByText('لا توجد أحداث')).toBeInTheDocument();
  });
  it('renders workflow decisions and review states',()=>{
    renderWithJdl(<><WorkflowStepper steps={[{id:'a',label:'مراجعة',status:'current'}]} currentContent="المحتوى"/><ApprovalBadge state="approved">معتمد</ApprovalBadge><DecisionCard title="قرار" status={<ApprovalBadge state="pending"/>}>تفاصيل</DecisionCard><ReviewPanel title="فحص" checks={[{id:'a',label:'مكتمل',state:'pass'}]}/></>);
    expect(screen.getByText('معتمد')).toHaveClass('jdl-approval-badge');expect(screen.getByRole('heading',{name:'قرار'})).toBeInTheDocument();expect(screen.getByText('مكتمل')).toBeInTheDocument();
  });
  it('renders report context, summaries and safe financial formatting',async()=>{
    const user=userEvent.setup();const exportReport=vi.fn();const ref=createRef<HTMLElement>();
    renderWithJdl(<><ReportHeader ref={ref} title="تقرير" generatedAt="2026-08-04" scope="المؤسسة"/><ReportFilters activeCount={1}>فلاتر</ReportFilters><ExportToolbar formats={['csv']} onExport={exportReport}/><PrintLayoutContainer organization="جمال الخير">محتوى التقرير</PrintLayoutContainer><SummaryBlocks items={[{id:'a',label:'الإجمالي',value:5}]}/><FinancialTotals items={[{id:'a',label:'الوارد',amount:100,currency:'EGP',kind:'incoming'}]}/></>);
    await user.click(screen.getByRole('button',{name:'CSV'}));expect(exportReport).toHaveBeenCalledWith('csv');expect(ref.current).toHaveClass('jdl-report-header');expect(screen.getByText('الوارد').closest('div')).toHaveTextContent(/١٠٠|100/);
  });
});
