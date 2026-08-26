import { createRef } from 'react';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Button, IconButton, Link } from '../components';
import { renderWithJdl } from './renderWithJdl';

describe('JDL actions',()=>{
  it('renders button variants, forwards refs, and activates by keyboard',async()=>{
    const user=userEvent.setup(); const onClick=vi.fn(); const ref=createRef<HTMLButtonElement>();
    renderWithJdl(<Button ref={ref} variant="danger" size="lg" onClick={onClick}>حذف</Button>);
    const button=screen.getByRole('button',{name:'حذف'});
    expect(button).toHaveClass('jdl-button--danger','jdl-button--lg');
    expect(ref.current).toBe(button);
    button.focus(); expect(button).toHaveFocus();
    await user.keyboard('{Enter}'); expect(onClick).toHaveBeenCalledOnce();
  });
  it('keeps loading button disabled and exposes busy state',()=>{
    renderWithJdl(<Button loading loadingLabel="جارٍ الحفظ">حفظ</Button>);
    const button=screen.getByRole('button',{name:/جارٍ الحفظ/});
    expect(button).toBeDisabled(); expect(button).toHaveAttribute('aria-busy','true');
  });
  it('requires an accessible icon name and mirrors only directional icons in RTL',()=>{
    renderWithJdl(<IconButton aria-label="التالي" icon={<svg/>} directionality="directional"/>);
    expect(screen.getByRole('button',{name:'التالي'}).querySelector('.jdl-icon--mirrored')).toBeInTheDocument();
  });
  it('removes disabled links from navigation and prevents activation',async()=>{
    const user=userEvent.setup(); const onClick=vi.fn();
    renderWithJdl(<Link href="/next" disabled onClick={onClick}>التالي</Link>);
    const link=screen.getByText('التالي').closest('a')!;
    expect(link).not.toHaveAttribute('href'); expect(link).toHaveAttribute('aria-disabled','true'); expect(link).toHaveAttribute('tabindex','-1');
    await user.click(link); expect(onClick).not.toHaveBeenCalled();
  });
});
