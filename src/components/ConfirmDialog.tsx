import { useEffect, useRef } from 'react';
import { AlertTriangle, X } from 'lucide-react';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  errorMessage?: string | null;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Confirmar',
  cancelLabel = 'Cancelar',
  destructive = true,
  errorMessage,
  busy = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const ref = useRef<HTMLDialogElement | null>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  return (
    <dialog
      ref={ref}
      className="rp-dialog"
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) onCancel();
      }}
      onClick={(e) => {
        if (e.target === ref.current) {
          if (!busy) onCancel();
        }
      }}
    >
      <div className="flex items-center justify-between border-b border-[#DADADA] bg-[#F4F4F4] px-4 py-3 text-[#262626]">
        <div className="flex items-center gap-2">
          {destructive && <AlertTriangle className="h-5 w-5 shrink-0 text-red-600" />}
          <h3 className="font-display text-lg font-semibold">{title}</h3>
        </div>
        <button
          type="button"
          aria-label="Cerrar diálogo"
          onClick={onCancel}
          disabled={busy}
          className="p-1 text-neutral-500 active:text-[#262626] disabled:opacity-50"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="p-4 text-[15px] leading-relaxed text-[#262626]">{message}</div>
      {errorMessage && <p role="alert" className="mx-4 mb-3 rounded bg-red-50 p-2 text-sm text-red-800">{errorMessage}</p>}

      <div className="px-4 pb-4 flex gap-2.5">
        <button
          type="button"
          onClick={onCancel}
          disabled={busy}
          className="flex-1 min-h-12 rounded-xl border border-[#D4D4D4] bg-[#F4F4F4] text-[#262626] font-semibold text-sm active:bg-[#E8E8E8]"
        >
          {cancelLabel}
        </button>
        <button
          type="button"
          onClick={onConfirm}
          disabled={busy}
          className={`flex-1 min-h-12 rounded-xl font-semibold text-sm disabled:opacity-60 ${
            destructive
              ? 'bg-red-700 text-white active:bg-red-800'
              : 'bg-[#FF8C00] text-[#262626] active:bg-[#E07B00]'
          }`}
        >
          {confirmLabel}
        </button>
      </div>
    </dialog>
  );
}
