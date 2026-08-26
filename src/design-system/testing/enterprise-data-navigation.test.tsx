import { createRef } from 'react';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Avatar, Badge, Breadcrumb, Card, ChartContainer, ChartLegend, CircularProgress, EmptyState, ErrorState, FinancialSummaryCard, KpiCard, LinearProgress, PageHeader, Pagination, Section, StatusIndicator, StepIndicator, Tabs, Toolbar, WizardNavigation } from '../components';
import { renderWithJdl } from './renderWithJdl';

describe('enterprise data display and navigation',()=>{
  it('renders semantic surfaces, states, metrics, charts and forwarded refs',()=>{
    const ref=createRef<HTMLDivElement>();
    renderWithJdl(<><Card ref={ref} variant="subtle">محتوى</Card><Badge variant="success">مكتمل</Badge><StatusIndicator variant="warning">معلق</StatusIndicator><Avatar name="أحمد محمد"/><KpiCard label="الطلبات" value="12"/><FinancialSummaryCard label="المتاح" amount={1200} currency="EGP"/><ChartContainer id="aid" title="الطلبات" empty/><ChartLegend items={[{id:'one',label:'نشط'}]}/><LinearProgress label="التقدم" value={50} showValue/><CircularProgress label="دائري" value={25}/><EmptyState/><ErrorState description="فشل"/></>);
    expect(ref.current).toHaveClass('jdl-card');
    expect(screen.getByText('مكتمل')).toHaveClass('jdl-badge--success');
    expect(screen.getByLabelText('أحمد محمد')).toHaveTextContent('أم');
    expect(screen.getByText('المتاح').closest('.jdl-statistic')).toHaveTextContent(/١٬٢٠٠|1,200/);
    expect(screen.getAllByRole('progressbar')).toHaveLength(2);
    expect(screen.getByRole('alert')).toHaveTextContent('فشل');
  });
  it('supports tabs keyboard contract and disabled items',async()=>{
    const user=userEvent.setup();const change=vi.fn();
    renderWithJdl(<Tabs value="a" onValueChange={change} items={[{id:'a',label:'الأول',panel:'أ'},{id:'b',label:'معطل',panel:'ب',disabled:true},{id:'c',label:'الثالث',panel:'ج'}]}/>);
    const first=screen.getByRole('tab',{name:'الأول'});first.focus();await user.keyboard('{ArrowRight}');expect(change).toHaveBeenCalledWith('c');
    expect(screen.getByRole('tabpanel')).toHaveTextContent('أ');
  });
  it('renders navigation landmarks and changes pages safely',async()=>{
    const user=userEvent.setup();const page=vi.fn();const next=vi.fn();
    renderWithJdl(<><Breadcrumb items={[{label:'الرئيسية',href:'/'},{label:'الطلبات'}]}/><Pagination page={2} totalPages={3} onPageChange={page}/><StepIndicator steps={[{id:'a',label:'بدء',status:'complete'},{id:'b',label:'مراجعة',status:'current'}]}/><WizardNavigation onNext={next}/><PageHeader title="العنوان" actions={<button>إجراء</button>}/><Toolbar><button>أداة</button></Toolbar></>);
    expect(screen.getByText('الطلبات')).toHaveAttribute('aria-current','page');
    await user.click(screen.getByRole('button',{name:'الصفحة التالية'}));expect(page).toHaveBeenCalledWith(3);
    await user.click(screen.getByRole('button',{name:'التالي'}));expect(next).toHaveBeenCalledOnce();
    expect(screen.getByRole('heading',{level:1})).toHaveTextContent('العنوان');
  });
});
