import * as React from 'react';
import { createPortal } from 'react-dom';
import { motion } from 'framer-motion';

export function TextPromptModal({
  isOpen,
  title,
  description,
  defaultValue = '',
  confirmText = 'موافق',
  cancelText = 'إلغاء',
  onConfirm,
  onClose
}: {
  isOpen: boolean;
  title: string;
  description?: string;
  defaultValue?: string;
  confirmText?: string;
  cancelText?: string;
  onConfirm: (value: string) => void;
  onClose: () => void;
}) {
  const [value, setValue] = React.useState(defaultValue);

  React.useEffect(() => {
    if (isOpen) {
      setValue(defaultValue);
    }
  }, [isOpen, defaultValue]);

  if (!isOpen) return null;

  const handleConfirm = () => {
    onConfirm(value);
  };

  const modal = (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        className="bg-white rounded-[2rem] w-full max-w-md overflow-hidden shadow-2xl border border-slate-100 text-right p-8 space-y-6"
        dir="rtl"
      >
        <div className="space-y-2">
          <h3 className="text-xl font-black text-slate-900">{title}</h3>
          {description ? (
            <p className="text-sm font-bold text-slate-400">{description}</p>
          ) : null}
        </div>
        <input
          type="text"
          className="w-full px-5 py-4 bg-slate-50 border-2 border-slate-100 focus:border-emerald-500 rounded-xl font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          autoFocus
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              handleConfirm();
            }
            if (e.key === 'Escape') {
              onClose();
            }
          }}
        />
        <div className="flex gap-4 justify-end">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 py-3.5 text-slate-500 hover:bg-slate-50 border border-slate-100 rounded-xl font-bold transition-all text-sm"
          >
            {cancelText}
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            className="flex-1 py-3.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-black transition-all text-sm shadow-lg shadow-emerald-100"
          >
            {confirmText}
          </button>
        </div>
      </motion.div>
    </div>
  );

  if (typeof document === 'undefined') return modal;
  return createPortal(modal, document.body);
}
