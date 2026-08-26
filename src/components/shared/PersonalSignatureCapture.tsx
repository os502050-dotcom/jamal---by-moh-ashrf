import * as React from 'react';
import { Eraser, PenLine, Type, Upload } from 'lucide-react';
import { toast } from 'sonner';
import { cn } from '../../lib/utils';
import type { SignatureType } from '../../lib/signature/personalSignature';
import { resolvePersonalSignature } from '../../lib/signature/personalSignature';
import { validateProfilePhotoFile } from '../../lib/storage/profilePhotoUpload';
import type { User } from '../../types';

export type PersonalSignatureCaptureValue = {
  signatureType: SignatureType;
  personalSignature: string;
  signatureImageUrl?: string;
  signatureStoragePath?: string;
  imageFile?: File | null;
};

export interface PersonalSignatureCaptureProps {
  user: Pick<User, 'name' | 'personalSignature' | 'signature' | 'signatureType' | 'signatureImageUrl' | 'signatureStoragePath'>;
  onChange: (value: PersonalSignatureCaptureValue) => void;
  disabled?: boolean;
  compact?: boolean;
}

type CaptureMode = 'typed' | 'drawn' | 'image';

export function PersonalSignatureCapture({
  user,
  onChange,
  disabled = false,
  compact = false
}: PersonalSignatureCaptureProps) {
  const initial = resolvePersonalSignature(user);
  const [mode, setMode] = React.useState<CaptureMode>(
    initial.type === 'drawn' ? 'drawn' : initial.type === 'image' ? 'image' : 'typed'
  );
  const [typedValue, setTypedValue] = React.useState(
    initial.type === 'typed' ? initial.text : user.name || ''
  );
  const [drawnDataUrl, setDrawnDataUrl] = React.useState(
    initial.type === 'drawn' ? initial.text : ''
  );
  const [imagePreview, setImagePreview] = React.useState<string | null>(
    initial.type === 'image' ? initial.imageUrl : null
  );
  const [imageFile, setImageFile] = React.useState<File | null>(null);
  const canvasRef = React.useRef<HTMLCanvasElement>(null);
  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const [isDrawing, setIsDrawing] = React.useState(false);

  React.useEffect(() => {
    if (mode === 'typed') {
      onChange({
        signatureType: 'typed',
        personalSignature: typedValue.trim(),
        signatureImageUrl: undefined,
        signatureStoragePath: user.signatureStoragePath,
        imageFile: null
      });
      return;
    }
    if (mode === 'drawn') {
      onChange({
        signatureType: 'drawn',
        personalSignature: drawnDataUrl,
        signatureImageUrl: undefined,
        signatureStoragePath: user.signatureStoragePath,
        imageFile: null
      });
      return;
    }
    onChange({
      signatureType: 'image',
      personalSignature: imagePreview || user.signatureImageUrl || '',
      signatureImageUrl: imagePreview || user.signatureImageUrl,
      signatureStoragePath: user.signatureStoragePath,
      imageFile
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- onChange is stable from parent useCallback
  }, [mode, typedValue, drawnDataUrl, imagePreview, imageFile, user.signatureImageUrl, user.signatureStoragePath]);

  React.useEffect(() => {
    if (mode !== 'drawn') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (!drawnDataUrl) return;
    const image = new Image();
    image.onload = () => {
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    };
    image.src = drawnDataUrl;
  }, [mode, drawnDataUrl]);

  const getCanvasPoint = (
    event: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>,
    canvas: HTMLCanvasElement
  ) => {
    const rect = canvas.getBoundingClientRect();
    const clientX = 'touches' in event ? event.touches[0].clientX : event.clientX;
    const clientY = 'touches' in event ? event.touches[0].clientY : event.clientY;
    return {
      x: ((clientX - rect.left) / rect.width) * canvas.width,
      y: ((clientY - rect.top) / rect.height) * canvas.height
    };
  };

  const startDrawing = (event: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas || disabled) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.strokeStyle = '#047857';
    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
    setIsDrawing(true);
    const point = getCanvasPoint(event, canvas);
    ctx.beginPath();
    ctx.moveTo(point.x, point.y);
    event.preventDefault();
  };

  const draw = (event: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    if (!isDrawing || disabled) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const point = getCanvasPoint(event, canvas);
    ctx.lineTo(point.x, point.y);
    ctx.stroke();
    event.preventDefault();
  };

  const stopDrawing = () => {
    if (!isDrawing) return;
    setIsDrawing(false);
    const canvas = canvasRef.current;
    if (canvas) {
      setDrawnDataUrl(canvas.toDataURL('image/png'));
    }
  };

  const clearDrawing = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setDrawnDataUrl('');
  };

  const previewContent = (() => {
    if (mode === 'typed' && typedValue.trim()) {
      return (
        <p className="font-['Segoe_Script','Traditional Arabic',cursive] text-2xl text-emerald-700 text-center px-4">
          {typedValue.trim()}
        </p>
      );
    }
    if (mode === 'drawn' && drawnDataUrl) {
      return <img src={drawnDataUrl} alt="معاينة التوقيع" className="max-h-24 mx-auto object-contain" />;
    }
    if (mode === 'image' && (imagePreview || user.signatureImageUrl)) {
      return (
        <img
          src={imagePreview || user.signatureImageUrl || ''}
          alt="معاينة التوقيع"
          className="max-h-24 mx-auto object-contain"
        />
      );
    }
    return <p className="text-xs font-bold text-slate-400">ستظهر معاينة التوقيع هنا</p>;
  })();

  return (
    <div className="space-y-4" dir="rtl">
      <div className="flex flex-wrap gap-2">
        {([
          { key: 'typed' as const, label: 'كتابة الاسم', icon: Type },
          { key: 'drawn' as const, label: 'رسم التوقيع', icon: PenLine },
          { key: 'image' as const, label: 'رفع صورة', icon: Upload }
        ]).map(option => (
          <button
            key={option.key}
            type="button"
            disabled={disabled}
            onClick={() => setMode(option.key)}
            className={cn(
              'inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-black transition-all border',
              mode === option.key
                ? 'bg-emerald-600 text-white border-emerald-600 shadow-md'
                : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
            )}
          >
            <option.icon className="h-4 w-4" />
            {option.label}
          </button>
        ))}
      </div>

      {mode === 'typed' ? (
        <input
          type="text"
          disabled={disabled}
          value={typedValue}
          onChange={event => setTypedValue(event.target.value)}
          placeholder="اكتب اسمك كما يظهر في الاعتمادات الرسمية..."
          className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-bold text-slate-800 focus:ring-2 focus:ring-emerald-500"
        />
      ) : null}

      {mode === 'drawn' ? (
        <div className="space-y-2">
          <div className="rounded-2xl border-2 border-dashed border-emerald-200 bg-white p-2">
            <canvas
              ref={canvasRef}
              width={640}
              height={180}
              className="w-full h-40 touch-none cursor-crosshair rounded-xl bg-slate-50"
              onMouseDown={startDrawing}
              onMouseMove={draw}
              onMouseUp={stopDrawing}
              onMouseLeave={stopDrawing}
              onTouchStart={startDrawing}
              onTouchMove={draw}
              onTouchEnd={stopDrawing}
            />
          </div>
          <button
            type="button"
            disabled={disabled}
            onClick={clearDrawing}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-xs font-black text-slate-600 hover:border-red-300 hover:text-red-600"
          >
            <Eraser className="h-4 w-4" />
            مسح الرسم
          </button>
        </div>
      ) : null}

      {mode === 'image' ? (
        <div className="space-y-2">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="hidden"
            disabled={disabled}
            onChange={event => {
              const file = event.target.files?.[0] || null;
              if (!file) {
                setImageFile(null);
                setImagePreview(null);
                return;
              }
              const error = validateProfilePhotoFile(file);
              if (error) {
                toast.error(error);
                event.target.value = '';
                return;
              }
              setImageFile(file);
              setImagePreview(URL.createObjectURL(file));
            }}
          />
          <button
            type="button"
            disabled={disabled}
            onClick={() => fileInputRef.current?.click()}
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs font-black text-slate-700 hover:border-emerald-400 hover:text-emerald-700"
          >
            {imagePreview || user.signatureImageUrl ? 'تغيير صورة التوقيع' : 'اختيار صورة التوقيع'}
          </button>
          <p className="text-[10px] font-bold text-slate-400 text-center">JPEG / PNG / WebP — حتى 5MB</p>
        </div>
      ) : null}

      {!compact ? (
        <div className="rounded-2xl border border-slate-100 bg-slate-50/80 px-4 py-6 min-h-[110px] flex items-center justify-center">
          {previewContent}
        </div>
      ) : null}
    </div>
  );
}
