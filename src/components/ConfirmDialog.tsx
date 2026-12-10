import { AlertTriangle, ShieldAlert } from 'lucide-react';
import { Modal } from './Modal';

interface ConfirmDialogProps {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  message: string;
  confirmLabel?: string;
  variant?: 'warning' | 'danger';
}

export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  message,
  confirmLabel = 'Confirm',
  variant = 'danger',
}: ConfirmDialogProps) {
  const Icon = variant === 'warning' ? ShieldAlert : AlertTriangle;

  return (
    <Modal open={open} onClose={onClose} title={title} maxWidthClass="max-w-md">
      <div className="animate-dialog-in space-y-5">
        <div
          className={`flex items-start gap-3.5 rounded-[12px] border p-4 ${
            variant === 'warning'
              ? 'border-amber-200 bg-amber-50/70'
              : 'border-rose-200 bg-rose-50/70'
          }`}
        >
          <div
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] ${
              variant === 'warning'
                ? 'bg-amber-100 text-amber-700'
                : 'bg-rose-100 text-rose-700'
            }`}
          >
            <Icon className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <p
              className={`text-xs font-semibold ${
                variant === 'warning' ? 'text-amber-900' : 'text-rose-900'
              }`}
            >
              {variant === 'warning' ? 'Confirmation Required' : 'Destructive Action Warning'}
            </p>
            <p className="mt-1 text-justify text-xs leading-relaxed text-[#1E293B]/80">
              {message}
            </p>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2.5 border-t border-[#1E293B]/10 pt-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-[10px] border border-[#1E293B]/15 bg-white px-4 py-2 text-xs font-medium text-[#1E293B] transition-colors hover:bg-[#1E293B]/5 whitespace-nowrap"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              onConfirm();
              onClose();
            }}
            className={`rounded-[10px] px-4 py-2 text-xs font-semibold text-white transition-colors whitespace-nowrap ${
              variant === 'warning'
                ? 'bg-amber-600 hover:bg-amber-700'
                : 'bg-rose-600 hover:bg-rose-700'
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </Modal>
  );
}
