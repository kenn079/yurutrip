import { AnimatePresence, motion } from 'framer-motion';

export interface ToastAction {
  label: string;
  onClick: () => void;
}

export interface ToastMessage {
  id: number;
  text: string;
  tone: 'success' | 'error' | 'info';
  action?: ToastAction;
}

interface ToastProps {
  toast: ToastMessage | null;
  onDismiss?: () => void;
}

export function Toast({ toast, onDismiss }: ToastProps) {
  const toneClass =
    toast?.tone === 'error'
      ? 'bg-red-500 text-white border-red-400'
      : toast?.tone === 'info'
        ? 'bg-slate-700 text-white border-slate-600'
        : 'bg-orange-400 text-white border-orange-300';

  const iconClass =
    toast?.tone === 'error'
      ? 'fa-circle-exclamation'
      : toast?.tone === 'info'
        ? 'fa-circle-info'
        : 'fa-campground';

  return (
    <div className="fixed top-4 left-0 right-0 z-[80] flex justify-center pointer-events-none px-4">
      <AnimatePresence>
        {toast && (
          <motion.div
            key={toast.id}
            role="status"
            initial={{ opacity: 0, y: -16, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -12, scale: 0.95 }}
            transition={{ type: 'spring', stiffness: 420, damping: 28 }}
            className={`pointer-events-auto px-4 py-2.5 rounded-full text-xs font-bold shadow-lg border flex items-center gap-2 ${toneClass}`}
          >
            <i className={`fa-solid ${iconClass}`} />
            <span>{toast.text}</span>
            {toast.action && (
              <button
                type="button"
                onClick={() => {
                  toast.action?.onClick();
                  onDismiss?.();
                }}
                className="ml-1 px-2.5 py-0.5 rounded-full bg-white/20 hover:bg-white/30 text-white font-black text-[11px] transition-colors active:scale-95"
              >
                {toast.action.label}
              </button>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
