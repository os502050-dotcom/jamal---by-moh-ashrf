import * as React from 'react';
import {
  formatSignaturePrintHtml,
  isSignatureImageValue,
  resolvePersonalSignature,
  type PersonalSignatureFields
} from '../../lib/signature/personalSignature';
import { cn } from '../../lib/utils';

export interface SignatureDisplayProps {
  source?: PersonalSignatureFields | string | null;
  fallbackName?: string;
  className?: string;
  imageClassName?: string;
  maxImageHeight?: number;
}

export function SignatureDisplay({
  source,
  fallbackName,
  className,
  imageClassName = 'max-h-12 object-contain mx-auto',
  maxImageHeight = 48
}: SignatureDisplayProps) {
  const resolved =
    typeof source === 'string'
      ? isSignatureImageValue(source)
        ? { type: 'image' as const, text: source, imageUrl: source }
        : { type: 'typed' as const, text: source, imageUrl: '' }
      : resolvePersonalSignature(source);

  if (resolved.type === 'none') {
    if (fallbackName?.trim()) {
      return (
        <span
          className={cn(
            "font-['Segoe_Script','Traditional Arabic',cursive] text-emerald-700 text-base",
            className
          )}
        >
          {fallbackName.trim()}
        </span>
      );
    }
    return <span className={cn('text-slate-400 text-xs font-bold', className)}>—</span>;
  }

  if (resolved.type === 'image' || resolved.type === 'drawn') {
    const src = resolved.imageUrl || resolved.text;
    return (
      <img
        src={src}
        alt="توقيع"
        className={cn(imageClassName, className)}
        style={{ maxHeight: maxImageHeight }}
      />
    );
  }

  return (
    <span
      className={cn(
        "font-['Segoe_Script','Traditional Arabic',cursive] text-emerald-700 text-base",
        className
      )}
    >
      {resolved.text}
    </span>
  );
}

export function signatureValueToPrintHtml(value?: string | null, maxHeight = 48): string {
  return formatSignaturePrintHtml(value, { maxHeight });
}
