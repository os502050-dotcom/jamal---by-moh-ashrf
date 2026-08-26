import { cn } from '../../lib/utils';
import { USER_GOVERNANCE_ROLE_OPTIONS } from '../../lib/admin/userRoleGovernance';

type UserRoleSelectProps = {
  value: string;
  onChange: (role: string) => void;
  className?: string;
  disabled?: boolean;
  /** Show English role key beside Arabic label (modals). */
  showEnglishHint?: boolean;
};

export function UserRoleSelect({
  value,
  onChange,
  className,
  disabled,
  showEnglishHint = false
}: UserRoleSelectProps) {
  return (
    <select
      className={cn(className)}
      value={value}
      disabled={disabled}
      onChange={e => onChange(e.target.value)}
    >
      {USER_GOVERNANCE_ROLE_OPTIONS.map(option => (
        <option key={option.value} value={option.value}>
          {showEnglishHint ? `${option.labelAr} (${option.value})` : option.labelAr}
        </option>
      ))}
    </select>
  );
}
