import { createRef } from 'react';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Checkbox, Field, Input, Label, Radio, Switch, Textarea } from '../components';
import { renderWithJdl } from './renderWithJdl';

describe('JDL fields',()=>{
  it('connects label, hint, error and input ARIA contract',()=>{
    renderWithJdl(<Field id="name" label="الاسم" hint="الاسم الكامل" error="الاسم مطلوب" required><Input/></Field>);
    const input=screen.getByLabelText('الاسم*');
    expect(input).toHaveAttribute('id','name'); expect(input).toHaveAttribute('required'); expect(input).toHaveAttribute('aria-invalid','true');
    expect(input).toHaveAttribute('aria-describedby','name-hint name-error'); expect(screen.getByRole('alert')).toHaveTextContent('الاسم مطلوب');
  });
  it('supports textarea sizing, disabled state, and ref forwarding',()=>{
    const ref=createRef<HTMLTextAreaElement>();
    renderWithJdl(<><Label htmlFor="notes">ملاحظات</Label><Textarea id="notes" ref={ref} inputSize="lg" disabled/></>);
    expect(screen.getByLabelText('ملاحظات')).toBeDisabled(); expect(ref.current).toHaveClass('jdl-control--lg');
  });
  it('uses native checkbox and radio keyboard behavior',async()=>{
    const user=userEvent.setup();
    renderWithJdl(<><Checkbox label="محدد"/><Radio label="خيار" name="option"/></>);
    const checkbox=screen.getByRole('checkbox',{name:'محدد'}); const radio=screen.getByRole('radio',{name:'خيار'});
    checkbox.focus(); await user.keyboard(' '); expect(checkbox).toBeChecked();
    radio.focus(); await user.keyboard(' '); expect(radio).toBeChecked();
  });
  it('supports controlled switch interaction and disabled behavior',async()=>{
    const user=userEvent.setup(); const change=vi.fn();
    const {rerender}=renderWithJdl(<Switch label="التفعيل" checked={false} onCheckedChange={change}/>);
    const control=screen.getByRole('switch',{name:'التفعيل'});
    control.focus(); await user.keyboard(' '); expect(change).toHaveBeenCalledWith(true);
    rerender(<Switch label="التفعيل" disabled/>); expect(screen.getByRole('switch')).toBeDisabled();
  });
});
