import { AnimatePresence, motion } from 'motion/react';
import { CheckCircle2, Info, AlertTriangle, X } from 'lucide-react';
import { useLibrary } from '../context/LibraryContext';

export function ToastContainer() {
  const { toasts, dismissToast } = useLibrary();

  return (
    <div className="no-print fixed bottom-5 right-5 z-[60] flex w-full max-w-sm flex-col gap-2.5 px-4 sm:px-0 pointer-events-none">
      <AnimatePresence mode="popLayout">
        {toasts.map((toast) => {
          const isError = toast.type === 'error';
          const isSuccess = toast.type === 'success';
          const heading = isError
            ? 'Action Blocked'
            : isSuccess
            ? 'Completed'
            : 'Notice';

          return (
            <motion.div
              key={toast.id}
              layout
              initial={{ opacity: 0, y: 14, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, x: 24, scale: 0.96 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              role="status"
              className={`pointer-events-auto flex items-start gap-3 rounded-[12px] border p-3.5 shadow-lg ${
                isError
                  ? 'border-rose-700 bg-rose-600 text-white'
                  : isSuccess
                  ? 'border-emerald-200 bg-white text-[#1E293B]'
                  : 'border-sky-200 bg-white text-[#1E293B]'
              }`}
            >
              <div
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] ${
                  isError
                    ? 'bg-white/15 text-white'
                    : isSuccess
                    ? 'bg-emerald-50 text-emerald-600'
                    : 'bg-sky-50 text-sky-600'
                }`}
              >
                {isSuccess && <CheckCircle2 className="h-4 w-4" />}
                {isError && <AlertTriangle className="h-4 w-4" />}
                {!isSuccess && !isError && <Info className="h-4 w-4" />}
              </div>

              <div className="min-w-0 flex-1 pt-0.5">
                <p
                  className={`text-xs font-semibold leading-none ${
                    isError
                      ? 'text-white'
                      : isSuccess
                      ? 'text-emerald-900'
                      : 'text-sky-900'
                  }`}
                >
                  {heading}
                </p>
                <p
                  className={`mt-1 text-justify text-xs leading-relaxed ${
                    isError ? 'text-white/90' : 'text-[#1E293B]/75'
                  }`}
                >
                  {toast.message}
                </p>
              </div>

              <button
                type="button"
                onClick={() => dismissToast(toast.id)}
                aria-label="Dismiss alert"
                className={`rounded-[8px] p-1 transition-colors ${
                  isError
                    ? 'text-white/75 hover:bg-white/15 hover:text-white'
                    : 'text-[#1E293B]/45 hover:bg-[#1E293B]/5 hover:text-[#1E293B]'
                }`}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
