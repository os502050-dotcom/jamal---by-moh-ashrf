import { useState, useEffect, useMemo, useRef } from 'react';
import { X } from 'lucide-react';
import { toast } from 'sonner';
import { motion } from 'framer-motion';

export function QRScannerModal({ onScan, onClose }: { onScan: (code: string) => void; onClose: () => void }) {
  const [manualCode, setManualCode] = useState('');
  const [scannerError, setScannerError] = useState('');
  const scannerRef = useRef<any>(null);
  const elementId = useMemo(() => `qr-reader-${Math.random().toString(36).slice(2)}`, []);
  useEffect(() => {
    let isMounted = true;
    (async () => {
      try {
        const { Html5Qrcode } = await import('html5-qrcode');
        if (!isMounted) return;
        const scanner = new Html5Qrcode(elementId);
        scannerRef.current = scanner;
        await scanner.start(
          { facingMode: 'environment' },
          { fps: 10, qrbox: { width: 250, height: 250 } },
          (decodedText: string) => {
            onScan(decodedText);
            onClose();
          },
          () => {}
        );
      } catch {
        if (isMounted) {
          setScannerError('تعذر تشغيل الكاميرا. يمكنك إدخال الكود يدويًا.');
        }
      }
    })();
    return () => {
      isMounted = false;
      const scanner = scannerRef.current;
      if (scanner) {
        scanner.stop().catch(() => undefined).finally(() => scanner.clear?.());
      }
    };
  }, [elementId, onClose, onScan]);
  const submitManualCode = () => {
    const code = manualCode.trim();
    if (!code) {
      toast.error('أدخل الكود أولاً');
      return;
    }
    onScan(code);
  };
  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-sm">
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        className="bg-white rounded-[2rem] w-full max-w-md shadow-2xl overflow-hidden"
        dir="rtl"
      >
        <div className="p-6 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
          <div>
            <h3 className="text-xl font-black text-slate-900">مسح كود المستفيد</h3>
            <p className="text-xs font-bold text-slate-400 mt-1">وجّه الكاميرا نحو رمز QR أو أدخل الكود يدويًا</p>
          </div>
          <button onClick={onClose} className="p-2 hover:bg-white rounded-xl transition-colors">
            <X className="w-5 h-5 text-slate-400" />
          </button>
        </div>
        <div className="p-6 space-y-4">
          <div id={elementId} className="overflow-hidden rounded-2xl border border-slate-100 bg-slate-50 min-h-64" />
          {scannerError && <p className="text-xs font-bold text-amber-600 bg-amber-50 border border-amber-100 rounded-xl p-3">{scannerError}</p>}
          <div className="flex gap-2">
            <input
              value={manualCode}
              onChange={(e) => setManualCode(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') submitManualCode();
              }}
              placeholder="أدخل الكود يدويًا"
              className="flex-1 px-4 py-3 bg-slate-50 border border-slate-100 rounded-xl font-bold outline-none focus:ring-2 focus:ring-emerald-500"
            />
            <button onClick={submitManualCode} className="px-5 py-3 bg-emerald-600 text-white rounded-xl font-black hover:bg-emerald-700 transition-all">
              بحث
            </button>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
