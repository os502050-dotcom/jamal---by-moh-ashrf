import { createRef, useState } from 'react';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { AdvancedFilterPanel, ColumnResize, ColumnVisibility, DateRangeField, EnterpriseDataTable, FileUpload, FilterBar, MoneyField, SearchBox, TableSelection, TagInput } from '../components';
import { renderWithJdl } from './renderWithJdl';

describe('enterprise data entry and tables',()=>{
  it('searches by Enter and button and forwards the input ref',async()=>{
    const user=userEvent.setup();const search=vi.fn();const ref=createRef<HTMLInputElement>();
    renderWithJdl(<SearchBox ref={ref} defaultValue="محمد" onSearch={search}/>);
    ref.current?.focus();await user.keyboard('{Enter}');expect(search).toHaveBeenCalledWith('محمد');
    await user.click(screen.getByRole('button',{name:'تنفيذ البحث'}));expect(search).toHaveBeenLastCalledWith('محمد');
  });
  it('renders filters, date, money, file and tag input states',async()=>{
    const user=userEvent.setup();const tags=vi.fn();
    renderWithJdl(<><FilterBar activeCount={2} onClear={()=>{}}>مرشح</FilterBar><AdvancedFilterPanel open title="متقدم" onApply={()=>{}} onReset={()=>{}}>حقول</AdvancedFilterPanel><DateRangeField label="الفترة" value={{from:'2026-01-01',to:'2026-01-31'}} onChange={()=>{}}/><MoneyField label="المبلغ" currency="EGP" value="100" onValueChange={()=>{}}/><FileUpload label="الملف" onFilesChange={()=>{}}/><TagInput label="الوسوم" value={[]} onChange={tags}/></>);
    const input=screen.getByLabelText('الوسوم');await user.type(input,'عاجل{Enter}');expect(tags).toHaveBeenCalledWith(['عاجل']);
    expect(screen.getByText('2')).toBeInTheDocument();expect(screen.getByText('EGP')).toBeInTheDocument();
  });
  it('supports sorting, selection, visibility, resize, pagination and responsive contract',async()=>{
    const user=userEvent.setup();const sort=vi.fn();const selection=vi.fn();const resize=vi.fn();const page=vi.fn();
    const rows=[{id:'1',name:'أحمد',amount:10},{id:'2',name:'منى',amount:20}];
    renderWithJdl(<><EnterpriseDataTable caption="المستخدمون" columns={[{id:'name',header:'الاسم',sortable:true},{id:'amount',header:'المبلغ',align:'end'}]} rows={rows} rowId={row=>String(row.id)} onSortChange={sort} selectedIds={[]} onSelectionChange={selection} stickyHeader pagination={{page:1,totalPages:2,onPageChange:page}}/><ColumnVisibility columns={[{id:'name',label:'الاسم'}]} visibleIds={['name']} onChange={()=>{}}/><ColumnResize columnId="name" onResize={resize}/><TableSelection count={2}/></>);
    await user.click(screen.getByRole('button',{name:/الاسم/}));expect(sort).toHaveBeenCalledWith({columnId:'name',direction:'asc'});
    await user.click(screen.getAllByRole('checkbox')[0]);expect(selection).toHaveBeenCalledWith(['1','2']);
    await user.click(screen.getByRole('button',{name:'توسيع العمود'}));expect(resize).toHaveBeenCalledWith('grow');
    await user.click(screen.getByRole('button',{name:'الصفحة التالية'}));expect(page).toHaveBeenCalledWith(2);
    expect(screen.getByText('المستخدمون').closest('table')).toBeInTheDocument();
  });
  it('shows table loading, empty and error without fake rows',()=>{
    const props={caption:'جدول',columns:[{id:'name',header:'الاسم'}],rows:[],rowId:(row:Record<string,unknown>)=>String(row.id)};
    const {rerender}=renderWithJdl(<EnterpriseDataTable {...props} loading/>);expect(document.querySelectorAll('.jdl-skeleton').length).toBeGreaterThan(0);
    rerender(<EnterpriseDataTable {...props}/>);expect(screen.getByText('لا توجد نتائج')).toBeInTheDocument();
    rerender(<EnterpriseDataTable {...props} error="فشل"/>);expect(screen.getByRole('alert')).toHaveTextContent('فشل');
  });
});
