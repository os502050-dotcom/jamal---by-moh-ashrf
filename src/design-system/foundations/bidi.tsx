import type { HTMLAttributes, PropsWithChildren } from 'react';

export type BidiContentKind = 'identifier' | 'email' | 'url' | 'phone' | 'number' | 'code';

export function isolateBidi(value: string): string {
  return `\u2068${value}\u2069`;
}

export interface BidiIsolateProps extends PropsWithChildren<HTMLAttributes<HTMLSpanElement>> {
  readonly kind?: BidiContentKind;
}

export function BidiIsolate({children,kind='identifier',className,...props}:BidiIsolateProps) {
  return <span {...props} className={['jdl-bidi-isolate',className].filter(Boolean).join(' ')} dir="ltr" data-bidi-kind={kind}>{children}</span>;
}

export function formatIsolatedNumber(value:number, locale='en-US', options?:Intl.NumberFormatOptions):string {
  return isolateBidi(new Intl.NumberFormat(locale, options).format(value));
}
