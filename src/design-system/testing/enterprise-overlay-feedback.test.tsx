import { createRef, useState } from 'react';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Alert, Callout, ConfirmDialog, ContextMenu, Drawer, DropdownMenu, InlineAlert, Modal, NotificationBanner, Popover, Toast, Tooltip } from '../components';
import { renderWithJdl } from './renderWithJdl';

describe('enterprise overlays and feedback',()=>{
  it('labels modal, forwards ref, traps focus and closes with Escape',async()=>{
    const user=userEvent.setup();const close=vi.fn();const ref=createRef<HTMLDivElement>();
    renderWithJdl(<Modal ref={ref} open onClose={close} title="تعديل السجل" description="وصف"><button>الأول</button><button>الأخير</button></Modal>);
    const dialog=screen.getByRole('dialog',{name:'تعديل السجل'});expect(dialog).toBe(ref.current);expect(dialog).toContainElement(document.activeElement as HTMLElement);
    await user.keyboard('{Escape}');expect(close).toHaveBeenCalledOnce();
  });
  it('renders confirm and drawer contracts',async()=>{
    const user=userEvent.setup();const confirm=vi.fn();
    renderWithJdl(<><ConfirmDialog open onClose={()=>{}} title="تأكيد" message="هل أنت متأكد؟" confirmLabel="حذف" danger onConfirm={confirm}/><Drawer open={false} onClose={()=>{}} title="لوحة" edge="inline-start"/></>);
    await user.click(screen.getByRole('button',{name:'حذف'}));expect(confirm).toHaveBeenCalledOnce();
  });
  it('supports popover and keyboard menu navigation',async()=>{
    const user=userEvent.setup();const select=vi.fn();
    function Example(){const [open,setOpen]=useState(false);return <DropdownMenu open={open} onOpenChange={setOpen} trigger={<button>قائمة</button>} items={[{id:'a',label:'أول',onSelect:select},{id:'b',label:'ثان',onSelect:select}]}/>}
    renderWithJdl(<><Example/><Tooltip content="شرح"><button>مساعدة</button></Tooltip><Popover open onOpenChange={()=>{}} trigger={<button>مرشح</button>} label="المرشح">محتوى</Popover><ContextMenu open={false} onOpenChange={()=>{}} items={[]}><span>سياق</span></ContextMenu></>);
    await user.click(screen.getByRole('button',{name:'قائمة'}));const first=screen.getByRole('menuitem',{name:'أول'});first.focus();await user.keyboard('{ArrowDown}{Enter}');expect(select).toHaveBeenCalledOnce();
    expect(screen.getByRole('tooltip')).toHaveTextContent('شرح');expect(screen.getByRole('dialog',{name:'المرشح'})).toHaveTextContent('محتوى');
  });
  it('maps feedback variants to appropriate live roles',()=>{
    renderWithJdl(<><Alert variant="danger">خطأ</Alert><InlineAlert>معلومة</InlineAlert><Toast>حفظ</Toast><NotificationBanner>تنبيه</NotificationBanner><Callout variant="warning">ملاحظة</Callout></>);
    expect(screen.getByRole('alert')).toHaveTextContent('خطأ');expect(screen.getAllByRole('status')).toHaveLength(4);
  });
});
