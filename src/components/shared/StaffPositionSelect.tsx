import * as React from 'react';
import {
  STAFF_JOB_TITLE_OPTIONS,
  isCanonicalStaffJobTitle,
  resolveStaffJobTitleValue
} from '../../constants/staffJobTitles';
import { cn } from '../../lib/utils';

export interface StaffPositionSelectProps {
  value: string;
  onChange: (label: string) => void;
  required?: boolean;
  id?: string;
  className?: string;
  disabled?: boolean;
}

const selectClassName =
  'w-full px-5 py-4 bg-slate-50 border border-slate-100 rounded-2xl font-bold focus:ring-2 focus:ring-emerald-500 outline-none transition-all';

export function StaffPositionSelect({
  value,
  onChange,
  required = false,
  id,
  className,
  disabled = false
}: StaffPositionSelectProps) {
  const resolved = resolveStaffJobTitleValue(value);
  const showLegacyOption = Boolean(value?.trim()) && !isCanonicalStaffJobTitle(value);

  return (
    <select
      id={id}
      required={required}
      disabled={disabled}
      value={showLegacyOption ? value : resolved}
      onChange={event => onChange(event.target.value)}
      className={cn(selectClassName, className)}
    >
      <option value="">{required ? '-- اختر المسمى الوظيفي --' : '-- بدون تحديد --'}</option>
      {STAFF_JOB_TITLE_OPTIONS.map(option => (
        <option key={option.id} value={option.label}>
          {option.label}
        </option>
      ))}
      {showLegacyOption && (
        <option value={value}>
          {value} (مسمى قديم — اختر مسمىً معتمداً)
        </option>
      )}
    </select>
  );
}
