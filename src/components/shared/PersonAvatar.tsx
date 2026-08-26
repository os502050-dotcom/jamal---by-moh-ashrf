import * as React from 'react';
import { cn } from '../../lib/utils';

function pickInitial(name: string): string {
  const trimmed = (name || '').trim();
  if (!trimmed) return '?';
  return trimmed.charAt(0);
}

export interface PersonAvatarProps {
  name: string;
  photoUrl?: string | null;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const sizeClasses = {
  sm: 'h-8 w-8 text-xs',
  md: 'h-11 w-11 text-sm',
  lg: 'h-14 w-14 text-lg',
  xl: 'h-16 w-16 text-xl'
} as const;

export function PersonAvatar({ name, photoUrl, size = 'md', className }: PersonAvatarProps) {
  const [broken, setBroken] = React.useState(false);
  const showPhoto = Boolean(photoUrl) && !broken;

  return (
    <div
      className={cn(
        'relative shrink-0 overflow-hidden rounded-full ring-2 ring-white shadow-sm',
        sizeClasses[size],
        showPhoto ? 'bg-slate-100' : 'bg-gradient-to-br from-emerald-600 to-teal-700 text-white',
        className
      )}
      aria-hidden
    >
      {showPhoto ? (
        <img
          src={photoUrl!}
          alt=""
          className="h-full w-full object-cover"
          onError={() => setBroken(true)}
        />
      ) : (
        <span className="flex h-full w-full items-center justify-center font-black">{pickInitial(name)}</span>
      )}
    </div>
  );
}
