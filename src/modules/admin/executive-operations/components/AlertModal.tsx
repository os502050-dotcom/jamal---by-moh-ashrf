import { X, AlertCircle, CheckCircle2, Info } from 'lucide-react';
import { motion } from 'framer-motion';
import { cn } from '../../../../lib/utils';

export function AlertModal({ 
  isOpen, 
  onClose, 
  title, 
  message, 
  buttonText = "حسناً",
  type = 'error'
}: { 
  isOpen: boolean, 
  onClose: () => void, 
  title: string, 
  message: string, 
  buttonText?: string,
  type?: 'error' | 'success' | 'info'
}) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
      <motion.div 
        initial={{ opacity: 0, scale: 0.9, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        className="bg-white w-full max-w-md rounded-3xl shadow-2xl overflow-hidden p-8 text-center"
      >
        <div className={cn(
          "w-16 h-16 mx-auto rounded-2xl flex items-center justify-center mb-6",
          type === 'error' ? "bg-red-100 text-red-600" : type === 'success' ? "bg-emerald-100 text-emerald-600" : "bg-blue-100 text-blue-600"
        )}>
          {type === 'error' ? <AlertCircle className="w-8 h-8" /> : type === 'success' ? <CheckCircle2 className="w-8 h-8" /> : <Info className="w-8 h-8" />}
        </div>
        <h3 className="text-xl font-bold text-slate-900 mb-2">{title}</h3>
        <p className="text-slate-500 mb-8 leading-relaxed">{message}</p>
        <button 
          onClick={onClose}
          className={cn(
            "w-full px-6 py-3 text-white rounded-xl font-bold transition-all shadow-lg",
            type === 'error' ? "bg-red-600 hover:bg-red-700 shadow-red-100" : type === 'success' ? "bg-emerald-600 hover:bg-emerald-700 shadow-emerald-100" : "bg-blue-600 hover:bg-blue-700 shadow-blue-100"
          )}
        >
          {buttonText}
        </button>
      </motion.div>
    </div>
  );
}

