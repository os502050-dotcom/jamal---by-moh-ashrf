import * as React from 'react';
import { Camera } from 'lucide-react';
import { PersonAvatar } from './PersonAvatar';
import { validateProfilePhotoFile } from '../../lib/storage/profilePhotoUpload';
import { toast } from 'sonner';

export interface ProfilePhotoFieldProps {
  name: string;
  photoUrl?: string | null;
  onFileSelect: (file: File | null) => void;
  disabled?: boolean;
}

export function ProfilePhotoField({ name, photoUrl, onFileSelect, disabled }: ProfilePhotoFieldProps) {
  const [previewUrl, setPreviewUrl] = React.useState<string | null>(null);
  const inputRef = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const displayUrl = previewUrl || photoUrl || null;

  return (
    <div className="flex flex-col items-center gap-3">
      <PersonAvatar name={name || '؟'} photoUrl={displayUrl} size="xl" />
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="hidden"
        disabled={disabled}
        onChange={event => {
          const file = event.target.files?.[0] || null;
          if (!file) {
            onFileSelect(null);
            setPreviewUrl(null);
            return;
          }
          const error = validateProfilePhotoFile(file);
          if (error) {
            toast.error(error);
            event.target.value = '';
            return;
          }
          if (previewUrl) URL.revokeObjectURL(previewUrl);
          setPreviewUrl(URL.createObjectURL(file));
          onFileSelect(file);
        }}
      />
      <button
        type="button"
        disabled={disabled}
        onClick={() => inputRef.current?.click()}
        className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-black text-slate-700 hover:border-emerald-400 hover:text-emerald-700 disabled:opacity-50"
      >
        <Camera className="h-4 w-4" />
        {displayUrl ? 'تغيير الصورة الشخصية' : 'رفع صورة شخصية'}
      </button>
      <p className="text-[10px] font-bold text-slate-400 text-center">JPEG / PNG / WebP — حتى 5MB</p>
    </div>
  );
}
