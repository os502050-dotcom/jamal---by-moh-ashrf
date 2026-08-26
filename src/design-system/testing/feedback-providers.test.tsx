import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { BidiIsolate, DirectionProvider } from '../foundations';
import { JdlProvider } from '../providers';
import { Skeleton, Spinner, VisuallyHidden } from '../components';
import { render } from '@testing-library/react';

describe('JDL feedback and providers',()=>{
  it('applies light theme, density, and RTL at isolated roots',()=>{
    const {container}=render(<JdlProvider density="compact" direction="rtl"><span>محتوى</span></JdlProvider>);
    expect(container.querySelector('.jdl-theme')).toHaveAttribute('data-theme','light');
    expect(container.querySelector('.jdl-theme')).toHaveAttribute('data-density','compact');
    expect(container.querySelector('.jdl-direction')).toHaveAttribute('dir','rtl');
  });
  it('supports explicit LTR and bidi isolation',()=>{
    const {container}=render(<DirectionProvider direction="ltr"><BidiIsolate kind="email">a@example.com</BidiIsolate></DirectionProvider>);
    expect(container.querySelector('.jdl-direction')).toHaveAttribute('dir','ltr');
    expect(screen.getByText('a@example.com')).toHaveAttribute('dir','ltr');
  });
  it('announces spinner and skeleton loading states without exposing decoration',()=>{
    render(<><Spinner label="تحميل السجل"/><Skeleton variant="text" lines={3} label="تحميل البيانات"/></>);
    expect(screen.getByRole('status',{name:/تحميل السجل/})).toBeInTheDocument();
    expect(screen.getByRole('status',{name:'تحميل البيانات'}).querySelectorAll('[aria-hidden="true"]')).toHaveLength(3);
  });
  it('provides a reusable visually hidden primitive',()=>{
    render(<VisuallyHidden>وصف إضافي</VisuallyHidden>);
    expect(screen.getByText('وصف إضافي')).toHaveClass('jdl-visually-hidden');
  });
});
